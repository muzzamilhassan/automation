// T1b — a slow camera move on Money Rulebook's photo cards (spec 2026-12-20-motion-floor-t1b-photos.md).
// Shared by the DocV2 renderer (longscenes2.tsx Photo) and tests/photo-motion.test.mjs. Only used when the template
// sets doc_presentation.photo_motion = 'drift'; otherwise the photo is still, exactly as before.
// Four moves rotate so the same move never shows twice in a row; pans stay inside the zoom's overscan, so the photo's
// edges never show inside the card.
export const PHOTO_MOVES = Object.freeze(['in', 'left', 'out', 'right']);
export const photoMove = (i) => PHOTO_MOVES[((Math.trunc(i) % 4) + 4) % 4];
const ZOOM = 0.06; // 6% over the slide
const PAN = 2;     // ±2% sideways, inside the 3% overscan each side at 1.06
const round = (n) => Math.round(n * 1e6) / 1e6;
/** progress p in [0, 1] (clamped) → { scale, x (% of width) }, eased in and out. */
export function photoTransform(move, p) {
  const q = Math.min(1, Math.max(0, Number(p) || 0));
  const e = q * q * (3 - 2 * q);
  switch (move) {
    case 'in': return { scale: round(1 + ZOOM * e), x: 0 };
    case 'out': return { scale: round(1 + ZOOM - ZOOM * e), x: 0 };
    case 'left': return { scale: round(1 + ZOOM), x: round(PAN - 2 * PAN * e) };
    case 'right': return { scale: round(1 + ZOOM), x: round(-PAN + 2 * PAN * e) };
    default: return { scale: 1, x: 0 };
  }
}
