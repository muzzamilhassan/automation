// M3 — story plan core: prompt, parse, gates G1–G7, judge, chooser, the whole step with a stubbed model.
// Spec docs/superpowers/specs/2026-12-23-m3-story-plan-shadow.md SP7–SP23; fixture = the plan's Appendix A.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TECHNIQUES, GATES, hookGrammar, buildPlanPrompt, parsePlan, normalizeConcept, gateConcepts, factId, stem,
  buildJudgePrompt, parseJudge, judgeOrder, chooseConcept, makeStoryPlan, summaryLine, repairNotes,
} from '../lib/story-plan.mjs';
import { HOOK_TYPES } from '../lib/editorial-plan.mjs';

const PACK = {
  facts: [
    { n: 4, text: 'TOTP derives the code from a shared secret and the current time.', source: 0 },
    { n: 7, text: 'The default time step is 30 seconds.', source: 0 },
    { n: 9, text: 'The default code length is 6 digits.', source: 1 },
    { n: 11, text: 'RFC 6238 recommends accepting at most one time step backward for network delay.', source: 0 },
    { n: 12, text: 'The setup QR code carries the secret key used by Google Authenticator.', source: 1 },
  ],
  corpus: 'TOTP derives the code from a shared secret and the current time. The default time step is 30 seconds. Google Authenticator. RFC 6238. QR code.',
};
const DECK = { story_structure: { doc_render: 'diagram', sections: ['hook', 'chapters:8'] } };
const GRAMMAR = hookGrammar(DECK, {}, { chapters: 8 });

const H1 = { technique: 'strong question', audio: 'Why does your bank trust a phone that is offline? It never asks the internet for permission.', visual: { kind: 'diagram', scene_type: 'web', subject: 'phone and bank, link crossed out', must_show: ['phone', 'bank'] }, onscreen_text: { text: 'OFFLINE. TRUSTED?', at_word: 'offline' }, promise: 'explain why the bank trusts the phone', payoff: { fact_ids: ['F4'], chapter: 1 }, title_angle: 'How Google Authenticator works with no internet', thumb_text: 'NO INTERNET?', fact_ids: ['F4'] };
const H2 = { technique: 'contradiction', audio: 'Your phone has no internet. Airplane mode is on. You open Google Authenticator, and a fresh code appears anyway. Type it in, and it still works.', visual: { kind: 'authentic_capture', fallback_kind: 'diagram', scene_type: 'compare', subject: 'authenticator code screen with airplane mode on', must_show: ['airplane mode', 'a code'], motion: 'airplane toggles on' }, onscreen_text: { text: 'NO INTERNET. STILL WORKS?', at_word: 'works' }, promise: 'explain how the code works without any internet', payoff: { fact_ids: ['fp:4', 'F7'], chapter: 1 }, title_angle: 'How Google Authenticator Works With No Internet', thumb_text: 'NO INTERNET?', fact_ids: ['F4'] };
const H3 = { technique: 'unexpected fact', audio: 'That code is just the time, scrambled. The default time step is 30 seconds, so the code changes on its own.', visual: { kind: 'diagram', scene_type: 'flow', subject: 'clock to lock to code', must_show: ['clock', 'code'] }, onscreen_text: { text: 'JUST THE TIME', at_word: 'time' }, promise: 'show how the time becomes the code', payoff: { fact_ids: ['F4', 'F7'], chapter: 1 }, title_angle: 'Google Authenticator codes are just the time', thumb_text: 'JUST THE TIME', fact_ids: ['F7'] };
const H4 = { technique: 'mystery', audio: 'No message, no signal, no network at all. So who sent this code?', visual: { kind: 'diagram', scene_type: 'web', subject: 'a phone with a "?" sender', must_show: ['?'] }, onscreen_text: { text: 'WHO SENT THIS?', at_word: 'sent' }, promise: 'reveal who makes the code', payoff: { fact_ids: ['F12'], chapter: 1 }, title_angle: 'Who sends your Google Authenticator code?', thumb_text: 'WHO SENT THIS?', fact_ids: ['F12'] };
const BEATS = [
  { chapter: 0, purpose: 'hook_contradiction', must_show: ['airplane mode'], kind_hint: 'diagram', fact_ids: ['F4'] },
  { chapter: 1, purpose: 'payoff', question: 'who makes the code?', answer_fact_ids: ['F4', 'F7'], must_show: ['one secret on phone and server'], kind_hint: 'diagram' },
  { chapter: 2, purpose: 'explain', kind_hint: 'diagram', fact_ids: ['F9'] },
];
const reply = (concepts = [H1, H2, H3, H4], beats = BEATS) => JSON.stringify({ concepts, beats });
const plan = (concepts, beats) => parsePlan(reply(concepts, beats), { chapters: 8 });
const ctx = (over = {}) => ({ pack: PACK, grammar: GRAMMAR, channel: 'Behind The AI Bill', recent: {}, beats: plan().beats, ...over });
const gated = (concepts, over) => gateConcepts(plan(concepts).concepts, ctx(over));
const one = (c, over) => gateConcepts([normalizeConcept(c, 0)], ctx(over))[0];

