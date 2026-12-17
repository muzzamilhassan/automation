// docs/qa/script-intelligence-qa.md — R1–R5 (spec §11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchEvidence, isQuestion, buildBriefPrompt, validateBrief, briefBlock, researchBrief } from '../lib/research-brief.mjs';
import { applyDocStyle } from '../lib/script-styles.mjs';

const fakeApi = () => {
  const calls = { search: 0, videos: 0, comments: 0 };
  return {
    calls,
    search: async (q, o) => { calls.search += 1; return o.order === 'viewCount' ? ['A', 'B', 'C'] : ['C', 'D']; },
    videos: async (ids) => { calls.videos += 1; return ids.map((id, i) => ({ id, title: `Video ${id}`, channel: `Ch ${id}`, views: 1000 * (i + 1), published: '2026-11-01', duration_s: 600, likes: 10 })); },
    comments: async (id) => { calls.comments += 1; return [
      { id: `${id}1`, text: 'Why do banks pay so little on savings?', author: 'Jane Doe' },
      { id: `${id}2`, text: 'great video', author: 'x' },
      { id: `${id}3`, text: 'How do I find a better rate without risk', author: 'y' },
    ]; },
  };
};

test('isQuestion: question-shaped comments only', () => {
  assert.ok(isQuestion('Why do banks pay so little?'));
  assert.ok(isQuestion('how do I start investing with little money'));
  assert.ok(!isQuestion('great video'));
  assert.ok(!isQuestion('?'));
});

test('fetchEvidence: ≤2 searches, ids on every item, question comments only, no author names', async () => {
  const api = fakeApi();
  const ev = await fetchEvidence({ topic: 'bank savings rates', api, viewerTerms: [{ term: 'high yield savings', views: 12 }] });
  assert.equal(api.calls.search, 2);
  assert.deepEqual(ev.videos.map((v) => v.id), ['v:A', 'v:B', 'v:C', 'v:D']);
  assert.ok(ev.comments.length > 0 && ev.comments.every((c) => c.id.startsWith('c:') && isQuestion(c.text)));
  assert.ok(!JSON.stringify(ev).includes('Jane Doe'));
  assert.deepEqual(ev.terms, [{ id: 't:1', text: 'high yield savings', views: 12 }]);
  assert.equal(ev.quota.search_calls, 2);
  assert.ok(api.calls.comments <= 3);
});

test('R3: the search budget is respected — no budget, no search', async () => {
  const api = fakeApi();
  const ev = await fetchEvidence({ topic: 't', api, searchBudget: 0 });
  assert.equal(api.calls.search, 0);
  assert.equal(ev.videos.length, 0);
  assert.equal(ev.skipped, 'search budget spent');
});

const EV = { topic: 't', videos: [{ id: 'v:A', title: 'Video A', views: 5000 }], comments: [{ id: 'c:A1', text: 'Why do banks pay so little?' }], terms: [{ id: 't:1', text: 'high yield savings', views: 12 }], own: [] };

test('R1/R2: observed items need real evidence ids (else hypothesis); numbers not in evidence are removed', () => {
  const b = validateBrief({
    audience: { text: 'savers who keep cash in a big bank' },
    search_intent: { value: 'solve', evidence: ['t:1'] },
    questions: [{ text: 'Why do banks pay so little?', evidence: ['c:A1'] }, { text: 'Is 4% normal?', evidence: ['c:ZZ'] }],
    competitor_angles: [{ text: 'Top videos list 7 accounts', evidence: ['v:A'] }],
    gaps: [{ text: 'nobody explains the spread', kind: 'observed' }],
    recommended_angle: { text: 'explain the spread' },
    hook_candidates: [{ text: 'Your bank earns 5000 dollars from you', style: 'stakes' }],
    related_topics: [{ text: 'certificates of deposit' }],
    keyword_candidates: [{ text: 'high yield savings', provenance: ['viewer_search_term'] }, { text: 'x', provenance: ['volume_tool'] }],
  }, EV);
  assert.equal(b.questions[0].kind, 'observed');
  assert.equal(b.questions[1].kind, 'hypothesis', 'unknown evidence id → hypothesis');
  assert.ok(!/\d/.test(b.questions[1].text.replace(/\s/g, '')) || !b.questions[1].text.includes('4%'), 'a number not in evidence is stripped');
  assert.equal(b.competitor_angles[0].text.includes('7'), false);
  assert.equal(b.gaps[0].kind, 'hypothesis', 'gaps are always hypotheses');
  assert.equal(b.audience.kind, 'hypothesis');
  assert.equal(b.search_intent.value, 'solve');
  assert.ok(b.hook_candidates[0].text.includes('5000'), '5000 is in the evidence (views) so it may stay');
  assert.deepEqual(b.keyword_candidates[1].provenance, ['ai_suggestion']);
});

