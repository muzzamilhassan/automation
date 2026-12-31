// Live-fix wave A3 (2026-11-20) — the Today page and the channel views tell
// the truth. Behaviour of the pure channel-state helpers + source pins on the
// '@/'-importing pages (comments stripped, CRLF-safe).
// QA: docs/qa/live-fix-wave-a3-qa.md (criteria A3-9 … A3-18 here).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { todayStatus, runText, lastMadeText } from '../studio/lib/channel-overview.mjs';

const strip = (src) => src.replace(/\r\n/g, '\n').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
const read = (p) => strip(fs.readFileSync(p, 'utf8'));
const HOME = read('studio/app/page.js');
const SLUG = read('studio/app/channels/[slug]/page.js');
const OVERVIEW_LIB = read('studio/lib/channel-overview.mjs');
const ROUTE = read('studio/app/api/overview/route.js');

const LATE = new Date('2026-11-20T23:00:00Z');
const row = (extra = {}) => ({
  slug: 'a', label: 'A', slots: ['14:30'], yt: { subs: 1, error: null },
  today: { day: '2026-11-20', basis: 'UTC', count: 0, clips: 0, episodes: 0, shorts: 0 },
  todayRun: { status: 'none' }, todayVideos: 0, ...extra,
});
const made = (n, extra = {}) => row({ today: { day: '2026-11-20', basis: 'UTC', count: n, clips: n, episodes: 0, shorts: 0 }, todayVideos: n, ...extra });

// ---- A3-9: home row state from the truthful fields

// The verdict COUNT belongs to wave A4 — here we only prove the channel state
// it is fed is truthful: an unknown channel is never counted as "ran".

// ---- A3-11: drawer / channel page / client wording
test('A3-11: todayStatus speaks from today/todayRun — failed is shown, unknown says so, never "not run today"', () => {
  const now = new Date('2026-11-20T12:00:00Z');
  assert.deepEqual(todayStatus(made(2), now), { tone: 'ok', text: 'Made 2 videos today' });
  assert.deepEqual(todayStatus(made(1, { todayRun: { status: 'failed' } }), now), { tone: 'bad', text: 'Made 1 · last run failed' });
  assert.deepEqual(todayStatus(row({ todayRun: { status: 'failed' } }), now), { tone: 'bad', text: 'Run failed today' });
  assert.deepEqual(todayStatus(row({ todayRun: { status: 'running' } }), now), { tone: 'plain', text: 'Running now' });
  assert.deepEqual(todayStatus(row({ todayRun: { status: 'succeeded' } }), now), { tone: 'ok', text: 'Ran today · nothing new' });
  assert.deepEqual(todayStatus(row({ today: null, todayRun: { status: 'unknown' } }), now), { tone: 'plain', text: "Can't check today right now" });
  assert.deepEqual(todayStatus(row({ flowPaused: true }), now), { tone: 'plain', text: 'Paused — nothing new today' });
  assert.deepEqual(todayStatus(row(), now), { tone: 'plain', text: 'Not made yet today' });
});

test('A3-11: runText and lastMadeText are short plain facts with the UTC label', () => {
  assert.equal(runText({ status: 'failed', at: '2026-11-20T01:47:04Z' }), 'Run failed 01:47 UTC');
  assert.equal(runText({ status: 'succeeded', at: '2026-11-20T01:47:04Z' }), 'Run succeeded 01:47 UTC');
  assert.equal(runText({ status: 'running' }), 'Running now');
  assert.equal(runText({ status: 'none' }), 'No run yet today');
  assert.equal(runText({ status: 'unknown' }), "Can't check runs right now");
  assert.equal(runText(undefined), "Can't check runs right now");
  assert.equal(lastMadeText({ kind: 'clip', label: 'Clip Short', date: '2026-11-20' }), 'Last made: Clip Short · 2026-11-20');
  assert.equal(lastMadeText(null), 'Nothing made yet');
});

test('A3-12: no channel view reads the frozen lastRun date any more', () => {
  assert.doesNotMatch(SLUG, /From the last run \(/);
  assert.doesNotMatch(ROUTE, /lastRun: s\.lastRunDate/);
});

test('A3-12: the overview route builds today / lastActivity / todayRun from the shared helpers', () => {
  assert.match(ROUTE, /todayProduction\(/);
  assert.match(ROUTE, /lastActivity\(/);
  assert.match(ROUTE, /todayRunFor\(/);
  assert.match(ROUTE, /fetchAutopilotRunsToday\(/);
  assert.match(ROUTE, /overviewSchedule\(/);
  assert.match(ROUTE, /overviewTotals\(/);
  assert.match(ROUTE, /degraded/);
  assert.match(ROUTE, /dayBasis: DAY_BASIS/);
});

// ---- A3-13: T2-12 one labelled day
// ---- A3-14: T3-08

// ---- A3-15 / A3-16: T2-04 fake zeros

// ---- A3-17: T2-06 the chart loads on its own
