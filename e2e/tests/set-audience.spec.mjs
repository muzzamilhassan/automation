// Set channels' script audience THROUGH THE PANEL (owner 2026-12-17: "do it for channel using headed browser").
// For each channel: Manage → Audience drawer → type the line → check the writer preview → Save → read it back
// from the panel API. Without AUDIENCE_CONFIRM=1 it only rehearses (types, never saves).
//   AUDIENCE_SET='{"money-rulebook":"people in the US …"}' AUDIENCE_CONFIRM=1 \
//     npx playwright test -c e2e/playwright.config.mjs --project=chromium tests/set-audience --headed
import { test, expect } from '@playwright/test';

let WANTED = {};
try { WANTED = JSON.parse(process.env.AUDIENCE_SET || '{}'); } catch { WANTED = {}; }
const CONFIRM = process.env.AUDIENCE_CONFIRM === '1';
const tidy = (v) => String(v || '').replace(/\s+/g, ' ').trim();

test.use({ video: 'on', trace: 'on', launchOptions: { slowMo: 250 } });
test.setTimeout(10 * 60_000);

test(`set script audience on ${Object.keys(WANTED).join(', ') || '<channels>'}${CONFIRM ? '' : ' (rehearsal)'}`, async ({ page }, info) => {
  test.skip(!Object.keys(WANTED).length, 'set AUDIENCE_SET to a JSON map {slug: "audience line"} to run this action');
  const results = [];
  for (const [slug, line] of Object.entries(WANTED)) {
    const want = tidy(line);
    const shot = async (label) => info.attach(`${slug}-${label}`, { body: await page.screenshot({ fullPage: false }), contentType: 'image/png' });
    await page.goto(`/channels/${slug}`);
    await page.getByRole('button', { name: /^Audience\b/ }).first().click();
    const drawer = page.getByRole('dialog');
    const box = drawer.getByRole('textbox', { name: 'Who the scripts talk to' });
    await expect(box).toBeEditable({ timeout: 30_000 });
    const before = tidy(await box.inputValue());
    await box.fill(want);
    await expect(drawer.getByText(`“for this audience: ${want}”`)).toBeVisible();
    await shot('1-typed.png');

    if (!CONFIRM) { results.push(`${slug}: "${before || '(empty)'}" -> "${want}" (rehearsal, not saved)`); await drawer.getByRole('button', { name: 'Undo changes' }).click(); await page.keyboard.press('Escape'); continue; }
    if (before === want) { results.push(`${slug}: already "${want}"`); await page.keyboard.press('Escape'); continue; }

    const saveResp = page.waitForResponse((r) => r.url().includes('/api/channels/profile') && r.request().method() === 'POST');
    await drawer.getByRole('button', { name: /Save audience/ }).click();
    const res = await saveResp;
    expect(res.ok(), `${slug}: save answered ${res.status()} ${await res.text().catch(() => '')}`).toBeTruthy();
    await expect(drawer.getByText(/Saved — the next scripts are written for this audience/)).toBeVisible({ timeout: 30_000 });
    await shot('2-saved.png');
    const back = await (await page.request.get(`/api/channels/profile?slug=${encodeURIComponent(slug)}`)).json();
    expect(tidy(back.channel?.kit?.audience), `${slug}: the panel reads back what was saved`).toBe(want);
    results.push(`${slug}: "${before || '(empty)'}" -> "${want}" (saved, read back)`);
    await page.keyboard.press('Escape');
  }
  console.log(`[audience]\n  ${results.join('\n  ')}`);
});
