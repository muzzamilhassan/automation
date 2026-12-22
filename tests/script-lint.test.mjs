// docs/qa/script-intelligence-qa.md — L1/L2: deterministic script lint (no LLM).
// Spec: docs/superpowers/specs/2026-12-16-script-intelligence-design.md §9.1
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lintScript, sectionsFromDoc, sectionsFromShort, LINT_VERSION } from '../lib/script-lint.mjs';

const codes = (r) => r.issues.map((i) => i.code);
const has = (r, code, severity) => r.issues.some((i) => i.code === code && (!severity || i.severity === severity));
const doc = (intro, chapters, outro = 'One thing to keep. Subscribe if this helped.') => ({
  sections: [
    { id: 'intro', role: 'intro', text: intro },
    ...chapters.map((t, i) => ({ id: `ch${i + 1}`, role: 'chapter', text: t })),
    { id: 'outro', role: 'outro', text: outro },
  ],
});
const CLEAN_CH = [
  'Your bank pays you almost nothing on savings. That gap is the whole story. So where does the money go? It goes into loans that pay the bank far more. Nobody hides this. It is printed in every annual report.',
  'Credit cards work the other way round. The card company earns when you carry a balance. A small minimum payment keeps that balance alive for years. That was the design. Read the statement once and the trick is plain.',
];

test('a clean, spoken script has no block issues', () => {
  const r = lintScript(doc('Why does your bank pay you less than inflation? The answer is on page three of its report.', CLEAN_CH));
  assert.equal(r.issues.filter((i) => i.severity === 'block').length, 0, JSON.stringify(r.issues));
  assert.equal(r.version, LINT_VERSION);
  assert.ok(r.stats.words > 50);
});

test('ai_phrase: stock AI phrases are blocked, with the excerpt', () => {
  const r = lintScript(doc('Let\'s dive in to the hidden world of credit.', ['In today\'s fast-paced world, it is important to note that debt is a tapestry of choices. Furthermore, banks profit.', CLEAN_CH[1]]));
  assert.ok(has(r, 'ai_phrase', 'block'));
  const ex = r.issues.filter((i) => i.code === 'ai_phrase').map((i) => i.excerpt.toLowerCase()).join(' | ');
  for (const p of ["let's dive in", "in today's fast-paced world", 'important to note', 'tapestry', 'furthermore']) assert.ok(ex.includes(p), `${p} missing from ${ex}`);
});

test('ai_phrase: the extra banned phrases of a template are added', () => {
  const r = lintScript(doc('Financial freedom starts here, with one number.', CLEAN_CH), { style: { banned_phrases: ['financial freedom'] } });
  assert.ok(has(r, 'ai_phrase', 'block'));
});

test('ai_tic: softer tics are notes, not blocks', () => {
  const r = lintScript(doc('But here\'s the thing: banks love your savings.', CLEAN_CH));
  assert.ok(has(r, 'ai_tic', 'note'));
  assert.ok(!has(r, 'ai_phrase'));
});

// docs/qa/small-fixes-2026-12-22-qa.md #1–#4: the template (editorial-deck 1.3.0) says never narrate the structure
test('narrated structure: "the payoff", "here\'s the payoff", "Payoff:" and "the tension builds" are blocked', () => {
  for (const line of ['And now, the payoff.', 'Here’s The Payoff: banks keep the gap.', 'Payoff: you keep the gap.', 'Then the tension builds as rates climb.']) {
    const r = lintScript(doc('Why do banks love you?', [`${line} ${CLEAN_CH[0]}`, CLEAN_CH[1]]));
    assert.ok(has(r, 'ai_phrase', 'block'), line);
  }
  const once = lintScript(doc('Why do banks love you?', [`The payoff: banks keep the gap. ${CLEAN_CH[0]}`, CLEAN_CH[1]]));
  assert.equal(once.issues.filter((i) => i.code === 'ai_phrase').length, 1, JSON.stringify(once.issues));
});

test('narrated structure: a loan\'s payoff period or amount is not flagged', () => {
  const r = lintScript(doc('Why do banks love you?', [`Ask for the payoff amount first. The payoff period is five years. It is a big payoff. ${CLEAN_CH[0]}`, CLEAN_CH[1]]));
  assert.ok(!has(r, 'ai_phrase'), JSON.stringify(r.issues));
});

test('long_sentence: over max is a note, over max+10 is a block', () => {
  const w = (n) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ') + '.';
  assert.ok(has(lintScript(doc('Short hook here.', [w(33), CLEAN_CH[1]])), 'long_sentence', 'note'));
  assert.ok(has(lintScript(doc('Short hook here.', [w(45), CLEAN_CH[1]])), 'long_sentence', 'block'));
  assert.ok(!has(lintScript(doc('Short hook here.', [w(33), CLEAN_CH[1]]), { style: { sentence_words: { max: 40 } } }), 'long_sentence'));
});

test('hook_shape: greetings, "in this video" and definitions are blocked', () => {
  for (const intro of ['Welcome back to the channel, today we look at debt.', 'In this video we explain compound interest.', 'Compound interest is a way of earning interest on interest.']) {
    assert.ok(has(lintScript(doc(intro, CLEAN_CH)), 'hook_shape', 'block'), intro);
  }
});

test('imagine_open: blocked when the style forbids it, a note otherwise', () => {
  const s = doc('Imagine you are watching a trader\'s screen.', ['Picture a dusty office before dawn. The analyst waits.', CLEAN_CH[1]]);
  assert.ok(has(lintScript(s, { style: { allow_imagine: false } }), 'imagine_open', 'block'));
  assert.ok(has(lintScript(s), 'imagine_open', 'note'));
});

