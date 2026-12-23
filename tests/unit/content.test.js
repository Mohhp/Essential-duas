'use strict';
// Content integrity: the dua collection is the core of the app, so any
// accidental deletion or mismatch must fail the build (see commit 09d90a9,
// which silently removed dua 28 and a section header).
const test = require('node:test');
const assert = require('node:assert/strict');
const { read, loadPashto, duaCards } = require('./helpers');

const html = read('index.html');
const cards = duaCards(html);
const { PS_UI } = loadPashto();

test('TC-C01 collection contains exactly 63 duas', () => {
  assert.equal(cards.length, 63);
});

test('TC-C02 dua ids are unique and contiguous 1..63 (no gaps)', () => {
  const ids = cards.map((c) => c.id).sort((a, b) => a - b);
  assert.deepEqual(ids, Array.from({ length: 63 }, (_, i) => i + 1));
});

test('TC-C03 advertised count in the UI matches the real count', () => {
  const advertised = html.match(/(\d+) Duas/);
  assert.ok(advertised, 'no "N Duas" label found');
  assert.equal(Number(advertised[1]), cards.length);
});

test('TC-C04 displayed number on each card equals its data-id', () => {
  for (const c of cards) assert.equal(c.number, c.id, `card ${c.id}`);
});

test('TC-C05 every dua has Arabic, transliteration, translation, reference and virtue', () => {
  for (const c of cards) {
    for (const field of ['arabic', 'transliteration', 'translation', 'reference', 'virtue']) {
      assert.ok(c[field].length > 0, `dua ${c.id} missing ${field}`);
    }
  }
});

test('TC-C06 Arabic text contains Arabic script only (no Latin letters)', () => {
  for (const c of cards) assert.doesNotMatch(c.arabic, /[A-Za-z]/, `dua ${c.id}`);
});

test('TC-C07 every dua carries a recognised authenticity grade', () => {
  const grades = new Set(["Qur'an", 'Sahih', 'Hasan', 'Jayyid', 'Sīrah']);
  for (const c of cards) assert.ok(grades.has(c.badge), `dua ${c.id} badge "${c.badge}"`);
});

test('TC-C08 every category used by a card has a Pashto label', () => {
  for (const c of cards) {
    assert.ok(c.categories.length > 0, `dua ${c.id} has no category`);
    for (const cat of c.categories) assert.ok(PS_UI.cats[cat], `category "${cat}" (dua ${c.id})`);
  }
});

test('TC-C09 every section header has a Pashto title and subtitle', () => {
  const sections = [...html.matchAll(/class="section-header" data-section="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(sections.includes('prophets'), 'Prophets section header missing');
  for (const s of sections) {
    assert.ok(PS_UI.sections[s] && PS_UI.sections[s].title && PS_UI.sections[s].subtitle, `section ${s}`);
  }
});

test('TC-C10 no known spelling regressions in commentary', () => {
  for (const typo of ['Zakarriya', 'tawakul ', 'samiūud']) assert.ok(!html.includes(typo), typo);
});

test('TC-C11 the number on every category tile equals the duas in that category', () => {
  const lists = [...html.matchAll(/class="dua-card[^>]*data-categories="([^"]*)"/g)].map((m) => m[1].split(',').map((c) => c.trim()));
  assert.equal(lists.length, 63);
  const tiles = [...html.matchAll(/<div class="cat-card[^>]*data-cat="([^"]+)"[\s\S]*?class="cat-card-count"[^>]*>(\d+) Dua/g)]
    .filter((m) => !['all', 'favorites'].includes(m[1]));
  assert.ok(tiles.length >= 14);
  for (const [, cat, shown] of tiles) assert.equal(Number(shown), lists.filter((l) => l.includes(cat)).length, cat);
});
