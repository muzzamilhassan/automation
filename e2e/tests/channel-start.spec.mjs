// ACTION (changes a live channel): fills in what a new channel still misses (Edit profile, Thumbnails, Story shape, Schedule)
// and switches its autopilot on, with the same saves the panel makes. Rehearsal unless START_CONFIRM=1.
//   START_CHANNEL=fajrofquran START_FILE=setup.json [START_CONFIRM=1] npx playwright test -c e2e/playwright.config.mjs --project=chromium --no-deps tests/channel-start
//   START_CHANNEL=fajrofquran START_AUTOPILOT=on|off START_CONFIRM=1 ... tests/channel-start      # off = undo
// The file: { "profile": { niche, voice, kit: { thumbTemplates, storyShape } }, "schedule": { docDays, shortDays, shortsSource, slots, longSlot, gateCron, autoApproveHours } }
import fs from 'node:fs';
import { test, expect } from '@playwright/test';

const { START_CHANNEL: SLUG = '', START_FILE: FILE = '', START_AUTOPILOT: SWITCH = '' } = process.env;
const CONFIRM = process.env.START_CONFIRM === '1';

test(`set up ${SLUG || '<channel>'}${SWITCH ? `, autopilot ${SWITCH}` : ''}${CONFIRM ? '' : ' (rehearsal)'}`, async ({ page }) => {
  test.skip(!SLUG || !(FILE || SWITCH), 'set START_CHANNEL and START_FILE and/or START_AUTOPILOT to run this action');
  const q = encodeURIComponent(SLUG);
  const get = async (url) => (await page.request.get(url)).json();
  const send = async (method, url, data) => { const r = await page.request[method](url, { data }); const out = await r.json(); expect(r.ok(), out.error || `${url} answered ${r.status()}`).toBeTruthy(); return out; };
  const show = async (when) => {
    const r = (await get(`/api/channels/readiness?slug=${q}`)).readiness;
    console.log(`[start] ${when}: ${r?.done}/${r?.total}, missing: ${(r?.items || []).filter((i) => !i.ok).map((i) => i.label).join(', ') || 'nothing'}`);
    return r;
  };
  const before = (await get(`/api/channels/profile?slug=${q}`)).channel;
  expect(before, 'the channel can be read').toBeTruthy();
  console.log(`[start] ${before.label} (${before.handle}), autopilot ${before.autopilot}`);
  await show('before');
  const want = FILE ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {};
  if (!CONFIRM) return;

  if (want.profile) await send('post', '/api/channels/profile', { slug: SLUG, ...want.profile });
  if (want.schedule) {
    const out = await send('post', '/api/channels/schedule', { slug: SLUG, ...want.schedule });
    console.log(`[start] schedule notes: ${JSON.stringify(out.warnings || [])}`);
    const s = await get(`/api/channels/schedule?slug=${q}`);
    console.log(`[start] schedule: ${JSON.stringify({ ...s.schedule, ...s.publish, start: s.gateCron, approval: s.autoApproveHours })}`);
    expect([...s.schedule.docDays].sort()).toEqual([...want.schedule.docDays].sort());
    expect([...s.schedule.shortDays].sort()).toEqual([...want.schedule.shortDays].sort());
    expect([s.publish.slots, s.publish.long, s.gateCron, s.autoApproveHours]).toEqual([want.schedule.slots, want.schedule.longSlot, want.schedule.gateCron, want.schedule.autoApproveHours]);
  }
  const ready = await show('after');
  if (SWITCH) {
    if (SWITCH === 'on') expect(ready?.ready, 'everything is set').toBeTruthy();
    await send('patch', '/api/channels/flow', { slug: SLUG, on: SWITCH === 'on' });
  }
  const after = (await get(`/api/channels/profile?slug=${q}`)).channel;
  console.log(`[start] after: autopilot ${after.autopilot}, voice ${after.voice}, template ${after.kit?.templateId}`);
  expect(after.autopilot).toBe(SWITCH ? SWITCH === 'on' : before.autopilot);
  for (const [k, v] of Object.entries(want.profile || {})) if (k !== 'kit') expect(after[k], k).toBe(v);
  for (const [k, v] of Object.entries(want.profile?.kit || {})) expect(after.kit[k], k).toEqual(v);
  for (const k of ['label', 'handle', 'channelId']) expect(after[k], k).toBe(before[k]);
  for (const k of ['tags', 'niches', 'tagline', 'description']) expect(after.kit[k], k).toEqual(before.kit[k]);
});
