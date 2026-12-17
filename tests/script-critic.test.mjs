// docs/qa/script-intelligence-qa.md — C1/C2/C7 + decision table (§9.4).
// Spec: docs/superpowers/specs/2026-12-16-script-intelligence-design.md §9.2–9.4
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIMENSIONS, WEIGHTS, buildCriticPrompt, parseCriticReply, overallScore, critiqueScript, decide, CRITIC_VERSION } from '../lib/script-critic.mjs';

const SCRIPT = { sections: [
  { id: 'intro', role: 'intro', text: 'Why does your bank pay you less than inflation [F1]? The answer is on page three.' },
  { id: 'ch1', role: 'chapter', text: 'Your bank’s savings rate is tiny. That gap is the whole story.' },
  { id: 'outro', role: 'outro', text: 'Keep one number in mind. Subscribe if this helped.' },
] };
const allScores = (v) => Object.fromEntries(DIMENSIONS.map((d) => [d, v]));
const reply = (over = {}) => JSON.stringify({ scores: allScores(4), sections: [], strengths: ['clear hook'], ...over });

test('weights cover the 10 dimensions and sum to 1', () => {
  assert.equal(DIMENSIONS.length, 10);
  assert.equal(+Object.values(WEIGHTS).reduce((a, b) => a + b, 0).toFixed(6), 1);
  for (const d of DIMENSIONS) assert.ok(WEIGHTS[d] > 0, d);
});

test('prompt: every section id and narrated text, the rubric, lint notes, JSON-only; fact markers removed', () => {
  const p = buildCriticPrompt({ script: SCRIPT, lane: 'doc', audience: 'US adults in debt', lintIssues: [{ code: 'ai_tic', severity: 'note', section: 'ch1', excerpt: 'the truth is' }] });
  for (const id of ['[intro]', '[ch1]', '[outro]']) assert.ok(p.includes(id), id);
  for (const d of DIMENSIONS) assert.ok(p.includes(d), d);
  assert.ok(p.includes('US adults in debt'));
  assert.ok(p.includes('the truth is'));
  assert.ok(/ONLY.*JSON/i.test(p));
  assert.ok(!p.includes('[F1]'));
  assert.ok(p.includes('inflation?'));
});

test('parse: a valid reply is accepted and the overall is computed by code, never taken from the model', () => {
  const r = parseCriticReply(reply({ overall: 1, scores: { ...allScores(4), hook: 2 } }), SCRIPT);
  assert.equal(r.ok, true);
  assert.equal(r.overall, overallScore({ ...allScores(4), hook: 2 }));
  assert.equal(r.overall, +(4 - 2 * WEIGHTS.hook).toFixed(2));
});

test('parse: fenced JSON and object replies are accepted', () => {
  assert.equal(parseCriticReply('```json\n' + reply() + '\n```', SCRIPT).ok, true);
  assert.equal(parseCriticReply(JSON.parse(reply()), SCRIPT).ok, true);
});

test('parse: a missing, fractional or out-of-range score rejects the reply', () => {
  const { hook, ...missing } = allScores(4);
  for (const scores of [missing, { ...allScores(4), hook: 6 }, { ...allScores(4), hook: 3.5 }, { ...allScores(4), hook: '4' }]) {
    assert.equal(parseCriticReply(JSON.stringify({ scores, sections: [] }), SCRIPT).ok, false, JSON.stringify(scores));
  }
  assert.equal(parseCriticReply('not json at all', SCRIPT).ok, false);
});

test('C2: a section item whose quote is not in that section is dropped; curly vs straight quotes still match', () => {
  const r = parseCriticReply(reply({ sections: [
    { id: 'ch1', dimension: 'retention', score: 2, quote: "Your bank's savings rate is tiny.", issue: 'flat', fix_hint: 'add a number' },
    { id: 'ch1', dimension: 'hook', score: 2, quote: 'a sentence the script never says', issue: 'x', fix_hint: 'y' },
    { id: 'ch9', dimension: 'hook', score: 2, quote: 'That gap', issue: 'x', fix_hint: 'y' },
    { id: 'intro', dimension: 'nonsense', score: 2, quote: 'Why does your bank', issue: 'x', fix_hint: 'y' },
  ] }), SCRIPT);
  assert.equal(r.ok, true);
  assert.equal(r.review.sections.length, 1);
  assert.equal(r.review.sections[0].id, 'ch1');
  assert.equal(r.dropped, 3);
});

test('C7: critiqueScript retries once on a bad reply, then gives up with ok:false', async () => {
  let n = 0;
  const ok = await critiqueScript({ script: SCRIPT, lane: 'doc', call: async () => (++n === 1 ? 'garbage' : reply()) });
  assert.equal(ok.ok, true);
  assert.equal(ok.attempts, 2);
  const bad = await critiqueScript({ script: SCRIPT, lane: 'doc', call: async () => 'garbage' });
  assert.equal(bad.ok, false);
  assert.equal(bad.attempts, 2);
  const thrown = await critiqueScript({ script: SCRIPT, lane: 'doc', call: async () => { throw new Error('provider down'); } });
  assert.equal(thrown.ok, false);
  assert.equal(thrown.version, CRITIC_VERSION);
});

test('decide (§9.4): gates, thresholds, shadow vs enforce, critic unavailable', () => {
  const good = { ok: true, overall: 4, review: { scores: allScores(4) } };
  const low = { ok: true, overall: 3.0, review: { scores: allScores(3) } };
  const lowAcc = { ok: true, overall: 4.2, review: { scores: { ...allScores(5), accuracy: 3 } } };
  const block = [{ code: 'ai_phrase', severity: 'block' }];
  assert.equal(decide({ critic: good, lintIssues: [], mode: 'enforce' }), 'pass');
  assert.equal(decide({ critic: low, lintIssues: [], mode: 'enforce' }), 'hold');
  assert.equal(decide({ critic: low, lintIssues: [], mode: 'shadow' }), 'below_bar');
  assert.equal(decide({ critic: lowAcc, lintIssues: [], mode: 'enforce' }), 'hold');
  assert.equal(decide({ critic: good, lintIssues: block, mode: 'enforce' }), 'hold');
  assert.equal(decide({ critic: good, lintIssues: block, mode: 'shadow' }), 'below_bar');
  assert.equal(decide({ critic: { ok: false }, lintIssues: [], mode: 'enforce' }), 'critic_unavailable');
  assert.equal(decide({ critic: low, lintIssues: [], mode: 'enforce', quality: { min_overall: 2.5, min_dimension: {} } }), 'pass');
});

test('decide: lint_blocks_hold:false → lint blocks never hold on their own; the score decides', () => {
  const ok = { ok: true, overall: 2.4, review: { scores: allScores(2) } };
  const block = [{ code: 'ai_phrase', severity: 'block' }];
  const low = { min_overall: 2.0, min_dimension: { accuracy: 1, hook: 1, human_tone: 1 }, lint_blocks_hold: false };
  assert.equal(decide({ critic: ok, lintIssues: block, mode: 'enforce', quality: low }), 'pass');
  assert.equal(decide({ critic: { ...ok, overall: 1.9 }, lintIssues: [], mode: 'enforce', quality: low }), 'hold');
  assert.equal(decide({ critic: { ok: false }, lintIssues: block, mode: 'enforce', quality: low }), 'critic_unavailable');
  assert.equal(decide({ critic: ok, lintIssues: block, mode: 'enforce', quality: { ...low, lint_blocks_hold: true } }), 'hold');
});
