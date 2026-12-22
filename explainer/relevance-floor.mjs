// M2 step 1 (docs/superpowers/specs/2026-12-22-m2-step1-relevance-floor.md): the relevance floor for
// stock video clips, shared by explainer/broll-fetch.mjs and explainer/broll-pixabay.mjs. Pure.
// The switch is STOCK_RELEVANCE_FLOOR: a whole number >= 1 is the floor; anything else is OFF and the
// fetchers choose exactly as before. The same switch makes fetchBroll hand back the Pixabay tags that
// lib/scene-media.mjs anachronisticClip reads.

/** The search words a clip's text is scored against: lower case, longer than 2 letters (the fetchers' own rule). */
export const queryWords = (q) => q.toLowerCase().split(/\s+/).filter((w) => w.length > 2);

/** The switch value: a whole number >= 1, else 0 (off). */
export function relevanceFloor(value) {
  const s = String(value ?? "").trim();
  if (!/^\d+$/.test(s)) return 0;
  const n = Number(s);
  return n >= 1 ? n : 0;
}

/** The floor for one search: never more than the number of words the search has (a search like "AI" gets 0). */
export function effectiveFloor(min, query) {
  const floor = relevanceFloor(min);
  return floor ? Math.min(floor, queryWords(String(query ?? "")).length) : 0;
}
