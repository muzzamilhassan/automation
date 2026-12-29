// Validators for the two optional template blocks added by Script Intelligence (spec §12.1, §12.3):
//   script_style — how the narration sounds (preset, audience, tone, hooks, CTA, sentence lengths)
//   quality      — whether the critic runs and its thresholds (off | shadow | enforce)
// Pure, dependency-free, shared by the registry validator (studio) and the pipeline (lib/).
// Both blocks are optional: absent = today's behaviour, byte for byte. Present = validated fail-closed.

export const STYLE_PRESET_IDS = Object.freeze(['documentary', 'educational', 'explainer-tech', 'finance-explainer', 'motivational', 'storytelling', 'speech', 'quiet-story', 'easy-words', 'money-page', 'compass']);
export const NARRATIONS = Object.freeze(['storyteller', 'teacher', 'analyst', 'coach', 'narrator', 'speaker', 'confidant', 'friend', 'guide', 'sketcher']);
export const STORYTELLING = Object.freeze(['chronological', 'case-study', 'problem-solution', 'myth-buster', 'three-act', 'mechanism', 'struggle-turn-practice', 'pain-turn-work', 'quiet-lesson', 'everyday-first', 'page-lines', 'risk-lessons']);
export const HOOK_STYLES = Object.freeze(['stakes', 'surprising-fact', 'question', 'story-moment', 'contrast', 'myth', 'mystery', 'problem']);
export const CTA_STYLES = Object.freeze(['soft', 'question', 'next-video', 'none']);
export const CTA_PLACEMENTS = Object.freeze(['end', 'mid-and-end']);
export const QUALITY_MODES = Object.freeze(['off', 'shadow', 'enforce']);
export const PACKAGING_MODES = Object.freeze(['off', 'shadow', 'on']);
export const RESEARCH_MODES = Object.freeze(['off', 'on']);
export const CLIP_TITLE_MODES = Object.freeze(['prefer', 'enforce']);
export const QUALITY_DIMENSIONS = Object.freeze(['hook', 'human_tone', 'storytelling', 'retention', 'repetition', 'accuracy', 'transitions', 'voice_fit', 'audience_value', 'ending']);
export const SUPPORTED_LANGUAGES = Object.freeze(['en']);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** @returns {string[]} errors, each prefixed "script_style." */
export function validateScriptStyle(s) {
  const e = [];
  if (!isObj(s)) return ['script_style: must be an object'];
  if (!STYLE_PRESET_IDS.includes(s.preset)) e.push(`script_style.preset: must be one of {${STYLE_PRESET_IDS.join(', ')}}`);
  for (const k of ['audience', 'tone']) if (s[k] !== undefined && !isStr(s[k])) e.push(`script_style.${k}: must be a non-empty string`);
  if (s.narration !== undefined && !NARRATIONS.includes(s.narration)) e.push(`script_style.narration: must be one of {${NARRATIONS.join(', ')}}`);
  if (s.storytelling !== undefined && !STORYTELLING.includes(s.storytelling)) e.push(`script_style.storytelling: must be one of {${STORYTELLING.join(', ')}}`);
  if (s.hook_styles !== undefined && (!Array.isArray(s.hook_styles) || !s.hook_styles.length || !s.hook_styles.every((h) => HOOK_STYLES.includes(h)))) {
    e.push(`script_style.hook_styles: must be a non-empty array drawn from {${HOOK_STYLES.join(', ')}}`);
  }
  if (s.cta !== undefined) {
    if (!isObj(s.cta) || !CTA_STYLES.includes(s.cta.style)) e.push(`script_style.cta.style: must be one of {${CTA_STYLES.join(', ')}}`);
    else if (s.cta.placement !== undefined && !CTA_PLACEMENTS.includes(s.cta.placement)) e.push(`script_style.cta.placement: must be one of {${CTA_PLACEMENTS.join(', ')}}`);
  }
  if (s.sentence_words !== undefined) {
    const w = s.sentence_words;
    if (!isObj(w) || !isNum(w.target) || !isNum(w.max) || w.target < 5 || w.max > 60 || w.max <= w.target) {
      e.push('script_style.sentence_words: needs numeric target ≥ 5 and max ≤ 60, with max > target');
    }
  }
  if (s.hook_max_words !== undefined && (!Number.isInteger(s.hook_max_words) || s.hook_max_words < 5 || s.hook_max_words > 80)) e.push('script_style.hook_max_words: an integer 5–80');
  if (s.allow_imagine !== undefined && typeof s.allow_imagine !== 'boolean') e.push('script_style.allow_imagine: must be true or false');
  if (s.banned_phrases !== undefined && (!Array.isArray(s.banned_phrases) || !s.banned_phrases.every(isStr))) e.push('script_style.banned_phrases: must be an array of non-empty strings');
  if (s.language !== undefined && !SUPPORTED_LANGUAGES.includes(s.language)) e.push(`script_style.language: only {${SUPPORTED_LANGUAGES.join(', ')}} is supported end to end`);
  return e;
}

/** @returns {string[]} errors, each prefixed "quality." */
export function validateQuality(q) {
  const e = [];
  if (!isObj(q)) return ['quality: must be an object'];
  if (!QUALITY_MODES.includes(q.mode)) e.push(`quality.mode: must be one of {${QUALITY_MODES.join(', ')}}`);
  if (q.min_overall !== undefined && (!isNum(q.min_overall) || q.min_overall < 1 || q.min_overall > 5)) e.push('quality.min_overall: a number 1–5');
  if (q.min_dimension !== undefined) {
    if (!isObj(q.min_dimension)) e.push('quality.min_dimension: must be an object');
    else for (const [d, v] of Object.entries(q.min_dimension)) {
      if (!QUALITY_DIMENSIONS.includes(d)) e.push(`quality.min_dimension.${d}: unknown dimension`);
      else if (!Number.isInteger(v) || v < 1 || v > 5) e.push(`quality.min_dimension.${d}: an integer 1–5`);
    }
  }
  if (q.max_refine_rounds !== undefined && (!Number.isInteger(q.max_refine_rounds) || q.max_refine_rounds < 0 || q.max_refine_rounds > 3)) e.push('quality.max_refine_rounds: an integer 0–3');
  if (q.lint_blocks_hold !== undefined && typeof q.lint_blocks_hold !== 'boolean') e.push('quality.lint_blocks_hold: must be true or false');
  if (q.clip_titles !== undefined && !CLIP_TITLE_MODES.includes(q.clip_titles)) e.push(`quality.clip_titles: must be one of {${CLIP_TITLE_MODES.join(', ')}}`);
  if (q.research !== undefined && !RESEARCH_MODES.includes(q.research)) e.push(`quality.research: must be one of {${RESEARCH_MODES.join(', ')}}`);
  if (q.packaging !== undefined && !PACKAGING_MODES.includes(q.packaging)) e.push(`quality.packaging: must be one of {${PACKAGING_MODES.join(', ')}}`);
  if (q.max_sections_per_round !== undefined && (!Number.isInteger(q.max_sections_per_round) || q.max_sections_per_round < 1 || q.max_sections_per_round > 8)) e.push('quality.max_sections_per_round: an integer 1–8');
  return e;
}
