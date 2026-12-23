// 2026-12-23 — the research-led Shorts lane (yt-daily.mjs) gets the topic-fit
// check the documentary lane got on 22 Dec, behind the per-channel kit switch
// shortsTopicFit (off by default). Spec: docs/superpowers/specs/2026-12-23-shorts-topic-fit.md,
// QA: docs/qa/shorts-topic-fit-qa.md.
//
// Fixtures only: no network, no YouTube API, no database, no AI call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pickShortSlotSeed } from '../lib/shorts-seed.mjs';
import { topicFit, pickFittingSeed, fitLogLine } from '../lib/topic-fit.mjs';
import { registryToKit, mergeBrand } from '../lib/brand-resolve.mjs';

// A copy of the real finance kit (same as tests/topic-fit.test.mjs).
const MR = {
  niche: 'Personal finance rules & money habits',
  niches: ['silent money habits', 'frugal living rules', 'debt snowball stories', 'budgeting psychology', 'first $100k blueprint', 'assets vs liabilities'],
  tags: ['personal finance', 'money tips', 'saving money', 'financial freedom', 'budgeting', 'wealth habits', 'money management', 'financial literacy', 'pay yourself first', 'money mindset', 'financial planning', 'build wealth'],
};
const fits = (v) => topicFit(v, MR).fit;
const v = (title) => ({ title, views: 1000 });
const GTA = 'How to get INFINITE Money in GTA 6 (NEW) #gta6 #moneyglitch';
const KITCHEN = '11 Kitchen Rules Americans Break That No 1950s Housewife Would Have Allowed';
const DEBT = 'How to pay off debt fast on a low income';
const SNOW = 'Why the debt snowball beats every payoff hack';
const WEALTH = '7 Money Rules to Build Wealth in 2027';

// The per-slot pick exactly as it was inline in yt-daily.mjs before this change
// (git show origin/main:yt-daily.mjs, the `for (let off = 0; …)` slot loop).
function legacyPick(waves, start, usedSeeds, themesToday, cooled) {
  let seed = null;
  for (let off = 0; off < waves.length; off++) {
    const cand = waves[(start + off) % waves.length];
    if (!usedSeeds.includes(cand.title) && !themesToday.some((t) => t.seed === cand.title)) { seed = cand; break; }
  }
  if (!seed) {
    let idx = start % waves.length;
    for (let off = 0; off < waves.length; off++) {
      const cand = waves[(idx + off) % waves.length];
      if (!cooled.includes(cand.title)) { idx = (idx + off) % waves.length; break; }
    }
    seed = waves[idx];
  }
  return seed;
}

// small deterministic PRNG so a failure is reproducible
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

test('R1: with no fit check the pick equals the old inline loop (2000 random cases)', () => {
  const r = rng(20261223);
  const pool = Array.from({ length: 12 }, (_, i) => `Trend video ${i}`);
  const sub = (p) => pool.filter(() => r() < p);
  for (let n = 0; n < 2000; n++) {
    const waves = pool.slice(0, 1 + Math.floor(r() * 10)).map(v);
    const used = sub(0.5);
    const taken = sub(0.2);
    const cooled = sub(0.4);
    const start = Math.floor(r() * 60000);
    const want = legacyPick(waves, start, used, taken.map((seed) => ({ seed })), cooled);
    assert.equal(pickShortSlotSeed(waves, start, { used, taken, cooled }), want, `case ${n}`);
    assert.equal(pickShortSlotSeed(waves, start, { used, taken, cooled, fits: null }), want, `case ${n} (fits: null)`);
  }
});

test('R2: an off-niche wave in the rotation is skipped and the next fitting one is taken', () => {
  const waves = [v(GTA), v(KITCHEN), v(DEBT), v(SNOW)];
  assert.equal(pickShortSlotSeed(waves, 0, {}).title, GTA, 'off: the rotation start, as today');
  assert.equal(pickShortSlotSeed(waves, 0, { fits }).title, DEBT, 'on: GTA and the kitchen video are skipped');
  assert.equal(pickShortSlotSeed(waves, 3, { fits }).title, SNOW, 'rotation order is kept');
  assert.equal(pickShortSlotSeed(waves, 0, { fits, used: [DEBT] }).title, SNOW, 'used fitting waves are still skipped');
  assert.equal(pickShortSlotSeed(waves, 0, { fits, taken: [DEBT] }).title, SNOW, 'an earlier slot today is still skipped');
});

test('R3: all fitting waves used — rotate over fitting waves, cooled skipped; all cooled — first fitting from the start', () => {
  const waves = [v(GTA), v(DEBT), v(KITCHEN), v(SNOW), v(WEALTH)];
  const used = [DEBT, SNOW, WEALTH];
  assert.equal(pickShortSlotSeed(waves, 2, { used }).title, KITCHEN, 'off: the unused off-niche video wins, as today');
  assert.equal(pickShortSlotSeed(waves, 2, { fits, used }).title, SNOW, 'on: fallback rotation from the start over fitting waves');
  assert.equal(pickShortSlotSeed(waves, 2, { fits, used, cooled: [SNOW] }).title, WEALTH, 'cooled fitting wave skipped');
  assert.equal(pickShortSlotSeed(waves, 2, { fits, used, cooled: [DEBT, SNOW, WEALTH] }).title, SNOW, 'all cooled: the first fitting wave from the start');
});

