// Held video: automatic same-day retry (docs/superpowers/specs/2026-12-24-held-video-retry.md HR1–HR10,
// QA docs/qa/held-video-retry-qa.md). Fake clock, fake ledger, fake GitHub, fake dispatcher — nothing real is called.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  DECK_HELD_EXIT_CODE, HELD_RETRY_MAX_HOLDS, HELD_RETRY_SPACING_MIN,
  exitIfHeld, heldOutcome, heldRetryDue, providersRefusing, readProviderHealth, runHeldRetries,
} from '../lib/held-retry.mjs';
import { DECK_FALLBACK_CODE } from '../lib/fallback-guard.mjs';
import { selectChannelsDueOrMissed } from '../lib/schedule-slot.mjs';
import { dispatchResumeRun } from '../studio/lib/review-actions.mjs';

const DAY = '2026-12-24';
const at = (hh, mm, day = DAY) => new Date(`${day}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00Z`);
const iso = (hh, mm, day = DAY) => at(hh, mm, day).toISOString();
const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const held = (count, hh, mm, extra = {}) => ({ docHeld: { date: DAY, count, at: iso(hh, mm), jobId: 'job-1' }, ...extra });

// ---------------------------------------------------------------- HR1
test('HR1: a hold maps to exit 75 (temporary failure); any other error does not exit', () => {
  assert.equal(DECK_HELD_EXIT_CODE, 75);
  const calls = [];
  const e = Object.assign(new Error('deck plan held'), { code: DECK_FALLBACK_CODE });
  exitIfHeld(e, (c) => calls.push(c));
  exitIfHeld(new Error('ffmpeg crashed'), (c) => calls.push(c));
  exitIfHeld(Object.assign(new Error('x'), { code: 'ETIMEDOUT' }), (c) => calls.push(c));
  exitIfHeld(null, (c) => calls.push(c));
  assert.deepEqual(calls, [75]);
});

test('HR1: yt-deepdive exits 75 on a hold of the approved-script (resume) path; the hold branch still rethrows (source pin, CRLF-safe)', () => {
  const s = src('yt-deepdive.mjs');
  assert.match(s, /import \{ exitIfHeld \} from '\.\/lib\/held-retry\.mjs';/);
  // the resume path: the rejection is mapped before the old exit line
  assert.match(s, /const okResume = await resumeApprovedDoc\(\{ slug, jobId: RESUME_SCRIPT_JOB, b \}\)\.catch\(\(e\) => \{ exitIfHeld\(e\); throw e; \}\);\n\s*process\.exit\(okResume \? 0 : 1\);/);
  // the same-run (ungated) path is untouched: no stored script to re-render, so it keeps exit 1 (spec HR1)
  assert.match(s, /\.catch\(async \(e\) => \{ await failOpenStations\(e\); throw e; \}\);[^\n]*\nconst \{ closeDb \}/);
  assert.equal((s.match(/exitIfHeld\(e\)/g) || []).length, 1, 'exactly one call site: the resume exit');
  const i = s.indexOf("if (e && e.code === 'DECK_PLAN_FALLBACKS')");
  assert.ok(i > 0);
  assert.match(s.slice(i, s.indexOf('falling back to the storybook look', i)), /throw e;/);
});

test('HR1: a real child process — the hold rejecting a top-level await exits 75, a crash still exits 1', async () => {
  const { spawnSync } = await import('node:child_process');
  const os = await import('node:os');
  const path = await import('node:path');
  const lib = new URL('../lib/held-retry.mjs', import.meta.url).href;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'held-exit-'));
  const run = (code) => {
    const f = path.join(dir, `c-${code || 'crash'}.mjs`);
    fs.writeFileSync(f, `import { exitIfHeld } from '${lib}';
async function resume() { const e = new Error('deck plan held'); ${code ? `e.code = '${code}';` : ''} throw e; }
const ok = await resume().catch((e) => { exitIfHeld(e); throw e; });
process.exit(ok ? 0 : 1);
`);
    return spawnSync(process.execPath, [f], { encoding: 'utf8' }).status;
  };
  assert.equal(run(DECK_FALLBACK_CODE), 75);
  assert.equal(run(null), 1);
  assert.equal(run('ETIMEDOUT'), 1);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ---------------------------------------------------------------- HR2 / HR3
