// A whole UTC day of the held-video retry, simulated (docs/qa/held-video-retry-qa.md row 13): fake clock (the 30-min
// heartbeat at :05/:35), fake ledger, fake GitHub runs list, fake dispatcher; a dispatched retry "finishes" 20 min later
// with the outcome given. Only lib/held-retry.mjs is real. Used by tests/held-video-retry.test.mjs and printable:
//   node tests/fixtures/held-retry-sim.mjs
import { heldOutcome, runHeldRetries } from '../../lib/held-retry.mjs';
import { pathToFileURL } from 'node:url';

const DAY = '2026-12-24';
const at = (hh, mm) => new Date(`${DAY}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00Z`);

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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [name, opts] of [
    ['A: providers stay down: hold, retry, hold, busy tick, retry, hold, give up', { outcomes: ['hold', 'hold'], refusingAt: ['07:35'] }],
    ['B: the first retry renders', { outcomes: ['ok'] }],
    ['C: a retry crashes (not a hold): never retried again', { outcomes: ['crash'] }],
  ]) {
    console.log(`\n=== ${name}`);
    const r = await simulateDay(opts);
    let last = '';
    for (const l of r.lines) { const k = l.slice(6); if (k === last) continue; last = k; console.log(`  ${l}`); }
    console.log(`  -> dispatches: ${r.dispatches}, final marker: ${JSON.stringify(r.state.docHeld ?? null)}`);
  }
}
