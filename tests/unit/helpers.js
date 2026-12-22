'use strict';
// Shared helpers for the unit tests. No third-party dependencies: the tests
// read the app's own files and evaluate pashto.js in an isolated VM context.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

function sri384(rel) {
  const buf = fs.readFileSync(path.join(ROOT, rel));
  return 'sha384-' + crypto.createHash('sha384').update(buf).digest('base64');
}

// Minimal browser stubs so pashto.js can be evaluated outside a browser.
function loadPashto() {
  const noop = () => {};
  const store = {};
  const ctx = {
    console,
    setTimeout: noop,
    navigator: {},
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    document: {
      readyState: 'complete',
      addEventListener: noop,
      querySelectorAll: () => [],
      querySelector: () => null,
      getElementById: () => null,
    },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(
    read('pashto.js') +
      ';this.PS_UI=PS_UI;this.PS_DUAS=PS_DUAS;' +
      ['localizeRefText', 'localizeNarrator', 'toPashtoDigits', 'sanitizePashtoTranslationText']
        .map((f) => `this.${f}=typeof ${f}==='function'?${f}:()=>{throw new Error('${f} not implemented')};`)
        .join(''),
    ctx
  );
  return ctx;
}

// Parse the static dua cards out of index.html.
function duaCards(html = read('index.html')) {
  const starts = [...html.matchAll(/<div class="dua-card"([^>]*)>/g)];
  return starts.map((m, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].index : html.length;
    const body = html.slice(m.index, end);
    const attr = (name) => (m[1].match(new RegExp(name + '="([^"]*)"')) || [])[1];
    const text = (cls) => {
      const t = body.match(new RegExp('class="' + cls + '"[^>]*>([\\s\\S]*?)</'));
      // Strip tags repeatedly, then any stray angle brackets, so no partial tag can survive.
      if (!t) return '';
      let cleaned = t[1];
      let previous;
      do {
        previous = cleaned;
        cleaned = cleaned.replace(/<[^>]*>/g, '');
      } while (cleaned !== previous);
      return cleaned.replace(/[<>]/g, '').trim();
    };
    return {
      id: Number(attr('data-id')),
      categories: (attr('data-categories') || '').split(',').filter(Boolean),
      number: Number(text('dua-number')),
      arabic: text('arabic-text'),
      transliteration: text('transliteration'),
      translation: text('translation'),
      reference: text('ref-text'),
      virtue: text('virtue-tag'),
      badge: (body.match(/class="auth-badge[^"]*">([^<]*)</) || [])[1],
    };
  });
}

// The page without HTML comments, so commented-out tags are not counted.
function withoutComments(html) {
  return html.split('<!--').map((part, i) => {
    if (i === 0) return part;
    const end = part.indexOf('-->');
    return end === -1 ? '' : part.slice(end + 3);
  }).join('');
}

module.exports = { withoutComments, ROOT, read, exists, sri384, loadPashto, duaCards };