test('HR2: only a hold (exit 75) of a stored approved script sets the marker; the count grows today and restarts on a new day', () => {
  const r1 = heldOutcome({ clipLastPostDate: DAY }, { today: DAY, now: at(3, 40), ep: { ok: false, status: 75 }, jobId: 'job-1' });
  assert.equal(r1.event, 'held');
  assert.equal(r1.changed, true);
  assert.deepEqual(r1.state, { clipLastPostDate: DAY, docHeld: { date: DAY, count: 1, at: iso(3, 40), jobId: 'job-1' } });
  assert.equal(r1.nextAt, iso(5, 10));
  assert.equal(r1.gaveUp, false);
  const r2 = heldOutcome(r1.state, { today: DAY, now: at(5, 30), ep: { ok: false, status: 75 }, jobId: 'job-1' });
  assert.equal(r2.state.docHeld.count, 2);
  const r3 = heldOutcome(r2.state, { today: DAY, now: at(7, 30), ep: { ok: false, status: 75 }, jobId: 'job-1' });
  assert.equal(r3.state.docHeld.count, HELD_RETRY_MAX_HOLDS);
  assert.equal(r3.gaveUp, true);
  assert.equal(r3.nextAt, null);
  const yesterday = { docHeld: { date: '2026-12-23', count: 3, at: '2026-12-23T22:00:00.000Z', jobId: 'job-0' } };
  assert.equal(heldOutcome(yesterday, { today: DAY, now: at(3, 40), ep: { ok: false, status: 75 }, jobId: 'job-1' }).state.docHeld.count, 1, 'a new day starts again at 1');
  // a hold with no stored approved script (a same-run, ungated doc): nothing to re-render without new AI calls
  const r4 = heldOutcome({}, { today: DAY, now: at(3, 40), ep: { ok: false, status: 75 }, jobId: '' });
  assert.equal(r4.event, 'held_no_script');
  assert.equal(r4.changed, false);
  assert.deepEqual(r4.state, {});
});

test('HR3: a success or ANY other failure removes the marker; a state without one is returned untouched', () => {
  const st = held(1, 3, 40, { lastRunDate: DAY });
  for (const ep of [{ ok: true, status: 0 }, { ok: false, status: 1 }, { ok: false, status: null, timedOut: true }, { ok: false, status: 2 }]) {
    const r = heldOutcome(st, { today: DAY, now: at(5, 30), ep, jobId: 'job-1' });
    assert.equal(r.event, 'cleared', JSON.stringify(ep));
    assert.deepEqual(r.state, { lastRunDate: DAY });
  }
  const plain = { lastRunDate: DAY, docFailedDate: DAY, docFailures: 1 };
  const r = heldOutcome(plain, { today: DAY, now: at(5, 30), ep: { ok: true, status: 0 }, jobId: 'job-1' });
  assert.equal(r.event, 'unchanged');
  assert.equal(r.changed, false);
  assert.deepEqual(r.state, plain);
});

test('HR2/HR3/HR4/HR8: channel-pipeline wires the doc child result into heldOutcome, names the cause, raises the give-up warning (pin)', () => {
  const s = src('channel-pipeline.mjs');
  const i = s.indexOf("const ep = runChild('yt-deepdive.mjs'");
  assert.ok(i > 0);
  const phase5 = s.slice(i, s.indexOf("} else if (SKIP_EPISODE) {", i));
  assert.match(phase5, /ep\.status === DECK_HELD_EXIT_CODE/, 'HR4: the cause names the hold');
  assert.match(phase5, /held by the deck fallback guard \(AI planner outage\)/);
  assert.match(phase5, /heldOutcome\(loadChannelState\(slug\) \|\| \{\}, \{ today, now: new Date\(\), ep, jobId: process\.env\.PIPELINE_RESUME_JOB_ID \|\| '' \}\)/);
  assert.match(phase5, /if \(ho\.changed\) saveChannelState\(slug, ho\.state\)/);
  assert.match(phase5, /code: 'deck_plan_held_gave_up'/);
  assert.match(phase5, /dedupe_key: `\$\{slug\}:deck_plan_held_gave_up:\$\{today\}`/);
});

