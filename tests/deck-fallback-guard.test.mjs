// Deck fallback guard (docs/superpowers/specs/2026-12-24-deck-fallback-guard.md)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fallbackVerdict, guardDeckPlan, DECK_FALLBACK_CODE } from '../lib/fallback-guard.mjs';

const plan = (n, fallbacks) => ({ scenes: Array.from({ length: n }, () => ({ t: 'title' })), fallbacks });

test('FG1: 23 Dec ledger run (104 of 130) is held', () => {
  const v = fallbackVerdict(plan(130, 104), { env: {} });
  assert.equal(v.hold, true);
  assert.equal(v.share, 80);
  assert.equal(v.limit, 30);
});

test('FG3: 24 Dec yt-bot (1 of 64) and a plan with no fallbacks are not held', () => {
  assert.equal(fallbackVerdict(plan(64, 1), { env: {} }).hold, false);
  assert.equal(fallbackVerdict(plan(64, 0), { env: {} }).hold, false);
  assert.equal(fallbackVerdict(plan(64, undefined), { env: {} }).hold, false);
});

test('FG1: fewer than 5 fallbacks is never held, even above the share', () => {
  assert.equal(fallbackVerdict(plan(8, 4), { env: {} }).hold, false); // 50%
  assert.equal(fallbackVerdict(plan(10, 5), { env: {} }).hold, true);  // 50%, 5 fallbacks
});

test('FG1: exactly at the limit is not held; just over is', () => {
  assert.equal(fallbackVerdict(plan(100, 30), { env: {} }).hold, false);
  assert.equal(fallbackVerdict(plan(100, 31), { env: {} }).hold, true);
});

test('FG4: DECK_FALLBACK_MAX changes the limit; off switches it off; bad values mean the default', () => {
  assert.equal(fallbackVerdict(plan(100, 40), { env: { DECK_FALLBACK_MAX: '0.5' } }).hold, false);
  assert.equal(fallbackVerdict(plan(100, 60), { env: { DECK_FALLBACK_MAX: '0.5' } }).hold, true);
  assert.equal(fallbackVerdict(plan(130, 104), { env: { DECK_FALLBACK_GUARD: 'off' } }).hold, false);
  for (const bad of ['', 'abc', '-1', '2', '0']) assert.equal(fallbackVerdict(plan(100, 31), { env: { DECK_FALLBACK_MAX: bad } }).limit, 30, bad);
});

test('FG1/FG6: guardDeckPlan throws DECK_PLAN_FALLBACKS on a hold, logs one line either way', () => {
  const logs = [];
  assert.throws(() => guardDeckPlan(plan(130, 104), { env: {}, log: (m) => logs.push(m) }), (e) => {
    assert.equal(e.code, DECK_FALLBACK_CODE);
    assert.equal(e.code, 'DECK_PLAN_FALLBACKS');
    assert.match(e.message, /104 of 130/);
    assert.match(e.message, /80%/);
    return true;
  });
  assert.match(logs.at(-1), /^\[fallback-guard\] 104 of 130 scenes are fallbacks \(80%\) — limit 30%: HOLD/);
  guardDeckPlan(plan(64, 1), { env: {}, log: (m) => logs.push(m) });
  assert.match(logs.at(-1), /^\[fallback-guard\] 1 of 64 scenes are fallbacks \(2%\) — limit 30%: ok$/);
  const n = logs.length;
  guardDeckPlan(plan(64, 0), { env: {}, log: (m) => logs.push(m) });
  assert.equal(logs.length, n, 'no fallbacks → no line (FG3: log unchanged)');
});

test('FG1/FG5: diagram-episode guards the editorial plan right after planning, before the voice', () => {
  const src = fs.readFileSync(new URL('../lib/diagram-episode.mjs', import.meta.url), 'utf8');
  const iPlan = src.indexOf('const plan = editorial ? await planEditorial');
  const iGuard = src.indexOf('guardDeckPlan(plan');
  const iVoice = src.indexOf('// 2. voice');
  assert.ok(iPlan > 0 && iGuard > iPlan && iGuard < iVoice, 'guard between plan and voice');
  assert.match(src.slice(iGuard - 80, iGuard + 80), /if \(editorial\)/);
});

test('FG2: the doc lane rethrows DECK_PLAN_FALLBACKS before the storybook fallback and records deck_plan_held', () => {
  const src = fs.readFileSync(new URL('../yt-deepdive.mjs', import.meta.url), 'utf8');
  const iCatch = src.indexOf("falling back to the storybook look for this episode");
  const iHold = src.indexOf("DECK_PLAN_FALLBACKS");
  assert.ok(iHold > 0 && iHold < iCatch, 'hold branch comes before the storybook fallback');
  const branch = src.slice(iHold, iCatch);
  assert.match(branch, /code: 'deck_plan_held'/);
  assert.match(branch, /severity: 'action_required'/);
  assert.match(branch, /throw e;/);
});
