// ACTION (changes live channels): set "Script approval" THROUGH THE ADMIN PANEL —
// channel page -> Upload times -> "Script approval" -> Save schedule, then reload and
// check it stuck. Spec: docs/superpowers/specs/2026-12-13-approve-right-away-design.md (AR6, AR7).
// Rehearsal (picks the choice, never saves) unless APPROVE_CONFIRM=1.
//   APPROVE_CHANNELS=all APPROVE_MODE=now npm run e2e:approval                   # rehearsal on every channel
//   APPROVE_CHANNELS=all APPROVE_MODE=now APPROVE_CONFIRM=1 npm run e2e:approval # saves
//   APPROVE_CHANNELS=yt-bot APPROVE_MODE=0 APPROVE_CONFIRM=1 npm run e2e:approval # back to "Wait for me"
// APPROVE_MODE: now | 0 (wait for me) | 1 | 2 | 4 | 8 | 24 (hours)
import { test, expect } from '@playwright/test';

const WANTED = String(process.env.APPROVE_CHANNELS || '').trim();
const MODE = String(process.env.APPROVE_MODE || '').trim();
const CONFIRM = process.env.APPROVE_CONFIRM === '1';
const MODES = ['now', '0', '1', '2', '4', '8', '24'];
const asValue = (m) => (m === 'now' ? 'now' : Number(m));

test.use({ video: 'on', trace: 'on' });
test.setTimeout(10 * 60_000);

test(`script approval -> ${MODE || '<mode>'} on ${WANTED || '<channels>'}${CONFIRM ? '' : ' (rehearsal)'}`, async ({ page }, info) => {
  test.skip(!WANTED || !MODE, 'set APPROVE_CHANNELS (a list or "all") and APPROVE_MODE to run this action');
  expect(MODES.includes(MODE), `APPROVE_MODE must be one of ${MODES.join(', ')}`).toBeTruthy();

  // "all" = every active channel the panel lists for this (owner) account
  let slugs = WANTED.split(',').map((s) => s.trim()).filter(Boolean);
  if (WANTED === 'all') {
    const any = await (await page.request.get('/api/channels/schedule?slug=yt-bot')).json();
    slugs = (any.channels || []).map((c) => c.slug);
  }
  expect(slugs.length, 'no channels found').toBeGreaterThan(0);
  console.log(`[approval] channels: ${slugs.join(', ')}`);

  const results = [];
  for (const slug of slugs) {
    const shot = async (label) => info.attach(`${slug}-${label}`, { body: await page.screenshot({ fullPage: false }), contentType: 'image/png' });
    await page.goto(`/channels/${slug}`);
    await page.getByRole('button', { name: /^Upload times/ }).first().click();
    const drawer = page.getByRole('dialog');
    const select = drawer.getByRole('combobox', { name: 'Script approval' });
    await expect(select).toBeEnabled({ timeout: 30_000 });
    const before = await select.inputValue();
    await select.selectOption(MODE);
    await expect(select).toHaveValue(MODE);
    await shot('1-picked.png');

    if (!CONFIRM) { results.push(`${slug}: ${before} -> ${MODE} (rehearsal, not saved)`); await page.keyboard.press('Escape'); continue; }
    if (before === MODE) { results.push(`${slug}: already ${MODE}`); await page.keyboard.press('Escape'); continue; }

    const saveResp = page.waitForResponse((r) => r.url().includes('/api/channels/schedule') && r.request().method() === 'POST');
    await drawer.getByRole('button', { name: /Save schedule/ }).click();
    const res = await saveResp;
    expect(res.ok(), `${slug}: save answered ${res.status()} ${await res.text().catch(() => '')}`).toBeTruthy();
    const back = await (await page.request.get(`/api/channels/schedule?slug=${encodeURIComponent(slug)}`)).json();
    expect(back.autoApproveHours, `${slug}: the panel reads back what was saved`).toBe(asValue(MODE));

    // AR6: after a reload the drawer still shows the saved choice
    await page.reload();
    await page.getByRole('button', { name: /^Upload times/ }).first().click();
    await expect(page.getByRole('dialog').getByRole('combobox', { name: 'Script approval' })).toHaveValue(MODE, { timeout: 30_000 });
    await shot('2-after-reload.png');
    results.push(`${slug}: ${before} -> ${MODE} (saved, checked after reload)`);
  }
  console.log(`[approval]\n  ${results.join('\n  ')}`);
  await info.attach('approval-results.txt', { body: results.join('\n'), contentType: 'text/plain' });
});
