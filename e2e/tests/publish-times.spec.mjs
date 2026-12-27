// ACTION (changes a live channel): the times its Shorts and long videos go public (UTC), saved as the Schedule drawer
// saves them. Rehearsal unless SET_CONFIRM=1.
//   SET_CHANNEL=quotequarry SET_SHORT=21:05 SET_LONG=19:00 [SET_CONFIRM=1] npx playwright test -c e2e/playwright.config.mjs --project=chromium tests/publish-times
import { test, expect } from '@playwright/test';

const { SET_CHANNEL: SLUG = '', SET_SHORT: SHORT = '', SET_LONG: LONG = '' } = process.env;
const CONFIRM = process.env.SET_CONFIRM === '1';

test(`publish times of ${SLUG || '<channel>'}: Short ${SHORT || 'as is'}, long ${LONG || 'as is'}${CONFIRM ? '' : ' (rehearsal)'}`, async ({ page }) => {
  test.skip(!SLUG || !(SHORT || LONG), 'set SET_CHANNEL and SET_SHORT and/or SET_LONG to run this action');
  const url = `/api/channels/schedule?slug=${encodeURIComponent(SLUG)}`;
  const read = async () => (await page.request.get(url)).json();
  const a = await read();
  expect(a.schedule?.docDays, 'the schedule can be read').toBeTruthy();
  console.log(`[times] before: ${JSON.stringify(a.publish)} start ${a.gateCron}`);
  if (!CONFIRM) return;
  const { docDays, shortDays, shortsSource } = a.schedule;
  const r = await page.request.post('/api/channels/schedule', { data: { slug: SLUG, docDays, shortDays, shortsSource, ...(SHORT ? { slots: [SHORT] } : {}), ...(LONG ? { longSlot: LONG } : {}) } });
  const out = await r.json();
  expect(r.ok(), out.error || `the save answered ${r.status()}`).toBeTruthy();
  console.log(`[times] warnings: ${JSON.stringify(out.warnings)}`);
  const b = await read();
  console.log(`[times] after: ${JSON.stringify(b.publish)} start ${b.gateCron}`);
  if (SHORT) expect(b.publish.slots).toEqual([SHORT]);
  if (LONG) expect(b.publish.long).toBe(LONG);
  for (const k of ['schedule', 'gateCron', 'autoApproveHours']) expect(JSON.stringify(b[k]), `${k} changed`).toBe(JSON.stringify(a[k]));
  const rd = await (await page.request.get(`/api/channels/readiness?slug=${encodeURIComponent(SLUG)}`)).json();
  expect(rd.readiness?.ready, 'the channel is still ready to publish').toBeTruthy();
});
