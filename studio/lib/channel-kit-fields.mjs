// Per-channel kit fields set from the panel (feedback round 1, items A + G).
// Pure validation + small UI mappings — no DB, no fs, never throws.
// Spec + QA: docs/qa/feedback-r1-templates-thumbs-qa.md.
//
//   thumbTemplates — the thumbnail design ids that take turns on uploads
//     (youtube-engine.mjs registryThumbCandidates reads brand.thumbTemplates).
//     Known ids = the thumbnail registry designs (thumb-registry.mjs) — the
//     engine's eligible pool, so the panel can never save an id the engine
//     would silently drop. [] = cleared (automatic).
//   hasChapters    — documentaries as one full story (false) or with chapter
//     dividers (true); null = unset = the template default. Read by
//     lib/doc-storybook.mjs docPresentation (boolean only).
//   storyShape     — 'template' | 'full' | 'chapters' (2026-11-21 readiness):
//     the owner's explicit choice; hasChapters is derived from it.
//   audience       — who this channel's scripts talk to, one line (2026-12-17, Audience drawer). Read by
//     lib/brand-resolve.mjs → lib/script-styles.mjs resolveStyle (it overrides the template's audience).
//     null = cleared (the template's default, if any).
//   voiceProfile   — { human, mood, speed } human voice as a panel setting
//     (docs/qa/human-voice-panel-qa.md); rules in human-voice.mjs. Read by the
//     engine through lib/voice-profile.mjs + narrate.py voice_profile().
import { loadThumbRegistry } from './thumb-registry.mjs';
import { parseStoryShape, hasChaptersForShape } from './channel-readiness.mjs';
import { parseVoiceProfile } from './human-voice.mjs';

export const MAX_THUMB_TEMPLATES = 8; // API cap
// UI helpers live in a dependency-free module so client components don't
// bundle the registry data; re-exported here for one import surface.
export { PICKER_MIN, PICKER_MAX, chapterModeOf, chapterValueFor, canSaveThumbSet, thumbDemoUrl } from './channel-kit-ui.mjs';

export function thumbDesignIds() {
  return loadThumbRegistry().designs.map((d) => d.id);
}

// { ok: true, value } | { ok: false, error } — a plain sentence for the 400.
export function parseThumbTemplates(value, known = thumbDesignIds()) {
  if (!Array.isArray(value)) return { ok: false, error: 'thumbTemplates must be a list of thumbnail design ids' };
  if (value.some((x) => typeof x !== 'string')) return { ok: false, error: 'thumbTemplates: every design id must be text' };
  const ids = [...new Set(value.map((x) => x.trim()).filter(Boolean))];
  if (ids.length > MAX_THUMB_TEMPLATES) return { ok: false, error: `thumbTemplates: pick at most ${MAX_THUMB_TEMPLATES} designs` };
  const unknown = ids.filter((id) => !known.includes(id));
  if (unknown.length) return { ok: false, error: `thumbTemplates: unknown design ${unknown.map((u) => `"${u.slice(0, 40)}"`).join(', ')}` };
  return { ok: true, value: ids };
}

export const AUDIENCE_MAX = 160;
// { ok, value } — value is the tidied line, or null to clear it (empty text clears too).
export function parseAudience(value) {
  if (value === null) return { ok: true, value: null };
  if (typeof value !== 'string') return { ok: false, error: 'audience must be text' };
  if (/[\u0000-\u001f\u007f]/.test(value)) return { ok: false, error: 'audience: one line, no tabs or line breaks' };
  const v = value.replace(/\s+/g, ' ').trim();
  if (!v) return { ok: true, value: null };
  if (v.length < 3) return { ok: false, error: 'audience: write at least 3 characters (or leave it empty)' };
  if (v.length > AUDIENCE_MAX) return { ok: false, error: `audience: at most ${AUDIENCE_MAX} characters` };
  return { ok: true, value: v };
}

