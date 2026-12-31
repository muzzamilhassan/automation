import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDupTitle, normTitle, findDup, recentUploadTitles } from '../lib/dup-gate.mjs';

// Real title pairs from the Oct-09..15 investor's-compass runs (#91) — pulled
// verbatim from GH run logs 37912688508 / 38378589467 / 38700767657.
test('#91 template siblings (same template, one hook word swapped) are ALLOWED', () => {
  // Oct 15: strictest vs ultimate — 4/6 shared tokens, exactly one swapped word
  assert.equal(
    isDupTitle(
      "Warren Buffett's Strictest Rule | Investing Psychology",
      "Warren Buffett's Ultimate Rule | Investing Psychology"
    ),
    false,
    'one hook-word swap with >=3 shared tokens must not block the upload'
  );
  // Oct 13/14: unbroken vs ultimate — the same shape, blocked 2 days running
  assert.equal(
    isDupTitle(
      "Warren Buffett's Unbroken Rule | Investing Psychology",
      "Warren Buffett's Ultimate Rule | Investing Psychology"
    ),
    false
  );
});

test('true re-uploads still BLOCK: identical titles', () => {
  assert.equal(
    isDupTitle(
      "Warren Buffett's Ultimate Rule | Investing Psychology",
      "Warren Buffett's Ultimate Rule | Investing Psychology"
    ),
    true
  );
});

test('true re-uploads still BLOCK: digit-equivalent titles (#91 Oct-09 pair)', () => {
  // "Rule #1" normalizes to "rule" (digits stripped) — identical after normTitle
  assert.equal(normTitle('Rule #1 Warren Buffett Never Breaks'), 'rule warren buffett never breaks');
  assert.equal(
    isDupTitle(
      'The Rule Warren Buffett Never Breaks | Investing Psychology',
      'Rule #1 Warren Buffett Never Breaks | Investing Psychology'
    ),
    true
  );
});

test('containment (same title extended) still BLOCKS', () => {
  assert.equal(
    isDupTitle(
      "Warren Buffett's Ultimate Rule",
      "Warren Buffett's Ultimate Rule For Beginners"
    ),
    true
  );
});

test('multi-word reworks still BLOCK (the #36 near-identical collapse class)', () => {
  // two words swapped in a 9-token title: inter=7 union=11 jaccard≈0.636,
  // symmetric diff 4 — NOT a single hook-word swap, so the sibling carve-out
  // must not fire and the >= 0.6 Jaccard rule keeps blocking
  assert.equal(
    isDupTitle(
      'this boring rule quietly built warren buffett s entire fortune',
      'this boring trick quietly destroyed warren buffett s entire fortune'
    ),
    true
  );
});

test('genuinely different topics stay ALLOWED', () => {
  assert.equal(
    isDupTitle(
      'Why the Market Panics Every September | Investing Psychology',
      'The 4% Withdrawal Rule Nobody Explains | Investing Psychology'
    ),
    false
  );
});

// ---- #36: the three dead paths ----

test('#36 findDup with an undefined script title returns null (never crashes, never blocks)', () => {
  assert.equal(findDup(undefined, ['Some Title On The Channel']), null);
  assert.equal(findDup(undefined, [], []), null);
});

test('#36 containment floor: sub-3-token titles do not containment-match longer ones', () => {
  // "buffett rule" is 2 tokens — must not block via containment anymore
  assert.equal(isDupTitle('Buffett Rule', 'The Buffett Rule Explained For Beginners'), false);
  // 3+ token containment still blocks (pre-#36 behaviour preserved)
  assert.equal(isDupTitle('Warren Buffett Rule', 'The Warren Buffett Rule Explained'), true);
});

test('#36 recentUploadTitles falls back to titleHistory on API failure (gate stays closed)', async () => {
  const throwing = { channels: { list: async () => { throw new Error('quotaExceeded'); } } };
  const out = await recentUploadTitles(throwing, { fallback: ['Durable History Title | Channel'] });
  assert.deepEqual(out, ['Durable History Title | Channel']);
});

