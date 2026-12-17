// READ-ONLY live check of the Audience drawer (owner 2026-12-17: "add an audience field to the panel").
// Opens a channel's Manage → Audience drawer and reads the box; it never types into it or clicks Save.
//   npm run e2e -- tests/audience-drawer   (or: AUDIENCE_CHANNEL=<slug>, default yt-bot)
import { test, expect } from '@playwright/test';

const SLUG = String(process.env.AUDIENCE_CHANNEL || 'yt-bot').trim();

test(`Audience drawer shows ${SLUG}'s saved audience (read-only)`, async ({ page }, info) => {
  const api = await (await page.request.get(`/api/channels/profile?slug=${encodeURIComponent(SLUG)}`)).json();
  const saved = String(api.channel?.kit?.audience || '').replace(/\s+/g, ' ').trim();

  await page.goto(`/channels/${SLUG}`);
  await page.getByRole('button', { name: /^Audience\b/ }).first().click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByText('Script audience').first()).toBeVisible({ timeout: 30_000 });
  const box = drawer.getByRole('textbox', { name: 'Who the scripts talk to' });
  await expect(box).toBeVisible({ timeout: 30_000 });
  await expect(box).toHaveValue(saved);
  if (saved) await expect(drawer.getByText(`“for this audience: ${saved}”`)).toBeVisible();
  // nothing edited → Save stays disabled
  await expect(drawer.getByRole('button', { name: /Save audience/ })).toBeDisabled();
  info.attach('audience-drawer.png', { body: await page.screenshot({ fullPage: false }), contentType: 'image/png' });
  console.log(`[audience] ${SLUG}: drawer shows "${saved || '(empty)'}"`);
  await page.keyboard.press('Escape');
});
