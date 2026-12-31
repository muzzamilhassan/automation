#!/usr/bin/env node
// LOCAL dry run of the Living Diagram doc lane (step 1, QA row 10).
// Runs the SAME renderDiagramEpisode the doc lane runs (live script-brain planner,
// the channel's voiceProfile, approved music, Remotion render) — but NEVER uploads.
//
// Usage: node longvideo/diagram-episode-dryrun.mjs <slug> <script.json> <template> [--plan-only] [--label "Brand"] [--accent "#RRGGBB"] [--voice kokoro_voice]
//   script.json = { title, intro, chapters: [{title, text}], outro } (an APPROVED script)
//   template    = a registry id (e.g. lecture-notes-paper) or a template JSON file
//   --label     = test-only brand name on screen (e.g. a tech brand for a tech script)
//   --accent    = test-only accent colour in place of the channel's (issue #128: a new channel's look on an existing slug)
//   --voice     = test-only Kokoro voice in place of the channel's (e.g. bm_george)
//   --max-chapters N = a short SAMPLE: the opening and the first N chapters only (no outro)
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from '../lib/env.mjs';
import { renderDiagramEpisode, isDiagramPlanReply } from '../lib/diagram-episode.mjs';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';
import { voiceProfileFor } from '../lib/voice-profile.mjs';
import { docPresentation } from '../lib/doc-storybook.mjs';
import { resolveBrand } from '../lib/brand-resolve.mjs';
import { callScriptBrain } from '../youtube-engine.mjs';
import { pickApprovedTrack } from '../music-engine.mjs';

loadEnv();
const ROOT = path.resolve(import.meta.dirname, '..');
const argv = process.argv.slice(2);
const VALUE_FLAGS = ['--label', '--accent', '--voice', '--max-chapters']; // flags that take the next argument
const flag = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const [slug, scriptPath, templateArg] = argv.filter((a, i) => !a.startsWith('--') && !VALUE_FLAGS.includes(argv[i - 1]));
const USAGE = 'usage: diagram-episode-dryrun.mjs <slug> <script.json> <template-id|template.json> [--plan-only] [--label "Brand"] [--accent "#RRGGBB"] [--voice kokoro_voice] [--max-chapters N]';
if (!slug || !scriptPath || !templateArg) { console.error(USAGE); process.exit(1); }

