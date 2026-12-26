// CLAIM CHECK — no AI: does every number, name and quote in a script exist in its
// sources? (docs/qa/facts-first-qa.md). Pure. Strict on purpose: when unsure, the
// sentence is reported, and an unresolved report means a person must look.
import { sentences, words } from './fact-pack.mjs';
import { numberClaims, statesClaim } from './shown-numbers.mjs';

const MARK_RE = /\s*\[F(\d+)\]/g;
const UNIT = 'percent|per cent|million|billion|trillion|thousand|hundred|dollars?|cents|euros?|pounds?|years?|months?|weeks?|days?|hours?|minutes?|seconds?|times|people|households|families|companies|watts?|kilowatts?|megawatts?|gigawatts?|terawatts?|points?|basis points';
const SMALL = 'two|three|four|five|six|seven|eight|nine|ten';
const BIG = 'eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety';
const ANY = `one|${SMALL}|${BIG}|hundred|thousand|million|billion|trillion`;
// a spelled-out quantity: anything from eleven up, or a small one with a unit. A whole
// run is taken ("two point two gigawatts", "one hundred thousand households").
const RUN = `(?:${ANY})(?:(?:[- ]and[- ]|[- ]point[- ]|[- ])(?:${ANY}|zero))*`;
const WORD_NUMBER_RE = new RegExp(`\\b(?:zero point )?${RUN}(?:[- ](?:${UNIT}))?\\b|\\b(?:a|half a) (?:hundred|thousand|million|billion|trillion)\\b`, 'gi');
const NEEDS_SOURCE_RE = new RegExp(`\\b(?:${BIG}|hundred|thousand|million|billion|trillion|point)\\b|\\b(?:one|${SMALL})[- ](?:${UNIT})\\b`, 'i');
const DIGIT_RE = /\d[\d,]*(?:\.\d+)?/g;
const IMAGINE_RE = /^["“]?(imagine|suppose|picture|say you|let's say|let us say)\b/i;
export const ADVICE_RE = /\bhow to profit\b|\bguaranteed? (?:returns?|profits?|income|results?|wins?|gains?)|\bguaranteed to\b|\bcan'?t lose\b|\brisk[- ]free (?:returns?|profits?|money|trade)\b|\bget rich quick\b|\bdouble your money\b|\b(?:buy|sell|short|dump) (?:now|today|immediately|it before|your (?:stocks?|gold|shares))\b|\byou should (?:buy|sell|invest|short)\b|\b(?:will|going to|about to|may|could) (?:crash|collapse|skyrocket|explode)(?: \w+)? (?:tomorrow|today|tonight|next week|this week)\b|\ballocat(?:e|es|ed|ing)\b[^.]{0,60}\b(?:portfolio|savings|investments?|assets|money|cash|wealth)\b|\b\d+(?:\.\d+)?\s?(?:%|percent)\s+(?:of|to|into)\s+(?:(?:your|the|a|one's)\s+)?(?:portfolio|savings|investments?|assets)\b|\bposition(?:ing)? yourself\b|\byou (?:should|need to|must|ought to|have to) (?:buy|sell|invest|short|dump|allocate|put|move|hold|avoid|save|spend|borrow)\b|\b(?:consider|start|make sure to|be sure to|remember to) (?:buying|selling|adding|investing|allocating|putting|moving|holding|dumping)\b|\b(?:could|may|might|will)\s+(?:\w+\s+){0,3}(?:push|send|drive|trigger|spark|boost|lift|crash|collapse|surge|plunge|jump|climb|drop|fall|rise|skyrocket|plummet|wipe)\b[^.]{0,40}\b(?:gold|stocks?|shares?|prices?|bitcoin|bonds?|oil|dollar|nasdaq|portfolio|returns?|yields?|coins?)\b/i;
// #127: "a 2023 survey showed ..." is a claim about a study, so its source must be one
const STUDY_RE = /\b(?:stud(?:y|ies)|surveys?|experiments?|audits?|analys(?:is|es)|research(?:ers?)?|polls?|reports?|meta-analysis)\b/i;

const norm = (n) => String(n).replace(/,/g, '').replace(/\.0+$/, '');
export const digitsOf = (t) => (String(t ?? '').match(DIGIT_RE) || []).map(norm);
const lower = (t) => String(t ?? '').toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ');

// "Rule 3", "step 2", "number 4", "part one" — structure, not a statistic
const STRUCTURE_RE = /\b(?:rule|step|part|chapter|lesson|number|reason|sign|habit|stage|phase|level|tip|law|secret|mistake|principle)s?\s*#?\d+\b/gi;

