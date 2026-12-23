// M3 — the shadow step: switch, time left in the child, ledger pressure, history, the real call path's routing,
// never-throw, one log line. Spec SP1–SP5, SP18 (routing), SP21–SP23.
import test from 'node:test';
import assert from 'node:assert/strict';
import { conceptsMode, readPressure, readHistory, makeRouteCall, shadowStoryPlan, DEFAULT_CHILD_LIMIT_MS, SAVE_MARGIN_MS } from '../lib/story-plan-shadow.mjs';

const PACK = { facts: [{ n: 4, text: 'TOTP derives the code from a shared secret and the current time.', source: 0 }, { n: 7, text: 'The default time step is 30 seconds.', source: 0 }], corpus: 'Google Authenticator' };
const H3 = { technique: 'unexpected_fact', audio: 'That code is just the time, scrambled. The default time step is 30 seconds, so the code changes on its own.', visual: { kind: 'diagram', scene_type: 'flow', subject: 'clock to code' }, onscreen_text: { text: 'JUST THE TIME', at_word: 'time' }, promise: 'show how the time becomes the code', payoff: { fact_ids: ['F4', 'F7'], chapter: 1 }, title_angle: 'Google Authenticator codes are just the time', thumb_text: 'JUST THE TIME', fact_ids: ['F7'] };
const REPLY = JSON.stringify({ concepts: [H3], beats: [{ chapter: 1, purpose: 'payoff', fact_ids: ['F4', 'F7'] }] });
const DECK = { story_structure: { doc_render: 'diagram' } };
const KIT = { label: 'Behind The AI Bill', niche: 'AI costs', hookConcepts: 'shadow' };
const calm = async (text) => (/usage_events/.test(text) ? [{ recent_fails: '0', groq_today: '12' }] : [{ title: 'Old title', intro: 'An old hook line. More.', technique: 'story' }]);
const logs = () => { const l = []; const f = (m) => l.push(m); f.lines = l; return f; };
const base = (over = {}) => ({ slug: 'yt-bot', kit: KIT, template: DECK, plan: { chapters: 8 }, topic: 't', pack: PACK, env: {}, query: calm, uptimeMs: 60000, log: () => {}, call: async () => ({ ok: true, content: REPLY, provider: 'gemini', attempts: [] }), ...over });

test('SP1 switch: kit wins, template visual_grammar is the fallback, anything else is off', () => {
  assert.deepEqual(conceptsMode({}), { mode: 'off', requested: 'off', killed: false });
  assert.equal(conceptsMode({ kit: { hookConcepts: 'shadow' } }).mode, 'shadow');
  assert.equal(conceptsMode({ kit: { hookConcepts: 'SHADOW ' } }).mode, 'shadow');
  assert.deepEqual(conceptsMode({ kit: { hookConcepts: 'on' } }), { mode: 'shadow', requested: 'on', killed: false });
  assert.equal(conceptsMode({ kit: { hookConcepts: 'yes' } }).mode, 'off');
  assert.equal(conceptsMode({ template: { visual_grammar: { hook: { concepts: 'shadow' } } } }).mode, 'shadow');
  assert.equal(conceptsMode({ kit: { hookConcepts: 'off' }, template: { visual_grammar: { hook: { concepts: 'shadow' } } } }).mode, 'off', 'the kit wins');
  assert.equal(conceptsMode({ kit: { hookConcepts: 'shadow' }, env: { STORY_PLAN: 'off' } }).killed, true);
});

test('SP2 off: no call, no log line, no record', async () => {
  const log = logs();
  let called = 0;
  const r = await shadowStoryPlan(base({ kit: { label: 'X' }, log, call: async () => { called++; return {}; }, query: async () => { called++; return []; } }));
  assert.equal(r, null);
  assert.equal(called, 0);
  assert.deepEqual(log.lines, []);
});

test('SP3/SP4 "on" runs as shadow and says so; STORY_PLAN=off → one line, nothing else', async () => {
  const log = logs();
  const r = await shadowStoryPlan(base({ kit: { ...KIT, hookConcepts: 'on' }, log }));
  assert.equal(r.mode, 'shadow');
  assert.equal(r.requested_mode, 'on');
  assert.equal(log.lines.length, 1);
  assert.match(log.lines[0], /^\[story-plan\] shadow \[on requested — runs as shadow\]: 1 concepts, 1\/1 pass gates/);
  const l2 = logs();
  let called = 0;
  assert.equal(await shadowStoryPlan(base({ env: { STORY_PLAN: 'off' }, log: l2, call: async () => { called++; } })), null);
  assert.deepEqual(l2.lines, ['[story-plan] off (STORY_PLAN=off)']);
  assert.equal(called, 0);
});

