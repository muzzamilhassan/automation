// ACTION (changes a live channel): set a channel's long-video and/or Shorts days THROUGH THE ADMIN
// PANEL — channel page -> Upload times -> "Long-form days" / "Shorts days" toggles -> Save schedule.
// Rehearsal unless SCHED_CONFIRM=1. Either day list may be left out to keep it as it is.
//   SCHED_CHANNEL=yt-bot SCHED_LONG_DAYS=Thu,Sun npm run e2e:schedule                 # rehearsal: toggles, stops before Save
//   SCHED_CHANNEL=yt-bot SCHED_LONG_DAYS=Thu SCHED_SHORT_DAYS=Fri,Sat,Sun npm run e2e:schedule
//   SCHED_CHANNEL=yt-bot SCHED_LONG_DAYS=Thu SCHED_SHORT_DAYS=Fri,Sat,Sun SCHED_CONFIRM=1 npm run e2e:schedule  # saves
import { test, expect } from '@playwright/test';

const SLUG = process.env.SCHED_CHANNEL || '';
const list = (v) => (v === undefined ? null : String(v).split(',').map((d) => d.trim()).filter(Boolean));
const WANT = list(process.env.SCHED_LONG_DAYS);
const WANT_SHORT = list(process.env.SCHED_SHORT_DAYS);
const CONFIRM = process.env.SCHED_CONFIRM === '1';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const label = [WANT ? `long-video days to ${WANT.join('+') || 'none'}` : '', WANT_SHORT ? `Shorts days to ${WANT_SHORT.join('+') || 'none'}` : ''].filter(Boolean).join(', ');

test.use({ video: 'on', trace: 'on' });

test(`set ${SLUG || '<channel>'} ${label || '<days>'}${CONFIRM ? '' : ' (rehearsal)'}`, async ({ page }, info) => {
  test.skip(!SLUG || (!(WANT && WANT.length) && !WANT_SHORT), 'set SCHED_CHANNEL and SCHED_LONG_DAYS and/or SCHED_SHORT_DAYS to run this action');
  for (const w of [WANT, WANT_SHORT]) if (w) expect(w.every((d) => DAYS.includes(d)), `days must be among ${DAYS.join(',')}`).toBeTruthy();
  const shot = async (name) => info.attach(name, { body: await page.screenshot({ fullPage: false }), contentType: 'image/png' });

  // what the channel has NOW — after the save, everything but the days must come back unchanged
  const before = await (await page.request.get(`/api/channels/schedule?slug=${encodeURIComponent(SLUG)}`)).json();
  expect(before.schedule, 'could not read the current schedule').toBeTruthy();

  await page.goto(`/channels/${SLUG}`);
  await page.getByRole('button', { name: /^Upload times/ }).first().click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByRole('group', { name: 'Long-form days' })).toBeVisible({ timeout: 30_000 });
  // 2026-12-15: the drawer first renders BLANK DEFAULTS ("Made fresh each day", no days) while it
  // loads; toggling then would save those defaults over the channel's real settings. Wait it out.
  await expect(drawer.getByText(/Loading this channel's schedule/)).toHaveCount(0, { timeout: 30_000 });
  await shot('1-schedule-before.png');

  // set one day group to exactly `want`, then check every toggle reads back right
  const setGroup = async (name, want) => {
    const group = drawer.getByRole('group', { name });
    for (const d of DAYS) {
      const btn = group.getByRole('button', { name: d, exact: true });
      const on = (await btn.getAttribute('aria-pressed')) === 'true';
      if (on !== want.includes(d)) await btn.click();
    }
    for (const d of DAYS) await expect(group.getByRole('button', { name: d, exact: true })).toHaveAttribute('aria-pressed', String(want.includes(d)));
  };
  if (WANT) await setGroup('Long-form days', WANT);
  if (WANT_SHORT) await setGroup('Shorts days', WANT_SHORT);
  await shot('2-days-set.png');

  if (!CONFIRM) { console.log(`[schedule] rehearsal OK: ${SLUG} ${label} would be saved. Not saved.`); return; }

  const saveResp = page.waitForResponse((r) => r.url().includes('/api/channels/schedule') && r.request().method() !== 'GET');
  await drawer.getByRole('button', { name: /Save schedule/ }).click();
  const res = await saveResp;
  expect(res.ok(), `save answered ${res.status()}`).toBeTruthy();
  await shot('3-saved.png');
  const back = await (await page.request.get(`/api/channels/schedule?slug=${encodeURIComponent(SLUG)}`)).json();
  await info.attach('schedule-after.json', { body: JSON.stringify(back, null, 2), contentType: 'application/json' });
  console.log(`[schedule] saved: ${SLUG} long-form days = ${JSON.stringify(back.schedule?.docDays)}, Shorts days = ${JSON.stringify(back.schedule?.shortDays)}`);
  if (WANT) expect([...(back.schedule?.docDays || [])].sort()).toEqual([...WANT].sort());
  if (WANT_SHORT) expect([...(back.schedule?.shortDays || [])].sort()).toEqual([...WANT_SHORT].sort());
  // only the days changed: the Shorts source, the approval setting and the publish times did not
  expect(back.schedule?.shortsSource, 'Shorts source changed').toBe(before.schedule?.shortsSource);
  expect(JSON.stringify(back.autoApproveHours), 'script approval changed').toBe(JSON.stringify(before.autoApproveHours));
  expect(JSON.stringify(back.publish), 'publish times changed').toBe(JSON.stringify(before.publish));
});
