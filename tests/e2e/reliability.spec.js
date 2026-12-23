// Fault injection: damaged data, full storage, failed services, lost cache and app updates.
const { test, expect } = require('@playwright/test');
const { SCHEMA_KEY, RULES } = require('../../storage-schema.js');

const BASE = {
  crown_lang: 'en',
  crown_onboarding_done: 'true',
  crown_location: JSON.stringify({ lat: 51.5072, lng: -0.1276, city: 'London' }),
};

async function seed(page, data) {
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v);
  }, data);
}

function watch(page) {
  const errors = [];
  page.on('pageerror', (e) => { if (!/Failed to fetch|NetworkError|Load failed/i.test(e.message)) errors.push(e.message); });
  return errors;
}

const READING = { ...BASE, crown_quran_last_read: JSON.stringify({ surahNumber: 112, ayahNumber: 1, surahName: 'Al-Ikhlaas' }) };

const surah = (text) => ({ code: 200, data: ['quran-uthmani', 'en.sahih'].map((id) => ({
  edition: { identifier: id }, name: 'سُورَةُ الإِخۡلَاصِ', englishName: 'Al-Ikhlaas', englishNameTranslation: 'Sincerity',
  revelationType: 'Meccan', numberOfAyahs: 4,
  ayahs: [1, 2, 3, 4].map((n) => ({ numberInSurah: n, number: 6221 + n, juz: 30, text: id === 'quran-uthmani' ? `${text}${n}` : `Verse ${n}` })),
})) });

for (const [label, bad] of [['truncated JSON', '{broken'], ['null', 'null'], ['the wrong type', '"text"']]) {
  test(`TC-R01 app starts and works when every saved entry is ${label}`, async ({ page }) => {
    const errors = watch(page);
    const damaged = Object.fromEntries(Object.keys(RULES).map((k) => [k, bad]));
    await seed(page, { ...BASE, ...damaged });
    await page.goto('/index.html');
    await expect(page.locator('.dua-card')).toHaveCount(63);
    for (const tab of ['duas', 'quran', 'more', 'home']) await page.locator(`.bottom-nav-item[data-nav="${tab}"]`).click();
    expect(await page.evaluate((k) => localStorage.getItem(k), SCHEMA_KEY)).toBe('1');
    expect(errors).toEqual([]);
  });
}

test('TC-R02 a surah still opens when device storage is full', async ({ page, context }) => {
  await context.route('**/api.alquran.cloud/**/surah/112/**', (r) => r.fulfill({ json: surah('قُلۡ') }));
  await seed(page, READING);
  await page.addInitScript(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (String(k).startsWith('crown_quran_surah_')) throw new DOMException('full', 'QuotaExceededError');
      return real.call(this, k, v);
    };
  });
  await page.goto('/index.html');
  await page.locator('#dashboardSuggestionCard').click(); // "Continue reading"
  await expect(page.locator('#quranPanel, .quran-panel').getByText('قُلۡ1').first()).toBeVisible();
});

test('TC-R03 a surah read once opens again when the Quran service is down', async ({ page, context }) => {
  let up = true;
  await context.route('**/api.alquran.cloud/**', (r) => (up && r.request().url().includes('/surah/112/')
    ? r.fulfill({ json: surah('أَحَدٌ') }) : r.abort()));
  await seed(page, READING);
  await page.goto('/index.html');
  await page.locator('#dashboardSuggestionCard').click(); // "Continue reading"
  await expect(page.locator('#quranPanel, .quran-panel').getByText('أَحَدٌ1').first()).toBeVisible();
  up = false;
  await page.reload();
  await page.locator('#dashboardSuggestionCard').click(); // "Continue reading"
  await expect(page.locator('#quranPanel, .quran-panel').getByText('أَحَدٌ1').first()).toBeVisible();
});

test('TC-R04 prayer times work when the town-name service fails, and only a rounded position was sent', async ({ page, context }) => {
  const sent = [];
  await context.route('**/nominatim.openstreetmap.org/**', (r) => { sent.push(r.request().url()); return r.fulfill({ status: 503 }); });
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 51.507412, longitude: -0.127653 });
  await seed(page, { ...BASE, crown_location: '' });
  await page.goto('/index.html');
  await page.evaluate(() => window.requestLocation());
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('crown_location') || 'null')?.city)).toBe('London');
  expect(sent.length).toBeGreaterThan(0);
  for (const url of sent) expect(url).toContain('lat=51.51&lon=-0.13');
});

test('TC-R05 a server error never replaces a good cached file', async ({ page, context }) => {
  await seed(page, BASE);
  await page.goto('/index.html');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(1500);
  await page.reload();
  await context.route('**/styles.css*', (r) => r.fulfill({ status: 500, body: 'error' }));
  await page.reload();
  const cached = await page.evaluate(async () => {
    const name = (await caches.keys()).find((k) => k.startsWith('al-falah-'));
    const hits = await (await caches.open(name)).matchAll('./styles.css', { ignoreSearch: true });
    return Promise.all(hits.map(async (h) => [h.status, (await h.text()).length > 1000]));
  });
  expect(cached.length).toBeGreaterThan(0);
  for (const [status, whole] of cached) { expect(status).toBe(200); expect(whole).toBe(true); }
});

test('TC-R06 the app recovers after the browser clears its cache', async ({ page, context }) => {
  await seed(page, BASE);
  await page.goto('/index.html');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(1500);
  await page.evaluate(async () => { for (const k of await caches.keys()) await caches.delete(k); });
  await page.reload();
  await page.waitForTimeout(1000);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.dua-card')).toHaveCount(63);
});

test('TC-R07 an update removes the old app files but keeps downloaded Quran audio', async ({ page }) => {
  await seed(page, BASE);
  await page.goto('/privacy.html');
  await page.evaluate(async () => {
    await (await caches.open('al-falah-v100')).put('/index.html', new Response('old'));
    await (await caches.open('crown-quran-audio-v1')).put('/audio/test.mp3', new Response('audio'));
  });
  await page.goto('/index.html');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => caches.keys())).not.toContain('al-falah-v100');
  expect(await page.evaluate(() => caches.keys())).toContain('crown-quran-audio-v1');
});
