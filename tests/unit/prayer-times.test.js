'use strict';
// Accuracy of prayer times: the copy of the adhan library the app ships is compared
// with published timetables for eight cities (see tests/fixtures/prayer-times).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { read, ROOT } = require('./helpers');

const ctx = {};
ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(read('vendor/adhan.umd.min.js'), ctx);
const adhan = ctx.adhan;
const PRAYERS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const DIR = path.join(ROOT, 'tests/fixtures/prayer-times');

function minutes(text) {
  const m = text.replace(/\u202f/g, ' ').match(/(\d+):(\d+)\s*(AM|PM)/i);
  return ((Number(m[1]) % 12) + (/pm/i.test(m[3]) ? 12 : 0)) * 60 + Number(m[2]);
}

function compare(file) {
  const { params: p, times } = JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8'));
  const params = adhan.CalculationMethod[p.method]();
  params.madhab = /hanafi/i.test(p.madhab) ? adhan.Madhab.Hanafi : adhan.Madhab.Shafi;
  if (p.highLatitudeRule) params.highLatitudeRule = p.highLatitudeRule.toLowerCase().replace(/_/g, '');
  const place = new adhan.Coordinates(p.latitude, p.longitude);
  const diffs = [];
  for (const row of times) {
    const [y, m, d] = row.date.split('-').map(Number);
    const pt = new adhan.PrayerTimes(place, new Date(y, m - 1, d), params);
    for (const name of PRAYERS) {
      const got = new Date(pt[name]).toLocaleTimeString('en-US', { timeZone: p.timezone, hour: 'numeric', minute: '2-digit' });
      const diff = Math.abs(minutes(got) - minutes(row[name]));
      diffs.push(Math.min(diff, 1440 - diff));
    }
  }
  return diffs;
}

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json'));

test('TC-T01 calculated times are within 3 minutes of the published timetable in all eight cities', () => {
  assert.equal(files.length, 8);
  for (const file of files) assert.ok(Math.max(...compare(file)) <= 3, file);
});

test('TC-T02 at least 95% of the 3,600 calculated times are within one minute', () => {
  const all = files.flatMap(compare);
  assert.equal(all.length, 3600);
  const share = all.filter((d) => d <= 1).length / all.length;
  assert.ok(share >= 0.95, `only ${(share * 100).toFixed(1)}%`);
});

test('TC-T03 times follow the clock change in London', () => {
  const at = (date) => {
    const pt = new adhan.PrayerTimes(new adhan.Coordinates(51.5072, -0.1276), date, adhan.CalculationMethod.MuslimWorldLeague());
    return minutes(new Date(pt.dhuhr).toLocaleTimeString('en-US', { timeZone: 'Europe/London', hour: 'numeric', minute: '2-digit' }));
  };
  const jump = at(new Date(2026, 2, 29)) - at(new Date(2026, 2, 28)); // clocks go forward on 29 March 2026
  assert.ok(jump >= 58 && jump <= 60, `Dhuhr moved by ${jump} minutes`);
});

test('TC-T04 every calculation method the app offers exists in the library', () => {
  const block = read('app.js').match(/const VALID_METHODS = new Set\(\[([\s\S]*?)\]\)/)[1];
  const methods = [...block.matchAll(/'(\w+)'/g)].map((m) => m[1]);
  assert.equal(methods.length, 12);
  for (const m of methods) assert.equal(typeof adhan.CalculationMethod[m], 'function', m);
});

test('TC-T05 the times used to test the Android reminders come from the shipped library', () => {
  const { build, FILE } = require('../../scripts/native-parity-fixture.js');
  assert.equal(fs.readFileSync(FILE, 'utf8'), build(), 'run: node scripts/native-parity-fixture.js');
});

test('TC-T06 the page, the web code and the Android code offer the same methods and Asr rules', () => {
  const options = (id) => {
    const html = read('index.html');
    const select = html.slice(html.indexOf(`id="${id}"`)).split('</select>')[0];
    return [...select.matchAll(/value="(\w+)"/g)].map((m) => m[1]).sort();
  };
  const list = (source, start) => [...source.slice(source.indexOf(start)).split(')')[0].matchAll(/["'](\w+)["']/g)].map((m) => m[1]).sort();
  const kotlin = read('android/app/src/main/java/io/github/mohhp/essentialduas/reminders/ReminderModels.kt');
  const methods = options('prayerCalcMethod');
  assert.equal(methods.length, 12);
  assert.deepEqual(list(read('app.js'), 'const VALID_METHODS'), methods);
  assert.deepEqual(list(kotlin, 'val CALC_METHODS'), methods);
  assert.deepEqual(list(kotlin, 'val MADHABS'), options('prayerCalcMadhab'));
});

// No published timetable is available for these four methods, so they are compared
// with a second, separately written library (praytime, by the author of praytimes.org).
test('TC-T07 the other four methods agree with an independent library within two minutes', () => {
  const { PrayTime } = require('praytime');
  const methods = { MuslimWorldLeague: 'MWL', Karachi: 'Karachi', Egyptian: 'Egypt', NorthAmerica: 'ISNA' };
  const places = [[34.5553, 69.2075], [34.4265, 70.4515], [34.0151, 71.5249], [30.1798, 66.975],
    [25.2048, 55.2708], [30.0444, 31.2357], [40.7128, -74.006]]; // Kabul to New York
  let count = 0; let withinOne = 0;
  for (const [method, other] of Object.entries(methods)) for (const place of places) for (const madhab of ['Hanafi', 'Shafi']) {
    const reference = new PrayTime(other).location(place).timezone('UTC').format('x')
      .adjust({ asr: madhab === 'Hanafi' ? 'Hanafi' : 'Standard', maghrib: '0 min' });
    for (let day = 0; day < 365; day += 1) {
      const date = new Date(2026, 0, 1 + day);
      const params = adhan.CalculationMethod[method]();
      params.madhab = adhan.Madhab[madhab];
      params.methodAdjustments.dhuhr = 0; // adhan adds one minute to Dhuhr; the other library does not
      const pt = new adhan.PrayerTimes(new adhan.Coordinates(...place), date, params);
      const times = reference.times([2026, date.getMonth() + 1, date.getDate()]);
      for (const name of PRAYERS) {
        const diff = Math.abs(new Date(pt[name]).getTime() - Number(times[name])) / 60000;
        assert.ok(diff < 2.5, `${method} ${madhab} ${place} ${date.toDateString()} ${name}: ${diff} minutes`);
        count += 1; if (diff < 1.5) withinOne += 1;
      }
    }
  }
  assert.equal(count, 122640);
  assert.ok(withinOne / count > 0.99, `${withinOne} of ${count} within one minute`);
});
