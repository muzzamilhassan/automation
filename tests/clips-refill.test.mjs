// Clips lane refills itself (2026-12-22) — spec + QA: docs/qa/clips-refill-qa.md.
// DFD posted no Short from 13 Dec: an all-posted queue never self-fed (R1-R3),
// the doc-day refill sent 165 windows to the ranking and every provider failed
// (R4-R5), and a queued job's stale checkout lost the 14 Dec queue (R6-R7).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { candidateWindows, capWindows, nextUnposted } from '../lib/clipper.mjs';
import { pickOrSelfFeed, fetchWithRetry, LLM_RETRY, pickDocRun } from '../longvideo/shorts-clips.mjs';

const isDup = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const POSTED = [
  { part: 1, title: 'Avoid a pipe burst', postedAt: '2026-12-10T04:07:35.900Z' },
  { part: 2, title: 'Grocery reset', postedAt: '2026-12-11T04:07:47.940Z' },
];
const FRESH = [
  { part: 1, title: 'The card that costs you most' },
  { part: 2, title: 'Pay this one first' },
];

describe('R1-R3: post-next self-feeds when no clip is usable', () => {
  test('WHEN every queued clip is already posted THEN the lane cuts a new documentary and posts its first clip', async () => {
    let refills = 0;
    const r = await pickOrSelfFeed({
      queue: POSTED,
      pickFrom: (q) => nextUnposted(q, [], isDup),
      refill: async () => { refills++; return FRESH; },
    });
    assert.equal(refills, 1);
    assert.equal(r.refilled, true);
    assert.equal(r.pick.clip, FRESH[0]);
    assert.equal(r.queue, FRESH);
  });

  test('WHEN every unposted clip is a duplicate of a live upload THEN the lane refills before giving up', async () => {
    let refills = 0;
    const r = await pickOrSelfFeed({
      queue: [{ part: 1, title: 'Live already' }],
      pickFrom: (q) => nextUnposted(q, ['live already'], isDup),
      refill: async () => { refills++; return FRESH; },
    });
    assert.equal(refills, 1);
    assert.equal(r.pick.clip.title, 'The card that costs you most');
  });

  test('WHEN the queue still has a usable clip THEN no refill runs', async () => {
    let refills = 0;
    const queue = [POSTED[0], { part: 3, title: 'Unposted one' }];
    const r = await pickOrSelfFeed({ queue, pickFrom: (q) => nextUnposted(q, [], isDup), refill: async () => { refills++; return FRESH; } });
    assert.equal(refills, 0);
    assert.equal(r.refilled, false);
    assert.equal(r.pick.clip.title, 'Unposted one');
  });

  test('WHEN the refill finds nothing new THEN there is no pick and the refill ran exactly once (no loop)', async () => {
    let refills = 0;
    const r = await pickOrSelfFeed({ queue: POSTED, pickFrom: (q) => nextUnposted(q, [], isDup), refill: async () => { refills++; return POSTED; } });
    assert.equal(refills, 1);
    assert.equal(r.pick, null);
    assert.equal(r.refilled, true);
  });

  test('WHEN the empty-queue self-feed already ran this run THEN no second refill runs', async () => {
    let refills = 0;
    const r = await pickOrSelfFeed({ queue: POSTED, fedThisRun: true, pickFrom: (q) => nextUnposted(q, [], isDup), refill: async () => { refills++; return FRESH; } });
    assert.equal(refills, 0);
    assert.equal(r.pick, null);
  });

  test('a refill never re-posts: posted entries and live-title duplicates in the new queue are skipped', async () => {
    const refilled = [{ ...POSTED[0] }, { part: 2, title: 'Pay this one first' }, { part: 3, title: 'Brand new' }];
    const r = await pickOrSelfFeed({ queue: POSTED, pickFrom: (q) => nextUnposted(q, ['pay this one first'], isDup), refill: async () => refilled });
    assert.equal(r.pick.clip.title, 'Brand new');
    assert.deepEqual(r.pick.skipped.map((s) => s.reason), ['posted', 'dup']);
  });

  test('a refill with no queue (null/undefined) is treated as nothing new', async () => {
    const r = await pickOrSelfFeed({ queue: POSTED, pickFrom: (q) => nextUnposted(q, [], isDup), refill: async () => undefined });
    assert.equal(r.pick, null);
    assert.deepEqual(r.queue, []);
  });

  test('the documentary of the posted queue is never cut again (doneRuns/lastRunId), the newer one is', () => {
    const arts = [{ workflow_run: { id: 50729154081 }, expired: false }, { workflow_run: { id: 48247621279 }, expired: false }];
    assert.equal(pickDocRun(arts, { lastRunId: '48247621279', doneRuns: ['48247621279'] }).runId, '50729154081');
    assert.equal(pickDocRun(arts, { lastRunId: '50729154081', doneRuns: ['48247621279', '50729154081'] }).runId, null);
  });

  test('wiring: post-next picks through pickOrSelfFeed, marks the empty-queue feed, re-sweeps a refilled queue', () => {
    const src = fs.readFileSync(new URL('../longvideo/shorts-clips.mjs', import.meta.url), 'utf8');
    const post = src.slice(src.indexOf('async function postNext()'));
    assert.match(post, /fedThisRun = true/);
    assert.match(post, /await pickOrSelfFeed\(\{/);
    assert.match(post, /fedThisRun,/);
    const refillAt = post.indexOf('refill: async () =>');
    assert.ok(refillAt > 0, 'refill closure present');
    const refill = post.slice(refillAt, refillAt + 600);
    assert.match(refill, /await ensureQueue\(\)/);
    assert.match(refill, /st = loadChannelState\(slug\)/, 'the refilled state is reloaded so postedAt lands on the new entry');
    assert.match(refill, /await sweepUploaded\(\)/, 'the intent-ledger sweep runs on the refilled queue too');
    // the exhausted alert comes only after the self-feed
    assert.ok(post.indexOf('await pickOrSelfFeed({') < post.indexOf('queue exhausted (all posted'));
  });
});

describe('R4: the ranking prompt carries a bounded, evenly spread set of windows', () => {
  const win = (n, chars = 300) => Array.from({ length: n }, (_, i) => ({ i, startSec: i * 6, endSec: i * 6 + 22, durSec: 22, text: 'x'.repeat(chars) }));

  test('WHEN there are more windows than the cap THEN at most 60 go out, first and last kept, re-numbered from 0', () => {
    const all = win(165);
    const out = capWindows(all);
    assert.equal(out.length, 60);
    assert.equal(out[0].startSec, all[0].startSec);
    assert.equal(out.at(-1).startSec, all.at(-1).startSec);
    assert.deepEqual(out.map((w) => w.i), out.map((_, k) => k));
    const starts = out.map((w) => w.startSec);
    assert.ok(starts.every((s, k) => k === 0 || s > starts[k - 1]), 'in order, no duplicates');
    const gaps = starts.slice(1).map((s, k) => s - starts[k]);
    assert.ok(Math.max(...gaps) - Math.min(...gaps) <= 6, 'evenly spread (gaps differ by at most one window step)');
    assert.equal(all[5].i, 5, 'the input windows are not mutated');
  });

  test('WHEN the windows are long THEN the character budget lowers the count', () => {
    const out = capWindows(win(165, 1000), { max: 60, maxChars: 24000 });
    assert.ok(out.length <= 24, `got ${out.length}`);
    assert.ok(out.reduce((a, w) => a + w.text.length, 0) <= 24000);
  });

  test('WHEN the windows fit THEN they are returned unchanged', () => {
    const all = win(40);
    assert.deepEqual(capWindows(all), all);
    assert.deepEqual(capWindows([]), []);
  });

  test('the 21 Dec DFD documentary (165 windows, 58k chars) fits the cap', () => {
    // synthetic stand-in shaped like that transcript: 337 cues of ~3s
    const cues = Array.from({ length: 337 }, (_, k) => ({ start: k * 2.97, end: k * 2.97 + 2.9, text: 'word '.repeat(34).trim() }));
    const all = candidateWindows(cues, { minDur: 20, maxDur: 60, stepCues: 2 });
    assert.ok(all.length > 150);
    const out = capWindows(all);
    assert.ok(out.length <= 60);
    assert.ok(out.reduce((a, w) => a + w.text.length, 0) <= 24000);
  });

  test('wiring: ensure-queue ranks the capped windows and logs both counts', () => {
    const src = fs.readFileSync(new URL('../longvideo/shorts-clips.mjs', import.meta.url), 'utf8');
    assert.match(src, /const windows = capWindows\(allWindows\);/);
    assert.match(src, /candidate windows, \$\{windows\.length\} sent to the ranking/);
  });
});

describe('R5: one short retry for Gemini/Groq on 429/503', () => {
  const res = (status) => ({ ok: status >= 200 && status < 300, status });
  const seq = (...statuses) => { const calls = []; return { calls, fn: async () => { calls.push(1); return res(statuses[Math.min(calls.length - 1, statuses.length - 1)]); } }; };

  test('WHEN a provider answers 429 THEN it is tried once more after 5s and the success is used', async () => {
    const s = seq(429, 200);
    const sleeps = [];
    const r = await fetchWithRetry(s.fn, { retries: 1, sleep: async (ms) => sleeps.push(ms) });
    assert.equal(r.status, 200);
    assert.equal(s.calls.length, 2);
    assert.deepEqual(sleeps, [5000]);
  });

  test('WHEN a provider answers 503 twice THEN it gives up after one retry (bounded)', async () => {
    const s = seq(503, 503, 503);
    const sleeps = [];
    const r = await fetchWithRetry(s.fn, { retries: 1, sleep: async (ms) => sleeps.push(ms) });
    assert.equal(r.status, 503);
    assert.equal(s.calls.length, 2);
    assert.equal(sleeps.length, 1);
  });

  test('WHEN a provider answers 413 or 402 THEN there is no retry (the next provider is tried)', async () => {
    for (const code of [413, 402, 400]) {
      const s = seq(code, 200);
      const r = await fetchWithRetry(s.fn, { retries: 1, sleep: async () => assert.fail('no sleep') });
      assert.equal(r.status, code);
      assert.equal(s.calls.length, 1);
    }
  });

  test('retries: 0 (Cerebras) makes exactly one call', async () => {
    const s = seq(429, 200);
    const r = await fetchWithRetry(s.fn, { retries: 0, sleep: async () => assert.fail('no sleep') });
    assert.equal(r.status, 429);
    assert.equal(s.calls.length, 1);
  });

  test('the policy: 429/503, one retry, 5s', () => {
    assert.deepEqual([...LLM_RETRY.statuses], [429, 503]);
    assert.equal(LLM_RETRY.retries, 1);
    assert.equal(LLM_RETRY.backoffMs, 5000);
  });

  test('wiring: Gemini and Groq retry, Cerebras does not; the retry log carries no key or prompt', () => {
    const src = fs.readFileSync(new URL('../longvideo/shorts-clips.mjs', import.meta.url), 'utf8');
    const llm = src.slice(src.indexOf('async function llm(prompt)'), src.indexOf('// ---------- ffmpeg'));
    assert.match(llm, /fetchWithRetry\(/);
    assert.equal((llm.match(/LLM_RETRY\.retries\)/g) || []).length, 2, 'gemini + groq pass the retry');
    assert.match(llm, /cerebras[\s\S]*0\);/i);
    const onRetry = llm.slice(llm.indexOf('onRetry'), llm.indexOf('onRetry') + 200);
    assert.doesNotMatch(onRetry, /prompt|KEY|url/);
  });
});
