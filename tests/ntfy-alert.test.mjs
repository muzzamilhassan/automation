import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ALERT_KINDS, TITLE_MAX, asciiHeaderValue, clip, currentRunUrl, displayName,
  formatAlert, plainAscii, sendAlert,
} from '../lib/ntfy-alert.mjs';
import { channelDisplayName } from '../studio/lib/channel-display.mjs';

const ok = () => ({ ok: true, status: 200 });
const fail = () => ({ ok: false, status: 503 });

test('asciiHeaderValue strips emoji and control chars from header values', () => {
  // run 39055331728: '🏥 CI Doctor problems' in the Title header -> undici
  // "Cannot convert argument to a ByteString" -> push never sent
  assert.equal(asciiHeaderValue('🏥 CI Doctor problems'), 'CI Doctor problems');
  assert.equal(asciiHeaderValue('line1\nline2\rx'), 'line1line2x');
  assert.equal(asciiHeaderValue('plain ASCII'), 'plain ASCII');
});

test('sendAlert delivers via ntfy and logs the outcome', async () => {
  const calls = [];
  const lines = [];
  const r = await sendAlert({
    text: 'boom', title: 'Pipeline alert', topic: 'my-topic',
    fetchImpl: async (url, opts) => { calls.push({ url, opts }); return ok(); },
    execImpl: () => { throw new Error('gh must not run when ntfy works'); },
    log: (m) => lines.push(m),
  });
  assert.deepEqual(r, { channel: 'ntfy', ok: true });
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /^https:\/\/ntfy\.sh\/my-topic$/);
  assert.equal(calls[0].opts.headers.Title, 'Pipeline alert');
  assert.ok(lines.some((l) => /ntfy push: sent/.test(l)), 'outcome must be logged');
});

test('sendAlert sanitizes the ntfy Title header (ByteString class)', async () => {
  let header;
  await sendAlert({
    text: 'x', title: '🚨 Upload verification FAILED: investors-compass', topic: 't',
    fetchImpl: async (u, o) => { header = o.headers.Title; return ok(); },
    execImpl: () => { throw new Error('no gh'); },
    log: () => { },
  });
  assert.equal(header, 'Upload verification FAILED: investors-compass');
});

test('sendAlert retries ntfy then falls back to the GitHub-issue channel', async () => {
  const fetches = [];
  const gh = [];
  const r = await sendAlert({
    text: '0/1 uploads', issueSearch: 'verify-run in:title',
    issueTitle: 'verify-run: upload verification FAILED',
    topic: 't',
    fetchImpl: async () => { fetches.push(1); return fail(); },
    execImpl: (cmd, args) => { gh.push([cmd, ...args]); return ''; },
    sleep: async () => { },
    log: () => { },
  });
  assert.deepEqual(r, { channel: 'github-issue', ok: true });
  assert.equal(fetches.length, 3, 'must retry before falling back');
  const actions = gh.filter((c) => c[1] === 'issue' && ['comment', 'create'].includes(c[2]));
  assert.equal(actions.length, 1, 'exactly one issue action after the search');
});

test('audit 2026-11-13 #4: a 429 honours Retry-After (capped) instead of the fixed backoff', async () => {
  const sleeps = [];
  let n = 0;
  const r = await sendAlert({
    text: 'x', topic: 't',
    fetchImpl: async () => (++n === 1
      ? { ok: false, status: 429, headers: new Headers({ 'Retry-After': '7' }) }
      : { ok: false, status: 429, headers: new Headers({ 'Retry-After': '999' }) }),
    sleep: async (ms) => { sleeps.push(ms); },
    log: () => { },
  });
  assert.equal(r.ok, false);
  assert.deepEqual(sleeps, [7000, 30000], 'Retry-After seconds are honoured, capped at 30s');
});

test('sendAlert with NO topic never returns silently — goes straight to fallback', async () => {
  const gh = [];
  const lines = [];
  const r = await sendAlert({
    text: 'alert', issueTitle: 'verify-run FAILED',
    topic: '',
    fetchImpl: async () => { throw new Error('fetch must not be called without a topic'); },
    execImpl: (cmd, args) => { gh.push([cmd, ...args]); return ''; },
    log: (m) => lines.push(m),
  });
  assert.deepEqual(r, { channel: 'github-issue', ok: true });
  assert.ok(lines.some((l) => /no NTFY_TOPIC/.test(l)), 'missing topic must be logged loudly');
});

