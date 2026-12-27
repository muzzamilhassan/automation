// ACTION (changes a live channel): its name, tags and wording (the Edit profile save). Rehearsal unless SET_CONFIRM=1.
//   SET_CHANNEL=quotequarry SET_FILE=identity.json [SET_CONFIRM=1] npx playwright test -c e2e/playwright.config.mjs --project=chromium tests/channel-identity
// The file: { "label": "...", "kit": { "tagline": "...", "tags": ["..."], ... } } — only what is in it changes.
import fs from 'node:fs';
import { test, expect } from '@playwright/test';

const { SET_CHANNEL: SLUG = '', SET_FILE: FILE = '' } = process.env;
const CONFIRM = process.env.SET_CONFIRM === '1';

test(`identity of ${SLUG || '<channel>'}${CONFIRM ? '' : ' (rehearsal)'}`, async ({ page }) => {
  test.skip(!SLUG || !FILE, 'set SET_CHANNEL and SET_FILE to run this action');
  const want = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  expect(Object.keys(want).filter((k) => !['label', 'kit'].includes(k)), 'only the name and the wording').toEqual([]);
  const q = encodeURIComponent(SLUG);
  const profile = async () => (await (await page.request.get(`/api/channels/profile?slug=${q}`)).json()).channel;
  const p0 = await profile();
  expect(p0, 'the channel can be read').toBeTruthy();
  console.log(`[identity] before: ${p0.label} ${p0.handle}`);
  if (!CONFIRM) return;
  const r = await page.request.post('/api/channels/profile', { data: { slug: SLUG, ...want } });
  expect(r.ok(), `the save answered ${r.status()}`).toBeTruthy();
  const p1 = await profile();
  console.log(`[identity] after: ${p1.label} ${p1.handle}`);
  if (want.label) expect(p1.label).toBe(want.label);
  for (const [k, v] of Object.entries(want.kit || {})) expect(p1.kit[k], k).toEqual(v);
  const moved = [...new Set([...Object.keys(p0.kit), ...Object.keys(p1.kit)])].filter((k) => JSON.stringify(p0.kit[k]) !== JSON.stringify(p1.kit[k]) && !(k in (want.kit || {})) && !['label', 'handle'].includes(k));
  expect(moved, 'nothing else moved').toEqual([]);
  for (const k of ['voice', 'niche', 'autopilot', 'slots', 'destinations']) expect(JSON.stringify(p1[k]), k).toBe(JSON.stringify(p0[k]));
  const rd = await (await page.request.get(`/api/channels/readiness?slug=${q}`)).json();
  expect(rd.readiness?.ready, 'the channel is still ready to publish').toBeTruthy();
});
