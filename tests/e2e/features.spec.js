// Features that had no automated test before the December 2026 review.
const { test, expect } = require('@playwright/test');

async function open(page, extra = {}, at = null) {
  if (at) await page.clock.setFixedTime(new Date(at));
  await page.addInitScript((x) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.setItem('crown_lang', 'en');
    localStorage.setItem('crown_onboarding_done', 'true');
    localStorage.setItem('crown_location', JSON.stringify({ lat: 51.5072, lng: -0.1276, city: 'London' }));
    for (const [k, v] of Object.entries(x)) localStorage.setItem(k, v);
  }, extra);
  await page.goto('/index.html');
  await page.waitForFunction(() => document.querySelectorAll('.dua-card').length > 0);
  await page.waitForTimeout(500);
}

test('TC-E14 the Qibla direction is correct in eight cities', async ({ page }) => {
  await open(page);
  const result = await page.evaluate(() => {
    const cities = { Kabul: [34.5553, 69.2075], Peshawar: [34.0151, 71.5249], London: [51.5072, -0.1276],
      NewYork: [40.7128, -74.006], CapeTown: [-33.9249, 18.4241], Jakarta: [-6.2088, 106.8456],
      Sydney: [-33.8688, 151.2093], Riyadh: [24.7136, 46.6753] };
    return Object.entries(cities).map(([city, [lat, lng]]) => {
      calculateQibla(lat, lng);
      // The app has its own formula; the library's formula is the reference.
      return { city, app: parseInt(document.getElementById('qiblaDegree').textContent, 10),
        reference: adhan.Qibla(new adhan.Coordinates(lat, lng)) };
    });
  });
  for (const r of result) expect(Math.abs(r.app - r.reference), `${r.city}: ${r.app} v. ${r.reference}`).toBeLessThanOrEqual(1);
  expect(result.find((r) => r.city === 'London').app).toBe(119);
});

test('TC-E15 the hadith of the day has a source and changes the next day', async ({ page }) => {
  await open(page, {}, '2026-12-23T12:00:00Z');
  const read = async () => ({ text: await page.locator('#dashboardHadithText').textContent(), source: await page.locator('#dashboardHadithSource').textContent() });
  const today = await read();
  expect(today.text.length).toBeGreaterThan(5);
  expect(today.source).toMatch(/\d/);
  await page.reload();
  expect(await read()).toEqual(today);
  await page.clock.setFixedTime(new Date('2026-12-24T12:00:00Z'));
  await page.reload();
  expect((await read()).text).not.toBe(today.text);
});

test('TC-E16 Home offers to resume the Quran at the last verse read', async ({ page }) => {
  await open(page, { crown_quran_last_read: JSON.stringify({ surahNumber: 36, ayahNumber: 12, surahName: 'Yaseen' }) });
  await expect(page.locator('#dashboardSuggestionCard')).toContainText('Yaseen');
  await expect(page.locator('#dashboardSuggestionAyah')).toContainText('12');
});

test('TC-E17 the daily streak grows, forgives one missed day a week, then restarts', async ({ page }) => {
  const day = (iso) => new Date(iso).toDateString();
  await open(page, { crown_streak: '4', crown_last_visit: day('2026-12-21T12:00:00Z') }, '2026-12-22T12:00:00Z');
  const streak = () => page.evaluate(() => localStorage.getItem('crown_streak'));
  const visit = async (iso) => { await page.clock.setFixedTime(new Date(iso)); await page.reload(); await page.waitForTimeout(400); };
  expect(await streak()).toBe('5'); // consecutive day
  await visit('2026-12-24T12:00:00Z');
  expect(await streak()).toBe('6'); // one day missed, forgiven
  await visit('2026-12-26T12:00:00Z');
  expect(await streak()).toBe('1'); // second miss in the same week
});

test('TC-E18 the text-size control enlarges the text and is remembered', async ({ page }) => {
  await open(page);
  const size = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  const before = await size();
  await page.evaluate(() => { adjustFontSize(1); adjustFontSize(1); });
  expect(await size()).toBe(before + 2);
  await page.reload();
  await page.waitForTimeout(500);
  expect(await size()).toBe(before + 2);
});

test('TC-E19 the tasbeeh counter counts taps and resets', async ({ page }) => {
  await open(page);
  await page.evaluate(() => openTasbeeh());
  await page.waitForTimeout(400);
  for (let i = 0; i < 5; i += 1) { await page.locator('#tasbeehTapBtn').click(); await page.waitForTimeout(120); }
  await expect(page.locator('#tasbeehDisplay')).toHaveText('5');
  await page.locator('#tasbeehResetBtn').click();
  await expect(page.locator('#tasbeehDisplay')).toHaveText('0');
});