test('SP7 grammar: deck = HOOK_TYPES + drawn kinds; storybook = hero + layouts, broll only with a broll background; engine = title', () => {
  assert.deepEqual(GRAMMAR.scene_types, HOOK_TYPES);
  assert.deepEqual(GRAMMAR.kinds, ['diagram', 'data_viz', 'text_card']);
  const sb = hookGrammar({ story_structure: { doc_render: 'storybook' } }, { docLayouts: ['split', 'quote'], background: 'broll' }, { chapters: 6, hook: { seconds: 30, maxWords: 84 } });
  assert.equal(sb.family, 'storybook');
  assert.deepEqual(sb.scene_types, ['hero', 'split', 'quote']);
  assert.deepEqual(sb.kinds, ['stock_video', 'stock_photo', 'text_card']);
  assert.equal(sb.max_words, 84);
  assert.equal(sb.chapters, 6);
  assert.deepEqual(hookGrammar({ story_structure: { doc_render: 'storybook' } }, {}).kinds, ['stock_photo', 'text_card']);
  assert.deepEqual(hookGrammar(null).scene_types, ['title']);
  // M6 forward-compat: a visual_grammar block replaces the derived lists
  const vg = hookGrammar({ story_structure: { doc_render: 'diagram' }, visual_grammar: { asset_kinds: ['diagram', 'bogus'], hook: { scene_types: ['flow'] } } });
  assert.deepEqual(vg.scene_types, ['flow']);
  assert.deepEqual(vg.kinds, ['diagram']);
});

test('SP7 prompt: facts as [F#], the brief\'s real questions, the grammar, chapters, 4 techniques, recent techniques, JSON only', () => {
  const p = buildPlanPrompt({ topic: 'How can Google Authenticator work offline?', channel: 'X', niche: 'tech', audience: 'curious adults', pack: PACK, grammar: GRAMMAR,
    brief: { questions: [{ text: 'how does it work without wifi?', kind: 'observed' }, { text: 'made up', kind: 'hypothesis' }], recommended_angle: { text: 'offline magic' }, hook_candidates: [{ text: 'No signal, still a code' }] },
    recentTechniques: ['mystery', 'story', 'question'] });
  assert.match(p, /\[F4\] TOTP derives/);
  assert.match(p, /\[F12\] The setup QR code/);
  assert.match(p, /"how does it work without wifi\?"/);
  assert.ok(!p.includes('made up'), 'only observed viewer questions');
  assert.match(p, /offline magic/);
  assert.match(p, /No signal, still a code/);
  assert.match(p, /exactly 4 hook concepts/);
  for (const t of TECHNIQUES) assert.ok(p.includes(`- ${t}:`), t);
  assert.match(p, new RegExp(`scene_type: one of ${HOOK_TYPES.join(', ')}`));
  assert.match(p, /plan the 8 chapters as beats/);
  assert.match(p, /payoff.chapter: 1 to 3/);
  assert.match(p, /used: mystery, story — prefer other techniques/);
  assert.match(p, /Return ONLY valid JSON/);
  assert.match(buildPlanPrompt({ grammar: GRAMMAR, pack: { facts: [] } }), /FACTS: none were found/);
});