test('sendAlert returns ok:false (never throws) when every channel fails', async () => {
  const lines = [];
  const r = await sendAlert({
    text: 'x', topic: 't',
    fetchImpl: async () => { throw new Error('network down'); },
    execImpl: () => { throw new Error('gh: not logged in'); },
    sleep: async () => { },
    log: (m) => lines.push(m),
  });
  assert.deepEqual(r, { channel: 'none', ok: false });
  assert.ok(lines.some((l) => /all channels failed/.test(l)), 'dead end must be logged');

  // fallback configured but gh itself fails -> still a logged dead end
  const lines2 = [];
  const r2 = await sendAlert({
    text: 'x', topic: 't', issueTitle: 'alert',
    fetchImpl: async () => { throw new Error('network down'); },
    execImpl: () => { throw new Error('gh: not logged in'); },
    sleep: async () => { },
    log: (m) => lines2.push(m),
  });
  assert.deepEqual(r2, { channel: 'none', ok: false });
  assert.ok(lines2.some((l) => /fallback failed/.test(l)), 'gh failure must be logged');
});

// ---- ONE message shape for every push --------------------------------------
// Owner report 2026-12-08: "all notifications on the ntfy app are not
// understandable". There was no format — ~35 call sites each hand-wrote a
// title and body in developer vocabulary ([action_required] code:, channel:,
// evidence:, slugs, env-var names, spec codes). These tests pin the fix:
// every push reads "<Channel>: <what happened>", then plain words, then
// "What to do:". formatAlert is what sendAlert puts on the wire.

const quiet = () => { };
function captured() {
  const calls = [];
  return { calls, fetchImpl: async (url, opts) => { calls.push({ url, opts }); return ok(); } };
}

test('formatAlert: every push reads the same way — "<Channel>: <what happened>", plain words, then "What to do:"', () => {
  const p = formatAlert({
    kind: 'problem', channel: 'investors-compass', channelName: "Investor's Compass",
    title: "today's long video was not made",
    message: "Today's long video did not finish rendering, so nothing was published.",
    action: 'Open the run log to see why. The next run tries again on its own.',
    url: 'https://github.com/o/r/actions/runs/1', urlLabel: 'run log',
  });
  assert.equal(p.title, "Investor's Compass: today's long video was not made");
  assert.equal(p.body, [
    "Today's long video did not finish rendering, so nothing was published.",
    'What to do: Open the run log to see why. The next run tries again on its own.',
    'Tap to open: run log.',
  ].join('\n\n'));
  assert.equal(p.url, 'https://github.com/o/r/actions/runs/1');
});

test('formatAlert: a system-wide push (no channel) is just the headline', () => {
  const p = formatAlert({ kind: 'problem', title: "last night's database backup failed", message: 'The database was not backed up last night.' });
  assert.equal(p.title, "last night's database backup failed");
  assert.equal(p.body, 'The database was not backed up last night.');
});

test('formatAlert: never the old log shape — no "[severity] code:" prefix, no channel:/severity:/evidence: lines, no slug', () => {
  const p = formatAlert({
    kind: 'problem', channel: 'yt-bot', channelName: 'Behind The AI Bill',
    title: "today's run failed", message: 'The run stopped with an error, so nothing more was made or uploaded.',
    action: 'Open the run log.', details: 'run 44656112937, failed step: Install Node Dependencies',
  });
  const shown = `${p.title}\n${p.body}`;
  for (const bad of ['[', 'channel:', 'severity:', 'evidence:', 'yt-bot', 'code']) {
    assert.ok(!shown.includes(bad), `the phone must not be shown "${bad}" — got: ${shown}`);
  }
});

test('formatAlert: technical detail never reaches the phone body (it rides to the run log and the issue fallback)', () => {
  const p = formatAlert({ title: 'a video is missing', message: 'The run said a video uploaded, but YouTube does not have it.', details: 'googleapis 401 {"error":"invalid_grant"} video_id=dQw4w9WgXcQ' });
  assert.ok(!p.body.includes('invalid_grant'));
  assert.ok(!p.body.includes('dQw4'));
});

