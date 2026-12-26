// M1 — the storyboard envelope (SceneSpec v1), shadow only.
// Spec docs/superpowers/specs/2026-12-23-m1-storyboard-envelope.md; plan
// docs/research/script-to-visual-storytelling-engine.md §7.3, §13.3.
//
// One record per scene the renderer draws, for every look, beside today's props:
// what is said (narration, line indices), when (whole ms on the episode timeline),
// what is drawn (the family's own scene object, untouched, in visual.payload) and
// from which asset. The adapters rebuild today's props from it byte for byte, so a
// later milestone can make the storyboard the source of the props without a
// renderer change. M1 fills only what is known honestly at render time: purpose,
// subject, evidence links and QC stay null until the milestones that compute them.
//
// Nothing here calls a model, the network or the database, and nothing here
// knows any channel. shadowStoryboard never throws: the render never depends on it.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { validatePlan } from './cxb-plan.mjs';
import { buildStorybookDoc } from './doc-storybook.mjs';

export const STORYBOARD_VERSION = 1;
export const FAMILIES = ['editorial-deck', 'storybook'];
export const SECTIONS = ['hook', 'body', 'outro'];
/** §13.3: one hook_* per technique of §6.7, then the story roles. */
export const PURPOSES = [
  'hook_contradiction', 'hook_mystery', 'hook_unexpected_fact', 'hook_relatable', 'hook_transformation', 'hook_question',
  'hook_story', 'hook_emotion',
  'setup', 'explain', 'evidence', 'example', 'data', 'payoff', 'transition', 'recap', 'callback', 'outro',
];
/** §7.4: what a scene shows. */
export const VISUAL_KINDS = ['diagram', 'data_viz', 'text_card', 'map', 'authentic_capture', 'archival', 'stock_video', 'stock_photo', 'ai_image_illustrative', 'ai_video_illustrative'];

const QC_KEYS = ['gates', 'text_match', 'judge', 'novelty', 'score', 'decision'];
const sceneId = (i) => `S${String(i + 1).padStart(2, '0')}`;
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const isInt = (v) => Number.isInteger(v);
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const qcEmpty = (fallbackUsed) => ({ ...Object.fromEntries(QC_KEYS.map((k) => [k, null])), fallback_used: fallbackUsed || null });
const noEvidence = () => ({ fact_ids: [], requires_authentic: false, ai_allowed: false });

// ---------------------------------------------------------------- the validator (house style: cxb-plan validatePlan)

/** SB1: every problem with a storyboard, as plain messages. Empty = valid. Never throws. */
export function validateStoryboard(sb) {
  const out = [];
  try {
    if (!isObj(sb)) return ['the storyboard is not an object'];
    if (sb.version !== STORYBOARD_VERSION) out.push(`version must be ${STORYBOARD_VERSION}, got ${JSON.stringify(sb.version) ?? 'nothing'}`);
    if (!FAMILIES.includes(sb.family)) out.push(`unknown family "${sb.family}" — use one of ${FAMILIES.join(', ')}`);
    if (!Array.isArray(sb.scenes) || !sb.scenes.length) { out.push('the storyboard has no scenes'); return out; }
    if (sb.family === 'editorial-deck' && !(isObj(sb.render) && Array.isArray(sb.render.lines))) out.push('render.lines is missing');
    const nLines = sb.family === 'editorial-deck' && isObj(sb.render) && Array.isArray(sb.render.lines) ? sb.render.lines.length : Infinity;
    sb.scenes.forEach((s, i) => {
      const at = sceneId(i);
      try {
        sceneProblems(s, i, sb, nLines).forEach((p) => out.push(`${at}: ${p}`));
      } catch (e) {
        out.push(`${at}: could not be checked (${String((e && e.message) || e).slice(0, 80)})`);
      }
    });
  } catch (e) {
    out.push(`the storyboard could not be checked (${String((e && e.message) || e).slice(0, 80)})`);
  }
  return out;
}

