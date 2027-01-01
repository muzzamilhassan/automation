// The speech style, planning half (docs/superpowers/specs/2026-12-27-dark-speech-template.md). Pure: no files, no network.
//   words of the script + the voice's own word timings -> captions (one spoken phrase at a time, DS3)
//   captions -> cuts (a new clip about every 2 s, never over 4 s, DS2) -> a stock search per cut (DS5)

/** Seconds of silence after a line. Short lines are left to land; a part ends with a long breath. */
function gapAfter(say, { lastOfPart = false, vertical = false } = {}) {
  if (lastOfPart) return vertical ? 0.6 : 1.5;
  const n = String(say || '').split(/\s+/).filter(Boolean).length;
  const g = /\?["'”’)]*$/.test(say) ? 0.7 : n <= 4 ? 0.42 : n <= 12 ? 0.52 : 0.68;
  return g * (vertical ? 0.6 : 1.1); // a long speech breathes more (test of 27 Dec: 1,145 words in 6.9 min was too quick)
}

/**
 * flat [{ si, say }] + the voice's measured words → lines on one clock. The gap is measured between SPOKEN words, so the
 * silence inside a voice file does not add to it. → { lines: [{ si, say, startMs, ms, words:[{w,t0,t1}] }], totalMs }
 */
export function speechTimeline(flat, durs, { vertical = false, gap = null } = {}) { // gap: another style's own pauses
  const by = new Map((durs || []).map((d) => [d.i, d]));
  let at = vertical ? 0.35 : 0.9;
  const lines = flat.map((f, i) => {
    const d = by.get(i);
    const raw = (d && d.words) || [];
    if (!raw.length) throw new Error(`speech: no word timings for line ${i + 1} ("${String(f.say).slice(0, 40)}")`);
    const w0 = raw[0].s;
    const last = raw[raw.length - 1];
    const endS = Math.max(last.s + last.d, w0 + 0.2);
    const line = {
      si: f.si, say: f.say, i, clipFrom: Math.max(0, w0 - 0.03), clipTo: endS + 0.1,
      startMs: Math.round(at * 1000), ms: Math.round((endS - w0) * 1000),
      words: raw.map((w) => ({ w: w.w, t0: Math.round((w.s - w0) * 1000), t1: Math.round((w.s + w.d - w0) * 1000) })),
    };
    const lastOfPart = i === flat.length - 1 || flat[i + 1].si !== f.si;
    at += endS - w0 + (gap ? gap(f.say, { lastOfPart, last: i === flat.length - 1, next: flat[i + 1] || null }) : gapAfter(f.say, { lastOfPart, vertical }));
    return line;
  });
  return { lines, totalMs: Math.round((at + (vertical ? 0.7 : 1.2)) * 1000) };
}

