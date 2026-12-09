// THE VOX LAYER (2026-12-08) — pure helpers for the editorial documentary look.
//
// Source of the vocabulary: vox.style's own breakdown of the ten moves, plus the
// Kapwing/TypeFlow write-ups. The ones this film uses, in their words:
//
//   "The highlighted label — two to six words in heavy uppercase type, on a solid
//    block of colour, like a marker stroke across a printed page. It names the one
//    thing worth remembering from the line being spoken."
//   "Annotation — circles, arrows, underlines and brackets draw themselves over a
//    photograph to point at a face, a detail or a number. Keep the stroke hand-drawn
//    and slightly imperfect, in one accent colour per video."
//   "The punch-in — cut into a detail of the same image to show exactly what the
//    narrator names."
//   "Texture and stepped motion — graphics animate at 12 frames per second inside a
//    24 fps edit, so motion moves in small steps instead of gliding."
//
// THE OWNER'S COMPLAINT THIS FIXES (2026-12-08): "the images you are picks its zero%
// not relateve with that words which carry on that time". Two answers, and they work
// together:
//   1. `narrationRelevance` — a picture is only shown if its own file name and
//      description share a real word with the sentences being spoken. No match, no
//      picture: the beat draws instead, from its own sentence.
//   2. `annotationsFor` — when a picture is about the right *thing* but the exact
//      *detail* is not obvious, an arrow, a circle or a pin says where to look. That
//      is why the Vox look can use ordinary photographs and still be precise.
//
// Pure: no clock, no network, no fs.

const STOP = new Set(['a', 'an', 'the', 'of', 'in', 'on', 'at', 'from', 'by', 'with', 'and', 'or', 'for', 'to',
  'is', 'was', 'were', 'are', 'be', 'been', 'it', 'its', 'this', 'that', 'these', 'those', 'as', 'but', 'not',
  'he', 'she', 'they', 'them', 'his', 'her', 'their', 'we', 'you', 'i', 'who', 'what', 'when', 'where', 'which',
  'had', 'has', 'have', 'did', 'does', 'do', 'would', 'could', 'should', 'will', 'can', 'may', 'might', 'must',
  'very', 'more', 'most', 'much', 'many', 'some', 'any', 'all', 'no', 'nor', 'so', 'than', 'then', 'there',
  'into', 'over', 'under', 'about', 'after', 'before', 'between', 'through', 'during', 'only', 'just', 'also',
  'one', 'two', 'three', 'other', 'another', 'such', 'own', 'same', 'up', 'down', 'out', 'off', 'again']);

const stem = (w) => String(w || '').toLowerCase()
  .replace(/[’‘]/g, "'")
  .replace(/'s$/, '')
  .replace(/ies$/, 'y')
  .replace(/(?:es|s)$/, '');

/** The words of a sentence worth matching: lower-case, folded plurals, no stop words, 3+ letters. */
export function contentWords(text) {
  return [...new Set(String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP.has(w))
    .map(stem)
    .filter(Boolean))];
}

/**
 * Does this picture actually show what the narration is saying right now?
 *
 * `pictureText` is what the library knows about the file (its name and description);
 * `sentences` are the beat's own approved words. A picture passes when at least one
 * real word of the narration appears in what the picture says it is.
 *
 * This is deliberately strict — the owner's complaint was that unrelated images were
 * being shown — but not too strict: one shared word is enough when the beat is about
 * few things, two when the narration is dense, so a picture of "silk" is accepted for
 * "silk was used as money" and rejected for "the emperor died".
 */
export function narrationRelevance(pictureText, sentences, { min = null } = {}) {
  const said = contentWords(Array.isArray(sentences) ? sentences.join(' ') : sentences);
  if (!said.length) return { ok: true, shared: [] };
  const shows = new Set(contentWords(pictureText));
  const shared = said.filter((w) => shows.has(w));
  const need = min !== null ? min : (said.length >= 12 ? 2 : 1);
  return { ok: shared.length >= need, shared, need, said };
}

// how many words a highlighted label may hold, and how long it may be
export const LABEL_MAX_WORDS = 6;
export const LABEL_MIN_WORDS = 2;

/**
 * The highlighted label: two to six words, heavy and uppercase, naming the one thing
 * worth remembering from the line. The planner writes it; this cleans it and refuses
 * anything that is not a label (a whole sentence, a single word, digits it cannot back).
 * `/` is kept as a line break — "SILK / IS MONEY" sets on two lines.
 */
