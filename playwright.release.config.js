import { defineConfig } from '@playwright/test';
import base, { productionWebServer } from './playwright.config.js';

export default defineConfig({
  ...base,
  forbidOnly: true,
  retries: 0,
  failOnFlakyTests: true,
  workers: 2,
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['./tests/qualification/browser-reporter.js'],
  ],
  use: { ...base.use, baseURL: productionWebServer.url },
  webServer: productionWebServer,
});
