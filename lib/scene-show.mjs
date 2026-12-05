// WHAT FILLS THE SCREEN for one beat of the mixed documentary (issue #128,
// 2026-12-05). The owner rejected a video that was only a map: one video now
// changes scene from beat to beat — a real old picture, a drawing, a paper card,
// a chart, a moving clip — while the map stays as a small live picture. The LLM
// only CHOOSES the kind and writes short texts; everything here is checked:
// a number reaches the screen only when a sentence of that same beat says it,
// captions stay captions, and a beat with nothing usable stays a map beat.
// Pure — no network, no clock.

import { numbersIn, numbersSaid, spokenNumberAt } from './shown-numbers.mjs';

export const SHOW_KINDS = ['archive', 'draw', 'paper', 'graphic', 'clip'];
export const DRAW_STYLES = ['engraving', 'flat', 'paper'];
export const MOTION_LIMIT_MS = 2000; // something visibly changes at least this often

const clean = (v, max = 160) => String(v ?? '')
  .replace(/\*/g, '')                       // no two-tone markup inside scene text
  .replace(/^[\s"'“”‘’]+|[\s"'“”‘’]+$/g, '')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, max);
const count = (t) => (t ? t.split(' ').length : 0);

/** The planner's `show` block of one beat, checked and cleaned; null = no usable block. */
export function showOf(raw, sentences = []) {
  if (!raw || typeof raw !== 'object' || !SHOW_KINDS.includes(raw.kind)) return null;
  const said = new Set((sentences || []).flatMap((s) => [...numbersIn(String(s ?? ''))]));
  // a number may be shown only when a sentence of this beat says it (facts first, F7)
  const ok = (t) => !/\d/.test(t) || numbersSaid(t, said);
  const out = { kind: raw.kind };
  const cap = clean(raw.caption, 90);
  if (cap && count(cap) <= 9) out.caption = cap;
  if (raw.kind === 'archive') {
    const find = clean(raw.find, 80);
    if (count(find) < 2 || count(find) > 8) return null;
    out.find = find;
    if (raw.want === 'place' || raw.want === 'art') out.want = raw.want;
  } else if (raw.kind === 'draw') {
    const draw = clean(raw.draw, 220);
    if (count(draw) < 3 || count(draw) > 22) return null;
    out.draw = draw;
    if (DRAW_STYLES.includes(raw.style)) out.style = raw.style;
  } else if (raw.kind === 'paper') {
    const title = clean(raw.title, 60);
    if (title) out.title = title;
    out.lines = (Array.isArray(raw.lines) ? raw.lines : [])
      .map((l) => clean(l, 80))
      .filter((l) => l && count(l) <= 10 && ok(l))
      .slice(0, 3);
    const number = clean(raw.number, 40);
    if (/\d/.test(number) && count(number) <= 4 && ok(number)) out.number = number;
    if (!out.title && !out.lines.length && !out.number) return null;
  } else if (raw.kind === 'graphic') {
    const steps = (Array.isArray(raw.steps) ? raw.steps : [])
      .map((s) => clean(s, 40))
      .filter((s) => s && count(s) <= 4 && ok(s))
      .slice(0, 4);
    const bars = (Array.isArray(raw.bars) ? raw.bars : [])
      .map((b) => (b && typeof b === 'object' ? { label: clean(b.label, 30), value: Number(b.value), unit: clean(b.unit, 12) } : null))
      .filter((b) => b && b.label && count(b.label) <= 3 && ok(b.label) && Number.isFinite(b.value) && (b.value === 0 || said.has(b.value)))
      .slice(0, 3);
    if (bars.length >= 2) out.bars = bars;
    else if (steps.length >= 2) out.steps = steps;
    else return null; // one step or one bar shows nothing
  } else if (raw.kind === 'clip') {
    const find = clean(raw.find, 60);
    if (count(find) < 1 || count(find) > 4) return null;
    out.find = find;
  }
  return out;
}

/** First beat of three in a row that show the same non-map kind, else -1 (a map beat breaks a run). */
export function sameKindRun(scenes) {
  const kind = (i) => scenes[i] && scenes[i].show && scenes[i].show.kind;
  for (let i = 2; i < (scenes || []).length; i++) {
    if (kind(i) && kind(i) === kind(i - 1) && kind(i) === kind(i - 2)) return i - 2;
  }
  return -1;
}

/** A drawing without a chosen style takes the next of the three, in order of the drawings. */
export function rotateDrawStyles(scenes) {
  let n = 0;
  for (const sc of scenes || []) {
    if (!sc.show || sc.show.kind !== 'draw') continue;
    if (!DRAW_STYLES.includes(sc.show.style)) sc.show.style = DRAW_STYLES[n % DRAW_STYLES.length];
    n++;
  }
  return scenes;
}

/** The beats whose scene needs a fetched picture or clip, as scene indexes. */
export function mediaNeeds(scenes) {
  return (scenes || []).map((sc, i) => (sc.show && ['archive', 'draw', 'clip'].includes(sc.show.kind) ? i : -1)).filter((i) => i >= 0);
}

/** What a beat shows when its picture could not be found or made: a paper card from the beat's own words. */
export function fallbackCard(scene, title = '') {
  const cap = scene && scene.show && scene.show.caption ? scene.show.caption : '';
  const own = clean(title, 80);
  return { title: own || cap || 'The story so far', caption: cap === own ? '' : cap };
}

/**
 * When the number of every paper note is first SAID (`numAt`, ms from the start of the
 * video; null when the timed words do not show it). The note pops its number in and counts
 * up from that word — never a "0" long before the narration reaches it.
 * `lines` are the timed narration lines: { startMs, words: [{ w, t0, t1 }] }.
 */
export function spokenNumbers(scenes, lines) {
  for (const sc of scenes || []) {
    if (!sc.show || !sc.show.number) continue;
    // "2 million" is said as two million, "4,000 miles" as four thousand
    const said = [...numbersIn(String(sc.show.number))];
    const words = (lines || [])
      .filter((l) => l.startMs >= sc.startMs && l.startMs < sc.endMs && Array.isArray(l.words))
      .flatMap((l) => l.words.map((w) => ({ w: w.w, t: l.startMs + w.t0 })));
    sc.numAt = said.length ? spokenNumberAt(words, Math.max(...said)) : null;
  }
  return scenes;
}

/**
 * The longest stretch in which nothing visibly changes. Events: the start of every
 * spoken word (the caption pops it in), every cue, the start of a beat and the first
 * steps of a scene's entrance. A picture, paper card, chart or clip keeps moving by
 * itself once it has entered, so its time counts as covered.
 * @returns {{ maxGapMs: number, gaps: Array<{ from: number, to: number }> }} gaps longer than `limitMs`
 */
export function motionGaps({ scenes, cues, lines, totalMs, limitMs = MOTION_LIMIT_MS }) {
  const events = [];
  for (const l of lines || []) for (const w of l.words || []) events.push((l.startMs || 0) + w.t0);
  for (const c of cues || []) events.push(c.t);
  const covered = [];
  for (const s of scenes || []) {
    events.push(s.startMs);
    if (s.show && s.show.kind) {
      events.push(s.startMs + 300, s.startMs + 600);
      covered.push([s.startMs + 600, s.endMs]);
    }
  }
  const end = Number.isFinite(totalMs) ? totalMs : ((scenes || []).at(-1)?.endMs ?? 0);
  events.push(end);
  const ev = [...new Set(events.filter((x) => Number.isFinite(x) && x >= 0 && x <= end))].sort((a, b) => a - b);
  const gaps = [];
  let max = 0;
  for (let i = 0; i + 1 < ev.length; i++) {
    let from = ev[i];
    const to = ev[i + 1];
    // cut the stretch at every covered interval: what remains is still screen
    for (const [c0, c1] of covered) {
      if (c1 <= from || c0 >= to) continue;
      if (c0 > from) { max = Math.max(max, c0 - from); if (c0 - from > limitMs) gaps.push({ from, to: c0 }); }
      from = Math.max(from, c1);
    }
    if (to > from) {
      max = Math.max(max, to - from);
      if (to - from > limitMs) gaps.push({ from, to });
    }
  }
  return { maxGapMs: Math.round(max), gaps };
}
