import { defineConfig, devices } from '@playwright/test';

// Browser tests run against the production build served beneath the same
// /Steeped-in-Trouble/ base path that GitHub Pages uses, so broken asset
// references show up as 404s here rather than after deployment.
//
// Set BASE_URL to test an existing deployment instead, e.g.
//   BASE_URL=https://libertaine.github.io/Steeped-in-Trouble/ npm run test:browser
const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 4173);
const BASE_URL = process.env.BASE_URL;
const LOOPBACK = '127.0.0.1';
export const productionWebServer = {
  command: `npm run build && npm run preview -- --host ${LOOPBACK} --port ${PORT} --strictPort`,
  url: `http://${LOOPBACK}:${PORT}/Steeped-in-Trouble/`,
  reuseExistingServer: false,
  timeout: 120_000,
};

export default defineConfig({
  testDir: 'tests/browser',
  timeout: 90_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL ?? productionWebServer.url,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /mobile[^/\\]*\.spec\.js$/ },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testIgnore: /mobile[^/\\]*\.spec\.js$/ },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] }, testMatch: /(?:mobile[^/\\]*|tabletop)\.spec\.js$/ },
  ],
  webServer: BASE_URL ? undefined : productionWebServer,
});
