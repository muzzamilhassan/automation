// READ-ONLY live check of the plain-English switch in the Audience drawer
// (spec docs/superpowers/specs/2026-12-20-plain-english-l2-write-simply.md E7). It never clicks Save.
//   npm run e2e -- tests/plain-english-drawer   (or: PE_CHANNEL=<slug>, default investors-compass)
import { test, expect } from '@playwright/test';

const SLUG = String(process.env.PE_CHANNEL || 'investors-compass').trim();

test(`Audience drawer shows ${SLUG}'s plain-English switch and key terms (read-only)`, async ({ page }, info) => {
  const api = await (await page.request.get(`/api/channels/profile?slug=${encodeURIComponent(SLUG)}`)).json();
  const on = api.channel?.kit?.plainEnglish === 'B1';
  const terms = Array.isArray(api.channel?.kit?.glossary) ? api.channel.kit.glossary : [];

  await page.goto(`/channels/${SLUG}`);
  await page.getByRole('button', { name: /^Audience\b/ }).first().click();
  const drawer = page.getByRole('dialog');
  const box = drawer.getByRole('checkbox', { name: /Write this channel's scripts in plain English \(B1\)/ });
  await expect(box).toBeVisible({ timeout: 30_000 });
  if (on) await expect(box).toBeChecked(); else await expect(box).not.toBeChecked();
  const area = drawer.getByRole('textbox', { name: /Key terms/ });
  await expect(area).toBeVisible();
  await expect(area).toHaveValue(terms.map((g) => `${g.term} — ${g.plain}`).join('\n'));
  await expect(drawer.getByRole('button', { name: /Save audience/ })).toBeDisabled(); // nothing edited
  info.attach('plain-english-drawer.png', { body: await page.screenshot({ fullPage: false }), contentType: 'image/png' });
  console.log(`[plain-english] ${SLUG}: switch ${on ? 'ON (B1)' : 'off'}, ${terms.length} key terms`);
  await page.keyboard.press('Escape');
});
