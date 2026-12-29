// ACTION (changes a live channel): its name, tags and wording (the Edit profile save). Rehearsal unless SET_CONFIRM=1.
//   SET_CHANNEL=quotequarry SET_FILE=identity.json [SET_CONFIRM=1] npx playwright test -c e2e/playwright.config.mjs --project=chromium tests/channel-identity
// The file: { "label": "...", "kit": { "tagline": "...", "tags": ["..."], ... }, "destinations": { ... } } — only what is in it changes.
// destinations is saved as a whole: put every account in it, also the ones that stay (a missing one is refused here).
import fs from 'node:fs';
import { test, expect } from '@playwright/test';

const { SET_CHANNEL: SLUG = '', SET_FILE: FILE = '' } = process.env;
const CONFIRM = process.env.SET_CONFIRM === '1';

test(`identity of ${SLUG || '<channel>'}${CONFIRM ? '' : ' (rehearsal)'}`, async ({ page }) => {
  test.skip(!SLUG || !FILE, 'set SET_CHANNEL and SET_FILE to run this action');
  const want = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  expect(Object.keys(want).filter((k) => !['label', 'kit', 'destinations'].includes(k)), 'only the name, the wording and the accounts').toEqual([]);
  const q = encodeURIComponent(SLUG);
  const profile = async () => (await (await page.request.get(`/api/channels/profile?slug=${q}`)).json()).channel;
  const p0 = await profile();
  expect(p0, 'the channel can be read').toBeTruthy();
  console.log(`[identity] before: ${p0.label} ${p0.handle} ${JSON.stringify(p0.destinations)}`);
  if (want.destinations) {
    expect(Object.keys(p0.destinations || {}).filter((k) => !(k in want.destinations)), 'no account is left out').toEqual([]);
    expect(want.destinations.fbPageId, 'the Facebook Page stays the same one').toBe(p0.destinations?.fbPageId);
  }
  const ready = async () => !!(await (await page.request.get(`/api/channels/readiness?slug=${q}`)).json()).readiness?.ready;
  const wasReady = await ready(); // a channel that is still being set up is not ready before or after
  if (!CONFIRM) return;
  const r = await page.request.post('/api/channels/profile', { data: { slug: SLUG, ...want } });
  expect(r.ok(), `the save answered ${r.status()}`).toBeTruthy();
  const p1 = await profile();
  console.log(`[identity] after: ${p1.label} ${p1.handle}`);
  if (want.label) expect(p1.label).toBe(want.label);
  for (const [k, v] of Object.entries(want.kit || {})) expect(p1.kit[k], k).toEqual(v);
  const moved = [...new Set([...Object.keys(p0.kit), ...Object.keys(p1.kit)])].filter((k) => JSON.stringify(p0.kit[k]) !== JSON.stringify(p1.kit[k]) && !(k in (want.kit || {})) && !['label', 'handle', ...(want.destinations ? ['destinations'] : [])].includes(k));
  expect(moved, 'nothing else moved').toEqual([]);
  if (want.destinations) expect(p1.destinations, 'the accounts').toEqual(want.destinations);
  for (const k of ['voice', 'niche', 'autopilot', 'slots', ...(want.destinations ? [] : ['destinations'])]) expect(JSON.stringify(p1[k]), k).toBe(JSON.stringify(p0[k]));
  if (wasReady) expect(await ready(), 'the channel is still ready to publish').toBeTruthy();
});