test('SP8 parse: fences/prose tolerated; rubbish → null; invalid concepts kept as invalid; caps on counts and lengths', () => {
  const p = parsePlan(`Here you go:\n\`\`\`json\n${reply()}\n\`\`\``);
  assert.equal(p.concepts.length, 4);
  assert.deepEqual(p.concepts.map((c) => c.id), ['h1', 'h2', 'h3', 'h4']);
  assert.deepEqual(p.concepts.map((c) => c.technique), ['question', 'contradiction', 'unexpected_fact', 'mystery']);
  assert.deepEqual(p.concepts[1].payoff.fact_ids, ['F4', 'F7']);
  assert.deepEqual(p.beats[1].fact_ids, ['F4', 'F7'], 'answer_fact_ids join fact_ids');
  for (const bad of [undefined, null, '', 'not json', '{"concepts":[]}', '{"concepts":"x"}', '[1,2]', JSON.stringify({ concepts: [{ technique: 'dance' }] })]) assert.equal(parsePlan(bad), null, String(bad));
  const mixed = parsePlan(JSON.stringify({ concepts: [H2, { technique: 'dance', audio: 'x' }, ...Array(6).fill(H3)], beats: Array(50).fill(BEATS[1]) }), { chapters: 8 });
  assert.equal(mixed.concepts.length, 4, 'at most 4 concepts');
  assert.equal(mixed.concepts[1].valid, false);
  assert.match(mixed.concepts[1].invalid.join(';'), /technique "dance" is not in the catalogue/);
  assert.equal(mixed.beats.length, 24, 'at most chapters × 3 beats');
  const long = normalizeConcept({ ...H2, audio: 'word '.repeat(500) }, 0);
  assert.ok(long.audio.length <= 600);
  assert.equal(factId('[F12]'), 'F12'); assert.equal(factId(7), 'F7'); assert.equal(factId('fp:3'), 'F3'); assert.equal(factId('nope'), null);
  assert.equal(stem('investors'), stem('investing'));
  assert.equal(stem('works'), 'work');
});

test('SP9–SP16 the plan\'s own example: h2 and h3 pass, h1 fails coherent, h4 fails payoff; 7 gates each; < 50 ms', () => {
  // the fastest of 5 runs: a busy machine (the full suite runs files in parallel) once took 55 ms; real slowness
  // still shows in every run, so the < 50 ms budget (SP9) keeps its meaning
  let g; let ms = Infinity;
  for (let i = 0; i < 5; i += 1) { const t0 = performance.now(); g = gated(); ms = Math.min(ms, performance.now() - t0); }
  assert.ok(ms < 50, `gates took ${ms} ms (fastest of 5)`);
  for (const c of g) assert.deepEqual(Object.keys(c.gates), GATES);
  const by = Object.fromEntries(g.map((c) => [c.technique, c]));
  assert.equal(by.contradiction.pass, true, by.contradiction.reasons.join('; '));
  assert.equal(by.contradiction.gates.feasible, 'fallback', 'a real screen recording passes only through the deck fallback');
  assert.equal(by.unexpected_fact.pass, true, by.unexpected_fact.reasons.join('; '));
  assert.equal(by.unexpected_fact.gates.feasible, true);
  assert.equal(by.question.pass, false);
  assert.equal(by.question.gates.coherent, false);
  assert.match(by.question.reasons.join(';'), /coherent: the title angle and the audio do not share/);
  assert.equal(by.mystery.pass, false);
  assert.equal(by.mystery.gates.payoff, false);
  assert.match(by.mystery.reasons.join(';'), /no beat of chapter 1 carries F12/);
});

test('SP9 grounded: a number or a name the facts do not have fails; an unknown fact id fails', () => {
  const num = one({ ...H3, audio: 'That code is just the time, scrambled. The default time step is 45 seconds, so the code changes on its own.' });
  assert.equal(num.gates.grounded, false);
  assert.match(num.reasons.join(';'), /grounded: audio — number 45 is not in its source/);
  const name = one({ ...H2, audio: 'Your phone has no internet. You open the app and ask Microsoft Azure for a code, and it still works without internet.' });
  assert.equal(name.gates.grounded, false);
  assert.match(name.reasons.join(';'), /"Microsoft Azure" is not in the sources/);
  const thumb = one({ ...H3, thumb_text: '99 SECONDS' });
  assert.equal(thumb.gates.grounded, false);
  const id = one({ ...H3, fact_ids: ['F99'] });
  assert.match(id.reasons.join(';'), /fact id F99 is not in the fact pack/);
  assert.equal(one(H3).gates.grounded, true);
});