test('#36 recentUploadTitles falls back when the channel has no uploads playlist', async () => {
  const empty = { channels: { list: async () => ({ data: { items: [] } }) } };
  const out = await recentUploadTitles(empty, { fallback: ['Hist | Ch'] });
  assert.deepEqual(out, ['Hist | Ch']);
});

test('#36 recentUploadTitles still prefers live titles on success', async () => {
  const ok = {
    channels: { list: async () => ({ data: { items: [{ contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] } }) },
    playlistItems: { list: async () => ({ data: { items: [{ snippet: { title: 'Live Title | Ch' } }] } }) },
  };
  const out = await recentUploadTitles(ok, { fallback: ['Hist | Ch'] });
  assert.deepEqual(out, ['Live Title | Ch']);
});

// docs/superpowers/specs/2027-01-01-no-script-twice.md
const paged = (titles, { failAt = null, fails = 99 } = {}) => {
  let left = fails; const calls = [];
  return { calls,
    channels: { list: async () => ({ data: { items: [{ contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] } }) },
    playlistItems: { list: async ({ maxResults, pageToken }) => {
      const from = Number(pageToken || 0); calls.push(from);
      if (from === failAt && left-- > 0) throw new Error('backendError');
      const next = from + maxResults;
      return { data: { items: titles.slice(from, next).map((title) => ({ snippet: { title } })), ...(next < titles.length ? { nextPageToken: String(next) } : {}) } };
    } } };
};
test('NT1/NT3: all reads every upload; without it the newest 45 stay', async () => {
  const titles = Array.from({ length: 130 }, (_, i) => `Video ${i}`);
  assert.deepEqual(await recentUploadTitles(paged(titles), { all: true }), titles);
  assert.deepEqual(await recentUploadTitles(paged(titles)), titles.slice(0, 45));
});
test('NT2: a failing page is tried again; then what was read counts together with the history', async () => {
  const titles = Array.from({ length: 80 }, (_, i) => `Video ${i}`);
  assert.deepEqual(await recentUploadTitles(paged(titles, { failAt: 50, fails: 2 }), { all: true, wait: 0 }), titles);
  const yt = paged(titles, { failAt: 50 });
  assert.deepEqual(await recentUploadTitles(yt, { all: true, wait: 0, fallback: ['Old'] }), [...titles.slice(0, 50), 'Old']);
  assert.equal(yt.calls.length, 4);
});
test('NT1: a finished script used 100 uploads ago is not made again', async () => {
  const { nextFinished } = await import('../lib/quiet-bank.mjs'); const { PAGE_LONG_BANK } = await import('../lib/page-long-bank.mjs');
  const { PAGE_SHORTS } = await import('../lib/page-short-bank.mjs'); const { nextPageShort } = await import('../lib/page-short.mjs');
  const newer = Array.from({ length: 100 }, (_, i) => `Zebra${String.fromCharCode(97 + (i % 26))} number`);
  const yt = paged([...newer, PAGE_LONG_BANK[0].title, PAGE_SHORTS[0].title]); const now = Date.parse('2027-02-20');
  assert.equal(nextFinished(await recentUploadTitles(yt), PAGE_LONG_BANK), PAGE_LONG_BANK[0]); // the fault: 45 titles do not show it
  const every = await recentUploadTitles(yt, { all: true });
  assert.notEqual(nextFinished(every, PAGE_LONG_BANK), PAGE_LONG_BANK[0]);
  assert.notEqual(nextPageShort({ recentTitles: every, now, bank: PAGE_SHORTS })?.title, PAGE_SHORTS[0].title);
});
test('NT1: every maker picks its finished script from all titles', async () => {
  const fs = await import('node:fs'); const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const doc = read('yt-deepdive.mjs'); const picks = doc.match(/next(?:Finished|UrduDoc)\(await recentUploadTitles\(yt, \{[^:]+:/g);
  assert.equal(picks.length, 3); assert.ok(picks.every((p) => p.endsWith('{ all:')));
  const engine = read('youtube-engine.mjs');
  assert.doesNotMatch(engine, /(?:next\w+Short|bankSpeech)\([^)]*\{ recentTitles(?!: used)/);
  assert.equal(read('yt-daily.mjs').match(/usedTitles: \[\.\.\.seenThisRun, \.\.\.everyTitle\]/g).length, 2);
});
