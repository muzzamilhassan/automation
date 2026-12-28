// docs/qa/script-intelligence-qa.md — C3, C4, C5, C6, O2 (spec §7.3, §9.4, §17).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRefinePrompt, parseRefineReply, noNewClaims, splice, refineSections } from '../lib/script-refine.mjs';
import { reviewAndRefine, docToSections, applySections } from '../lib/script-pipeline.mjs';
import { DIMENSIONS } from '../lib/script-critic.mjs';

const SCRIPT = { sections: [
  { id: 'intro', role: 'intro', text: 'Why does your bank pay you so little? The answer is in its own report.' },
  { id: 'ch1', role: 'chapter', text: 'Imagine a dusty office before dawn. Banks lend your savings out at 7 percent. That gap is their profit.' },
  { id: 'ch2', role: 'chapter', text: 'Cards work the other way. A small minimum payment keeps the balance alive. That was the design.' },
  { id: 'outro', role: 'outro', text: 'Keep one number in mind. Subscribe if this helped.' },
] };
const scores = (v, over = {}) => ({ ...Object.fromEntries(DIMENSIONS.map((d) => [d, v])), ...over });
const criticReply = (s, sections = []) => JSON.stringify({ scores: s, sections, strengths: [] });
const WEAK_CH1 = { id: 'ch1', dimension: 'hook', score: 2, quote: 'Imagine a dusty office before dawn.', issue: 'mood opening', fix_hint: 'open on the 7 percent' };

test('noNewClaims: a rewrite may not add numbers, names or quotes', () => {
  assert.equal(noNewClaims('Banks lend at 7 percent.', 'At 7 percent, banks lend your savings out.'), null);
  assert.match(noNewClaims('Banks lend at 7 percent.', 'Banks lend at 9 percent.'), /number/);
  assert.match(noNewClaims('Banks lend money.', 'Banks like JPMorgan lend money.'), /name/);
  assert.match(noNewClaims('Banks lend money.', 'Banks lend three million dollars.'), /number/);
  assert.equal(noNewClaims('Banks like Chase lend money.', 'Nobody hides it. Banks like Chase lend money.'), null);
  assert.match(noNewClaims('Banks lend money.', 'As one banker said, "we lend it all".'), /quote/);
});

test('prompt: only the target sections, their issues, the no-new-facts rule, JSON keyed by id', () => {
  const p = buildRefinePrompt({ script: SCRIPT, targets: [{ id: 'ch1', issues: ['mood opening'] }], lane: 'doc' });
  assert.ok(p.includes('[ch1]') && p.includes('mood opening'));
  assert.ok(!p.includes('[ch2]\n'), 'non-target sections are context only, never offered for rewrite');
  assert.match(p, /no new numbers, names or quotes/i);
  assert.match(p, /"sections"/);
});

test('C3: parse keeps only requested ids with sane lengths', () => {
  const r = parseRefineReply(JSON.stringify({ sections: { ch1: 'At 7 percent, banks lend your savings out. That gap is their profit. Nobody hides it.', ch2: 'changed but not asked', outro: '' } }), SCRIPT, ['ch1', 'outro']);
  assert.deepEqual(Object.keys(r.sections), ['ch1']);
  assert.ok(r.rejected.some((x) => x.id === 'outro'));
  const tooShort = parseRefineReply(JSON.stringify({ sections: { ch1: 'Short.' } }), SCRIPT, ['ch1']);
  assert.deepEqual(tooShort.sections, {});
});

test('splice: only replaced sections change; others stay byte-identical', () => {
  const out = splice(SCRIPT, { ch1: 'NEW' });
  assert.equal(out.sections[1].text, 'NEW');
  for (const i of [0, 2, 3]) assert.equal(out.sections[i].text, SCRIPT.sections[i].text);
  assert.equal(SCRIPT.sections[1].text.startsWith('Imagine'), true, 'input not mutated');
});

