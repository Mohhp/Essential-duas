// End-to-end tests run the real app in a mobile-sized Chromium.
// Locally you can point at an installed Chrome with CHROME_PATH=/path/to/chrome.
const { defineConfig, devices } = require('@playwright/test');

const launchOptions = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {};

module.exports = defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e-results.json' }]],
  use: {
    baseURL: 'http://localhost:4173',
    ...devices['Pixel 7'],
    launchOptions,
    serviceWorkers: 'allow',
  },
  projects: [{ name: 'mobile-chromium' }],
  webServer: {
    command: 'python3 -m http.server 4173',
    url: 'http://localhost:4173/index.html',
    reuseExistingServer: true,
  },
});