// Plain English L2 (docs/superpowers/specs/2026-12-20-plain-english-l2-write-simply.md E1): a channel-level switch
// (the template is shared — editorial-deck-dark serves two channels) and the few key terms the writer explains once.
export const PLAIN_ENGLISH_LEVELS = Object.freeze(['B1']);
export function parsePlainEnglish(value) {
  if (value === null || value === '') return { ok: true, value: null };
  if (typeof value === 'string' && PLAIN_ENGLISH_LEVELS.includes(value)) return { ok: true, value };
  return { ok: false, error: `plainEnglish must be ${PLAIN_ENGLISH_LEVELS.join(' or ')}, or empty for off` };
}

// Plain English L3 (docs/superpowers/specs/2026-12-23-plain-english-l3.md K1): one checked rewrite of the hard
// sentences. off (the default) | shadow (stored, the original words publish) | on (the rewritten words publish).
export const PLAIN_ENGLISH_REWRITE_MODES = Object.freeze(['off', 'shadow', 'on']);
export function parsePlainEnglishRewrite(value) {
  if (value === null || value === '') return { ok: true, value: null };
  if (typeof value === 'string' && PLAIN_ENGLISH_REWRITE_MODES.includes(value)) return { ok: true, value };
  return { ok: false, error: `plainEnglishRewrite must be ${PLAIN_ENGLISH_REWRITE_MODES.join(', ')}, or empty for off` };
}
// The Audience drawer's "Rewrite hard sentences" select (docs/superpowers/specs/2026-12-23-ic-panel-controls.md P1).
export const PLAIN_ENGLISH_REWRITE_CHOICES = Object.freeze([
  Object.freeze({ value: 'off', label: 'Off' }),
  Object.freeze({ value: 'shadow', label: 'Shadow (store only)' }),
  Object.freeze({ value: 'on', label: 'On' }),
]);
export const rewriteModeOf = (v) => (PLAIN_ENGLISH_REWRITE_MODES.includes(v) ? v : 'off');

// Topic words (2026-12-23-ic-panel-controls.md T1): extra words or short phrases that count as "on topic" in
// lib/topic-fit.mjs, and nothing else (not research queries, not YouTube tags).
export const TOPIC_WORDS_MAX = 20;
export const TOPIC_WORD_MAX_LEN = 40;
const TOPIC_WORD_MAX_WORDS = 4;
// { ok, value } — value is the tidied list, or null to clear it.
export function parseTopicWords(value) {
  if (value === null || (Array.isArray(value) && value.length === 0)) return { ok: true, value: null };
  if (!Array.isArray(value)) return { ok: false, error: 'topicWords must be a list of words or short phrases' };
  if (value.some((x) => typeof x !== 'string')) return { ok: false, error: 'topicWords: every item must be text' };
  if (value.some((x) => /[\u0000-\u001f\u007f]/.test(x))) return { ok: false, error: 'topicWords: one line each, no tabs or line breaks' };
  const out = [];
  for (const raw of value) {
    const w = raw.replace(/\s+/g, ' ').trim();
    if (!w) continue;
    if (w.length < 2 || w.length > TOPIC_WORD_MAX_LEN) return { ok: false, error: `topicWords: "${w.slice(0, 40)}" must be 2–${TOPIC_WORD_MAX_LEN} characters` };
    if (words(w) > TOPIC_WORD_MAX_WORDS) return { ok: false, error: `topicWords: "${w}" must be at most ${TOPIC_WORD_MAX_WORDS} words` };
    if (out.some((o) => o.toLowerCase() === w.toLowerCase())) return { ok: false, error: `topicWords: "${w}" is listed twice` };
    out.push(w);
  }
  if (out.length > TOPIC_WORDS_MAX) return { ok: false, error: `topicWords: at most ${TOPIC_WORDS_MAX} words or phrases` };
  return { ok: true, value: out.length ? out : null };
}
// T3: the Audience drawer's "Topic words" box — one per line; commas also split.
export const topicWordsFromText = (text) => parseTopicWords(String(text ?? '').split(/\r?\n|,/));
export const topicWordsToText = (list) => (Array.isArray(list) ? list.join('\n') : '');

