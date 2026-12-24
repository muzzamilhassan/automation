// docs/qa/strip-nothing-due-wording-qa.md — the Today strip says "nothing due"
// (with the next long-video day) instead of "Run is on hold" when a run held only
// because nothing was due. EARS ids in the test names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deriveStrip, nothingDueLine } from '../studio/lib/station-read.mjs';
import { STATION_KEYS } from '../studio/lib/stations.mjs';

// Thu 24 Dec 2026, the QQ run time seen live
const THU = '2026-12-24T02:37:00.000Z';
const job = (error, over = {}) => ({ id: 'j-1', channel: 'quotequarry', status: 'held', started_at: THU, finished_at: '2026-12-24T02:40:00.000Z', error, meta: {}, resumed_from_job_id: null, ...over });
const st = (key, status, over = {}) => ({ idx: 50 + STATION_KEYS.indexOf(key), name: `station:${key}`, status, started_at: THU, finished_at: THU, error: null, ...over });
// the live shape: approval held because there is nothing to approve
const liveSteps = [st('approval', 'skipped', { error: 'held: no_approved_script' })];
const notDue = (days) => `nothing due: no long video is due today (long-video days: ${days}) — no script written`;

test('W1: nothing due on Thu, days Sat/Wed → "Nothing due today — next long video Sat 26 Dec"', () => {
  const r = deriveStrip({ job: job(notDue('Sat/Wed')), steps: liveSteps });
  assert.equal(r.summary, 'Nothing due today — next long video Sat 26 Dec');
});

test('W1: today is itself a long-video day already covered (Thu/Sun on Thu) → next is Sun 27 Dec, never today', () => {
  const r = deriveStrip({ job: job(notDue('Thu/Sun'), { channel: 'money-rulebook' }), steps: liveSteps });
  assert.equal(r.summary, 'Nothing due today — next long video Sun 27 Dec');
});

test('W1: the next day is tomorrow (Fri/Mon on Thu) and a one-day list wraps a full week (Wed on Wed)', () => {
  assert.equal(deriveStrip({ job: job(notDue('Fri/Mon')), steps: liveSteps }).summary, 'Nothing due today — next long video Fri 25 Dec');
  const wed = job(notDue('Wed'), { started_at: '2026-12-23T02:37:00.000Z' });
  assert.equal(deriveStrip({ job: wed, steps: liveSteps }).summary, 'Nothing due today — next long video Wed 30 Dec');
});

test('W1: the date is the UTC run day (doc-days clock), not shifted by the viewer time zone', () => {
  // 23:30 UTC Wed is already Thu in Karachi; the pipeline counted it as Wed
  const late = job(notDue('Sat/Wed'), { started_at: '2026-12-23T23:30:00.000Z' });
  assert.equal(deriveStrip({ job: late, steps: liveSteps, timeZone: 'Asia/Karachi' }).summary, 'Nothing due today — next long video Sat 26 Dec');
});

test('W2: "today\'s video is already published" → "Today\'s video is already out"', () => {
  const r = deriveStrip({ job: job("nothing due: today's video is already published"), steps: liveSteps });
  assert.equal(r.summary, "Today's video is already out");
});

test('W3: a script already waiting → "Nothing new today — a script is already waiting for review"', () => {
  const r = deriveStrip({ job: job('nothing due: a script is already waiting for review — no new one written'), steps: liveSteps });
  assert.equal(r.summary, 'Nothing new today — a script is already waiting for review');
});

test('W4: no long-video days set → "Nothing due today — no long-video days are set"', () => {
  const r = deriveStrip({ job: job('nothing due: no long-video days are set — no script written'), steps: liveSteps });
  assert.equal(r.summary, 'Nothing due today — no long-video days are set');
});

test('W5: unreadable days → plain "Nothing due today"', () => {
  assert.equal(deriveStrip({ job: job('nothing due: no long video is due today (long-video days: ) — no script written'), steps: liveSteps }).summary, 'Nothing due today');
  assert.equal(deriveStrip({ job: job('nothing due: something new'), steps: liveSteps }).summary, 'Nothing due today');
  assert.equal(deriveStrip({ job: job(notDue('Sat/Wed'), { started_at: 'not a date' }), steps: liveSteps }).summary, 'Nothing due today');
});

test('W6: a held job without a "nothing due:" error still reads "Run is on hold"', () => {
  for (const error of [null, '', 'review hold: gate', 'review hold: generate-only run (scripts awaiting review where produced)']) {
    assert.equal(deriveStrip({ job: job(error), steps: liveSteps }).summary, 'Run is on hold', String(error));
  }
});

test('W6: failures, "Waiting for your OK", uploads and approvals still win over the nothing-due line', () => {
  const e = notDue('Sat/Wed');
  assert.match(deriveStrip({ job: job(e), steps: [st('approval', 'skipped', { error: 'held: review gate on' })] }).summary, /^Waiting for your OK/);
  assert.match(deriveStrip({ job: job(e), steps: [...liveSteps, st('render', 'failed', { error: 'boom' })] }).summary, /^Failed at /);
  assert.match(deriveStrip({ job: job(e), steps: liveSteps, intents: [{ status: 'uploaded', job_id: 'j-1', video_id: 'v', updated_at: THU }] }).summary, /^Uploaded/);
  assert.equal(deriveStrip({ job: job(e), steps: liveSteps, scripts: [{ status: 'approved', job_id: 'j-1', approval_at: THU }] }).summary, 'Approved — waiting for the video build');
  // a FAILED job with a nothing-due-looking error is still a failure
  assert.match(deriveStrip({ job: job(e, { status: 'failed' }), steps: liveSteps }).summary, /^Run failed/);
});

test('nothingDueLine is pure: null for jobs that are not held or carry another error', () => {
  assert.equal(nothingDueLine(job(notDue('Sat/Wed'), { status: 'succeeded' })), null);
  assert.equal(nothingDueLine(job('review hold: x')), null);
  assert.equal(nothingDueLine(null), null);
});