test('SP10 honest: unsaid on-screen words, bait, Imagine, greeting, "in this video", channel name, "I once", unsourced "never"', () => {
  const cases = [
    [{ ...H3, onscreen_text: { text: 'HACKERS HATE THIS' } }, /on-screen word\(s\) not said/],
    [{ ...H3, audio: `${H3.audio} You won't believe it.` }, /bait wording in the audio/],
    [{ ...H3, title_angle: 'Shocking: Google Authenticator codes are just the time' }, /bait wording in the title angle/],
    [{ ...H3, audio: `Imagine a clock. ${H3.audio}` }, /imagined scene/],
    [{ ...H3, audio: `Hello and welcome. ${H3.audio}` }, /greeting/],
    [{ ...H3, audio: `${H3.audio} In this video the time explains the code.` }, /"in this video"/],
    [{ ...H3, audio: `Behind The AI Bill looks at time. ${H3.audio}` }, /channel name/],
    [{ ...H3, audio: `I once lost my phone. ${H3.audio}` }, /first-person story/],
    [{ ...H3, audio: `${H3.audio} The time code never lies.` }, /"never" is not said by any fact/],
  ];
  for (const [c, re] of cases) {
    const r = one(c);
    assert.equal(r.gates.honest, false, `${re}: ${r.reasons.join('; ')}`);
    assert.match(r.reasons.join(';'), re);
  }
  // "secret" is allowed: fact F4 says it
  assert.equal(one({ ...H3, audio: `${H3.audio} A shared secret drives the code.` }).gates.honest, true);
});

test('SP11 payoff: no fact, a fact outside the pack, chapter 0 or > 3, no beat carrying it', () => {
  assert.match(one({ ...H3, payoff: { fact_ids: [], chapter: 1 } }).reasons.join(';'), /payoff: no fact answers/);
  assert.match(one({ ...H3, payoff: { fact_ids: ['F50'], chapter: 1 } }).reasons.join(';'), /payoff: fact F50 is not in/);
  assert.match(one({ ...H3, payoff: { fact_ids: ['F9'], chapter: 4 } }).reasons.join(';'), /answered in chapter 4 — must be chapter 1 to 3/);
  assert.match(one({ ...H3, payoff: { fact_ids: ['F9'], chapter: 0 } }).reasons.join(';'), /must be chapter 1 to 3/);
  assert.equal(one({ ...H3, payoff: { fact_ids: ['F9'], chapter: 2 } }).gates.payoff, true, 'beat 2 carries F9');
});

test('SP12 feasible: scene type and kind per family; authentic capture needs a fallback; AI never', () => {
  assert.match(one({ ...H3, visual: { ...H3.visual, scene_type: 'device' } }).reasons.join(';'), /scene type "device" is not one/);
  const cap = one({ ...H3, visual: { ...H3.visual, kind: 'authentic_capture', fallback_kind: null } });
  assert.equal(cap.gates.feasible, false);
  assert.match(cap.reasons.join(';'), /needs a fallback kind/);
  assert.equal(one({ ...H3, visual: { ...H3.visual, kind: 'ai_image_illustrative', fallback_kind: 'diagram' } }).gates.feasible, false);
  assert.equal(one({ ...H3, visual: { ...H3.visual, kind: 'stock_video', fallback_kind: 'text_card' } }).gates.feasible, 'fallback');
  // storybook: hero over a photo passes; a deck diagram scene does not
  const sb = hookGrammar({ story_structure: { doc_render: 'storybook' } }, {});
  assert.equal(one({ ...H3, visual: { kind: 'stock_photo', scene_type: 'hero', subject: 'a phone' } }, { grammar: sb }).gates.feasible, true);
  assert.equal(one(H3, { grammar: sb }).gates.feasible, false);
});