test('SP21 time: never past the 15-minute child (minus the save margin); too little left → skipped record, no call', async () => {
  let budget = null;
  const call = async (p, o) => { budget = o.timeoutMs; return { ok: true, content: REPLY, provider: 'gemini' }; };
  await shadowStoryPlan(base({ call, uptimeMs: DEFAULT_CHILD_LIMIT_MS - SAVE_MARGIN_MS - 40000 }));
  assert.ok(budget <= 40000 && budget > 30000, `the call got ${budget} ms`);
  await shadowStoryPlan(base({ call, env: { STORY_PLAN_BUDGET_MS: '25000' } }));
  assert.ok(budget <= 25000);
  const log = logs();
  let called = 0;
  const r = await shadowStoryPlan(base({ log, call: async () => { called++; }, uptimeMs: DEFAULT_CHILD_LIMIT_MS - SAVE_MARGIN_MS - 5000 }));
  assert.equal(called, 0);
  assert.equal(r.status, 'skipped');
  assert.match(r.reason, /not enough time left in this run \(5 s\)/);
  assert.deepEqual(log.lines, ['[story-plan] skipped: not enough time left in this run (5 s)']);
});

test('SP22 pressure: busy → skipped (left for the writers); tight / unreadable → no repair; read stops after 3 s', async () => {
  const busy = async () => [{ recent_fails: '4', groq_today: '20' }];
  assert.deepEqual(await readPressure({ query: busy }), { readable: true, recent_fails: 4, groq_today: 20, busy: true, tight: false });
  assert.equal((await readPressure({ query: async () => [{ recent_fails: 0, groq_today: 71 }] })).tight, true);
  assert.equal((await readPressure({ query: async () => [{ recent_fails: 0, groq_today: 71 }], env: { STORY_PLAN_GROQ_SOFT_CAP: '200' } })).tight, false);
  const none = await readPressure({ query: null });
  assert.equal(none.readable, false); assert.equal(none.busy, false); assert.equal(none.tight, true);
  const t0 = Date.now();
  const slow = await readPressure({ query: () => new Promise(() => {}), timeoutMs: 100 });
  assert.ok(Date.now() - t0 < 1000); assert.equal(slow.readable, false);
  const log = logs();
  let called = 0;
  const r = await shadowStoryPlan(base({ query: busy, log, call: async () => { called++; } }));
  assert.equal(called, 0);
  assert.equal(r.status, 'skipped');
  assert.match(log.lines[0], /^\[story-plan\] skipped: providers busy — 4 refused script call\(s\) in the last 2 min; left for the writers$/);
  // tight: a plan with nothing passing makes no repair call
  const purposes = [];
  const tightQ = async (text) => (/usage_events/.test(text) ? [{ recent_fails: 0, groq_today: 90 }] : []);
  const bad = JSON.stringify({ concepts: [{ ...H3, payoff: { fact_ids: [], chapter: 1 } }] });
  const r2 = await shadowStoryPlan(base({ query: tightQ, call: async (p, o) => { purposes.push(o.purpose); return { ok: true, content: bad, provider: 'gemini' }; } }));
  assert.deepEqual(purposes, ['plan']);
  assert.equal(r2.pressure.tight, true);
  // and the calls of a tight day ask to leave Groq out
  const ex = [];
  await shadowStoryPlan(base({ query: tightQ, call: async (p, o) => { ex.push(o.exclude); return { ok: true, content: REPLY, provider: 'gemini' }; } }));
  assert.deepEqual(ex, [['groq']]);
  const calmEx = [];
  await shadowStoryPlan(base({ call: async (p, o) => { calmEx.push(o.exclude); return { ok: true, content: REPLY, provider: 'gemini' }; } }));
  assert.deepEqual(calmEx, [[]]);
});

