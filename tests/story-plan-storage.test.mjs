// M3 — the story plan is stored with the script and survives review + resume (SP24), the kit carries the switch
// (SP1), the fact pack reaches the step, and the lane wiring sits where the spec says (SP5). Source checks pin the
// lane; tests/story-plan-e2e.test.mjs spawns the real lane.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { saveGeneratedScript, storedInputOf, docPointsOf, docChaptersOf } from '../lib/review-seams.mjs';
import { registryToKit } from '../lib/brand-resolve.mjs';
import { groundedScript } from '../lib/grounded-script.mjs';
import { makeScriptStore } from '../lib/script-store.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DD = fs.readFileSync(path.join(ROOT, 'yt-deepdive.mjs'), 'utf8').replace(/\r\n/g, '\n');
const PLAN = { version: 1, mode: 'shadow', requested_mode: 'shadow', status: 'ok', chosen: 'h2', chosen_technique: 'contradiction', concepts: [{ id: 'h2', technique: 'contradiction', pass: true, gates: {}, reasons: [] }], beats: [{ chapter: 1, purpose: 'payoff', fact_ids: ['F4'] }], judge: { status: 'skipped' }, calls: { plan: 1, judge: 0, repair: 0 } };
const CH = [{ title: 'One', text: 'Chapter one words.', key_line: 'Chapter one words' }, { title: 'Two', text: 'Chapter two words.' }];

function fakeStore() {
  const rows = [];
  return { rows, async saveScript(f) { rows.push({ full_render_input: JSON.parse(JSON.stringify(f.fullRenderInput)) }); return { ok: true, id: `s${rows.length}` }; } };
}
const save = (store, extra = {}) => saveGeneratedScript({ scriptStore: store, channelId: 'yt-bot', kind: 'doc', title: 'T', disclaimers: [], script: { hook: 'T', intro: 'Intro.', points: docPointsOf(CH), closing: 'Bye.', thumbHeadline: 'T' }, ...extra });

test('SP24 save: storyPlan → full_render_input.story_plan; absent → the record is byte-identical (no key)', async () => {
  const a = fakeStore(); const b = fakeStore();
  assert.equal((await save(a, { storyPlan: PLAN })).ok, true);
  assert.equal((await save(b)).ok, true);
  assert.deepEqual(a.rows[0].full_render_input.story_plan, PLAN);
  assert.ok(!('story_plan' in b.rows[0].full_render_input));
  const { story_plan: _sp, ...rest } = a.rows[0].full_render_input;
  assert.deepEqual(rest, b.rows[0].full_render_input, 'only the key is added');
  const c = fakeStore();
  await save(c, { storyPlan: null });
  assert.deepEqual(c.rows[0].full_render_input, b.rows[0].full_render_input);
});

test('SP24 resume: the stored input keeps the plan; the chapters it renders are the same with or without it', async () => {
  const a = fakeStore(); const b = fakeStore();
  await save(a, { storyPlan: PLAN }); await save(b);
  const sa = storedInputOf(a.rows[0]); const sb = storedInputOf(b.rows[0]);
  assert.deepEqual(sa.story_plan, PLAN);
  assert.deepEqual(docChaptersOf(sa.points), docChaptersOf(sb.points));
  assert.deepEqual(docChaptersOf(sa.points), CH);
  // a jsonb string form still parses with the plan
  assert.deepEqual(storedInputOf({ full_render_input: JSON.stringify(a.rows[0].full_render_input) }).story_plan, PLAN);
});

test('SP24 approve changes only the status columns (the plan inside full_render_input is never rewritten)', async () => {
  const sqls = [];
  const store = makeScriptStore({ dbClient: async (sql, params) => { const s = String(sql).replace(/\s+/g, ' ').trim(); sqls.push(s); if (s.startsWith('SELECT status FROM scripts')) return [{ status: 'awaiting_review' }]; if (s.startsWith('UPDATE scripts')) return [{ id: params[0] }]; return []; } });
  const r = await store.approve('id-1', { by: 'owner', disclosure: { a: 1 } });
  assert.equal(r.ok, true);
  const updates = sqls.filter((s) => s.startsWith('UPDATE scripts'));
  assert.ok(updates.length >= 1);
  for (const u of updates) assert.ok(!/full_render_input/.test(u), u);
});

test('SP1 kit: registryToKit carries hookConcepts only when shadow or on', () => {
  const k = (v) => registryToKit({ slug: 'zz-new', label: 'Z', niche: 'n', kit: v === undefined ? {} : { hookConcepts: v } }).hookConcepts;
  assert.equal(k('shadow'), 'shadow');
  assert.equal(k('on'), 'on');
  assert.equal(k('off'), undefined);
  assert.equal(k('yes'), undefined);
  assert.equal(k(undefined), undefined);
});

test('the fact pack reaches the caller (groundedScript returns pack.facts and its corpus; nothing else changes)', async () => {
  const PACK = { sources: [{ url: 'u', title: 't' }], facts: [{ n: 1, text: 'The default time step is 30 seconds.', source: 0 }], corpus: 'corpus text' };
  const GOOD = { title: 'Codes', intro: 'The default time step is 30 seconds [F1].', chapters: [{ title: 'A', text: 'The default time step is 30 seconds [F1]. '.repeat(12) }], outro: 'Bye.' };
  const g = await groundedScript({ prompt: 'P', theme: 't', kit: { label: 'X' }, pack: PACK, write: async () => structuredClone(GOOD) });
  assert.deepEqual(g.pack.facts, PACK.facts);
  assert.match(g.pack.corpus, /corpus text/);
  assert.deepEqual(Object.keys(g), ['script', 'factCheck', 'sources', 'claims', 'pack']);
});

test('SP5 lane wiring (source): generate-only only, after plain English, before the save, in a try, dynamic import, stored via storyPlan', () => {
  const step = DD.indexOf("import('./lib/story-plan-shadow.mjs')");
  assert.ok(step > 0, 'the step is imported dynamically');
  const plain = DD.indexOf('plainEnglishStored = { ...plainRewrite.report, rewrite: n };');
  const gen = DD.indexOf('if (GENERATE_ONLY) {\n  const docDupGen');
  assert.ok(plain > 0 && gen > 0 && plain < step && step < gen, 'after the plain-English step, before the generate-only branch');
  const block = DD.slice(DD.lastIndexOf('\n', DD.lastIndexOf('let storyPlanRecord', step)), gen);
  assert.match(block, /if \(GENERATE_ONLY\) \{\n\s+try \{/, 'only on the generate-only run, inside a try');
  assert.match(block, /catch \(e\) \{ console\.log\(`\[story-plan\] skipped:/);
  assert.match(block, /pack: grounded\.pack/);
  assert.match(DD, /storyPlan: storyPlanRecord,/, 'the record is handed to saveGeneratedScript');
  assert.equal(DD.split("import('./lib/story-plan-shadow.mjs')").length, 2, 'one call site');
  // the resume path: no step, but the stored plan is written beside the storyboard
  const resume = DD.slice(DD.indexOf('async function resumeApprovedDoc'), DD.indexOf('// ---------- main ----------'));
  assert.ok(!resume.includes('story-plan-shadow'), 'the resume never runs the step');
  assert.match(resume, /story-plan\.json/);
  assert.match(resume, /stored\.story_plan/);
});
