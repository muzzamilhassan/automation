// Packaging — 3–5 typed title variants, thumbnail text, description parts, keywords with provenance, tags
// and hashtags from ONE call, then checked by code and chosen deterministically.
// Spec: docs/superpowers/specs/2026-12-16-script-intelligence-design.md §10 (P1–P5), D8.
//
// Honesty rules enforced in code (never trusted to the model):
//   - no number in a title or thumbnail that the script does not say (P2)
//   - no clickbait shapes; the title's content words must be found in the script (P1)
//   - resources only from the script's saved sources (P3)
//   - keyword provenance from a closed list; no search volume or difficulty is ever kept (P4, D8)
//   - tags ≤ 500 chars and on-topic; hashtags ≤ 5 and on-topic (P5)
// Chapters are never generated here: they come from real render timing (K3).
import { digitsOf, ADVICE_RE } from './claim-check.mjs';
import { findDup } from './dup-gate.mjs';
import { trimToWords, YT_TITLE_MAX } from './titles.mjs';
import { normalizeTags } from '../studio/lib/tag-normalize.mjs';

export const PACKAGING_VERSION = '0.1.0';
export const TITLE_TYPES = ['search', 'curiosity', 'problem', 'educational', 'story'];
export const KEYWORD_PROVENANCE = ['viewer_search_term', 'competitor_title', 'top_video_title', 'fact_pack', 'ai_suggestion', 'unofficial_autocomplete'];

