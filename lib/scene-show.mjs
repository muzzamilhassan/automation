// WHAT FILLS THE SCREEN for one beat of the mixed documentary (issue #128,
// 2026-12-05). The owner rejected a video that was only a map: one video now
// changes scene from beat to beat — a real old picture, a drawing, a paper card,
// a chart, a moving clip — while the map stays as a small live picture. The LLM
// only CHOOSES the kind and writes short texts; everything here is checked:
// a number reaches the screen only when a sentence of that same beat says it,
// captions stay captions, and a beat with nothing usable stays a map beat.
// And the owner's rule of 2026-12-06: nothing on the screen stays the same
// longer than two seconds (CHANGE_MS) — the picture itself, not only the captions.
// Pure — no network, no clock.

import { numbersIn, numbersSaid, spokenNumberAt } from './shown-numbers.mjs';
import { labelText, annotationsFor } from './scene-vox.mjs';

export const SHOW_KINDS = ['archive', 'draw', 'paper', 'graphic', 'clip'];
// THE IMAGE DOC look (2026-12-08): no map and no charts. Pictures, paper notes and real
// footage — the owner asked for clips back ("also can vidoe clips") after the first cut.
export const IMAGE_SHOW_KINDS = ['archive', 'draw', 'paper', 'clip'];
export const DRAW_STYLES = ['engraving', 'flat', 'paper'];
// THE IMAGE DOC's drawing styles, in order of preference. The owner pointed at the
// sepia steel engravings at 2:38-2:45 of the first sample ("too much good … better
// to … most all that type of images"), so that is the house style: engraving every
// time, with the flat vector look only as an occasional break. The paper cutout is
// dropped entirely — in the render it read as a school project next to the etchings.
export const IMAGE_DRAW_STYLES = ['engraving', 'engraving', 'engraving', 'flat'];
export const MOTION_LIMIT_MS = 2000; // something visibly changes at least this often
export const CHANGE_MS = 2000; // THE OWNER'S RULE (6 Dec 2026): nothing on the screen stays the same longer than this
export const SHOT_MS = 6000;   // … and about every sixth second that change is a new picture
const TAIL_MS = 200;           // no change this close to the end of a beat: the next panel is already entering
const PICTURES = ['archive', 'draw']; // the beats whose picture changes through `show.shots`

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
    // THE FALLBACK SCENE. When no artwork of that name is found, this beat is DRAWN —
    // and it must be drawn from the beat's own action, not from the artwork's title.
    // Without this, run 48341526634 drew pictures literally titled "Silk bundle in Roman
    // market painting": an illustration of a painting, which is not what is being said.
    const draw = clean(raw.draw, 220);
    if (count(draw) >= 3 && count(draw) <= 22) out.draw = draw;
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
  // THE VOX LAYER: a highlighted label (2-6 words) and up to two annotations that say
  // where to look. Optional — a beat without them still shows its picture.
  const label = labelText(raw.label);
  if (label) out.label = label;
  const ann = annotationsFor({ annotate: raw.annotate });
  if (ann.length) out.annotate = ann;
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

