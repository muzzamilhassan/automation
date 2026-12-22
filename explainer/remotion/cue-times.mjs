// When each deck element appears — shared by the renderer (cxb-deck.tsx) and the tests.
// Spec: docs/superpowers/specs/2026-12-20-motion-floor-t1a-editorial.md (F3, F4).
//
// Today's rule (moved here VERBATIM from cxb-deck.tsx, behaviour pinned by tests/cue-times.test.mjs):
// an element appears ON the spoken word that names it (its explicit `cue` word, or the first content word of its
// text), searched in order through the scene's words; an element the voice never names lands `step` seconds after
// the one before; never earlier than `start`, never out of order.
//
// T1a (template doc_presentation.scene_pacing = 'sentence'): when the scene's word list carries `spreadUntil`
// (set with withSpread), elements the voice never names are spread evenly up to that time instead of bunching at the
// start — the Cloud X Berry reference keeps building while the voice talks. Without it: byte-identical to before.

export const STOP = new Set(["the", "a", "an", "and", "of", "to", "in", "on", "for", "is", "it", "you", "your", "its", "are", "with", "that", "this", "one", "two", "who"]);
export const norm = (w) => String(w || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export const keysOf = (text) => String(text || "").split(/\s+/).map(norm).filter((k) => k.length >= 3 && !STOP.has(k));
export const same = (k, q) => k === q || (k.length >= 4 && q.length >= 4 && (k.startsWith(q) || q.startsWith(k)));

/** Spoken words as single normalised pieces with their start time in seconds. */
export function spokenPieces(words) {
  return (words || []).flatMap((x) => String(x.w).split(/\s+/).map((piece) => ({ k: norm(piece), t: x.t0 / 1000 })));
}

/** A copy of the scene's words carrying `spreadUntil` (seconds, scene-relative) for cueTimes. */
export function withSpread(words, untilSec) {
  const copy = [...(words || [])];
  if (Number.isFinite(untilSec) && untilSec > 0) Object.defineProperty(copy, "spreadUntil", { value: untilSec, enumerable: false });
  return copy;
}

export function cueTimes(words, items, start = 0.6, step = 0.4) {
  // the voice sometimes reports two words as one ("1 second"): every piece keeps that word's time
  const ws = spokenPieces(words);
  let ptr = 0;
  let prev = start - step;
  const heard = [];
  const times = items.map((it) => {
    const text = typeof it === "string" ? it : it?.text || it?.title || it?.label || "";
    const keys = typeof it === "object" && it?.cue ? [norm(it.cue)] : keysOf(text);
    let t = null;
    for (let j = ptr; j < ws.length && keys.length; j++) {
      if (keys.some((q) => same(ws[j].k, q))) { t = ws[j].t; ptr = j + 1; break; }
    }
    heard.push(t !== null);
    if (t === null || t < prev + 0.15) t = Math.max(t ?? 0, prev + step, start);
    prev = t;
    return t;
  });
  const until = words?.spreadUntil;
  return Number.isFinite(until) && until > 0 ? spreadUnheard(times, heard, until) : times;
}

// F3: a run of elements the voice never names is spread evenly between the element before the run and the next
// heard element (or `until`, the end of the scene's speech). A run that opens the scene keeps its first element at
// today's start time. Heard elements keep their times. If the spacing would be under 0.15 s, today's placement is
// kept for that run.
function spreadUnheard(times, heard, until) {
  const out = [...times];
  let i = 0;
  while (i < out.length) {
    if (heard[i]) { i++; continue; }
    let j = i;
    while (j < out.length && !heard[j]) j++;
    const n = j - i;
    const right = j < out.length ? out[j] : until;
    if (i === 0) {
      // first element stays at its start; the other n-1 share the room up to `right`
      const gap = (right - out[0]) / n;
      if (n > 1 && gap >= 0.15) for (let k = 1; k < n; k++) out[k] = out[0] + gap * k;
    } else {
      const left = out[i - 1];
      const gap = (right - left) / (n + 1);
      if (gap >= 0.15) for (let k = 0; k < n; k++) out[i + k] = left + gap * (k + 1);
    }
    i = j;
  }
  return out;
}

/**
 * Rows inside cards (T1a step 2; Cloud X Berry CORRECTIONS point 6: "rows appearing one per beat").
 * groups = [{ at: card time (s), rows: [text, …] }] in reading order.
 * Off (words without spreadUntil): today's fixed timer, byte-identical — card time + lead + i × step.
 * On: every row of every card is cued in reading order on the word that names it; rows the voice never names are
 * spread across the speech (cueTimes spread mode); a row never shows before its card (card time + lead), and rows of
 * one card never go out of order.
 */
export function rowTimes(words, groups, { lead = 0.4, step = 0.35 } = {}) {
  const gs = (groups || []).map((g) => ({ at: Number(g?.at) || 0, rows: Array.isArray(g?.rows) ? g.rows : [] }));
  const until = words?.spreadUntil;
  if (!(Number.isFinite(until) && until > 0)) return gs.map((g) => g.rows.map((_, i) => g.at + lead + i * step));
  const flat = gs.flatMap((g) => g.rows);
  if (!flat.length) return gs.map(() => []);
  const start = Math.min(...gs.filter((g) => g.rows.length).map((g) => g.at)) + lead;
  const t = cueTimes(words, flat, start, step);
  let k = 0;
  return gs.map((g) => {
    let prev = g.at + lead;
    return g.rows.map(() => {
      const v = Math.max(t[k++], g.at + lead, prev);
      prev = v;
      return v;
    });
  });
}
