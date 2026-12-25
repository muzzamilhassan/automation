// Editorial Deck planner — the white editorial look (CxbDeck) as a doc-lane style.
// Spec: docs/superpowers/specs/2026-12-13-editorial-deck-template-design.md (E3–E8, E10, E11, E18).
//
// approved skeleton -> short scenes (1–2 sentences, words VERBATIM) -> one brain call per chapter
// that only picks a scene type + visual fields -> every scene checked by validatePlan() and the
// facts rule (a number on screen must be said in the chapter) -> any bad scene becomes a safe
// title scene. Nothing here knows any channel: brand comes from the kit at render time.
import { validatePlan, SCENE_TYPES, COLOUR_NAMES, ICON_NAMES } from './cxb-plan.mjs';
import { deckPage } from '../explainer/remotion/deck-palettes.mjs';
import { numbersSaid, saidNumbers } from './shown-numbers.mjs';
import { labelSaid, motionFit, saysFall, saysRise, saysPassedOver } from '../explainer/remotion/motion-times.mjs';
import { scaleReadings, scaledValues, rescaleText } from './number-scale.mjs';

/** Scene types the planner may use. `three` is slow WebGL; `mockup` is a login form; `end` is ours. */
export const PLANNER_TYPES = ['title', 'flow', 'map', 'tree', 'compare', 'bars', 'recap', 'stack', 'web', 'receipt', 'dots', 'quote', 'timeline', 'split', 'news', 'meter'];
/** The hook (the opening ~30 s) is pictures only: no text-only `title` scene, and it opens on `flow`. */
export const HOOK_TYPES = ['flow', 'map', 'tree', 'compare', 'bars', 'stack', 'web', 'receipt', 'dots', 'timeline', 'split', 'meter'];

/** The GSAP scenes (spec 2026-12-25-gsap-motion-scenes.md): allowed, in the hook too, only with doc_presentation.motion_scenes. */
export const MOTION_TYPES = ['fanout', 'bypass', 'trend'];

/** Gaps between scenes. The reference cuts every 4–5 s with ~0.5 s pauses (CORRECTIONS box). */
// E46 (2026-12-15): word-to-word gaps — 450 ms in a scene, 700 ms at a scene change (Cloud X Berry
// pauses 0.45–0.88 s). Before, each gap also carried the voice clip's ~0.5 s lead-in + tail:
// 1.55 s at every scene change, 21% of the 14 Dec video silent.
export const EDITORIAL_PACING = { leadMs: 350, padMs: 420, sceneTailMs: 300, endMs: 2200, wordGapMs: 450, sceneWordGapMs: 700 };
// T1a F19: with scene_pacing 'sentence' the last scene holds 0.6 s past the last voice clip, not 2.2 s (CI dry run
// 51239915882: 2.6 s of still picture after the last word, then the deck's 0.4 s of empty page).
export const SENTENCE_END_MS = 600;
/** The doc lane's timeline pacing for the editorial deck; without 'sentence' it IS EDITORIAL_PACING. */
export const editorialPacing = (scenePacing) => (scenePacing === 'sentence' ? { ...EDITORIAL_PACING, endMs: SENTENCE_END_MS } : EDITORIAL_PACING);

const MAX_WORDS = 32;     // E4: one scene never carries more than this
const PAIR_WORDS = 22;    // two sentences share a scene only when they are this short together
const wc = (s) => String(s || '').split(/\s+/).filter(Boolean).length;

// T1a (spec 2026-12-20-motion-floor-t1a-editorial.md F2): with doc_presentation.scene_pacing = 'sentence' each spoken
// sentence gets its own scene, like the Cloud X Berry reference (a new scene every ~4–5 s); only two very short
// sentences share one.
export const SENTENCE_PAIR_WORDS = 12;

/** E3/E4: group a chapter's sentences into scenes, in order, words unchanged. */
export function groupSentences(sentences, { pairWords = PAIR_WORDS } = {}) {
  const groups = [];
  let cur = [];
  for (const s of sentences || []) {
    const words = wc(s);
    const curWords = cur.reduce((n, x) => n + wc(x), 0);
    const fits = cur.length === 1 && curWords + words <= pairWords && curWords + words <= MAX_WORDS;
    if (cur.length && !fits) { groups.push(cur); cur = []; }
    cur.push(s);
  }
  if (cur.length) groups.push(cur);
  return groups;
}

// ---------------------------------------------------------------- facts + safety

