// Playwright for Quarry Studio (the admin panel). Usage (from the repo root):
//   npm run e2e                     # login once, then every check, Chromium
//   npm run e2e -- --project=firefox  (or webkit / all three: --project=chromium --project=firefox --project=webkit)
//   npm run e2e:ui                  # the interactive UI mode (watch, time-travel, pick locators)
//   npm run e2e:report              # the last HTML report (traces, screenshots, video)
//   npm run e2e:codegen             # record clicks in a real browser and get the code
// STUDIO_URL overrides the site (e.g. http://localhost:3000 for `npm run dev` in studio/).
// The password is read from .env (STUDIO_PASSWORD) at run time — never written anywhere.
import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';

loadEnv();
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const STATE = path.join(HERE, '.auth', 'studio.json'); // the signed-in session (git-ignored)

export default defineConfig({
  testDir: HERE,
  outputDir: path.join(HERE, '.results'),
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,         // one person's panel: no parallel writes, polite to the live site
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { outputFolder: path.join(HERE, '.report'), open: 'never' }]],
  use: {
    baseURL: process.env.STUDIO_URL || 'https://quarry-studio.vercel.app',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    viewport: { width: 1440, height: 900 },
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.mjs/ },
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, storageState: STATE }, dependencies: ['setup'], testMatch: /tests\/.*\.spec\.mjs/ },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 }, storageState: STATE }, dependencies: ['setup'], testMatch: /tests\/.*\.spec\.mjs/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 }, storageState: STATE }, dependencies: ['setup'], testMatch: /tests\/.*\.spec\.mjs/ },
    { name: 'mobile', use: { ...devices['Pixel 7'], storageState: STATE }, dependencies: ['setup'], testMatch: /tests\/.*\.spec\.mjs/ },
  ],
});