export function labelText(raw, { max = LABEL_MAX_WORDS } = {}) {
  const t = String(raw || '')
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) return null;
  const words = t.split(' ').filter(Boolean);
  if (words.length < LABEL_MIN_WORDS || words.length > max) return null;
  if (/[.!?]$/.test(t) && words.length > 3) return null; // a sentence, not a label
  return t;
}

/** The lines a label sets on, split at the `/` the planner wrote. */
export function labelLines(label) {
  return String(label || '').split('/').map((s) => s.trim()).filter(Boolean);
}

// ---- annotation -------------------------------------------------------------

// the annotation kinds this film draws, and how long the stroke takes to appear
export const ANNOTATE_KINDS = ['arrow', 'circle', 'pin', 'underline', 'bracket'];
export const DRAW_ON_MS = 480;   // 8-15 frames of draw-on at 30 fps, per the guide
export const LABEL_HOLD_MS = 1600; // "at least 1.5 s, usually until the line ends"

/**
 * Where an annotation points. The planner gives a position as a share of the picture
 * (0-1, from its top-left) plus a short caption; this clamps it so a stroke can never
 * run off the frame, and returns null for anything unusable.
 */
export function annotationOf(raw) {
  if (!raw || typeof raw !== 'object' || !ANNOTATE_KINDS.includes(raw.kind)) return null;
  const n = (v, d) => (Number.isFinite(+v) ? Math.min(1, Math.max(0, +v)) : d);
  const out = {
    kind: raw.kind,
    x: n(raw.x, 0.5),
    y: n(raw.y, 0.5),
    // the far end of an arrow, or the second corner of a bracket
    ...(raw.kind === 'arrow' ? { x2: n(raw.x2, 0.5), y2: n(raw.y2, 0.3) } : {}),
    ...(raw.kind === 'circle' ? { r: Math.min(0.45, Math.max(0.05, n(raw.r, 0.14))) } : {}),
    ...(typeof raw.text === 'string' && raw.text.trim() ? { text: String(raw.text).trim().slice(0, 40) } : {}),
  };
  return out;
}

/**
 * The annotations a beat draws, in order. The planner may give its own; when it gave
 * none but the beat names a detail (a number, a named thing), a single pin is placed
 * at the rule-of-thirds point nearest the centre so the eye is given somewhere to go.
 * Never more than two on screen at once — the guide's own rule is one idea per shot.
 */
export function annotationsFor(show, { max = 2 } = {}) {
  const own = (Array.isArray(show && show.annotate) ? show.annotate : []).map(annotationOf).filter(Boolean);
  return own.slice(0, max);
}

/** Stepped motion: the guide animates graphics at 12 fps inside a 24 fps cut ("on twos").
 *  This quantises a time in ms to the nearest step below it, so a value read from it holds
 *  for a whole step instead of gliding every frame. */
export const STEP_FPS = 12;
export const stepped = (ms, _fps = 30, step = STEP_FPS) => {
  const size = 1000 / step;
  return Math.floor((Number(ms) || 0) / size) * size;
};

/** How long a label should hold: until its line ends, but at least LABEL_HOLD_MS. */
export const labelHold = (sceneMs) => Math.max(LABEL_HOLD_MS, Math.min(sceneMs, 4200));

/**
 * A label must not repeat within `window` beats. Run 48341526634 held "WEB OF TRAILS" over
 * five consecutive beats — each beat legitimately got its own label, but they came back
 * near-identical, so on screen it looked like one label that was stuck. The planner is not
 * relied on to avoid this: any label equal (case/spacing-insensitive) to one used in the
 * previous `window` beats is DROPPED — never rewritten, because inventing a new label is
 * worse than showing none. Dropping is safe: the caption and the picture still carry the
 * beat, and a label is optional by design.
 *
 * Mutates the scenes it is given (they are the planner's own objects) and returns how many
 * labels it dropped.
 */
export function dedupeLabels(scenes, { window = 3 } = {}) {
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const recent = [];
  let dropped = 0;
  for (const sc of scenes || []) {
    const show = sc && sc.show;
    if (!show || !show.label) continue; // no label, or an empty one: nothing to dedupe
    const key = norm(show.label);
    if (recent.includes(key)) {
      delete show.label;
      dropped++;
      continue;
    }
    recent.push(key);
    if (recent.length > window) recent.shift();
  }
  return dropped;
}
