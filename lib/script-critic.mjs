// Script critic — one LLM call that SCORES a script against a fixed rubric and names
// its weak sections. It never rewrites. Pure apart from the injected `call`.
// Spec: docs/superpowers/specs/2026-12-16-script-intelligence-design.md §9.2–9.4 (C1, C2, C7).
// QA:   docs/qa/script-intelligence-qa.md
//
// call(prompt) → raw model reply (string or object). The overall score is computed HERE
// from the weights, never taken from the model. A section item whose quote is not found
// verbatim (whitespace/quote-normalised) in its section is dropped.
import { stripMarkers } from './claim-check.mjs';

export const CRITIC_VERSION = '0.1.0';

export const DIMENSIONS = ['hook', 'human_tone', 'storytelling', 'retention', 'repetition', 'accuracy', 'transitions', 'voice_fit', 'audience_value', 'ending'];

export const WEIGHTS = Object.freeze({
  hook: 0.15, human_tone: 0.12, storytelling: 0.12, retention: 0.12, repetition: 0.08,
  accuracy: 0.12, transitions: 0.07, voice_fit: 0.07, audience_value: 0.10, ending: 0.05,
});

export const DEFAULT_QUALITY = Object.freeze({ min_overall: 3.6, min_dimension: Object.freeze({ accuracy: 4, hook: 3, human_tone: 3 }) });

// 5 / 1 anchors; 3 is in between. Pinned by tests via DIMENSIONS; edit wording here only.
const ANCHORS = {
  hook: ['the first two lines name a specific question or stake for this audience and promise a real answer', 'a greeting, a definition, a mood scene or a vague teaser'],
  human_tone: ['sounds told by one person to one listener, with natural spoken links', 'reads like an essay, a press release or a generic AI script'],
  storytelling: ['a clear arc; every section changes what the viewer understands', 'a list of interchangeable points with no arc'],
  retention: ['no section a viewer would skip; every opened question is paid off', 'padding, recaps, throat-clearing or promises never kept'],
  repetition: ['every section adds something new', 'the same idea or phrase restated'],
  accuracy: ['claims stay inside what the script supports, uncertainty is stated, no advice or predictions', 'overstated certainty, sweeping claims, advice or predictions'],
  transitions: ['each section starts where the last one left off', 'abrupt jumps between topics'],
  voice_fit: ['every sentence is easy to say aloud at normal speed', 'tongue-twisters, nested clauses, symbols or lists read aloud'],
  audience_value: ['the viewer can act on, or retell, something specific', 'generic advice anyone could guess'],
  ending: ['one repeatable takeaway and at most one natural call to action', 'a summary dump, a hard sell, or no ending'],
};

const LANE_TEXT = {
  doc: 'a long YouTube documentary episode (8–15 minutes), narrated by one synthetic voice',
  short: 'a YouTube Short (about 45 seconds), narrated by one synthetic voice',
};

const normQ = (t) => stripMarkers(String(t ?? '')).replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();

/** The narrated text the critic sees, with stable section ids. */
export function scriptBlock(script) {
  return (script?.sections || []).filter((s) => String(s?.text || '').trim()).map((s) => `[${s.id}]\n${stripMarkers(s.text)}`).join('\n\n');
}

export function buildCriticPrompt({ script, lane = 'doc', audience = '', channel = '', lintIssues = [] } = {}) {
  const rubric = DIMENSIONS.map((d) => `- ${d}: 5 = ${ANCHORS[d][0]}; 1 = ${ANCHORS[d][1]}`).join('\n');
  const notes = (lintIssues || []).slice(0, 25).map((i) => `- ${i.code} (${i.section}): ${i.excerpt}`).join('\n');
  return [
    'You are a strict, experienced YouTube script editor. You JUDGE a narration script; you never rewrite it.',
    `The script is ${LANE_TEXT[lane] || LANE_TEXT.doc}.`,
    channel ? `Channel: ${channel}.` : '',
    audience ? `Audience: ${audience}.` : '',
    'Its facts were already checked against sources by another system. Do not judge truth from your own memory. Under accuracy, judge only overstated certainty, sweeping claims, advice and predictions.',
    '',
    'Score every dimension from 1 to 5 (whole numbers only):',
    rubric,
    '',
    'Then list the weakest sections, at most 6. For each: the section id, the ONE dimension it fails most, its score on that dimension, an exact quote of 5–25 words copied character for character from THAT section, the problem in one sentence, and a fix hint in one sentence (what to change, not new text).',
    'List up to 3 strengths, one sentence each.',
    notes ? `\nAutomatic checks already found these (take them into account, do not repeat them as sections unless they hurt the viewer):\n${notes}` : '',
    '',
    'Return ONLY a JSON object, no prose, in exactly this shape:',
    `{"scores":{${DIMENSIONS.map((d) => `"${d}":1`).join(',')}},"sections":[{"id":"ch2","dimension":"retention","score":2,"quote":"…","issue":"…","fix_hint":"…"}],"strengths":["…"]}`,
    '',
    'SCRIPT:',
    scriptBlock(script),
  ].filter((l) => l !== '').join('\n');
}

