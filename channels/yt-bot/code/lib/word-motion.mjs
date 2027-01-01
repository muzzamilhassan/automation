// Word by Word planner (spec docs/superpowers/specs/2026-12-26-word-by-word-template.md).
//
// planWords()     approved sentences (never changed) + the AI's picture choices from a fixed list, chapter by chapter
// wordMotionProps() after the voice: every meaningful word becomes a beat at its own time; beats become shots
//
// Nothing here knows a channel. All text on screen is the voice's own words, taken from the script (WW5).
import { plain } from './word-pictures.mjs';

const NUMBER_WORDS = Object.fromEntries('two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ').map((w, i) => [w, i + 2]));
Object.assign(NUMBER_WORDS, { thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 });

// ---------------------------------------------------------------- words on their times

/**
 * The spoken words with times (seconds), spelled as in the approved sentence. A voice that times a phrase as ONE piece
 * ("between 1990 and 2006") is split by length, so every word has its own time.
 */
export function timedWords(say, words, startMs = 0) {
  const parts = [];
  for (const w of words || []) {
    const bits = String(w.w).trim().split(/\s+/).filter(Boolean);
    const total = bits.reduce((n, b) => n + weight(b), 0) || 1;
    let t = w.t0;
    for (const b of bits) { const d = ((w.t1 - w.t0) * weight(b)) / total; parts.push({ w: b, t0: t, t1: t + d }); t += d; }
  }
  const script = String(say || '').split(/\s+/).filter((x) => /[\p{L}\p{N}&]/u.test(x));
  const same = script.length === parts.length;
  let k = 0;
  return parts.map((p, i) => {
    let text = p.w;
    if (same) text = script[i];
    else { const at = script.slice(k, k + 4).findIndex((s) => plain(s) === plain(p.w)); if (at >= 0) { text = script[k + at]; k += at + 1; } }
    return { w: text, t: (startMs + p.t0) / 1000, e: (startMs + p.t1) / 1000 };
  });
}
// how long a word takes to say, roughly: a figure is read out ("1990" is four beats long)
function weight(b) { const d = (b.match(/\d/g) || []).length; return Math.max(2, b.length + d * 2.5); }

// ---------------------------------------------------------------- beats

// ---------------------------------------------------------------- shots

// ---------------------------------------------------------------- the AI's part: pictures from a fixed list

