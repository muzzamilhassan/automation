// Section refine — rewrite ONLY the named weak sections; every other word stays byte-identical.
// Spec: docs/superpowers/specs/2026-12-16-script-intelligence-design.md §7.3, §15.6 (C3, C4).
//
// A rewrite improves how a section is told, never what it claims: it may add no number, no
// mid-sentence name and no quote that the original section did not already contain (noNewClaims),
// and it may add no lint block. Any section that breaks either rule reverts to its original text.
import { digitsOf, namesIn } from './claim-check.mjs';
import { sentences } from './fact-pack.mjs';
import { lintScript } from './script-lint.mjs';

export const REFINE_VERSION = '0.1.0';
const BIG_NUMBER_WORDS = /\b(?:dozen|hundred|thousand|million|billion|trillion|percent)s?\b/gi;
const quotesIn = (s) => [...String(s ?? '').matchAll(/["“]([^"”]{12,240})["”]/g)].map((m) => m[1].trim().toLowerCase()).filter((q) => q.split(/\s+/).length >= 4);
const wordCount = (t) => (String(t).match(/\S+/g) || []).length;

/** @returns {string|null} why the rewrite adds a claim, or null when it adds none */
export function noNewClaims(oldText, newText) {
  const oldDigits = new Set(digitsOf(oldText));
  const addedDigits = digitsOf(newText).filter((d) => !oldDigits.has(d));
  if (addedDigits.length) return `new number ${addedDigits[0]}`;
  const oldWords = new Set((String(oldText).match(BIG_NUMBER_WORDS) || []).map((w) => w.toLowerCase().replace(/s$/, '')));
  const addedWords = (String(newText).match(BIG_NUMBER_WORDS) || []).map((w) => w.toLowerCase().replace(/s$/, '')).filter((w) => !oldWords.has(w));
  if (addedWords.length) return `new number word "${addedWords[0]}"`;
  const lowerOld = String(oldText).toLowerCase();
  const names = sentences(newText).flatMap((s) => namesIn(s)).filter((n) => !lowerOld.includes(n.toLowerCase()));
  if (names.length) return `new name "${names[0]}"`;
  const oldQuotes = quotesIn(oldText);
  const quotes = quotesIn(newText).filter((q) => !oldQuotes.includes(q));
  if (quotes.length) return `new quote "${quotes[0].slice(0, 40)}"`;
  return null;
}

const LANE_TEXT = { doc: 'a long YouTube documentary episode', short: 'a YouTube Short' };

export function buildRefinePrompt({ script, targets, lane = 'doc', style = null }) {
  const ids = new Set(targets.map((t) => t.id));
  const context = (script.sections || []).map((s) => `${ids.has(s.id) ? '>>> REWRITE' : '(context)'} ${s.id}: ${s.text}`).join('\n\n');
  const asks = targets.map((t) => `[${t.id}]\nCurrent text: ${script.sections.find((s) => s.id === t.id)?.text || ''}\nWhat is wrong: ${(t.issues || []).join(' / ') || 'weak'}`).join('\n\n');
  return [
    `You are the editor of ${LANE_TEXT[lane] || LANE_TEXT.doc}, read aloud by one voice. Rewrite ONLY the sections marked for rewrite. Leave everything else alone.`,
    'Rules for every rewritten section:',
    '- Keep its meaning and its job in the episode. Fix exactly what is wrong.',
    '- Add no new numbers, names or quotes. Use only facts that are already in that section.',
    '- Keep about the same length (within 15 percent).',
    '- Spoken English for one listener: mix short and long lines, no lists, no headings, no brackets.',
    '- Do not open on "Imagine" or "Picture" or a mood scene; open on something concrete already in the section.',
    style?.audience ? `- The audience: ${style.audience}.` : '',
    '',
    'THE WHOLE SCRIPT (for context):',
    context,
    '',
    'SECTIONS TO REWRITE:',
    asks,
    '',
    `Return ONLY a JSON object: {"sections":{${targets.map((t) => `"${t.id}":"new text"`).join(',')}}}`,
  ].filter((l) => l !== '').join('\n');
}

export function parseJson(raw) {
  if (raw && typeof raw === 'object') return raw;
  const s = String(raw ?? '');
  const a = s.indexOf('{'); const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

/** Only requested ids, non-empty, 60%–150% of the original length. */
export function parseRefineReply(raw, script, targetIds) {
  const j = parseJson(raw);
  const out = {}; const rejected = [];
  const got = j && typeof j.sections === 'object' && j.sections ? j.sections : {};
  for (const id of targetIds) {
    const old = script.sections.find((s) => s.id === id)?.text || '';
    const t = typeof got[id] === 'string' ? got[id].trim() : '';
    if (!t) { rejected.push({ id, reason: 'missing' }); continue; }
    const ratio = wordCount(t) / Math.max(1, wordCount(old));
    if (ratio < 0.6 || ratio > 1.5) { rejected.push({ id, reason: `length ${Math.round(ratio * 100)}%` }); continue; }
    out[id] = t;
  }
  return { ok: Boolean(j), sections: out, rejected };
}

export function splice(script, replacements) {
  return { ...script, sections: script.sections.map((s) => (Object.hasOwn(replacements, s.id) ? { ...s, text: replacements[s.id] } : s)) };
}

const blocksIn = (lint, id) => lint.issues.filter((i) => i.severity === 'block' && String(i.section).split(',').includes(id)).map((i) => i.code);

/** One refine call → spliced script; sections that add a claim or a lint block are reverted (C4). Never throws. */
export async function refineSections({ script, targets, call, lane = 'doc', style = null, lintOpts = {} }) {
  if (!targets?.length) return { script, changed: [], reverted: [], calls: 0 };
  let raw;
  try { raw = await call(buildRefinePrompt({ script, targets, lane, style })); } catch (e) {
    return { script, changed: [], reverted: targets.map((t) => ({ id: t.id, reason: `call_failed: ${String(e?.message || e).slice(0, 80)}` })), calls: 1 };
  }
  const parsed = parseRefineReply(raw, script, targets.map((t) => t.id));
  const reverted = [...parsed.rejected];
  const beforeLint = lintScript(script, { style: style || {}, ...lintOpts });
  const accepted = {};
  for (const [id, text] of Object.entries(parsed.sections)) {
    const old = script.sections.find((s) => s.id === id).text;
    const claim = noNewClaims(old, text);
    if (claim) { reverted.push({ id, reason: claim }); continue; }
    const after = lintScript(splice(script, { [id]: text }), { style: style || {}, ...lintOpts });
    const newBlocks = blocksIn(after, id).filter((c) => !blocksIn(beforeLint, id).includes(c));
    if (newBlocks.length) { reverted.push({ id, reason: `lint ${newBlocks[0]}` }); continue; }
    accepted[id] = text;
  }
  return { script: splice(script, accepted), changed: Object.keys(accepted), reverted, calls: 1 };
}
