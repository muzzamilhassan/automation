// Slide posts (docs/superpowers/specs/2026-12-26-slide-posts.md SL3): the words of a post, taken only from an approved script.
// Two small AI calls: one writes the points, one checks them. Everything the AI returns is checked in code before it is used.
import { checkSentence } from '../claim-check.mjs';

export const MIN_POINTS = 4;
export const MAX_POINTS = 6;
export const LIMITS = Object.freeze({ big: 32, text: 78, caption: 400 });
const str = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').replace(/\s*[—–]\s*/g, ', ').trim() : '');
const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** A stored doc script (scripts.full_render_input) → its parts. Handles both stored shapes. */
export function scriptParts(input = {}) {
  const chapters = (Array.isArray(input.chapters) ? input.chapters : Array.isArray(input.points) ? input.points : [])
    .map((c) => ({ title: str(c && c.title), text: str(c && (c.text || c.line)) })).filter((c) => c.text);
  return { title: str(input.title || input.hook), intro: str(input.intro), chapters, outro: str(input.outro) };
}
const corpusOf = (p) => [p.title, p.intro, ...p.chapters.flatMap((c) => [c.title, c.text]), p.outro].filter(Boolean).join('\n');

export function writerPrompt(parts, { label = '', niche = '' } = {}) {
  return `You turn a finished video script into a swipeable picture post for the channel "${label}" (${niche}).
Use ONLY what the script says. Add no fact, number, name, study or quote that is not in it. Promise nothing. Give no investment advice.

SCRIPT
${corpusOf(parts)}
END OF SCRIPT

Write the post as JSON only:
{"cover":{"big":"","hl":"","text":""},"points":[{"big":"","hl":"","text":"","source":"","search":""}],"end":{"big":"","hl":"","text":""},"cover_search":"","end_search":"","caption":"","hashtags":["",""]}

Rules
- ${MAX_POINTS} points. Each is one idea a person can use or remember by itself, in the order that reads best. No two points say the same thing.
- "big": the headline, 2 to 5 words, at most ${LIMITS.big} characters, sentence case, no full stop.
- "hl": one or two words copied exactly from "big": the words to stress.
- "text": one short plain sentence that completes the headline, at most ${LIMITS.text} characters. Everyday English. Cover and end have one too.
- "source": ONE sentence copied word for word from the script that says what this point says.
- "search": 2 to 4 words for a stock photo of a real scene that shows this point. Things and places, no abstract words, no text or screens.
- cover "big": what the post gives the reader. For a count write {N}, for example "{N} quiet money leaks".
- end "big": a short question to the reader. end "text": ask them to save the post or share it with one person.
- "caption": 1 or 2 plain sentences about the post. "hashtags": 3 to 5, without #.
- No dashes as punctuation, no exclamation marks, no emojis.`;
}

