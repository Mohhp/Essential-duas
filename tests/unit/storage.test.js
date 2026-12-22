'use strict';
// Validation of saved data (storage-schema.js) and completeness of the Android package.
const test = require('node:test');
const assert = require('node:assert/strict');
const { read } = require('./helpers');
const schema = require('../../storage-schema.js');

const fakeStorage = (data) => ({
  data: { ...data },
  getItem(k) { return k in this.data ? this.data[k] : null; },
  setItem(k, v) { this.data[k] = String(v); },
  removeItem(k) { delete this.data[k]; },
});

test('TC-D01 damaged JSON and wrong shapes are rejected for every structured key', () => {
  for (const key of Object.keys(schema.RULES)) {
    for (const bad of ['{broken', 'null', '"text"', '5']) assert.equal(schema.isValidEntry(key, bad), false, `${key} = ${bad}`);
  }
});

test('TC-D02 valid saved data is kept unchanged', () => {
  const good = {
    crown_location: '{"lat":34.5,"lng":69.2,"city":"Kabul"}',
    crown_sr: '{"1":{"interval":2,"easeFactor":2.1,"nextReview":1}}',
    crown_bookmarks: '[1,2]',
    crown_lang: 'ps',
  };
  const s = fakeStorage(good);
  assert.deepEqual(schema.validateStoredData(s), []);
  for (const [k, v] of Object.entries(good)) assert.equal(s.getItem(k), v);
  assert.equal(s.getItem(schema.SCHEMA_KEY), String(schema.SCHEMA_VERSION));
});

test('TC-D03 only the damaged entry is removed; the rest survives', () => {
  const s = fakeStorage({ crown_activity: '{broken', crown_bookmarks: '[7]' });
  assert.deepEqual(schema.validateStoredData(s), ['crown_activity']);
  assert.equal(s.getItem('crown_bookmarks'), '[7]');
});

test('TC-D04 a location outside the valid range of coordinates is rejected', () => {
  assert.equal(schema.isValidEntry('crown_location', '{"lat":134.5,"lng":69.2}'), false);
  assert.equal(schema.isValidEntry('crown_location', '{"lat":"34","lng":69.2}'), false);
});

test('TC-D05 a blocked or full storage does not stop the app from starting', () => {
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); }, removeItem() {} };
  assert.doesNotThrow(() => schema.validateStoredData(broken));
});

test('TC-B01 the Android build packages every script and stylesheet the page loads', () => {
  const gradle = read('android/app/build.gradle.kts');
  const included = [...gradle.match(/include\(([\s\S]*?)\n\s*\)/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const html = read('index.html').replace(/<!--[\s\S]*?-->/g, '');
  const files = [...html.matchAll(/(?:<script src|<link rel="stylesheet" href)="([^"?]+)/g)].map((m) => m[1]);
  assert.ok(files.length >= 6);
  for (const f of files) {
    assert.ok(included.some((p) => p === f || (p.endsWith('/**') && f.startsWith(p.slice(0, -2)))), `${f} is missing from the Android package`);
  }
});

test('TC-B02 the page loads the tested source files, not separate minified copies', () => {
  const html = read('index.html').replace(/<!--[\s\S]*?-->/g, '');
  assert.match(html, /<script src="app\.js\?/);
  assert.doesNotMatch(html, /app\.min\.js|styles\.min\.css/);
  assert.doesNotMatch(read('sw.js'), /app\.min\.js|styles\.min\.css/);
});
