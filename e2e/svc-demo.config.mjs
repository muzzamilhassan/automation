// Playwright config for the TikTok review DEMO only (issue #132, slice S10).
// It is separate from e2e/playwright.config.mjs on purpose: the normal e2e
// projects only match e2e/tests/**, so `npm run e2e` never sees the demo, and
// `npm test` (node --test tests/**/*.test.mjs) never sees it either.
//
// Usage (from the repo root) — see docs/runbooks/tiktok-app-quarry-studio.md, step T2:
//   SVC_DEMO=1 npx playwright test -c e2e/svc-demo.config.mjs
// Without SVC_DEMO=1 the one test is skipped.
//
// Env (all optional unless said):
//   SVC_DEMO=1                 required, or the demo is skipped
//   SVC_DEMO_URL               the site (default https://quarry-studio.vercel.app)
//   SVC_DEMO_CDP               e.g. http://127.0.0.1:9337 — drive a plain chrome.exe started with
//                              --remote-debugging-port (Google refuses sign-in in a Playwright-launched browser)
//   SVC_DEMO_VIDEO             path to the MP4/MOV to upload (otherwise the demo waits for you to pick one)
//   SVC_DEMO_DELETE=1          really press "Delete my account" at the end (use a test account!)
//   SVC_DEMO_WAIT_POSTED_MIN   minutes to wait on My posts for "Posted" (default 0 = don't wait)
//   SVC_DEMO_LOGIN_MIN         minutes allowed for each human login (default 10)
//   SVC_DEMO_SLOWMO            ms between actions so the video is watchable (default 400)
//   SVC_DEMO_HEADLESS=1        no window (only for the local rehearsal)
//   SVC_DEMO_REHEARSAL=1       local dry run against `next start` on localhost with fake creator APIs
//                              (needs MASTER_KEY = the server's throwaway key); never for the real video
import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEMO_DIR = path.join(HERE, '.demo'); // git-ignored: the recorded videos land here

const slowMo = Number(process.env.SVC_DEMO_SLOWMO);

export default defineConfig({
  testDir: HERE,
  testMatch: /svc-demo\.spec\.mjs$/,
  outputDir: path.join(DEMO_DIR, 'results'),
  timeout: 90 * 60_000, // human logins + waiting for the post
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0, // never replay a real login or a real post
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env.SVC_DEMO_URL || 'https://quarry-studio.vercel.app',
    viewport: { width: 1280, height: 720 },
    video: { mode: 'on', size: { width: 1280, height: 720 } },
    trace: 'off', // a trace would hold cookies and page text; the video is the artefact
    screenshot: 'off',
    headless: process.env.SVC_DEMO_HEADLESS === '1',
    launchOptions: { slowMo: Number.isFinite(slowMo) && slowMo >= 0 ? slowMo : 400 },
  },
  projects: [{ name: 'svc-demo' }],
});