// capitalised words that are not a name of someone or something
const NOT_NAMES = new Set('i ai us usa uk eu gdp ceo ipo api gpu cpu tv dna god earth internet english american americans america european europe western monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december'.split(' '));

/** Names used mid-sentence: runs of capitalised words that did not just start the sentence. */
export function namesIn(sentence) {
  const s = String(sentence ?? '').replace(MARK_RE, '');
  const out = [];
  const re = /(?<=[a-z0-9,;:'"”)]\s|—\s?|-\s)((?:[A-Z][A-Za-z0-9&'’.-]*)(?:\s+(?:of|the|and|&)\s+(?=[A-Z])|\s+)?(?:[A-Z][A-Za-z0-9&'’.-]*\s*)*)/g;
  for (const m of s.matchAll(re)) {
    const name = m[1].trim().replace(/[.,;:'’]+$/, '').replace(/['’]s$/, '');
    if (name && !name.split(/\s+/).every((w) => NOT_NAMES.has(w.toLowerCase().replace(/[^a-z]/g, '')))) out.push(name);
  }
  return out;
}

// BC / AD (26 Dec 2026): "In 121 BC, Marcus Aurelius was born" was published. The number was in his fact (121 AD) and
// "BC" was in another man's, so both passed. The era now has to sit on the same date, in the fact about the same subject.
const ERA = '(?:B\\.?\\s?C\\.?\\s?E\\b\\.?|B\\.?\\s?C\\b\\.?|A\\.?\\s?D\\b\\.?|C\\.?\\s?E\\b\\.?)';
const ORDINALS = 'first second third fourth fifth sixth seventh eighth ninth tenth'.split(' ');
const NUM = `(?:\\d{1,2}(?:st|nd|rd|th)|\\d{1,4}s?|${ORDINALS.join('|')})`;
const JOIN = '\\s*(?:[-–—/]|to|and|until|or)\\s*';
// "121 BC", "336–323 BC", "the fourth century BC", "AD 121", "AD 161 to 180"
const ERA_RE = new RegExp(`(?<![$£€\\d.,])\\b(?:(${NUM})(?:[- ]centur(?:y|ies))?${JOIN})?(${NUM})([- ]centur(?:y|ies))?\\s*(${ERA})(?![A-Za-z])|\\b(A\\.?D\\.?)\\s+(\\d{1,4})(?:${JOIN}(\\d{1,4}))?\\b`, 'gi');
const eraOf = (t) => (/^b/i.test(t) ? 'BC' : 'AD');
const numOf = (t) => { const i = ORDINALS.indexOf(String(t).toLowerCase()); return i >= 0 ? i + 1 : parseInt(t, 10); };

/** Dates that say their era: [{ n, century, era, text }]. "ad" and "ce" in small letters are ordinary words. */
export function erasIn(text) {
  const out = [];
  for (const m of String(text ?? '').matchAll(ERA_RE)) {
    const mark = m[4] || m[5];
    if (!/^[A-Z. ]+$/.test(mark)) continue;
    const era = eraOf(mark);
    const nums = m[4] ? [m[1], m[2]] : [m[6], m[7]];
    // "27 BC to 14 AD": the first number has its own era, so it never reaches here as part of the pair
    for (const v of nums) if (v) out.push({ n: numOf(v), century: !!m[3], era, text: `${v}${m[3] || ''} ${era}` });
  }
  return out;
}
const withoutEras = (t) => String(t).replace(ERA_RE, (all, a, b, c, mark) => (mark && /^[A-Z. ]+$/.test(mark) ? all.slice(0, all.lastIndexOf(mark)).trimEnd() : mark ? all : all.replace(/^A\.?D\.?\s+/, '')));

/** The eras one fact gives this date: 'BC' / 'AD', '' when it has the number without an era, null when it has no such date. */
function eraInFact(fact, d) {
  const same = erasIn(fact.text).filter((x) => (x.century === d.century ? x.n === d.n : d.century && Math.ceil(x.n / 100) === d.n));
  if (same.length) return new Set(same.map((x) => x.era));
  const bare = d.century ? new RegExp(`\\b(?:${d.n}(?:st|nd|rd|th)|${ORDINALS[d.n - 1] || '(?!)'})[- ]centur`, 'i').test(fact.text) : digitsOf(fact.text).includes(String(d.n));
  return bare ? new Set(['']) : null;
}

/** Why the eras of a sentence are not safe, or null. `pool` = the cited facts, or the related ones. */
function eraProblem(plain, pool) {
  const topic = new Set(words(withoutEras(plain)));
  const said = erasIn(plain);
  // a BC date told without its era ("In 44, Caesar was killed") sounds like AD
  const bare = said.length ? [] : [...plain.matchAll(/\b(?:in|by|around|since|until|from)\s+(\d{1,4})(?=[,.;:!?]|$)/gi)].map((m) => ({ n: Number(m[1]), century: false, era: '', text: m[1] }));
  for (const d of [...said, ...bare]) {
    const hits = pool.map((f) => ({ eras: eraInFact(f, d), near: words(f.text).filter((w) => topic.has(w)).length })).filter((x) => x.eras);
    const top = Math.max(0, ...hits.map((x) => x.near));
    const best = hits.filter((x) => x.near === top);
    if (!d.era) { if (best.length && best.every((x) => x.eras.has('BC') && x.eras.size === 1)) return `${d.text} is BC in its source, and the sentence does not say so`; continue; }
    // no era in the source reads as AD, so "AD" may be added to it but "BC" may not
    if (!best.some((x) => x.eras.has(d.era) || (d.era === 'AD' && x.eras.has('')))) return `"${d.text}" does not match its source`;
  }
  return null;
}

const quotesIn = (s) => [...String(s ?? '').matchAll(/["“]([^"”]{12,240})["”]/g)].map((m) => m[1].trim()).filter((q) => q.split(/\s+/).length >= 4);

/** Markers out, spacing tidy. */
export const stripMarkers = (t) => String(t ?? '').replace(MARK_RE, '').replace(/\s+([.,!?;:])/g, '$1').replace(/\s{2,}/g, ' ').trim();

/**
 * One sentence against the pack.
 * @returns {{ problems: string[], source: number|null, factual: boolean }}
 */
export function checkSentence(sentence, pack, { title = false, example = false } = {}) {
  const facts = pack?.facts || [];
  const cited = [...String(sentence).matchAll(/\[F(\d+)\]/g)].map((m) => facts.find((f) => f.n === Number(m[1]))).filter(Boolean);
  const plain = stripMarkers(sentence);
  const body = plain.replace(STRUCTURE_RE, ' ');
  const problems = [];
  if (ADVICE_RE.test(plain)) problems.push('gives advice or predicts a market move');
  const imagined = !title && (example || IMAGINE_RE.test(plain));

  const nums = digitsOf(body);
  const wordNums = (body.match(WORD_NUMBER_RE) || []).filter((w) => NEEDS_SOURCE_RE.test(w));
  const counted = nums.length > 0 || wordNums.length > 0;
  let source = null;
  if (!imagined && counted) {
    // a number must be in the fact it cites; without a marker, in one fact about the
    // same thing (a small number is easy to hit by accident, so it needs more overlap)
    const topic = new Set(words(plain));
    const need = nums.length && nums.every((n) => Number(n) <= 31) && !wordNums.length ? 3 : 2;
    const near = facts.filter((f) => words(f.text).filter((w) => topic.has(w)).length >= need);
    // #127: the WHOLE claim — every number, each with its unit — must be stated by ONE
    // related fact, or by the facts the sentence cites. A year from one fact and a
    // percentage from another is not a source, and 15% is not "15 countries".
    const claims = numberClaims(body);
    if (!claims.length) {
      if (nums.length) nums.forEach((n) => claims.push({ values: new Set([Number(n.replace(/,/g, ''))]), unit: null }));
      else problems.push('a number in words has no source'); // a quantity the reader does not know: when unsure, refuse
    }
    const states = (f, c) => numberClaims(f.text).some((u) => statesClaim(u, c));
    const pool = cited.length ? cited : near;
    const missing = claims.filter((c) => !pool.some((f) => states(f, c)));
    const support = cited.length ? cited : near.filter((f) => claims.every((c) => states(f, c)));
    if (missing.length) problems.push(`number ${missing.map((c) => [...c.values].join('/')).join(', ')} is not in its source`);
    else if (!support.length) problems.push('no source sentence states these numbers together');
    else if (!claims.length) { /* already refused above */ }
    else {
      if (STUDY_RE.test(lower(plain)) && !support.some((f) => STUDY_RE.test(lower(f.text)))) problems.push('cites a study that is not in its source');
      source = support[0].source;
    }
  }
  if (!imagined) {
    const topic = new Set(words(withoutEras(plain)));
    const era = eraProblem(plain, cited.length ? cited : facts.filter((f) => words(f.text).filter((w) => topic.has(w)).length >= 2));
    if (era) problems.push(era);
  }
  const factual = counted && !imagined;
  const corpus = lower(pack?.corpus || '');
  if (!title) {
    const unknown = namesIn(imagined ? plain : withoutEras(plain)).filter((n) => !corpus.includes(lower(n)));
    if (unknown.length) problems.push(`"${unknown[0]}" is not in the sources`);
    const badQuote = quotesIn(plain).find((q) => !corpus.includes(lower(q).replace(/[.,!?]+$/, '')));
    if (badQuote) problems.push(`quote "${badQuote.slice(0, 50)}" is not in the sources`);
  }
  return { problems, source, factual };
}

function walk(text, pack, where, rows) {
  const list = sentences(text);
  let example = 0; // an "Imagine …" example may run for the next sentence too
  return list.map((s) => {
    const r = checkSentence(s, pack, { example: example > 0 && namesIn(stripMarkers(s)).length === 0 });
    example = IMAGINE_RE.test(stripMarkers(s)) ? 1 : Math.max(0, example - 1);
    rows.push({ where, sentence: stripMarkers(s), ...r });
    return { s, ok: r.problems.length === 0 };
  });
}

const count = (t) => stripMarkers(t).split(/\s+/).filter(Boolean).length;

/**
 * The whole script. `repair` drops failing sentences (never the title) when enough
 * of every chapter is left; the returned script has no markers.
 * @returns {{ status: 'passed'|'failed', script: object, problems: string[], claims: Array<{claim,sourceIdx,verification}>, removed: number }}
 */
export function checkScript(script, pack, { repair = false, minChapterWords = 70, maxDropShare = 0.35, minIntroWords = 0, chapterTarget = 0 } = {}) {
  const rows = [];
  const t = checkSentence(script?.title || '', pack, { title: true });
  rows.push({ where: 'title', sentence: String(script?.title || ''), ...t });
  const intro = walk(script?.intro, pack, 'intro', rows);
  const chapters = (script?.chapters || []).map((c, i) => ({ c, list: walk(c?.text, pack, `chapter ${i + 1}`, rows) }));
  const outro = walk(script?.outro, pack, 'outro', rows);
  const bad = rows.filter((r) => r.problems.length);
  const problems = bad.map((r) => `${r.where}: "${r.sentence.slice(0, 80)}" — ${r.problems.join('; ')}`);

  const join = (list, keepAll) => stripMarkers(list.filter((x) => keepAll || x.ok).map((x) => x.s).join(' '));
  const all = { ...script, intro: join(intro, true), outro: join(outro, true), chapters: chapters.map(({ c, list }) => ({ ...c, title: stripMarkers(c?.title), text: join(list, true) })) };
  const toClaims = (list) => list.filter((r) => r.factual || r.problems.length).map((r) => ({
    claim: r.sentence.slice(0, 400),
    sourceIdx: r.source,
    verification: r.problems.length ? 'flagged' : r.source === null ? 'unverified' : 'verified',
  }));
  // 2026-12-13 (owner, editorial-deck audit): two QUALITY signals beside the facts — never a
  // reason to block a video on their own (the caller retries with them named, then keeps the best):
  //  - hookShort: the template asked for a timed hook and the intro is shorter than that
  //  - openingsDropped: repair removed the FIRST sentence of the intro or a chapter, so it now
  //    starts mid-thought ("The vote wasn't about…" with no vote introduced)
  //  - shortChapters (E45, 2026-12-15): the template declared a chapter word range and these
  //    chapters fall short of its target — present ONLY when a target is set (default-inert)
  const quality = (s, dropped = []) => {
    const hookWords = count(s?.intro);
    const out = { hookWords, hookShort: minIntroWords > 0 && hookWords < minIntroWords, openingsDropped: dropped };
    if (chapterTarget > 0) out.shortChapters = (s?.chapters || []).map((c, i) => ({ n: i + 1, words: count(c?.text) })).filter((c) => c.words < chapterTarget);
    return out;
  };
  if (!bad.length) return { status: 'passed', script: all, problems: [], claims: toClaims(rows), removed: 0, ...quality(all) };
  if (repair && !t.problems.length) {
    const total = rows.length - 1;
    const fixed = { ...all, intro: join(intro, false), outro: join(outro, false), chapters: chapters.map(({ c, list }) => ({ ...c, title: stripMarkers(c?.title), text: join(list, false) })) };
    const enough = fixed.intro && fixed.outro && bad.length <= total * maxDropShare && fixed.chapters.every((c) => count(c.text) >= minChapterWords);
    const dropped = [
      ...(intro.length && !intro[0].ok ? ['intro'] : []),
      ...chapters.flatMap(({ list }, i) => (list.length && !list[0].ok ? [`chapter ${i + 1}`] : [])),
    ];
    if (enough) return { status: 'passed', script: fixed, problems: [], claims: toClaims(rows.filter((r) => !r.problems.length)), removed: bad.length, ...quality(fixed, dropped) };
  }
  return { status: 'failed', script: all, problems, claims: toClaims(rows), removed: 0, ...quality(all) };
}
