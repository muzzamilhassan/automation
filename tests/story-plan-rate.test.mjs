// M3 — the rating aid (SP27): stored concept sets → plain text or a local page whose answers are saved at once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setsFrom, textFor, applyRating, pageHtml } from '../scripts/story-plan-rate.mjs';
import { makeStoryPlan, hookGrammar } from '../lib/story-plan.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACK = { facts: [{ n: 1, text: 'TOTP derives the code from a shared secret and the current time.', source: 0 }, { n: 2, text: 'The default time step is 30 seconds.', source: 0 }], corpus: '' };
const C = (technique, audio, over = {}) => ({ technique, audio, visual: { kind: 'diagram', scene_type: 'flow', subject: 'clock → code' }, onscreen_text: { text: 'NO INTERNET' }, promise: 'explain how the code works without internet', payoff: { fact_ids: ['F1'], chapter: 1 }, title_angle: 'How the code works with no internet', thumb_text: 'NO INTERNET?', fact_ids: ['F1'], ...over });
const REPLY = JSON.stringify({ concepts: [C('contradiction', 'Your phone has no internet at all, and the code still works <b>anyway</b>.'), C('question', 'How does a code work when your phone has no internet at all?'), C('mystery', 'No signal reached the phone. So who sent this code?', { payoff: { fact_ids: [], chapter: 1 } })], beats: [{ chapter: 1, purpose: 'payoff', fact_ids: ['F1'] }] });

async function record() {
  return makeStoryPlan({ inputs: { pack: PACK, grammar: hookGrammar({ story_structure: { doc_render: 'diagram' } }), channel: 'X' }, call: async (p, o) => (o.purpose === 'plan' ? { ok: true, content: REPLY, provider: 'gemini' } : { ok: true, content: '{"ranking":["h2","h1"]}', provider: 'groq' }) });
}

test('SP27 sets: only plans with concepts; judge ranks; skipped plans left out; full_render_input rows too', async () => {
  const sp = await record();
  const rows = [
    { id: 'a', channel_id: 'yt-bot', title: 'Codes', created_at: '2026-12-22 01:00:00+00', story_plan: sp, intro: 'The real intro.' },
    { id: 'b', channel_id: 'yt-bot', title: 'Skipped', created_at: '2026-12-21', story_plan: { status: 'skipped', concepts: [] } },
    { id: 'c', channel_id: 'quotequarry', title: 'Raw row', created_at: '2026-12-20', full_render_input: JSON.stringify({ story_plan: sp }) },
    null,
  ];
  const sets = setsFrom(rows);
  assert.deepEqual(sets.map((s) => s.key), ['a', 'c']);
  assert.equal(sets[0].chosen, 'h2');
  assert.deepEqual(sets[0].concepts.map((c) => [c.id, c.pass, c.judge_rank]), [['h1', true, 2], ['h2', true, 1], ['h3', false, null]]);
  const txt = textFor(sets);
  assert.match(txt, /=== Set 1 of 2 — yt-bot — "Codes" \(2026-12-22\) ===/);
  assert.match(txt, /The script's real opening: "The real intro\."/);
  assert.match(txt, /\[h3\] mystery — FAILED a gate/);
  assert.match(txt, /why it failed: payoff: no fact answers the promise/);
  assert.match(txt, /RATE: keep watching\? 1 2 3 4 5 {3}honest\? yes \/ no/);
  const html = pageHtml(sets);
  assert.ok(html.includes('&lt;b&gt;anyway&lt;/b&gt;') && !html.includes('<b>anyway</b>'), 'model text is escaped');
  assert.ok(!/https?:\/\//.test(html), 'no outside requests');
});

test('SP27 answers are validated', async () => {
  const sets = setsFrom([{ id: 'a', channel_id: 'x', story_plan: await record() }]);
  const l = { sets: {} };
  assert.equal(applyRating(l, { set: 'a', concept: 'h1', field: 'watch', value: 4 }, sets), null);
  assert.equal(applyRating(l, { set: 'a', concept: 'h1', field: 'honest', value: 'no' }, sets), null);
  assert.equal(applyRating(l, { set: 'a', field: 'best', value: 'h2' }, sets), null);
  assert.equal(applyRating(l, { set: 'a', field: 'note', value: 'x'.repeat(900) }, sets), null);
  assert.deepEqual(l.sets.a.concepts.h1, { watch: 4, honest: 'no' });
  assert.equal(l.sets.a.best, 'h2');
  assert.equal(l.sets.a.note.length, 500);
  assert.equal(applyRating(l, { set: 'zz', concept: 'h1', field: 'watch', value: 4 }, sets), 'unknown set');
  assert.equal(applyRating(l, { set: 'a', concept: 'h9', field: 'watch', value: 4 }, sets), 'unknown concept');
  assert.equal(applyRating(l, { set: 'a', concept: 'h1', field: 'watch', value: 7 }, sets), 'bad score');
  assert.equal(applyRating(l, { set: 'a', concept: 'h1', field: 'honest', value: 'maybe' }, sets), 'bad answer');
  assert.equal(applyRating(l, { set: 'a', field: 'best', value: 'h9' }, sets), 'unknown concept');
  assert.equal(applyRating(l, { set: 'a', concept: 'h1', field: 'score', value: 1 }, sets), 'bad field');
});

test('SP27 the script: --file prints the sets as text; --serve saves each answer to the labels file at once (127.0.0.1)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm3-rate-'));
  try {
    const file = path.join(dir, 'sets.json');
    fs.writeFileSync(file, JSON.stringify([{ id: 'a', channel_id: 'yt-bot', title: 'Codes', created_at: '2026-12-22', story_plan: await record() }]));
    const txt = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'story-plan-rate.mjs'), '--file', file], { encoding: 'utf8' });
    assert.equal(txt.status, 0, txt.stderr);
    assert.match(txt.stdout, /=== Set 1 of 1 — yt-bot — "Codes"/);
    const labels = path.join(dir, 'ratings.json');
    const port = 47000 + Math.floor(Math.random() * 1000);
    const srv = spawn(process.execPath, [path.join(ROOT, 'scripts', 'story-plan-rate.mjs'), '--file', file, '--serve', '--port', String(port), '--labels', labels]);
    try {
      await new Promise((ok, no) => { srv.stdout.on('data', (d) => { if (/http:\/\/localhost/.test(String(d))) ok(); }); srv.on('exit', () => no(new Error('server exited'))); setTimeout(() => no(new Error('no start')), 10000); });
      const page = await (await fetch(`http://127.0.0.1:${port}/`)).text();
      assert.match(page, /Rate the hook ideas/);
      const r = await fetch(`http://127.0.0.1:${port}/api/rate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ set: 'a', concept: 'h2', field: 'watch', value: 5 }) });
      assert.equal(r.status, 200);
      assert.equal(JSON.parse(fs.readFileSync(labels, 'utf8')).sets.a.concepts.h2.watch, 5, 'saved the moment it was clicked');
      const bad = await fetch(`http://127.0.0.1:${port}/api/rate`, { method: 'POST', body: '{"set":"a","concept":"h2","field":"watch","value":9}' });
      assert.equal(bad.status, 400);
    } finally { srv.kill(); }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