// P2 + T3: the extra kit keys an Audience save sends — only what changed, so a save never writes them by accident.
// words / savedWords are tidied lists or null.
export function audienceExtras({ pe, rewrite, savedRewrite, words: list, savedWords }) {
  const out = {};
  if (pe && rewriteModeOf(rewrite) !== rewriteModeOf(savedRewrite)) out.plainEnglishRewrite = rewriteModeOf(rewrite);
  if (JSON.stringify(list || null) !== JSON.stringify(savedWords || null)) out.topicWords = list || null;
  return out;
}

export const GLOSSARY_MAX = 8;
const words = (s) => s.split(' ').filter(Boolean).length;
// { ok, value } — value is the tidied list, or null to clear it. Each item: { term (1–3 words, ≤ 30 chars),
// plain (3–20 words, ≤ 140 chars) }; terms are unique ignoring case.
export function parseGlossary(value) {
  if (value === null || (Array.isArray(value) && value.length === 0)) return { ok: true, value: null };
  if (!Array.isArray(value)) return { ok: false, error: 'glossary must be a list of { term, plain }' };
  if (value.length > GLOSSARY_MAX) return { ok: false, error: `glossary: at most ${GLOSSARY_MAX} key terms` };
  const out = [];
  for (const [i, item] of value.entries()) {
    const n = i + 1;
    if (!item || typeof item !== 'object' || Array.isArray(item)) return { ok: false, error: `glossary item ${n}: must be { term, plain }` };
    if (Object.keys(item).some((k) => k !== 'term' && k !== 'plain')) return { ok: false, error: `glossary item ${n}: only term and plain are allowed` };
    if (typeof item.term !== 'string' || typeof item.plain !== 'string') return { ok: false, error: `glossary item ${n}: term and plain must be text` };
    if (/[\u0000-\u001f\u007f]/.test(item.term + item.plain)) return { ok: false, error: `glossary item ${n}: one line each, no tabs or line breaks` };
    const term = item.term.replace(/\s+/g, ' ').trim();
    const plain = item.plain.replace(/\s+/g, ' ').trim();
    if (!term || words(term) > 3 || term.length > 30) return { ok: false, error: `glossary item ${n}: the term must be 1–3 words (at most 30 characters)` };
    if (words(plain) < 3 || words(plain) > 20 || plain.length > 140) return { ok: false, error: `glossary item ${n} ("${term}"): the meaning must be 3–20 words (at most 140 characters)` };
    if (out.some((o) => o.term.toLowerCase() === term.toLowerCase())) return { ok: false, error: `glossary: "${term}" is listed twice` };
    out.push({ term, plain });
  }
  return { ok: true, value: out };
}

// E7: the Audience drawer's "Key terms" box — one per line, "term — simple meaning" (" - " and ":" also work).
export function glossaryFromText(text) {
  const lines = String(text ?? '').split(/\r?\n/).map((l) => l.trim());
  const items = [];
  for (const [i, line] of lines.entries()) {
    if (!line) continue;
    const m = line.match(/^(.+?)\s*(?:\s[—–-]\s|:\s*)\s*(.+)$/);
    if (!m) return { ok: false, error: `Key terms, line ${i + 1}: write "term — simple meaning"` };
    items.push({ term: m[1], plain: m[2] });
  }
  return items.length ? parseGlossary(items) : { ok: true, value: null };
}
export const glossaryToText = (list) => (Array.isArray(list) ? list.map((g) => `${g.term} — ${g.plain}`).join('\n') : '');

export function parseHasChapters(value) {
  if (value === true || value === false || value === null) return { ok: true, value };
  return { ok: false, error: 'hasChapters must be true (chapters), false (full story) or null (template default)' };
}

