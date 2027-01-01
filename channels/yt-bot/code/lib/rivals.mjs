

// The YouTube-wide search (spec RC7–RC11). A tiny channel's one lucky video looks like "1,000 times", so the usual counts as
// at least `floor`; a video with almost no likes for its views was probably shown as a paid ad.
const WIDE = { days: 30, views: 10000, times: 3, floor: 1000, compare: 5, likes: 0.002, max: 5, look: 20 };
export function widest(hits, r = WIDE) {
  const from = new Set();
  return [...hits].sort((a, b) => b.times - a.times).filter((h) => !from.has(h.rival) && from.add(h.rival)).slice(0, r.max);
}

