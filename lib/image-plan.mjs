// THE IMAGE DOC PLANNER (2026-12-08) — the owner's answer to the Living Map look:
//
//   "dont' add map or impove map things ... the images you added timestemp 2:38 to
//    2:45 are too much goo if that time of images so will be better to and full
//    temple most all thta type of images"
//
// Same contract as lib/map-plan.mjs (and the same live script brain behind `call`):
// the approved sentences are split HERE, the LLM only chooses where its SHORT BEATS
// start and end, each beat's short headline (one *accent* word) and its `show`
// block. The difference is one rule that is absolute:
//
//   THERE IS NO MAP BEAT. Every beat must show something — a real old picture, an
//   AI drawing, or a cream paper note. A beat that names no picture is sent back to
//   the planner, and a beat that still has nothing merges into its neighbour.
//
// The map-specific machinery of map-plan.mjs (place ids, cues, years, camera keys,
// the gazetteer) is deliberately NOT used here: nothing on screen is a map, so none
// of it can be asked for, drawn or checked. `injectYears`, `repairMapScenes`,
// `repairKindRuns` and `repairHeadlines` are reused verbatim from map-plan.mjs —
// they are pure, they only repair what is safe and they never invent.
import { validatePlan } from './diagram-cues.mjs';
import { groundScene, numbersIn } from './shown-numbers.mjs';
import { showOf, rotateDrawStyles, IMAGE_SHOW_KINDS, IMAGE_DRAW_STYLES } from './scene-show.mjs';
import { dedupeLabels } from './scene-vox.mjs';
import { injectYears, repairMapScenes, repairHeadlines, mapSceneErrors } from './map-plan.mjs';

// how many minutes without an answer one chapter waits out before it gives up (the free tiers' 429s)
const MAX_BLANKS = 4;

/** The kinds this look can show. Anything else (a map, a chart, a clip) is refused. */
export const IMAGE_KINDS = IMAGE_SHOW_KINDS;

/**
 * One chapter's prompt. No map, no places, no cues — the whole instruction is
 * "split the sentences, write a headline, say what fills the screen". `used`
 * names the kinds and drawing styles the video has already spent, so one film
 * keeps varying; `errors` is what the last attempt got wrong.
 */