function sceneProblems(s, i, sb, nLines) {
  const errs = [];
  if (!isObj(s)) return ['the scene is not an object'];
  if (s.id !== sceneId(i)) errs.push(`id is ${JSON.stringify(s.id)}, expected ${sceneId(i)}`);
  if (s.family !== sb.family) errs.push(`family "${s.family}" differs from the storyboard's "${sb.family}"`);
  if (s.chapter !== null && !(isInt(s.chapter) && s.chapter >= 0)) errs.push('chapter must be a whole number ≥ 0');
  if (!SECTIONS.includes(s.section)) errs.push(`section "${s.section}" is not one of ${SECTIONS.join(', ')}`);
  if (!Array.isArray(s.lines) || s.lines.some((n) => !isInt(n) || n < 0 || n >= nLines)) errs.push('lines must be voiced line numbers (whole numbers ≥ 0)');
  if (typeof s.narration !== 'string') errs.push('narration must be a string');
  if (s.purpose !== null && !PURPOSES.includes(s.purpose)) errs.push(`purpose "${s.purpose}" is not in the plan's list`);
  // what is drawn
  const v = s.visual;
  if (!isObj(v)) errs.push('visual is missing');
  else {
    if (!VISUAL_KINDS.includes(v.kind)) errs.push(`visual.kind "${v.kind}" is not one of ${VISUAL_KINDS.join(', ')}`);
    if (!Array.isArray(v.fallback_kinds) || v.fallback_kinds.some((k) => !VISUAL_KINDS.includes(k))) errs.push('visual.fallback_kinds must list known kinds');
    if (typeof v.scene_type !== 'string' || !v.scene_type) errs.push('visual.scene_type is missing');
    if (!isObj(v.payload)) errs.push('visual.payload (the renderer\'s scene) is missing');
    else if (sb.family === 'editorial-deck') validatePlan({ scenes: [v.payload] }).errors.forEach((e) => errs.push(`payload: ${e}`));
    else if (sb.family === 'storybook' && v.payload.i !== i) errs.push(`payload.i is ${JSON.stringify(v.payload.i)}, expected ${i}`);
  }
  if (s.onscreen_text !== null && !(isObj(s.onscreen_text) && typeof s.onscreen_text.text === 'string' && typeof s.onscreen_text.role === 'string')) errs.push('onscreen_text must be null or { text, at_word, role }');
  if (!Array.isArray(s.cues) || s.cues.some((c) => !isObj(c) || typeof c.on !== 'string' || !c.on || typeof c.do !== 'string' || !c.do)) errs.push('every cue needs "on" (a spoken word) and "do"');
  if (s.transition !== null && !(isObj(s.transition) && typeof s.transition.in === 'string' && Number.isFinite(s.transition.ms))) errs.push('transition must be null or { in, ms }');
  // when
  const t = s.timing;
  if (!isObj(t)) errs.push('timing is missing');
  else {
    if (!isInt(t.start_ms) || t.start_ms < 0) errs.push('timing.start_ms must be whole milliseconds ≥ 0');
    if (!isInt(t.end_ms)) errs.push('timing.end_ms must be whole milliseconds');
    else if (isInt(t.start_ms) && t.end_ms < t.start_ms) errs.push('timing.end_ms is before its start');
    const prev = i > 0 && isObj(sb.scenes[i - 1]) && isObj(sb.scenes[i - 1].timing) ? sb.scenes[i - 1].timing : null;
    if (prev && isInt(prev.start_ms) && isInt(t.start_ms) && t.start_ms < prev.start_ms) errs.push('starts before the previous scene');
    const next = isObj(sb.scenes[i + 1]) && isObj(sb.scenes[i + 1].timing) ? sb.scenes[i + 1].timing : null;
    // both families lay scenes end to end: a gap is a blank screen, an overlap a cut-off scene
    if (next && isInt(next.start_ms) && isInt(t.end_ms) && next.start_ms !== t.end_ms) errs.push(`ends at ${t.end_ms} ms but ${sceneId(i + 1)} starts at ${next.start_ms} ms (${next.start_ms > t.end_ms ? 'gap' : 'overlap'})`);
  }
  // §7.4 hard rule 1: generated imagery is never evidence
  const e = s.evidence;
  if (!isObj(e) || !Array.isArray(e.fact_ids) || typeof e.ai_allowed !== 'boolean' || typeof e.requires_authentic !== 'boolean') errs.push('evidence must be { fact_ids, requires_authentic, ai_allowed }');
  else {
    if (e.fact_ids.length && e.ai_allowed) errs.push('evidence: ai_allowed must be false when the scene carries fact_ids');
    if (e.fact_ids.length && isObj(v) && String(v.kind).startsWith('ai_')) errs.push(`evidence: an ${v.kind} scene can never carry fact_ids`);
  }
  const a = s.asset;
  if (!isObj(a)) errs.push('asset is missing');
  else if (a.sha256 !== null && !/^[0-9a-f]{64}$/.test(String(a.sha256))) errs.push('asset.sha256 must be null or a SHA-256 hex string');
  const q = s.qc;
  if (!isObj(q)) errs.push('qc is missing');
  else if (q.fallback_used !== null && typeof q.fallback_used !== 'string') errs.push('qc.fallback_used must be null or a string');
  return errs;
}

