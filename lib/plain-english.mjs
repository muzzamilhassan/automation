// Plain-English checker — how easy is a script's English? (L1, measure only)
// Spec: docs/superpowers/specs/2026-12-20-plain-english-l1-measure.md (P1–P5, P7)
// QA:   docs/qa/plain-english-l1-qa.md
//
// Pure: no network, no file or database I/O at call time. Word levels come from the CEFR-J Wordlist v1.6
// (lib/data/cefrj-wordlist-1.6.json, citation in NOTICE.md). "Known" = a word at A1–B1 after simple
// lemmatising, a number, a name, an abbreviation, or a glossary term. Research suggests ~95% known words
// for listening comprehension; thresholds for L2 are set from calibration data, not here.
import { createRequire } from 'node:module';
import { sentences } from './fact-pack.mjs';
import { stripMarkers } from './claim-check.mjs';

const require = createRequire(import.meta.url);
/** The derived CEFR-J data: { source, licence, counts, levels: { A1: [...], A2: [...], B1: [...], B2: [...] } }. */
export const WORDLIST = require('./data/cefrj-wordlist-1.6.json');

const RANK = { A1: 1, A2: 2, B1: 3, B2: 4 };
const LEVEL = new Map();
for (const [lvl, words] of Object.entries(WORDLIST.levels)) for (const w of words) LEVEL.set(w, lvl);

// L3 A1/A2 (docs/superpowers/specs/2026-12-23-plain-english-l3.md): everyday words CEFR-J v1.6 does not have (it was
// built before smartphones were everywhere). NOT part of CEFR-J — our own short list, each with its reason. They are
// looked up only when no CEFR-J headword matches a word form, so no CEFR-J word ever changes level ("apply" stays
// "apply", not "app" + "-ly"). Keep it short: add a word only when a B1 learner clearly knows it.
export const EVERYDAY_EXTRAS = Object.freeze({
  app: { level: 'A2', reason: 'phone apps are part of daily life; CEFR-J lists "application" only in its formal sense' },
  smartphone: { level: 'A2', reason: 'CEFR-J has "phone" and "mobile" but not the word everyone now uses for them' },
  subscribe: { level: 'B1', reason: 'the YouTube button every viewer sees, and every episode outro asks for it' },
});

// Irregular forms → headword (common verbs, nouns, comparatives). Fixed table, no dependency (P2).
const IRREGULAR = Object.fromEntries(Object.entries({
  be: 'am is are was were been being', have: 'has had having', do: 'does did done doing',
  go: 'goes went gone', make: 'made', pay: 'paid', say: 'said says', take: 'took taken', see: 'saw seen',
  get: 'got gotten', give: 'gave given', know: 'knew known', think: 'thought', buy: 'bought', bring: 'brought',
  build: 'built', sell: 'sold', tell: 'told', find: 'found', leave: 'left', feel: 'felt', keep: 'kept', hold: 'held',
  begin: 'began begun', become: 'became', come: 'came', run: 'ran', spend: 'spent', send: 'sent', lose: 'lost',
  mean: 'meant', meet: 'met', win: 'won', write: 'wrote written', speak: 'spoke spoken', rise: 'rose risen',
  fall: 'fell fallen', grow: 'grew grown', draw: 'drew drawn', drive: 'drove driven', eat: 'ate eaten',
  break: 'broke broken', choose: 'chose chosen', forget: 'forgot forgotten', hide: 'hid hidden', lead: 'led',
  lend: 'lent', stand: 'stood', understand: 'understood', sit: 'sat', sleep: 'slept', teach: 'taught',
  catch: 'caught', fight: 'fought', seek: 'sought', throw: 'threw thrown', wear: 'wore worn', fly: 'flew flown',
  shake: 'shook shaken', strike: 'struck', swim: 'swam swum', sing: 'sang sung', ring: 'rang rung', hang: 'hung',
  dig: 'dug', feed: 'fed', flee: 'fled', bend: 'bent', bind: 'bound', lay: 'laid', lie: 'lay lain', hear: 'heard',
  read: 'read', let: 'let', put: 'put', set: 'set', cut: 'cut', cost: 'cost', hit: 'hit', hurt: 'hurt', shut: 'shut',
  spread: 'spread', bet: 'bet', quit: 'quit', split: 'split', burn: 'burnt', learn: 'learnt', deal: 'dealt',
  light: 'lit', ride: 'rode ridden', bear: 'bore born borne', shoot: 'shot', sink: 'sank sunk', steal: 'stole stolen',
  stick: 'stuck', freeze: 'froze frozen', wake: 'woke woken', show: 'shown', prove: 'proven', forbid: 'forbade forbidden',
  child: 'children', man: 'men', woman: 'women', person: 'people', foot: 'feet', tooth: 'teeth', mouse: 'mice',
  life: 'lives', wife: 'wives', knife: 'knives', leaf: 'leaves', half: 'halves', shelf: 'shelves', crisis: 'crises',
  analysis: 'analyses', basis: 'bases', good: 'better best', bad: 'worse worst', far: 'further farther furthest',
  much: 'more most', little: 'less least',
}).flatMap(([lemma, forms]) => forms.split(' ').filter(Boolean).map((f) => [f, lemma.replace(/_$/, '')])));