export function overallScore(scores, weights = WEIGHTS) {
  let sum = 0;
  for (const d of DIMENSIONS) sum += (weights[d] || 0) * scores[d];
  return +sum.toFixed(2);
}

function parseJson(raw) {
  if (raw && typeof raw === 'object') return raw;
  const s = String(raw ?? '');
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

/** @returns {{ok:true, review, overall:number, dropped:number} | {ok:false, error:string}} */
export function parseCriticReply(raw, script) {
  const j = parseJson(raw);
  if (!j || typeof j !== 'object') return { ok: false, error: 'not_json' };
  const scores = {};
  for (const d of DIMENSIONS) {
    const v = j.scores?.[d];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > 5) return { ok: false, error: `invalid_score:${d}` };
    scores[d] = v;
  }
  const textById = new Map((script?.sections || []).map((s) => [s.id, normQ(s.text)]));
  const items = Array.isArray(j.sections) ? j.sections : [];
  const kept = items.filter((it) => {
    if (!it || !textById.has(it.id) || !DIMENSIONS.includes(it.dimension)) return false;
    if (!Number.isInteger(it.score) || it.score < 1 || it.score > 5) return false;
    const q = normQ(it.quote);
    return q.length >= 8 && textById.get(it.id).includes(q.replace(/[.!?]+$/, ''));
  }).map((it) => ({ id: it.id, dimension: it.dimension, score: it.score, quote: String(it.quote), issue: String(it.issue || ''), fix_hint: String(it.fix_hint || '') }));
  const strengths = (Array.isArray(j.strengths) ? j.strengths : []).map(String).slice(0, 3);
  return { ok: true, review: { scores, sections: kept, strengths }, overall: overallScore(scores), dropped: items.length - kept.length };
}

/** One critic pass with ONE retry on an unusable reply (C7). Never throws. */
export async function critiqueScript({ script, lane = 'doc', audience = '', channel = '', lintIssues = [], call }) {
  const prompt = buildCriticPrompt({ script, lane, audience, channel, lintIssues });
  let last = 'no_call';
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const raw = await call(attempt === 1 ? prompt : `${prompt}\n\nYour last reply was not valid. Reply with the raw JSON object ONLY.`);
      const r = parseCriticReply(raw, script);
      if (r.ok) return { ...r, attempts: attempt, version: CRITIC_VERSION };
      last = r.error;
    } catch (e) {
      last = `call_failed: ${String(e?.message || e).slice(0, 120)}`;
    }
  }
  return { ok: false, error: last, attempts: 2, version: CRITIC_VERSION };
}

/**
 * §9.4 decision. mode: 'shadow' | 'enforce'. Facts are decided elsewhere (claim-check) and are not
 * an input here: a fact failure keeps today's hold behaviour unchanged.
 * @returns {'pass'|'below_bar'|'hold'|'critic_unavailable'}
 */
export function decide({ critic, lintIssues = [], mode = 'shadow', quality = DEFAULT_QUALITY }) {
  const q = { ...DEFAULT_QUALITY, ...(quality || {}) };
  // lint_blocks_hold:false (owner's low bar, 2026-12-17): lint blocks are still refine targets, but only the score holds
  const blocked = q.lint_blocks_hold === false ? false : (lintIssues || []).some((i) => i.severity === 'block');
  if (!critic?.ok) return blocked ? (mode === 'enforce' ? 'hold' : 'below_bar') : 'critic_unavailable';
  const dimFail = Object.entries(q.min_dimension || {}).some(([d, min]) => (critic.review?.scores?.[d] ?? 0) < min);
  const below = blocked || critic.overall < q.min_overall || dimFail;
  if (!below) return 'pass';
  return mode === 'enforce' ? 'hold' : 'below_bar';
}
