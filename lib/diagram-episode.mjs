// Living Diagram visual layer for the doc lane (step 1 — docs/qa/step1-mr-voice-moneyflow-qa.md D1-D5).
//
// approved script -> diagram plan (LLM visuals, approved words verbatim) -> voice
// (the channel's human voiceProfile, else an Edge Multilingual voice) -> every cue
// bound to its spoken word -> approved music bed -> Remotion LivingDiagram render ->
// episode.srt + chapter lines. Returns exactly what shipEpisode() takes, so the
// upload tail stays shared and unchanged. Throws on any failure: the caller falls
// back to the storybook look (D4). Dependencies are injected (call / pickMusic),
// so the local dry-run harness runs the very same code as production.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { diagramSkeleton, planDiagram, buildDiagramTimeline, diagramSrt, diagramChapterLines } from './diagram-plan.mjs';
import { resolvePlan } from './diagram-cues.mjs';
import { planPaper } from './paper-plan.mjs';
import { planMap, placesFor } from './map-plan.mjs';
import { planImageDoc } from './image-plan.mjs';
import { resolveSceneMedia } from './scene-media.mjs';
import { CHANGE_MS, IMAGE_DRAW_STYLES, pictureShots, restlessMoves, spokenNumbers } from './scene-show.mjs';
import { planEditorial, editorialDeckProps, editorialTheme, editorialPacing, pacingReport } from './editorial-plan.mjs';
import { planWords, wordMotionProps, wordReport, WORD_PACING } from './word-motion.mjs';
import { docBurnsCaptions } from './clipper.mjs';
import { guardDeckPlan } from './fallback-guard.mjs';

const EDGE_SHAPE = /^[a-z]{2}-[A-Z]{2}-[A-Za-z0-9]+Neural$/;
export const DIAGRAM_PACING = { leadMs: 1000, padMs: 380, sceneTailMs: 900, endMs: 2200 };

// the brain-reply shape check for EVERY Living Diagram planner: the node planner
// (tile/glow) answers { nodes, lines }, the paper planner answers { beats }. Callers
// (doc lane + dry run) share this so a paper reply is never rejected as "invalid JSON".
export function isDiagramPlanReply(p) {
  if (!p || typeof p !== 'object') return false;
  // the editorial planner (style 'editorial', CxbDeck) answers { scenes }
  return (Array.isArray(p.nodes) && Array.isArray(p.lines)) || Array.isArray(p.beats) || Array.isArray(p.scenes) || Array.isArray(p.cues); // { cues }: Word by Word
}

// the voice_lines.py arguments for a channel: its human Kokoro profile when the kit
// carries one (step 1 V1), else an Edge voice (real word timings)
export function diagramVoiceArgs(kit, pres = {}) {
  const prof = kit && kit.voiceProfile && kit.voiceProfile.engine === 'kokoro' && kit.voiceProfile.voice ? kit.voiceProfile : null;
  if (prof) return ['--engine', 'kokoro', '--voice', String(prof.voice), '--speed', String(prof.speed || 1), ...(prof.mood ? ['--mood', String(prof.mood)] : [])];
  const v = String(pres.voice || (kit && kit.voice) || '').trim();
  const speed = Number(kit && kit.voiceSpeed);
  return ['--engine', 'edge', '--voice', EDGE_SHAPE.test(v) ? v : 'en-US-AndrewMultilingualNeural',
    ...(Number.isFinite(speed) && speed !== 1 ? ['--speed', String(speed)] : [])]; // the Voice drawer's Speed (2026-11-28)
}

