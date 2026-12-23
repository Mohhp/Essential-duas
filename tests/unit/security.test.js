'use strict';
// Security and release-integrity checks (static analysis of shipped files).
const test = require('node:test');
const assert = require('node:assert/strict');
const { read, exists, sri384 } = require('./helpers');

const html = read('index.html');
const sw = read('sw.js');
const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
const directive = (name) => (csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(name + ' ')) || '');

test('TC-S01 a Content-Security-Policy is declared', () => {
  assert.ok(csp.length > 0);
});

test('TC-S02 CSP blocks plugins and base-tag hijacking', () => {
  assert.equal(directive('object-src'), "object-src 'none'");
  assert.equal(directive('base-uri'), "base-uri 'self'");
});

test('TC-S03 CSP allows scripts from the app origin only (no third-party script hosts)', () => {
  assert.doesNotMatch(directive('script-src'), /https?:/);
});

test('TC-S04 every <script src> is local, exists, and is not loaded from a CDN', () => {
  const srcs = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(srcs.length >= 4);
  for (const src of srcs) {
    assert.doesNotMatch(src, /^https?:/, src);
    assert.ok(exists(src.split('?')[0]), `missing ${src}`);
  }
});

test('TC-S05 vendored libraries carry a matching Subresource Integrity hash', () => {
  for (const lib of ['vendor/adhan.umd.min.js', 'vendor/html2canvas.min.js']) {
    const tag = html.match(new RegExp('<script src="' + lib + '" integrity="([^"]+)"'));
    assert.ok(tag, `${lib} has no integrity attribute`);
    assert.equal(tag[1], sri384(lib), `${lib} hash mismatch`);
  }
});

test('TC-S06 html2canvas (needed for Share as Image) is loaded — regression of 09d90a9', () => {
  assert.match(html, /<script src="vendor\/html2canvas\.min\.js"/);
});

test('TC-S07 user-entered custom dhikr is HTML-escaped before rendering', () => {
  const app = read('app.js');
  assert.match(app, /isCustom \? escapeHtml\(d\.ar\) : d\.ar/);
  assert.match(app, /isCustom \? escapeHtml\(d\.en\) : d\.en/);
});

test('TC-S08 no runtime npm dependencies are shipped', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.deepEqual(pkg.dependencies || {}, {});
});

test('TC-S09 every file the service worker precaches exists', () => {
  const list = sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1];
  const assets = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((a) => a !== './');
  assert.ok(assets.includes('./vendor/adhan.umd.min.js') && assets.includes('./vendor/html2canvas.min.js'));
  for (const a of assets) assert.ok(exists(a.replace(/^\.\//, '')), `missing ${a}`);
});

test('TC-S10 service worker update keeps downloaded Quran audio', () => {
  assert.match(sw, /k !== QURAN_AUDIO_CACHE/);
});

test('TC-S11 privacy policy page is present and linked', () => {
  assert.ok(exists('privacy.html'));
  assert.match(html, /privacy\.html/);
});

test('TC-S12 only a rounded position is sent for reverse geocoding', () => {
  const app = read('app.js');
  const calls = app.match(/nominatim\.openstreetmap\.org\/reverse\?[^`'"]*/g) || [];
  assert.ok(calls.length > 0, 'reverse geocoding call not found');
  for (const url of calls) {
    assert.doesNotMatch(url, /lat=\$\{lat\}|lon=\$\{lng\}/, 'exact coordinates sent: ' + url);
  }
  assert.match(app, /toFixed\(2\)/);
});

test('TC-S13 privacy policy discloses Nominatim, and the page credits OpenStreetMap and QuranEnc', () => {
  const policy = read('privacy.html');
  assert.match(policy, /Nominatim/);
  assert.doesNotMatch(policy, /not sent to any server/);
  assert.match(html, /OpenStreetMap contributors/);
  // QuranEnc's terms ask for the publisher, the source and the version number.
  const credit = html.match(/id="aboutQuranEnc"[^\n]*/)[0];
  assert.match(credit, /data-ps="[^"]*QuranEnc\.com[^"]*V1\.0\.1/);
  assert.match(credit, />[^<]*Abu Zakaria Abdussalam[\s\S]*QuranEnc\.com<\/a> \(version V1\.0\.1\)/);
});
