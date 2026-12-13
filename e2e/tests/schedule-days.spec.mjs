// ACTION (changes a live channel): set a channel's long-video days THROUGH THE ADMIN PANEL —
// channel page -> Schedule -> "Long-form days" toggles -> Save schedule. Rehearsal unless SCHED_CONFIRM=1.
//   SCHED_CHANNEL=yt-bot SCHED_LONG_DAYS=Thu,Sun npm run e2e:schedule                 # rehearsal: toggles, stops before Save
//   SCHED_CHANNEL=yt-bot SCHED_LONG_DAYS=Thu,Sun SCHED_CONFIRM=1 npm run e2e:schedule  # saves
import { test, expect } from '@playwright/test';

const SLUG = process.env.SCHED_CHANNEL || '';
const WANT = String(process.env.SCHED_LONG_DAYS || '').split(',').map((d) => d.trim()).filter(Boolean);
const CONFIRM = process.env.SCHED_CONFIRM === '1';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

test.use({ video: 'on', trace: 'on' });

test(`set ${SLUG || '<channel>'} long-video days to ${WANT.join('+') || '<days>'}${CONFIRM ? '' : ' (rehearsal)'}`, async ({ page }, info) => {
  test.skip(!SLUG || !WANT.length, 'set SCHED_CHANNEL and SCHED_LONG_DAYS to run this action');
  expect(WANT.every((d) => DAYS.includes(d)), `days must be among ${DAYS.join(',')}`).toBeTruthy();
  const shot = async (label) => info.attach(label, { body: await page.screenshot({ fullPage: false }), contentType: 'image/png' });

  await page.goto(`/channels/${SLUG}`);
  await page.getByRole('button', { name: /^Schedule\b/ }).first().click();
  const drawer = page.getByRole('dialog');
  const group = drawer.getByRole('group', { name: 'Long-form days' });
  await expect(group).toBeVisible({ timeout: 30_000 });
  await shot('1-schedule-before.png');

  for (const d of DAYS) {
    const btn = group.getByRole('button', { name: d, exact: true });
    const on = (await btn.getAttribute('aria-pressed')) === 'true';
    if (on !== WANT.includes(d)) await btn.click();
  }
  for (const d of DAYS) await expect(group.getByRole('button', { name: d, exact: true })).toHaveAttribute('aria-pressed', String(WANT.includes(d)));
  await shot('2-days-set.png');

  if (!CONFIRM) { console.log(`[schedule] rehearsal OK: ${SLUG} long-form days would be ${WANT.join(', ')}. Not saved.`); return; }

  const saveResp = page.waitForResponse((r) => r.url().includes('/api/channels/schedule') && r.request().method() !== 'GET');
  await drawer.getByRole('button', { name: /Save schedule/ }).click();
  const res = await saveResp;
  expect(res.ok(), `save answered ${res.status()}`).toBeTruthy();
  await shot('3-saved.png');
  const back = await (await page.request.get(`/api/channels/schedule?slug=${encodeURIComponent(SLUG)}`)).json();
  await info.attach('schedule-after.json', { body: JSON.stringify(back, null, 2), contentType: 'application/json' });
  console.log(`[schedule] saved: ${SLUG} long-form days = ${JSON.stringify(back.schedule?.docDays)}`);
  expect([...(back.schedule?.docDays || [])].sort()).toEqual([...WANT].sort());
});