export const BAIT_RE = /\b(?:you won'?t believe|shocking|jaw[- ]dropping|insane|gone wrong|must see|mind[- ]blowing|nobody is talking about|doctors hate)\b|!{2,}|\?{2,}/i;
const STOP = new Set('a an the and or but of to in on at by for with from as is are was were be it its this that your you how why what when who which do does not no vs into over about their they them our we'.split(' '));
const contentWords = (t) => (String(t).toLowerCase().match(/[a-z][a-z'-]{3,}/g) || []).filter((w) => !STOP.has(w));
const stem = (w) => w.replace(/'s$/, '').slice(0, 5);

function scriptText(script) {
  return [script?.title, script?.intro, ...(script?.chapters || []).flatMap((c) => [c?.title, c?.text]), script?.outro].filter(Boolean).join(' ');
}

export function buildPackagingPrompt({ script, channel = '', niche = '', sources = [], keywordCandidates = [], titleShapes = [] }) {
  return [
    `You package one YouTube documentary episode${channel ? ` for the channel "${channel}"` : ''}${niche ? ` (niche: ${niche})` : ''}. You write the metadata; you never change the episode.`,
    `Write 4 or 5 title variants, each of ONE type from: ${TITLE_TYPES.join(', ')}. Each title says what the viewer gets, uses words the episode really says, and is under 70 characters when possible.`,
    'Never a number the script does not say. No clickbait ("you won\'t believe", "shocking", "!!!"), no ALL-CAPS titles, no promise the episode does not keep.',
    titleShapes.length ? `Good title shapes for this channel: ${titleShapes.join(' | ')}` : '',
    'Write 2 or 3 thumbnail texts of at most 4 words that ADD to a title (never repeat it), each with a one-line picture idea and the index of the title it pairs with.',
    'Description parts: an opening of at most 2 sentences that states the value and the main topic in plain words; a one-paragraph overview; 3–6 topics covered; resources ONLY from the SOURCES list; a few secondary keywords used naturally.',
    `Keywords: primary, secondary, long-tail and question keywords. For each, give provenance from: ${KEYWORD_PROVENANCE.join(', ')}. Use ai_suggestion unless it came from the CANDIDATES below. Never give search volumes or difficulty.`,
    'Tags: 8–15 short tags about this episode only (topic, proper nouns it names, spellings). Hashtags: 3 to 5, on topic.',
    '',
    'SOURCES:', ...(sources.length ? sources.map((u) => `- ${u}`) : ['- (none)']),
    keywordCandidates.length ? `\nCANDIDATES (with provenance): ${keywordCandidates.map((k) => `${k.text} [${(k.provenance || []).join('/')}]`).join('; ')}` : '',
    '',
    'EPISODE:',
    `Title: ${script?.title || ''}`,
    `Intro: ${script?.intro || ''}`,
    ...(script?.chapters || []).map((c, i) => `Chapter ${i + 1} — ${c?.title || ''}: ${c?.text || ''}`),
    `Outro: ${script?.outro || ''}`,
    '',
    'Return ONLY a JSON object: {"title_variants":[{"text":"","type":"","primary_keyword":""}],"thumbnail_concepts":[{"text":"","visual":"","pairs_with_title":0}],"description":{"opening":"","overview":"","topics":[],"resources":[],"secondary_keywords":[]},"keywords":{"primary":{"text":"","provenance":[]},"secondary":[],"long_tail":[],"questions":[]},"tags":[],"hashtags":[]}',
  ].filter((l) => l !== '').join('\n');
}

// Digits AND spelled-out big numbers ("Million-Dollar" is a number claim too — found in the 2026-12-17 dry run).
const NUMBER_WORDS = /\b(?:hundred|thousand|million|billion|trillion|dozen|percent)s?\b/gi;
const numberWordsOf = (t) => (String(t).match(NUMBER_WORDS) || []).map((w) => w.toLowerCase().replace(/s$/, ''));
function numbersNotSaid(text, said, saidWords = new Set()) {
  return [...digitsOf(text).filter((d) => !said.has(d)), ...numberWordsOf(text).filter((w) => !saidWords.has(w))];
}

function checkTitle(t, { said, saidWords, scriptStems }) {
  const reasons = [];
  const text = String(t?.text || '').trim();
  if (text.length < 10 || text.length > YT_TITLE_MAX) reasons.push('length');
  if (!TITLE_TYPES.includes(t?.type)) reasons.push('unknown type');
  if (BAIT_RE.test(text)) reasons.push('bait wording');
  // F4 for titles: the facts checker refuses advice in a title; a packaged title must too (it can now replace it)
  if (ADVICE_RE.test(text)) reasons.push('advice or a prediction');
  if ((text.match(/\b[A-Z]{3,}\b/g) || []).filter((w) => w.length > 4 || !/^[A-Z]{3,4}$/.test(w)).length > 1 || (text === text.toUpperCase() && /[A-Z]{4,}/.test(text))) reasons.push('bait: all caps');
  const extra = numbersNotSaid(text, said, saidWords);
  if (extra.length) reasons.push(`number not in the script: ${extra[0]}`);
  const words = contentWords(text);
  const found = words.filter((w) => scriptStems.has(stem(w))).length;
  if (words.length && found / words.length < 0.6) reasons.push('words the episode does not say');
  return { text, type: t?.type, primary_keyword: String(t?.primary_keyword || ''), ok: reasons.length === 0, reasons };
}

/** The same title checks against any source text (2026-12-19: a Short clip's own transcript). */
export function checkTitleAgainst(text, type, sourceText) {
  const src = String(sourceText || '');
  return checkTitle({ text, type }, { said: new Set(digitsOf(src)), saidWords: new Set(numberWordsOf(src)), scriptStems: new Set(contentWords(src).map(stem)) });
}

// P4: a keyword keeps a non-AI provenance ONLY if it came in as a candidate with that provenance; the model's own
// label is never trusted (in the 2026-12-17 dry run it called a keyword a viewer search term with no terms supplied).
const kwKey = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
function cleanKwWith(candidates) {
  const known = new Map((candidates || []).filter((c) => c?.text).map((c) => [kwKey(c.text), (c.provenance || []).filter((x) => KEYWORD_PROVENANCE.includes(x))]));
  return (k) => {
    if (!k || typeof k.text !== 'string' || !k.text.trim()) return null;
    const real = known.get(kwKey(k.text));
    return { text: k.text.trim(), provenance: real && real.length ? [...new Set(real)] : ['ai_suggestion'] };
  };
}

/** Model reply → checked packaging. Every rejected title keeps its reasons (for Review). */
export function validatePackaging(raw, { script, sources = [], niche = '', candidates = [] }) {
  const text = scriptText(script);
  const said = new Set(digitsOf(text));
  const saidWords = new Set(numberWordsOf(text));
  const cleanKw = cleanKwWith(candidates);
  const scriptStems = new Set(contentWords(`${text} ${niche}`).map(stem));
  const onTopic = (s) => contentWords(s).some((w) => scriptStems.has(stem(w)));

  const titles = (Array.isArray(raw?.title_variants) ? raw.title_variants : []).slice(0, 5).map((t) => checkTitle(t, { said, saidWords, scriptStems }));
  const thumbnails = (Array.isArray(raw?.thumbnail_concepts) ? raw.thumbnail_concepts : [])
    .map((t) => ({ text: String(t?.text || '').trim(), visual: String(t?.visual || ''), pairs_with_title: Number.isInteger(t?.pairs_with_title) ? t.pairs_with_title : 0 }))
    .filter((t) => t.text && t.text.split(/\s+/).length <= 4 && !numbersNotSaid(t.text, said, saidWords).length && !BAIT_RE.test(t.text))
    .slice(0, 3);
  const d = raw?.description || {};
  const allowed = new Set(sources);
  const description = {
    opening: String(d.opening || '').trim().slice(0, 300),
    overview: String(d.overview || '').trim().slice(0, 1200),
    // 2026-12-19: a topic with a number or number word the script does not say is dropped too ("10,000-hour rule")
    topics: (Array.isArray(d.topics) ? d.topics : []).map(String).filter(Boolean).filter((t) => !numbersNotSaid(t, said, saidWords).length).slice(0, 6),
    resources: (Array.isArray(d.resources) ? d.resources : []).filter((u) => allowed.has(u)),
    secondary_keywords: (Array.isArray(d.secondary_keywords) ? d.secondary_keywords : []).map(String).slice(0, 8),
  };
  if (numbersNotSaid(`${description.opening} ${description.overview}`, said, saidWords).length) { description.opening = ''; description.overview = ''; }
  const k = raw?.keywords || {};
  const keywords = {
    primary: cleanKw(k.primary),
    secondary: (k.secondary || []).map(cleanKw).filter(Boolean).slice(0, 8),
    long_tail: (k.long_tail || []).map(cleanKw).filter(Boolean).slice(0, 8),
    questions: (k.questions || []).map(cleanKw).filter(Boolean).slice(0, 8),
  };
  const tags = normalizeTags((Array.isArray(raw?.tags) ? raw.tags : []).filter((t) => onTopic(String(t))), { maxCount: 15, maxChars: 500 });
  const hashtags = [...new Set((Array.isArray(raw?.hashtags) ? raw.hashtags : [])
    .map((h) => `#${String(h).replace(/^#/, '').replace(/[^A-Za-z0-9]/g, '')}`)
    .filter((h) => h.length > 2 && onTopic(h.slice(1))))].slice(0, 5);
  return { titles, thumbnails, description, keywords, tags, hashtags };
}

/** Deterministic pick: template type order, then the model's order; never a recent duplicate. */
export function chooseTitle(titles, { typeOrder = [], recentTitles = [] } = {}) {
  const rank = (t) => { const i = typeOrder.indexOf(t.type); return i < 0 ? typeOrder.length : i; };
  const pool = (titles || []).map((t, i) => ({ ...t, i })).filter((t) => t.ok && !findDup(t.text, recentTitles));
  pool.sort((a, b) => rank(a) - rank(b) || a.i - b.i);
  if (!pool.length) return null;
  const { i, ...best } = pool[0];
  return { ...best, text: trimToWords(best.text, YT_TITLE_MAX) };
}

function parseJson(raw) {
  if (raw && typeof raw === 'object') return raw;
  const s = String(raw ?? ''); const a = s.indexOf('{'); const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

/** One packaging call (+1 retry) → checked, chosen packaging. Never throws. */
export async function packagingFor({ script, call, channel = '', niche = '', sources = [], keywordCandidates = [], titleShapes = [], typeOrder = [], recentTitles = [] }) {
  const prompt = buildPackagingPrompt({ script, channel, niche, sources, keywordCandidates, titleShapes });
  let calls = 0; let last = 'no_call';
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      calls += 1;
      const raw = parseJson(await call(attempt === 1 ? prompt : `${prompt}\n\nReply with the raw JSON object ONLY.`));
      if (!raw || !Array.isArray(raw.title_variants)) { last = 'not_json'; continue; }
      const v = validatePackaging(raw, { script, sources, niche, candidates: keywordCandidates });
      return { ok: true, ...v, chosen: chooseTitle(v.titles, { typeOrder, recentTitles }), calls, version: PACKAGING_VERSION };
    } catch (e) { last = `call_failed: ${String(e?.message || e).slice(0, 80)}`; }
  }
  return { ok: false, error: last, calls, version: PACKAGING_VERSION };
}