export async function renderDiagramEpisode({ root, slug, kit, script, pres = {}, call, pickMusic = async () => null, workDir, log = console.log, python = 'python', port = 3493, voiceRetryMs = 90000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  // 2026-12-27 (owner): the speech look is stock film, not a drawn page — its own maker, same result (DS1)
  if (pres.style === 'speech') {
    const { renderSpeechEpisode } = await import('./speech-render.mjs');
    return renderSpeechEpisode({ slug, kit, script, pres, pickMusic, workDir, log, python, voiceRetryMs });
  }
  // 2026-12-28 (owner): the quiet documentary is film and charcoal cards — its own maker, same result (QD1)
  if (pres.style === 'quiet') {
    const { renderQuietEpisode } = await import('./quiet-render.mjs');
    return renderQuietEpisode({ kit, script, pres, call, pickMusic, workDir, log, python, voiceRetryMs });
  }
  // 2026-12-29 (owner): the Urdu psychology channel: finished scripts, its own voice and drawings (UP1)
  if (pres.style === 'urdu') return (await import('./urdu-render.mjs')).renderUrduEpisode({ script, workDir, log });
  // 2026-12-29 (owner): the Money Page: cream pages, framed film and one page that fills up — its own maker, same result (MP14)
  if (pres.style === 'page') {
    const { renderPageEpisode } = await import('./page-render.mjs');
    return renderPageEpisode({ kit, script, pres, call, workDir, log, python, voiceRetryMs });
  }
  // 2026-12-29 (owner): Compass Drawings are films drawn by Manim — its own maker, same result (CD1)
  if (pres.style === 'compass') {
    const { renderCompassEpisode } = await import('./compass-render.mjs');
    return renderCompassEpisode({ kit, script, pres, call, pickMusic, workDir, log, python, voiceRetryMs });
  }
  // 2026-12-29 (owner): the simple explainer draws light pages in its own film — its own maker, same result (SE1)
  if (pres.style === 'simple') {
    const { renderSimpleEpisode } = await import('./simple-render.mjs');
    return renderSimpleEpisode({ kit, script, pres, call, workDir, log, python, voiceRetryMs });
  }
  const EXPL = path.join(root, 'explainer');
  const PUB = path.join(EXPL, 'public');
  const IS_WIN = process.platform === 'win32';
  const sOpts = { stdio: 'inherit', shell: IS_WIN };
  fs.mkdirSync(workDir, { recursive: true });

  const T0 = Date.now();
  const took = (t) => `${((Date.now() - t) / 60000).toFixed(1)} min`;
  // 1. plan — the approved words are split HERE; the LLM only adds visuals
  const skeleton = diagramSkeleton(script);
  if (!skeleton.length) throw new Error('diagram: the script has no sentences');
  // paper templates (C1b R6): chapters become lesson beats with teaching widgets;
  // map templates (issue #128): one real map, cues name places from the gazetteer;
  // tile/glow keep the node-diagram planner. All keep the approved words verbatim.
  const paper = pres.style === 'paper';
  const map = pres.style === 'map';
  // 2026-12-08 (owner): the image-led look — no map anywhere, the film is carried
  // by full-frame pictures and cream paper notes (lib/image-plan.mjs, ImageDoc).
  const images = pres.style === 'images';
  // 2026-12-13 (owner, #128): the white editorial look (CxbDeck) — short voice-timed scenes,
  // any channel, brand from the kit (docs/superpowers/specs/2026-12-13-editorial-deck-template-design.md)
  const editorial = pres.style === 'editorial';
  // 2026-12-26 (owner): Word by Word — a picture or a move on every meaningful spoken word (WordMotion,
  // docs/superpowers/specs/2026-12-26-word-by-word-template.md). It times itself from the voice, like the deck.
  const wordly = pres.style === 'words';
  const pacing = wordly ? WORD_PACING : editorial ? editorialPacing(pres.scenePacing) : DIAGRAM_PACING; // T1a F19: a shorter still ending in sentence mode
  const planOpts = { call, brand: pres.brand || kit.label || slug, niche: kit.niche || '', log, sceneGapMs: 6000, outageWaitMs: 20000, ...(pres.scenePacing ? { scenePacing: pres.scenePacing } : {}), ...(pres.sceneBias ? { sceneBias: pres.sceneBias } : {}), ...(pres.motionScenes ? { motionScenes: true } : {}) };
  const plan = editorial ? await planEditorial(skeleton, planOpts) : wordly ? await planWords(skeleton, planOpts) : images ? await planImageDoc(skeleton, planOpts) : map ? await planMap(skeleton, planOpts) : paper ? await planPaper(skeleton, planOpts) : await planDiagram(skeleton, planOpts);
  const nCues = plan.scenes.reduce((n, s) => n + s.lines.reduce((m, l) => m + (l.cues || []).length, 0), 0);
  log(`[diagram] plan: ${plan.scenes.length} scenes, ${nCues} cues (${took(T0)})`);
  // deck fallback guard (docs/superpowers/specs/2026-12-24-deck-fallback-guard.md FG1): a plan that is mostly
  // safe-fallback title cards (a provider outage) stops HERE, before voice and render; the doc lane holds the video.
  if (editorial) guardDeckPlan(plan, { log });
  const T1 = Date.now();

  // 2. voice — one line per sentence; failures exit non-zero (never a silent line)
  const flat = [];
  plan.scenes.forEach((sc, si) => sc.lines.forEach((ln, li) => flat.push({ si, li, say: ln.say, mood: ln.mood, pauseMs: Number.isFinite(ln.pauseMs) ? ln.pauseMs : undefined })));
  const audioRel = `lf-audio/${slug}-diagram`;
  const audioDir = path.join(PUB, audioRel);
  fs.mkdirSync(audioDir, { recursive: true });
  const linesIn = path.join(audioDir, 'lines.json');
  fs.writeFileSync(linesIn, JSON.stringify(flat.map((f, i) => ({ i, text: f.say, mood: f.mood }))));
  const vArgs = diagramVoiceArgs(kit, pres);
  log(`[diagram] voice: ${flat.length} lines, ${vArgs.slice(0, 4).join(' ')}`);
  let tts = spawnSync(python, [path.join(EXPL, 'voice_lines.py'), linesIn, audioDir, ...vArgs], sOpts);
  if (tts.status !== 0) {
    // 2026-11-27: one more go after a pause — finished lines are cached, so it resumes;
    // only a second failure drops this episode to the storybook look
    log(`[diagram] voice failed — trying once more in ${voiceRetryMs / 1000}s (finished lines are kept)`);
    await sleep(voiceRetryMs);
    tts = spawnSync(python, [path.join(EXPL, 'voice_lines.py'), linesIn, audioDir, ...vArgs], sOpts);
  }
  if (tts.status !== 0) throw new Error('diagram voice failed');
  const durs = JSON.parse(fs.readFileSync(path.join(audioDir, 'voice-durations.json'), 'utf8'));
  log(`[diagram] voice done (${took(T1)})`);

  // 3. timeline + every cue onto its spoken word
  const audioFor = (i) => {
    const rel = `${audioRel}/audio/line-${String(i).padStart(2, '0')}.mp3`;
    return fs.existsSync(path.join(PUB, rel)) ? rel : null;
  };
  const { lines, totalMs } = buildDiagramTimeline(flat, durs, audioFor, pacing);
  // the editorial deck times itself from the word timings (cueTimes in cxb-deck.tsx): no cue table
  const out = editorial || wordly ? { scenes: [], cues: [], errors: [] } : resolvePlan(plan, lines, { leadMs: DIAGRAM_PACING.leadMs, totalMs });
  if (out.errors.length) throw new Error(`diagram cues unresolved: ${out.errors.slice(0, 3).join('; ')}`);
  log(wordly ? `[diagram] timeline: ${(totalMs / 60000).toFixed(1)} min, ${lines.length} sentences, ${plan.aiChoices} pictures chosen by the AI` : editorial ? `[diagram] timeline: ${(totalMs / 60000).toFixed(1)} min, ${plan.scenes.length} editorial scenes${plan.fallbacks ? ` (${plan.fallbacks} safe fallback)` : ''}` : `[diagram] timeline: ${(totalMs / 60000).toFixed(1)} min, ${out.cues.length} cues on their words`);

  // 3b. the picture, drawing or clip of every beat that shows one (the mixed map look, issue #128).
  //     A beat where nothing is found keeps a paper card, so no beat is ever blank.
  const mixed = (map || images) && out.scenes.some((sc) => sc.show);
  let credits = [];
  if (mixed) {
    const Tm = Date.now();
    spokenNumbers(out.scenes, lines); // every paper note learns the word its number is said on
    pictureShots(out.scenes); // every picture beat changes every two seconds: a new picture, or the camera closer to a detail
    const media = await resolveSceneMedia(out.scenes, {
      outDir: path.join(PUB, 'scene-media', `${slug}-diagram`), relDir: `scene-media/${slug}-diagram`, log,
      keys: { agnes: process.env.AGNES_API_KEY, pixabay: process.env.PIXABAY_API_KEY },
      // the image-led look fills the whole frame: a photograph of today's spot is never
      // shown (a tourist snapshot once was), and a picture too small to fill it is refused
      ...(images ? { artOnly: true, minW: 1400, styles: IMAGE_DRAW_STYLES, strictRelevance: true } : {}),
    });
    credits = media.credits;
    // THE OWNER'S RULE: nothing on the screen stays the same longer than two seconds. Where the story
    // itself changes nothing, a move is added to the beat (the camera of the map, the light of a note…)
    const still = restlessMoves(out.scenes, out.cues, lines, { totalMs });
    log(`[diagram] media: ${media.tally.library} library, ${media.tally.ai} drawings, ${media.tally.stock} clips, ${media.tally.none} paper cards (${took(Tm)}); longest moment without a change in the picture ${(still.maxGapMs / 1000).toFixed(1)}s`);
    if (still.gaps.length) log(`[diagram] media: ${still.gaps.length} moments longer than ${CHANGE_MS / 1000}s without a change: ${still.gaps.slice(0, 6).map((g) => `${(g.from / 1000).toFixed(0)}-${(g.to / 1000).toFixed(0)}s`).join(', ')}`);
  }

  // 4. the channel's approved music bed (fail-soft: none = voice only)
  let track = null;
  let musicRel = null;
  try { track = await pickMusic(pres.musicMood); } catch { track = null; }
  if (track && track.file && fs.existsSync(track.file)) {
    musicRel = `${audioRel}/music.mp3`;
    fs.copyFileSync(track.file, path.join(PUB, musicRel));
    log(`[diagram] music: "${track.title}"`);
  }

  // 5. render — brand colours from the kit DATA (no-static-maps), look from the template
  const doc = {
    title: script.title, fps: 30, width: 1920, height: 1080, totalMs,
    style: images ? 'images' : map ? 'map' : paper ? 'paper' : pres.style === 'glow' ? 'glow' : 'tile',
    ...(mixed ? { mixed: true } : {}), // pictures, drawings, paper cards and clips between map beats
    theme: { bg: kit.bg || '#0E1113', accent: kit.accent || '#4FD1C5', label: pres.brand || kit.label || '' },
    scenes: out.scenes, cues: out.cues,
    ...(paper ? { course: plan.course } : {}),
    ...(map ? { geo: placesFor(plan.scenes) } : {}), // the places the plan uses, with real coordinates
    lines: lines.map(({ startMs, ms, audio, words }) => ({ startMs, ms, audio, ...(mixed ? { words } : {}) })), // word times feed the captions
    music: musicRel,
  };
  const jsonPath = path.join(PUB, `lf-${slug}-diagram.json`);
  if (editorial) {
    // CxbDeck props: the channel's own name, badge and accent (made readable on white) — no channel in code
    // E47 + T2 V5: a template whose doc_presentation.theme names a dark-family palette (dark / ledger / archive)
    // renders that page; the accent is then made readable on it (lightened) instead of on white (darkened)
    const theme = editorialTheme(pres, kit);
    const deckProps = editorialDeckProps(plan, lines, { totalMs, theme, music: musicRel, leadMs: pacing.leadMs, spread: pres.scenePacing === 'sentence' });
    const pr = pacingReport(deckProps);
    log(`[diagram] pacing${pres.scenePacing ? ` (${pres.scenePacing})` : ''}: ${pr.scenes} scenes, median ${pr.medianS}s, longest ${pr.longestS}s, ${pr.over8s} over 8s`);
    fs.writeFileSync(jsonPath, JSON.stringify(deckProps));
    // M1 (docs/superpowers/specs/2026-12-23-m1-storyboard-envelope.md SB7): the storyboard beside the props, shadow
    // only — one log line + storyboard.json in the work dir. Loaded here, inside a try: it can never stop the render.
    let sb = null;
    try {
      const sbm = await import('./storyboard.mjs');
      sb = sbm.shadowStoryboard(() => sbm.storyboardFromDeck(plan, deckProps, { totalMs, slug }), { props: deckProps, toProps: sbm.toDeckProps, file: path.join(workDir, 'storyboard.json'), log });
    } catch (e) { log(`[storyboard] skipped: ${String((e && e.message) || e).slice(0, 200)}`); }
    // M2 (docs/superpowers/specs/2026-12-23-m2-visual-qc-shadow.md QC14): the visual QC, shadow only. The deck draws
    // every scene, so only the planner's fallbacks count; the props above are already written and never touched.
    try {
      const vq = await import('./visual-qc-shadow.mjs');
      await vq.shadowVisualQc(sb, { file: path.join(workDir, 'storyboard.json'), publicDir: PUB, log });
    } catch (e) { log(`[visual-qc] skipped: ${String((e && e.message) || e).slice(0, 200)}`); }
  } else if (wordly) {
    // WW13: the channel's own accent (made readable on white) and badge; the props are the whole picture
    const wordProps = wordMotionProps(plan, lines, { totalMs, theme: editorialTheme({ ...pres, theme: undefined }, kit), music: musicRel });
    const wr = wordReport(wordProps);
    log(`[words] ${wr.shots} shots, median ${wr.medianS}s, longest ${wr.longestS}s; ${wr.pictures} pictures, ${wr.wordCards} word cards, ${wr.ai} chosen by the AI`);
    fs.writeFileSync(jsonPath, JSON.stringify(wordProps));
  } else fs.writeFileSync(jsonPath, JSON.stringify({ doc }));
  if (!fs.existsSync(path.join(EXPL, 'node_modules', 'remotion'))) {
    log('[diagram] installing explainer deps (first render on this runner) ...');
    if (spawnSync('npm', ['ci'], { cwd: EXPL, ...sOpts }).status !== 0) throw new Error('explainer npm ci failed');
  }
  if (spawnSync('npx', ['remotion', 'browser', 'ensure'], { cwd: EXPL, ...sOpts }).status !== 0) throw new Error('remotion browser ensure failed');
  const final = path.resolve(workDir, 'episode.mp4');
  const T2 = Date.now();
  const renderArgs = (conc) => editorial || wordly
    ? ['remotion', 'render', 'remotion/index.ts', wordly ? 'WordMotion' : 'CxbDeck', final, `--props=${jsonPath}`, `--concurrency=${conc}`, '--timeout=300000', `--port=${port}`]
    : ['remotion', 'render', images ? 'remotion/image-doc/index.ts' : map ? 'remotion/map/index.ts' : 'remotion/diagram/index.ts', images ? 'ImageDoc' : mixed ? 'MixedDoc' : map ? 'LivingMap' : 'LivingDiagram', final, `--props=${jsonPath}`, `--concurrency=${conc}`, '--timeout=300000', `--port=${port}`];
  let r = spawnSync('npx', renderArgs(2), { cwd: EXPL, ...sOpts });
  if (r.status !== 0) {
    log('[diagram] render retry concurrency 1');
    r = spawnSync('npx', renderArgs(1), { cwd: EXPL, ...sOpts });
  }
  if (r.status !== 0) throw new Error('diagram render failed');
  log(`[diagram] render done (${took(T2)}); lane total ${took(T0)}`);

  // 6. captions from the real word timings + chapter lines from scene starts
  fs.writeFileSync(path.join(workDir, 'episode.srt'), diagramSrt(lines));
  const chapterLines = diagramChapterLines(skeleton, lines, { leadMs: pacing.leadMs });
  log(`[diagram] ✅ episode rendered: ${final} (${(totalMs / 60000).toFixed(1)} min)`);
  // no double subtitles (docs/qa/clip-captions-qa.md): tells the clips lane whether this render shows captions
  return { final, total: totalMs / 1000, chapterLines, music: track, cleanupFiles: [], thumbPhotos: [], captionsBurnt: docBurnsCaptions({ lane: 'diagram', style: pres.style, mixed }), ...(credits.length ? { credits } : {}) };
}
