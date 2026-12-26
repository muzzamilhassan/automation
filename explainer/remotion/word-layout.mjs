// Word by Word: where the pictures of a shot stand (spec 2026-12-26-word-by-word-template.md WW10).
// Pure numbers, shared by the renderer and the tests. A picture is drawn in a 300 x 300 box around (0, 0); its label
// sits under it, inside 380 x 90. `s` scales both.
export const FRAME = { w: 1920, h: 1080, top: 112, bottom: 930 };
export const BOX = { half: 150, labelHalf: 190, labelTop: 158, labelBottom: 232 };
export const LAYOUTS = ['row', 'zig', 'stage', 'lead'];
export const MAX_SLOTS = 4;
export const GROUND = 720;
export const CAPTION_TOP = 960; // the caption line starts here
export const ZOOM = 1.035;      // a shot grows this much, around (960, 500), while it is on screen
export const BOB = 4;           // every picture floats this much

const ROW = { 1: [[960], 1.85], 2: [[560, 1360], 1.7], 3: [[360, 960, 1560], 1.42], 4: [[270, 730, 1190, 1650], 1.14] };

/** The place of picture `i` when the shot shows `k` pictures. */
export function place(layout, k, i) {
  const n = Math.max(1, Math.min(MAX_SLOTS, k));
  const [xs, s] = ROW[n];
  const x = xs[Math.min(i, n - 1)];
  if (layout === 'lead' && n >= 3) {
    if (i === 0) return { x: 480, y: 455, s: 1.75 };
    if (n === 3) return { x: 1370, y: i === 1 ? 285 : 690, s: 1 };
    return [{ x: 1130, y: 285, s: 1 }, { x: 1640, y: 285, s: 1 }, { x: 1385, y: 690, s: 1 }][Math.min(i, 3) - 1];
  }
  if (layout === 'zig' && n >= 3) return { x, y: (i % 2 ? 535 : 400), s: n === 3 ? 1.36 : 1.1 };
  if (layout === 'stage') { const z = Math.min(s, 1.6); return { x, y: GROUND - 150 * z, s: z * (n === 1 ? 1 : 0.98) }; }
  return { x, y: n === 1 ? 455 : 470, s };
}

/** How far a picture may drop on "down", in its own units: a low place has less room, so its label never touches the captions. */
export function sink({ y, s }, by = 26) { return Math.max(0, Math.min(by, (FRAME.bottom - y) / s - BOX.labelBottom)); }

/** The rectangle picture + label may cover, for the overlap and frame checks. */
export function extent({ x, y, s }) {
  return { x0: x - BOX.labelHalf * s, x1: x + BOX.labelHalf * s, y0: y - BOX.half * s, y1: y + BOX.labelBottom * s };
}