test('formatAlert: a message may be a few short paragraphs — each gets its own line (what happened, then what it means)', () => {
  const p = formatAlert({ title: 'a video is missing', message: ['The run said a video uploaded, but YouTube does not have it.', 'It is not live.'], action: 'Run that day again.' });
  assert.equal(p.body, 'The run said a video uploaded, but YouTube does not have it.\n\nIt is not live.\n\nWhat to do: Run that day again.');
  // a paragraph that would not fit the cap is dropped rather than half-shown
  assert.equal(formatAlert({ title: 'x', message: ['', null, 'only this one'] }).body, 'only this one');
});

test('formatAlert: nothing to do and no link → just the message (no empty "What to do:" or "Tap" lines)', () => {
  const p = formatAlert({ kind: 'success', title: 'new long video is scheduled', message: '"Why Banks Fear Bitcoin" is uploaded and goes public on Dec 9.' });
  assert.equal(p.body, '"Why Banks Fear Bitcoin" is uploaded and goes public on Dec 9.');
  assert.equal(p.url, null);
});

test('displayName: a channel is called what a person knows it by — explicit label, else the slug read as words', () => {
  assert.equal(displayName('yt-bot', { 'yt-bot': 'Behind The AI Bill' }), 'Behind The AI Bill');
  // ALL-CAPS labels are title-cased by the Studio's own display rule
  assert.equal(displayName('quotequarry', { quotequarry: 'QUOTE QUARRY' }), 'Quote Quarry');
  assert.equal(displayName('brand-new-channel'), 'Brand New Channel', 'a slug the registry does not know reads as words');
  assert.equal(displayName('some_new_channel'), 'Some New Channel');
  assert.equal(displayName(''), '');
  assert.equal(displayName(null), '');
});

test('formatAlert: a channel slug is shown as its real name from the channel registry', () => {
  const any = JSON.parse(fs.readFileSync(new URL('../yt-mcp/studio-channels.json', import.meta.url), 'utf8')).channels.find((c) => c && c.label);
  assert.ok(any, 'the repo registry carries labelled channels');
  const p = formatAlert({ channel: any.slug, title: 'x' });
  assert.equal(p.title, `${channelDisplayName(any.label, any.slug)}: x`);
  assert.equal(formatAlert({ channel: any.slug, title: 'x', channelName: 'Chosen Name' }).title, 'Chosen Name: x', 'an explicit name wins');
});

test('clip stays short and readable: a whole sentence when one fits, else a whole word, then "…" (never mid-word)', () => {
  const sentence = `${'B'.repeat(150)}. ${'word '.repeat(100).trim()}`;
  assert.equal(clip(sentence, 240), `${'B'.repeat(150)}.`, 'a complete sentence that fits is kept as is');
  const words = clip('word '.repeat(100).trim(), 40);
  assert.ok(words.length <= 40, `cut to the limit: ${words.length}`);
  assert.ok(words.endsWith('word…'), `cut at a word edge: "${words}"`);
  assert.equal(clip('short text', 240), 'short text');
  assert.equal(clip('line one\nline two  spaced', 240), 'line one line two spaced', 'one paragraph — a push is not a log dump');
  assert.equal(clip(null, 240), '');
});

test('the title stays one line: "<Channel>: <what happened>" is cut at a word edge within the title budget', () => {
  const p = formatAlert({ channel: 'sample-channel', title: 'word '.repeat(60).trim() });
  assert.ok(p.title.length <= TITLE_MAX, `title is ${p.title.length} chars`);
  assert.match(p.title, /^Sample Channel: word( word)*…$/);
  assert.ok(!p.title.endsWith(' …'), 'no dangling space before the ellipsis');
});

test('titles keep their punctuation: an em dash becomes "-" instead of being deleted (deleted dashes glued words: "exhausted Short skipped")', () => {
  assert.equal(plainAscii('clip queue exhausted — Short skipped'), 'clip queue exhausted - Short skipped');
  assert.equal(plainAscii('today’s “video”…'), 'today\'s "video"...');
  assert.equal(plainAscii('🏥 CI Doctor problems'), 'CI Doctor problems', 'an emoji still cannot ride a header — it rides the Tags header instead');
  assert.equal(plainAscii(null), '');
});

