// M3 — Story Plan + Hook Intelligence (shadow). Spec docs/superpowers/specs/2026-12-23-m3-story-plan-shadow.md;
// plan docs/research/script-to-visual-storytelling-engine.md §6 (H1 plan → H2 gates → H3 judge → H4 chooser), §13.1–13.2.
//
// Pure parts (prompt, parse, gates, judge parse, chooser) plus makeStoryPlan, which runs H1 → gates → (repair) →
// judge → chooser with an INJECTED call and a time budget. Nothing here reads the network, the database, the env or a
// channel name; lib/story-plan-shadow.mjs wires it into the doc lane. makeStoryPlan never throws.
import { createHash } from 'node:crypto';
import { checkSentence } from './claim-check.mjs';
import { sentences, words } from './fact-pack.mjs';
import { BAIT_RE } from './packaging.mjs';
import { HOOK_TYPES } from './editorial-plan.mjs';
import { PURPOSES, VISUAL_KINDS } from './storyboard.mjs';

export const STORY_PLAN_VERSION = 1;
/** §6.7, in catalogue order (M1's hook_* purposes without the prefix). */
export const TECHNIQUES = ['contradiction', 'mystery', 'unexpected_fact', 'relatable', 'transformation', 'question', 'story', 'emotion'];
export const GATES = ['grounded', 'honest', 'payoff', 'feasible', 'fits', 'coherent', 'fresh'];
export const CONCEPTS_WANTED = 4;
export const DEFAULT_HOOK_MAX_WORDS = 75;
export const MIN_AUDIO_WORDS = 8;
export const ONSCREEN_MAX_WORDS = 5;
export const THUMB_MAX_WORDS = 4;
export const PAYOFF_LAST_CHAPTER = 3;
export const FRESH_JACCARD = 0.6;
export const MIN_CALL_MS = 5000;
export const REPAIR_MIN_LEFT_MS = 30000;
export const MAX_RECORD_BYTES = 24 * 1024; // SP25: the stored record stays small inside full_render_input

const CATALOGUE = {
  contradiction: ['"It has no internet. It still works."', 'show both halves: the condition, then the impossible result', 'both halves must be facts below'],
  mystery: ['"So who sent that code?"', 'the thing with the missing piece visibly absent (a "?" node, a crossed-out link)', 'answered by chapter 3 at the latest'],
  unexpected_fact: ['"A single prompt costs the company more than you think."', 'a big number or dots, shown on the spoken number', 'the number is in the facts and is spoken'],
  relatable: ['"You have typed that code a hundred times."', 'everyday footage or a redrawn screen of the action', 'no invented personal stories ("I once…")'],
  transformation: ['"From a bank vault to a six-digit code."', 'before → after split or timeline', 'both states are in the facts'],
  question: ['"Why does your bank trust your phone\'s clock?"', 'the object the question is about, key part highlighted', 'not a yes/no question the title already answers'],
  story: ['"In 2010, a…"', 'a timeline or a dated photo', 'dated facts only'],
  emotion: ['"Losing access to your money is a specific kind of panic."', 'human footage of the situation', 'no fear-mongering'],
};
const ALIASES = {
  curiosity_gap: 'mystery', curiosity: 'mystery', curiosity_gap_mystery: 'mystery', strong_question: 'question',
  unexpected_story: 'story', emotional_connection: 'emotion', relatable_situation: 'relatable', surprising_fact: 'unexpected_fact',
};