const script = JSON.parse(fs.readFileSync(scriptPath, 'utf8'));
const maxChapters = Number(flag('--max-chapters') || 0);
if (maxChapters > 0) { // a short sample: the opening and the first chapters only
  script.chapters = (script.chapters || []).slice(0, maxChapters);
  script.outro = '';
  console.log(`[dryrun] sample: the opening and the first ${script.chapters.length} chapter(s)`);
}
// a registry id is read exactly as the doc lane reads it (REGISTRY_META[id]); a path is a draft/export file
const meta = REGISTRY_META[templateArg] || (fs.existsSync(templateArg) ? JSON.parse(fs.readFileSync(templateArg, 'utf8')) : null);
if (!meta) { console.error(`[dryrun] unknown template "${templateArg}" (not a registry id, not a file)`); process.exit(1); }
const label = flag('--label');
const accent = flag('--accent');
const voice = flag('--voice');
if (accent && !/^#[0-9A-Fa-f]{6}$/.test(accent)) { console.error(`[dryrun] --accent must look like "#E8B04B", got "${accent}"`); process.exit(1); }
if (voice && !/^[a-z]{2}_[a-z_]+$/.test(voice)) { console.error(`[dryrun] --voice must be a Kokoro voice like bm_george, got "${voice}"`); process.exit(1); }
const kit = {
  ...(await resolveBrand(slug)),
  voiceProfile: voice ? { engine: 'kokoro', voice, speed: 1 } : voiceProfileFor(slug),
  ...(label ? { label } : {}),
  ...(accent ? { accent } : {}),
};
const pres = { ...docPresentation(meta, kit), ...(label ? { brand: label } : {}) };
console.log(`[dryrun] template ${meta.id || templateArg} · style ${pres.style || 'tile'} · brand ${pres.brand || kit.label} · accent ${kit.accent} · voice ${kit.voiceProfile ? kit.voiceProfile.voice : 'edge'}`);
const APPROVED_MUSIC = JSON.parse(fs.readFileSync(path.join(ROOT, 'yt-brands', 'approved-music.json'), 'utf8'));
const workDir = path.join(ROOT, 'longvideo', 'out', 'diagram-demo', `${slug}-dryrun`);
const t0 = Date.now();
if (process.argv.includes('--plan-only')) {
  // planning success check only (no voice, no render): same planner, same brain
  const { diagramSkeleton, planDiagram } = await import('../lib/diagram-plan.mjs');
  const { planPaper } = await import('../lib/paper-plan.mjs');
  const { planMap } = await import('../lib/map-plan.mjs');
  const { planImageDoc } = await import('../lib/image-plan.mjs');
  const { planEditorial } = await import('../lib/editorial-plan.mjs');
  const { planWords } = await import('../lib/word-motion.mjs');
  const sk = diagramSkeleton(script);
  const plan = await (pres.style === 'words' ? planWords : pres.style === 'editorial' ? planEditorial : pres.style === 'images' ? planImageDoc : pres.style === 'map' ? planMap : pres.style === 'paper' ? planPaper : planDiagram)(sk, {
    brand: pres.brand || kit.label, niche: kit.niche || '', log: console.log, sceneGapMs: 6000, outageWaitMs: 20000,
    // the same look options the doc lane passes (lib/diagram-episode.mjs planOpts): without them a plan-only check
    // planned with T1a sentence pacing OFF (number-scale spec, 23 Dec: runs 51352994167 / 51353019377 showed 6-line scenes)
    ...(pres.scenePacing ? { scenePacing: pres.scenePacing } : {}), ...(pres.sceneBias ? { sceneBias: pres.sceneBias } : {}), ...(pres.motionScenes ? { motionScenes: true } : {}),
    call: async (prompt) => {
      const r = await callScriptBrain({ slug, jobId: `diagram-dryrun:${slug}`, prompt, isValidJson: isDiagramPlanReply, maxAttempts: 2, suffix: '\nReply with the raw JSON object ONLY.' });
      return r.ok ? r.parsed : null;
    },
  });
  plan.scenes.forEach((s, i) => console.log(s.deck ? `  scene ${i + 1}: "${s.title}" ${s.deck.t} — ${s.deck.headline} (${s.lines.length} line${s.lines.length > 1 ? 's' : ''})` : `  scene ${i + 1}: ${s.title ? `"${s.title}" ` : ''}${(s.nodes || []).length} nodes, ${(s.widgets || []).length} widgets, ${s.lines.reduce((n, l) => n + (l.cues || []).length, 0)} cues${s.places ? `, ${s.places.length} candidate places` : ''}${s.show ? `, shows ${s.show.kind}${s.show.find || s.show.draw ? ` "${s.show.find || s.show.draw}"` : ''}` : ''}`));
  console.log(`[dryrun] plan-only OK in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  if (pres.style === 'images') {
    // THE IMAGE DOC GATE: this look has no map, so a beat without a picture is a bug
    const bare = plan.scenes.filter((s) => !s.show || !s.show.kind);
    const kinds = plan.scenes.reduce((m, s) => { const k = s.show ? s.show.kind : 'NONE'; m[k] = (m[k] || 0) + 1; return m; }, {});
    console.log(`[dryrun] image doc: ${plan.scenes.length} beats — ${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', ')}`);
    if (bare.length) { console.error(`[dryrun] FAIL: ${bare.length} beat(s) with no picture (a map beat cannot exist in this look)`); process.exit(1); }
  }
  process.exit(0);
}
const res = await renderDiagramEpisode({
  root: ROOT, slug, kit, script, pres, workDir,
  call: async (prompt) => {
    const r = await callScriptBrain({
      slug, jobId: `diagram-dryrun:${slug}`, prompt,
      isValidJson: isDiagramPlanReply,
      maxAttempts: 2, suffix: '\nReply with the raw JSON object ONLY.',
    });
    if (r.ok) console.log(`  [brain] ${r.provider}${r.model ? ` (${r.model})` : ''}`);
    return r.ok ? r.parsed : null;
  },
  pickMusic: (mood, o) => pickApprovedTrack(APPROVED_MUSIC[slug] || [], mood, o),
  port: 3498,
});
console.log(`\n[dryrun] DONE in ${((Date.now() - t0) / 60000).toFixed(1)} min — NOTHING uploaded`);
console.log(`[dryrun] video   ${res.final} (${(res.total / 60).toFixed(1)} min)`);
console.log(`[dryrun] music   ${res.music ? res.music.title : 'none'}`);
if (res.credits) console.log(`[dryrun] pictures\n  ${res.credits.join('\n  ')}`);
console.log(`[dryrun] chapters\n  ${res.chapterLines.join('\n  ')}`);
if (pres.style === 'quiet') { // the thumbnail too: same photo search and drawing as the doc lane
  const { renderYouTubeThumbnail } = await import('../youtube-engine.mjs');
  const { fetchThumbPhotos } = await import('../lib/thumb-photos.mjs');
  const { fetchPhoto, fetchPhotoPixabay } = await import('../explainer/assets-photos.mjs');
  const { quietPhotoTitle } = await import('../lib/quiet-plan.mjs');
  const photos = await fetchThumbPhotos({ title: quietPhotoTitle(script), kit: { theme: kit.theme, niches: kit.niches || [] }, dir: workDir, n: 1,
    fetchers: [(o) => fetchPhoto({ ...o, key: process.env.PEXELS_API_KEY }), (o) => fetchPhotoPixabay({ ...o, orientation: 'horizontal', key: process.env.PIXABAY_API_KEY })] });
  if (photos.length) fs.writeFileSync(path.join(workDir, 'thumb.jpg'), await renderYouTubeThumbnail(script.title, photos[0], { thumbDesign: meta.thumb_design, accent: meta.thumb_design.accent, text: script.thumb_text || '' }));
  console.log(`[dryrun] thumbnail ${photos.length ? 'thumb.jpg' : 'none (no photo found)'}`);
}
if (pres.style === 'page') { // the thumbnail, and one finished Short in the same look
  const { renderPageShort, renderPageThumb } = await import('../lib/page-render.mjs');
  const { PAGE_SHORTS } = await import('../lib/page-short-bank.mjs');
  const { pageShortScript } = await import('../lib/page-short.mjs');
  fs.writeFileSync(path.join(workDir, 'thumb.jpg'), await renderPageThumb(script.title, res.thumbPhotos[0]));
  const dir = path.join(workDir, 'short');
  const r = await renderPageShort({ kit, pres, script: pageShortScript(PAGE_SHORTS[0], 'page-bank'), workDir: dir });
  fs.copyFileSync(r.file, path.join(workDir, 'page-short.mp4'));
  console.log(`[dryrun] Short ${r.total.toFixed(1)}s`);
}
if (pres.style === 'compass') { // the thumbnail, and one finished Short in the same look
  const { renderCompassShort, renderCompassThumb } = await import('../lib/compass-render.mjs');
  const { compassShortBank, compassShortScript } = await import('../lib/compass-short.mjs');
  const { compassBank } = await import('../lib/compass-write.mjs');
  const own = (await compassBank()).find((b) => b.title === script.title);
  fs.writeFileSync(path.join(workDir, 'thumb.jpg'), await renderCompassThumb(script.title, { text: own?.thumb || script.thumb_text || '' }));
  const [first] = await compassShortBank();
  if (first) {
    const dir = path.join(workDir, 'short');
    const r = await renderCompassShort({ kit, pres, script: compassShortScript(first, 'compass-bank'), music: res.music, workDir: dir });
    fs.copyFileSync(r.file, path.join(workDir, 'compass-short.mp4'));
    console.log(`[dryrun] Short ${r.total.toFixed(1)}s`);
  } else console.log('[dryrun] Short skipped: lib/compass-short-bank.mjs is not there yet');
}
if (pres.style === 'simple') { // the thumbnail, and one finished Short in the same look
  const { renderSimpleShort, renderSimpleThumb } = await import('../lib/simple-render.mjs');
  const { SIMPLE_SHORTS } = await import('../channels/yt-bot/scripts/shorts.mjs');
  const { simpleShortScript } = await import('../lib/simple-short.mjs');
  fs.writeFileSync(path.join(workDir, 'thumb.jpg'), await renderSimpleThumb(script.title));
  const dir = path.join(workDir, 'short');
  const r = await renderSimpleShort({ kit, pres, script: simpleShortScript(SIMPLE_SHORTS[2], 'simple-bank'), workDir: dir });
  fs.copyFileSync(r.file, path.join(workDir, 'simple-short.mp4'));
  console.log(`[dryrun] Short ${r.total.toFixed(1)}s`);
}
