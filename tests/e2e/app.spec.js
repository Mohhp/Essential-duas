// End-to-end tests: behaviour a user sees on a phone, in English and Pashto.
const { test, expect } = require('@playwright/test');

// Start every test from a known state: onboarding done, a saved location, chosen language.
async function open(page, lang, extra = {}) {
  await page.addInitScript(([l, x]) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.setItem('crown_lang', l);
    localStorage.setItem('crown_onboarding_done', 'true');
    localStorage.setItem('crown_location', JSON.stringify({ lat: 51.5072, lng: -0.1276, city: 'London' }));
    for (const [k, v] of Object.entries(x)) localStorage.setItem(k, v);
  }, [lang, extra]);
  const errors = [];
  page.on('pageerror', (e) => {
    // Network failures to optional online APIs are expected when offline; code errors are not.
    if (!/Failed to fetch|NetworkError|Load failed/i.test(e.message)) errors.push(e.message);
  });
  await page.goto('/index.html');
  await page.waitForFunction(() => document.querySelectorAll('.dua-card').length > 0);
  await page.waitForTimeout(800);
  return errors;
}

const nav = (page, name) => page.locator(`.bottom-nav-item[data-nav="${name}"]`).click();

// Visible text with 3+ Latin letters, excluding intentional transliteration and proper nouns.
async function visibleEnglish(page) {
  return page.evaluate(() => {
    const allow = /^(London|Mishary Rashid Alafasy|Ibrahim Walk.*|.*Alafasy.*)$/;
    const out = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const t = n.textContent.trim();
      const el = n.parentElement;
      if (!t || !/[A-Za-z]{3,}/.test(t) || !el) continue;
      if (el.closest('.transliteration, script, style, svg, #shareImageTemplate, [aria-hidden="true"]')) continue;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
      if (r.bottom < 0 || r.top > innerHeight) continue;
      const clean = t.replace(/^[^A-Za-z]+/, '').replace(/[^A-Za-z]+$/, '');
      if (!allow.test(t) && !allow.test(clean)) out.add(t.slice(0, 80));
    }
    return [...out];
  });
}

test('TC-E01 app loads in English with 63 duas and no script errors', async ({ page }) => {
  const errors = await open(page, 'en');
  await expect(page.locator('.dua-card')).toHaveCount(63);
  for (const tab of ['quran', 'duas', 'more', 'home']) await nav(page, tab);
  expect(errors).toEqual([]);
});

test('TC-E02 app loads in Pashto with right-to-left layout and no script errors', async ({ page }) => {
  const errors = await open(page, 'ps');
  await expect(page.locator('.home-falah-text')).toHaveText('الفلاح');
  await expect(page.locator('.dua-card[data-id="1"] .translation-ps')).toHaveAttribute('dir', 'rtl');
  expect(errors).toEqual([]);
});

for (const tab of ['home', 'duas', 'quran', 'more']) {
  test(`TC-E03 Pashto "${tab}" screen shows no untranslated English`, async ({ page }) => {
    await open(page, 'ps');
    await nav(page, tab);
    await page.waitForTimeout(600);
    expect(await visibleEnglish(page)).toEqual([]);
  });
}

test('TC-E04 Pashto dua swipe card is fully on screen (RTL regression)', async ({ page }) => {
  await open(page, 'ps');
  await nav(page, 'duas');
  await page.evaluate(() => openCategory('quran'));
  await page.waitForTimeout(1000);
  const box = await page.locator('.dua-swipe-slide.slot-current').boundingBox();
  expect(box).not.toBeNull();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
});

test('TC-E05 authenticity badges are shown in Pashto', async ({ page }) => {
  await open(page, 'ps');
  await expect(page.locator('.dua-card[data-id="2"] .auth-badge')).toHaveText('قرآن');
  await expect(page.locator('.dua-card[data-id="28"] .auth-badge')).toHaveText('صحیح');
});

test('TC-E06 switching Pashto → English → Pashto restores each language fully', async ({ page }) => {
  await open(page, 'ps');
  await page.evaluate(() => toggleLanguage());
  await expect(page.locator('#skipLink')).toHaveText('Skip to Duas');
  await expect(page.locator('.dua-card[data-id="28"] .ref-text')).toHaveText('Bukhari 5741 · Muslim 2191');
  await expect(page.locator('.translation-ps')).toHaveCount(0);
  await page.evaluate(() => toggleLanguage());
  await expect(page.locator('#skipLink')).toHaveText('دعاګانو ته ورشئ');
  await expect(page.locator('.translation-ps')).toHaveCount(63);
});