// Only the keys the caller actually sent — an absent key is never patched,
// so a save from another screen can't wipe it.
export function kitFieldPatch(k) {
  const patch = {};
  if (!k || typeof k !== 'object') return { patch };
  if (Object.prototype.hasOwnProperty.call(k, 'thumbTemplates')) {
    const r = parseThumbTemplates(k.thumbTemplates);
    if (!r.ok) return { patch: {}, error: r.error };
    patch.thumbTemplates = r.value;
  }
  if (Object.prototype.hasOwnProperty.call(k, 'hasChapters')) {
    const r = parseHasChapters(k.hasChapters);
    if (!r.ok) return { patch: {}, error: r.error };
    patch.hasChapters = r.value;
  }
  // 2026-11-21 readiness: storyShape ('template' | 'full' | 'chapters') makes
  // "Template default" a real choice. hasChapters (what the engine reads)
  // always follows it, so the two can never disagree in the kit.
  if (Object.prototype.hasOwnProperty.call(k, 'storyShape')) {
    const r = parseStoryShape(k.storyShape);
    if (!r.ok) return { patch: {}, error: r.error };
    const want = hasChaptersForShape(r.value);
    if (Object.prototype.hasOwnProperty.call(patch, 'hasChapters') && patch.hasChapters !== want) {
      return { patch: {}, error: 'storyShape and hasChapters disagree — send matching values' };
    }
    patch.storyShape = r.value;
    patch.hasChapters = want;
  }
  if (Object.prototype.hasOwnProperty.call(k, 'audience')) {
    const r = parseAudience(k.audience);
    if (!r.ok) return { patch: {}, error: r.error };
    patch.audience = r.value;
  }
  if (Object.prototype.hasOwnProperty.call(k, 'plainEnglish')) {
    const r = parsePlainEnglish(k.plainEnglish);
    if (!r.ok) return { patch: {}, error: r.error };
    patch.plainEnglish = r.value;
  }
  if (Object.prototype.hasOwnProperty.call(k, 'plainEnglishRewrite')) {
    const r = parsePlainEnglishRewrite(k.plainEnglishRewrite);
    if (!r.ok) return { patch: {}, error: r.error };
    patch.plainEnglishRewrite = r.value;
  }
  if (Object.prototype.hasOwnProperty.call(k, 'topicWords')) {
    const r = parseTopicWords(k.topicWords);
    if (!r.ok) return { patch: {}, error: r.error };
    patch.topicWords = r.value;
  }
  if (Object.prototype.hasOwnProperty.call(k, 'glossary')) {
    const r = parseGlossary(k.glossary);
    if (!r.ok) return { patch: {}, error: r.error };
    patch.glossary = r.value;
  }
  if (Object.prototype.hasOwnProperty.call(k, 'voiceProfile')) {
    const r = parseVoiceProfile(k.voiceProfile);
    if (!r.ok) return { patch: {}, error: r.error };
    patch.voiceProfile = r.value;
  }
  return { patch };
}

// Kit keys a panel saves ON THEIR OWN through setChannelKitFields (patch the
// Neon kit + only that key in the engine file) instead of the full-entry
// upsert: the Voice drawer and the Audience drawer; other panels keep their save path.
// plainEnglishRewrite (L3) and topicWords are saved by the Audience drawer too (2026-12-23-ic-panel-controls.md P2, T2).
export const KIT_ONLY_KEYS = Object.freeze(['voiceProfile', 'audience', 'plainEnglish', 'glossary', 'plainEnglishRewrite', 'topicWords']);

// true = the body is { slug, kit: { <only KIT_ONLY_KEYS> } } and nothing else
export function kitOnlySave(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  if (Object.keys(body).some((k) => k !== 'slug' && k !== 'kit')) return false;
  const kit = body.kit;
  if (!kit || typeof kit !== 'object' || Array.isArray(kit)) return false;
  const keys = Object.keys(kit);
  return keys.length > 0 && keys.every((k) => KIT_ONLY_KEYS.includes(k));
}

