// Switch plain English (B1) on for ONE channel THROUGH THE PANEL, with its key terms
// (spec docs/superpowers/specs/2026-12-20-plain-english-l2-write-simply.md E7/E9; owner 2026-12-20:
// "start L2 with Investor's Compass"). Manage → Audience → tick the switch → type the key terms → Save →
// read it back from the panel API. Without PE_CONFIRM=1 it only rehearses (types, never saves).
//   PE_CHANNEL=investors-compass PE_TERMS_FILE=<file with "term — meaning" lines> PE_CONFIRM=1 \
//     npx playwright test -c e2e/playwright.config.mjs --project=chromium tests/set-plain-english --headed
import fs from 'node:fs';
import { test, expect } from '@playwright/test';

const SLUG = String(process.env.PE_CHANNEL || '').trim();
const TERMS = process.env.PE_TERMS_FILE ? fs.readFileSync(process.env.PE_TERMS_FILE, 'utf8').trim() : '';
const CONFIRM = process.env.PE_CONFIRM === '1';

test.use({ video: 'on', trace: 'on', launchOptions: { slowMo: 250 } });
test.setTimeout(5 * 60_000);

test(`switch plain English on for ${SLUG || '<channel>'}${CONFIRM ? '' : ' (rehearsal)'}`, async ({ page }, info) => {
  test.skip(!SLUG, 'set PE_CHANNEL (and PE_TERMS_FILE) to run this action');
  const shot = async (label) => info.attach(`${SLUG}-${label}`, { body: await page.screenshot({ fullPage: false }), contentType: 'image/png' });
  await page.goto(`/channels/${SLUG}`);
  await page.getByRole('button', { name: /^Audience\b/ }).first().click();
  const drawer = page.getByRole('dialog');
  const box = drawer.getByRole('checkbox', { name: /Write this channel's scripts in plain English \(B1\)/ });
  await expect(box).toBeEnabled({ timeout: 30_000 });
  const audienceBefore = String(await drawer.getByRole('textbox', { name: 'Who the scripts talk to' }).inputValue()).trim();
  await box.check();
  const area = drawer.getByRole('textbox', { name: /Key terms/ });
  await area.fill(TERMS);
  await expect(drawer.getByText(/One per line: term — simple meaning/)).toBeVisible(); // the terms parse
  await shot('1-typed.png');

  if (!CONFIRM) { await drawer.getByRole('button', { name: 'Undo changes' }).click(); await page.keyboard.press('Escape'); console.log(`[plain-english] ${SLUG}: rehearsal, not saved`); return; }

  const saveResp = page.waitForResponse((r) => r.url().includes('/api/channels/profile') && r.request().method() === 'POST');
  await drawer.getByRole('button', { name: /Save audience/ }).click();
  const res = await saveResp;
  expect(res.ok(), `save answered ${res.status()} ${await res.text().catch(() => '')}`).toBeTruthy();
  // the success message (role=status) — the checkbox label also says "plain English (B1)" (20 Dec: the first live run tripped on that)
  await expect(drawer.getByRole('status').filter({ hasText: /in plain English \(B1\)/ })).toBeVisible({ timeout: 30_000 });
  await shot('2-saved.png');
  const back = await (await page.request.get(`/api/channels/profile?slug=${encodeURIComponent(SLUG)}`)).json();
  expect(back.channel?.kit?.plainEnglish, 'the panel reads back B1').toBe('B1');
  expect((back.channel?.kit?.glossary || []).map((g) => `${g.term} — ${g.plain}`).join('\n')).toBe(TERMS.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join('\n'));
  expect(String(back.channel?.kit?.audience || '').trim(), 'the audience is unchanged').toBe(audienceBefore);
  console.log(`[plain-english] ${SLUG}: B1 on, ${back.channel.kit.glossary.length} key terms (saved, read back); audience unchanged`);
  await page.keyboard.press('Escape');
});