test('TC-E07 prayer times are calculated for the saved location', async ({ page }) => {
  await open(page, 'en');
  await expect(page.locator('.dashboard-prayer-location')).toContainText('London');
  const times = await page.locator('#dashboardPrayerStrip').innerText();
  expect(times).not.toContain('--:--');
  expect(times).toMatch(/\d{1,2}:\d{2}/);
});

test('TC-E08 bookmarking a dua persists across reloads', async ({ page }) => {
  await open(page, 'en');
  await page.evaluate(() => toggleBookmark(5));
  await page.reload();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('crown_bookmarks') || '[]'));
  expect(saved).toContain(5);
});

test('TC-E09 Share as Image produces a 1080px-wide image', async ({ page }) => {
  await open(page, 'en');
  await page.waitForFunction(() => typeof html2canvas === 'function');
  const width = await page.evaluate(async () => {
    const t = document.getElementById('shareImageTemplate');
    t.style.opacity = '1';
    const c = await html2canvas(document.getElementById('shareImageFrame'), { scale: 1, backgroundColor: null });
    t.style.opacity = '0';
    return c.width;
  });
  expect(width).toBe(1080);
});

test('TC-E10 script injected through custom dhikr is not executed (stored XSS)', async ({ page }) => {
  const payload = JSON.stringify([{ ar: '<img src=x onerror="window.__pwned=1">', en: '<b id="inj">x</b>', target: 33 }]);
  await open(page, 'en', { crown_custom_dhikr: payload });
  await page.evaluate(() => (typeof openTasbeeh === 'function' ? openTasbeeh() : null));
  await page.waitForTimeout(800);
  const result = await page.evaluate(() => ({ pwned: !!window.__pwned, injected: !!document.getElementById('inj') }));
  expect(result).toEqual({ pwned: false, injected: false });
});

test('TC-E11 app works offline after first visit (service worker)', async ({ page, context }) => {
  await open(page, 'en');
  await page.waitForFunction(async () => !!(await navigator.serviceWorker?.getRegistration())?.active, null, { timeout: 15000 });
  await page.reload(); // let the service worker control the page
  await page.waitForTimeout(1500);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.dua-card')).toHaveCount(63);
  await context.setOffline(false);
});

test('TC-E12 Pashto category cards show their dua counts', async ({ page }) => {
  await open(page, 'ps');
  await nav(page, 'duas');
  await page.waitForTimeout(800);
  await expect(page.locator('.cat-card[data-cat="all"] .cat-card-count')).toHaveText('۶۳ دعاګانې');
  await expect(page.locator('#favoritesTileCount')).toHaveText('د ♡ کولو سره دعا خوندي کړئ');
});

test('TC-E13 changing the calculation method updates the Android reminders at once', async ({ page }) => {
  // Stands in for the bridge that the Android app adds to the page.
  await page.addInitScript(() => {
    window.__syncs = [];
    const state = { nativeReminderSupported: true, settings: null, location: null };
    const read = () => JSON.stringify(state);
    window.AndroidPrayerBridge = {
      isSupported: () => true, getStateJson: read, getStatusJson: read, requestPermissions: read,
      reportScrollTop: () => {}, openStoreUpdate: () => false,
      syncReminderState: (settings, location) => {
        state.settings = JSON.parse(settings);
        if (location) state.location = JSON.parse(location);
        window.__syncs.push(state.settings);
        return read();
      },
    };
  });
  const errors = await open(page, 'en', {
    crown_notifications: 'true',
    crown_prayer_reminders: JSON.stringify({ enabled: true, mode: 'tone', offsetMinutes: 10 }),
  });
  await page.evaluate(() => { initPrayerCalcSettings(); window.__syncs.length = 0; });
  const choose = (id, value) => page.evaluate(([i, v]) => {
    const el = document.getElementById(i);
    el.value = v;
    el.dispatchEvent(new Event('change'));
  }, [id, value]);
  const last = () => page.evaluate(() => window.__syncs[window.__syncs.length - 1]);

  await choose('prayerCalcMethod', 'Karachi');
  expect(await last()).toMatchObject({ enabled: true, offsetMinutes: 10, calcMethod: 'Karachi', madhab: 'Hanafi' });
  await choose('prayerCalcMadhab', 'Shafi');
  expect(await last()).toMatchObject({ enabled: true, offsetMinutes: 10, calcMethod: 'Karachi', madhab: 'Shafi' });
  expect(errors).toEqual([]);
});
