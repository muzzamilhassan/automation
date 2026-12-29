// Plain English L3 — ONE checked rewrite of the sentences that still hold hard words.
// Spec: docs/superpowers/specs/2026-12-23-plain-english-l3.md (R1–R3, G1–G3, M1–M2). QA: docs/qa/plain-english-l3-qa.md.
//
// Only for a channel whose kit sets plainEnglishRewrite (shadow | on) and only when the L2 report warns about words.
// The model sees only the hard sentences; code checks every reply sentence (no new numbers, names, quotes or
// counting words, no dropped number, at most two sentences, sane length) and keeps the whole rewrite only when the
// English really got easier. Any failure keeps the original script. Pure apart from the injected
// `call(prompt) → raw reply`. Never throws.
import { sentences } from './fact-pack.mjs';
import { digitsOf } from './claim-check.mjs';
import { noNewClaims, parseJson } from './script-refine.mjs';
import { measureEnglish, plainEnglishReport, glossaryTerms, glossaryWords } from './plain-english.mjs';

export const PLAIN_REWRITE_VERSION = 1;
export const MAX_REWRITE_SENTENCES = 40;
const WORD_WARNINGS = ['known_words_low', 'hard_words_high'];
// counting words beyond noNewClaims' big ones ("one" is left out: "one day", "no one" are not claims)
const COUNTING_RE = /\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|half|halves|halved|twice|double|doubled|doubles|triple|tripled|triples|quarter|quarters)\b/gi;
const wordCount = (t) => (String(t).match(/\S+/g) || []).length;
export const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** R1: only a report that warns about words starts the rewrite (long sentences alone do not). */
export function shouldRewrite(report) {
  return Boolean(report && !report.error && Array.isArray(report.warnings) && report.warnings.some((w) => WORD_WARNINGS.includes(w.code)));
}

export function partsOf(script) {
  const out = [];
  if (typeof script.intro === 'string') out.push({ at: 'intro', text: script.intro, keyLine: '' });
  (Array.isArray(script.chapters) ? script.chapters : []).forEach((c, i) => {
    if (typeof c?.text === 'string') out.push({ at: `ch${i + 1}`, text: c.text, keyLine: typeof c.key_line === 'string' ? c.key_line : '' });
  });
  if (typeof script.outro === 'string') out.push({ at: 'outro', text: script.outro, keyLine: '' });
  return out;
}

// each sentence with its place in the part's own text (the splitter tidies spaces, so match spaces loosely)
export function locate(text) {
  const out = [];
  let from = 0;
  for (const s of sentences(text)) {
    const re = new RegExp(s.split(' ').map(escapeRe).join('\\s+'), 'g');
    re.lastIndex = from;
    const m = re.exec(text);
    if (!m) continue;
    out.push({ text: s, start: m.index, end: m.index + m[0].length });
    from = m.index + m[0].length;
  }
  return out;
}

/** R2: the sentences holding a hard word — no titles, never a chapter's held line; at most `max`, hardest first. */
export function pickHardSentences(script, { glossary = [], max = MAX_REWRITE_SENTENCES } = {}) {
  const gw = glossaryWords(glossary);
  const all = [];
  for (const p of partsOf(script)) {
    const held = norm(p.keyLine);
    for (const loc of locate(p.text)) {
      if (held && ` ${norm(loc.text)} `.includes(` ${held} `)) continue; // the on-screen held line must still match
      const hard = measureEnglish(loc.text, { glossary: gw }).offList.map((o) => o.word);
      if (hard.length) all.push({ at: p.at, ...loc, hard });
    }
  }
  return all.map((t, i) => ({ t, i }))
    .sort((a, b) => b.t.hard.length - a.t.hard.length || a.i - b.i).slice(0, max)
    .sort((a, b) => a.i - b.i)
    .map(({ t }, k) => ({ id: `s${k + 1}`, ...t }));
}

/** R3: the one prompt — only the hard sentences, each with its hard words. */
export function buildPlainRewritePrompt(targets, { glossary = [] } = {}) {
  const terms = glossaryTerms(glossary);
  return [
    'You are making the narration of a YouTube documentary easier for viewers who learned English as a second language (CEFR level B1). One voice reads it aloud.',
    'Rewrite ONLY the sentences below. In each one, replace the hard words (listed before it) with everyday words, or add a very short explanation in simple words.',
    'Rules:',
    '- Keep the meaning. Add no new facts.',
    '- Keep every number exactly as written, in digits or in words. Add no new numbers, names or quotes.',
    '- Keep every name exactly as written. If a hard word is part of a name, or cannot be replaced without changing the meaning, keep it.',
    '- A sentence may become at most two short sentences. Spoken English: no lists, no brackets, no headings.',
    terms.length ? `- These key terms are allowed. Keep them as they are: ${terms.join(', ')}.` : null,
    '',
    'SENTENCES (id, hard words :: sentence):',
    ...targets.map((t) => `[${t.id}] hard: ${t.hard.join(', ')} :: ${t.text}`),
    '',
    `Return ONLY a JSON object: {"sentences":{${targets.map((t) => `"${t.id}":"new sentence"`).join(',')}}}`,
  ].filter((l) => l !== null).join('\n');
}