test('C4: a rewritten section that adds a number or a lint block is reverted', async () => {
  const call = async () => JSON.stringify({ sections: {
    ch1: 'At 9 percent, banks lend your savings out. That gap is their profit. Nobody hides it.',
    ch2: 'Cards work the other way, and let\'s dive in to see why. A small minimum payment keeps the balance alive.',
  } });
  const r = await refineSections({ script: SCRIPT, targets: [{ id: 'ch1', issues: ['x'] }, { id: 'ch2', issues: ['y'] }], call });
  assert.deepEqual(r.changed, []);
  assert.deepEqual(r.reverted.map((x) => x.id).sort(), ['ch1', 'ch2']);
  assert.equal(r.script.sections[1].text, SCRIPT.sections[1].text);
});

test('pipeline: mode off makes no call and returns the script untouched', async () => {
  let calls = 0;
  const r = await reviewAndRefine({ script: SCRIPT, quality: { mode: 'off' }, call: async () => { calls += 1; return ''; } });
  assert.equal(calls, 0);
  assert.equal(r.decision, 'off');
  assert.equal(r.script, SCRIPT);
});

test('C5: shadow mode refines and scores, but returns the ORIGINAL words for publishing', async () => {
  const replies = [criticReply(scores(3, { hook: 2 }), [WEAK_CH1]), JSON.stringify({ sections: { ch1: 'Banks lend your savings out at 7 percent. That gap is their profit. Nobody hides it.' } }), criticReply(scores(4))];
  const r = await reviewAndRefine({ script: SCRIPT, quality: { mode: 'shadow' }, call: async () => replies.shift() });
  assert.equal(r.script, SCRIPT, 'shadow publishes the same words');
  assert.notEqual(r.refinedScript, SCRIPT);
  assert.equal(r.decision, 'pass');
  assert.deepEqual(r.rounds.map((x) => x.kind), ['critic', 'refine', 'critic']);
  assert.ok(r.final.overall > r.first.overall);
  assert.equal(r.calls, 3);
});

test('enforce: the refined words are used; below the bar after max rounds → hold (C6)', async () => {
  const good = [criticReply(scores(3, { hook: 2 }), [WEAK_CH1]), JSON.stringify({ sections: { ch1: 'Banks lend your savings out at 7 percent. That gap is their profit. Nobody hides it.' } }), criticReply(scores(4))];
  const r1 = await reviewAndRefine({ script: SCRIPT, quality: { mode: 'enforce' }, call: async () => good.shift() });
  assert.equal(r1.decision, 'pass');
  assert.equal(r1.script, r1.refinedScript);
  assert.ok(r1.script.sections[1].text.startsWith('Banks lend'));
  const low = () => criticReply(scores(2), [WEAK_CH1]);
  let n = 0;
  const r2 = await reviewAndRefine({ script: SCRIPT, quality: { mode: 'enforce', max_refine_rounds: 1 }, call: async () => (++n % 2 === 0 ? JSON.stringify({ sections: { ch1: 'Banks lend your savings at 7 percent. That gap is profit. It is plain to see.' } }) : low()) });
  assert.equal(r2.decision, 'hold');
});

test('a worse refine is not kept; critic unavailable → pass with critic_unavailable, no refine', async () => {
  const replies = [criticReply(scores(3, { hook: 2 }), [WEAK_CH1]), JSON.stringify({ sections: { ch1: 'Banks lend your savings out at 7 percent. That gap is their profit. Nobody hides it.' } }), criticReply(scores(2))];
  const r = await reviewAndRefine({ script: SCRIPT, quality: { mode: 'enforce' }, call: async () => replies.shift() });
  assert.equal(r.script.sections[1].text, SCRIPT.sections[1].text, 'the lower-scoring rewrite is discarded');
  const down = await reviewAndRefine({ script: SCRIPT, quality: { mode: 'enforce' }, call: async () => 'garbage' });
  assert.equal(down.decision, 'critic_unavailable');
  assert.equal(down.calls, 2, 'one critic call + one retry, then stop');
});