export function parseJson(raw) {
  const s = String(raw || '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

function card(c, kind) {
  let big = str(c && c.big).replace(/[.]+$/, ''), text = str(c && c.text);
  const hl = str(c && c.hl);
  if (kind === 'end' && /^(which|what|who|how|when|where|why|do|did|are|is|will|can|have)\b/i.test(big) && !big.endsWith('?')) big += '?';
  if (text && !/[.!?]$/.test(text)) text += '.';
  if (/[{}<>[\]]/.test(`${big} ${text}`.replaceAll('{N}', ''))) return null; // a leftover placeholder must never reach a picture
  if (!big || big.length > LIMITS.big || !text || text.length > LIMITS.text) return null;
  return { kind, big, text, ...(hl && big.includes(hl) && hl.length < big.length ? { hl } : {}) };
}

/** Checks one card against the sentence it stands on. → a problem in words, or null. */
export function cardProblem(c, source, corpus) {
  const pack = { facts: [{ n: 1, text: source, source: 1 }], corpus };
  const problems = [...checkSentence(`${c.big} [F1]`, pack, { title: true }).problems, ...checkSentence(`${c.text} [F1]`, pack).problems];
  return problems[0] || null;
}

const SEARCH = (v) => { const s = str(v).replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim(); return s && s.split(' ').length <= 6 ? s : ''; };

const COUNT_WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
/**
 * "6 money leaks", "Six ways", "these 6-step rules": the number of points it wrote, or was asked for, is the count, so it
 * becomes {N}. Not before a unit (6%, $6, 6 months…). Any other number stays and is checked.
 */
const UNIT = '(?![\\d.,]*\\d)(?!\\s*(?:%|percent|minutes?|hours?|days?|weeks?|months?|years?|dollars?|times?|k\\b|million|billion))';
const asCount = (s, total) => [...new Set([total, MAX_POINTS])].filter((n) => n >= MIN_POINTS && COUNT_WORDS[n])
  .reduce((t, n) => t.replace(new RegExp(`\\{(?:${n}|${COUNT_WORDS[n]})\\}|(?<![\\p{L}\\p{N}$€£.,])(?:${n}|${COUNT_WORDS[n]})(?![\\p{L}\\p{N}])${UNIT}`, 'giu'), '{N}'), str(s));

/** The writer's answer → { ok, draft, dropped } with only the points that pass every check in code. */
export function checkDraft(raw, parts) {
  const d = raw && typeof raw === 'object' ? raw : null;
  if (!d) return { ok: false, error: 'the answer was not JSON', dropped: [] };
  const corpus = corpusOf(parts), hay = ` ${norm(corpus)} `;
  const dropped = [], points = [], seen = new Set();
  for (const p of (Array.isArray(d.points) ? d.points : [])) {
    const c = card(p, 'rule'), source = str(p && p.source), search = SEARCH(p && p.search);
    const n = norm(source);
    const why = !c ? 'too long or empty'
      : n.split(' ').length < 5 || !hay.includes(` ${n} `) ? 'its sentence is not in the script'
        : seen.has(n) || seen.has(norm(c.big)) ? 'says the same as another point'
          : !search ? 'no photo search' : cardProblem(c, source, corpus);
    if (why) { dropped.push(`${str(p && p.big) || '(empty)'}: ${why}`); continue; }
    seen.add(n); seen.add(norm(c.big));
    points.push({ ...c, source, search });
    if (points.length === MAX_POINTS) break;
  }
  const opening = `${parts.title}. ${parts.intro}`;
  const total = Array.isArray(d.points) ? d.points.length : 0;
  const counted = (c) => c && { ...c, big: asCount(c.big, total), text: asCount(c.text, total) };
  const cover = card(counted(d.cover), 'cover'), end = card(counted(d.end), 'end');
  if (!cover || !end) return { ok: false, error: 'the cover or the end card is too long or empty', dropped };
  // a count is only ever {N}, filled in when the final number of points is known
  const plain = (c) => ({ ...c, big: c.big.replaceAll('{N}', '').trim(), text: c.text.replaceAll('{N}', 'these') });
  const coverWhy = cardProblem(plain(cover), opening, corpus) || cardProblem(plain(end), opening, corpus);
  if (coverWhy) return { ok: false, error: `cover or end card: ${coverWhy} ("${cover.big}. ${cover.text}" / "${end.big} ${end.text}")`, dropped };
  if (points.length < MIN_POINTS) return { ok: false, error: `only ${points.length} usable points`, dropped };
  const caption = asCount(str(d.caption), total).slice(0, LIMITS.caption);
  const captionOk = caption && !/[{}]/.test(caption.replaceAll('{N}', '')) && !checkSentence(`${caption.replaceAll('{N}', 'these')} [F1]`, { facts: [{ n: 1, text: corpus, source: 1 }], corpus }).problems.length;
  const tags = [...new Set((Array.isArray(d.hashtags) ? d.hashtags : []).map((t) => str(t).replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean))].slice(0, 5);
  return { ok: true, dropped, draft: { cover: { ...cover, source: opening, search: SEARCH(d.cover_search) || points[0].search }, points, end: { ...end, search: SEARCH(d.end_search) || points[points.length - 1].search }, caption: captionOk ? caption : '', tags } };
}

export function judgePrompt(draft) {
  // the cover promises what the points give, so it is held against the opening AND the points
  const cover = { ...draft.cover, source: [draft.cover.source, ...draft.points.map((p) => p.source)].join(' ') };
  const items = [cover, ...draft.points].map((c, n) => `${n}. SLIDE: ${`${c.big}. ${c.text}`.replaceAll('{N}', String(draft.points.length))}\n   SOURCE: ${c.source}`);
  return `Check each slide against its source text. "supported" is true only if a careful reader would agree that the source says it, with nothing added, turned around or made stronger. When unsure, false. Slide 0 is the cover: it is supported when the slides after it give what it promises (the count is right by construction).

${items.join('\n')}

Answer with JSON only: {"slides":[{"n":0,"supported":true}]} with one entry for every number from 0 to ${draft.points.length}.`;
}

/** Drops every point the second check did not clearly approve; no approved cover = no post. */
export function applyJudge(raw, draft) {
  const list = raw && Array.isArray(raw.slides) ? raw.slides : null;
  if (!list) return { ok: false, error: 'the second check gave no usable answer' };
  const yes = new Set(list.filter((x) => x && x.supported === true).map((x) => Number(x.n)));
  for (const x of list) if (x && x.supported !== true) yes.delete(Number(x.n));
  if (!yes.has(0)) return { ok: false, error: 'the second check refused the cover' };
  const points = draft.points.filter((_, i) => yes.has(i + 1));
  if (points.length < MIN_POINTS) return { ok: false, error: `only ${points.length} points passed the second check` };
  return { ok: true, draft: { ...draft, points } };
}

/** The final slides, in order. */
export function toSlides(draft) {
  const fill = (c) => ({ ...c, big: c.big.replaceAll('{N}', String(draft.points.length)), text: c.text.replaceAll('{N}', String(draft.points.length)) });
  return [fill(draft.cover), ...draft.points, fill(draft.end)].map(({ source, ...s }) => s);
}

/** call(prompt, {purpose, avoidProvider}) → { ok, content, provider } (lib/story-plan-shadow.mjs makeRouteCall). */
export async function writeSlides(input, { label, niche, call, log = () => {} }) {
  const parts = scriptParts(input);
  if (!parts.title || parts.chapters.length < 2) return { ok: false, error: 'the script has no title or too few chapters' };
  let checked = { ok: false, error: 'no answer' }, provider = null;
  for (let t = 0; t < 2 && !checked.ok; t++) {
    const w = await call(writerPrompt(parts, { label, niche }), { purpose: 'plan' });
    if (!w || !w.ok) return { ok: false, error: `the AI writer did not answer (${(w && w.error) || 'no answer'})` };
    provider = w.provider;
    checked = checkDraft(parseJson(w.content), parts);
    for (const d of checked.dropped) log(`  [slides] dropped ${d}`);
    if (!checked.ok) log(`  [slides] draft ${t + 1} refused: ${checked.error}`);
  }
  if (!checked.ok) return checked;
  const j = await call(judgePrompt(checked.draft), { purpose: 'judge', avoidProvider: provider });
  if (!j || !j.ok) return { ok: false, error: 'the second check did not answer' };
  const judged = applyJudge(parseJson(j.content), checked.draft);
  if (!judged.ok) {
    log(`  [slides] cover: ${checked.draft.cover.big} | ${checked.draft.cover.text}`);
    return judged;
  }
  return { ok: true, slides: toSlides(judged.draft), caption: judged.draft.caption.replaceAll('{N}', String(judged.draft.points.length)), tags: judged.draft.tags, sources: judged.draft.points.map((p) => p.source) };
}