export function imageChapterPrompt(sk, { index = 0, total = 1, brand = '', niche = '', errors = [], used = '', stylesUsed = [] } = {}) {
  const n = sk.sentences.length;
  const shown = sk.sentences.map((s, k) => `${k + 1}. ${s}`).join('\n');
  const again = errors.length ? `\nThe last answer had these problems — fix every one:\n${errors.map((e) => `- ${e}`).join('\n')}\n` : '';
  const styleHint = stylesUsed.length
    ? `The house style is "engraving" (a sepia 19th-century steel etching). Write most drawings in it; "flat" is only an occasional break. Never ask for "paper".`
    : 'The house style is "engraving" (a sepia 19th-century steel etching) — use it for almost every drawing. "flat" is an occasional break; never "paper".';
  return `You design the PICTURES for ONE chapter of a documentary history video for "${brand}" (niche: ${niche}).
The narration is FIXED and approved — never rewrite it.

This film has NO MAP ANYWHERE. Nothing is ever shown on a map. Every beat of every chapter fills the whole screen with ONE picture, or with a cream paper note. That is the entire visual system.

Chapter ${index + 1} of ${total}: "${sk.title}"
Narration sentences:
${shown}
${again}
Rules:
- Split sentences 1-${n} into SHORT beats of ONE or TWO consecutive sentences ("from","to" inclusive) — two only when they tell one thought — covering 1..${n} exactly once, in order. Aim for ${Math.max(6, Math.min(12, Math.round(n * 1.6)))} beats for this chapter: a beat is on screen about 4-8 seconds, and the picture must change every two seconds, so more beats is better.
- Each beat: a headline of 3-6 words with exactly one *accent* word, written as a clean chapter heading in natural English — a complete phrase with the right plurals and verb forms, only the first word and real names capitalised, no apostrophes (a real name that has one keeps it, like Chang’an). Keep the small words natural English needs (a, an, the, of). Good: "The *silk* reaches Rome", "Rome *craves* silk", "Birth of *quarantine*". Bad: "The *horses* discovery", "Silk *Origins* in China".
- EVERY beat must have a "show". A beat without one is rejected. There is no map fallback.
- THE ONE RULE THAT MATTERS MOST: the picture must show WHAT THE SENTENCES OF THAT BEAT ARE SAYING — the same person, the same object, the same place, the same action. The owner rejected an earlier cut because "the images are 0% relevant to the words carried at that time". If the sentence says "the emperor sent an envoy", do not show a map, a coin or a landscape: show the envoy leaving, or the emperor. If two sentences of one beat are about different things, split them into two beats.
- Choose the show that a real documentary would cut to:
  {"kind":"archive","find":"<the exact name an encyclopedia uses for a famous artwork, painting, engraving, person, building or object, 2-6 words: "Triumph of Death Bruegel", "Plague doctor", "Great Wall of China">","draw":"<ALWAYS give this too: the same beat's action as one filmable scene, 4-16 words — who, where, what is happening. Used when no artwork of that name is found, so it must show the sentence, not the artwork's title>","want":"art","caption":"<up to 7 words, true to the narration>","label":"<optional: 2-6 ALL-CAPS words, the one thing to remember>","annotate":[{"kind":"arrow|circle|pin|underline|bracket","x":0.0-1.0,"y":0.0-1.0,"x2":0.0-1.0,"y2":0.0-1.0,"text":"<optional short note>"}]} → a real old painting or engraving. Use this FIRST whenever a real artwork of the thing exists: it is the most convincing picture on screen. The picture is looked up BY NAME and then CHECKED against your sentences — a file that does not share a word with what is being said is thrown away, and "draw" is used instead, so name the thing the sentence is about, not a nearby idea. Never ask for a photograph of a place as it looks today. Never a map.
  {"kind":"draw","draw":"<one concrete, filmable scene, 4-16 words — who, where, what is happening, and the century>","style":"engraving|flat","caption":"<up to 7 words>","label":"<optional: 2-6 ALL-CAPS words>","annotate":[…]} → a made illustration. THIS IS THE SAFEST CHOICE whenever the sentence is about people doing something, because the picture is made from your words. Write the scene as a literal shot list of that sentence: the same actors, the same object, the same action.
  {"kind":"paper","title":"<up to 5 words>","lines":["<up to 8 words>","<up to 8 words>"],"number":"<a number with its unit, exactly as a sentence says it>","label":"<optional: 2-6 ALL-CAPS words>"} → a cream paper note for a figure, a list, or a turn in the argument. Use it sparingly: at most one in three beats.
- ANNOTATE the detail the narration names. x/y are a share of the picture, 0 = left/top, 1 = right/bottom. An arrow runs from (x,y) to (x2,y2); a circle sits at (x,y) with radius r; a pin marks one point. Use at most two, and only when they point at something real in that picture (a face, a number, a building, a route). This is what makes the frame read as evidence rather than decoration.
- THE LABEL is the one thing worth remembering from the sentence — two to six words, no full stop: "SILK IS MONEY", "TEN YEARS", "NOBODY WALKED IT". It is drawn in heavy uppercase on a highlight block. Leave it out when the caption already says it.
- A number may appear only when a sentence of that beat says it. Never invent a number.
- Do not use a map or a chart. They do not exist in this film.
- A "clip" is allowed when the sentence is about a PLACE, a landscape or a moving thing (a river, a desert, a road, a workshop, weather, animals): {"kind":"clip","find":"<1-4 words: what the footage must show>","caption":"<up to 7 words>"}. Real footage is the most alive thing on screen — use it where it fits, and never for a person or an event that footage cannot exist of.
${styleHint}

Reply with the raw JSON object ONLY:
{"beats":[{"from":1,"to":2,"title":"The *silk* reaches Rome","show":{"kind":"archive","find":"Silk Road caravan painting","want":"art","caption":"Caravans on the road"}}]}`;
}

/**
 * A chapter's beats → scenes. Returns { scenes, errors }; a range error fails the
 * attempt. The ONE difference from assembleMapChapter: a beat with no usable
 * `show` is an ERROR (it would be a map beat, which does not exist here), except a
 * paper note, which is always available from the beat's own words.
 */
export function assembleImageChapter(sk, raw, { chapter = 1 } = {}) {
  const n = sk.sentences.length;
  const beats = raw && Array.isArray(raw.beats) ? raw.beats : [];
  const errors = [];
  let expect = 1;
  const scenes = [];
  beats.forEach((b, bi) => {
    const from = Number(b && b.from), to = Number(b && b.to);
    if (!Number.isInteger(from) || !Number.isInteger(to) || from !== expect || to < from || to > n) {
      errors.push(`beat ${bi + 1}: from/to must be consecutive integer sentence numbers continuing at ${expect} (got ${b && b.from}-${b && b.to})`);
      return;
    }
    expect = to + 1;
    const byN = new Map((Array.isArray(b.lines) ? b.lines : []).map((l) => [Number(l && l.n), l]));
    const says = sk.sentences.slice(from - 1, to);
    const show = showOf(b.show, says);
    if (!show) {
      errors.push(`beat ${bi + 1} has no usable show — this film has no map, so every beat needs an archive picture, a drawing or a paper note`);
      return;
    }
    // this look shows old artwork only: a photograph of today's spot is never on screen
    if (show.kind === 'archive') show.want = 'art';
    scenes.push({
      title: String(b.title || sk.title).slice(0, 60),
      ...(scenes.length === 0 ? { badge: String(chapter).padStart(2, '0') } : {}),
      module: chapter,
      places: [],
      nodes: [], edges: [], widgets: [],
      show,
      lines: says.map((say, k) => {
        const l = byN.get(from + k) || {};
        return {
          say,
          ...(Number.isFinite(+l.pauseMs) && +l.pauseMs >= 0 && +l.pauseMs <= 5000 && l.pauseMs !== undefined ? { pauseMs: +l.pauseMs } : {}),
          cues: [],
        };
      }),
    });
  });
  if (!beats.length) errors.push('no beats returned');
  else if (!errors.length && expect !== n + 1) errors.push(`beats cover sentences 1-${expect - 1} but the chapter has ${n} — cover every sentence once`);
  return { scenes, errors };
}