/** A drawing without a chosen style takes the next of the look's styles, in order of the drawings (`styles` = IMAGE_DRAW_STYLES for the image-led look). */
export function rotateDrawStyles(scenes, styles = DRAW_STYLES) {
  let n = 0;
  for (const sc of scenes || []) {
    if (!sc.show || sc.show.kind !== 'draw') continue;
    if (!styles.includes(sc.show.style)) sc.show.style = styles[n % styles.length];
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
 * The changes of a beat that shows pictures — `show.shots`, in ms from the start of the beat.
 * A change every CHANGE_MS; about every SHOT_MS it is a new picture (`pic`: 0 is the first, the
 * others wait in `show.next`), in between the camera jumps closer to another detail of the same
 * picture (`punch` 1, 2, 3).
 */
export function pictureShots(scenes, changeMs = CHANGE_MS, shotMs = SHOT_MS) {
  for (const sc of scenes || []) {
    if (!sc.show || !PICTURES.includes(sc.show.kind)) continue;
    const beat = sc.endMs - sc.startMs;
    if (!(beat > 0)) continue;
    const n = Math.max(1, Math.ceil(beat / shotMs)); // the pictures the beat needs
    const shots = [{ at: 0, pic: 0, punch: 0 }];
    for (let at = changeMs; at < beat - TAIL_MS; at += changeMs) {
      const pic = Math.min(n - 1, Math.floor((at * n) / beat));
      const last = shots[shots.length - 1];
      shots.push(pic > last.pic ? { at, pic, punch: 0 } : { at, pic, punch: (last.punch % 3) + 1 });
    }
    sc.show.shots = shots;
  }
  return scenes;
}

const bare = (w) => String(w ?? '').toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');

/** When the narration of a beat first says a word of `text` (ms from the start of the video) — the renderer's rule; null when it never does. */
export function saidAt(sc, lines, text) {
  const want = String(text ?? '').split(/\s+/).map(bare).filter((w) => w.length >= 3);
  if (!want.length) return null;
  for (const l of lines || []) {
    if (l.startMs < sc.startMs || l.startMs >= sc.endMs || !Array.isArray(l.words)) continue;
    for (const w of l.words) if (want.includes(bare(w.w))) return l.startMs + Number(w.t0);
  }
  return null;
}

// when a box or a bar of a chart arrives: on its spoken word, else one after another (as the renderer does)
const slotOf = (sc, lines, text, i, n) => {
  const said = saidAt(sc, lines, text);
  if (said !== null && said < sc.endMs - 500) return said;
  const step = Math.min(1000, Math.max(350, (sc.endMs - sc.startMs - 1600) / Math.max(1, n - 1 || 1)));
  return sc.startMs + 600 + i * step;
};

/**
 * THE OWNER'S RULE: every beat changes at least every CHANGE_MS — the picture itself, not only
 * the captions. What the story already does are its events (a pin, a route, a new picture, a line
 * of a note, a box of a chart). Wherever two of them are further apart than CHANGE_MS, a change is
 * added to the beat: `scene.moves` (ms from the start of the video). The map then looks somewhere
 * else and back, the light of a paper note moves on to its next line, a chart lights its next box
 * or bar, a still standing in for a clip jumps closer. Real footage never stands still, so it
 * needs nothing. A picture the media step could not get turns its change into a camera jump.
 * `lines` are the timed narration lines: { startMs, words: [{ w, t0, t1 }] }.
 * @returns {{ maxGapMs: number, gaps: Array<{ from: number, to: number }> }} the longest moments without a change once the moves are in
 */
export function restlessMoves(scenes, cues, lines, { totalMs, limitMs = CHANGE_MS } = {}) {
  const events = [];
  const covered = [];
  (scenes || []).forEach((sc, i) => {
    const show = sc.show;
    const kind = show && show.kind;
    const own = [sc.startMs];
    let still = true;
    if (!show) {
      for (const c of cues || []) if (c.scene === i && c.t >= sc.startMs && c.t <= sc.endMs) own.push(c.t);
    } else if (PICTURES.includes(kind) && show.ready && show.ready.file) {
      // the pictures there really are: a change to a picture that is missing becomes a camera jump
      const have = 1 + (Array.isArray(show.next) ? show.next.length : 0);
      let pic = 0;
      let punch = 0;
      for (const s of show.shots || []) {
        if (s.at > 0) {
          if (Math.min(s.pic, have - 1) > pic) { pic = Math.min(s.pic, have - 1); punch = 0; } else punch = (punch % 3) + 1;
          own.push(sc.startMs + s.at);
        }
        s.pic = pic;
        s.punch = punch;
      }
    } else if (kind === 'paper' || PICTURES.includes(kind)) {
      // a note — or a beat whose picture was not found: it shows a note made from its own caption
      const notes = kind === 'paper' ? show.lines || [] : [show.caption].filter(Boolean);
      notes.forEach((_, k) => own.push(sc.startMs + 520 + k * 900));
      if (kind === 'paper' && show.number) own.push(typeof sc.numAt === 'number' ? sc.numAt : sc.startMs + 700);
    } else if (kind === 'graphic') {
      // boxes and bars arrive on their words; a dot keeps travelling along every arrow, but on a phone
      // that is small — so the light also moves from box to box, bar to bar (`moves`)
      (show.steps || []).forEach((s, k, all) => own.push(slotOf(sc, lines, s, k, all.length)));
      (show.bars || []).forEach((b, k, all) => own.push(slotOf(sc, lines, b.label, k, all.length)));
    } else if (kind === 'clip' && show.ready && show.ready.source === 'stock') {
      still = false; // real footage
    }
    const ev = [...new Set(own.filter((t) => Number.isFinite(t) && t >= sc.startMs && t <= sc.endMs))].sort((a, b) => a - b);
    events.push(...ev);
    if (!still) { covered.push([sc.startMs, sc.endMs]); return; }
    const moves = [];
    ev.forEach((t, j) => {
      const next = j + 1 < ev.length ? ev[j + 1] : sc.endMs;
      for (let m = t + limitMs; m < next && m <= sc.endMs - TAIL_MS; m += limitMs) moves.push(m);
    });
    if (moves.length) sc.moves = moves;
  });
  for (const sc of scenes || []) for (const m of sc.moves || []) events.push(m);
  const end = Number.isFinite(totalMs) ? totalMs : ((scenes || []).at(-1)?.endMs ?? 0);
  return stretches(events, covered, end, limitMs);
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
  return stretches(events, covered, end, limitMs);
}

/** The longest moments between the events, with the covered intervals left out. */
function stretches(events, covered, end, limitMs) {
  const ev = [...new Set([...events, end].filter((x) => Number.isFinite(x) && x >= 0 && x <= end))].sort((a, b) => a - b);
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