const CONTRACTIONS = { "can't": 'can', cannot: 'can', "won't": 'will', "shan't": 'shall', "ain't": 'be' };
const NUMBER_WORDS = new Set(('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen '
  + 'fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred '
  + 'hundreds thousand thousands million millions billion billions trillion trillions dozen dozens percent '
  + 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth '
  + 'sixteenth seventeenth eighteenth nineteenth twentieth thirtieth fortieth fiftieth hundredth thousandth millionth').split(' '));
// Function words: not counted as content words for the A1–A2 / above-B1 shares (P1).
const FUNCTION_WORDS = new Set(('a an the and or but nor so yet if then than because as while when where whether that '
  + 'which who whom whose what this these those there here it its it\'s i me my mine you your yours he him his she her '
  + 'hers we us our ours they them their theirs one ones some any all both each every either neither no not none '
  + 'of to in on at by for with from into onto about over under after before between through during without within '
  + 'against among across toward towards around up down out off near per via be is am are was were been being '
  + 'do does did have has had will would shall should can could may might must').split(' '));

const doubled = (s) => s.length >= 2 && s[s.length - 1] === s[s.length - 2] && !/[aeiou]/.test(s[s.length - 1]);

/** P2: possible headwords for a word form, most literal first. */
export function lemmaCandidates(word) {
  let w = String(word || '').toLowerCase().replace(/[’‘]/g, "'");
  const out = [];
  const add = (x) => { if (x && !out.includes(x)) out.push(x); };
  if (CONTRACTIONS[w]) add(CONTRACTIONS[w]);
  w = w.replace(/n't$/, '').replace(/'(?:re|ve|ll|d|m)$/, '').replace(/'s$/, '').replace(/s'$/, 's').replace(/'$/, '');
  const bases = [w];
  if (IRREGULAR[w]) bases.push(IRREGULAR[w]);
  for (const b of bases) {
    add(b);
    if (IRREGULAR[b]) add(IRREGULAR[b]);
    if (b.endsWith('ies')) add(`${b.slice(0, -3)}y`);
    if (b.endsWith('es')) add(b.slice(0, -2));
    if (b.endsWith('s') && !b.endsWith('ss')) add(b.slice(0, -1));
    if (b.endsWith('ied')) add(`${b.slice(0, -3)}y`);
    if (b.endsWith('ed')) { const s = b.slice(0, -2); add(s); add(b.slice(0, -1)); if (doubled(s)) add(s.slice(0, -1)); }
    if (b.endsWith('ing')) { const s = b.slice(0, -3); add(s); add(`${s}e`); if (doubled(s)) add(s.slice(0, -1)); }
    if (b.endsWith('iest')) add(`${b.slice(0, -4)}y`);
    if (b.endsWith('ier')) add(`${b.slice(0, -3)}y`);
    if (b.endsWith('est')) { const s = b.slice(0, -3); add(s); add(b.slice(0, -2)); if (doubled(s)) add(s.slice(0, -1)); }
    if (b.endsWith('er')) { const s = b.slice(0, -2); add(s); add(b.slice(0, -1)); if (doubled(s)) add(s.slice(0, -1)); }
    if (b.endsWith('ily')) add(`${b.slice(0, -3)}y`);
    if (b.endsWith('ally')) add(b.slice(0, -4));
    if (b.endsWith('ly')) add(b.slice(0, -2));
  }
  return out;
}

/** The lowest CEFR-J level of any headword the form can belong to, or null when none is on the list. */
export function levelOf(word) {
  let best = null;
  const candidates = lemmaCandidates(word);
  for (const c of candidates) {
    const l = LEVEL.get(c);
    if (l && (!best || RANK[l] < RANK[best])) best = l;
  }
  if (best) return best;
  // L3 A2: the everyday extras only fill a gap — never a form that already has a CEFR-J headword
  for (const c of candidates) if (Object.hasOwn(EVERYDAY_EXTRAS, c)) return EVERYDAY_EXTRAS[c].level;
  // L3 A3: "-ers" is two steps ("subscribers" → "subscriber" → "subscribe"); tried last, so it also only fills a gap
  if (!candidates[0]?.endsWith('ers')) return null;
  const bases = candidates.filter((c) => c.endsWith('er')).flatMap(lemmaCandidates).filter((c) => !candidates.includes(c));
  for (const c of bases) {
    const l = LEVEL.get(c);
    if (l && (!best || RANK[l] < RANK[best])) best = l;
  }
  if (best) return best;
  for (const c of bases) if (Object.hasOwn(EVERYDAY_EXTRAS, c)) return EVERYDAY_EXTRAS[c].level;
  return null;
}

// numbers keep their unit/ordinal/decade suffix ("4.5%", "21st", "1990s") so no fake "s" token appears
const TOKEN_RE = /\$?\d[\d,.]*(?:%|st|nd|rd|th|s)?|[A-Za-z][A-Za-z'’]*/g;
const isNumberToken = (t) => /^\$?\d/.test(t) || NUMBER_WORDS.has(t.toLowerCase());
const isAbbreviation = (t) => /^[A-Z]{2,}s?$/.test(t.replace(/['’]s$/, ''));
const isCapitalised = (t) => /^[A-Z][a-z]/.test(t);

function tokensOf(sentence) {
  // "U.S." → "US"; hyphens and dashes (incl. U+2010–2015) split words
  // hyphenated prefixes ("non-profit", "re-enter") are dropped so they don't count as words of their own
  const s = sentence.replace(/\b([A-Z])\.([A-Z])\./g, '$1$2')
    .replace(/\b(?:non|pre|re|co|anti|semi|multi|sub|mid|ex|self)[-\u2010-\u2015](?=[A-Za-z])/gi, '')
    .replace(/[-\u2010-\u2015]/g, ' ');
  // single letters are not words ("n." in a glossary, "a.m." pieces) — except "a" and "I"
  return (s.match(TOKEN_RE) || []).map((t) => t.replace(/['’]+$/, '')).filter((t) => t && (t.length > 1 || /^[aAI]$/.test(t)));
}

/**
 * P1/P3/P4: plain-English numbers for a text.
 * @param {string} text  narration (fact markers allowed)
 * @param {{ glossary?: string[] }} [opts]  terms the script defines once (count as known)
 */
export function measureEnglish(text, { glossary = [] } = {}) {
  const gloss = new Set(glossary.map((g) => g.toLowerCase()));
  const sents = sentences(stripMarkers(text)).map((s) => ({ text: s, tokens: tokensOf(s) })).filter((s) => s.tokens.length);
  const midCaps = new Set();
  // function words are never names, even when a title capitalises them ("The Little Book of …")
  const nameLike = (t) => isCapitalised(t) && !FUNCTION_WORDS.has(t.toLowerCase());
  for (const s of sents) s.tokens.forEach((t, i) => { if (i > 0 && nameLike(t)) midCaps.add(t); });

  let words = 0; let known = 0; let content = 0; let a1a2 = 0; let aboveB1 = 0;
  const names = []; const abbreviations = []; const off = new Map();
  for (const s of sents) {
    s.tokens.forEach((t, i) => {
      words += 1;
      if (isNumberToken(t)) { known += 1; return; }
      if (isAbbreviation(t)) { known += 1; const a = t.replace(/['’]s$/, ''); if (!abbreviations.includes(a)) abbreviations.push(a); return; }
      if (nameLike(t) && (i > 0 || midCaps.has(t))) { known += 1; if (!names.includes(t)) names.push(t); return; }
      const lower = t.toLowerCase();
      const level = levelOf(lower);
      const glossed = lemmaCandidates(lower).some((c) => gloss.has(c));
      const ok = glossed || (level && RANK[level] <= RANK.B1);
      if (ok) known += 1;
      if (!FUNCTION_WORDS.has(lower)) {
        content += 1;
        if (level === 'A1' || level === 'A2') a1a2 += 1;
        if (!glossed && (!level || level === 'B2')) aboveB1 += 1;
      }
      if (!ok) {
        const o = off.get(lower) || { word: lower, level, count: 0, example: s.text };
        o.count += 1;
        off.set(lower, o);
      }
    });
  }
  const lens = sents.map((s) => s.tokens.length);
  const r3 = (n) => Math.round(n * 1000) / 1000;
  return {
    words,
    sentences: sents.length,
    coverage: words ? r3(known / words) : null,
    a1a2Share: content ? r3(a1a2 / content) : null,
    aboveB1Share: content ? r3(aboveB1 / content) : null,
    meanSentence: lens.length ? Math.round((lens.reduce((a, b) => a + b, 0) / lens.length) * 10) / 10 : null,
    maxSentence: lens.length ? Math.max(...lens) : null,
    longShare: lens.length ? r3(lens.filter((n) => n > 20).length / lens.length) : null,
    offList: [...off.values()].sort((a, b) => b.count - a.count || a.word.localeCompare(b.word)),
    names,
    abbreviations,
  };
}

/** P7: narration speed from SRT cues [{startMs, endMs, text}] — over speaking time and over elapsed time. */
export function srtSpeed(cues) {
  const words = cues.reduce((n, c) => n + String(c.text || '').split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length, 0);
  const speakingMs = cues.reduce((n, c) => n + Math.max(0, c.endMs - c.startMs), 0);
  const elapsedMs = cues.length ? cues[cues.length - 1].endMs - cues[0].startMs : 0;
  const wpm = (ms) => (ms > 0 ? Math.round((words / (ms / 60000)) * 10) / 10 : null);
  return { words, cues: cues.length, wpmSpeaking: wpm(speakingMs), wpmElapsed: wpm(elapsedMs) };
}

// ---------------------------------------------------------------- L2: the stored, warn-only report
// Spec: docs/superpowers/specs/2026-12-20-plain-english-l2-write-simply.md (E5, E6).
// Limits from the L1 calibration (docs/audits/2026-12-20-plain-english-l1-calibration.md §4): VOA p25 known words,
// VOA p75 above-B1 share, VOA p90 mean sentence, VOA p75 long-sentence share; abbreviations and glossary size are
// design choices from the research.
export const PLAIN_ENGLISH_WARN = Object.freeze({ knownMin: 0.93, aboveB1Max: 0.13, meanSentenceMax: 18, longShareMax: 0.31, abbreviationsMax: 3, glossaryMax: 8 });
export const PLAIN_ENGLISH_REPORT_VERSION = 1;

/** The kit glossary ({term, plain}[]) → its terms, and the single words the checker counts as known. */
export const glossaryTerms = (glossary) => (Array.isArray(glossary) ? glossary : []).map((g) => String(g?.term || '')).filter(Boolean);
export const glossaryWords = (glossary) => glossaryTerms(glossary).flatMap((t) => t.toLowerCase().split(/\s+/));

/**
 * E5/E6: the English report stored with every generated documentary. Never throws: any failure → { error }.
 * @param {{ intro?: string, chapters?: {text?: string}[], outro?: string }} script
 * @param {{ level?: 'B1'|null, glossary?: {term:string}[] }} [opts]
 */
export function plainEnglishReport(script, { level = null, glossary = [] } = {}) {
  try {
    const parts = [script?.intro, ...(Array.isArray(script?.chapters) ? script.chapters.map((c) => c?.text) : []), script?.outro];
    const text = parts.filter((p) => typeof p === 'string' && p.trim()).join('\n');
    const terms = glossaryTerms(glossary);
    const m = measureEnglish(text, { glossary: glossaryWords(glossary) });
    const W = PLAIN_ENGLISH_WARN;
    const warnings = [];
    const warn = (code, value, limit) => warnings.push({ code, value, limit });
    if (m.coverage != null && m.coverage < W.knownMin) warn('known_words_low', m.coverage, W.knownMin);
    if (m.aboveB1Share != null && m.aboveB1Share > W.aboveB1Max) warn('hard_words_high', m.aboveB1Share, W.aboveB1Max);
    if (m.meanSentence != null && m.meanSentence > W.meanSentenceMax) warn('sentences_long', m.meanSentence, W.meanSentenceMax);
    if (m.longShare != null && m.longShare > W.longShareMax) warn('many_long_sentences', m.longShare, W.longShareMax);
    if (m.abbreviations.length > W.abbreviationsMax) warn('abbreviations_many', m.abbreviations.length, W.abbreviationsMax);
    if (terms.length > W.glossaryMax) warn('glossary_large', terms.length, W.glossaryMax);
    return {
      version: PLAIN_ENGLISH_REPORT_VERSION,
      level: level || null,
      mode: 'warn',
      metrics: {
        words: m.words, sentences: m.sentences, coverage: m.coverage, aboveB1Share: m.aboveB1Share, a1a2Share: m.a1a2Share,
        meanSentence: m.meanSentence, maxSentence: m.maxSentence, longShare: m.longShare, abbreviations: m.abbreviations,
      },
      warnings,
      top_off_list: m.offList.slice(0, 20).map(({ word, level: l, count }) => ({ word, level: l, count })),
    };
  } catch (e) {
    return { error: String(e?.message || e).slice(0, 200) };
  }
}