/** G1: why a rewritten sentence must keep its original words, or null when it may be used. */
export function checkRewrittenSentence(oldText, newText) {
  const t = String(newText ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return 'empty';
  const n = sentences(t).length;
  if (n > 2) return `${n} sentences`;
  const ow = wordCount(oldText); const nw = wordCount(t);
  if (nw < ow * 0.5 || nw > ow * 2 + 6) return `length ${nw} words (was ${ow})`;
  const claim = noNewClaims(oldText, t);
  if (claim) return claim;
  const counts = (s) => (String(s).match(COUNTING_RE) || []).reduce((m, w) => m.set(w.toLowerCase(), (m.get(w.toLowerCase()) || 0) + 1), new Map());
  const before = counts(oldText);
  for (const [w, c] of counts(t)) if (c > (before.get(w) || 0)) return `new counting word "${w}"`;
  const kept = new Set(digitsOf(t));
  const dropped = digitsOf(oldText).find((d) => !kept.has(d));
  if (dropped) return `dropped number ${dropped}`;
  return null;
}

/** Splice the accepted sentences back; titles and every other field stay as they are. */
export function applyRewrites(script, accepted) {
  const byPart = new Map();
  for (const a of accepted) byPart.set(a.at, [...(byPart.get(a.at) || []), a]);
  const edit = (text, list) => list.slice().sort((a, b) => b.start - a.start).reduce((s, a) => s.slice(0, a.start) + a.after + s.slice(a.end), text);
  const out = { ...script };
  if (byPart.has('intro')) out.intro = edit(script.intro, byPart.get('intro'));
  if (Array.isArray(script.chapters)) out.chapters = script.chapters.map((c, i) => (byPart.has(`ch${i + 1}`) ? { ...c, text: edit(c.text, byPart.get(`ch${i + 1}`)) } : c));
  if (byPart.has('outro')) out.outro = edit(script.outro, byPart.get('outro'));
  return out;
}

const numbersOf = (r) => (r && !r.error && r.metrics && Array.isArray(r.warnings) ? { coverage: r.metrics.coverage, aboveB1Share: r.metrics.aboveB1Share, sentences: r.metrics.sentences, warnings: r.warnings.map((w) => w.code) } : null);

/**
 * The L3 pass. `script` is never changed in place.
 * @returns {{ mode, status: 'off'|'skipped'|'failed'|'reverted'|'kept', script, rewrittenScript, report, calls, record }}
 *   script = the words to publish (the rewrite only for mode 'on' + 'kept'); report = the English report of those words;
 *   record = what full_render_input.plain_english.rewrite stores (null when off).
 */
export async function rewritePlainEnglish({ script, mode = 'off', level = 'B1', glossary = [], report = null, call, always = false, log = () => {} }) { // always: a look whose first rule is easy words does not wait for a warning
  if (mode !== 'shadow' && mode !== 'on') return { mode, status: 'off', script, rewrittenScript: script, report, calls: 0, record: null };
  let calls = 0; let targets = []; let reverted = []; let accepted = []; let after = null;
  const finish = (status, reason, rewritten = null) => {
    const record = {
      version: PLAIN_REWRITE_VERSION, mode, status, reason, calls,
      targets: targets.length, changed: status === 'kept' ? accepted.length : 0, reverted,
      before: numbersOf(report), after: numbersOf(after),
      changes: accepted.map((a) => ({ at: a.at, before: a.text, after: a.after })),
    };
    const publish = mode === 'on' && status === 'kept';
    log(`[plain-english] rewrite ${mode}: ${status}${reason ? ` (${reason})` : ''}; ${accepted.length}/${targets.length} sentences, ${calls} call(s)`);
    return { mode, status, script: publish ? rewritten : script, rewrittenScript: rewritten || script, report: publish ? after : report, calls, record };
  };
  try {
    if (!always && !shouldRewrite(report)) return finish('skipped', 'no_warnings');
    targets = pickHardSentences(script, { glossary });
    if (!targets.length) return finish('skipped', 'no_hard_sentences');
    let raw;
    calls = 1;
    // ONE call, no retry: an outage (Groq 429, Gemini 503) keeps the original words (G3)
    try { raw = await call(buildPlainRewritePrompt(targets, { glossary })); } catch (e) { return finish('failed', String(e?.message || e).slice(0, 160)); }
    const j = parseJson(raw);
    const got = j && j.sentences && typeof j.sentences === 'object' ? j.sentences : null;
    if (!got) return finish('failed', 'reply_not_json');
    for (const t of targets) {
      const v = typeof got[t.id] === 'string' ? got[t.id].replace(/\s+/g, ' ').trim() : '';
      if (!v) { reverted.push({ id: t.id, reason: 'missing' }); continue; }
      if (v === t.text) continue;
      const why = checkRewrittenSentence(t.text, v);
      if (why) { reverted.push({ id: t.id, reason: why }); continue; }
      accepted.push({ ...t, after: v });
    }
    if (!accepted.length) return finish('reverted', 'no_change');
    const rewritten = applyRewrites(script, accepted);
    after = plainEnglishReport(rewritten, { level, glossary });
    if (after.error) return finish('failed', after.error);
    const b = report.metrics; const a = after.metrics;
    // G2: the whole rewrite goes when it adds sentences, adds a warning, or does not make the words easier
    if (a.sentences > b.sentences + Math.max(2, Math.round(b.sentences * 0.15))) return finish('reverted', 'sentence_count');
    const had = new Set(report.warnings.map((w) => w.code));
    const added = after.warnings.map((w) => w.code).filter((c) => !had.has(c));
    if (added.length) return finish('reverted', `new_warning ${added.join(',')}`);
    if (!(a.coverage > b.coverage) || a.aboveB1Share > b.aboveB1Share) return finish('reverted', 'no_gain');
    return finish('kept', null, rewritten);
  } catch (e) {
    accepted = [];
    return finish('failed', String(e?.message || e).slice(0, 160));
  }
}