// ---------------------------------------------------------------- the editorial deck (CxbDeck)

// §7.4 for the deck's own types: drawn diagrams, drawn numbers, text
const DECK_DATA = new Set(['bars', 'dots', 'split', 'receipt', 'meter']);
const DECK_TEXT = new Set(['title', 'recap', 'quote', 'news', 'end']);
const deckKind = (t) => (DECK_DATA.has(t) ? 'data_viz' : DECK_TEXT.has(t) ? 'text_card' : 'diagram');

/** The spoken words a deck scene's elements appear on (every `cue` field, in drawing order). */
function deckCues(payload) {
  const cues = [];
  const walk = (x, key) => {
    if (Array.isArray(x)) { x.forEach((y) => walk(y, '')); return; }
    if (!isObj(x)) return;
    for (const [k, v] of Object.entries(x)) {
      if (k === 'words') continue; // the voice's own timings, not cues
      if (k === 'cue' && typeof v === 'string' && v.trim()) cues.push({ on: v.trim(), do: 'show' });
      else walk(v, k);
    }
  };
  walk(payload, '');
  return cues;
}

/** The words a deck scene puts on screen beyond its headline and diagram labels. */
function deckOnscreen(p) {
  if (p.t === 'title' && typeof p.phrase === 'string' && p.phrase.trim()) return { text: p.phrase, at_word: p.phrase.trim().split(/\s+/)[0], role: 'phrase' };
  if (p.t === 'quote' && typeof p.quote === 'string') return { text: p.quote, at_word: null, role: 'quote' };
  if (p.t === 'news' && typeof p.sentence === 'string') return { text: p.sentence, at_word: null, role: 'news' };
  return null;
}

/**
 * SB2: the storyboard of an editorial-deck episode, from the planner's plan (planEditorial) and the CxbDeck props
 * built from it (editorialDeckProps). The timeline is in whole milliseconds (buildDiagramTimeline rounds), so the
 * props' second-based starts convert back exactly.
 */
export function storyboardFromDeck(plan, props, { totalMs, slug = null } = {}) {
  const planScenes = (plan && plan.scenes) || [];
  const scenes = props.scenes;
  if (planScenes.length !== scenes.length) throw new Error(`the plan has ${planScenes.length} scenes but the props ${scenes.length}`);
  const startMs = props.starts.map((s) => Math.round(s * 1000));
  const total = Number.isFinite(totalMs) ? totalMs : Math.round((props.starts[scenes.length - 1] + props.durs[scenes.length - 1]) * 1000);
  let k = 0;
  const specs = planScenes.map((sc, i) => {
    const said = (sc.lines || []).map((l) => l.say);
    const lines = said.map((_, j) => k + j);
    k += said.length;
    const payload = clone(scenes[i]);
    const section = sc.key === 'intro' ? 'hook' : sc.key === 'outro' ? 'outro' : 'body';
    const kind = deckKind(payload.t);
    return {
      id: sceneId(i),
      family: 'editorial-deck',
      chapter: Number.isInteger(sc.chapter) ? sc.chapter : null,
      section,
      lines,
      narration: said.join(' '),
      purpose: section === 'outro' ? 'outro' : payload.t === 'recap' ? 'recap' : null,
      visual: { intent: null, kind, fallback_kinds: kind === 'text_card' ? [] : ['text_card'], scene_type: payload.t, subject: null, must_show: [], composition: null, motion: null, payload },
      onscreen_text: deckOnscreen(payload),
      cues: deckCues(payload),
      transition: { in: 'cut', ms: 0 }, // the deck cuts on the voice
      timing: { est_ms: null, start_ms: startMs[i], end_ms: i + 1 < scenes.length ? startMs[i + 1] : total },
      evidence: noEvidence(),
      asset: { provider: 'template', id: null, url: null, file: null, licence: 'own', credit: null, provenance: 'drawn by the template', sha256: null, phash: null, request: null },
      qc: qcEmpty(sc.fallback ? `${kind === 'text_card' ? 'diagram' : kind}→text_card (the planner's scene was unusable; its safe title scene is shown)` : null),
    };
  });
  return {
    version: STORYBOARD_VERSION, family: 'editorial-deck', mode: 'shadow', slug,
    render: { props: 'CxbDeck', template: props.template, fps: props.fps, total_ms: total, chapter_count: props.chapterCount, lines: clone(props.lines), music: props.music ?? null, theme: clone(props.theme) },
    scenes: specs,
  };
}