/** The checks for this look: no map beat can survive them, and the headline rules are map-plan's. */
export function imageSceneErrors(scenes) {
  const errs = [];
  scenes.forEach((sc, i) => {
    const B = `beat ${i + 1}`;
    if (!sc.show || !sc.show.kind) errs.push(`${B} has no show — this film has no map, so every beat must show a picture or a paper note`);
    else if (!IMAGE_KINDS.includes(sc.show.kind)) errs.push(`${B} shows "${sc.show.kind}", which does not exist in this film (only ${IMAGE_KINDS.join(', ')})`);
  });
  // the headline rules are map-plan's; the "three of the same kind in a row" rule is NOT.
  // That rule exists so a map look keeps varying between pictures, charts and notes. Here
  // every beat is a picture by design — "most all thta type of images" — so three pictures
  // in a row is the goal, not a fault. (It also has no repair in this look: repairKindRuns
  // only works by turning a beat back into a MAP beat, which does not exist here. Run
  // 48238883286 failed four attempts on exactly that, and never rendered.)
  errs.push(...mapSceneErrors(scenes, { candidates: false, sameKind: false }));
  return errs;
}

/**
 * Plan the whole film. Same loop as planMap: a bad answer costs one attempt, a
 * minute with no answer costs none (the free tiers' 429s), and a chapter that
 * cannot be fixed throws so the caller can fall back.
 */
export async function planImageDoc(skeleton, { call, brand = '', niche = '', attempts = 4, log = () => {}, sceneGapMs = 0, outageWaitMs = 0, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const scenes = [];
  const narration = skeleton.flatMap((x) => [x.title, ...x.sentences]).join(' ');
  const stylesUsed = [];
  for (let i = 0; i < skeleton.length; i++) {
    const sk = skeleton[i];
    if (i > 0 && sceneGapMs) await sleep(sceneGapMs);
    const kinds = {};
    for (const sc of scenes) { const k = sc.show ? sc.show.kind : 'none'; kinds[k] = (kinds[k] || 0) + 1; }
    const unused = [...IMAGE_KINDS].filter((k) => !kinds[k]);
    const used = i === 0 ? '' : `${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', ')} — not used yet: ${unused.join(', ') || 'none'}`;
    let errors = [];
    let ok = null;
    for (let a = 1, blanks = 0; a <= attempts && !ok;) {
      let raw = null;
      try { raw = await call(imageChapterPrompt(sk, { index: i, total: skeleton.length, brand, niche, errors, used, stylesUsed })); } catch { raw = null; }
      if (!raw) {
        errors = ['no usable JSON returned'];
        if (blanks >= MAX_BLANKS) break;
        blanks++;
        if (outageWaitMs) { log(`[images] chapter ${i + 1}: no provider answered — waiting ${Math.round((outageWaitMs * blanks) / 1000)}s`); await sleep(outageWaitMs * blanks); }
        continue;
      }
      a++;
      const built = assembleImageChapter(sk, raw, { chapter: i + 1 });
      if (built.errors.length) { errors = built.errors; log(`[images] chapter ${i + 1} attempt ${a - 1}: ${errors[0]}`); continue; }
      // facts first (F7): a number on screen must be in the narration. No cues exist
      // here, so the year injection is a no-op that keeps the scenes shape stable.
      const grounded = built.scenes.map((sc) => groundScene(sc, narration).scene);
      const withYears = injectYears(grounded);
      // repair what is safe, never invent. `repairKindRuns` is deliberately NOT used: it
      // breaks a run of the same kind by turning a beat back into a map beat, and there is
      // no map here — it would only delete the picture and fail the "no show" check.
      const fixed = repairHeadlines(repairMapScenes(withYears.scenes));
      errors = imageSceneErrors(fixed);
      if (!errors.length) {
        ok = fixed;
      } else log(`[images] chapter ${i + 1} attempt ${a - 1}: ${errors.length} problem(s) — ${errors[0]}`);
    }
    if (!ok) throw new Error(`chapter ${i + 1} ("${sk.title}") failed after ${attempts} attempts: ${errors.slice(0, 3).join('; ')}`);
    // the look's house style is the sepia engraving (the owner's 2:38-2:45 reference)
    rotateDrawStyles(ok, IMAGE_DRAW_STYLES);
    for (const sc of ok) if (sc.show && sc.show.kind === 'draw' && sc.show.style) stylesUsed.push(sc.show.style);
    log(`[images] chapter ${i + 1}: ${ok.map((sc) => (sc.show ? sc.show.kind : 'none')).join(', ')}`);
    scenes.push(...ok);
  }
  // A label never repeats within three beats (run 48341526634 held "WEB OF TRAILS" over
  // five in a row, which reads as a stuck label). Cheap, deterministic, no re-ask.
  const dropped = dedupeLabels(scenes);
  if (dropped) log(`[images] dropped ${dropped} repeated label(s)`);
  return { scenes };
}