test('prompt and block: evidence ids, the observed/hypothesis rule; block says never to use it as facts', () => {
  const p = buildBriefPrompt(EV);
  assert.ok(p.includes('v:A') && p.includes('c:A1') && p.includes('t:1'));
  assert.match(p, /hypothesis/);
  assert.match(p, /ONLY.*JSON/i);
  const b = validateBrief({ questions: [{ text: 'Why do banks pay so little?', evidence: ['c:A1'] }], recommended_angle: { text: 'explain the spread' } }, EV);
  const block = briefBlock(b);
  assert.match(block, /AUDIENCE BRIEF/);
  assert.match(block, /not facts/i);
  assert.ok(block.includes('Why do banks pay so little?'));
});

test('K1 still holds: no style and no brief → prompt unchanged; a brief alone is appended', () => {
  assert.equal(applyDocStyle('P', null, {}), 'P');
  assert.equal(applyDocStyle('P', null, { brief: 'AUDIENCE BRIEF x' }), 'P\nAUDIENCE BRIEF x');
});

test('R4: researchBrief never throws; a failing API or model gives null', async () => {
  const down = { search: async () => { throw new Error('quota'); }, videos: async () => [], comments: async () => [] };
  assert.equal(await researchBrief({ topic: 't', api: down, call: async () => '{}' }), null);
  const api = fakeApi();
  assert.equal(await researchBrief({ topic: 't', api, call: async () => { throw new Error('x'); } }), null);
  const ok = await researchBrief({ topic: 't', api: fakeApi(), call: async () => JSON.stringify({ questions: [{ text: 'Why do banks pay so little on savings?', evidence: ['c:D1'] }] }) });
  assert.equal(ok.brief.questions[0].kind, 'observed');
  assert.ok(ok.evidence.videos.length);
});

test('wiring: research runs only when the template sets quality.research, before the script is written; stored with it', async () => {
  const fs = await import('node:fs');
  const dd = fs.readFileSync(new URL('../yt-deepdive.mjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const gate = dd.indexOf("if (resolveQuality(docTemplate).research === 'on')");
  assert.ok(gate > 0 && gate < dd.indexOf('const grounded = await groundedScript({'));
  assert.match(dd, /brief: DOC_BRIEF \}\);/);
  assert.match(dd, /research: researchRecord \? \{ brief: researchRecord\.brief/);
  const { validateQuality } = await import('../studio/lib/script-style-schema.mjs');
  const { resolveQuality } = await import('../lib/script-styles.mjs');
  assert.deepEqual(validateQuality({ mode: 'off', research: 'on' }), []);
  assert.ok(validateQuality({ mode: 'off', research: 'yes' }).length);
  assert.equal(resolveQuality({}).research, 'off');
});

test('owner 2026-12-17: research ON for every template that can be assigned (deprecated ones stay off)', async () => {
  const { REGISTRY_META } = await import('../studio/lib/template-registry.data.js');
  const { resolveQuality } = await import('../lib/script-styles.mjs');
  const ON = new Set(['editorial-deck', 'editorial-deck-dark', 'red-flags-explained', 'old-verses-storybook']);
  for (const [id, m] of Object.entries(REGISTRY_META)) if (m) assert.equal(resolveQuality(m).research, m.deprecated ? 'off' : 'on', id);
  for (const id of ON) assert.equal(resolveQuality(REGISTRY_META[id]).mode, 'enforce', id); // reviewer only on the 4 live ones
});

test('R1: an observed viewer question is the cited comment\'s OWN words, never the model\'s paraphrase', () => {
  const ev = { topic: 't', videos: [{ id: 'v:A', title: 'A', views: 1 }], comments: [{ id: 'c:A1', text: 'how do i track net worth with just my phone??' }], terms: [], own: [] };
  const b = validateBrief({ questions: [{ text: 'How can I build a personal balance sheet without spending hours?', evidence: ['c:A1'] }, { text: 'Is a house an asset?', evidence: [] }] }, ev);
  assert.equal(b.questions[0].text, 'how do i track net worth with just my phone??');
  assert.equal(b.questions[0].kind, 'observed');
  assert.equal(b.questions[1].kind, 'hypothesis');
  assert.ok(!briefBlock(b).includes('Is a house an asset?'), 'hypothesis questions are not presented as real viewer questions');
});
