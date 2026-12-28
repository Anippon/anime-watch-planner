import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: '.', testMatch: '*.spec.mjs', timeout: 90_000,
  expect: {timeout: 20_000}, workers: 1, retries: 0, forbidOnly: true,
  reporter: [['list'], ['junit',{outputFile:'../../qa-results/web/junit.xml'}],['html',{outputFolder:'../../qa-results/web/html',open:'never'}]],
  outputDir: '../../qa-results/web/results',
  use: { ...devices['Pixel 7'], browserName:'chromium', baseURL:'http://127.0.0.1:4173', timezoneId:'America/Santiago', locale:'es-CL', screenshot:'only-on-failure', trace:'retain-on-failure', serviceWorkers:'block' },
});
