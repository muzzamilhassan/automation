// Investor's Compass: set "Rewrite hard sentences" to Shadow and add the topic words THROUGH THE PANEL
// (spec docs/superpowers/specs/2026-12-23-ic-panel-controls.md E1). Manage → Audience → pick Shadow → type the
// topic words → Save → reload the page → reopen the drawer and read it back, plus the panel API.
// Without IC_PANEL_CONFIRM=1 it only rehearses (picks, types, checks, Undo — never saves).
// Sign-in is the one-attempt setup project (e2e/auth.setup.mjs); the config has retries: 0, so a login is never retried.
//   IC_PANEL_CONFIRM=1 npx playwright test -c e2e/playwright.config.mjs --project=chromium tests/ic-panel-controls --headed
// Optional: IC_PANEL_CHANNEL (default investors-compass), IC_TOPIC_WORDS (comma list, default gold,AI bubble,trading,trader).
import { test, expect } from '@playwright/test';

const SLUG = String(process.env.IC_PANEL_CHANNEL || 'investors-compass').trim();
const WORDS = String(process.env.IC_TOPIC_WORDS || 'gold,AI bubble,trading,trader').split(',').map((w) => w.trim()).filter(Boolean);
const CONFIRM = process.env.IC_PANEL_CONFIRM === '1';

test.use({ video: 'on', trace: 'on', launchOptions: { slowMo: 250 } });
test.describe.configure({ retries: 0 });
test.setTimeout(5 * 60_000);

const openDrawer = async (page) => {
  await page.goto(`/channels/${SLUG}`);
  await page.getByRole('button', { name: /^Audience\b/ }).first().click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByRole('checkbox', { name: /Write this channel's scripts in plain English \(B1\)/ })).toBeEnabled({ timeout: 30_000 });
  return drawer;
};

test(`${SLUG}: rewrite mode Shadow + topic words${CONFIRM ? '' : ' (rehearsal)'}`, async ({ page }, info) => {
  const shot = async (label) => info.attach(`${SLUG}-${label}`, { body: await page.screenshot({ fullPage: false }), contentType: 'image/png' });
  const before = (await (await page.request.get(`/api/channels/profile?slug=${encodeURIComponent(SLUG)}`)).json()).channel?.kit || {};
  test.skip(before.plainEnglish !== 'B1', `plain English is not on for ${SLUG} — the rewrite choice is hidden; switch it on first (tests/set-plain-english)`);

  let drawer = await openDrawer(page);
  const rewrite = drawer.getByRole('combobox', { name: 'Rewrite hard sentences' });
  await expect(rewrite).toBeVisible();
  await rewrite.selectOption('shadow');
  const box = drawer.getByRole('textbox', { name: /Topic words/ });
  const had = String(await box.inputValue()).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const want = [...had, ...WORDS.filter((w) => !had.some((h) => h.toLowerCase() === w.toLowerCase()))];
  await box.fill(want.join('\n'));
  await expect(drawer.getByText(/One per line\. A trending video whose title/)).toBeVisible(); // the list parses
  await shot('1-typed.png');

  if (!CONFIRM) { await drawer.getByRole('button', { name: 'Undo changes' }).click(); await page.keyboard.press('Escape'); console.log(`[ic-panel] ${SLUG}: rehearsal, not saved`); return; }

  const saveResp = page.waitForResponse((r) => r.url().includes('/api/channels/profile') && r.request().method() === 'POST');
  await drawer.getByRole('button', { name: /Save audience/ }).click();
  const res = await saveResp;
  expect(res.ok(), `save answered ${res.status()} ${await res.text().catch(() => '')}`).toBeTruthy();
  await expect(drawer.getByRole('status').filter({ hasText: /Hard sentences: a simpler version is stored/ })).toBeVisible({ timeout: 30_000 });
  await shot('2-saved.png');
  await page.keyboard.press('Escape');

  // reload and read the saved state back from the drawer
  await page.reload();
  drawer = await openDrawer(page);
  await expect(drawer.getByRole('combobox', { name: 'Rewrite hard sentences' })).toHaveValue('shadow');
  await expect(drawer.getByRole('textbox', { name: /Topic words/ })).toHaveValue(want.join('\n'));
  await shot('3-reloaded.png');
  await page.keyboard.press('Escape');

  const kit = (await (await page.request.get(`/api/channels/profile?slug=${encodeURIComponent(SLUG)}`)).json()).channel?.kit || {};
  expect(kit.plainEnglishRewrite, 'the panel reads back shadow').toBe('shadow');
  expect(kit.topicWords, 'the panel reads back the topic words').toEqual(want);
  expect(kit.plainEnglish, 'plain English is unchanged').toBe('B1');
  expect(String(kit.audience || '').trim(), 'the audience is unchanged').toBe(String(before.audience || '').trim());
  expect(kit.glossary || null, 'the key terms are unchanged').toEqual(before.glossary || null);
  console.log(`[ic-panel] ${SLUG}: rewrite shadow, topic words ${kit.topicWords.join(' | ')} (saved, reloaded, read back)`);
});