/** SB3: today's CxbDeck props, rebuilt from a deck storyboard (same keys, same order, same numbers). */
export function toDeckProps(sb) {
  const r = sb.render;
  const S = sb.scenes;
  return {
    template: r.template, fps: r.fps,
    scenes: S.map((s) => s.visual.payload),
    starts: S.map((s) => s.timing.start_ms / 1000),
    durs: S.map((s) => (s.timing.end_ms - s.timing.start_ms) / 1000),
    chapterCount: r.chapter_count,
    lines: r.lines,
    music: r.music, theme: r.theme,
  };
}

// ---------------------------------------------------------------- the storybook (DocV2)

// the presentation keys buildStorybookDoc reads — the doc is rebuilt through it, never restated here
const DOC_PRES_KEYS = ['theme', 'style', 'brand', 'eyebrow', 'badge', 'photoMotion', 'textCards'];

function beatOnscreen(b) {
  if (b.layout === 'hero') return { text: String(b.headline || ''), at_word: null, role: 'title' };
  if (b.layout === 'chapter') return b.chapterTitle ? { text: String(b.chapterTitle), at_word: null, role: 'chapter_title' } : null;
  if (b.layout === 'end') return { text: String(b.headline || ''), at_word: null, role: 'follow' };
  if (b.quiet) return null;
  if (b.hold) return { text: String(b.heldText || ''), at_word: null, role: 'held_line' };
  return typeof b.headline === 'string' && b.headline ? { text: b.headline, at_word: null, role: 'sentence' } : null;
}

/** The fallback the lane took for this beat's picture (renderStorybookVisuals' ladder), or null. */
function beatFallback(b, footageTemplate) {
  const clip = b.broll || b.video;
  if (b.layout === 'hero') {
    if (clip) return null;
    return b.photo ? 'stock_video→stock_photo (no clip found for the opening)' : 'stock_video→text_card (no clip or photo found for the opening)';
  }
  if (b.layout !== 'split') return null;
  if (footageTemplate && !clip) return b.photo ? 'stock_video→stock_photo (no clip found for the shot)' : 'stock_video→text_card (no clip found for the shot)';
  if (clip) return null;
  if (!b.photo) return 'stock_photo→text_card (no photo found)';
  const own = /\/p-(\d+)\.jpg$/.exec(String(b.photo));
  return own && Number(own[1]) !== b.i ? 'stock_photo (reused from the episode\'s photo pool)' : null;
}

/**
 * SB4: the storyboard of a storybook episode, from the DocV2 doc as the lane wrote it (buildStorybookDoc) and the
 * presentation it was built with. `hashOf(rel)` gives a public file's SHA-256 (assetHasher), or null.
 */