// ---------------------------------------------------------------- HR5 pure decision
test('HR5 spacing: no retry before 90 min after the hold; due from minute 90', () => {
  assert.equal(HELD_RETRY_SPACING_MIN, 90);
  const st = held(1, 3, 40);
  assert.deepEqual(heldRetryDue(st, at(4, 5)), { due: false, reason: 'too_soon', jobId: 'job-1', count: 1, at: iso(3, 40), nextAt: iso(5, 10) });
  assert.equal(heldRetryDue(st, at(5, 9)).due, false);
  assert.equal(heldRetryDue(st, at(5, 10)).due, true);
  assert.equal(heldRetryDue(st, at(5, 35)).reason, 'due');
});

test('HR5 cap: no retry after the 3rd hold; yesterday\'s marker and a broken marker are ignored', () => {
  assert.equal(heldRetryDue(held(2, 3, 40), at(9, 0)).due, true);
  assert.equal(heldRetryDue(held(3, 3, 40), at(9, 0)).reason, 'cap_reached');
  assert.equal(heldRetryDue({ docHeld: { date: '2026-12-23', count: 1, at: '2026-12-23T20:00:00.000Z', jobId: 'j' } }, at(0, 5)).reason, 'not_today');
  assert.equal(heldRetryDue({ docHeld: { date: DAY, count: 1, at: 'garbage', jobId: 'j' } }, at(9, 0)).reason, 'bad_marker');
  assert.equal(heldRetryDue({ docHeld: { date: DAY, count: 1, at: iso(3, 0) } }, at(9, 0)).reason, 'bad_marker');
  assert.equal(heldRetryDue({}, at(9, 0)).reason, 'no_marker');
  assert.equal(heldRetryDue(undefined, at(9, 0)).reason, 'no_marker');
});

// ---------------------------------------------------------------- HR7
test('HR7: plainly refusing = 3+ refused in 2 min (the M3 busy rule) OR 3+ refused and none answered in 30 min; unreadable never blocks', () => {
  assert.equal(providersRefusing({ readable: true, recent_fails: 3, refused_window: 3, ok_window: 9 }), true, 'M3 busy');
  assert.equal(providersRefusing({ readable: true, recent_fails: 0, refused_window: 4, ok_window: 0 }), true, 'all refused');
  assert.equal(providersRefusing({ readable: true, recent_fails: 0, refused_window: 4, ok_window: 1 }), false, 'one answered');
  assert.equal(providersRefusing({ readable: true, recent_fails: 0, refused_window: 0, ok_window: 0 }), false, 'quiet ledger');
  assert.equal(providersRefusing({ readable: false }), false, 'unreadable');
  assert.equal(providersRefusing(null), false);
});

test('HR7: readProviderHealth is ONE read-only usage_events query over script-gen; a failing or hanging query = unreadable', async () => {
  const seen = [];
  const h = await readProviderHealth({ query: async (q, p) => { seen.push(q); return [{ recent_fails: '1', refused_window: '5', ok_window: '0' }]; } });
  assert.deepEqual(h, { readable: true, recent_fails: 1, refused_window: 5, ok_window: 0 });
  assert.equal(seen.length, 1);
  assert.match(seen[0], /^\s*SELECT/);
  assert.match(seen[0], /FROM usage_events WHERE capability = 'script-gen'/);
  assert.doesNotMatch(seen[0], /INSERT|UPDATE|DELETE/i);
  assert.equal((await readProviderHealth({ query: async () => { throw new Error('db down'); } })).readable, false);
  assert.equal((await readProviderHealth({ query: () => new Promise(() => {}), timeoutMs: 20 })).readable, false);
  assert.equal((await readProviderHealth({ query: null })).readable, false);
});

// ---------------------------------------------------------------- the dispatcher
function harness({ states = {}, health = { readable: true, recent_fails: 0, refused_window: 0, ok_window: 2 }, runs = [], runsOk = true, script = { status: 'approved', video_id: null }, dispatchOk = true } = {}) {
  const calls = { dispatch: [], runsSince: [], scriptFor: [], health: 0 };
  return {
    calls,
    deps: {
      slugs: Object.keys(states),
      stateOf: (s) => states[s],
      health: async () => { calls.health++; return health; },
      runsSince: async (sinceIso) => { calls.runsSince.push(sinceIso); return runsOk ? { ok: true, runs } : { ok: false, error: 'github 502' }; },
      scriptFor: async (jobId) => { calls.scriptFor.push(jobId); return { ok: true, script }; },
      dispatch: async (a) => { calls.dispatch.push(a); return dispatchOk ? { ok: true } : { ok: false, error: 'github 422' }; },
      log: () => {},
    },
  };
}

