// Timing, wording and text-fit rules of the three motion scenes (fanout, bypass, trend) — shared by the renderer
// (motion-scenes.tsx), the planner's facts check (lib/editorial-plan.mjs) and tests/motion-scenes.test.mjs.
// Spec: docs/superpowers/specs/2026-12-25-gsap-motion-scenes.md (G6, G8, G10). All times are seconds from the cut.
import { cueTimesAnyOrder, heardAt, keysOf, norm, same, spokenPieces } from "./cue-times.mjs";

// ---------------------------------------------------------------- what the narration must say (G6)

const FALL = /\b(fall(s|ing|en)?|fell|dip(s|ped|ping)?|drop(s|ped|ping)?|declin(e|es|ed|ing)|crash(es|ed|ing)?|slump(s|ed|ing)?|sink(s|ing)?|sank|plung(e|es|ed|ing)|slid(e|es|ing)?|tumbl(e|es|ed|ing)|decreas(e|es|ed|ing)|shrink(s|ing)?|shrank|collaps(e|es|ed|ing)|weaken(s|ed|ing)?|lower|los(e|es|t|ing) (value|ground|money)|(go|goes|going|went|is|are|was|were|moves?|moved) down)\b/i;
const RISE = /\b(ris(e|es|en|ing)|rose|climb(s|ed|ing)?|gain(s|ed|ing)?|grow(s|n|ing|th)?|grew|lift(s|ed|ing)?|jump(s|ed|ing)?|soar(s|ed|ing)?|surg(e|es|ed|ing)|recover(s|ed|ing|y)?|rebound(s|ed|ing)?|rall(y|ies|ied|ying)|increas(e|es|ed|ing)|higher|improv(e|es|ed|ing)|doubl(e|es|ed|ing)|tripl(e|es|ed|ing)|bounc(e|es|ed|ing)|boost(s|ed|ing)?|(go|goes|going|went|is|are|was|were|moves?|moved|back) up)\b/i;
const PASSED_OVER = /\b(bypass(es|ed|ing)?|skip(s|ped|ping)?|miss(es|ed|ing)?|avoid(s|ed|ing)?|ignor(e|es|ed|ing)|exclud(e|es|ed|ing)|without|instead|rather than|never|nothing|none|not|no|left out|leav(e|es|ing) out|cut out|(go|goes|going|went|flows?|pass|passes|runs?|routed) (right |straight )?(around|past|over))\b|n['’]t\b/i;
const BEND_WORDS = /^(bypass|skip|miss|avoid|ignor|exclud|without|instead|never|around|past)/;

/** "did not rise" says no rise: the word after a "not" is not evidence. */
const affirmed = (line) => String(line || "").replace(/(\b(?:not|never)|n['’]t)\s+\S+/gi, "$1");
export const saysFall = (line) => FALL.test(affirmed(line));
export const saysRise = (line) => RISE.test(affirmed(line));
export const saysPassedOver = (line) => PASSED_OVER.test(String(line || ""));

// something moving, then a list of the places it goes: "circulates through A, B, and C"
const MOVES_TO_LIST = /\b(circulat|flow|go(es)?\b|went|spread|split|stream|pour|fund|pay|paid|sen[dt]|mov|travel|reach|feed|fed|divid|distribut)\w*\b[^.!?]*\b(to|into|through|across|between|among|toward|towards)\b[^.!?]*,[^.!?]*\b(and|or)\b/i;
const CLEAR_BYPASS = /\b(bypass(es|ed|ing)?|skip(s|ped|ping)?|never reach(es|ed)?|(go|goes|going|went|flows?|pass|passes|runs?|routed) (right |straight )?(around|past|over))\b/i;
/** The motion type a scene's narration clearly matches, or null — a hint for the planner, never a decision. */
export function motionFit(line) {
  if (CLEAR_BYPASS.test(String(line || ""))) return "bypass";
  if (saysFall(line) && saysRise(line)) return "trend";
  return MOVES_TO_LIST.test(affirmed(line)) ? "fanout" : null;
}

/** Does `spoken` contain a content word of this label? (a label of only short words is not checked) */
export function labelSaid(text, spoken) {
  const keys = keysOf(text);
  if (!keys.length) return true;
  const ws = String(spoken || "").split(/[\s—–-]+/).map(norm).filter(Boolean);
  return keys.some((q) => ws.some((k) => same(k, q)));
}

// ---------------------------------------------------------------- when things happen (G8)

export const START = 0.4; // the first card is there with the cut, like a flow's

/** The first time (s) from `from` up to `until` that a content word of `text` is heard, or null. */
function heardBetween(words, text, from, until = Infinity) {
  const keys = keysOf(text);
  const hit = spokenPieces(words).find((w) => w.t >= from && w.t < until && keys.some((q) => same(w.k, q)));
  return hit ? hit.t : null;
}

/**
 * Items whose labels share a word ("Hedge funds", "Mutual funds"): the shared word names neither, so it is not a cue
 * for either. An item with its own `cue`, or with no word of its own, is left as it is.
 */
export function distinct(items) {
  const list = items || [];
  const keys = list.map((it) => keysOf(it?.text));
  return list.map((it, i) => {
    if (!it || it.cue) return it;
    const own = keys[i].filter((k) => !keys.some((o, j) => j !== i && o.some((q) => same(k, q))));
    return own.length ? { ...it, text: own.join(" ") } : it;
  });
}

/** fanout: each target on its spoken word; its money leaves 0.8 s earlier, so it arrives as the word is said. */
export function fanoutTimes(words, s) {
  const targets = cueTimesAnyOrder(words, distinct(s.targets), 1.2, 0.7);
  return { origin: START, targets, leave: targets.map((t) => Math.max(START + 0.15, t - 0.8)) };
}

/**
 * bypass: a straight route is drawn from the origin into the skipped card; on the word that says so ("bypasses",
 * "skips", "never") it bends over that card, which then fades. The return loop draws on its own word; it starts at the
 * target card, so that card is solid by then even when its own word comes later.
 */
export function bypassTimes(words, s) {
  const draw = START + 0.1, drawDur = 0.9;
  const [, skip, goal] = distinct([s.origin, s.skipped, s.target]);
  const own = heardAt(words, skip);
  const verb = spokenPieces(words).find((w) => BEND_WORDS.test(w.k));
  const bend = Math.max(draw + drawDur + 0.2, verb ? verb.t : own !== null ? own + 0.6 : 2);
  const skipped = Math.max(START, Math.min(own ?? Infinity, bend - 0.6));
  const dim = Math.max(bend + 0.9, (own ?? 0) + 0.8);
  const note = s.skipped?.note ? Math.max(heardBetween(words, s.skipped.note, 0) ?? 0, dim + 0.1) : null;
  const flow = bend + 0.7;
  const named = Math.max(heardAt(words, goal) ?? bend + 1.6, START);
  const back = s.back ? Math.max(heardAt(words, s.back) ?? named + 0.6, flow + 0.6) : null;
  const target = Math.min(named, back === null ? Infinity : back - 0.3);
  return { origin: START, draw, drawDur, bend, skipped, dim, flow, target, ...(note !== null ? { note } : {}), ...(back !== null ? { back } : {}) };
}

/** trend: per line — card, dip, "low" label, rise, "end" label; each label on its word, never before its line is there. */
export function trendTimes(words, s) {
  const lines = s.lines || [];
  const at = cueTimesAnyOrder(words, distinct(lines), 0.5, 2.5).map((t) => Math.max(t, 0.5));
  return lines.map((L, i) => {
    const next = Math.min(...at.filter((t) => t > at[i]), Infinity); // a word said about the other line is not this line's
    const dips = L.shape === "dip-rise";
    const dip = at[i] + 0.1, dipDur = dips ? 1.1 : 0;
    const ready = dip + dipDur + (dips ? 0.3 : 0);
    const said = L.end ? heardBetween(words, L.end, at[i], next) : null;
    const rise = said === null ? ready : Math.max(ready, Math.min(said - 1.2, ready + 2));
    const riseDur = 1.5;
    const low = Math.min(rise, Math.max(dip + dipDur, (L.low && heardBetween(words, L.low, at[i], next)) || 0));
    return { at: at[i], dip, dipDur, low, rise, riseDur, end: Math.max(said ?? 0, rise + riseDur * 0.75) };
  });
}

// ---------------------------------------------------------------- labels that fit (G10)

export const CHAR_W = 0.66; // average Montserrat ExtraBold character width in ems, a little generous

/** A label on 1–2 lines and the font size that keeps it inside `width` px (never above `base`). */
export function wrapFit(text, width, base, maxLines = 2) {
  const s = String(text || "").trim();
  let lines = [s];
  if (maxLines > 1 && s.length * base * CHAR_W > width && s.includes(" ")) {
    let best = s.length;
    for (let i = s.indexOf(" "); i >= 0; i = s.indexOf(" ", i + 1)) {
      const len = Math.max(i, s.length - i - 1);
      if (len < best) { best = len; lines = [s.slice(0, i), s.slice(i + 1)]; }
    }
  }
  const longest = Math.max(1, ...lines.map((l) => l.length));
  return { lines, size: Math.min(base, Math.floor((width / (longest * CHAR_W)) * 10) / 10) };
}
