// Automated WCAG 2.2 A/AA checks with axe-core, plus keyboard, reflow and target-size checks.
const { test, expect } = require('@playwright/test');
const fs = require('fs');

const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const SCREENS = ['home', 'duas', 'quran', 'more'];
test.use({ bypassCSP: true, serviceWorkers: 'block' });

async function open(page, lang, theme = 'dark') {
  await page.addInitScript(([l, t]) => {
    localStorage.setItem('crown_lang', l);
    localStorage.setItem('crown_theme', t);
    localStorage.setItem('crown_onboarding_done', 'true');
    localStorage.setItem('crown_location', JSON.stringify({ lat: 51.5072, lng: -0.1276, city: 'London' }));
  }, [lang, theme]);
  await page.goto('/index.html');
  await page.waitForTimeout(800);
}
const nav = async (page, s) => { await page.locator(`.bottom-nav-item[data-nav="${s}"]`).click(); await page.waitForTimeout(500); };

for (const lang of ['en', 'ps']) {
  for (const theme of ['dark', 'light']) {
    test(`TC-A01 no automated WCAG A/AA violations: ${lang}, ${theme} theme`, async ({ page }) => {
      await open(page, lang, theme);
      await page.evaluate(AXE);
      for (const s of SCREENS) {
        await nav(page, s);
        const bad = await page.evaluate(async () => (await window.axe.run(document, {
          runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
        })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`));
        expect(bad, s).toEqual([]);
      }
    });
  }

  test(`TC-A02 no sideways scrolling at 320px wide with text at 200%: ${lang}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, lang);
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    for (const s of SCREENS) {
      await nav(page, s);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), s).toBeLessThanOrEqual(320);
    }
  });
}

test('TC-A03 main navigation works by keyboard with a visible focus outline', async ({ page }) => {
  await open(page, 'en');
  for (const s of ['duas', 'quran', 'more', 'home']) {
    await page.locator(`.bottom-nav-item[data-nav="${s}"]`).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator(`.bottom-nav-item[data-nav="${s}"]`)).toHaveClass(/active/);
  }
  await page.reload();
  await page.waitForTimeout(800);
  for (let i = 0; i < 15; i += 1) {
    await page.keyboard.press('Tab');
    const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
    expect(outline).not.toBe('none');
  }
});

test('TC-A04 every visible control is at least 24 by 24 pixels', async ({ page }) => {
  await open(page, 'en');
  for (const s of SCREENS) {
    await nav(page, s);
    const small = await page.evaluate(() => [...document.querySelectorAll('button, a[href], [role="button"]')]
      .filter((e) => e.offsetParent)
      .map((e) => [e.id || e.className, e.getBoundingClientRect()])
      .filter(([, r]) => r.width > 0 && (r.width < 24 || r.height < 24))
      .map(([n, r]) => `${n} ${Math.round(r.width)}x${Math.round(r.height)}`));
    expect(small, s).toEqual([]);
  }
});
