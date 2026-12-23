// Prayer times from the web app's library, for the Android tests to compare with.
// Rebuild after updating vendor/adhan.umd.min.js: node scripts/native-parity-fixture.js
const fs = require('fs');
const path = require('path');
const adhan = require('../vendor/adhan.umd.min.js');

const FILE = path.join(__dirname, '../tests/fixtures/native-parity/web-times.csv');
const METHODS = ['MuslimWorldLeague', 'Egyptian', 'Karachi', 'UmmAlQura', 'Dubai', 'Kuwait', 'Qatar',
  'Singapore', 'Turkey', 'Tehran', 'MoonsightingCommittee', 'NorthAmerica'];
const PLACES = [['Kabul', 34.5553, 69.2075], ['Peshawar', 34.0151, 71.5249], ['London', 51.5072, -0.1276],
  ['Makkah', 21.4225, 39.8262], ['Singapore', 1.3521, 103.8198], ['Sydney', -33.8688, 151.2093]];
const PRAYERS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

function build() {
  const rows = [['method', 'madhab', 'place', 'lat', 'lng', 'date', ...PRAYERS].join(',')];
  for (const method of METHODS) for (const madhab of ['Hanafi', 'Shafi']) for (const [place, lat, lng] of PLACES) {
    for (let month = 1; month <= 12; month += 1) {
      const params = adhan.CalculationMethod[method]();
      params.madhab = adhan.Madhab[madhab];
      const pt = new adhan.PrayerTimes(new adhan.Coordinates(lat, lng), new Date(2026, month - 1, 15), params);
      const date = `2026-${String(month).padStart(2, '0')}-15`;
      // Seconds since 1970, so the result does not depend on a time zone.
      rows.push([method, madhab, place, lat, lng, date, ...PRAYERS.map((p) => Math.round(pt[p].getTime() / 1000))].join(','));
    }
  }
  return rows.join('\n') + '\n';
}

module.exports = { build, FILE, METHODS };
if (require.main === module) fs.writeFileSync(FILE, build());