const norm = (w) => String(w || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const FILLER = new Set(['a', 'an', 'the', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'at', 'for', 'with', 'by', 'from', 'that', 'it', 'is', 'are', 'was', 'be']);
/** Every number written in a text, as plain digits ("1,200" -> "1200", "3.5" stays). */
export function numbersIn(text) {
  return (String(text || '').match(/\d[\d,]*(?:\.\d+)?/g) || []).map((n) => n.replace(/,/g, ''));
}
/** All the strings a scene will show (never its `line`/`words`). */
function shownStrings(sc) {
  const out = [];
  const walk = (v, k) => {
    // `from`/`to` are a web edge's node numbers, never drawn (E26); a dot grid's `count`/`of` are
    // drawn as dots and checked by their own rule in sceneProblems (E31)
    if (k === 'line' || k === 'words' || k === 't' || k === 'colour' || k === 'icon' || k === 'cue' || k === 'links' || k === 'from' || k === 'to' || k === 'count' || k === 'of') return;
    if (typeof v === 'string') out.push(v);
    else if (typeof v === 'number' && k !== 'n') out.push(String(v));
    else if (Array.isArray(v)) v.forEach((x) => walk(x, ''));
    else if (v && typeof v === 'object') Object.entries(v).forEach(([kk, vv]) => walk(vv, kk));
  };
  walk(sc, '');
  return out;
}

// caps that keep every scene inside the frame at 1920×1080 (layouts in cxb-deck.tsx)
export const CAP = { headline: 46, node: 22, kid: 30, field: 16, row: 42, item: 24, layer: 26, phrase: 40, label: 26, step: 22, sub: 18, token: 16,
  // E26/E27: the money scenes
  edge: 16, receiptTitle: 24, line: 22, value: 12, totalLabel: 14, totalValue: 14, payer: 22,
  // E29/E30: the number and quote scenes
  dotsValue: 10, dotsLabel: 40, dotsSource: 40, quote: 140, who: 30, role: 34, quoteSource: 44,
  // E33: the timeline
  date: 12, event: 24,
  // E35/E36: the money split and the news page
  splitLabel: 22, newsSentence: 90, newsTitle: 60, newsSource: 44,
  // E38: the usage meter
  meterTitle: 24, meterRow: 26, meterLabel: 22, meterValue: 14 };
const tooLong = (s, n) => typeof s === 'string' && s.length > n;
// T1a step 3 (spec 2026-12-20-motion-floor-t1a-editorial.md F9): with scene_pacing 'sentence', labels the renderer can
// shrink (fitLabel in explainer/remotion/fit-text.mjs) may run up to FIT_SCALE x their limit instead of getting the
// whole scene rejected and merged into a neighbour (22 Dec diagnosis: 6 merges + 2 text fallbacks in 3 chapters,
// every one a label a few characters over). Numbers, dates, values, quotes and headlines stay strict.
export const FIT_SCALE = 1.4;
export const SHRINKABLE = ['step', 'sub', 'node', 'kid', 'row', 'label', 'item', 'layer', 'edge', 'phrase'];
const FIT_CAP = Object.freeze({ ...CAP, ...Object.fromEntries(SHRINKABLE.map((k) => [k, Math.floor(CAP[k] * FIT_SCALE)])) });
/** E31/E37: the words of `text` that the narration `heard` never says (no invented quotes). */
const unsaidWords = (text, heard) => {
  const said = new Set(String(heard || '').split(/\s+/).map(norm).filter(Boolean));
  return String(text || '').split(/\s+/).map(norm).filter(Boolean).filter((w) => !said.has(w));
};
const saidList = (ws) => `"${ws.slice(0, 3).join('", "')}" ${ws.length === 1 ? 'is' : 'are'} never said`;

/** Problems that would put a scene on screen wrong. Empty = safe. `hook`: the scene is in the opening. */
// T1a F13 — every rule below, by kind. FACT (never repaired: the number, date, amount, quote, news sentence, source
// or dot count must be said): dots count/of, quote words, news sentence/title/source, E18 numbers, receipt/meter/split
// amounts via E18. SHAPE (never repaired): type allowed, hook types, hook opens on flow, validatePlan's missing fields,
// item counts and broken links/edges, map column / tree field / compare row / bar / recap counts. SIZE (never repaired;
// F9 lets shrinkable labels run 1.4x): every "too long". COSMETIC (repaired by repairScene in sentence mode, from the
// scene's own words): accent not in the headline, quote accentWords not in the quote, title phrase missing or unspoken,
// unknown colour name.
// `spelled` (T1a F14, sentence mode): a number the narration says in words counts as said (lib/shown-numbers.mjs).
export function sceneProblems(sc, spoken, { hook = false, first = false, fit = false, spelled = false, motion = false } = {}) {
  const C = fit ? FIT_CAP : CAP;
  const extra = motion ? MOTION_TYPES : [];
  const hookTypes = [...HOOK_TYPES, ...extra];
  const errs = [];
  if (![...PLANNER_TYPES, ...extra].includes(sc.t)) errs.push(`type "${sc.t}" is not allowed`);
  if (hook && !hookTypes.includes(sc.t)) errs.push(`the hook shows pictures, never a "${sc.t}" scene — use ${hookTypes.join('/')}`);
  if (hook && first && sc.t !== 'flow') errs.push('the hook must open on a "flow" scene');
  // E6/E23: CxbDeck draws a title's body from `phrase` (or `sub`); a headline alone is a blank screen
  if (sc.t === 'title' && !String(sc.phrase || '').trim() && !String(sc.sub || '').trim()) errs.push('a "title" needs a "phrase" (2–6 words copied from its narration) — a headline alone is a blank screen');
  (sc.steps || []).forEach((st) => {
    if (tooLong(st && st.text, C.step)) errs.push(`flow step "${st.text}" too long`);
    if (tooLong(st && st.sub, C.sub)) errs.push('a flow step sub-label is too long');
  });
  if (sc.token && tooLong(sc.token.text, C.token)) errs.push('the flow token text is too long');
  if (sc.counter && tooLong(sc.counter.label, C.label)) errs.push('the counter label is too long');
  const { errors, warnings } = validatePlan({ scenes: [sc] });
  errs.push(...errors);
  // a warning about an accent/phrase word means the screen and the voice disagree: not safe here
  errs.push(...warnings.filter((w) => /accent word|phrase word/.test(w)));
  if (tooLong(sc.headline, C.headline)) errs.push(`headline longer than ${C.headline} characters`);
  if (tooLong(sc.phrase, C.phrase)) errs.push(`phrase longer than ${C.phrase} characters`);
  if (sc.phrase && wc(sc.phrase) > 6) errs.push('phrase longer than 6 words');
  (sc.cols || []).flat().forEach((n) => { if (tooLong(n && n.text, C.node)) errs.push(`map node "${n.text}" too long`); });
  if (Array.isArray(sc.cols) && sc.cols.some((col) => !Array.isArray(col) || col.length > 3)) errs.push('a map column must be a list of at most 3 nodes');
  (sc.kids || []).forEach((k) => {
    if (tooLong(k && k.text, C.kid)) errs.push(`tree row "${k.text}" too long`);
    if ((k && k.fields || []).length > 2) errs.push('a tree row shows at most 2 fields');
    (k && k.fields || []).forEach((f) => { if (tooLong(f && f.v, C.field) || tooLong(f && f.k, C.field)) errs.push('a tree field is too long'); });
  });
  [sc.left, sc.right].forEach((side) => {
    if (!side) return;
    if (tooLong(side.title, C.label)) errs.push('a compare title is too long');
    if ((side.rows || []).length > 4) errs.push('a compare side shows at most 4 rows');
    (side.rows || []).forEach((r) => { if (tooLong(r, C.row)) errs.push('a compare row is too long'); });
  });
  if ((sc.bars || []).length > 6) errs.push('at most 6 bars');
  // T1a F20 (`fit` = scene_pacing 'sentence'): one bar compares nothing — SHAPE, so the retry asks again
  if (fit && sc.t === 'bars' && (sc.bars || []).length < 2) errs.push('a "bars" chart needs at least 2 bars');
  (sc.bars || []).forEach((b) => { if (tooLong(b && b.label, C.label)) errs.push('a bar label is too long'); });
  if ((sc.items || []).length > 6) errs.push('at most 6 recap items');
  (sc.items || []).forEach((it) => { if (tooLong(it && it.text, C.item)) errs.push('a recap item is too long'); });
  (sc.layers || []).forEach((L) => { if (tooLong(L && L.text, C.layer)) errs.push('a layer label is too long'); });
  // E26/E28: the money web
  if (sc.t === 'web') {
    (sc.nodes || []).forEach((nd) => {
      if (tooLong(nd && nd.text, C.node)) errs.push(`web node "${nd.text}" too long`);
      if (tooLong(nd && nd.sub, C.sub)) errs.push('a web node sub-label is too long');
    });
    (sc.edges || []).forEach((e) => { if (tooLong(e && e.label, C.edge)) errs.push(`web arrow label "${e.label}" too long`); });
  }
  // E27/E28: the receipt
  if (sc.t === 'receipt') {
    if (tooLong(sc.title, C.receiptTitle)) errs.push('the receipt title is too long');
    (sc.lines || []).forEach((l) => {
      if (tooLong(l && l.label, C.line)) errs.push(`receipt line "${l.label}" too long`);
      if (tooLong(l && l.value, C.value)) errs.push(`receipt value "${l.value}" too long`);
    });
    if (sc.total && (tooLong(sc.total.label, C.totalLabel) || tooLong(sc.total.value, C.totalValue))) errs.push('the receipt total is too long');
    if (sc.payer && tooLong(sc.payer.text, C.payer)) errs.push('the receipt payer is too long');
  }
  // E29/E31: the dot grid — its count must be said; its total too, unless it is a percentage of 100
  if (sc.t === 'dots') {
    if (tooLong(sc.value, C.dotsValue)) errs.push(`the big number "${sc.value}" is too long`);
    if (tooLong(sc.label, C.dotsLabel)) errs.push('the dot grid label is too long');
    if (tooLong(sc.source, C.dotsSource)) errs.push('the dot grid source is too long');
    const said = new Set(numbersIn(spoken));
    const inWords = spelled ? saidNumbers(spoken).all : new Set();
    const isSaid = (v) => said.has(String(Number(v))) || inWords.has(Number(v));
    const pct = /%|percent/i.test(`${sc.value || ''} ${sc.line || ''}`);
    if (Number.isInteger(Number(sc.count)) && !isSaid(sc.count)) errs.push(`fills ${sc.count} dots, but the narration never says ${sc.count}`);
    if (Number.isInteger(Number(sc.of)) && !isSaid(sc.of) && !(Number(sc.of) === 100 && pct)) errs.push(`shows ${sc.of} dots, but the narration never says ${sc.of} (only a percentage may use 100 unsaid)`);
  }
  // E33/E34: the timeline (its dates go through the E18 facts check below)
  if (sc.t === 'timeline') {
    (sc.events || []).forEach((ev) => {
      if (tooLong(ev && ev.date, C.date)) errs.push(`timeline date "${ev.date}" too long`);
      if (tooLong(ev && ev.text, C.event)) errs.push(`timeline event "${ev.text}" too long`);
    });
  }
  // E30/E31: the quote card — the quote is the narration's own words, never invented
  if (sc.t === 'quote') {
    if (tooLong(sc.quote, C.quote)) errs.push(`the quote is too long (at most ${C.quote} characters)`);
    if (tooLong(sc.who, C.who)) errs.push('the quoted name is too long');
    if (tooLong(sc.role, C.role)) errs.push('the quoted role is too long');
    if (tooLong(sc.source, C.quoteSource)) errs.push('the quote source is too long');
    const missing = unsaidWords(sc.quote, sc.line || spoken);
    if (missing.length) errs.push(`the quote must be the exact words the narration reads — ${saidList(missing)}`);
  }
  // E38/E39: the usage meter (amounts go through the E18 check below — so no invented timestamps)
  if (sc.t === 'meter') {
    if (tooLong(sc.title, C.meterTitle)) errs.push('the meter window title is too long');
    (sc.rows || []).forEach((r) => {
      if (tooLong(r && r.label, C.meterRow)) errs.push(`meter row "${r.label}" too long`);
      if (tooLong(r && r.value, C.value)) errs.push(`meter value "${r.value}" too long`);
    });
    if (sc.meter && (tooLong(sc.meter.label, C.meterLabel) || tooLong(sc.meter.value, C.meterValue))) errs.push('the meter total is too long');
  }
  // E35/E37: the money split (amounts go through the E18 check below; widths come from them)
  if (sc.t === 'split') {
    if (sc.total && (tooLong(sc.total.value, C.value) || tooLong(sc.total.label, C.splitLabel))) errs.push('the split total is too long');
    (sc.parts || []).forEach((p) => {
      if (tooLong(p && p.label, C.splitLabel)) errs.push(`split part "${p.label}" too long`);
      if (tooLong(p && p.value, C.value)) errs.push(`split value "${p.value}" too long`);
    });
  }
  // E36/E37: the news page — only words the voice reads; always attributed; never in the hook
  if (sc.t === 'news') {
    if (tooLong(sc.sentence, C.newsSentence)) errs.push(`the news sentence is too long (at most ${C.newsSentence} characters)`);
    if (tooLong(sc.title, C.newsTitle)) errs.push('the news title is too long');
    if (tooLong(sc.source, C.newsSource)) errs.push('the news source is too long');
    if (!String(sc.source || '').trim()) errs.push('a news page needs a "source": who reported it');
    const heard = sc.line || spoken;
    const ms = unsaidWords(sc.sentence, heard);
    if (ms.length) errs.push(`the news sentence must be the exact words the narration reads — ${saidList(ms)}`);
    const mt = unsaidWords(sc.title, heard);
    if (mt.length) errs.push(`the news title must use only words the narration says — ${saidList(mt)}`);
    (sc.points || []).forEach((p) => { if (tooLong(p && p.text, C.item)) errs.push('a news point is too long'); });
  }
  if (MOTION_TYPES.includes(sc.t)) errs.push(...motionProblems(sc, spoken, C));
  // E18: a number on screen must be said in the chapter
  const said = new Set(numbersIn(spoken));
  const kinds = spelled ? withScaled(saidNumbers(spoken), scaledValues(spoken)) : null;
  for (const s of shownStrings(sc)) {
    if (kinds && numbersSaid(s, kinds)) continue; // F14: said in words, as the same kind (money, percent)
    for (const n of numbersIn(s)) if (!said.has(n)) errs.push(`shows ${n}, which the narration never says`);
  }
  return [...new Set(errs)];
}

/** Motion scenes G5/G6: label sizes, and what the narration must say for the drawing to be true. */
function motionProblems(sc, spoken, C) {
  const errs = [];
  const heard = sc.line || spoken;
  const size = (v, cap, what) => { if (v != null && typeof v !== 'string') errs.push(`${what} must be plain text`); if (tooLong(v, cap)) errs.push(`${what} "${v}" too long (at most ${cap} characters)`); };
  // `spoken` is the chapter: a card may repeat a name said a sentence earlier ("they" -> "Workers")
  const mustBeSaid = (x) => { if (x && x.text && !labelSaid(x.text, spoken)) errs.push(`"${x.text}" is never said — name it with the narration's own words`); };
  if (sc.t === 'fanout') {
    size(sc.origin && sc.origin.text, C.node, 'the origin');
    size(sc.origin && sc.origin.tag, C.sub, 'the origin tag');
    (Array.isArray(sc.targets) ? sc.targets : []).forEach((g) => { size(g && g.text, C.node, 'the target'); mustBeSaid(g); });
  }
  if (sc.t === 'bypass') {
    [sc.origin, sc.skipped, sc.target].forEach((x) => { size(x && x.text, C.node, 'the card'); mustBeSaid(x); });
    size(sc.skipped && sc.skipped.note, C.sub, 'the note');
    size(sc.back && sc.back.text, C.node, 'the return label');
    if (!saysPassedOver(heard)) errs.push('a "bypass" needs narration that says someone is passed over (bypasses, skips, never reaches, instead of)');
  }
  if (sc.t === 'trend') {
    const lines = (Array.isArray(sc.lines) ? sc.lines : []).filter(Boolean);
    lines.forEach((l) => {
      size(l.text, C.node, 'the line name');
      size(l.measures, C.sub, 'the measure');
      size(l.low, CAP.node, 'the low label'); // one line on the chart: strict, or it shrinks too small to read
      size(l.end, CAP.node, 'the end label');
    });
    if (lines.length && !saysRise(heard)) errs.push('the line goes up, but this scene\'s narration never says a rise (rises, recovers, gains, lifts)');
    if (lines.some((l) => l.shape === 'dip-rise') && !saysFall(heard)) errs.push('the line dips, but this scene\'s narration never says a fall (falls, drops, a dip)');
  }
  return errs;
}

/** Number scale N3: the spoken pool plus the values said with a scale after a spoken decimal ("one point two billion"). */
const withScaled = (kinds, extra) => ({ ...kinds, all: new Set([...kinds.all, ...extra.all]), money: new Set([...kinds.money, ...extra.money]) });

// Number scale (spec 2026-12-23-number-scale-hint.md N2/N4/N5): fields whose text is the narration's own words or a
// date — never rescaled — and the fields shownStrings never draws as text.
const NO_RESCALE = new Set(['line', 'words', 't', 'colour', 'icon', 'cue', 'links', 'from', 'to', 'count', 'of', 'n', 'quote', 'sentence', 'phrase', 'phraseAccent', 'accentWords', 'date', 'year', 'source', 'who', 'role']);
/**
 * Number scale N2 (scene_pacing 'sentence'): a number written bare in a shown text field gets the scale the scene's
 * narration (or, for a number that narration never says, the chapter's `spoken` words) says it with ("700" + "seven hundred million" -> "700M"; "30" + "thirty percent" -> "30%"). Digits are never
 * changed; number fields (a bar's or counter's `v`) are never touched; anything unclear stays (N4).
 * Returns { sc: the scene (a copy when anything changed), fixed: [{ from, to }] }.
 */
export function rescaleScene(sc, line, spoken = '') {
  const readings = scaleReadings(line);
  const wider = spoken ? scaleReadings(spoken) : null;
  if (![...readings, ...(wider || [])].some((r) => r.suffix && r.suffix !== '?')) return { sc, fixed: [] };
  const fixed = [];
  const walk = (v, k) => {
    if (NO_RESCALE.has(k)) return v;
    if (typeof v === 'string') {
      return rescaleText(v, readings, fixed, wider);
    }
    if (Array.isArray(v)) return v.map((x) => walk(x, ''));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([kk, vv]) => [kk, walk(vv, kk)]));
    return v;
  };
  const out = walk(sc, '');
  return fixed.length ? { sc: out, fixed } : { sc, fixed: [] };
}