test('each kind has its own icon; alerts stay exactly as loud as today (high), notices keep the old raw-fetch default', () => {
  assert.deepEqual(Object.keys(ALERT_KINDS), ['problem', 'warning', 'info', 'success']);
  assert.equal(formatAlert({ kind: 'problem', title: 'x' }).tags, 'rotating_light');
  assert.equal(formatAlert({ kind: 'problem', title: 'x' }).priority, 'high');
  assert.equal(formatAlert({ kind: 'warning', title: 'x' }).tags, 'warning');
  assert.equal(formatAlert({ kind: 'warning', title: 'x' }).priority, 'high');
  assert.equal(formatAlert({ kind: 'info', title: 'x' }).tags, 'information_source');
  assert.equal(formatAlert({ kind: 'info', title: 'x' }).priority, 'default');
  assert.equal(formatAlert({ kind: 'success', title: 'x' }).tags, 'white_check_mark');
  assert.equal(formatAlert({ kind: 'success', title: 'x' }).priority, 'default');
  assert.equal(formatAlert({ kind: 'nonsense', title: 'x' }).tags, 'rotating_light', 'an unknown kind is treated as a problem');
  assert.equal(formatAlert({ kind: 'problem', tag: 'lock', title: 'x' }).tags, 'lock', 'a topic icon may replace the kind icon');
  assert.equal(formatAlert({ kind: 'info', title: 'x', priority: 'low' }).priority, 'low', 'an explicit priority wins');
});

test('sendAlert puts the formatted push on the wire: ASCII Title, icon Tags, Priority, and a tap link instead of a raw URL in the body', async () => {
  const { calls, fetchImpl } = captured();
  const r = await sendAlert({
    kind: 'problem', channel: 'yt-bot', channelName: 'Behind The AI Bill',
    title: "today's run failed — Install Node Dependencies",
    message: 'The run stopped with an error.',
    action: 'Open the run log.',
    url: 'https://github.com/o/r/actions/runs/42', urlLabel: 'run log',
    topic: 't', fetchImpl, log: quiet,
  });
  assert.deepEqual(r, { channel: 'ntfy', ok: true });
  const { headers, body } = calls[0].opts;
  assert.equal(headers.Title, "Behind The AI Bill: today's run failed - Install Node Dependencies");
  assert.equal(headers.Tags, 'rotating_light');
  assert.equal(headers.Priority, 'high');
  assert.equal(headers.Click, 'https://github.com/o/r/actions/runs/42', 'the link is the tap target');
  assert.equal(body, 'The run stopped with an error.\n\nWhat to do: Open the run log.\n\nTap to open: run log.');
  assert.ok(!body.includes('https://'), 'no raw URL eats a line of the message');
});

test('sendAlert without a link sets no Click header', async () => {
  const { calls, fetchImpl } = captured();
  await sendAlert({ kind: 'warning', title: 'x', message: 'y', topic: 't', fetchImpl, log: quiet });
  assert.equal('Click' in calls[0].opts.headers, false);
});

test('sendAlert: a notice (info/success) is sent at default priority — the loudness the raw fetches always had', async () => {
  const { calls, fetchImpl } = captured();
  await sendAlert({ kind: 'success', channel: 'quotequarry', channelName: 'Quote Quarry', title: 'new long video is scheduled', message: 'It goes public tomorrow.', topic: 't', fetchImpl, log: quiet });
  assert.equal(calls[0].opts.headers.Priority, 'default');
  assert.equal(calls[0].opts.headers.Tags, 'white_check_mark');
});

test('sendAlert: the pre-format { title, text } form is still delivered unchanged (apart from the ASCII-safe title)', async () => {
  const { calls, fetchImpl } = captured();
  await sendAlert({ title: 'Pipeline alert', text: 'boom', topic: 't', fetchImpl, log: quiet });
  assert.equal(calls[0].opts.headers.Title, 'Pipeline alert');
  assert.equal(calls[0].opts.body, 'boom');
});

test("sendAlert: a body is always kept under ntfy's 4,096-byte message limit (past it ntfy turns the message into a file attachment)", async () => {
  let sent;
  await sendAlert({ title: 't', text: `${'é'.repeat(3000)}\ntail`, topic: 't', fetchImpl: async (u, o) => { sent = o; return ok(); }, log: quiet });
  assert.ok(Buffer.byteLength(sent.body, 'utf8') < 4096, `body is ${Buffer.byteLength(sent.body, 'utf8')} bytes`);
  assert.ok(sent.body.endsWith('…'), 'the cut is visible');
});