test('SP13 fits: audio 8..max words, on-screen ≤ 5, thumbnail ≤ 4, at_word must be spoken', () => {
  assert.match(one({ ...H3, audio: 'Just the time.' }).reasons.join(';'), /audio is 3 words \(at least 8\)/);
  assert.match(one({ ...H3, audio: `${H3.audio} ${'The code is just the time. '.repeat(12)}` }).reasons.join(';'), /at most 75/);
  assert.match(one({ ...H3, onscreen_text: { text: 'THE CODE IS JUST THE TIME' } }).reasons.join(';'), /on-screen text is 6 words/);
  assert.match(one({ ...H3, thumb_text: 'THE CODE IS JUST TIME' }).reasons.join(';'), /thumbnail text is 5 words/);
  assert.match(one({ ...H3, onscreen_text: { text: 'JUST THE TIME', at_word: 'banana' } }).reasons.join(';'), /at_word "banana"/);
});

test('SP14 coherent: title must share the promise key word with the audio; thumbnail promises nothing new', () => {
  assert.equal(one(H1).gates.coherent, false);
  const thumb = one({ ...H3, thumb_text: 'BANK HACK' });
  assert.equal(thumb.gates.coherent, false);
  assert.match(thumb.reasons.join(';'), /thumbnail promises what the hook does not say \(bank, hack\)/);
});

test('SP15 fresh: close title / opening line, repeated technique, last-2 techniques — waived when nothing else passes', () => {
  const title = one(H3, { recent: { titles: ['Google Authenticator codes are just the time!'] } });
  assert.match(title.reasons.join(';'), /fresh: title angle is too close/);
  const hook = one(H3, { recent: { hooks: ['That code is just the time, scrambled up. More words here.'] } });
  assert.match(hook.reasons.join(';'), /fresh: the opening line is too close/);
  const dup = gated([H2, { ...H3, technique: 'contradiction' }]);
  assert.equal(dup[1].gates.fresh, false);
  assert.match(dup[1].reasons.join(';'), /same technique as h1/);
  // h2 (contradiction) and h3 (unexpected_fact) pass; the last 2 episodes used contradiction → h2 fails fresh
  const rot = gated(undefined, { recent: { techniques: ['story', 'contradiction', 'mystery'] } });
  const h2 = rot.find((c) => c.technique === 'contradiction');
  assert.equal(h2.pass, false);
  assert.match(h2.reasons.join(';'), /was used by one of the last 2 episodes/);
  // waiver: only h2 would pass → it stays
  const only = gated([H1, H2, H4], { recent: { techniques: ['contradiction'] } });
  const w = only.find((c) => c.technique === 'contradiction');
  assert.equal(w.pass, true);
  assert.equal(w.fresh_waived, true);
});

test('SP16 every concept stores 7 gates + pass + reasons; invalid concepts fail with shape reasons', () => {
  const g = gateConcepts([normalizeConcept({ technique: 'dance' }, 0), normalizeConcept(H3, 1)], ctx());
  assert.equal(g[0].pass, false);
  assert.deepEqual(Object.values(g[0].gates), GATES.map(() => false));
  assert.match(g[0].reasons[0], /^shape: technique "dance"/);
  assert.equal(g[1].pass, true);
  assert.deepEqual(g[1].reasons, []);
  assert.match(repairNotes(g), /- h1 \(dance\): shape:/);
  assert.deepEqual(gateConcepts(null, ctx()), []);
});

test('SP18/SP19 judge: shuffled fixed order, quote + yes/no, no scores; parse drops failed/unknown ids, appends missing, flags bad quotes', () => {
  const g = gated();
  const passing = g.filter((c) => c.pass);
  const p = buildJudgePrompt(passing, { topic: 't', channel: 'X' });
  assert.match(p, /quote the exact words/);
  assert.match(p, /Never give numeric scores/);
  assert.deepEqual(judgeOrder(passing), judgeOrder(passing), 'same concepts → same order');
  assert.deepEqual([...judgeOrder(passing)].sort(), passing.map((c) => c.id).sort());
  const ids = passing.map((c) => c.id); // h2, h3
  const j = parseJudge(JSON.stringify({ ranking: ['h1', 'h3', 'h9'], concepts: { h3: { quote: 'That code is just the time', clear: 'yes', curious: 'no', credible: 'yes', relevant: 'yes', picture: 'yes', score: 9 }, h2: { quote: 'words that are not there' } } }), g);
  assert.deepEqual(j.ranking, ['h3', 'h2'], 'h1 failed a gate and h9 does not exist; h2 appended');
  assert.deepEqual(j.appended, ['h2']);
  assert.equal(j.criteria.h3.quote_ok, true);
  assert.equal(j.criteria.h3.curious, false);
  assert.equal(j.criteria.h2.quote_ok, false);
  assert.ok(!('score' in j.criteria.h3));
  for (const bad of ['nope', '{}', '{"ranking":[]}', '{"ranking":["h1"]}', null]) assert.equal(parseJudge(bad, g), null, String(bad));
  assert.deepEqual(ids, ['h2', 'h3']);
});

