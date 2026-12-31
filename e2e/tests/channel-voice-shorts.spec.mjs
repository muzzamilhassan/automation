// ACTION (changes a live channel): where a channel's Shorts come from (Upload times drawer, clicked) and its voice (the
// Edit profile save). Rehearsal unless SET_CONFIRM=1. Leave one out to keep it.
//   SET_CHANNEL=quotequarry SET_SHORTS=generated SET_VOICE=en-US-ChristopherNeural SET_HUMAN=off [SET_CONFIRM=1] \
//     npx playwright test -c e2e/playwright.config.mjs --project=chromium tests/channel-voice-shorts
import { test, expect } from '@playwright/test';

const { SET_CHANNEL: SLUG = '', SET_SHORTS: SHORTS = '', SET_VOICE: VOICE = '', SET_HUMAN: HUMAN = '' } = process.env;
const CONFIRM = process.env.SET_CONFIRM === '1';
const LABEL = { generated: 'Made fresh each day', clips: 'Clips from long videos' };

test.use({ video: 'on', trace: 'on' });

test(`set ${SLUG || '<channel>'} Shorts ${SHORTS || 'as is'}, voice ${VOICE || 'as is'}${CONFIRM ? '' : ' (rehearsal)'}`, async ({ page }, info) => {
  test.skip(!SLUG || !(SHORTS || VOICE), 'set SET_CHANNEL and SET_SHORTS and/or SET_VOICE to run this action');
  const q = encodeURIComponent(SLUG);
  const sched = async () => (await page.request.get(`/api/channels/schedule?slug=${q}`)).json();
  const profile = async () => (await (await page.request.get(`/api/channels/profile?slug=${q}`)).json()).channel;
  const s0 = await sched();
  const p0 = await profile();
  expect(s0.schedule && p0, 'the channel can be read').toBeTruthy();
  console.log(`[set] before: Shorts ${s0.schedule.shortsSource}, voice ${p0.voice || p0.kit?.voice}, pacing ${JSON.stringify(p0.kit?.voiceProfile)}`);

  if (SHORTS) {
    expect(Object.keys(LABEL)).toContain(SHORTS);
    await page.goto(`/channels/${SLUG}`);
    await page.getByRole('button', { name: /^Upload times/ }).first().click();
    const drawer = page.getByRole('dialog');
    await expect(drawer.getByRole('group', { name: 'Long-form days' })).toBeVisible({ timeout: 30_000 });
    // the drawer shows blank defaults while it loads; saving those would wipe the real settings
    await expect(drawer.getByText(/Loading this channel's schedule/)).toHaveCount(0, { timeout: 30_000 });
    const btn = drawer.getByRole('button', { name: LABEL[SHORTS], exact: true });
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await info.attach('shorts-source.png', { body: await page.screenshot(), contentType: 'image/png' });
    if (CONFIRM && s0.schedule.shortsSource !== SHORTS) {
      const saved = page.waitForResponse((r) => r.url().includes('/api/channels/schedule') && r.request().method() !== 'GET');
      await drawer.getByRole('button', { name: /Save schedule/ }).click();
      expect((await saved).ok(), 'the schedule was saved').toBeTruthy();
    }
  }
  if (!CONFIRM) { console.log('[set] rehearsal OK. Nothing saved (SET_CONFIRM=1 to do it).'); return; }

  if (VOICE) {
    const kit = HUMAN ? { voiceProfile: { mood: 'warm', speed: 1, ...(p0.kit?.voiceProfile || {}), human: HUMAN === 'on' } } : undefined;
    const r = await page.request.post('/api/channels/profile', { data: { slug: SLUG, voice: VOICE, ...(kit ? { kit } : {}) } });
    expect(r.ok(), `voice save answered ${r.status()}`).toBeTruthy();
  }
  const s1 = await sched();
  const p1 = await profile();
  console.log(`[set] after: Shorts ${s1.schedule.shortsSource}, voice ${p1.voice}, pacing ${JSON.stringify(p1.kit?.voiceProfile)}`);
  if (SHORTS) expect(s1.schedule.shortsSource).toBe(SHORTS);
  if (VOICE) expect(p1.voice).toBe(VOICE);
  // nothing else moved
  const same = (a, b, what) => expect(JSON.stringify(b), `${what} changed`).toBe(JSON.stringify(a));
  same(s0.schedule.docDays, s1.schedule.docDays, 'long-video days'); same(s0.schedule.shortDays, s1.schedule.shortDays, 'Shorts days');
  same(s0.publish, s1.publish, 'publish times'); same(s0.gateCron, s1.gateCron, 'start time'); same(s0.autoApproveHours, s1.autoApproveHours, 'script approval');
  const keep = (k) => { const o = { ...k }; delete o.voiceProfile; return Object.fromEntries(Object.entries(o).sort()); };
  same(keep(p0.kit), keep(p1.kit), 'another channel setting'); same(p0.destinations, p1.destinations, 'destinations');
  const rd = await (await page.request.get(`/api/channels/readiness?slug=${q}`)).json();
  console.log(`[set] readiness ${(rd.readiness?.items || []).filter((i) => i.ok).length}/${(rd.readiness?.items || []).length}`);
  expect(rd.readiness?.ready, 'the channel is still ready to publish').toBeTruthy();
});
