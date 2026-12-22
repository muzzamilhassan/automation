// P7 (docs/qa/doc-layouts-qa.md, 2026-12-16): storybook sentence slides show the WHOLE spoken
// sentence. Each layout was designed for `limit` characters at `base` px; a longer sentence gets a
// smaller font that keeps that same text AREA (characters scale with 1/size²), so it still fits the
// layout. Never below `floor` px; only text past the floor's capacity is shortened at a word boundary.
// Plain JS so the tests and the Remotion bundle share one implementation.

/** @param {string} text @param {{ base: number, limit: number, floor?: number }} o */
export function fitSentence(text, { base, limit, floor = 40 }) {
  const t = String(text || '').trim();
  if (t.length <= limit) return { text: t, size: base };
  const cap = Math.floor(limit * (base / floor) ** 2);
  const shown = t.length <= cap ? t : `${t.slice(0, cap - 1).slice(0, t.slice(0, cap - 1).lastIndexOf(' '))}…`;
  const size = Math.max(floor, Math.round(base * Math.sqrt(limit / shown.length)));
  return { text: shown, size };
}

/**
 * T1a step 3: a one-line label's font size. Within its character limit = `base` exactly (so every plan that was valid
 * before renders byte-identically); longer text shrinks in proportion to keep the same width, never below 70% of base.
 * @param {string} text @param {number} limit @param {number} base
 */
export function fitLabel(text, limit, base) {
  const n = String(text || '').length;
  if (!n || n <= limit) return base;
  return Math.max(Math.round(base * 0.7), Math.floor((base * limit) / n));
}

/** The planner's character limits for the labels the deck can shrink (lib/editorial-plan.mjs CAP; a test keeps them equal). */
export const LABEL_LIMITS = Object.freeze({ step: 22, sub: 18, node: 22, kid: 30, row: 42, label: 26, item: 24, layer: 26, edge: 16, phrase: 40 });
