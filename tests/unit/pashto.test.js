'use strict';
// Pashto localisation: completeness and orthography of the Pashto layer.
const test = require('node:test');
const assert = require('node:assert/strict');
const { read, loadPashto, duaCards } = require('./helpers');

const ctx = loadPashto();
const { PS_UI, PS_DUAS } = ctx;
const cards = duaCards();
const app = read('app.js');

// Collect every string in the Pashto tables for orthography checks.
function strings(obj, path = '') {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'string') out.push([path + k, v]);
    else if (v && typeof v === 'object') out.push(...strings(v, path + k + '.'));
  }
  return out;
}
const allPashto = [...strings(PS_UI, 'UI.'), ...strings(PS_DUAS, 'DUAS.')];

test('TC-P01 every dua has a Pashto translation', () => {
  for (const c of cards) assert.ok(PS_DUAS[c.id] && PS_DUAS[c.id].t, `dua ${c.id}`);
});

test('TC-P02 every dua with an English virtue note has a Pashto one', () => {
  for (const c of cards) if (c.virtue) assert.ok(PS_DUAS[c.id] && PS_DUAS[c.id].v, `dua ${c.id}`);
});

test('TC-P03 every dua has a Pashto title and category tag', () => {
  for (const c of cards) {
    assert.ok(PS_UI.duaTitles[c.id], `title ${c.id}`);
    assert.ok(PS_UI.duaCatTags[c.id], `tag ${c.id}`);
  }
});

test('TC-P04 every authenticity badge has a Pashto label (case-insensitive lookup)', () => {
  for (const c of cards) assert.ok(PS_UI.badges[c.badge.toUpperCase()], `badge "${c.badge}"`);
});

test('TC-P05 Pashto text uses Pashto letters, not Arabic ك or ى', () => {
  for (const [k, v] of allPashto) assert.doesNotMatch(v, /[كى]/, k);
});

test('TC-P06 Pashto text uses one digit set (U+06F0–06F9), not Arabic-Indic', () => {
  for (const [k, v] of allPashto) assert.doesNotMatch(v, /[٠-٩]/, k);
});

test('TC-P07 common misspelling چی (for چې) is absent', () => {
  for (const [k, v] of allPashto) assert.doesNotMatch(v, /(^|\s)چی(\s|$|[،.])/, k);
});

test('TC-P08 دعا normalisation does not corrupt compound words', () => {
  assert.equal(ctx.sanitizePashtoTranslationText('دعاګانې'), 'دعاګانې');
  assert.equal(ctx.sanitizePashtoTranslationText('دعاګانو'), 'دعاګانو');
  assert.equal(ctx.sanitizePashtoTranslationText('دا دعا'), 'دا دعاء');
});

test('TC-P09 references are rendered with Pashto collection names and digits', () => {
  assert.equal(ctx.localizeRefText('Bukhari 6316 · Muslim 2720'), 'بخاري ۶۳۱۶ · مسلم ۲۷۲۰');
  assert.equal(ctx.localizeRefText('Quran 2:255'), 'قرآن ۲:۲۵۵');
  assert.equal(ctx.localizeRefText('Sahih al-Bukhari 6306'), 'صحیح بخاري ۶۳۰۶');
  for (const c of cards) {
    assert.doesNotMatch(ctx.localizeRefText(c.reference), /\b(Bukhari|Muslim|Tirmidhi|Quran|Abu Dawud|Ibn Majah)\b/, `dua ${c.id}`);
  }
});

test('TC-P10 every hadith narrator has a Pashto name', () => {
  const narrators = [...app.matchAll(/narrator:\s*'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\'/g, "'"));
  assert.ok(narrators.length >= 30, 'narrators parsed');
  for (const n of narrators) {
    assert.doesNotMatch(ctx.localizeNarrator(n), /[A-Za-z]{3,}/, n);
  }
});

test('TC-P11 swipe counter uses Pashto, not the Persian word از', () => {
  assert.ok(!/\} از \$\{/.test(app));
  assert.ok(app.includes('له ${localizeDigits(total)} څخه'));
});

test('TC-P12 dashboard Gregorian date is not formatted with the ps-AF (Solar Hijri) calendar', () => {
  assert.match(app, /new Intl\.DateTimeFormat\('en-US', \{\s*calendar: 'gregory'/);
});

test('TC-P13 Pashto digit conversion', () => {
  assert.equal(ctx.toPashtoDigits('2026-12-08'), '۲۰۲۶-۱۲-۰۸');
});
