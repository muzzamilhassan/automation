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