test('history: techniques, hooks, titles newest first; unreadable → empty; fed to the gates', async () => {
  const q = async (text, params) => { assert.deepEqual(params, ['yt-bot']); return [{ title: 'A', intro: 'h1 line', technique: 'mystery' }, { title: 'B', intro: '', technique: null }]; };
  assert.deepEqual(await readHistory({ query: q, slug: 'yt-bot' }), { techniques: ['mystery'], hooks: ['h1 line'], titles: ['A', 'B'] });
  assert.deepEqual(await readHistory({ query: async () => { throw new Error('x'); }, slug: 's' }), { techniques: [], hooks: [], titles: [] });
  const r = await shadowStoryPlan(base({ query: async (text) => (/usage_events/.test(text) ? [{ recent_fails: 0, groq_today: 0 }] : [{ title: 'Google Authenticator codes are just the time', intro: 'x', technique: 'unexpected_fact' }]) }));
  assert.deepEqual(r.inputs.recent_techniques, ['unexpected_fact']);
  assert.match(r.concepts[0].reasons.join(';'), /title angle is too close to a recent title/);
});

test('SP18 the real call path: routeAndCall script-gen with the time left; the judge puts the plan\'s provider last', async () => {
  const calls = [];
  const route = async (cap, o) => {
    const routes = o.injected ? await o.injected.routing.resolveCapability(cap, o.slug) : null;
    calls.push({ cap, jobId: o.jobId, timeoutMs: o.timeoutMs, routes: routes && routes.map((x) => x.providerId) });
    return { ok: true, content: '{}', usage: { provider: 'groq', model: 'm' }, attempts: [{ provider: 'groq', ok: true }] };
  };
  const routing = { resolveCapability: async () => [{ providerId: 'gemini' }, { providerId: 'groq' }, { providerId: 'mistral' }] };
  const call = makeRouteCall({ slug: 'yt-bot', jobId: 'story-plan:yt-bot:2026-12-23', route, routing });
  const a = await call('P', { purpose: 'plan', timeoutMs: 4000.4 });
  await call('J', { purpose: 'judge', avoidProvider: 'gemini', timeoutMs: 3000 });
  // each provider attempt is capped (75 s default), so a slow first provider leaves time for the next
  await makeRouteCall({ slug: 'yt-bot', jobId: 'j', route, routing })('P', { purpose: 'plan', timeoutMs: 110000 });
  assert.equal(calls[2].timeoutMs, 75000);
  await makeRouteCall({ slug: 'yt-bot', jobId: 'j', route, routing, attemptMs: 20000 })('P', { purpose: 'plan', timeoutMs: 110000 });
  assert.equal(calls[3].timeoutMs, 20000);
  assert.deepEqual(a, { ok: true, content: '{}', provider: 'groq', model: 'm', attempts: [{ provider: 'groq', ok: true }], error: undefined });
  assert.deepEqual(calls[0], { cap: 'script-gen', jobId: 'story-plan:yt-bot:2026-12-23:plan', timeoutMs: 4000, routes: null });
  assert.deepEqual(calls[1].routes, ['groq', 'mistral', 'gemini']);
  // a tight day: Groq is left out entirely (the plan and the judge)
  await call('P', { purpose: 'plan', exclude: ['groq'], timeoutMs: 3000 });
  assert.deepEqual(calls.at(-1).routes, ['gemini', 'mistral']);
  await call('J', { purpose: 'judge', avoidProvider: 'gemini', exclude: ['groq'], timeoutMs: 3000 });
  assert.deepEqual(calls.at(-1).routes, ['mistral', 'gemini']);
});

test('SP23 never throws: throwing call, query, log, rubbish inputs — one line or a skipped record', async () => {
  const r1 = await shadowStoryPlan(base({ call: async () => { throw new Error('boom'); } }));
  assert.equal(r1.status, 'failed');
  const r2 = await shadowStoryPlan(base({ query: async () => { throw new Error('db down'); } }));
  assert.equal(r2.pressure.readable, false);
  const r3 = await shadowStoryPlan(base({ log: () => { throw new Error('log'); } }));
  assert.equal(r3.status, 'ok');
  const r4 = await shadowStoryPlan({ kit: { hookConcepts: 'shadow' }, template: 5, pres: 'x', plan: [], pack: 'y', query: calm, call: async () => ({ ok: true, content: 'nope' }), env: {}, log: () => {} });
  assert.equal(r4.status, 'failed');
  const log = logs();
  await shadowStoryPlan(base({ log }));
  assert.equal(log.lines.length, 1, 'exactly one line');
  assert.match(log.lines[0], /^\[story-plan\] shadow: 1 concepts, 1\/1 pass gates; judge skipped \(not needed \(one concept passed\)\); chosen h1 \(unexpected_fact\); 1 call\(s\), \d+\.\d s$/);
});
