'use strict';
// Spaced repetition: the real rateSR() function is taken from app.js and run in isolation.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('vm');
const { read } = require('./helpers');

const app = read('app.js');
const start = app.indexOf('    function getSRData()');
const end = app.indexOf('    function updateSRBadges()');

function scheduler(initial = {}) {
  const store = { crown_sr: JSON.stringify(initial) };
  const ctx = {
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
    showToast() {}, updateSRBadges() {}, setTimeout() {}, Date, Math, JSON, Object,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(app.slice(start, end) + ';this.getDueCount=getDueCount;', ctx);
  return { rate: (id, r) => { ctx.rateSR(id, r); return JSON.parse(store.crown_sr)[id]; }, due: () => ctx.getDueCount() };
}

test('TC-M01 "Easy" multiplies the interval by the ease factor and raises the ease', () => {
  const e = scheduler().rate(1, 'easy');
  assert.equal(e.interval, 2);
  assert.ok(Math.abs(e.easeFactor - 2.1) < 1e-9);
});

test('TC-M02 "Good" never schedules a review in less than two days', () => {
  assert.equal(scheduler().rate(1, 'good').interval, 2);
});

test('TC-M03 "Again" returns the dua to one day and lowers the ease', () => {
  const e = scheduler({ 1: { interval: 40, easeFactor: 2.0, nextReview: 0 } }).rate(1, 'hard');
  assert.equal(e.interval, 1);
  assert.ok(Math.abs(e.easeFactor - 1.8) < 1e-9);
});

test('TC-M04 interval and ease stay inside their limits after 50 ratings', () => {
  const easy = scheduler(); const hard = scheduler(); const good = scheduler();
  let a; let b; let c;
  for (let i = 0; i < 50; i += 1) { a = easy.rate(1, 'easy'); b = hard.rate(1, 'hard'); c = good.rate(1, 'good'); }
  assert.ok(a.interval <= 365 && a.easeFactor <= 3.0);
  assert.ok(b.interval === 1 && b.easeFactor >= 1.3);
  assert.ok(c.interval <= 180 && c.easeFactor <= 2.8);
});

test('TC-M05 a dua becomes due only when its review date has passed', () => {
  const now = Date.now();
  const s = scheduler({
    1: { interval: 1, easeFactor: 2, nextReview: now - 1000 },
    2: { interval: 1, easeFactor: 2, nextReview: now + 86400000 },
  });
  assert.equal(s.due(), 1);
});
