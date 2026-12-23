// SHORTS SLOT SEED — the research-led Shorts lane's per-slot trend pick (yt-daily.mjs),
// moved here unchanged so it can be tested and can take the topic-fit check
// (docs/superpowers/specs/2026-12-23-shorts-topic-fit.md).
//
// Rotation: start at `start` (dayIdx × slots + slot), take the first wave not used
// recently and not taken by an earlier slot today. If every wave is used, rotate from
// the same start and take the first wave not cooled (#91: a dup-gate-rejected seed is
// not re-picked), else the start wave.
//
// fits (optional predicate): when at least one wave fits, the same rotation runs over
// the fitting waves only (an off-niche wave is skipped, the next candidate tried).
// When none fits, or fits is null, the pick is exactly the old one — never no Short.

function firstFrom(waves, start, ok) {
  for (let off = 0; off < waves.length; off++) {
    const cand = waves[(start + off) % waves.length];
    if (ok(cand)) return cand;
  }
  return null;
}

/** → the trend video for this slot, or null when there are no waves. */
export function pickShortSlotSeed(waves, start, { used = [], taken = [], cooled = [], fits = null } = {}) {
  if (!Array.isArray(waves) || !waves.length) return null;
  const ok = typeof fits === 'function' && waves.some(fits) ? fits : () => true;
  const fresh = firstFrom(waves, start, (c) => ok(c) && !used.includes(c.title) && !taken.includes(c.title));
  if (fresh) return fresh;
  const idx = start % waves.length;
  return firstFrom(waves, idx, (c) => ok(c) && !cooled.includes(c.title)) || firstFrom(waves, idx, ok);
}
