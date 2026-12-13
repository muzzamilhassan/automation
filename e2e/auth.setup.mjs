// Sign in to Studio ONCE and save the session for every other check.
// The login is rate-limited (a few wrong tries lock it for 10 minutes), so this makes exactly
// ONE attempt and stops on failure — it never retries a password.
import { test as setup, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { STATE } from './playwright.config.mjs';

const FRESH_MS = 12 * 60 * 60 * 1000; // a saved session younger than 12 h is reused (the panel trusts a device for 30 days)

setup('sign in to Studio', async ({ page }) => {
  if (fs.existsSync(STATE) && Date.now() - fs.statSync(STATE).mtimeMs < FRESH_MS) {
    // still signed in? one cheap check, no password sent
    const ctx = await page.context().browser().newContext({ storageState: STATE });
    const r = await ctx.request.get('/api/me');
    await ctx.close();
    if (r.ok()) return;
  }
  const password = process.env.STUDIO_PASSWORD;
  setup.skip(!password, 'STUDIO_PASSWORD is not set in .env — nothing to sign in with');
  await page.goto('/login');
  await page.locator('#studio-password').fill(password);
  await page.getByRole('button', { name: 'Open the studio' }).click();
  // success = we leave /login; a wrong password shows the error and we stop (no retry)
  const outcome = await Promise.race([
    page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20_000 }).then(() => 'in'),
    page.getByText(/Wrong password|Locked for/).waitFor({ timeout: 20_000 }).then(() => 'refused'),
  ]);
  expect(outcome, 'the panel refused the .env password — check STUDIO_PASSWORD (not retrying: the login locks after a few tries)').toBe('in');
  fs.mkdirSync(path.dirname(STATE), { recursive: true });
  await page.context().storageState({ path: STATE });
});