test('HR5/HR6: a due marker dispatches exactly { slug, jobId } once', async () => {
  const { calls, deps } = harness({ states: { mr: held(1, 3, 40) } });
  const out = await runHeldRetries({ ...deps, now: at(5, 35) });
  assert.deepEqual(calls.dispatch, [{ slug: 'mr', jobId: 'job-1' }]);
  assert.deepEqual(calls.runsSince, [iso(3, 40)]);
  assert.deepEqual(out, [{ slug: 'mr', action: 'dispatched', reason: 'retry 2 of 3', jobId: 'job-1' }]);
});

test('HR5 one retry per hold: a run for the channel created since the hold blocks a second dispatch; other channels\' runs do not; unreadable list = skip', async () => {
  const st = { mr: held(1, 3, 40) };
  const mine = { display_title: 'mr · workflow_dispatch', created_at: iso(5, 10), status: 'in_progress' };
  let h = harness({ states: st, runs: [mine] });
  assert.equal((await runHeldRetries({ ...h.deps, now: at(5, 40) }))[0].reason, 'retry_already_started');
  assert.equal(h.calls.dispatch.length, 0);
  h = harness({ states: st, runs: [{ display_title: 'heartbeat · schedule', created_at: iso(5, 5) }, { display_title: 'mr-two · workflow_dispatch', created_at: iso(5, 5) }, { display_title: 'mr · workflow_dispatch', created_at: iso(3, 0) }] });
  assert.equal((await runHeldRetries({ ...h.deps, now: at(5, 40) }))[0].action, 'dispatched', 'heartbeats, other slugs and the run that held do not count');
  h = harness({ states: st, runsOk: false });
  assert.equal((await runHeldRetries({ ...h.deps, now: at(5, 40) }))[0].reason, 'runs_unreadable');
  assert.equal(h.calls.dispatch.length, 0, 'fail closed');
});

test('HR5 script must still be approved with no video (rejected / published / missing = no retry)', async () => {
  for (const script of [{ status: 'rejected' }, { status: 'approved', video_id: 'abc' }, { status: 'consumed', video_id: 'abc' }, null]) {
    const h = harness({ states: { mr: held(1, 3, 40) }, script });
    const out = await runHeldRetries({ ...h.deps, now: at(6, 0) });
    assert.equal(out[0].reason, 'script_not_approved', JSON.stringify(script));
    assert.equal(h.calls.dispatch.length, 0);
  }
});

test('HR7: providers plainly refusing → the tick waits (nothing dispatched, no attempt used); unreadable ledger → dispatch', async () => {
  let h = harness({ states: { mr: held(1, 3, 40) }, health: { readable: true, recent_fails: 0, refused_window: 6, ok_window: 0 } });
  assert.equal((await runHeldRetries({ ...h.deps, now: at(6, 0) }))[0].reason, 'providers_refusing');
  assert.equal(h.calls.dispatch.length, 0);
  h = harness({ states: { mr: held(1, 3, 40) }, health: { readable: false } });
  assert.equal((await runHeldRetries({ ...h.deps, now: at(6, 0) }))[0].action, 'dispatched');
  // the ledger is read once per tick, however many channels are due
  h = harness({ states: { mr: held(1, 3, 40), qq: { docHeld: { ...held(1, 3, 40).docHeld, jobId: 'job-2' } } } });
  await runHeldRetries({ ...h.deps, now: at(6, 0) });
  assert.equal(h.calls.health, 1);
  assert.deepEqual(h.calls.dispatch.map((d) => d.slug), ['mr', 'qq']);
});