test('O2: a doc review never makes more than 7 LLM calls', async () => {
  let calls = 0;
  const call = async (p) => { calls += 1; return /score every dimension/i.test(p) ? criticReply(scores(2), [WEAK_CH1]) : JSON.stringify({ sections: { ch1: `Banks lend your savings at 7 percent. That gap is their profit, round ${calls}. It shows.` } }); };
  await reviewAndRefine({ script: SCRIPT, quality: { mode: 'shadow', max_refine_rounds: 3 }, call });
  assert.ok(calls <= 7, `calls=${calls}`);
});

test('doc adapters: docToSections / applySections round-trip, titles untouched', () => {
  const doc = { title: 'T', intro: 'I.', chapters: [{ title: 'A', text: 'one.' }, { title: 'B', text: 'two.' }], outro: 'O.' };
  const secs = docToSections(doc);
  assert.deepEqual(secs.sections.map((s) => s.id), ['intro', 'ch1', 'ch2', 'outro']);
  const back = applySections(doc, splice(secs, { ch2: 'TWO.' }));
  assert.deepEqual(back, { ...doc, chapters: [{ title: 'A', text: 'one.' }, { title: 'B', text: 'TWO.' }] });
  assert.equal(doc.chapters[1].text, 'two.', 'input not mutated');
});

test('qualityRecord: null when off; compact verdict otherwise', async () => {
  const { qualityRecord } = await import('../lib/script-pipeline.mjs');
  assert.equal(qualityRecord({ mode: 'off' }), null);
  const replies = [criticReply(scores(4))];
  const r = await reviewAndRefine({ script: SCRIPT, quality: { mode: 'shadow' }, call: async () => replies.shift() });
  const rec = qualityRecord(r);
  assert.equal(rec.mode, 'shadow');
  assert.equal(rec.decision, 'pass');
  assert.equal(rec.rounds[0].kind, 'critic');
  assert.ok(rec.reviewedAt);
});

test('wiring: the doc lane runs the review only when the template sets quality.mode, and stores the verdict', async () => {
  const fs = await import('node:fs');
  const dd = fs.readFileSync(new URL('../yt-deepdive.mjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const gate = dd.indexOf("if (docQuality.mode !== 'off' && !quietFinished)");
  const factsFail = dd.indexOf('facts could not be verified — not published');
  const save = dd.indexOf('quality: qualityReview ? (await import(\'./lib/script-pipeline.mjs\')).qualityRecord(qualityReview) : null');
  assert.ok(factsFail > 0 && gate > factsFail, 'the review runs after the facts check');
  assert.ok(save > gate, 'the verdict is saved with the script');
  assert.match(dd, /qualityReview\.mode === 'enforce' && qualityReview\.changedSections\.length/);
  const { resolveQuality } = await import('../lib/script-styles.mjs');
  const { REGISTRY_META } = await import('../studio/lib/template-registry.data.js');
  // owner 2026-12-17: shadow on the 4 styled live templates only; every other template stays off; nothing enforces
  const SHADOW = new Set(['editorial-deck', 'editorial-deck-dark', 'red-flags-explained', 'old-verses-storybook']);
  for (const [id, m] of Object.entries(REGISTRY_META)) if (m) assert.equal(resolveQuality(m).mode, m.deprecated ? 'off' : 'enforce', id); // owner 2026-12-17: enforce (low bar) on every assignable template
  const cool = dd.indexOf('if (qualityReview.calls > 0) await new Promise((r) => setTimeout(r, Number(process.env.QUALITY_COOLDOWN_MS ?? 60000)));');
  assert.ok(cool > gate && cool < dd.indexOf("if (qualityReview.mode === 'enforce' && qualityReview.changedSections.length)"), 'the review is followed by the per-minute cooldown');
});