test('sendAlert: technical detail is logged for the run log, never pushed', async () => {
  const lines = [];
  const { calls, fetchImpl } = captured();
  await sendAlert({ kind: 'problem', title: 'a video is missing', message: 'YouTube does not have it.', details: 'video_id=abc123 intent 77', topic: 't', fetchImpl, log: (m) => lines.push(m) });
  assert.ok(!calls[0].opts.body.includes('abc123'));
  assert.ok(lines.some((l) => /abc123/.test(l)), 'the run log keeps the technical detail');
});

test('currentRunUrl: the GitHub Actions page of the running job, or null outside CI', () => {
  assert.equal(currentRunUrl({ GITHUB_SERVER_URL: 'https://github.com', GITHUB_REPOSITORY: 'o/r', GITHUB_RUN_ID: '77' }), 'https://github.com/o/r/actions/runs/77');
  assert.equal(currentRunUrl({ GITHUB_REPOSITORY: 'o/r', GITHUB_RUN_ID: '77' }), 'https://github.com/o/r/actions/runs/77', 'server URL defaults to github.com');
  assert.equal(currentRunUrl({ GITHUB_SERVER_URL: 'https://github.com', GITHUB_REPOSITORY: 'o/r' }), null, 'no run id = not in a run');
});

// Owner report 2026-12-08 ("all notifications are not understandable") — the
// format only holds if EVERY push goes through it. A raw fetch to ntfy.sh
// anywhere in the repo is the bug growing back: it skips the one shape, the
// channel's real name, the retries and the run-log outcome.
const REPO = new URL('../', import.meta.url);
const PUSHERS = [
  'channel-pipeline.mjs', 'ci-doctor.mjs', 'sweeper.mjs', 'verify-run.mjs',
  'yt-daily.mjs', 'yt-deepdive.mjs', 'daily-dev-digest.mjs', 'daily-excel-report.mjs',
  'longvideo/shorts-clips.mjs', 'longvideo/make-longform.mjs', 'longvideo/longform-upload.mjs',
  'thumbnails/ab-runner.mjs', 'scripts/warnings-probe.mjs',
];

test('every notifying script goes through the one sender — no raw ntfy.sh fetch is left anywhere', () => {
  for (const rel of PUSHERS) {
    const src = fs.readFileSync(new URL(rel, REPO), 'utf8');
    assert.equal(src.includes('ntfy.sh'), false, `${rel} must not talk to ntfy directly — sendAlert owns the shape`);
  }
  // the sender itself is the only place the wire is touched
  const sender = fs.readFileSync(new URL('studio/lib/ntfy-alert.mjs', REPO), 'utf8');
  const wireCalls = sender.match(/fetchImpl\(`https:\/\/ntfy\.sh/g) || [];
  assert.equal(wireCalls.length, 1, 'exactly one place builds the ntfy request');
});

test('no notifying script hand-writes a body: sendAlert is called with words, not `text`', () => {
  for (const rel of PUSHERS) {
    const src = fs.readFileSync(new URL(rel, REPO), 'utf8');
    if (!src.includes('sendAlert(')) continue;
    assert.equal(/sendAlert\(\{[^}]*\btext:/.test(src), false, `${rel} still passes a raw \`text\` body — describe it with title/message/action instead`);
  }
});

test('what the phone actually shows for a pipeline problem: channel name, plain sentence, what to do', () => {
  const p = formatAlert({
    kind: 'problem',
    channel: 'quotequarry',
    title: 'nothing was made today - the template does not fit this channel',
    message: 'Generation stopped before it started. Nothing was uploaded.',
    action: 'Open Studio, Templates and fix the match.',
  });
  assert.equal(p.title, 'Quote Quarry: nothing was made today - the template does not fit this channel');
  assert.equal(p.body, 'Generation stopped before it started. Nothing was uploaded.\n\nWhat to do: Open Studio, Templates and fix the match.');
  assert.ok(!/\[action_required\]|severity:|evidence:|quotequarry/.test(p.title + p.body), 'no developer vocabulary, no slug');
});