export function storyboardFromStorybook(doc, { pres = {}, slug = null, hashOf = null } = {}) {
  const beats = doc.beats || [];
  const footageTemplate = pres.background === 'broll';
  const lastChapter = beats.reduce((m, b) => (Number.isInteger(b.n) ? Math.max(m, b.n) : m), 0);
  const specs = beats.map((raw, i) => {
    const b = clone(raw);
    const clip = b.broll || b.video || null;
    const file = clip || b.photo || null;
    const kind = clip ? 'stock_video' : b.photo ? 'stock_photo' : 'text_card';
    const section = b.layout === 'hero' || b.opening ? 'hook' : b.layout === 'end' ? 'outro' : 'body';
    const request = {
      ...(b.photoQuery ? { photo_query: b.photoQuery } : {}),
      ...(Array.isArray(b.footage) && b.footage.length ? { footage: b.footage } : {}),
    };
    const text = String(b.text || '');
    return {
      id: sceneId(i),
      family: 'storybook',
      chapter: b.layout === 'hero' || b.opening ? 0 : b.layout === 'end' ? lastChapter + 1 : Number.isInteger(b.n) ? b.n : null,
      section,
      lines: text.trim() ? [b.i] : [],
      narration: text,
      purpose: b.layout === 'end' ? 'outro' : b.layout === 'chapter' ? 'transition' : null,
      visual: { intent: null, kind, fallback_kinds: kind === 'stock_video' ? ['stock_photo', 'text_card'] : kind === 'stock_photo' ? ['text_card'] : [], scene_type: String(b.layout), subject: null, must_show: [], composition: null, motion: null, payload: b },
      onscreen_text: beatOnscreen(b),
      cues: b.pop && b.pop.text ? [{ on: String(b.pop.text), do: `pop_${b.pop.kind}`, w: b.pop.w }] : [],
      transition: null, // not recorded in M1
      timing: { est_ms: null, start_ms: b.startMs, end_ms: b.startMs + b.ms },
      evidence: noEvidence(),
      asset: file
        ? { provider: 'stock', id: null, url: null, file, licence: null, credit: null, provenance: null, sha256: hashOf ? hashOf(file) : null, phash: null, request: Object.keys(request).length ? request : null }
        : { provider: 'template', id: null, url: null, file: null, licence: 'own', credit: null, provenance: 'drawn by the template', sha256: null, phash: null, request: Object.keys(request).length ? request : null },
      qc: qcEmpty(beatFallback(b, footageTemplate)),
    };
  });
  return {
    version: STORYBOARD_VERSION, family: 'storybook', mode: 'shadow', slug,
    render: {
      props: 'DocV2', title: doc.title,
      presentation: Object.fromEntries(DOC_PRES_KEYS.filter((k) => pres[k] !== undefined).map((k) => [k, pres[k]])),
      music: doc.music ?? null, progress_parts: doc.progressParts, total_ms: doc.totalMs,
    },
    scenes: specs,
  };
}

/** SB5: today's DocV2 doc, rebuilt from a storybook storyboard through the lane's own buildStorybookDoc. */
export function toStorybookDoc(sb) {
  const r = sb.render;
  return buildStorybookDoc({ title: r.title, presentation: r.presentation, beats: sb.scenes.map((s) => s.visual.payload), totalMs: r.total_ms, music: r.music, progressParts: r.progress_parts });
}

// ---------------------------------------------------------------- the shadow step

/** A SHA-256 per public file (cached; a file that cannot be read = null). */
export function assetHasher(publicDir) {
  const seen = new Map();
  return (rel) => {
    if (!rel) return null;
    if (!seen.has(rel)) {
      let h = null;
      try { h = createHash('sha256').update(fs.readFileSync(path.join(publicDir, rel))).digest('hex'); } catch { h = null; }
      seen.set(rel, h);
    }
    return seen.get(rel);
  };
}

/**
 * SB6: build, check and save the storyboard beside today's props — shadow only. Logs ONE line. Never throws: any
 * failure logs "[storyboard] skipped: …", leaves no file and returns null, and the render goes on unchanged.
 */
export function shadowStoryboard(build, { props, toProps, file, log = console.log } = {}) {
  const say = (m) => { try { log(m); } catch { /* a log that fails changes nothing */ } };
  const drop = () => { try { if (file) fs.rmSync(file, { force: true }); } catch { /* nothing to remove */ } };
  drop(); // never an old run's storyboard next to this run's props
  try {
    const sb = build();
    const problems = validateStoryboard(sb);
    if (props !== undefined && typeof toProps === 'function' && JSON.stringify(toProps(clone(sb))) !== JSON.stringify(props)) {
      problems.push('the adapter does not rebuild today\'s props byte for byte');
    }
    if (file) fs.writeFileSync(file, JSON.stringify(sb, null, 2));
    say(`[storyboard] v${STORYBOARD_VERSION}: ${sb.scenes.length} scenes, ${problems.length} problems${problems.length ? ` — ${problems[0]}` : ''}`);
    return sb;
  } catch (e) {
    drop();
    say(`[storyboard] skipped: ${String((e && e.message) || e).slice(0, 200)}`);
    return null;
  }
}