test('HR6 dispatch shape: the retry is Redispatch\'s own dispatchResumeRun → channel-autopilot.yml {ref:main, inputs:{channel, resume}}', async () => {
  const sent = [];
  const fetchImpl = async (url, init) => { sent.push({ url, init }); return { status: 204, text: async () => '' }; };
  const r = await dispatchResumeRun({ slug: 'mr', jobId: 'job-1', token: 't', repo: 'o/r', fetchImpl });
  assert.deepEqual(r, { ok: true });
  assert.equal(sent[0].url, 'https://api.github.com/repos/o/r/actions/workflows/channel-autopilot.yml/dispatches');
  assert.equal(sent[0].init.method, 'POST');
  assert.deepEqual(JSON.parse(sent[0].init.body), { ref: 'main', inputs: { channel: 'mr', resume: 'job-1' } });
  // the script wires exactly that function (and the Studio Redispatch route uses it too)
  assert.match(src('scripts/held-retry.mjs'), /dispatchResumeRun\(\{ slug, jobId, token, repo \}\)/);
  assert.match(src('studio/app/api/review/route.js'), /dispatchResumeRun\(\{ slug: g\.script\.channel_id, jobId: g\.script\.job_id/);
});

test('HR8: a failed dispatch is reported, not retried in the same tick', async () => {
  const h = harness({ states: { mr: held(1, 3, 40) }, dispatchOk: false });
  const out = await runHeldRetries({ ...h.deps, now: at(6, 0) });
  assert.deepEqual(out[0], { slug: 'mr', action: 'failed', reason: 'github 422', jobId: 'job-1' });
  assert.equal(h.calls.dispatch.length, 1);
});

// ---------------------------------------------------------------- HR9 / HR10
test('HR9: channels without a marker for today → no ledger, GitHub or database call at all', async () => {
  const h = harness({ states: { a: {}, b: { lastRunDate: DAY }, c: { docHeld: { date: '2026-12-23', count: 1, at: '2026-12-23T03:00:00Z', jobId: 'j' } } } });
  const out = await runHeldRetries({ ...h.deps, now: at(6, 0) });
  assert.deepEqual(out, []);
  assert.deepEqual(h.calls, { dispatch: [], runsSince: [], scriptFor: [], health: 0 });
});

test('HR9: the scheduler selection is byte-identical with or without a docHeld marker (the marker never selects a produce run)', () => {
  const chans = [{ slug: 'mr', cron: '21 3 * * *' }, { slug: 'qq', cron: '0 14 * * *' }];
  for (const [hh, mm] of [[3, 25], [4, 5], [6, 0], [8, 0], [14, 10], [16, 0]]) {
    const plain = { mr: { clipLastPostDate: DAY }, qq: {} };
    const marked = { mr: { clipLastPostDate: DAY, ...held(1, 3, 40) }, qq: held(2, 14, 30) };
    assert.deepEqual(selectChannelsDueOrMissed(chans, marked, at(hh, mm)), selectChannelsDueOrMissed(chans, plain, at(hh, mm)), `${hh}:${mm}`);
  }
});

test('HR10: HELD_RETRY=off and DRY_RUN dispatch nothing', async () => {
  let h = harness({ states: { mr: held(1, 3, 40) } });
  assert.deepEqual(await runHeldRetries({ ...h.deps, now: at(6, 0), env: { HELD_RETRY: 'off' } }), [{ slug: '*', action: 'off', reason: 'HELD_RETRY=off' }]);
  assert.equal(h.calls.dispatch.length + h.calls.runsSince.length + h.calls.health, 0);
  h = harness({ states: { mr: held(1, 3, 40) } });
  const out = await runHeldRetries({ ...h.deps, now: at(6, 0), dry: true });
  assert.deepEqual(out, [{ slug: 'mr', action: 'dry_run', reason: 'would dispatch retry 2 of 3', jobId: 'job-1' }]);
  assert.equal(h.calls.dispatch.length, 0);
});

test('HR10: the workflow runs the dispatcher on scheduler ticks only, never failing the job, with the kill switch', () => {
  const y = src('.github/workflows/channel-autopilot.yml');
  const i = y.indexOf('  auto-approve:');
  const job = y.slice(i, y.indexOf('\n  produce:', i));
  assert.match(job, /name: 🔁 Retry a held documentary[\s\S]*?continue-on-error: true[\s\S]*?HELD_RETRY: \$\{\{ vars\.HELD_RETRY \}\}[\s\S]*?run: node scripts\/held-retry\.mjs/);
});

// ---------------------------------------------------------------- the whole day, simulated
export async function simulateDay({ outcomes, refusingAt = [], log = () => {} }) {
  // outcomes: what each dispatched retry does when it runs ('hold' | 'ok' | 'crash'); the first hold is at 03:40
  const lines = [];
  const say = (m) => { lines.push(m); log(m); };
  let state = {};
  const runs = [];
  const pending = []; // dispatched retries waiting to "finish" 20 min later
  const first = heldOutcome(state, { today: DAY, now: at(3, 40), ep: { ok: false, status: 75 }, jobId: 'job-1' });
  state = first.state;
  say(`03:40 hold #${first.count} recorded — next retry not before ${first.nextAt.slice(11, 16)}`);
  for (let t = at(4, 5).getTime(); t <= at(23, 35).getTime(); t += 30 * 60_000) {
    const now = new Date(t);
    const hhmm = now.toISOString().slice(11, 16);
    while (pending.length && pending[0].finishAt <= t) {
      const p = pending.shift();
      const what = outcomes.shift() || 'hold';
      const ep = what === 'ok' ? { ok: true, status: 0 } : what === 'crash' ? { ok: false, status: 1 } : { ok: false, status: 75 };
      const r = heldOutcome(state, { today: DAY, now: new Date(p.finishAt), ep, jobId: 'job-1' });
      state = r.state;
      const fin = new Date(p.finishAt).toISOString().slice(11, 16);
      say(r.event === 'held' ? `${fin} retry run: hold #${r.count}${r.gaveUp ? ' — GAVE UP: deck_plan_held_gave_up "held 3 times today — Redispatch tomorrow"' : ` — next retry not before ${r.nextAt.slice(11, 16)}`}` : `${fin} retry run: ${what === 'ok' ? 'rendered + published' : 'crashed (not a hold)'} — marker cleared`);
    }
    const refusing = refusingAt.includes(hhmm);
    const out = await runHeldRetries({
      slugs: ['mr'], stateOf: () => state, now,
      health: async () => (refusing ? { readable: true, recent_fails: 4, refused_window: 9, ok_window: 0 } : { readable: true, recent_fails: 0, refused_window: 0, ok_window: 3 }),
      runsSince: async (since) => ({ ok: true, runs: runs.filter((r) => r.created_at >= since) }),
      scriptFor: async () => ({ ok: true, script: { status: 'approved', video_id: null } }),
      dispatch: async ({ slug }) => { runs.push({ display_title: `${slug} · workflow_dispatch`, created_at: now.toISOString() }); pending.push({ finishAt: t + 20 * 60_000 }); return { ok: true }; },
    });
    for (const o of out) if (o.reason !== 'no_marker') say(`${hhmm} tick: ${o.action} — ${o.reason}`);
  }
  return { lines, state, dispatches: runs.length };
}

test('simulated day: hold → retry → hold → providers busy → retry → hold → gave up (2 retries, never closer than 90 min)', async () => {
  const { lines, state, dispatches } = await simulateDay({ outcomes: ['hold', 'hold'], refusingAt: ['07:35'] });
  assert.equal(dispatches, 2);
  assert.equal(state.docHeld.count, 3);
  assert.ok(lines.some((l) => /GAVE UP/.test(l)));
  assert.ok(lines.some((l) => /07:35 tick: skipped — providers_refusing/.test(l)));
  const dispatchedAt = lines.filter((l) => /tick: dispatched/.test(l)).map((l) => l.slice(0, 5));
  assert.deepEqual(dispatchedAt, ['05:35', '08:05']);
  assert.ok(lines.some((l) => /tick: skipped — cap_reached/.test(l)), 'nothing after the cap');
});

test('simulated day: the first retry renders → marker cleared → no more dispatches', async () => {
  const { lines, state, dispatches } = await simulateDay({ outcomes: ['ok'] });
  assert.equal(dispatches, 1);
  assert.equal(state.docHeld, undefined);
  assert.ok(lines.some((l) => /rendered \+ published — marker cleared/.test(l)));
});

test('simulated day: a retry that crashes (not a hold) is never retried again', async () => {
  const { dispatches, state } = await simulateDay({ outcomes: ['crash'] });
  assert.equal(dispatches, 1);
  assert.equal(state.docHeld, undefined);
});