test('R4: nothing fits — the pick is exactly the one with the check off (a Short is never lost)', () => {
  const waves = [v(GTA), v(KITCHEN), v('Fortnite money tips')];
  for (let start = 0; start < 6; start++) {
    for (const opts of [{}, { used: [GTA] }, { used: [GTA, KITCHEN, 'Fortnite money tips'], cooled: [KITCHEN] }]) {
      assert.equal(pickShortSlotSeed(waves, start, { ...opts, fits }), pickShortSlotSeed(waves, start, opts));
    }
  }
  assert.equal(pickShortSlotSeed([], 0, { fits }), null, 'no waves = no seed (the caller only calls with waves)');
});

test('R5/R6: the Shorts log line; the documentary line is unchanged', () => {
  const opts = { lane: 'shorts', noneFit: 'keeping the usual trend pick' };
  const some = pickFittingSeed([v(GTA), v(DEBT)], [], MR);
  assert.equal(fitLogLine(some, 2, opts), `[shorts] topic fit: skipped 1 of 2 trend videos as off-niche — first: "${GTA}" (game title "GTA")`);
  const none = pickFittingSeed([v(GTA)], [], MR);
  assert.equal(fitLogLine(none, 1, opts), `[shorts] topic fit: skipped 1 of 1 trend videos as off-niche — first: "${GTA}" (game title "GTA") — none fit, keeping the usual trend pick`);
  assert.equal(fitLogLine(pickFittingSeed([v(DEBT)], [], MR), 1, opts), null, 'nothing skipped = no line');
  assert.equal(fitLogLine(none, 1), `[long] topic fit: skipped 1 of 1 trend videos as off-niche — first: "${GTA}" (game title "GTA") — none fit, using the evergreen niche angle`, 'R6: no options = the documentary line');
});

test('R1/R5/R7/R9: yt-daily picks each research slot through pickShortSlotSeed, fit check only when kit.shortsTopicFit === true', () => {
  const src = fs.readFileSync('yt-daily.mjs', 'utf8').replace(/\r\n/g, '\n'); // CRLF checkouts on Windows
  assert.ok(src.includes("import { pickShortSlotSeed } from './lib/shorts-seed.mjs';"));
  assert.doesNotMatch(src, /const cand = waves\[/, 'the inline rotation loop is gone (one shared pick)');
  const desk = src.indexOf('for (let k = themesToday.length; k < b.slots.length && deskQueue.length; k++)');
  const research = src.indexOf('if (waves.length) {');
  const gate = src.indexOf('if (b.shortsTopicFit === true) {');
  const pick = src.indexOf('const seed = pickShortSlotSeed(waves, dayIdx * b.slots.length + k, { used: usedSeeds, taken: themesToday.map((t) => t.seed), cooled: state[slug]?.cooldownSeeds || [], fits });');
  assert.ok(desk > -1 && research > desk && gate > research && pick > gate, 'owner/desk topics first and unchecked; the check sits in the research block');
  assert.match(src, /let fits = null;\n    if \(b\.shortsTopicFit === true\) \{\n      const \{ topicFit, pickFittingSeed, fitLogLine \} = await import\('\.\/lib\/topic-fit\.mjs'\);/, 'topic-fit is imported only when switched on');
  assert.ok(src.includes("const fitLine = fitLogLine(pickFittingSeed(waves, usedSeeds, b), waves.length, { lane: 'shorts', noneFit: 'keeping the usual trend pick' });"));
  assert.doesNotMatch(src, /^import .*topic-fit/m, 'no static import of the topic check');
});

test('R8: the kit switch is carried only when exactly true; absent stays absent through the merge', () => {
  const base = { slug: 'demo', label: 'Demo', niche: 'Personal finance' };
  assert.equal(registryToKit({ ...base, kit: {} }).shortsTopicFit, undefined);
  assert.equal(registryToKit({ ...base, kit: { shortsTopicFit: 'true' } }).shortsTopicFit, undefined);
  assert.equal(registryToKit({ ...base, kit: { shortsTopicFit: false } }).shortsTopicFit, undefined);
  assert.equal(registryToKit({ ...base, kit: { shortsTopicFit: true } }).shortsTopicFit, true);
  assert.equal('shortsTopicFit' in mergeBrand({ slug: 'demo', label: 'Demo' }, registryToKit({ ...base, kit: {} })), false, 'off = no key in the merged brand');
  assert.equal(mergeBrand({ slug: 'demo', label: 'Demo' }, registryToKit({ ...base, kit: { shortsTopicFit: true } })).shortsTopicFit, true);
});