test('mood_open: atmosphere openings are noted', () => {
  const r = lintScript(doc('Why do banks love you?', ['Before dawn, a modest office hums with the glow of old monitors. The analyst waits.', CLEAN_CH[1]]));
  assert.ok(has(r, 'mood_open', 'note'));
});

test('cta_count: two CTAs or a CTA in the hook is blocked; one at the end is fine', () => {
  assert.ok(!has(lintScript(doc('Why do banks love you?', CLEAN_CH)), 'cta_count'));
  assert.ok(has(lintScript(doc('Subscribe now: why do banks love you?', CLEAN_CH)), 'cta_count', 'block'));
  assert.ok(has(lintScript(doc('Why do banks love you?', CLEAN_CH, 'Hit subscribe for more. And share this with a friend, then comment below.')), 'cta_count', 'block'));
});

test('unsupported_authority: "studies show" needs a fact marker in the same sentence', () => {
  assert.ok(has(lintScript(doc('Why?', ['Studies show most people overspend. That is the problem.', CLEAN_CH[1]])), 'unsupported_authority', 'block'));
  assert.ok(!has(lintScript(doc('Why?', ['Studies show most people overspend [F3]. That is the problem.', CLEAN_CH[1]])), 'unsupported_authority'));
});

test('unsupported_authority: on saved text without fact markers (factMarkers:false) it is only a note', () => {
  const r = lintScript(doc('Why?', ['Studies show most people overspend. That is the problem.', CLEAN_CH[1]]), { factMarkers: false });
  assert.ok(has(r, 'unsupported_authority', 'note'));
  assert.ok(!has(r, 'unsupported_authority', 'block'));
});

test('false_memory: invented first-person memories are blocked', () => {
  assert.ok(has(lintScript(doc('Why?', ['When I lost my job, I learned this fast. Then it changed.', CLEAN_CH[1]])), 'false_memory', 'block'));
});

test('fear_urgency: pressure phrases are noted', () => {
  assert.ok(has(lintScript(doc('Fix this before it\'s too late.', CLEAN_CH)), 'fear_urgency', 'note'));
});

test('chapter_overlap: two near-identical chapters are blocked', () => {
  assert.ok(has(lintScript(doc('Why?', [CLEAN_CH[0], CLEAN_CH[0].replace('almost nothing', 'very little')])), 'chapter_overlap', 'block'));
});

test('ngram_repeat: the same 5 words in 3 sections is a block, in 2 a note', () => {
  const rep = 'the real cost of debt';
  const two = lintScript(doc(`Here is ${rep} today.`, [`We count ${rep} in years. Then we stop.`, CLEAN_CH[1]]));
  assert.ok(has(two, 'ngram_repeat', 'note'));
  const three = lintScript(doc(`Here is ${rep} today.`, [`We count ${rep} in years.`, `Again ${rep} shows up.`]));
  assert.ok(has(three, 'ngram_repeat', 'block'));
});

test('opener_run: three sentences in a row that open with the same word are noted', () => {
  assert.ok(has(lintScript(doc('Why?', ['This is one. This is two. This is three. Done.', CLEAN_CH[1]])), 'opener_run', 'note'));
});

test('question_density and not_x_but_y are notes', () => {
  assert.ok(has(lintScript(doc('Why? How? When? Who?', CLEAN_CH)), 'question_density', 'note'));
  const nx = 'It\'s not luck, it\'s math. It\'s not a rule, it\'s a habit. This is not just saving, but planning.';
  assert.ok(has(lintScript(doc('Why?', [nx, CLEAN_CH[1]])), 'not_x_but_y', 'note'));
});

test('tts_hazard: symbols and abbreviations a voice reads badly are noted', () => {
  const r = lintScript(doc('Why?', ['Rates hit 7% (the max), e.g. on cards. See https://x.com now.', CLEAN_CH[1]]));
  const ex = r.issues.filter((i) => i.code === 'tts_hazard').map((i) => i.excerpt).join(' ');
  for (const p of ['%', '(', 'e.g.', 'https://']) assert.ok(ex.includes(p), `${p} not in ${ex}`);
});

test('[F#] fact markers never count as text', () => {
  const r = lintScript(doc('Why?', ['Banks earned more [F1]. That is plain [F2].', CLEAN_CH[1]]));
  assert.ok(!r.issues.some((i) => /\[F\d/.test(i.excerpt)));
});

test('sectionsFromDoc: the saved doc render input maps to intro, chapters, outro', () => {
  const s = sectionsFromDoc({ hook: 'Title', intro: 'Intro text.', points: [{ title: 'A', line: 'Ch one.' }, { title: 'B', text: 'Ch two.' }], closing: 'Bye.' });
  assert.deepEqual(s.sections.map((x) => [x.id, x.role, x.text]), [['intro', 'intro', 'Intro text.'], ['ch1', 'chapter', 'Ch one.'], ['ch2', 'chapter', 'Ch two.'], ['outro', 'outro', 'Bye.']]);
});

test('sectionsFromShort: a Short maps to hook, points, closing', () => {
  const s = sectionsFromShort({ hook: 'Why?', points: [{ title: 'ONE', line: 'First.' }], closing: 'Go.' });
  assert.deepEqual(s.sections.map((x) => [x.id, x.role]), [['hook', 'hook'], ['p1', 'point'], ['closing', 'closing']]);
});