test('SP20 chooser: best-ranked passer; no ranking → least-used technique; deterministic; never a failed concept', () => {
  const g = gated();
  assert.deepEqual(chooseConcept(g, { ranking: ['h3', 'h2'], appended: [] }, []), { chosen: 'h3', reason: 'rank 1 among gate-passers' });
  assert.equal(chooseConcept(g, { ranking: ['h1', 'h2'] }, []).chosen, 'h2', 'h1 failed a gate: a judge cannot rescue it');
  const none = chooseConcept(g, null, ['contradiction', 'contradiction', 'story']);
  assert.equal(none.chosen, 'h3');
  assert.match(none.reason, /no judge ranking — the technique least used in the last 5 \(unexpected_fact, 0 of 3\)/);
  assert.equal(chooseConcept(g, null, []).chosen, 'h2', 'equal → order');
  for (let i = 0; i < 5; i++) assert.deepEqual(chooseConcept(g, null, ['story']), chooseConcept(g, null, ['story']));
  assert.equal(chooseConcept(gated([H1, H4]), null, []).chosen, null);
});

// ------------------------------------------------------------------ the whole step

function stubCall(script) {
  const seen = [];
  const fn = async (prompt, o) => {
    seen.push({ purpose: o.purpose, avoidProvider: o.avoidProvider, timeoutMs: o.timeoutMs, prompt });
    const next = script[o.purpose];
    const r = typeof next === 'function' ? await next(prompt, o) : next;
    return r;
  };
  fn.seen = seen;
  return fn;
}
const INPUTS = { topic: 'How can Google Authenticator make a code without internet?', channel: 'Behind The AI Bill', niche: 'tech', pack: PACK, grammar: GRAMMAR, recent: { techniques: [] } };
const ok = (content, provider = 'gemini') => ({ ok: true, content, provider, model: `${provider}-m`, attempts: [{ provider, ok: true }] });

test('SP17–SP20 whole step: plan → gates → judge on ANOTHER provider → chosen; record shape §13.2; one summary line', async () => {
  const call = stubCall({ plan: ok(reply()), judge: ok(JSON.stringify({ ranking: ['h2', 'h3'], concepts: { h2: { quote: 'it still works', clear: 'yes' } } }), 'groq') });
  const rec = await makeStoryPlan({ call, inputs: INPUTS });
  assert.equal(rec.status, 'ok');
  assert.equal(rec.version, 1);
  assert.equal(rec.mode, 'shadow');
  assert.equal(rec.family, 'editorial-deck');
  assert.equal(rec.concepts.length, 4);
  assert.equal(rec.chosen, 'h2');
  assert.equal(rec.chosen_technique, 'contradiction');
  assert.equal(rec.chosen_reason, 'rank 1 among gate-passers');
  assert.deepEqual(rec.calls, { plan: 1, judge: 1, repair: 0 });
  assert.deepEqual(rec.providers, { plan: 'gemini', judge: 'groq' });
  assert.equal(call.seen[1].purpose, 'judge');
  assert.equal(call.seen[1].avoidProvider, 'gemini', 'the judge tries another provider than the plan first');
  assert.ok(!call.seen[1].prompt.includes('Why does your bank'), 'the judge sees only the gate-passers');
  assert.equal(rec.judge.status, 'ok');
  assert.ok(rec.beats.length === 3);
  assert.equal(rec.inputs.facts, 5);
  assert.ok(JSON.stringify(rec).length < 24 * 1024);
  const line = summaryLine(rec);
  assert.match(line, /^\[story-plan\] shadow: 4 concepts, 2\/4 pass gates \(fails: .*\); judge groq h2>h3; chosen h2 \(contradiction\); 2 call\(s\), \d+\.\d s$/);
});