// ------------------------------------------------------------------ small helpers

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v, max = 200) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const errMsg = (e) => String((e && e.message) || e).slice(0, 160);
const plainWords = (t) => String(t ?? '').split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
const lowerFlat = (t) => String(t ?? '').toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9%$' ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Light stem: plural / -ed / -ing off, then the first 6 letters ("investors" ≈ "investing" ≈ "invest"). */
export function stem(w) {
  let s = String(w || '').toLowerCase().replace(/['’]s$/, '').replace(/[^a-z0-9%$]/g, '');
  if (s.length > 4 && s.endsWith('ies')) s = `${s.slice(0, -3)}y`;
  else if (s.length > 5 && s.endsWith('ing')) s = s.slice(0, -3);
  else if (s.length > 4 && s.endsWith('ed')) s = s.slice(0, -2);
  else if (s.length > 3 && s.endsWith('s') && !s.endsWith('ss')) s = s.slice(0, -1);
  return s.slice(0, 6);
}
/** Content-word stems of a text (fact-pack's stop list; numbers kept). */
export const stems = (t) => new Set(words(String(t ?? '').replace(/[^A-Za-z0-9%$.\s'-]/g, ' ')).map(stem).filter(Boolean));
const jaccard = (a, b) => {
  const A = stems(a); const B = stems(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const x of A) if (B.has(x)) n++;
  return n / (A.size + B.size - n);
};

/** 'F4' | 'f4' | 'fp:4' | '[F4]' | 4 → 'F4'; anything else → null. */
export function factId(v) {
  const m = String(v ?? '').trim().match(/^\[?(?:f|fp:?)?\s*(\d{1,3})\]?$/i);
  return m ? `F${Number(m[1])}` : null;
}
const factIds = (list) => [...new Set((Array.isArray(list) ? list : [list]).map(factId).filter(Boolean))].slice(0, 12);

function normTechnique(t) {
  const k = String(t || '').toLowerCase().trim().replace(/^hook[_\s-]+/, '').replace(/[\s/-]+/g, '_');
  return TECHNIQUES.includes(k) ? k : (ALIASES[k] || null);
}

// ------------------------------------------------------------------ grammar (what the template can draw for a hook)

/**
 * The template's hook grammar (spec "Words used" table). `meta` = registry template meta, `pres` = docPresentation,
 * `plan` = docStoryPlan. A visual_grammar block (M6) replaces the derived lists.
 */
export function hookGrammar(meta, pres = {}, plan = null) {
  const story = isObj(meta) && isObj(meta.story_structure) ? meta.story_structure : {};
  const render = story.doc_render === 'diagram' || story.doc_render === 'storybook' ? story.doc_render : null;
  let family; let sceneTypes; let kinds;
  if (render === 'diagram') { family = 'editorial-deck'; sceneTypes = [...HOOK_TYPES]; kinds = ['diagram', 'data_viz', 'text_card']; }
  else if (render === 'storybook') {
    family = 'storybook';
    const layouts = Array.isArray(pres && pres.docLayouts) && pres.docLayouts.length ? pres.docLayouts : ['split'];
    sceneTypes = [...new Set(['hero', ...layouts])];
    kinds = [...(pres && pres.background === 'broll' ? ['stock_video'] : []), 'stock_photo', 'text_card'];
  } else { family = 'engine'; sceneTypes = ['title']; kinds = ['stock_video', 'stock_photo', 'text_card']; }
  const vg = isObj(meta) && isObj(meta.visual_grammar) ? meta.visual_grammar : null;
  if (vg && isObj(vg.hook) && Array.isArray(vg.hook.scene_types) && vg.hook.scene_types.length) sceneTypes = vg.hook.scene_types.map(String);
  if (vg && Array.isArray(vg.asset_kinds) && vg.asset_kinds.length) kinds = vg.asset_kinds.map(String).filter((k) => VISUAL_KINDS.includes(k));
  const hook = plan && isObj(plan.hook) ? plan.hook : null;
  return {
    family,
    scene_types: sceneTypes,
    kinds,
    max_words: hook && Number(hook.maxWords) > 0 ? Number(hook.maxWords) : DEFAULT_HOOK_MAX_WORDS,
    hook_seconds: hook ? Number(hook.seconds) || null : null,
    chapters: plan && Number(plan.chapters) > 0 ? Number(plan.chapters) : 8,
  };
}

// ------------------------------------------------------------------ H1: the plan prompt

/** The audience brief, compact: real viewer questions, the angle, the brief's own hook ideas (never facts). */
function briefLines(brief) {
  if (!isObj(brief)) return [];
  const out = [];
  const qs = (Array.isArray(brief.questions) ? brief.questions : []).filter((q) => q && q.kind === 'observed').map((q) => str(q.text, 160)).filter(Boolean).slice(0, 5);
  if (qs.length) out.push(`- Questions real viewers ask: ${qs.map((q) => `"${q}"`).join('; ')}`);
  if (brief.recommended_angle && str(brief.recommended_angle.text)) out.push(`- Suggested angle (hypothesis): ${str(brief.recommended_angle.text)}`);
  const hc = (Array.isArray(brief.hook_candidates) ? brief.hook_candidates : []).map((h) => str(h && h.text, 160)).filter(Boolean).slice(0, 3);
  if (hc.length) out.push(`- Hook ideas from the research (text only, no picture yet): ${hc.map((h) => `"${h}"`).join('; ')}`);
  return out.length ? ['AUDIENCE BRIEF (research to choose the angle — not facts):', ...out] : [];
}

/** SP7: the H1 prompt. */
export function buildPlanPrompt({ topic = '', channel = '', niche = '', audience = '', brief = null, pack = null, grammar, recentTechniques = [], repairNotes = '' } = {}) {
  const g = grammar || hookGrammar(null);
  const facts = Array.isArray(pack && pack.facts) ? pack.facts : [];
  const avoid = [...new Set((recentTechniques || []).slice(0, 2).filter((t) => TECHNIQUES.includes(t)))];
  const lastPayoff = Math.min(PAYOFF_LAST_CHAPTER, g.chapters);
  return [
    `You design the opening HOOK of a YouTube documentary for the channel "${channel}" (niche: ${niche}).`,
    `Episode topic: ${str(topic, 400)}`,
    audience ? `Audience: ${str(audience, 300)}` : '',
    ...briefLines(brief),
    '',
    'A hook is ONE idea said three ways at once: what the narrator says (audio), what the screen shows (visual) and the few words printed on screen. It opens a question the video REALLY answers with a sourced fact in an early chapter. The title angle and thumbnail words make the same promise.',
    '',
    `Design exactly ${CONCEPTS_WANTED} hook concepts, each with a DIFFERENT technique from this list:`,
    ...TECHNIQUES.map((t) => `- ${t}: audio like ${CATALOGUE[t][0]}; picture: ${CATALOGUE[t][1]}; rule: ${CATALOGUE[t][2]}`),
    avoid.length ? `The channel's last episodes used: ${avoid.join(', ')} — prefer other techniques.` : '',
    '',
    'WHAT THIS TEMPLATE CAN DRAW FOR A HOOK:',
    `- visual.scene_type: one of ${g.scene_types.join(', ')}`,
    `- visual.kind: one of ${g.kinds.join(', ')}. A real screen recording ("authentic_capture") is only possible with a fallback_kind from that list. Never AI images.`,
    '',
    'RULES (code checks every one; a concept that breaks one is thrown away):',
    `- audio: ${MIN_AUDIO_WORDS}-${Math.min(45, g.max_words)} words, the first lines the narrator says. No greeting, no channel name, no "in this video", never start with "Imagine", "Picture" or "Suppose", no made-up personal stories ("I once…").`,
    '- Use a number, name or quote ONLY if it is in a FACT below, written exactly as the FACT writes it (digits). No other numbers or names anywhere in the concept.',
    `- onscreen_text.text: at most ${ONSCREEN_MAX_WORDS} words, every word also said in the audio or the title angle; at_word = the spoken word it appears on.`,
    '- No bait ("you won\'t believe", "shocking", "insane", "mind-blowing", "nobody is talking about", "!!"). Words like "never", "always", "secret" only when a FACT says them.',
    `- promise: what the video will explain. payoff.fact_ids: only the 1 to 3 FACT ids (like "F4") that answer it best. payoff.chapter: 1 to ${lastPayoff}.`,
    '- KEY WORD: for each concept choose one plain noun or verb first (like "electricity"). Write that SAME word in all three: the audio, the title_angle and the promise. A synonym does not count ("power" is not "electricity"; "pays" is not "cost").',
    '- thumb_text: at most 4 words, all taken from the audio or the title angle.',
    '',
    `BEATS: plan the ${g.chapters} chapters as beats (chapter 0 = the hook): each beat {chapter, purpose, question, must_show, kind_hint, fact_ids}. purpose is one of ${PURPOSES.join(', ')}. kind_hint is one of ${g.kinds.join(', ')}. The beats are shared by all ${CONCEPTS_WANTED} concepts: for EACH concept, one beat whose chapter is that concept's payoff.chapter must list ALL of its payoff.fact_ids (one beat may carry the facts of several concepts).`,
    '',
    facts.length ? `FACTS:\n${facts.map((f) => `[F${f.n}] ${str(f.text, 400)}`).join('\n')}` : 'FACTS: none were found. Use no numbers and no names at all.',
    repairNotes ? `\nYOUR LAST CONCEPTS FAILED THESE CHECKS — design ${CONCEPTS_WANTED} new ones that pass:\n${repairNotes}` : '',
    '',
    `LAST CHECK before you answer: take the ${CONCEPTS_WANTED} concepts one by one. Read its payoff.chapter, find the beat of that chapter, and add any of its payoff.fact_ids the beat does not list yet. Then find its key word: if the audio, the title_angle or the promise does not contain that exact word, rewrite the promise or the title_angle so it does.`,
    '',
    'Return ONLY valid JSON, no markdown:',
    '{"concepts":[{"technique":"","audio":"","visual":{"kind":"","fallback_kind":"","scene_type":"","subject":"","must_show":[""],"motion":""},"onscreen_text":{"text":"","at_word":""},"promise":"","payoff":{"fact_ids":["F1"],"chapter":1},"title_angle":"","thumb_text":"","fact_ids":["F1"]}],"beats":[{"chapter":0,"purpose":"","question":"","must_show":[""],"kind_hint":"","fact_ids":["F1"]}]}',
  ].filter((l) => l !== '').join('\n');
}

// ------------------------------------------------------------------ parse (SP8)

/** The first JSON object in a model reply (code fences and prose around it tolerated). null when there is none. */
export function parseJsonReply(raw) {
  if (isObj(raw)) return raw;
  const s = String(raw ?? '');
  const tries = [s.replace(/^\s*```(?:json)?\s*/i, '').replace(/```\s*$/, '')];
  const a = s.indexOf('{'); const b = s.lastIndexOf('}');
  if (a >= 0 && b > a) tries.push(s.slice(a, b + 1));
  for (const t of tries) {
    try { const j = JSON.parse(t); if (isObj(j)) return j; } catch { /* next */ }
  }
  return null;
}

/** One concept, normalised; `valid: false` + `invalid` when a required field is missing. */
export function normalizeConcept(raw, i) {
  const c = isObj(raw) ? raw : {};
  const v = isObj(c.visual) ? c.visual : {};
  const ot = isObj(c.onscreen_text) ? c.onscreen_text : { text: typeof c.onscreen_text === 'string' ? c.onscreen_text : '' };
  const p = isObj(c.payoff) ? c.payoff : {};
  const technique = normTechnique(c.technique);
  const out = {
    id: `h${i + 1}`,
    technique: technique || str(c.technique, 40) || null,
    audio: str(c.audio, 600),
    visual: {
      kind: str(v.kind, 40), fallback_kind: str(v.fallback_kind, 40) || null, scene_type: str(v.scene_type, 40),
      subject: str(v.subject, 200), must_show: (Array.isArray(v.must_show) ? v.must_show : []).map((x) => str(x, 80)).filter(Boolean).slice(0, 5),
      motion: str(v.motion, 200),
    },
    onscreen_text: { text: str(ot.text, 80), at_word: str(ot.at_word, 40) || null },
    promise: str(c.promise, 200),
    payoff: { fact_ids: factIds(p.fact_ids), chapter: Number.isInteger(Number(p.chapter)) && String(p.chapter ?? '').trim() !== '' ? Number(p.chapter) : null },
    title_angle: str(c.title_angle, 120),
    thumb_text: str(c.thumb_text, 60),
    fact_ids: factIds(c.fact_ids),
    valid: true,
  };
  const missing = [];
  if (!technique) missing.push(`technique "${str(c.technique, 30)}" is not in the catalogue`);
  for (const [k, val] of [['audio', out.audio], ['visual.kind', out.visual.kind], ['visual.scene_type', out.visual.scene_type], ['promise', out.promise], ['title_angle', out.title_angle], ['thumb_text', out.thumb_text]]) {
    if (!val) missing.push(`${k} is missing`);
  }
  if (missing.length) { out.valid = false; out.invalid = missing; }
  return out;
}

/** One beat, normalised (unknown purpose / kind → null). */
function normalizeBeat(raw, chapters) {
  if (!isObj(raw)) return null;
  const ch = Number(raw.chapter);
  if (!Number.isInteger(ch) || ch < 0 || ch > chapters) return null;
  const purpose = String(raw.purpose || '').trim().toLowerCase();
  const kind = String(raw.kind_hint || '').trim().toLowerCase();
  return {
    chapter: ch,
    purpose: PURPOSES.includes(purpose) ? purpose : null,
    question: str(raw.question, 200) || null,
    must_show: (Array.isArray(raw.must_show) ? raw.must_show : []).map((x) => str(x, 80)).filter(Boolean).slice(0, 4),
    kind_hint: VISUAL_KINDS.includes(kind) ? kind : null,
    fact_ids: factIds([...(Array.isArray(raw.fact_ids) ? raw.fact_ids : []), ...(Array.isArray(raw.answer_fact_ids) ? raw.answer_fact_ids : [])]),
  };
}

/** SP8: the H1 reply → { concepts, beats } or null when there is no usable concept. Never throws. */
export function parsePlan(raw, { chapters = 8 } = {}) {
  try {
    const j = parseJsonReply(raw);
    if (!j || !Array.isArray(j.concepts) || !j.concepts.length) return null;
    const concepts = j.concepts.slice(0, CONCEPTS_WANTED).map(normalizeConcept);
    if (!concepts.some((c) => c.valid)) return null;
    const beats = (Array.isArray(j.beats) ? j.beats : []).map((b) => normalizeBeat(b, chapters)).filter(Boolean).slice(0, chapters * 3);
    return { concepts, beats };
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ H2: the gates (SP9–SP16)

const IMAGINE_OPEN = /^["“]?(?:imagine|picture|suppose|say you|let'?s say|let us say|now picture)\b/i;
const GREETING_OPEN = /^["“]?(?:hi|hello|hey|welcome|what'?s up|greetings)\b/i;
const IN_THIS_VIDEO = /\bin (?:this|today'?s) (?:video|episode)\b/i;
const ANECDOTE = /\b(?:i once|when i was|i remember|i used to|my (?:friend|wife|husband|dad|mom|mum|mother|father|grandfather|grandmother|brother|sister|boss))\b/i;
const ABSOLUTES = ['never', 'always', 'secret', 'secrets', "they don't want you to know"];

function gGrounded(c, ctx) {
  const reasons = [];
  const pack = ctx.pack || { facts: [], corpus: '' };
  const known = new Set((pack.facts || []).map((f) => `F${f.n}`));
  const check = (text, where, title) => {
    for (const s of (title ? [text] : sentences(text))) {
      if (!s) continue;
      const r = checkSentence(s, pack, { title });
      for (const p of r.problems) reasons.push(`grounded: ${where} — ${p}`);
    }
  };
  check(c.audio, 'audio', false);
  check(c.onscreen_text.text, 'on-screen text', true);
  check(c.thumb_text, 'thumbnail text', true);
  check(c.title_angle, 'title angle', true);
  const named = [...new Set([...c.fact_ids, ...c.payoff.fact_ids])];
  const unknown = named.filter((id) => !known.has(id));
  if (unknown.length) reasons.push(`grounded: fact id ${unknown.join(', ')} is not in the fact pack`);
  return { ok: !reasons.length, reasons };
}

function gHonest(c, ctx) {
  const reasons = [];
  const said = stems(`${c.audio} ${c.title_angle}`);
  const notSaid = [...stems(c.onscreen_text.text)].filter((w) => !said.has(w));
  if (notSaid.length) reasons.push(`honest: on-screen word(s) not said in the audio or title (${notSaid.slice(0, 3).join(', ')})`);
  for (const [where, t] of [['audio', c.audio], ['on-screen text', c.onscreen_text.text], ['thumbnail text', c.thumb_text], ['title angle', c.title_angle], ['promise', c.promise]]) {
    if (BAIT_RE.test(t)) reasons.push(`honest: bait wording in the ${where}`);
  }
  const first = sentences(c.audio)[0] || c.audio;
  if (IMAGINE_OPEN.test(first)) reasons.push('honest: opens on an imagined scene ("Imagine…")');
  if (GREETING_OPEN.test(first)) reasons.push('honest: opens on a greeting');
  if (IN_THIS_VIDEO.test(c.audio)) reasons.push('honest: says "in this video"');
  const label = String(ctx.channel || '').trim().toLowerCase();
  if (label && lowerFlat(first).startsWith(lowerFlat(label))) reasons.push('honest: opens on the channel name');
  if (ANECDOTE.test(c.audio)) reasons.push('honest: a first-person story ("I once…") the facts cannot support');
  const factText = lowerFlat((ctx.pack && ctx.pack.facts || []).map((f) => f.text).join(' '));
  const all = lowerFlat([c.audio, c.onscreen_text.text, c.thumb_text, c.title_angle].join(' '));
  for (const w of ABSOLUTES) {
    const re = new RegExp(`\\b${w.replace(/'/g, "'?")}\\b`);
    if (re.test(all) && !re.test(factText)) reasons.push(`honest: "${w}" is not said by any fact`);
  }
  return { ok: !reasons.length, reasons };
}

function gPayoff(c, ctx) {
  const reasons = [];
  const known = new Set((ctx.pack && ctx.pack.facts || []).map((f) => `F${f.n}`));
  const ids = c.payoff.fact_ids;
  const last = Math.min(PAYOFF_LAST_CHAPTER, ctx.grammar.chapters);
  if (!ids.length) reasons.push('payoff: no fact answers the promise');
  else if (ids.some((id) => !known.has(id))) reasons.push(`payoff: fact ${ids.filter((id) => !known.has(id)).join(', ')} is not in the fact pack`);
  const ch = c.payoff.chapter;
  if (!(Number.isInteger(ch) && ch >= 1 && ch <= last)) reasons.push(`payoff: answered in chapter ${ch ?? '?'} — must be chapter 1 to ${last}`);
  else if (ids.length && !(ctx.beats || []).some((b) => b.chapter === ch && ids.every((id) => b.fact_ids.includes(id)))) {
    reasons.push(`payoff: no beat of chapter ${ch} carries ${ids.join(', ')}`);
  }
  return { ok: !reasons.length, reasons };
}

function gFeasible(c, ctx) {
  const g = ctx.grammar;
  const { kind, fallback_kind: fb, scene_type: st } = c.visual;
  const reasons = [];
  if (!g.scene_types.includes(st)) reasons.push(`feasible: scene type "${st}" is not one this template draws for a hook`);
  let value = false;
  if (String(kind).startsWith('ai_')) reasons.push(`feasible: "${kind}" — generated imagery is not allowed`);
  else if (kind !== 'authentic_capture' && g.kinds.includes(kind)) value = true;
  else if (fb && g.kinds.includes(fb) && !String(fb).startsWith('ai_')) value = 'fallback';
  else reasons.push(kind === 'authentic_capture' ? 'feasible: a real screen recording needs a fallback kind this template has (no capture library yet)' : `feasible: kind "${kind}" is not one this template has`);
  if (reasons.length) value = false;
  return { ok: value !== false, value, reasons };
}

function gFits(c, ctx) {
  const reasons = [];
  const n = plainWords(c.audio).length;
  if (n < MIN_AUDIO_WORDS) reasons.push(`fits: audio is ${n} words (at least ${MIN_AUDIO_WORDS})`);
  if (n > ctx.grammar.max_words) reasons.push(`fits: audio is ${n} words (at most ${ctx.grammar.max_words})`);
  const o = plainWords(c.onscreen_text.text).length;
  if (o > ONSCREEN_MAX_WORDS) reasons.push(`fits: on-screen text is ${o} words (at most ${ONSCREEN_MAX_WORDS})`);
  const t = plainWords(c.thumb_text).length;
  if (t > THUMB_MAX_WORDS) reasons.push(`fits: thumbnail text is ${t} words (at most ${THUMB_MAX_WORDS})`);
  const at = c.onscreen_text.at_word;
  if (at && !stems(c.audio).has(stem(at)) && !lowerFlat(c.audio).split(' ').includes(lowerFlat(at))) reasons.push(`fits: at_word "${at}" is not a word of the audio`);
  return { ok: !reasons.length, reasons };
}

function gCoherent(c) {
  const reasons = [];
  const key = [...stems(c.promise)];
  const title = stems(c.title_angle); const audio = stems(c.audio);
  if (!key.some((w) => title.has(w) && audio.has(w))) reasons.push('coherent: the title angle and the audio do not share the promise\'s key word');
  const both = new Set([...title, ...audio]);
  const extra = [...stems(c.thumb_text)].filter((w) => !both.has(w));
  if (extra.length) reasons.push(`coherent: the thumbnail promises what the hook does not say (${extra.slice(0, 3).join(', ')})`);
  return { ok: !reasons.length, reasons };
}

/** G7 without the cross-concept technique rules (applied in gateConcepts). */
function gFreshOwn(c, ctx) {
  const reasons = [];
  const r = ctx.recent || {};
  const t = (r.titles || []).slice(0, 10).find((x) => jaccard(c.title_angle, x) >= FRESH_JACCARD);
  if (t) reasons.push(`fresh: title angle is too close to a recent title ("${str(t, 60)}")`);
  const first = sentences(c.audio)[0] || c.audio;
  const h = (r.hooks || []).slice(0, 10).find((x) => jaccard(first, sentences(x)[0] || x) >= FRESH_JACCARD);
  if (h) reasons.push(`fresh: the opening line is too close to a recent hook ("${str(h, 60)}")`);
  return reasons;
}

/**
 * SP9–SP16: every gate for every concept. ctx = { pack, beats, grammar, channel, recent: { titles, hooks,
 * techniques } }. Returns new concept objects with gates / pass / reasons (and fresh_waived when SP15's waiver
 * applied). Pure; never throws.
 */
export function gateConcepts(concepts, ctx) {
  const c0 = Array.isArray(concepts) ? concepts : [];
  const g = { ...ctx, grammar: ctx && ctx.grammar ? ctx.grammar : hookGrammar(null), beats: (ctx && ctx.beats) || [], recent: (ctx && ctx.recent) || {} };
  const last2 = (g.recent.techniques || []).slice(0, 2);
  const out = c0.map((c) => {
    if (!c || !c.valid) return { ...c, gates: Object.fromEntries(GATES.map((k) => [k, false])), pass: false, reasons: (c && c.invalid ? c.invalid : ['the concept is not usable']).map((r) => `shape: ${r}`) };
    const res = {};
    const reasons = [];
    const run = (k, fn) => {
      try {
        const r = fn();
        res[k] = r.value !== undefined ? r.value : r.ok;
        reasons.push(...r.reasons);
      } catch (e) { res[k] = false; reasons.push(`${k}: could not be checked (${errMsg(e)})`); }
    };
    run('grounded', () => gGrounded(c, g));
    run('honest', () => gHonest(c, g));
    run('payoff', () => gPayoff(c, g));
    run('feasible', () => gFeasible(c, g));
    run('fits', () => gFits(c, g));
    run('coherent', () => gCoherent(c, g));
    run('fresh', () => { const r = gFreshOwn(c, g); return { ok: !r.length, reasons: r }; });
    return { ...c, gates: res, reasons };
  });
  // cross-concept fresh rules: a repeated technique, then the last 2 episodes' techniques (waived when nothing else passes)
  const seen = new Map();
  for (const c of out) {
    if (!c.valid) continue;
    if (seen.has(c.technique)) { c.gates.fresh = false; c.reasons.push(`fresh: same technique as ${seen.get(c.technique)}`); } else seen.set(c.technique, c.id);
  }
  const passesExceptRecent = (c) => c.valid && GATES.every((k) => c.gates[k] !== false);
  const recentHit = (c) => last2.includes(c.technique);
  const others = out.filter((c) => passesExceptRecent(c) && !recentHit(c));
  for (const c of out) {
    if (!passesExceptRecent(c) || !recentHit(c)) continue;
    if (others.length) { c.gates.fresh = false; c.reasons.push(`fresh: technique "${c.technique}" was used by one of the last 2 episodes`); } else c.fresh_waived = true;
  }
  for (const c of out) c.pass = !!c.valid && GATES.every((k) => c.gates[k] !== false);
  return out;
}

/** Plain gate messages for the repair call; a payoff miss also says how to fix it (the gate itself stays strict). */
export function repairNotes(concepts) {
  const has = (c, start) => (c.reasons || []).some((r) => r.startsWith(start));
  const fix = (c) => (has(c, 'payoff: no beat of chapter') ? ` → add ${c.payoff.fact_ids.join(', ')} to the fact_ids of the chapter ${c.payoff.chapter} beat` : '')
    + (has(c, 'coherent: the title angle') ? ' → use one same key word in the audio, the title_angle and the promise' : '');
  return (concepts || []).map((c) => `- ${c.id} (${c.technique || '?'}): ${(c.reasons || []).slice(0, 4).join('; ') || 'not usable'}${fix(c)}`).join('\n');
}

// ------------------------------------------------------------------ H3: the judge (SP18, SP19)

function seededShuffle(list, seedText) {
  const out = [...list];
  let seed = parseInt(createHash('sha256').update(String(seedText)).digest('hex').slice(0, 8), 16) || 1;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** The order the judge sees (fixed for the same concepts). */
export const judgeOrder = (concepts) => seededShuffle((concepts || []).map((c) => c.id), (concepts || []).map((c) => c.audio).join('|'));

/** SP18: the judge prompt — ranking + yes/no per criterion + a quote; never a score. */
export function buildJudgePrompt(concepts, { topic = '', channel = '' } = {}) {
  const byId = new Map((concepts || []).map((c) => [c.id, c]));
  const order = judgeOrder(concepts);
  return [
    `You judge opening hooks for a YouTube documentary on the channel "${channel}". Topic: ${str(topic, 300)}`,
    'For each hook below: would a viewer who clicked keep watching? Judge only what is written.',
    '',
    ...order.map((id) => {
      const c = byId.get(id);
      return [`[${id}]`, `- narrator says: "${c.audio}"`, `- screen shows: ${c.visual.scene_type} — ${c.visual.subject}${c.visual.must_show.length ? ` (${c.visual.must_show.join('; ')})` : ''}`,
        `- on-screen words: "${c.onscreen_text.text}"`, `- promise: ${c.promise}`, `- title: "${c.title_angle}" · thumbnail: "${c.thumb_text}"`].join('\n');
    }),
    '',
    'Rank ALL hooks from best to worst. For each, quote the exact words from what the narrator says that hook the viewer, and answer yes or no:',
    'clear (understood on first hearing), curious (opens a real question), credible (no hype), relevant (matches the title), picture (the screen shows the same question). Never give numeric scores.',
    'Return ONLY valid JSON: {"ranking":["id","id"],"concepts":{"id":{"quote":"","clear":"yes","curious":"yes","credible":"yes","relevant":"yes","picture":"yes","note":""}}}',
  ].join('\n');
}

const yesNo = (v) => {
  const s = String(v ?? '').trim().toLowerCase();
  if (v === true || s === 'yes' || s === 'y' || s === 'true') return true;
  if (v === false || s === 'no' || s === 'n' || s === 'false') return false;
  return null;
};
const flatQuote = (t) => lowerFlat(t).replace(/'/g, '');

/** SP19: the judge reply → { ranking, appended, criteria } or null ("not run"). Only passing ids count. */
export function parseJudge(raw, concepts) {
  try {
    const j = parseJsonReply(raw);
    if (!j) return null;
    const passing = (concepts || []).filter((c) => c.pass).map((c) => c.id);
    const ranked = [...new Set((Array.isArray(j.ranking) ? j.ranking : []).map((x) => String(x).trim().replace(/^\[|\]$/g, '')))].filter((id) => passing.includes(id));
    if (!ranked.length) return null;
    const appended = passing.filter((id) => !ranked.includes(id));
    const per = isObj(j.concepts) ? j.concepts : {};
    const criteria = {};
    for (const id of passing) {
      const e = isObj(per[id]) ? per[id] : {};
      const c = concepts.find((x) => x.id === id);
      const quote = str(e.quote, 240);
      criteria[id] = {
        quote, quote_ok: !!quote && flatQuote(c.audio).includes(flatQuote(quote)),
        clear: yesNo(e.clear), curious: yesNo(e.curious), credible: yesNo(e.credible), relevant: yesNo(e.relevant), picture: yesNo(e.picture),
        note: str(e.note, 200),
      };
    }
    return { ranking: [...ranked, ...appended], appended, criteria };
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ H4: the chooser (SP20)

/** Deterministic: best-ranked passing concept; no ranking or tie → least-used technique in the last 5, then order. */
export function chooseConcept(concepts, judge, recentTechniques = []) {
  const passers = (concepts || []).filter((c) => c.pass);
  if (!passers.length) return { chosen: null, reason: 'no concept passed the gates — the writer keeps today\'s hook' };
  if (passers.length === 1) return { chosen: passers[0].id, reason: 'the only concept that passed the gates' };
  const last5 = (recentTechniques || []).slice(0, 5);
  const used = (t) => last5.filter((x) => x === t).length;
  const order = new Map(passers.map((c, i) => [c.id, i]));
  const ranking = judge && Array.isArray(judge.ranking) ? judge.ranking : null;
  const appended = new Set((judge && judge.appended) || []);
  const rankOf = (id) => (ranking && ranking.includes(id) && !appended.has(id) ? ranking.indexOf(id) : Infinity);
  const sorted = [...passers].sort((a, b) => (rankOf(a.id) - rankOf(b.id)) || (used(a.technique) - used(b.technique)) || (order.get(a.id) - order.get(b.id)));
  const top = sorted[0];
  const second = sorted[1];
  if (rankOf(top.id) !== Infinity && rankOf(top.id) !== rankOf(second.id)) return { chosen: top.id, reason: `rank ${rankOf(top.id) + 1} among gate-passers` };
  if (used(top.technique) !== used(second.technique)) return { chosen: top.id, reason: `${ranking ? 'judge tie' : 'no judge ranking'} — the technique least used in the last 5 (${top.technique}, ${used(top.technique)} of ${last5.length})` };
  return { chosen: top.id, reason: `${ranking ? 'judge tie' : 'no judge ranking'} — first in order among equals` };
}

// ------------------------------------------------------------------ the whole step (makeStoryPlan)

const TRANSIENT = /HTTP (?:408|429|5\d\d)\b/;
const sawTransient = (attempts) => (attempts || []).some((a) => a && !a.ok && !a.skipped && (TRANSIENT.test(String(a.detail || '')) || a.error_class === 'timeout'));

function withTimeout(promise, ms) {
  let t;
  return Promise.race([
    Promise.resolve(promise).then((v) => ({ v }), (e) => ({ e })),
    new Promise((r) => { t = setTimeout(() => r({ timeout: true }), Math.max(0, ms)); }),
  ]).finally(() => clearTimeout(t));
}

/**
 * Runs H1 → gates → (repair) → judge → chooser. Never throws; always returns a §13.2 record.
 * @param {object} p
 * @param {(prompt: string, o: { purpose: 'plan'|'repair'|'judge', avoidProvider: string|null, timeoutMs: number }) =>
 *   Promise<{ ok: boolean, content?: string, provider?: string, model?: string, attempts?: object[], error?: string }>} p.call
 * @param {object} p.inputs { topic, channel, niche, audience, brief, pack, grammar, recent: { titles, hooks, techniques } }
 * @param {boolean} [p.tight] the day's budget looks tight: no repair, and the providers in tightExclude are not used
 * @param {string[]} [p.tightExclude] providers to leave out on a tight day (the shadow step passes ['groq'])
 */
export async function makeStoryPlan({ call, inputs = {}, mode = 'shadow', requestedMode = 'shadow', budgetMs = 90000, tight = false, tightExclude = [], minCallMs = MIN_CALL_MS, clock = Date.now, now = () => new Date().toISOString() } = {}) {
  const t0 = clock();
  const left = () => budgetMs - (clock() - t0);
  const grammar = inputs.grammar || hookGrammar(null);
  const recent = inputs.recent || {};
  const rec = {
    version: STORY_PLAN_VERSION, mode, requested_mode: requestedMode, status: 'failed', reason: null, family: grammar.family,
    concepts: [], judge: null, chosen: null, chosen_technique: null, chosen_reason: null, beats: [],
    calls: { plan: 0, judge: 0, repair: 0 }, providers: {},
    inputs: { facts: Array.isArray(inputs.pack && inputs.pack.facts) ? inputs.pack.facts.length : 0, brief: !!inputs.brief, recent_techniques: (recent.techniques || []).slice(0, 5) },
    ms: 0, budget_ms: budgetMs, created_at: null,
  };
  const finish = (status, reason) => {
    rec.status = status; rec.reason = reason || rec.reason; rec.ms = Math.max(0, clock() - t0);
    try { rec.created_at = now(); } catch { rec.created_at = null; }
    // SP25 size cap: drop the repair's first round, then the later beats, until the record fits
    try {
      if (JSON.stringify(rec).length > MAX_RECORD_BYTES) delete rec.first_concepts;
      while (JSON.stringify(rec).length > MAX_RECORD_BYTES && rec.beats.length) { rec.beats = rec.beats.slice(0, Math.floor(rec.beats.length * 0.75)); rec.beats_trimmed = true; }
    } catch { /* the record stays as it is */ }
    return rec;
  };
  let busyDay = !!tight;
  const ask = async (purpose, prompt, avoidProvider = null) => {
    const ms = left();
    if (ms < minCallMs) return { timeout: true };
    rec.calls[purpose] += 1;
    const r = await withTimeout((async () => call(prompt, { purpose, avoidProvider, exclude: busyDay ? [...tightExclude] : [], timeoutMs: ms }))(), ms);
    if (r.timeout) return { timeout: true };
    if (r.e) return { ok: false, error: errMsg(r.e) };
    return r.v || { ok: false, error: 'no answer' };
  };
  try {
    if (typeof call !== 'function') return finish('failed', 'no model call available');
    const promptInputs = { topic: inputs.topic, channel: inputs.channel, niche: inputs.niche, audience: inputs.audience, brief: inputs.brief, pack: inputs.pack, grammar, recentTechniques: recent.techniques || [] };
    const gateCtx = { pack: inputs.pack, grammar, channel: inputs.channel, recent };
    // H1
    const r1 = await ask('plan', buildPlanPrompt(promptInputs));
    if (r1.timeout) return finish('timeout', 'the plan call did not answer within the time budget');
    if (!r1.ok) return finish('failed', `the plan call failed (${r1.error || 'no provider answered'})`);
    rec.providers.plan = r1.provider || null;
    busyDay = busyDay || sawTransient(r1.attempts);
    let plan = parsePlan(r1.content, { chapters: grammar.chapters });
    if (!plan) return finish('failed', 'the plan reply had no usable concept (not JSON or no concepts)');
    rec.beats = plan.beats;
    rec.concepts = gateConcepts(plan.concepts, { ...gateCtx, beats: plan.beats });
    // repair (SP17)
    if (!rec.concepts.some((c) => c.pass)) {
      if (busyDay) rec.reason = 'no concept passed; repair skipped (the day\'s free calls look tight)';
      else if (left() < Math.min(REPAIR_MIN_LEFT_MS, budgetMs / 3)) rec.reason = 'no concept passed; repair skipped (not enough time left)';
      else {
        const r2 = await ask('repair', buildPlanPrompt({ ...promptInputs, repairNotes: repairNotes(rec.concepts) }));
        if (r2.ok) {
          rec.providers.repair = r2.provider || null;
          busyDay = busyDay || sawTransient(r2.attempts);
          const p2 = parsePlan(r2.content, { chapters: grammar.chapters });
          if (p2) {
            rec.first_concepts = rec.concepts.map((c) => ({ id: c.id, technique: c.technique, pass: c.pass, reasons: c.reasons.slice(0, 4) }));
            plan = p2;
            rec.beats = p2.beats;
            rec.concepts = gateConcepts(p2.concepts, { ...gateCtx, beats: p2.beats });
          } else rec.reason = 'no concept passed; the repair reply had no usable concept';
        } else rec.reason = r2.timeout ? 'no concept passed; the repair call ran out of time' : `no concept passed; the repair call failed (${r2.error || 'no provider answered'})`;
      }
    }
    const passing = rec.concepts.filter((c) => c.pass);
    // H3 (SP18): only when there is a choice to make
    if (passing.length >= 2) {
      const r3 = await ask('judge', buildJudgePrompt(passing, { topic: inputs.topic, channel: inputs.channel }), rec.providers.plan || null);
      if (r3.timeout) rec.judge = { status: 'not_run', reason: 'the judge did not answer within the time budget' };
      else if (!r3.ok) rec.judge = { status: 'not_run', reason: `the judge call failed (${r3.error || 'no provider answered'})` };
      else {
        const j = parseJudge(r3.content, rec.concepts);
        rec.judge = j ? { status: 'ok', provider: r3.provider || null, model: r3.model || null, order_shown: judgeOrder(passing), ...j } : { status: 'not_run', reason: 'the judge reply ranked nothing usable' };
        if (j) rec.providers.judge = r3.provider || null;
      }
    } else rec.judge = { status: 'skipped', reason: passing.length ? 'not needed (one concept passed)' : 'not needed (no concept passed)' };
    // H4
    const ch = chooseConcept(rec.concepts, rec.judge && rec.judge.status === 'ok' ? rec.judge : null, recent.techniques || []);
    rec.chosen = ch.chosen;
    rec.chosen_reason = ch.reason;
    rec.chosen_technique = ch.chosen ? (rec.concepts.find((c) => c.id === ch.chosen) || {}).technique || null : null;
    const timedOut = rec.judge && /time budget/.test(rec.judge.reason || '');
    if (!rec.chosen) return finish('no_pass', rec.reason || ch.reason);
    return finish(timedOut ? 'timeout' : 'ok', timedOut ? 'the judge ran out of time; chosen without it' : null);
  } catch (e) {
    return finish('failed', `the story plan stopped (${errMsg(e)})`);
  }
}

// ------------------------------------------------------------------ the one log line (SP23)

const shortReason = (r) => String(r).split(':')[0];
/** The summary line for a record (or a skip). */
export function summaryLine(rec) {
  if (!rec) return '[story-plan] skipped: no record';
  const n = rec.concepts.length;
  const p = rec.concepts.filter((c) => c.pass).length;
  const counts = {};
  for (const c of rec.concepts) for (const k of new Set((c.reasons || []).map(shortReason))) counts[k] = (counts[k] || 0) + 1; // concepts per gate
  const fails = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ×${v}`).join(', ');
  const j = rec.judge;
  const judge = !j ? 'judge not reached' : j.status === 'ok' ? `judge ${j.provider || '?'} ${j.ranking.join('>')}` : `judge ${j.status === 'skipped' ? 'skipped' : 'not run'} (${j.reason})`;
  const chosen = rec.chosen ? `chosen ${rec.chosen} (${rec.chosen_technique})` : 'chosen none';
  const calls = rec.calls.plan + rec.calls.judge + rec.calls.repair;
  const on = rec.requested_mode === 'on' ? ' [on requested — runs as shadow]' : '';
  const head = rec.status === 'failed' || (rec.status === 'timeout' && !n) ? `${rec.status} — ${rec.reason}` : `${n} concepts, ${p}/${n} pass gates${fails ? ` (fails: ${fails})` : ''}; ${judge}; ${chosen}${rec.status === 'timeout' ? ` — ${rec.reason}` : ''}`;
  return `[story-plan] shadow${on}: ${head}; ${calls} call(s), ${(rec.ms / 1000).toFixed(1)} s`;
}