/** "What Happens When You Send a Message" -> "What happens when you send a message"; a word the
 *  narration capitalises mid-sentence (a name: OpenAI, Nvidia, London) keeps its capital. */
export function sentenceCase(title, spoken = '') {
  const proper = new Set();
  String(spoken).split(/(?<=[.!?])\s+/).forEach((sent) => sent.split(/\s+/).slice(1).forEach((w) => { if (/^[A-Z]/.test(w)) proper.add(norm(w)); }));
  return String(title || '').split(/\s+/).filter(Boolean).map((w, i) => {
    if (i === 0) return w;
    if (/^[A-Z0-9]{2,}$/.test(w.replace(/[^\p{L}\p{N}]/gu, '')) || /[a-z][A-Z]/.test(w)) return w; // AI, GPU, OpenAI
    return proper.has(norm(w)) ? w : w.toLowerCase();
  }).join(' ');
}

/** The words a title says word by word: the end of the line's first clause (null = no words). */
function phraseFrom(line) {
  const firstClause = String(line || '').split(/[,;:.!?—–]/)[0];
  // the END of the clause carries its point ("…press send"), so a long clause keeps its last
  // words, never a cut-off start; a fragment never opens on a filler word
  let words = firstClause.split(/\s+/).filter(Boolean);
  if (words.length > 6) words = words.slice(-6);
  while (words.length > 2 && (FILLER.has(norm(words[0])) || words.join(' ').length > CAP.phrase)) words.shift();
  return words.length ? words.join(' ').replace(/["“”]/g, '') : null;
}

/** E6: the safe scene: chapter title on top, the opening words of the line said word by word. */
export function fallbackScene(chapterTitle, line) {
  const headline = sentenceCase(String(chapterTitle || '').slice(0, CAP.headline).trim(), line) || 'Next';
  const scene = { t: 'title', headline };
  const phrase = phraseFrom(line);
  if (phrase !== null) scene.phrase = phrase;
  return scene;
}

/**
 * T1a F13 (scene_pacing 'sentence'): repair a scene's COSMETIC problems (see sceneProblems) from words already in the
 * scene or its narration, instead of rejecting it. Never changes a number, date, amount, quote, name or label.
 * Returns { sc: the scene (a copy when anything changed), fixed: [what was repaired] }.
 */
export function repairScene(sc, line) {
  const out = { ...sc };
  const fixed = new Set();
  const wordsOf = (txt) => String(txt).split(/\s+/).filter((w) => norm(w));
  // an accent keeps only its words that are in the headline; none left = the renderer accents the last word
  if (out.accent && typeof out.headline === 'string') {
    const hw = new Set(wordsOf(out.headline).map(norm));
    const all = String(out.accent).split(/\s+/).filter(Boolean);
    const keep = all.filter((w) => hw.has(norm(w)));
    if (keep.length !== all.length) { if (keep.length) out.accent = keep.join(' '); else delete out.accent; fixed.add('accent'); }
  }
  // a quote's highlighted words: only words of the quote, at most 3
  if (out.t === 'quote' && out.accentWords !== undefined) {
    const qw = new Set(wordsOf(out.quote || '').map(norm));
    const keep = Array.isArray(out.accentWords) ? out.accentWords.filter((w) => qw.has(norm(wordsOf(w)[0]))).slice(0, 3) : [];
    if (!Array.isArray(out.accentWords) || keep.length !== out.accentWords.length) { if (keep.length) out.accentWords = keep; else delete out.accentWords; fixed.add('accentWords'); }
  }
  // a title's phrase is words the voice says: missing (and no sub) or unspoken -> copied from the narration
  if (out.t === 'title') {
    const lw = new Set(wordsOf(line).map(norm));
    const blank = !String(out.phrase || '').trim() && !String(out.sub || '').trim();
    const unsaid = !!out.phrase && wordsOf(out.phrase).some((w) => !lw.has(norm(w)));
    const phrase = (blank || unsaid) ? phraseFrom(line) : null;
    if (phrase) { out.phrase = phrase; delete out.phraseAccent; fixed.add('phrase'); }
  }
  // a colour that is not a colour name is dropped: the renderer draws its default
  const clean = (v) => {
    if (Array.isArray(v)) return v.map(clean);
    if (!v || typeof v !== 'object') return v;
    const o = {};
    for (const [k, x] of Object.entries(v)) {
      if (k === 'colour' && x && !COLOUR_NAMES.includes(x)) { fixed.add('colour'); continue; }
      o[k] = clean(x);
    }
    return o;
  };
  const res = clean(out);
  return fixed.size ? { sc: res, fixed: [...fixed] } : { sc, fixed: [] };
}

/** T1a F16: the longest run of "title" scenes in a list of scene types, and where it starts (-1 = none). */
export function longestTitleRun(types) {
  let best = { len: 0, from: -1 };
  for (let k = 0, n = 0; k < types.length; k++) {
    n = types[k] === 'title' ? n + 1 : 0;
    if (n > best.len) best = { len: n, from: k - n + 1 };
  }
  return best;
}
/** F16: more titles in a row than this asks the existing retry (never a new call). */
export const MAX_TITLE_RUN = 2;

/** Keep only fields the renderer knows for the type; drop anything the brain wrote as narration. */
export function sanitiseScene(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const t = String(r.t || r.type || '');
  const spec = SCENE_TYPES[t];
  if (!spec) return { t };
  const out = { t };
  for (const k of [...spec.required, ...spec.optional]) if (r[k] !== undefined && k !== 'kicker') out[k] = r[k];
  return out;
}

/**
 * A scene the brain got wrong becomes PART of the diagram next to it (the diagram stays on screen
 * while those words are spoken) instead of a text screen. Previous good scene first, else the next
 * one; a merged scene carries at most 3 groups. Only a chapter with no usable diagram keeps text.
 */
export function mergeIntoDiagrams(items) {
  const out = items.map((x) => ({ ...x, sentences: [...x.sentences], parts: 1 }));
  // E20: only a DIAGRAM hosts; a title host stretched one headline over up to 3 scenes of voice
  const canHost = (x) => x.ok && x.sc.t !== 'title' && x.parts < 3;
  for (let k = 0; k < out.length; k++) {
    if (out[k].ok || out[k].gone) continue;
    let host = -1;
    for (let j = k - 1; j >= 0; j--) if (!out[j].gone) { if (canHost(out[j])) host = j; break; }
    if (host < 0) for (let j = k + 1; j < out.length; j++) if (!out[j].gone) { if (canHost(out[j])) host = j; break; }
    if (host < 0) continue;
    const h = out[host];
    h.sentences = host < k ? [...h.sentences, ...out[k].sentences] : [...out[k].sentences, ...h.sentences];
    h.parts += 1;
    h.sc = { ...h.sc, line: h.sentences.join(' ') };
    out[k].gone = true;
  }
  return out.filter((x) => !x.gone).map(({ gone, parts, ...x }) => x);
}

// ---------------------------------------------------------------- T2: the look's scene bias
// Spec docs/superpowers/specs/2026-12-23-distinct-looks-t2.md V6. A template's doc_presentation.scene_bias leans the
// brain toward the scene types that suit its look; it only adds ONE rule line to the chapter prompt (absent or unknown
// = the prompt is byte-identical). The facts rules are unchanged: a chart or a date on screen must still be said.

// a date as said: "1880s", "1989", "17th century" (years 1000–2099; never an amount such as "$1500" or "1500%")
const DATE_RE = /(?<![$£€\d.,])\b(?:\d{1,2}(?:st|nd|rd|th)[- ]century|1\d{3}s?|20\d{2}s?)\b(?![\d%]|[.,]\d)/gi;
/** The dates a text says, as said, in order, once each. */
export function datesIn(text) {
  return [...new Set(String(text || '').match(DATE_RE) || [])];
}
/** The numbers a text says that are not dates (what a chart could draw), as plain digits, once each. */
export function chartNumbersIn(text) {
  return [...new Set(numbersIn(String(text || '').replace(DATE_RE, ' ')))];
}
export const SCENE_BIASES = ['charts', 'history'];
const sceneList = (groups, find) => groups.map((g, i) => [i + 1, find(g.join(' '))]).filter(([, xs]) => xs.length).map(([n, xs]) => `S${n} (${xs.join(', ')})`).join(', ');

/** The one prompt rule a look adds (V6); '' for no bias or an unknown one. */
export function sceneBiasRule(bias, groups, { hook = false } = {}) {
  if (bias === 'charts') {
    const said = sceneList(groups, chartNumbersIn);
    return said
      ? `- THIS LOOK IS CHART-FIRST: wherever a scene's narration says a number (not a year), draw that number — bars, dots, split, receipt or meter, whichever fits what it measures — instead of a title, recap or stack. Numbers are said in: ${said}.`
      : '- THIS LOOK IS CHART-FIRST: no scene in this chapter says a number (other than a year), so use the usual mix of diagrams and never invent one.';
  }
  if (bias === 'history') {
    const said = sceneList(groups, datesIn);
    const all = datesIn(groups.map((g) => g.join(' ')).join(' '));
    const prefer = hook
      ? 'prefer timeline and flow (events or causes in the order they happened) over stack'
      : 'prefer timeline, flow (events or causes in the order they happened), quote (a real person\'s words read aloud) and news (a reported sentence with its source) over recap, stack and title';
    return `- THIS LOOK IS HISTORY-FIRST, a record of what happened: ${prefer}.${said ? ` Dates are said in: ${said}.` : ' No scene in this chapter says a date, so never invent one.'}${all.length >= 3 ? ` This chapter says ${all.length} dates (${all.join(', ')}): show them on a timeline (3–6 events in time order, each date exactly as said).` : ''}`;
  }
  return '';
}

// ---------------------------------------------------------------- the motion scenes' prompt lines (G3)

const MOTION_TYPE_LINES = `
- fanout: { "headline", "accent"?, "origin": { "text" (≤22), "tag"? (≤18, the place it sits in), "colour", "icon" }, "targets": [ { "text" (≤22), "colour", "icon", "cue"? } ] (2–4), "carries"? (icon of what travels, default "coin") } — something leaves ONE place and reaches several: coins stream out along a path to each target as it is spoken. Every target must be named in the narration.
- bypass: { "headline", "accent"?, "origin": { "text" (≤22), "colour", "icon" }, "skipped": { "text" (≤22), "colour", "icon", "note"? (≤18, what happened to them) }, "target": { "text" (≤22), "colour", "icon" }, "back"?: { "text" (≤22), "cue"? } (ONLY when the narration says it returns or repeats), "carries"? (icon) } — a route that bends around someone who gets nothing. ONLY when this scene's narration says they are passed over.
- trend: { "headline", "accent"?, "lines": [ { "text" (≤22, whose line it is), "colour", "icon", "cue"?, "shape": "dip-rise" or "rise", "measures"? (≤18, what goes up or down), "low"? (≤22, a label at the low point, dip-rise only), "end"? (≤22, how it ends) } ] (1–2) } — a line that falls then recovers, or only rises. ONLY when this scene's narration says so; never for something that only falls. The screen marks it "Illustration": put no numbers in it.`;
/** One rule line; it names the scenes whose words clearly match (first of each type), like the look rules above. */
export function motionRule(groups) {
  const fits = [];
  groups.forEach((g, i) => { const t = motionFit(g.join(' ')); if (t && !fits.some((f) => f.t === t)) fits.push({ t, n: i + 1 }); });
  return `
- MOTION SCENES (fanout, bypass, trend) are the most animated: choose one when a scene's narration truly matches it, at most one of each per chapter; for everything else use the other types.${fits.length ? ` In this chapter the words match in ${fits.map((f) => `S${f.n} (${f.t})`).join(', ')}: use that type there instead of map, compare or flow, unless its fields cannot be filled from what is said.` : ''}`;
}

// ---------------------------------------------------------------- the brain prompt

export function editorialChapterPrompt(sk, groups, { index = 0, total = 1, brand = '', niche = '', errors = [], bias = undefined, scenePacing = undefined, motionScenes = false } = {}) {
  const list = groups.map((g, i) => `S${i + 1}: ${g.join(' ')}`).join('\n');
  const hook = index === 0 && sk.key === 'intro';
  const biasRule = sceneBiasRule(bias, groups, { hook }); // T2 V6: '' = today's prompt exactly
  return `You design the visuals for a white, editorial explainer video${brand ? ` for the channel "${brand}"` : ''}${niche ? ` (${niche})` : ''}.
Chapter ${index + 1} of ${total}: "${sk.title}".
The narration is FIXED. Below, each scene S<n> is what the voice says while that scene is on screen. Never rewrite it.

${list}

For EVERY scene pick ONE type and fill its fields. Types:
- flow: { "headline", "accent"?, "steps": [ { "text" (≤22), "sub"? (≤18, mono detail), "colour", "icon", "cue"? } ] (3–5), "token"?: { "text" (≤16, the thing that travels: "Message", "$1", "Request"), "icon" }, "counter"?: { "label" (≤26), "v" (number SAID in the narration), "unit"? } } — a journey: the token travels card to card as each step is spoken. The strongest opening.
- title: { "headline", "accent"?, "phrase"? } — a statement. "phrase" = 2–6 words copied EXACTLY, in order, from that scene's narration; they appear word by word on the voice.
- map: { "headline", "accent"?, "colLabels"?: [4 short], "cols": [[node]...] (2–4 columns, 1–3 nodes each), "links": [[col,row,col,row]...] } — parts and how something travels between them. node = { "text" (≤22 chars), "colour", "icon" }.
- tree: { "headline", "accent"?, "root" (≤14 chars), "panel" (≤24 chars), "kids": [ { "text" (≤30), "colour", "icon", "cue"?, "fields"?: [{"k","v"}] (≤2, short), "status"? (one word) } ] (2–5) } — steps or parts inside one thing.
- compare: { "headline", "accent"?, "left": side, "right": side } — two options. side = { "title" (≤26), "colour", "icon", "cue"? (a word said when it should appear), "rows": [2–4 short rows ≤42 chars] }.
- bars: { "headline", "accent"?, "panel" (≤34), "unit"? ("ms","%","$bn"...), "bars": [ { "label" (≤26), "v" (number), "colour" } ] (2–6) } — ONLY when the narration says these numbers.
- recap: { "headline", "accent"?, "items": [ { "text" (≤24), "colour", "icon" } ] (3–6) } — a list of points.
- stack: { "headline", "accent"?, "layers": [ { "text" (≤26), "colour", "icon" } ] (2–5), "caption"? } — layers on top of each other.
- web: { "headline", "accent"?, "nodes": [ { "text" (≤22), "sub"? (≤18), "colour", "icon", "cue"? } ] (3–6), "edges": [ { "from", "to" (node numbers counted from 0), "label" (≤16, what moves: "$20 a month", "GPU orders", "power"), "cue"? } ] (2–7) } — who pays whom: companies, people or places and the money or goods moving between them. Use when the narration names 3 or more parties and what passes between them. Coins travel along every arrow. Do not give positions: the layout is automatic.
- receipt: { "headline", "accent"?, "title" (≤24, the thing being paid for: "One AI answer"), "lines": [ { "label" (≤22), "value" (≤12, the amount SAID, e.g. "3 cents"), "cue"? } ] (2–6), "total"?: { "label" (≤14), "value" (≤14, SAID) }, "payer"?: { "text" (≤22), "colour", "icon" } } — what one thing costs, line by line, and who pays. ONLY when the narration says the amounts.
- dots: { "headline", "accent"?, "count" (whole number SAID), "of" (4–100, SAID, or 100 for a percentage), "value" (≤10, the big number as said: "6 in 100", "53%"), "label" (≤40, what it means), "source"? (≤40), "colour"? } — a share: that many dots of the grid fill as the number is said. ONLY when the narration says the number.
- quote: { "headline", "accent"?, "quote" (≤140, the EXACT words the narration reads, copied word for word), "who" (≤30, the person named), "role"? (≤34), "year"? (4 digits, SAID), "source"? (≤44), "accentWords"? (≤3 words of the quote) } — a real person's words. ONLY when the narration reads a real person's words aloud. Never in the hook.
- timeline: { "headline", "accent"?, "events": [ { "date" (≤12, as SAID: "2017", "Nov 2022"), "text" (≤24, what happened), "cue"? } ] (3–6, in time order) } — dated events on a line, each appearing on its spoken date. ONLY when the narration says the dates.
- split: { "headline", "accent"?, "total": { "value" (≤12, the amount SAID: "$20"), "label"? (≤22) }, "parts": [ { "label" (≤22), "value" (≤12, the amount SAID), "colour", "cue"? } ] (2–5) } — where an amount goes: ribbons from the total to each part, sized from the amounts themselves. ONLY when the narration says the amounts.
- news: { "headline", "accent"?, "sentence" (≤90, the reported sentence the narration reads, copied word for word), "title"? (≤60, only words the narration says), "source" (≤44, who reported it and when, as SAID: "Reuters, March 2026"), "points"?: [ { "text" (≤24), "colour", "icon" } ] (0–2) } — a reported sentence highlighted on a plain redrawn news page; the page shows never a website, domain or outlet name, only the source line. ONLY when the narration reads a reported sentence word for word and names who reported it. Never in the hook.
- meter: { "headline", "accent"?, "title" (≤24, the window title: "API usage, one day"), "rows": [ { "label" (≤26, what was used: "Long answer"), "value" (≤12, the amount SAID), "cue"? } ] (2–6), "meter": { "label" (≤22: "Today's bill"), "value" (≤14, the total SAID) }, "colour"? } — usage adding up: lines land in a terminal window while the bill counts up. No timestamps or counts the narration does not say. ONLY when the narration says the amounts and they add up over uses (per question, per call, per hour); one item's cost in parts is a receipt.${motionScenes ? MOTION_TYPE_LINES : ''}

Rules:
- headline: 2–6 words, sentence case, ≤46 characters. "accent" = the 1–2 key words of the headline (copied exactly from it).
- Use concrete, specific labels (real names, real quantities from the narration). NEVER show a number the narration does not say.
- Show ONLY what the narration says. Never invent an opposite, a "bad" version, an extra option, step or part the voice does not mention: a compare needs both sides SAID; a tree lists only the steps SAID.
- Mix types across the chapter; do not use the same type more than twice in a row. Prefer diagrams (map/tree/compare/bars/stack) over title.${scenePacing === 'sentence' ? `
- At most about 1 scene in 4 is a "title", and never two "title" scenes in a row. When a sentence names things, steps or numbers, show them as a diagram (flow/tree/recap/map/compare/stack/web/bars), not a title.
- In a scene with several items (steps, nodes, rows, layers, points), the first item must be something said early in that scene's narration, never one the voice only says at the end — so the picture starts building as the voice starts.
- Write every number at the scale the voice says it, with its unit: "seven hundred million" is "700M" (never "700"), "one point two billion dollars" is "$1.2B", "thirty percent" is "30%", "four thousand" is "4K". Use the narration's own digits: never round or change a number.` : ''}
- "cue" must be a word spoken in that scene.${motionScenes ? motionRule(groups) : ''}${biasRule ? `\n${biasRule}` : ''}${hook ? `
- THIS CHAPTER IS THE HOOK — the first ~30 seconds that decide if the viewer stays. Every scene here is an animated diagram, NEVER "title" (no text-only screens).${scenePacing === 'sentence' ? ` Types allowed here: ${[...HOOK_TYPES, ...(motionScenes ? MOTION_TYPES : [])].join(', ')}. Any other type is rejected.` : ''} S1 MUST be "flow": the whole journey at a glance, with a token that travels and, if the narration says a number, a counter. Make it the most visual, concrete scene of the video.` : ''}
- colour: one of ${COLOUR_NAMES.filter((c) => c !== 'muted').join(', ')}. icon: one of ${ICON_NAMES.join(', ')}.
${errors.length ? `\nYour previous answer had these problems — fix them:\n- ${errors.slice(0, 8).join('\n- ')}\n` : ''}
Reply with JSON only: { "scenes": [ { "n": 1, "t": "...", ...fields }, ... ] } — one entry per scene, n = 1..${groups.length}.`;
}

// ---------------------------------------------------------------- the planner

/**
 * Plan an episode. Returns { scenes: [{ title, chapter, deck, lines: [{ say }] }] } — `lines` is
 * what the shared voice step reads; `deck` is the CxbDeck scene (its `line` = the words, verbatim).
 * Never throws for a chapter: a scene that cannot be made safe becomes the fallback (E6/E7).
 */
export async function planEditorial(skeleton, { call, brand = '', niche = '', attempts = 2, log = () => {}, sceneGapMs = 0, outageWaitMs = 0, scenePacing = undefined, sceneBias = undefined, motionScenes = false, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const scenes = [];
  let fallbacks = 0;
  for (let i = 0; i < skeleton.length; i++) {
    const sk = skeleton[i];
    if (i > 0 && sceneGapMs) await sleep(sceneGapMs);
    const sentence = scenePacing === 'sentence';
    const groups = groupSentences(sk.sentences, sentence ? { pairWords: SENTENCE_PAIR_WORDS } : {});
    const spoken = [sk.title, ...sk.sentences].join(' ');
    let best = null; // { built, bad }
    let errors = [];
    const hook = i === 0 && sk.key === 'intro';
    // E48: a rejected hook scene joins its neighbour and that picture stands still (19.6 s, DFD 25 Dec 2026) — ask once more
    const limit = () => (sentence && hook && attempts > 1 && best && best.bad ? attempts + 1 : attempts);
    for (let a = 1, blanks = 0; a <= limit() && !(best && best.bad === 0 && !best.runMsg);) {
      let raw = null;
      try { raw = await call(editorialChapterPrompt(sk, groups, { index: i, total: skeleton.length, brand, niche, errors, bias: sceneBias, ...(sentence ? { scenePacing } : {}), ...(motionScenes ? { motionScenes } : {}) })); } catch { raw = null; }
      if (!raw || !Array.isArray(raw.scenes)) {
        if (blanks >= 2) break;
        blanks++;
        if (outageWaitMs) { log(`[editorial] chapter ${i + 1}: no provider answered — waiting ${Math.round((outageWaitMs * blanks) / 1000)}s`); await sleep(outageWaitMs * blanks); }
        continue;
      }
      a++;
      const byN = new Map(raw.scenes.map((s, k) => [Number.isFinite(+(s && s.n)) ? +s.n : k + 1, s]));
      errors = [];
      const fresh = groups.map((g, k) => {
        const line = g.join(' ');
        let sc = { ...sanitiseScene(byN.get(k + 1)), line };
        let fixed = [];
        if (sentence) {
          const scaled = rescaleScene(sc, line, spoken); // number scale N2
          if (scaled.fixed.length) log(`[editorial] chapter ${i + 1}: S${k + 1} number scale ${[...new Set(scaled.fixed.map((f) => `${f.from} → ${f.to}`))].join("; ")}`);
          ({ sc, fixed } = repairScene(scaled.sc, line)); // F13
          if (scaled.fixed.length) fixed = ['scale', ...fixed];
        }
        const probs = sceneProblems(sc, spoken, { hook, first: k === 0, fit: sentence, spelled: sentence, motion: motionScenes });
        if (probs.length) return { sc: { ...fallbackScene(sk.title, line), line }, ok: false, why: `S${k + 1}: ${probs[0]}` };
        return { sc, ok: true, fixed };
      });
      // F15: a scene that passed in an earlier attempt is kept when this answer gets it wrong
      const built = sentence && best ? fresh.map((b, k) => (b.ok || !best.built[k].ok ? b : best.built[k])) : fresh;
      errors = built.filter((b) => !b.ok).map((b) => b.why);
      const bad = errors.length;
      // F16: a pile-up of title scenes (safe text scenes included) asks the retry — named first in its problems
      const run = sentence ? longestTitleRun(built.map((b) => b.sc.t)) : { len: 0, from: -1 };
      const runMsg = run.len > MAX_TITLE_RUN ? `S${run.from + 1}–S${run.from + run.len}: ${run.len} "title" scenes in a row` : '';
      if (!best || bad < best.bad || (sentence && bad === best.bad && run.len < best.run.len)) best = { built, bad, run, runMsg };
      if (bad) log(`[editorial] chapter ${i + 1} attempt ${a - 1}: ${bad}/${groups.length} scene(s) unusable — ${errors[0]}`);
      if (runMsg) {
        log(`[editorial] chapter ${i + 1} attempt ${a - 1}: ${runMsg}`);
        errors = [`${runMsg} — never two in a row: show what those sentences name (things, steps, numbers) as diagrams`, ...errors];
      }
    }
    const built = best ? best.built : groups.map((g) => ({ sc: { ...fallbackScene(sk.title, g.join(' ')), line: g.join(' ') }, ok: false }));
    const merged = mergeIntoDiagrams(built.map((b, k) => ({ ...b, sentences: groups[k] })));
    const nFall = merged.filter((m) => !m.ok).length;
    const nMerged = built.filter((b) => !b.ok).length - nFall;
    fallbacks += nFall;
    if (!best) log(`[editorial] chapter ${i + 1}: no answer from the brain — ${groups.length} safe scene(s)`);
    if (sentence && best) {
      const fixedKinds = [...new Set(best.built.filter((b) => b.ok).flatMap((b) => b.fixed || []))];
      const nFixed = best.built.filter((b) => b.ok && (b.fixed || []).length).length;
      if (nFixed) log(`[editorial] chapter ${i + 1}: ${nFixed} scene(s) repaired (${fixedKinds.join(', ')})`);
      if (best.runMsg) log(`[editorial] chapter ${i + 1}: ${best.run.len} "title" scenes in a row (S${best.run.from + 1}–S${best.run.from + best.run.len}) — no attempts left, kept as planned`);
    }
    log(`[editorial] chapter ${i + 1}: ${merged.map((m) => m.sc.t).join(', ')}${nMerged ? ` (${nMerged} joined a neighbouring diagram)` : ''}${nFall ? ` (${nFall} text fallback)` : ''}`);
    // E32: `key` (intro / chN / outro) lets the deck number the chapters
    // M1 SB9: `fallback` marks a scene replaced by its safe title (the storyboard records it; the props never read it)
    merged.forEach((m) => scenes.push({ title: sk.title, chapter: i, key: sk.key, deck: m.sc, lines: m.sentences.map((say) => ({ say })), ...(m.ok ? {} : { fallback: true }) }));
  }
  return { scenes, fallbacks };
}

// ---------------------------------------------------------------- props for the renderer

/** WCAG relative luminance of #RRGGBB. */
function lum(hex) {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
export function contrast(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
/** E11: the channel's accent, darkened step by step until it reads on white (≥ min:1). */
export function readableAccent(hex, { bg = '#FFFFFF', min = 4.5, fallback = '#7C3AED' } = {}) {
  const ok = /^#[0-9a-fA-F]{6}$/.test(String(hex || ''));
  let cur = ok ? String(hex).toUpperCase() : fallback;
  // E47: on a DARK page (luminance under 0.2) the accent is lightened toward white instead
  const dark = lum(/^#[0-9a-fA-F]{6}$/.test(String(bg)) ? String(bg) : '#FFFFFF') < 0.2;
  for (let k = 0; k < 60 && contrast(cur, bg) < min; k++) {
    cur = '#' + [1, 3, 5].map((i) => {
      const v = parseInt(cur.slice(i, i + 2), 16);
      return (dark ? Math.min(255, Math.round(v + (255 - v) * 0.08)) : Math.max(0, Math.round(v * 0.94))).toString(16).padStart(2, '0');
    }).join('').toUpperCase();
  }
  return cur;
}

/**
 * E11/E47 + T2 V5: the deck theme for a template's presentation and a channel kit. A dark-family palette
 * (doc_presentation.theme dark / ledger / archive, explainer/remotion/deck-palettes.mjs) makes the accent readable on
 * ITS page (lightened) and names itself as theme.mode; anything else is the white deck (accent darkened for white).
 */
export function editorialTheme(pres = {}, kit = {}) {
  const page = deckPage(pres.theme);
  return { accent: page ? readableAccent(kit.accent, { bg: page.bg }) : readableAccent(kit.accent), label: pres.brand || kit.label || '', badge: pres.badge || '', ...(page ? { mode: page.mode } : {}) };
}

/**
 * E10/E15: the CxbDeck props from a plan and its voiced timeline.
 * `lines` are buildDiagramTimeline's lines in plan order (one per `say`).
 */
export function editorialDeckProps(plan, lines, { totalMs, theme = {}, music = null, leadMs = EDITORIAL_PACING.leadMs, fps = 30, spread = false } = {}) {
  const scenes = [];
  const startsMs = [];
  // E32: chapters are the skeleton's chN keys, numbered in order; the hook and the outro get 0
  const chapterKeys = [...new Set(plan.scenes.map((sc) => sc.key).filter((key) => /^ch\d+$/.test(String(key || ''))))];
  let k = 0;
  let prevKey = null;
  let prevLastWord = null; // E46: absolute end of the previous scene's last spoken word
  for (const sc of plan.scenes) {
    const own = lines.slice(k, k + sc.lines.length);
    k += sc.lines.length;
    // E46: tighter gaps must never cut a scene before the previous scene's last word has ended
    const startMs = Math.max(0, (own[0] ? own[0].startMs : 0) - leadMs, prevLastWord !== null ? prevLastWord + 80 : 0);
    const ends = own.filter((l) => (l.words || []).length).map((l) => l.startMs + l.words[l.words.length - 1].t1);
    if (ends.length) prevLastWord = Math.max(...ends);
    startsMs.push(startMs);
    const words = own.flatMap((l) => (l.words || []).map((w) => ({ w: w.w, t0: w.t0 + l.startMs - startMs, t1: w.t1 + l.startMs - startMs })));
    const { line, ...visual } = sc.deck;
    const chapterNo = chapterKeys.indexOf(sc.key) + 1;
    // T1a F3: spread mode — unheard elements keep building until the scene's last spoken word (cue-times.mjs)
    const spreadUntil = spread && words.length ? words[words.length - 1].t1 / 1000 : null;
    scenes.push({ ...visual, words, chapterNo, chapterStart: chapterNo > 0 && sc.key !== prevKey, ...(spreadUntil ? { spreadUntil } : {}) });
    prevKey = sc.key;
  }
  const starts = startsMs.map((ms) => ms / 1000);
  const durs = startsMs.map((ms, i) => ((i + 1 < startsMs.length ? startsMs[i + 1] : totalMs) - ms) / 1000);
  return {
    template: 'editorial-deck', fps, scenes, starts, durs, chapterCount: chapterKeys.length,
    lines: lines.map((l) => ({ startMs: l.startMs, ms: l.ms, audio: l.audio })),
    music, theme,
  };
}

/** T1a F1: how long the planned scenes are — logged by the doc lane (the M0 tool measures the rendered video). */
export function pacingReport(props) {
  const d = (props?.durs || []).filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!d.length) return { scenes: 0, medianS: null, longestS: null, over8s: 0 };
  const mid = d.length >> 1;
  const median = d.length % 2 ? d[mid] : (d[mid - 1] + d[mid]) / 2;
  return { scenes: d.length, medianS: Math.round(median * 10) / 10, longestS: Math.round(d[d.length - 1] * 10) / 10, over8s: d.filter((x) => x > 8).length };
}