test('SP18 judge skipped when < 2 pass; SP17 repair when 0 pass; still 0 → no choice with the reason', async () => {
  const onePass = await makeStoryPlan({ call: stubCall({ plan: ok(reply([H1, H3, H4])) }), inputs: INPUTS });
  assert.equal(onePass.chosen, 'h2');
  assert.equal(onePass.judge.status, 'skipped');
  assert.equal(onePass.calls.judge, 0);
  // 0 pass → one repair with the gate messages → passes
  const call = stubCall({ plan: ok(reply([H1, H4])), repair: ok(reply([H2, H3])), judge: ok('{"ranking":["h2"]}', 'groq') });
  const rep = await makeStoryPlan({ call, inputs: INPUTS });
  assert.deepEqual(rep.calls, { plan: 1, judge: 1, repair: 1 });
  assert.match(call.seen[1].prompt, /YOUR LAST CONCEPTS FAILED THESE CHECKS/);
  assert.match(call.seen[1].prompt, /coherent: the title angle/);
  assert.equal(rep.chosen, 'h2');
  assert.equal(rep.first_concepts.length, 2);
  // repair fails too
  const bad = await makeStoryPlan({ call: stubCall({ plan: ok(reply([H1, H4])), repair: ok(reply([H1])) }), inputs: INPUTS });
  assert.equal(bad.status, 'no_pass');
  assert.equal(bad.chosen, null);
  assert.match(bad.chosen_reason, /writer keeps today's hook/);
  assert.equal(bad.calls.repair, 1);
});

test('SP17/SP22 tight day (flag, or H1 met a 429) → no repair', async () => {
  const t = await makeStoryPlan({ call: stubCall({ plan: ok(reply([H1, H4])) }), inputs: INPUTS, tight: true });
  assert.equal(t.calls.repair, 0);
  assert.match(t.reason, /repair skipped \(the day's free calls look tight\)/);
  const r429 = { ...ok(reply([H1, H4]), 'groq'), attempts: [{ provider: 'gemini', ok: false, error_class: 'http_error', detail: 'HTTP 429' }, { provider: 'groq', ok: true }] };
  const t2 = await makeStoryPlan({ call: stubCall({ plan: r429 }), inputs: INPUTS });
  assert.equal(t2.calls.repair, 0);
  assert.equal(t2.status, 'no_pass');
});

test('SP8 a broken plan reply → failed, no repair; a failed call → failed; a throwing call → failed, never throws', async () => {
  const notJson = await makeStoryPlan({ call: stubCall({ plan: ok('sorry, I cannot') }), inputs: INPUTS });
  assert.equal(notJson.status, 'failed');
  assert.equal(notJson.calls.repair, 0);
  assert.match(notJson.reason, /no usable concept/);
  const down = await makeStoryPlan({ call: stubCall({ plan: { ok: false, error: 'all_providers_failed' } }), inputs: INPUTS });
  assert.match(down.reason, /plan call failed \(all_providers_failed\)/);
  const thrower = await makeStoryPlan({ call: async () => { throw new Error('boom'); }, inputs: INPUTS });
  assert.equal(thrower.status, 'failed');
  assert.match(thrower.reason, /boom/);
  assert.equal((await makeStoryPlan({ inputs: INPUTS })).status, 'failed');
  const rubbish = await makeStoryPlan({ call: stubCall({ plan: ok(reply()) }), inputs: { pack: 'x', grammar: null, recent: 'y' } });
  assert.ok(['ok', 'no_pass', 'failed'].includes(rubbish.status));
  assert.match(summaryLine(notJson), /^\[story-plan\] shadow: failed — /);
});

test('SP21 budget: a hanging plan call stops at the budget; a hanging judge keeps the gated plan and chooses without it', async () => {
  const hang = () => new Promise(() => {});
  const t0 = Date.now();
  const r = await makeStoryPlan({ call: stubCall({ plan: hang }), inputs: INPUTS, budgetMs: 300, minCallMs: 50 });
  assert.ok(Date.now() - t0 < 900, 'returned at the budget');
  assert.equal(r.status, 'timeout');
  const call = stubCall({ plan: ok(reply()), judge: hang });
  const t1 = Date.now();
  const j = await makeStoryPlan({ call, inputs: INPUTS, budgetMs: 400, minCallMs: 50 });
  assert.ok(Date.now() - t1 < 1000);
  assert.equal(j.status, 'timeout');
  assert.equal(j.judge.status, 'not_run');
  assert.match(j.judge.reason, /time budget/);
  assert.ok(j.chosen, 'chosen without the judge');
  assert.ok(call.seen[0].timeoutMs <= 400, 'each call gets the time left as its timeout');
  // less than the minimum call time left → the call is not even made (default 5 s)
  const none = await makeStoryPlan({ call: stubCall({ plan: ok(reply()) }), inputs: INPUTS, budgetMs: 1000 });
  assert.equal(none.status, 'timeout');
  assert.equal(none.calls.plan, 0);
});

test('SP25 the stored record stays under 24 KB: long beat plans are cut, the concepts kept', async () => {
  const many = Array.from({ length: 36 }, (_, i) => ({ chapter: 1 + (i % 8), purpose: 'explain', question: 'q'.repeat(200), must_show: ['m'.repeat(80), 'n'.repeat(80), 'o'.repeat(80), 'p'.repeat(80)], kind_hint: 'diagram', fact_ids: ['F4', 'F7', 'F9', 'F11', 'F12'] }));
  const big = await makeStoryPlan({ call: stubCall({ plan: ok(reply([H2, H3, H1, H4], [...BEATS, ...many])), judge: ok('{"ranking":["h1","h2"]}', 'groq') }), inputs: { ...INPUTS, grammar: { ...GRAMMAR, chapters: 12 } } });
  assert.ok(JSON.stringify(big).length <= 24 * 1024, `${JSON.stringify(big).length} bytes`);
  assert.equal(big.concepts.length, 4);
  assert.equal(big.beats_trimmed, true);
  assert.ok(big.beats.length > 0);
});

// 25 Dec 2026: 3 of 4 preview concepts failed ONLY the payoff gate — the one shared beat list was written for one concept.
test('SP7/SP11 prompt: the shared beats must carry EVERY concept\'s payoff facts, 1-3 per concept, checked last', () => {
  const p = buildPlanPrompt({ grammar: GRAMMAR, pack: PACK });
  assert.match(p, /shared by all 4 concepts/);
  assert.match(p, /EACH concept/);
  assert.match(p, /payoff\.fact_ids: only the 1 to 3 FACT ids/);
  assert.ok(p.indexOf('LAST CHECK') > p.indexOf('FACTS:'), 'the last check sits after the long fact list');
});

test('SP11: one beat can carry the payoffs of all 4 concepts (12 facts) and the gate stays strict', () => {
  const ids = Array.from({ length: 12 }, (_, i) => `F${i + 1}`);
  const beats = parsePlan(reply([H1], [{ chapter: 1, purpose: 'payoff', fact_ids: ids }]), { chapters: 8 }).beats;
  assert.deepEqual(beats[0].fact_ids, ids);
  const missing = one(H1, { beats: [{ chapter: 1, fact_ids: ['F9'] }] });
  assert.equal(missing.gates.payoff, false);
});

test('SP17 repair notes: a payoff failure says how to fix it', () => {
  const g = gateConcepts([normalizeConcept(H1, 0)], ctx({ beats: [] }));
  assert.match(repairNotes(g), /add F4 to the fact_ids of the chapter 1 beat/);
});

test('SP7/SP14 prompt and repair note: one same key word in the audio, the title and the promise; the gate is unchanged', () => {
  const p = buildPlanPrompt({ grammar: GRAMMAR, pack: PACK });
  assert.match(p, /KEY WORD: for each concept.*SAME word in all three/);
  assert.match(p, /LAST CHECK.*key word/);
  const bad = one(H1);
  assert.equal(bad.gates.coherent, false);
  assert.match(repairNotes([bad]), /use one same key word in the audio, the title_angle and the promise/);
});
