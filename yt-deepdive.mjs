// Quarry Long-form v2 — premium daily episode builder (1920x1080).
// Dedicated long-form script (NOT reel points): cold open + 8 documentary
// chapters + outro. Premium visuals: branded title card, chapter transitions,
// slow cinematic drift on 4K b-roll, lower-thirds, end card, music bed.
// Usage: node yt-deepdive.mjs <slug> [--force]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { Readable } from 'node:stream';
import { google } from 'googleapis';
import { loadAllStates, saveChannelState } from './lib/state.mjs';
import { isDocDay, docDaysOf, isDocDue, mostRecentDocDay } from './lib/doc-days.mjs';
import { shapeForTurn, styleForTurn, titleShapesOf, turnFor } from './lib/take-turns.mjs';
// 2026-11-25 (docs/qa/publish-days-qa.md): long videos go public on their own days only
import { nextSlotOnDays, lastLongDate } from './lib/publish-days.mjs';
import { cuesFromWords, toSrt } from './lib/srt.mjs';
import { nextCounter } from './lib/quota-ledger.mjs';
import { shipExitCode } from './lib/ship-exit.mjs';
import { exitIfHeld } from './lib/held-retry.mjs';
// E40–E42 (editorial-deck spec): a template's opt-in title/description packaging; null = today's text
import { docPackagingOf, packagedTitle, packagedDescription, seoDescription } from './lib/doc-packaging.mjs';
import { containsSyntheticMediaFor, scriptDisclosureAnswers } from './lib/synthetic-media.mjs';
import { EMBEDDED_FONTS_CSS } from './typography-poster-engine.mjs';
import { getTopicClip } from './youtube-clips.mjs';
import { pickApprovedTrack } from './music-engine.mjs';
const APPROVED_MUSIC = JSON.parse(fs.readFileSync(new URL('./yt-brands/approved-music.json', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), 'utf8'));
import { renderYouTubeThumbnail, callScriptBrain, fetchBrainContext, brainContextSection, registryThresholds, resolveTemplateId, thumbDesignFor } from './youtube-engine.mjs';
import { bySlug } from './yt-brands/brands.mjs';
// P5-T2e (D15/AC-P5-15/16): the doc lane's template reads — the assigned doc
// template's section plan and the foreign-format loud skip. Pure helpers: this
// module executes top-level code, so the logic lives in lib/ for the suite.
import { docStoryPlan, docStoryPlanLines, docHookSpec, foreignDocFormat, skipForeignDocFormat } from './lib/doc-template.mjs';
import { resolveStyle, applyDocStyle, resolveQuality } from './lib/script-styles.mjs';
import { isSpeechTemplate } from './lib/speech-reel.mjs';
import { isQuietTemplate, quietPhotoTitle, quietThumbText } from './lib/quiet-plan.mjs';
import { keepToFacts, quietWrite } from './lib/quiet-write.mjs';
import { isSimpleTemplate } from './lib/simple-plan.mjs';
import { simpleWrite } from './lib/simple-write.mjs';
import { SIMPLE_LONG_BANK } from './channels/yt-bot/scripts/long.mjs';
import { isPageTemplate } from './lib/page-plan.mjs';
import { PAGE_LONG_BANK } from './lib/page-long-bank.mjs';
import { pageWrite } from './lib/page-write.mjs';
import { isCompassTemplate } from './lib/compass-plan.mjs';
import { compassBank, compassWrite } from './lib/compass-write.mjs';
import { isUrduTemplate } from './lib/urdu-script.mjs';
import { nextUrduDoc, tellBankEmpty, urduDocMeta } from './lib/urdu-lane.mjs';
import { QUIET_BANK, finishedPackaging, finishedScript, nextFinished } from './lib/quiet-bank.mjs';
import { quietPack, quietSubject, quietTheme } from './lib/quiet-subjects.mjs';
import { speechLongTheme, speechLongTitle } from './lib/speech-short.mjs';
import { usedSources } from './lib/used-sources.mjs';
import { dropCopied, speechPack } from './lib/speech-themes.mjs';
import { patternTitle, realMinutes } from './lib/speech-titles.mjs';
import { plainEnglishReport } from './lib/plain-english.mjs';
// #106 INCIDENT: the doc lane's frame helpers as pure lib functions — the
// TRANSPARENT chapter lower-third (the old opaque card covered the b-roll
// under overlay=0:0) and the fail-closed b-roll gate (zero clips = refuse).
import { chapterLowerThirdSvg, docBrollGate } from './lib/doc-frames.mjs';
// STORYBOOK doc lane (spec docs/superpowers/specs/2026-11-04-storybook-doc-lane-spec.md):
// the assigned template's story_structure.doc_render === 'storybook' flips the
// visual layer to the DocV2 vox engine (the owner's wanted look — the reference
// BFCa-bRy-3M style). Pure helpers live in lib/doc-storybook.mjs; photos ride
// the same Pexels→Pixabay lane make-longform proves, in portrait for the cards.
import { heldLinePrompt, photoSearchPrompt, docRenderOf, docPresentation, edgeVoiceFor, buildStorybookBeats, timeBeats, buildStorybookDoc, storybookPhotoGate, photoQueryFor, heroQueryFor, srtFromBeats, planStoryDirectives, planEntityDirectives, entityDomainFor, planShots, shotQueriesFor, assignShotClips, storybookBrollGate } from './lib/doc-storybook.mjs';
import { docBurnsCaptions } from './lib/clipper.mjs';
import { fetchPhoto, fetchPhotoPixabay } from './explainer/assets-photos.mjs';
// REGISTRY_META is registry DATA keyed by the ONE identity string (D19) — the
// doc lane reads the ASSIGNED template's own block (no family fallback).
import { REGISTRY_META } from './studio/lib/template-registry.data.js';
const { recentUploadTitles, findDup } = await import('./lib/dup-gate.mjs');
const { resolveBrand } = await import('./lib/brand-resolve.mjs');

import { resolveBinary } from './lib/ffmpeg.mjs';
import { applyChannelKeys } from './lib/channel-keys.mjs';
// #106 T3 (S2): upload intents — the note before any videos.insert (D5), the
// two-step resumable upload (D6), the run-start open-intent resolution (D7a).
// #106 T5c: nextFutureSlotISO recomputes publishAt per D8 on the review seams
// (generate-only save + the resume's pre-render AC-P4-19 guard).
import { getUploadIntentStore, uploadWithIntent, recoverOpenIntents, makeFindByTitle, oauthAccessToken, slotISOOnDate, nextFutureSlotISO } from './lib/upload-intents.mjs';
// #106 T5c: the review-seam flag parser (pure module — the env travels ONLY on
// gated/approval runs; unset = byte-identical legacy path).
// #106 P5 T5d (D4/AC-P5-4): the doc upload DESCRIPTION's machine append
// (appendDisclaimers) and the doc template's declared chain
// (declaredDisclaimers) — the same unconditional append the shorts lanes wire
// at their snippets.
import { flagOn, appendDisclaimers, declaredDisclaimers } from './lib/review-seams.mjs';
import { loadEnv } from './lib/env.mjs';
import { voiceProfileFor, voiceSettingsFor, edgeRate } from './lib/voice-profile.mjs';
import { renderDiagramEpisode, isDiagramPlanReply } from './lib/diagram-episode.mjs';
loadEnv();
const FF = resolveBinary('ffmpeg');
const FP = resolveBinary('ffprobe');
const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));



const slug = process.argv[2];
const FORCE = process.argv.includes('--force');
// "Ask the factory" (2026-11-23): the owner's topic for ONE documentary
// (workflow FACTORY_TOPIC, manual single-channel dispatch, lane doc), sanitised
// by the shared planner module. Unset = null: no import, the theme is
// researched exactly as before.
const FACTORY_DOC_TOPIC = process.env.FACTORY_TOPIC
  ? (await import('./studio/lib/factory-plan.mjs')).factoryTopicFor('doc', process.env)
  : null;
const b = (await resolveBrand(slug)) || bySlug[slug];
if (!b) { console.error('unknown slug (no legacy kit and no registry entry):', slug); process.exit(1); }
// T5c round 1 (IMPORTANT 2): the page-like object getTopicClip expects — the
// same shape yt-daily builds (yt-daily.mjs). This module has referenced
// `page()` since e7fb691 without defining it: every chapter's ReferenceError
// was swallowed by the per-chapter try/catch, so doc chapters have silently
// rendered flat backgrounds with no Pixabay b-roll ever since.
const page = () => ({ id: 'yt-' + slug, ytSlug: slug, name: b.label, niche: b.niche, ytBrand: b });
// #102 BYOK: this channel's own provider keys (encrypted yt-mcp/channel-keys.json)
// replace the shared keys so the doc chain burns per-channel quota, not one shared pool.
applyChannelKeys(slug);

// #106 T5c (S4) — the DOC lane's review seams, threaded by channel-pipeline.mjs's
// T5 gate (env travels ONLY on gated/approval runs; unset = byte-identical
// legacy path — this is how clips-source channels close the approval loop):
//   REVIEW_GENERATE_ONLY    the gate held with no approved script — run the doc
//                           generation exactly as today (brain walk + dedupe
//                           gates), persist the survivor awaiting_review, then
//                           STOP before any TTS/music/render/upload;
//   PIPELINE_RESUME_JOB_ID  an approval dispatched resume=<held job id> — render
//                           the doc from the STORED script input, never re-generate.
const GENERATE_ONLY = flagOn(process.env.REVIEW_GENERATE_ONLY);
const RESUME_SCRIPT_JOB = String(process.env.PIPELINE_RESUME_JOB_ID || '').trim();
// Creator City Phase 1 (FEEDBACK item O): production-station marks
// (lib/station-recorder.mjs) on the pipeline's job, threaded as
// PIPELINE_JOB_ID. Best-effort by contract — never throws, time-boxed, and a
// silent no-op without a job id (local runs: nothing imported).
const STATION_JOB = String(process.env.PIPELINE_JOB_ID || '').trim();
let stations = null;
if (STATION_JOB) { try { stations = (await import('./lib/station-recorder.mjs')).makeChildStations(STATION_JOB); } catch { stations = null; } }
const station = async (key, status, error = null) => { if (stations) await stations.station(key, status, error); };
const failOpenStations = async (e) => { if (stations) await stations.failOpen(e); }; // running stations → failed
const resetStations = async (keys) => { if (stations) await stations.reset(keys); }; // a lane starts clean

// 09-20: per-channel state files are the source of truth (lib/state.mjs)
const loadState = () => loadAllStates();

// ---------- script brain: the capability registry (lib/ai-adapter.mjs) ----------
// #104 Task 6 (AC-P2-10): the hand-coded Gemini -> Groq -> Cloudflare chain is
// GONE — provider order/fallback belongs to routeAndCall('script-gen') now
// (channel routes -> workspace default -> catalog baseline; per-channel vault
// keys and usage_events are the adapter's job). Caller-owned and untouched:
// the LONG_PROMPT contract, validEpisode shape validation, and the 3-walk
// escalation (walk 2+ appends groq's old raw-JSON-only suffix chain-wide).
// Throws on total failure exactly as before — the run exits nonzero and the
// episode is picked up on the next doc day.
function validEpisode(p) {
  return p?.title && Array.isArray(p.chapters) && p.chapters.length >= 5 &&
    p.chapters.every(c => (c.text || '').split(/\s+/).length >= 70) && p.intro && p.outro;
}
// #105 Task 7 — the doc lane's /dedupe chunks: the whole episode as ONE
// pooled chunk, the same shape the backfill corpus (lf-*.json docs) is
// embedded with, so similarity compares like-for-like.
const docDedupeChunks = (p) => [{
  chunk_kind: 'pooled',
  text: [p.title, p.intro, ...(Array.isArray(p.chapters) ? p.chapters : []).map(c => c?.text || ''), p.outro]
    .filter(Boolean).join('\n'),
}];
async function llmScript(prompt, topic, templateId = null, half = null) {
  if (!half && isQuietTemplate(REGISTRY_META[templateId])) return quietWrite(prompt, (p, ok) => llmScript(p, topic, templateId, ok), { log: console.log }); // QD7b: two halves
  if (!half && isSimpleTemplate(REGISTRY_META[templateId])) return simpleWrite(prompt, (p, ok) => llmScript(p, topic, templateId, ok), { log: console.log }); // SE7b: two turns
  if (!half && isPageTemplate(REGISTRY_META[templateId])) return pageWrite(prompt, (p, ok) => llmScript(p, topic, templateId, ok), { log: console.log }); // MP18: two turns
  if (!half && isCompassTemplate(REGISTRY_META[templateId])) return compassWrite(prompt, (p, ok) => llmScript(p, topic, templateId, ok), { log: console.log }); // CD12: two turns
  const jobId = `deepdive:${slug}:${today()}`;
  // #105 Task 7 — /context BEFORE prompt assembly (no-op unless the brain is
  // enabled AND reachable; disabled = byte-identical committed prompt).
  const ctx = await fetchBrainContext({ channel: slug, kind: 'doc', topic, jobId });
  // P5-T2e (D15/AC-P5-15): the channel's ONE active template assignment
  // (resolved at run start) threads here — thresholds, the dedupe identity,
  // and the review-class derivation all read the template's own DATA. The
  // class derivation is the doc lane's OWN dedupe tiering (finance => BLOCK
  // fails closed, non-finance => today's WARN-downgrade): the pipeline's hold
  // already happened upstream, before this process was spawned. Unassigned
  // (null) = D8 defaults, non-finance tiered — byte-identical.
  const docGate = registryThresholds(templateId);
  if (templateId) {
    console.log(`[long] template ${templateId}: review class [${(docGate.reviewRequired || []).join(', ') || 'none'}] — dedupe thresholds ${docGate.variation}/${docGate.crossChannel}${docGate.financeGated ? ' (finance fail-closed)' : ' (non-finance WARN-downgrade)'}`);
  }
  const res = await callScriptBrain({
    slug,
    jobId,
    prompt: ctx && ctx.length ? prompt + brainContextSection(ctx) : prompt,
    isValidJson: half || validEpisode,
    maxAttempts: half ? 2 : 3,
    suffix: '\nReply with the raw JSON object ONLY.',
    dedupe: {
      channel: slug,
      kind: 'doc',
      templateId,
      threshold: docGate.variation,
      crossThreshold: docGate.crossChannel,
      financeGated: docGate.financeGated,
      toChunks: docDedupeChunks,
    },
  });
  if (res.ok) {
    console.log(`[long] ${res.provider} script OK (${res.parsed.chapters.length} chapters${res.walk > 1 ? `, attempt ${res.walk}` : ''})`);
    return { ...res.parsed, provider: res.provider };
  }
  console.log(`[long] script brain exhausted (${res.error})`);
  throw new Error('all script providers failed');
}

// P5-T2e (D15/AC-P5-16): the LAST line is the shape directive — the hardcoded
// 8-chapters default when no doc plan is assigned (byte-identical), the
// assigned doc template's section plan (chapter count + word floor, clamped
// onto the validEpisode contract) when one is. The JSON contract line above
// it is the immutable episode shape and never changes.
// 2026-11-28 (owner: "the voice feels like you are reading, not storytelling" — all
// channels): the words decide most of that. A narrator TELLS one listener a story;
// an essay is read. Pinned in tests/storybook-flow.test.mjs.
const STORYTELLER_RULES = `HOW IT MUST SOUND — told out loud by one storyteller to one listener, never read like an article:
- Open chapters on a moment, not a definition: a time, a place, a person doing something ("Before dawn. The camp is still asleep."). A made-up scene starts with "Imagine".
- Talk to the listener as "you". Ask them a question now and then, and let the next line answer it.
- Mix very short lines with longer ones. A short line lands the point ("Nobody noticed." / "That was the mistake.").
- Hold back: hint what is coming ("But that is not what saved him.") and pay it off later in the chapter.
- Use spoken links between ideas ("So...", "And here is the strange part.", "Now think about that."), never "Firstly", "In conclusion", "It is important to note", "Furthermore".
- No lists read out, no headings in the text, no brackets. Every sentence must sound natural when spoken aloud.`;
// Script Intelligence (the script-intelligence spec, template styles): the template's resolved script_style, set once before the script is
// written. null (every template today) = LONG_PROMPT returns exactly the text below, byte for byte.
let DOC_STYLE = null;
let DOC_BRIEF = null; // the research brief block (lib/research-brief.mjs); null unless the template sets quality.research
const LONG_PROMPT = (b, theme, docPlan = null) => applyDocStyle(`You write premium long-form YouTube documentary episodes for "${b.label}" (Niche: ${b.niche}), in the style of top ${b.authority} channels for a US audience.
Episode theme: ${theme}.
STRICT RULES: every chapter delivers concrete, specific ${b.niches[0]} insight — stories, mechanisms, numbers, mistakes, consequences. NO generic motivation, NO repetition between chapters. Documentary storytelling: each chapter opens a tension and closes a payoff.
${STORYTELLER_RULES}
Return ONLY valid JSON:
{"title":"episode title <=60 chars, curiosity gap","intro":"${docHookSpec(docPlan) || '2 sentence cold-open that sets stakes'}","chapters":[{"title":"<=40 chars","text":"120-150 words of spoken-style narration"}],"outro":"2 sentences with a natural subscribe push"}
${docPlan ? docStoryPlanLines(docPlan) : 'Exactly 8 chapters. Every chapter text MUST be 120-150 words.'}`, DOC_STYLE, { storytellerRules: STORYTELLER_RULES, brief: DOC_BRIEF });

function sh(args, timeout = 900000) {
  try {
    execFileSync(FF, args, { stdio: ['ignore', 'ignore', 'pipe'], timeout });
  } catch (e) {
    console.error('[long] FFMPEG FAILED: ' + args.join(' ').slice(0, 400));
    console.error('[long] stderr: ' + String(e.stderr || e.message).slice(0, 300));
    throw e;
  }
}
function probeDur(f) { return parseFloat(execFileSync(FP, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).trim()); }
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

function wrapCenter(text, size, maxChars, startY, lineHeight, maxLines) {
  const words = String(text || '').split(/\s+/);
  const lines = []; let cur = '';
  for (const w of words) { if ((cur + ' ' + w).trim().length <= maxChars) cur = (cur + ' ' + w).trim(); else { if (cur) lines.push(cur); cur = w; } }
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines).map((l, i) => `<text x="960" y="${startY + i * lineHeight}" text-anchor="middle" font-family="Oswald" font-weight="700" font-size="${size}" fill="#FFFFFF">${esc(l)}</text>`).join('\n  ');
}

// ---------- premium frames ----------
function frameSvg(inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080">
  <defs><style>${EMBEDDED_FONTS_CSS}</style>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${b.bg}"/><stop offset="1" stop-color="#000000"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="40%" r="75%">
      <stop offset="0%" stop-color="${b.accent}" stop-opacity="0.20"/><stop offset="100%" stop-color="${b.bg}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1920" height="1080" fill="url(#g)"/>
  <rect width="1920" height="1080" fill="url(#glow)"/>
  ${inner}
</svg>`;
}
async function introCard(title) {
  const inner = `
  <text x="960" y="360" text-anchor="middle" font-family="Oswald" font-weight="500" font-size="38" letter-spacing="14" fill="${b.accent}">${esc(b.eyebrow)}</text>
  <rect x="810" y="400" width="300" height="6" fill="${b.accent}"/>
  ${wrapCenter(title, 92, 24, 470, 106, 3)}
  <text x="960" y="930" text-anchor="middle" font-family="Oswald" font-weight="400" font-size="32" letter-spacing="6" fill="#FFFFFF" fill-opacity="0.65">${esc(b.label.toUpperCase())} • DAILY EPISODE</text>`;
  const f = `demos/deepdive-${slug}/card-intro.png`;
  await sharp(Buffer.from(frameSvg(inner)), { density: 96 }).png().toFile(f);
  return f;
}
async function chapterLowerThird(num, title) {
  // #106 INCIDENT (DEFECT 2): the card built on frameSvg — TWO FULL-FRAME
  // OPAQUE rects (gradient + glow) — and segment() composites it overlay=0:0,
  // so the card covered the chapter b-roll 100%: black docs with voice. The
  // lower-third is now a TRANSPARENT overlay (lib/doc-frames.mjs) — only the
  // bottom band, the accent bar, and the text are painted; the b-roll shows
  // through. frameSvg stays opaque for the intro/end cards (static gradient
  // cards by design).
  const f = `demos/deepdive-${slug}/lt-${num}.png`;
  // NO density option: at 96 the SVG rasterizes 2560x1440 (96/72 scaling) and
  // segment()'s unscaled overlay would push the band below the 1080 canvas —
  // the default 72 dpi renders the intrinsic 1920x1080 exactly.
  await sharp(Buffer.from(chapterLowerThirdSvg({ num, title, accent: b.accent }))).png().toFile(f);
  return f;
}
async function endCard() {
  const inner = `
  <text x="960" y="420" text-anchor="middle" font-family="Oswald" font-weight="500" font-size="36" letter-spacing="12" fill="${b.accent}">DAILY EPISODES</text>
  ${wrapCenter('Subscribe — tomorrow, same time.', 72, 24, 540, 86, 2)}
  <text x="960" y="880" text-anchor="middle" font-family="Oswald" font-weight="700" font-size="52" letter-spacing="6" fill="${b.accent}">${esc(b.label.toUpperCase())}</text>
  <text x="960" y="960" text-anchor="middle" font-family="Oswald" font-weight="400" font-size="30" letter-spacing="4" fill="#FFFFFF" fill-opacity="0.6">${esc(b.handle)} • ${esc(b.kwShort.toUpperCase())}</text>`;
  const f = `demos/deepdive-${slug}/card-end.png`;
  await sharp(Buffer.from(frameSvg(inner)), { density: 96 }).png().toFile(f);
  return f;
}
async function renderCard(cardPng, audioFile, outFile, dur) {
  sh(['-y', '-loop', '1', '-i', cardPng, '-i', audioFile,
    '-filter_complex', `[0:v]scale=1920:1080,fps=30,format=yuv420p,fade=t=in:st=0:d=0.5,fade=t=out:st=${Math.max(0, dur - 0.6).toFixed(2)}:d=0.6[v]`,
    '-map', '[v]', '-map', '1:a', '-t', String(dur), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-ac', '2', outFile]);
}
function narrate(text, num) {
  const base = `demos/deepdive-${slug}/narr-${num}`;
  fs.writeFileSync(`${base}.txt`, text, 'utf8');
  execFileSync('python', ['youtube-flow/narrate.py', `${base}.txt`, `${base}.mp3`, `${base}.words.json`],
    { stdio: ['ignore', 'ignore', 'pipe'], timeout: 240000, env: { ...process.env, YT_KOKORO_VOICE: b.voice || 'am_michael', YT_TTS_EDGE_VOICE: b.voice || 'en-US-ChristopherNeural', YT_KOKORO_SPEED: '0.92' } });
  fs.rmSync(`${base}.txt`, { force: true });
  fs.rmSync(`${base}.words.json`, { force: true });
  const metaPath = `${base}.mp3.meta.json`;
  let audio = `${base}.mp3`;
  if (fs.existsSync(metaPath)) {
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    audio = meta.audio || audio;
  }
  return audio;
}
function segment(cardPng, clipFile, audioFile, outFile, dur, drift = false) {
  const pan = drift ? `crop=1920:1080:x='(in_w-1920)*min(t/${(dur / 2).toFixed(1)},1)':y=0,` : '';
  const filters = clipFile
    ? `[0:v]scale=2304:-2,${pan}fps=30,format=yuv420p[bg]`
    : `[0:v]fps=30,format=yuv420p[bg]`;
  const inputs = clipFile
    ? ['-stream_loop', '-1', '-i', clipFile, '-i', audioFile, '-i', cardPng]
    : ['-f', 'lavfi', '-i', `color=c=0x0c0c0e:s=1920x1080:r=30`, '-i', audioFile, '-i', cardPng];
  sh([...inputs,
    '-filter_complex', `${filters};[bg][2:v]overlay=0:0[v]`,
    '-map', '[v]', '-map', '1:a', '-t', String(dur),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-ac', '2', outFile]);
}

// ---------- render + ship (one path for the normal doc day AND the review resume) ----------
// #106 T5c: the render+upload tail moved verbatim into ONE function so the
// resumed doc run consumes the exact same path (the resume rebuilds the script
// from the STORED input and calls this). The early process.exit(0) lanes became
// returns so a caller can tell "shipped" from "refused": the normal path
// ignores the result and the module ends right after (identical behavior), the
// resume maps a refusal to exit 1 with the script left approved.
// Script Intelligence (owner 2026-12-19 "turn on descriptions and tags too"): the packaging record of the script being
// shipped — from the stored approved script on a resume, from this run's packaging call otherwise. Read by shipEpisode.
let DOC_PACKAGING = null;
async function renderAndShipEpisode(script, { yt, auth, intents, longSeed = null, reviewScript = null, docTemplateId = null, docDisclaimerBlock = null } = {}) {
  // STORYBOOK LANE (spec SB-1/SB-12): the ASSIGNED template's own DATA picks
  // the visual layer — story_structure.doc_render === 'storybook' renders the
  // DocV2 vox engine (the reference's editorial storybook look); any other
  // value/absent key falls through to the legacy b-roll lane below,
  // byte-identical. The branch reads the template INSIDE renderAndShipEpisode
  // so the review-resume path (which re-enters here with the APPROVED row's
  // template_id and the STORED script — zero generation calls) picks the same
  // lane its owner approved. Both lanes end in shipEpisode (SB-11) — the
  // upload tail is shared verbatim.
  const sbMeta = docTemplateId ? (REGISTRY_META[docTemplateId] || null) : null;
  // LIVING DIAGRAM LANE (step 1, docs/qa/step1-mr-voice-moneyflow-qa.md D1-D5):
  // story_structure.doc_render === 'diagram' renders the approved words as a
  // Living Diagram. ANY failure (plan / voice / cues / render) alerts and falls
  // back to the storybook look for THIS episode (D4) — the upload is never lost to
  // the new lane. Only the VISUALS are inside the try: an upload error is not a
  // render failure and must never trigger a second render.
  if (docRenderOf(sbMeta) === 'diagram') {
    const pres = docPresentation(sbMeta, b);
    let visuals = null;
    // the diagram engine voices AND renders inside one call — the two
    // stations open and close together (a failure falls back to storybook,
    // which re-opens them)
    await station('voice', 'running');
    await station('render', 'running');
    try {
      visuals = await renderDiagramEpisode({
        root: HERE, slug, script, pres,
        kit: { ...b, voiceProfile: voiceProfileFor(slug), voiceSpeed: voiceSettingsFor(slug).speed },
        workDir: `demos/deepdive-${slug}`,
        call: async (prompt) => {
          const res = await callScriptBrain({
            slug, jobId: `diagram:${slug}:${today()}`, prompt,
            isValidJson: isDiagramPlanReply,
            maxAttempts: 2, suffix: '\nReply with the raw JSON object ONLY.',
          });
          return res.ok ? res.parsed : null;
        },
        pickMusic: (mood, o) => pickApprovedTrack(APPROVED_MUSIC[slug] || [], mood, o),
      });
      if (visuals) {
        await station('voice', 'succeeded');
        await station('render', 'succeeded');
      }
    } catch (e) {
      if (isUrduTemplate(sbMeta)) throw e; // UP11: no other look can speak or write Urdu
      if (isCompassTemplate(sbMeta)) { // CD9: nothing half made and no other look; an approved script stays approved
        const reason = String(e?.message || e).slice(0, 300); console.error(`[compass] FAILED — ${reason} — nothing is published`);
        await station('voice', 'failed', reason).catch(() => {}); await station('render', 'failed', reason).catch(() => {}); throw e;
      }
      // deck fallback guard (docs/superpowers/specs/2026-12-24-deck-fallback-guard.md FG2): a plan that is mostly
      // title cards (provider outage) is HELD — no storybook fallback, no upload; the run records the doc as failed
      // and an approved script stays approved (Studio > Review > Redispatch once the AI answers again).
      if (e && e.code === 'DECK_PLAN_FALLBACKS') {
        const why = String(e.message || e).slice(0, 300);
        console.error(`[diagram] HELD — ${why} — not rendered, not published`);
        await station('voice', 'failed', 'held: planner outage (fallback guard)').catch(() => {});
        await station('render', 'failed', 'held: planner outage (fallback guard)').catch(() => {});
        try {
          const { emitWarning, getDefaultWarningsStore } = await import('./lib/warnings-store.mjs');
          const ws = await getDefaultWarningsStore();
          if (ws) await emitWarning(ws, {
            channel_id: slug, severity: 'action_required', code: 'deck_plan_held',
            title: `Today's long video was held — the AI planner did not answer for most scenes`,
            explanation: 'The scene planner got no answer from the AI providers (busy or out of quota) for most of the video, so it would have been mostly plain title cards. It was not made or published. The approval still stands, and it is retried automatically later today (up to 2 more tries, at least 90 min apart, only while the AI providers answer).',
            evidence: why,
            recommended_action: 'Nothing to do now: it retries by itself. Only if a "held 3 times today" alert follows, press Redispatch on the approved script in Studio > Review tomorrow (Gemini resets at 08:00 UTC).',
            auto_verifiable: false, dedupe_key: `${slug}:deck_plan_held:${today()}`,
          });
        } catch { /* the run still fails below — the doc_render_failed warning covers it */ }
        throw e;
      }
      const why = String((e && e.message) || e).slice(0, 300);
      console.error(`[diagram] FAILED — ${why} — falling back to the storybook look for this episode`);
      try {
        const { sendAlert } = await import('./lib/ntfy-alert.mjs');
        await sendAlert({
          kind: 'warning',
          channel: slug,
          title: 'the animated look failed - using the storybook look instead',
          message: `The living-diagram render did not work this time, so this episode is being made in the older storybook style. It still ships; it just looks different from what you have been seeing.`,
          action: 'Nothing to do for this one. If it repeats, check the diagram setup.',
          details: why,
        });
      } catch { }
      // 2026-11-27: also a row in the panel (Inbox) — a phone push alone was missed
      // and the owner saw the channel "still using the old template"
      try {
        const { emitWarning, getDefaultWarningsStore } = await import('./lib/warnings-store.mjs');
        const ws = await getDefaultWarningsStore();
        if (ws) await emitWarning(ws, {
          channel_id: slug, severity: 'warning', code: 'template_fallback',
          title: `Today's long video was made in the storybook look, not ${docTemplateId || 'its template'}`,
          explanation: 'The channel’s own template could not be made this time, so the video was made in the storybook look to keep the slot.',
          evidence: why, recommended_action: 'Nothing to do if this is rare. If it repeats, open Runs and check the voice/render step.',
          auto_verifiable: false, dedupe_key: `${slug}:template_fallback:${today()}`,
        }, { sendAlert: async () => ({ channel: 'none', ok: true }) });
      } catch { }
    }
    return shipEpisode(script, {
      yt, auth, intents, longSeed, reviewScript, docTemplateId, docDisclaimerBlock,
      ...(visuals || (await renderStorybookVisuals(script, pres))),
    });
  }
  if (docRenderOf(sbMeta) === 'storybook') {
    return shipEpisode(script, {
      yt, auth, intents, longSeed, reviewScript, docTemplateId, docDisclaimerBlock,
      ...(await renderStorybookVisuals(script, docPresentation(sbMeta, b))),
    });
  }
  // P5 T5d: docTemplateId = the doc template whose declared disclaimers the
  // upload description machine-appends; docDisclaimerBlock = the APPROVED
  // row's stored block, which wins VERBATIM on a resume (round 1 FIX 1).
  // Threaded per call site: the resolved assignment on the normal doc day, the
  // APPROVED ROW's own template_id + stored block on a resume (this tail runs
  // before the module-scope docTemplateId below is resolved, so the resume can
  // only name its row's template).
  fs.mkdirSync(`demos/deepdive-${slug}`, { recursive: true });
  const work = `demos/deepdive-${slug}`;
  const segs = [];
  let total = 0;

  // intro: title card with cold-open narration
  // (narration is interleaved with the segment renders: voice + render open together)
  await station('voice', 'running');
  await station('render', 'running');
  const introNarr = narrate(script.intro, 'intro');
  const introDur = Math.max(6, probeDur(introNarr) + 0.8);
  await renderCard(await introCard(script.title), introNarr, `${work}/seg-00.mp4`, introDur);
  segs.push({ file: `${work}/seg-00.mp4`, dur: introDur });
  total += introDur;

  // chapters: b-roll + lower-third + narration
  let chaptersWithClips = 0;
  for (let i = 0; i < script.chapters.length; i++) {
    const ch = script.chapters[i];
    console.log(`[long] chapter ${i + 1}/${script.chapters.length}: ${ch.title}`);
    const narr = narrate(ch.text, i + 1);
    const dur = Math.max(14, probeDur(narr) + 1.4);
    const seg = `${work}/seg-${String(i + 1).padStart(2, '0')}.mp4`;
    // #106 INCIDENT (DEFECT 1 hardening): a failed fetch is LOGGED, never
    // swallowed — the e7fb691 undefined-`page` ReferenceError died silently in
    // the old bare `catch { }` for every doc ever rendered.
    let clip = null;
    try { clip = await getTopicClip(page(), { headline: ch.title }); }
    catch (e) { console.log(`[long] WARN chapter ${i + 1} b-roll fetch failed: ${String(e?.message || e).slice(0, 90)}`); }
    if (clip) chaptersWithClips++;
    else console.log(`[long] WARN chapter ${i + 1}/${script.chapters.length}: no b-roll — chapter renders on the flat 0x0C0C0E fallback`);
    const lt = await chapterLowerThird(i + 1, ch.title);
    segment(lt, clip?.file || null, narr, seg, dur, true);
    segs.push({ file: seg, dur });
    total += dur;
    console.log(`  ✓ ${dur.toFixed(0)}s`);
  }

  // #106 INCIDENT BRAKE — the loud fail-closed b-roll gate. The fetches above
  // are best-effort per chapter, but a run where ZERO chapters carry a clip is
  // systemic (dead key, network down, empty search — or a swallowed regression
  // like the undefined-`page` ReferenceError) — exactly the four black Money
  // Rulebook videos. REFUSE before any upload: nonzero exit (the pipeline
  // records the failed step), the slot stays unproduced (deepdiveDate never
  // advances — a fixed next run retries), and the owner is pushed.
  const gate = docBrollGate(script.chapters.length, chaptersWithClips);
  if (!gate.ok) {
    console.error(`[long] FAIL-CLOSED: ${gate.reason}`);
    try {
      const { sendAlert } = await import('./lib/ntfy-alert.mjs');
      await sendAlert({
        kind: 'problem',
        channel: slug,
        title: 'the long video was not made - no background footage',
        message: `The renderer refused to build this video because it found no usable background video for it. Nothing was uploaded, and the slot is still free.`,
        action: 'Check the background-video key and searches, then dispatch the video again. This slot is not used up.',
        details: gate.reason,
      });
    } catch { }
    throw new Error(gate.reason);
  }

  // end card with outro narration
  const endNarr = narrate(script.outro, 'end');
  await station('voice', 'succeeded'); // the last narration is recorded
  const endDur = Math.max(6, probeDur(endNarr) + 1.0);
  const endSeg = `${work}/seg-end.mp4`;
  await renderCard(await endCard(), endNarr, endSeg, endDur);
  segs.push({ file: endSeg, dur: endDur });
  total += endDur;

  // #96 EPISODE SRT — per-chapter word timestamps (narr-*.mp3.meta.json words
  // [{w,s,d}]) mapped onto the episode timeline, so the clips-first lane (#97)
  // can cut sentence-aligned Shorts without re-transcribing. Narration order is
  // intro, chapters 1..n, end — same order as segs.
  const narrNames = ['intro', ...script.chapters.map((_, i) => String(i + 1)), 'end'];
  let srtCursor = 0;
  const srtCues = [];
  for (let i = 0; i < segs.length; i++) {
    try {
      const meta = JSON.parse(fs.readFileSync(path.join(work, `narr-${narrNames[i]}.mp3.meta.json`), 'utf8'));
      srtCues.push(...cuesFromWords(meta.words || [], srtCursor));
    } catch { }
    srtCursor += segs[i].dur;
  }
  fs.writeFileSync(path.join(work, 'episode.srt'), toSrt(srtCues));
  console.log(`[long] SRT: ${srtCues.length} cues -> ${work}/episode.srt`);

  // concat + music bed
  const list = `${work}/concat.txt`;
  fs.writeFileSync(list, segs.map(s => `file '${path.resolve(s.file).replace(/\\/g, '/')}'`).join('\n'));
  const joined = `${work}/joined.mp4`;
  sh(['-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', joined]);
  let music = null;
  // 10-03: channel's own approved pool only. The -stream_loop -1 below already
  // restarts THIS track when it ends — never a second track (user rule).
  try { music = await pickApprovedTrack(APPROVED_MUSIC[slug] || []); } catch { }
  const final = `${work}/episode.mp4`;
  if (music) {
    sh(['-y', '-i', joined, '-stream_loop', '-1', '-i', music.file, '-filter_complex',
      `[1:a]volume=0.09[m];[0:a][m]amix=inputs=2:duration=first:dropout_transition=0[a]`,
      '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', final]);
  } else { fs.copyFileSync(joined, final); }
  await station('render', 'succeeded');

  // Chapter timestamps for the upload description — cumulative segment
  // durations (the storybook lane derives the same lines from its divider
  // beats). The upload tail itself is SHARED: shipEpisode below (SB-11).
  let cum = 0;
  const chapterLines = script.chapters.map((c, i) => {
    const t = cum; cum += segs[i + 1]?.dur || 0;
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')} ${c.title}`;
  });
  return shipEpisode(script, {
    yt, auth, intents, longSeed, reviewScript, docTemplateId, docDisclaimerBlock,
    final, total, chapterLines, music,
    cleanupFiles: [joined, ...segs.map((s) => s.file)],
    captionsBurnt: docBurnsCaptions({ lane: null }), // b-roll + lower-thirds, no captions
  });
}

// ---------- STORYBOOK visual layer (spec 2026-11-04) ----------
// The reference look (DocV2 vox) with the doc lane's structure: script ->
// beats (hero / divider+splits per chapter / end) -> ONE edge_batch TTS call
// (real Edge-TTS WordBoundary timings — the karaoke captions' fuel) ->
// portrait photos per slide (Pexels->Pixabay, pool reuse) -> fail-closed
// photo gate (#106 doctrine: zero photos is systemic) -> timeline -> approved
// music -> DocV2 render (npx remotion render, the make-longform invocation
// this repo's Actions proves) -> episode.srt from the beat words. The upload
// tail is shipEpisode — shared with the legacy lane.
async function renderStorybookVisuals(script, pres) {
  const EXPL = path.join(HERE, 'explainer');
  const PUB = path.join(EXPL, 'public');
  const work = `demos/deepdive-${slug}`;
  fs.mkdirSync(work, { recursive: true });
  const audioDir = path.join(PUB, 'lf-audio', slug);
  const photoDir = path.join(PUB, 'lf-photos', slug);
  fs.mkdirSync(audioDir, { recursive: true });
  fs.mkdirSync(photoDir, { recursive: true });
  const IS_WIN = process.platform === 'win32';
  const sOpts = { stdio: 'inherit', shell: IS_WIN };

  // beats (SB-4): hero -> per chapter divider + sentence slides cycling the
  // template's declared layouts (doc_presentation.doc_layouts; absent = splits)
  const hasChapters = pres.hasChapters !== false && pres.has_chapters !== false && script.has_chapters !== false && script.hasChapters !== false;
  const beats = buildStorybookBeats(script, {
    followLine: `Follow ${pres.brand} for more.`,
    docLayouts: pres.docLayouts,
    hasChapters,
    // P8 (doc-layouts-qa): one held line per chapter + the chapter's footage searches — template DATA
    heldLine: pres.onScreen === 'held-line',
    // D4 (spec 2026-12-23-qq-quote-only.md): only the quote / key line on screen, with who said a quote — template DATA
    quoteOnly: pres.textCards === 'quote_only',
    footageAvoid: pres.footageAvoid,
    // P9: each sentence slide's photo search from the writer's per-chapter searches — template DATA
    photoSearches: pres.photoSearches === true,
    photoAvoid: pres.photoAvoid,
    opening: pres.opening, // the opening in the video's own look — template DATA
  });
  console.log(`[storybook] ${beats.length} beats (${(script.chapters || []).length} chapters, hasChapters: ${hasChapters})`);

  // TTS (SB-7): one edge_batch call for ALL beats — a real Edge voice (the kit
  // voice when Edge-shaped, else en-US-AndrewNeural; kokoro ids like bm_daniel
  // are NOT edge voices). The #41 text-hash resume cache makes re-runs cheap.
  const spoken = beats.filter((x) => (x.text || '').trim()).map((x) => ({ i: x.i, text: x.text }));
  const inPath = path.join(audioDir, 'tts-input.json');
  fs.writeFileSync(inPath, JSON.stringify(spoken));
  // Step 1 V3 (docs/qa/step1-mr-voice-moneyflow-qa.md): a channel whose kit DATA
  // carries voiceProfile {engine:'kokoro'} narrates with the human voice lane —
  // Kokoro on the runner (no network TTS call to fail), sentence pacing, exact
  // timings — in the Edge batch's file layout (--layout edge_batch). A failing line exits non-zero:
  // the 8-silent-beat incident (MR oXAT8NGLV4Q, 2026-11-16) cannot repeat.
  // No voiceProfile = the Edge path below, byte-identical (V4).
  const prof = voiceProfileFor(slug); // lib/brands.json — the same DATA narrate.py reads
  await station('voice', 'running');
  let tts;
  if (prof) {
    console.log(`[storybook] tts: ${spoken.length} spoken beats, human voice ${prof.voice} (speed ${prof.speed || 1})`);
    tts = spawnSync('python', [path.join(EXPL, 'voice_lines.py'), inPath, audioDir, '--engine', 'kokoro', '--voice', prof.voice,
      '--speed', String(prof.speed || 1), ...(prof.mood ? ['--mood', String(prof.mood)] : []), '--layout', 'edge_batch'], sOpts);
  } else {
    const voice = edgeVoiceFor(pres.voice || b.voice); // template voice wins; kit falls back
    console.log(`[storybook] tts: ${spoken.length} spoken beats, voice ${voice}`);
    const rate = edgeRate(voiceSettingsFor(slug).speed, -2); // the Voice drawer's Speed (2026-11-28)
    console.log(`[storybook] voice speed ${rate}`);
    tts = spawnSync('python', [path.join(EXPL, 'edge_batch.py'), inPath], { ...sOpts, env: { ...process.env, EXPLAINER_VOICE: voice, EXPLAINER_RATE: rate } });
  }
  if (tts.status !== 0) throw new Error('storybook tts failed'); // the call site closes 'voice' failed
  const durs = JSON.parse(fs.readFileSync(path.join(audioDir, 'tts-durations.json'), 'utf8'));
  await station('voice', 'succeeded');
  // render = photos + timeline + the DocV2 render below
  await station('render', 'running');

  // timeline (SB-6) + doc json (SB-2/SB-15): the flow pacing (short pad,
  // chapter-boundary pause). Timed BEFORE the media so the beats can group
  // into SHOTS (~15-30 s) — the background changes per shot, never per
  // sentence (2026-11-27 owner complaint, QQ).
  const audioFor = (i) => {
    const rel = `lf-audio/${slug}/audio/beat-${String(i).padStart(2, '0')}.mp3`;
    const abs = path.join(PUB, rel);
    return fs.existsSync(abs) && fs.statSync(abs).size > 2048 ? rel : null;
  };
  const { totalMs } = timeBeats(beats, durs, audioFor);
  const shots = planShots(beats);
  console.log(`[storybook] ${shots.length} shots (${shots.map((s) => Math.round(s.ms / 1000) + 's').join(' ')})`);
  const { fetchBestBroll } = await import('./explainer/broll-fetch.mjs');
  const usedClipUrls = new Set(); // no clip repeats across the episode
  // M2 QC18 (docs/superpowers/specs/2026-12-23-m2-visual-qc-shadow.md): where every fetched file came from (provider,
  // id, author, page, licence, words) — read only by the shadow visual QC below; nothing the renderer sees
  const assetSources = new Map();

  // photos (SB-8): portrait stock per split slide — the same lane make-longform
  // proves (Pexels first, Pixabay fallback, niche-word retry, pool reuse), the
  // research doc's "portrait crops for the cards".
  const nicheWords = (Array.isArray(b.niches) && b.niches.length ? b.niches : String(b.niche || '').split(',')).map((x) => String(x).trim()).filter(Boolean);
  const pool = [];
  let poolIdx = 0;
  let photoIdx = 0;
  const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
  // P9 R22: on a photo-search template the closest-described, unused, not-avoided photo wins
  const photoMatch = pres.photoSearches ? { used: new Set(), avoid: pres.photoAvoid } : undefined;
  for (const beat of beats) {
    if (beat.layout !== 'split' && !(beat.layout === 'hero' && beat.opening && pres.background !== 'broll')) continue;
    const outPath = path.join(photoDir, `p-${beat.i}.jpg`);
    const q = beat.photoQuery || photoQueryFor(beat.chapterTitle, nicheWords, photoIdx++);
    if (beat.photoQuery) photoIdx++;
    let r = await fetchPhoto({ key: process.env.PEXELS_API_KEY, query: q, outPath, orientation: 'portrait', match: photoMatch });
    if (!r) r = await fetchPhotoPixabay({ key: process.env.PIXABAY_API_KEY, query: q, outPath, orientation: 'portrait', match: photoMatch });
    if (!r) {
      await sleepMs(2600);
      r = await fetchPhoto({ key: process.env.PEXELS_API_KEY, query: photoQueryFor(beat.chapterTitle, nicheWords, photoIdx + 7), outPath, orientation: 'portrait' });
    }
    if (!r) r = await fetchPhotoPixabay({ key: process.env.PIXABAY_API_KEY, query: nicheWords[photoIdx % nicheWords.length], outPath, orientation: 'portrait' });
    const rel = r ? path.relative(PUB, r.file).split(path.sep).join('/') : null;
    if (rel) { pool.push(rel); beat.photo = rel; if (r.source) assetSources.set(rel, r.source); }
    else if (pool.length) { beat.photo = pool[poolIdx++ % pool.length]; console.log(`[storybook] beat ${beat.i}: pool reuse`); }
    else beat.photo = null;
    await sleepMs(350);
  }

  // Hook media for Beat 0 (opening attention grabber — 95%-100% content matched)
  const heroBeat = beats.find((x) => x.i === 0 && x.layout === 'hero');
  // opening: 'match' (spec 2026-12-26-thumbnail-and-opening-match.md OP4/OP5): the title page is a photo card like every
  // other page, or its own footage shot below — never this full-screen clip
  if (heroBeat && !heroBeat.opening) {
    const heroQuery = heroQueryFor(script.title, script.intro, b.niches, photoQueryFor(script.title || '', nicheWords, 0));

    try {
      const outPath = path.join(photoDir, 'hero-broll.mp4');
      const r = await fetchBestBroll({
        query: heroQuery,
        outPath,
        pexelsKey: process.env.PEXELS_API_KEY,
        pixabayKey: process.env.PIXABAY_API_KEY,
        minDurationSec: 8,
        avoid: pres.footageAvoid, // P8 R18
      });
      if (r) {
        if (r.url) usedClipUrls.add(r.url);
        heroBeat.broll = path.relative(PUB, r.file).split(path.sep).join('/');
        if (r.source) assetSources.set(heroBeat.broll, r.source);
        console.log(`[storybook] beat 0 hook broll set: ${heroBeat.broll} (query: "${heroQuery}")`);
      }
    } catch (e) {
      console.warn(`[storybook] beat 0 hook broll error: ${e.message}`);
    }

    if (!heroBeat.broll) {
      try {
        const outPath = path.join(photoDir, 'hero-photo.jpg');
        let r = await fetchPhoto({ key: process.env.PEXELS_API_KEY, query: heroQuery, outPath, orientation: 'landscape' });
        if (!r) r = await fetchPhotoPixabay({ key: process.env.PIXABAY_API_KEY, query: heroQuery, outPath, orientation: 'landscape' });
        if (r) {
          heroBeat.photo = path.relative(PUB, r.file).split(path.sep).join('/');
          if (r.source) assetSources.set(heroBeat.photo, r.source);
          console.log(`[storybook] beat 0 hook photo fallback set: ${heroBeat.photo}`);
        }
      } catch (e) {
        console.warn(`[storybook] beat 0 hook photo error: ${e.message}`);
      }
    }
  }

  // background: 'broll' (template DATA — doc_presentation.background): ONE
  // stock video clip per SHOT behind the whole runtime, never repeated; every
  // beat of the shot shares it. Keys: process.env after channel-pipeline's
  // applyChannelKeys (per-channel overrides) — the same read as the hero clip.
  // Per-shot fallback: a pool photo (the family pans it), else the family
  // gradient — never black. <50% video coverage warns loudly, never crashes.
  if (pres.background === 'broll') {
    const nicheForShots = nicheWords.length ? nicheWords : String(b.niche || '').split(/[,&]/).map((x) => x.trim()).filter(Boolean);
    const clips = await assignShotClips({
      shots,
      beats,
      used: usedClipUrls,
      fetchBroll: async (o) => {
        for (const f of [o.outPath, o.outPath.replace(/\.mp4$/, '-display.mp4')]) fs.rmSync(f, { force: true }); // never a stale clip from a past episode
        const r = await fetchBestBroll({ ...o, pexelsKey: process.env.PEXELS_API_KEY, pixabayKey: process.env.PIXABAY_API_KEY, avoid: pres.footageAvoid });
        if (r && r.source) assetSources.set(path.relative(PUB, r.file).split(path.sep).join('/'), r.source);
        return r;
      },
      outPathFor: (s) => path.join(photoDir, `shot-${s.k}.mp4`),
      relOf: (f) => path.relative(PUB, f).split(path.sep).join('/'),
      queriesFor: (s) => shotQueriesFor(s, beats, nicheForShots, s.k),
      log: (m) => console.log(`[storybook] broll ${m}`),
    });
    let poolPhoto = 0;
    for (const s of shots) {
      const members = s.beats.map((x) => beats[x]);
      if (members.some((m) => m.broll || m.video || m.photo) || !pool.length) continue;
      const first = members.find((m) => m.layout !== 'chapter' && m.layout !== 'end');
      if (first) first.photo = pool[poolPhoto++ % pool.length]; // fallback 1: a panned photo
    }
    const bgate = storybookBrollGate(clips.total, clips.withVideo);
    console.log(`[storybook] broll: ${clips.withVideo}/${clips.total} shots carry a video clip`);
    if (!bgate.ok) {
      console.warn(`::warning::[storybook] ${slug}: ${bgate.reason}`);
      try {
        const { sendAlert } = await import('./lib/ntfy-alert.mjs');
        await sendAlert({
          kind: 'warning',
          channel: slug,
          title: 'fewer clips than usual - the video still ships',
          message: `Only ${clips.withVideo} of ${clips.total} shots got a video clip, so parts of this episode use still images instead. It still goes out.`,
          action: 'Nothing to do for this one. If it keeps happening, check the clip sources.',
          details: bgate.reason,
        });
      } catch { }
    }
  }

  const slides = beats.filter((x) => x.layout === 'split');
  console.log(`[storybook] photos: ${slides.filter((x) => x.photo).length}/${slides.length} slides set (pool ${pool.length})`);
  // #106 doctrine on the photo lane: a run where ZERO slides carry a photo is
  // systemic (dead key / network down) — refuse BEFORE the render spend. The
  // script stays approved (the resume can re-render after a re-dispatch); a
  // partially covered episode is degraded (text-only slides), not refused.
  // (a broll template's shot clip counts as the slide's media)
  const gate = storybookPhotoGate(slides.length, slides.filter((x) => x.photo || x.broll).length);
  if (!gate.ok) {
    console.error(`[storybook] FAIL-CLOSED: ${gate.reason}`);
    try {
      const { sendAlert } = await import('./lib/ntfy-alert.mjs');
      await sendAlert({
        kind: 'problem',
        channel: slug,
        title: 'the long video was not made - no images for it',
        message: `The renderer refused to build this video because it found no usable photographs at all. Nothing was uploaded, and the slot is still free.`,
        action: 'Check the photo-source keys, then dispatch the video again. This slot is not used up.',
        details: gate.reason,
      });
    } catch { }
    throw new Error(gate.reason);
  }

  // directives on the timed beats (timeBeats ran before the media, above);
  // progressParts = one dash per chapter (the reference's track).
  const directives = planStoryDirectives(beats);
  const entities = planEntityDirectives(beats);
  // step 6: entity LOGOS — a mapped brand's mark fires with its name at the
  // spoken word. Clearbit (free, no key); fail-soft per pop: no mapping or a
  // failed fetch keeps the name-text chip (R11).
  // step 6 chain (research/brand-logos-research-2026-11-05.md), all fail-soft:
  // 1. Simple Icons SVG (crisp, brand's own colors)  2. Google s2 favicon 256
  // 3. the name-text chip (pop.logo unset = R11)
  let logos = 0;
  for (const b of beats) {
    if (b.pop?.kind !== 'entity') continue;
    const domain = entityDomainFor(b.pop.text);
    if (!domain) continue;
    const slug = domain.split('.')[0].toLowerCase();
    const tries = [
      [`cdn.simpleicons.org/${slug}`, `logo-${b.i}.svg`, 'svg', 500],
      [`www.google.com/s2/favicons?domain=${domain}&sz=256`, `logo-${b.i}.png`, 'png', 500],
    ];
    let ok = false;
    for (const [url, fname, kind, minBytes] of tries) {
      try {
        const res = await fetch(`https://${url}`, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < minBytes) throw new Error(`tiny mark (${buf.length}B)`);
        const outPath = path.join(photoDir, fname);
        fs.writeFileSync(outPath, buf);
        b.pop.logo = path.relative(PUB, outPath).split(path.sep).join('/');
        logos++; ok = true;
        break;
      } catch (e) {
        console.log(`[storybook] ${url.split('/')[0]} skip (${b.pop.text}): ${String(e.message).slice(0, 50)}`);
      }
    }
    if (!ok) console.log(`[storybook] logo skip (${b.pop.text} → ${domain}): no source — the name-text chip stays (R11)`);
  }
  if (logos) console.log(`[storybook] directives: ${logos} brand mark(s) attached`);
  let musicRel = null;
  let track = null;
  try { track = await pickApprovedTrack(APPROVED_MUSIC[slug] || [], pres.musicMood); } catch { }
  if (track) {
    musicRel = `lf-audio/${slug}/music.mp3`;
    fs.copyFileSync(track.file, path.join(PUB, musicRel));
    console.log(`[storybook] music: "${track.title}" (${track.feel})`);
  }
  const doc = buildStorybookDoc({ title: script.title, presentation: pres, beats, totalMs, music: musicRel, progressParts: (script.chapters || []).length });
  const jsonPath = path.join(PUB, `lf-${slug}.json`);
  fs.writeFileSync(jsonPath, JSON.stringify(doc, null, 2));
  console.log(`[storybook] timeline: ${(totalMs / 60000).toFixed(1)} min -> ${path.basename(jsonPath)}`);
  // M1 (docs/superpowers/specs/2026-12-23-m1-storyboard-envelope.md SB7): the storyboard beside the doc, shadow only —
  // one log line + storyboard.json in the work dir. Loaded here, inside a try: it can never stop the render.
  let sb = null;
  try {
    const sbm = await import('./lib/storyboard.mjs');
    sb = sbm.shadowStoryboard(() => sbm.storyboardFromStorybook(doc, { pres, slug, hashOf: sbm.assetHasher(PUB) }), { props: doc, toProps: sbm.toStorybookDoc, file: path.join(work, 'storyboard.json'), log: console.log });
  } catch (e) { console.log(`[storyboard] skipped: ${String((e && e.message) || e).slice(0, 200)}`); }
  // M2 (docs/superpowers/specs/2026-12-23-m2-visual-qc-shadow.md QC14): the visual QC, shadow only — checks every
  // picture, writes the findings + credits into storyboard.json, logs one line. The doc above is already written and
  // nothing here touches it; a failure only logs. VISUAL_QC=off turns it off.
  try {
    const vq = await import('./lib/visual-qc-shadow.mjs');
    const au = await import('./lib/asset-usage.mjs');
    await vq.shadowVisualQc(sb, { file: path.join(work, 'storyboard.json'), publicDir: PUB, sources: assetSources, ledgerFile: au.ledgerFile(HERE, slug), log: console.log });
  } catch (e) { console.log(`[visual-qc] skipped: ${String((e && e.message) || e).slice(0, 200)}`); }

  // render (SB-9): deps on first use, browser ensure, then the make-longform
  // DocV2 invocation (concurrency 2 with a concurrency-1 retry).
  if (!fs.existsSync(path.join(EXPL, 'node_modules', 'remotion'))) {
    console.log('[storybook] installing explainer deps (first storybook render on this runner) ...');
    const ci = spawnSync('npm', ['ci'], { cwd: EXPL, ...sOpts });
    if (ci.status !== 0) throw new Error('explainer npm ci failed');
  }
  const ensure = spawnSync('npx', ['remotion', 'browser', 'ensure'], { cwd: EXPL, ...sOpts });
  if (ensure.status !== 0) throw new Error('remotion browser ensure failed');
  const final = path.resolve(work, 'episode.mp4');
  // today: the captioned DocV2 pass (concurrency 2, then 1) and, for a clips channel,
  // the caption-free copy for its Shorts (2026-11-27). Switch STORYBOOK_SINGLE_RENDER
  // on (docs/superpowers/specs/2026-12-24-storybook-single-render.md): ONE footage
  // pass (the caption-free copy) + the caption strip composited on top; any failure
  // falls back to today's captioned render for this episode. Default off = today.
  const { renderStorybookPair, singleRenderOn } = await import('./lib/storybook-single-render.mjs');
  await renderStorybookPair({
    doc,
    jsonPath,
    cleanJson: path.join(PUB, `lf-${slug}-clean.json`),
    final,
    clean: path.resolve(work, 'episode-clean.mp4'),
    strip: path.resolve(work, 'captions-strip.mov'),
    shortsSource: b.shortsSource,
    on: singleRenderOn(slug),
    npx: (args) => spawnSync('npx', args, { cwd: EXPL, ...sOpts }),
    ffmpeg: (args) => spawnSync(FF, args, { stdio: 'inherit' }), // no shell: the filter graph has [ ] and ?
    probe: (file) => {
      const p = spawnSync(FP, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], { encoding: 'utf8' });
      const s = parseFloat(String(p.stdout || '').trim());
      return Number.isFinite(s) ? s : null;
    },
  });

  // SRT (SB-10): the beat words shifted onto the episode timeline — the same
  // cuesFromWords/toSrt the legacy lane feeds; episode.srt lands where the
  // pipeline's tt-lf artifact step already reads it.
  const srt = srtFromBeats(beats, durs);
  fs.writeFileSync(path.join(work, 'episode.srt'), srt);
  console.log(`[storybook] SRT cues -> ${work}/episode.srt`);

  const chapterLines = (script.chapters || []).map((c, i) => {
    const d = beats.find((x) => x.layout === 'chapter' && x.n === i + 1);
    const t = (d ? d.startMs : 0) / 1000;
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')} ${c.title}`;
  });
  console.log(`[storybook] ✅ episode rendered: ${final} (${(totalMs / 1000 / 60).toFixed(1)} min)`);
  await station('render', 'succeeded');
  // P1-fix: CLEAN photo backgrounds for the thumbnails — a storybook frame
  // grab IS a text slide (slide serif text doubled under the headline). Each
  // of the three thumbnail positions fetches its own LANDSCAPE large2x photo
  // (owner directive 2026-11-05: premium, sharp, full scene — portrait slide
  // photos crop hard into the 1280x720 canvas). Fail-soft to the slide photo.
  const photoBeats = beats.filter((x) => x.layout === 'split' && x.photo);
  const thumbPhotos = [];
  for (const p of [0.22, 0.5, 0.75]) {
    const target = totalMs * p;
    let best = null;
    for (const pb of photoBeats) { if (!best || Math.abs(pb.startMs - target) < Math.abs(best.startMs - target)) best = pb; }
    if (!best) continue;
    const outPath = path.join(photoDir, `t-${best.i}.jpg`);
    const titleWords = String(script.title || '').split(/\s+/).map((x) => x.replace(/[^A-Za-z0-9]/g, '')).filter((x) => x.length > 3);
    const q = photoQueryFor(best.chapterTitle, nicheWords, best.i, titleWords.slice(0, 2));
    let r = await fetchPhoto({ key: process.env.PEXELS_API_KEY, query: q, outPath, orientation: 'landscape' });
    if (!r) r = await fetchPhotoPixabay({ key: process.env.PIXABAY_API_KEY, query: q, outPath, orientation: 'landscape' });
    const abs = r ? outPath : path.join(photoDir, `p-${best.i}.jpg`);
    if (fs.existsSync(abs)) thumbPhotos.push(abs);
  }
  return { final, total: totalMs / 1000, chapterLines, music: track, cleanupFiles: [], thumbPhotos, captionsBurnt: docBurnsCaptions({ lane: 'storybook', captions: doc.captions }) };
}

// ---------- SHIP TAIL (SB-11 — shared verbatim by BOTH visual layers) ----------
// Moved verbatim out of renderAndShipEpisode (the legacy body assembles its
// visual layer, then hands off here; the storybook branch hands off after
// renderStorybookVisuals). Only two generalizations: the description's chapter
// lines arrive per-lane (chapterLines) and the cleanup list (cleanupFiles).
async function shipEpisode(script, { yt, auth, intents, longSeed = null, reviewScript = null, docTemplateId = null, docDisclaimerBlock = null, final, total, chapterLines, music = null, cleanupFiles = [], thumbPhotos = [], captionsBurnt = null }) {
  const work = `demos/deepdive-${slug}`;
  // no double subtitles (docs/qa/clip-captions-qa.md): channel-pipeline copies this into lf-meta so
  // the clips lane knows whether episode.mp4 already shows captions (null = not known)
  try { fs.writeFileSync(path.join(work, 'episode-render.json'), JSON.stringify({ captionsBurnt: typeof captionsBurnt === 'boolean' ? captionsBurnt : null })); } catch { }

  // premium thumbnail from a mid-episode frame
  // R4 (red-flags spec): the active doc template's thumb_design drives the
  // frame thumbnail's design (left-stack chip/brandmark/last-word accent/tint).
  // Template values win over the kit accent per the T6 precedence; null td =
  // today's center render byte-identical (R5). docTemplateId is the resolved
  // assignment on the normal doc day and the APPROVED ROW's template on a
  // resume (same threading as the disclaimers block).
  const thumbDesign = thumbDesignFor(docTemplateId);
  if (thumbDesign?.layout === 'speech') script.title = realMinutes(script.title, total); // DS19: the real length, never a guess
  const thumbTitle = (thumbDesign?.layout === 'speech' && DOC_PACKAGING?.thumb_text) || script.title;
  const thumbOpts = { accent: (thumbDesign?.accent) || b.accent, eyebrow: thumbDesign ? (thumbDesign.eyebrow ?? '') : b.eyebrow, thumbDesign, ...(thumbDesign?.layout === 'speech' ? { label: b.label } : {}), ...(['quiet', 'simple', 'page', 'compass'].includes(thumbDesign?.layout) ? { text: quietThumbText(DOC_PACKAGING) } : {}) };
  // TH5 (spec 2026-12-26-thumbnail-and-opening-match.md): a deck's every frame carries words — clean photos instead, when
  // the template asks (thumb_design.photo 'stock'). None found = the frame grab below, as before.
  if (thumbDesign?.layout === 'speech') { // DS12: the checked faces, whatever look the video itself ended up with
    try {
      const { fetchFaces, faceTurn } = await import('./lib/speech-thumb.mjs');
      const faces = await fetchFaces({ dir: work, turn: faceTurn(false), n: Math.max(1, Math.min(6, Number(process.env.REVIEW_THUMB_CANDIDATES) || 1)) });
      if (faces.length) thumbPhotos = faces;
    } catch (e) { console.log(`[long] thumbnail faces skipped (${String(e.message).slice(0, 80)}) — using a frame`); }
  }
  if (thumbDesign?.photo === 'stock' && !(Array.isArray(thumbPhotos) && thumbPhotos.length)) {
    try {
      const { fetchThumbPhotos } = await import('./lib/thumb-photos.mjs');
      fs.mkdirSync(work, { recursive: true });
      thumbPhotos = await fetchThumbPhotos({ title: thumbDesign.layout === 'quiet' ? quietPhotoTitle(script) : script.title, kit: { theme: b.theme, niches: b.niches || [] }, dir: work, n: Math.max(1, Math.min(6, Number(process.env.REVIEW_THUMB_CANDIDATES) || 1)),
        fetchers: [(o) => fetchPhoto({ ...o, key: process.env.PEXELS_API_KEY }), (o) => fetchPhotoPixabay({ ...o, orientation: 'horizontal', key: process.env.PIXABAY_API_KEY })] });
      console.log(`[long] thumbnail photos: ${thumbPhotos.length}`);
    } catch (e) { console.log(`[long] thumbnail photos skipped (${String(e.message).slice(0, 80)}) — using a frame`); }
  }
  const sbPhotos = (Array.isArray(thumbPhotos) ? thumbPhotos : []).filter((p) => fs.existsSync(p));
  await station('thumbnail', 'running'); // closes after thumbnails.set below
  let thumb;
  if (sbPhotos.length) {
    // storybook lane: the episode's OWN portrait photos are clean backgrounds —
    // a mid-video frame grab of a storybook episode IS a text slide (the slide's
    // serif text doubled under the Anton headline). Photos carry no text.
    thumb = await renderYouTubeThumbnail(thumbTitle, sbPhotos[0], thumbOpts);
  } else {
    // b-roll lane (legacy): mid-episode frame grab, unchanged byte-for-byte
    sh(['-y', '-v', 'error', '-ss', String(Math.round(total * 0.35)), '-i', final, '-frames:v', '1', `${work}/frame.jpg`]);
    thumb = await renderYouTubeThumbnail(thumbTitle, `${work}/frame.jpg`, thumbOpts);
  }

  // #106 T5b SEAM 2 (D18/AC-P4-23): WHERE the pipeline's gate enabled picking
  // (REVIEW_THUMB_CANDIDATES from the template DATA), the render emits N
  // candidates staggered across the episode. The upload still proceeds with
  // candidate 1 (M7); the owner picks at Studio > Review. Fail-soft end to end;
  // the env unset = today's single candidate, byte-identical.
  const THUMB_CANDIDATES_N = Math.max(1, Math.min(6, Number(process.env.REVIEW_THUMB_CANDIDATES) || 1));
  if (THUMB_CANDIDATES_N > 1) {
    const docThumbs = [thumb].filter(Boolean);
    try {
      if (sbPhotos.length > 1) {
        for (const p of sbPhotos.slice(1)) docThumbs.push(await renderYouTubeThumbnail(thumbTitle, p, thumbOpts));
      } else {
        for (const pct of [0.22, 0.48]) {
          sh(['-y', '-v', 'error', '-ss', String(Math.round(total * pct)), '-i', final, '-frames:v', '1', `${work}/frame-alt.jpg`]);
          docThumbs.push(await renderYouTubeThumbnail(thumbTitle, `${work}/frame-alt.jpg`, thumbOpts));
          fs.rmSync(`${work}/frame-alt.jpg`, { force: true });
        }
      }
    } catch (e) {
      console.log(`[long] thumb candidates degraded (${String(e.message).slice(0, 60)}) — candidate 1 proceeds`);
    }
    try {
      const seams = await import('./lib/review-seams.mjs');
      const { makeArtifactStore } = await import('./lib/artifact-store.mjs');
      let jobs = null;
      try { jobs = await (await import('./lib/job-store.mjs')).getJobStore(); } catch { }
      // #106 T5c: where a script row exists (the resumed doc's approved row),
      // the candidates are ALSO recorded on it — meta.thumb_candidates is the
      // shape /review reads for the swap. The normal doc day has no row — the
      // artifact index carries them (unchanged).
      const r = await seams.emitThumbCandidates({
        thumbs: docThumbs, artifacts: makeArtifactStore(), jobs,
        jobId: process.env.PIPELINE_JOB_ID || null, step: 'episode',
        scriptStore: reviewScript?.store ?? null, scriptId: reviewScript?.id ?? null,
        log: (m) => console.log(`[review] ${m}`),
      });
      if (r.candidates.length) console.log(`[long] ${r.candidates.length} thumbnail candidates emitted (candidate 1 ships; swap at Studio > Review)`);
    } catch (e) {
      console.log(`[long] thumb candidate indexing degraded (non-fatal): ${String(e.message).slice(0, 60)}`);
    }
  }

  console.log(`[long] ✅ episode rendered: ${final} (${(total / 60).toFixed(1)} min)`);

  // ---------- upload scheduled ----------

  const publishAt = nextSlotOnDays(b.longSlot, docDaysOf(b));

  // #106 P5 T5d (D4/AC-P5-4): the doc template may declare fixed disclaimers —
  // the upload DESCRIPTION gains them machine-appended (code, never the LLM),
  // the same unconditional append the shorts lanes wire at their snippets.
  // Round 1 FIX 1: a RESUMED doc ships the APPROVED row's stored block
  // VERBATIM — a registry edit (or an unreadable data file failing open to
  // null) between approval and this resume can never silently change the
  // compliance text /review showed the owner; rows predating the block fall
  // back to the live chain. Null = nothing declared = byte-identical.
  const docDisclaimers = docDisclaimerBlock
    ? docDisclaimerBlock.split('\n')
    : await declaredDisclaimers(docTemplateId);
  // Round 1 FIX 2: the append's length is resolved BEFORE the base slice so
  // the description RESERVES its headroom — the final payload stays within
  // YouTube's 5000-char cap and the verbatim text is never truncated (never
  // slice after the append).
  const disclaimerAppend = Array.isArray(docDisclaimers) ? docDisclaimers.filter(Boolean).join('\n') : '';
  // E40–E42: a template that declares packaging gets the plain, honest description; else today's text
  const pkg = docPackagingOf(docTemplateId ? REGISTRY_META[docTemplateId] : null);
  const descCap = Math.max(0, 4900 - (disclaimerAppend ? disclaimerAppend.length + 2 : 0));
  const baseDescription = (pkg && pkg.description === 'plain'
    ? packagedDescription({ title: script.title, label: b.label, intro: script.intro, chapterLines, outro: script.outro, hashtags: b.hashtags, docDays: docDaysOf(b), musicCredit: music ? `🎵 ${music.credit}` : null })
    : [`"${script.title}" — a daily ${b.kwShort} episode from ${b.label}.`, '', script.intro, '', ...chapterLines, '', script.outro, `New episodes every day. ${b.hashtags || ''}`, ...(music ? [`🎵 ${music.credit}`] : [])].join('\n')).slice(0, descCap);
  // Script Intelligence (owner 2026-12-19): with quality.packaging on, the upload uses the script's checked description
  // parts and tags; chapters stay real-timing, disclaimers still append below; no checked opening = today's text.
  const seoDesc = DOC_PACKAGING?.mode === 'on' ? seoDescription({ pkg: DOC_PACKAGING, label: b.label, chapterLines, hashtags: b.hashtags, docDays: docDaysOf(b), musicCredit: music ? `🎵 ${music.credit}` : null, sourceText: [script.title, script.intro, ...(script.chapters || []).map((c) => c.text), script.outro].join(' ') }) : null;
  const urdu = isUrduTemplate(REGISTRY_META[docTemplateId]) ? urduDocMeta(script.title) : null; // UP10
  const description = urdu ? urdu.description : seoDesc ? seoDesc.slice(0, descCap) : baseDescription;
  const uploadTags = urdu ? urdu.tags : DOC_PACKAGING?.mode === 'on' && Array.isArray(DOC_PACKAGING.tags) && DOC_PACKAGING.tags.length >= 3 ? DOC_PACKAGING.tags : b.tags.slice(0, 12);
  if (seoDesc) console.log(`[packaging] upload uses the checked description (${description.length} chars) and ${uploadTags.length} tags`);

  // 10-05 DUPLICATE TITLE GATE — the "Musonius Rufus" doc went out twice in two
  // days; a near-dup episode must never upload. Skip WITHOUT marking
  // deepdiveDate so tomorrow's fresh topic can go out cleanly.
  const docDup = findDup(script.title, await recentUploadTitles(yt));
  if (docDup) {
    console.log(`GATE: duplicate episode title "${script.title}" ≈ "${docDup}" — upload skipped`);
    await station('upload', 'skipped', 'duplicate title — upload skipped');
    await station('thumbnail', 'skipped', 'not set — upload skipped');
    return { skipped: 'dup' };
  }

  // #106 T3 (D6/AC-P4-6/7): two-step resumable upload — intent row first (the
  // INSERT mutex), session URI persisted before the first byte, videoId on 201.
  // Minor 7: the intent fingerprints the EXACT uploaded title (sliced, as the
  // resource sends it) so recovery matches the live playlist byte-for-byte.
  const docTitle = packagedTitle(urdu?.title || script.title, b.authority, pkg); // <=100 chars, never cut mid-word; E40: no tail when the template says so
  await station('upload', 'running');
  const up = await uploadWithIntent({
    store: intents, channelId: slug, slotDate: today(), kind: 'doc', slotIdx: 0,
    title: docTitle, jobId: process.env.PIPELINE_JOB_ID || null,
    accessToken: await oauthAccessToken(auth),
    resource: {
      snippet: { title: docTitle, description: appendDisclaimers(description, docDisclaimers), tags: uploadTags, categoryId: '27', defaultLanguage: urdu?.textLanguage || 'en', defaultAudioLanguage: urdu?.language || 'en' },
      status: { privacyStatus: 'private', publishAt, selfDeclaredMadeForKids: false, containsSyntheticMedia: containsSyntheticMediaFor({ answers: scriptDisclosureAnswers(reviewScript), kit: b }) }
    },
    bytes: fs.readFileSync(final), mediaPath: final, publishAt,
    log: (m) => console.log(`[intent] ${m}`),
  });
  if (up.skipProduction && !up.videoId) {
    console.log(`[intent] doc upload skipped (intent conflict or past publishAt — safe direction); retry on the next doc day`);
    await station('upload', 'skipped', 'slot already claimed or publish time passed');
    await station('thumbnail', 'skipped', 'not set — upload skipped');
    return { skipped: 'intent' };
  }
  if (!up.ok) {
    await station('thumbnail', 'skipped', 'not set — upload failed');
    throw new Error(`upload failed: ${up.error}`); // the call site closes 'upload' failed
  }
  const videoId = up.videoId;
  await station('upload', 'succeeded');
  let thumbErr = null;
  await yt.thumbnails.set({ videoId, media: { body: Readable.from(thumb) } }).catch((e) => { thumbErr = e; });
  await station('thumbnail', thumbErr ? 'failed' : 'succeeded', thumbErr);

  // R7 (red-flags QA, the captions gap): the doc lane's SRT rides as YouTube
  // CLOSED CAPTIONS — the same CC behavior as the reference video. Both lanes
  // write episode.srt into demos/deepdive-<slug>/. Fail-soft: a captions
  // failure never fails the upload (warn + continue).
  try {
    const srtPath = path.join('demos', `deepdive-${slug}`, 'episode.srt');
    if (fs.existsSync(srtPath)) {
      await yt.captions.insert({
        part: ['snippet'],
        requestBody: { snippet: { videoId, language: urdu?.language || 'en', name: urdu?.captions || 'English' } },
        media: { body: Readable.from(fs.readFileSync(srtPath, 'utf8')), mimeType: 'text/plain' },
      });
      console.log(`[long] captions uploaded (CC from episode.srt)`);
    } else {
      console.log(`[warn] captions: no episode.srt found — video ships with auto-captions only`);
    }
  } catch (e) { console.log(`[warn] captions: ${String(e.message).slice(0, 90)}`); }

  // #106 T5b SEAM 3 (D14): the video_id write-back — fail-soft; a normal doc
  // day has no script rows (silent no-op), and the kind guard keeps a doc
  // upload from ever stamping a shorts script row. The resumed doc retires BY
  // ID in resumeApprovedDoc (the resumed job id is not the row's job id).
  // 2026-11-21 fix: on that resumed path the generic write-back must NOT run —
  // PIPELINE_JOB_ID is the new run's job (no script row), so it fell to the
  // same-slot fallback and retired TODAY's approved script with the OLD
  // script's video (Secret Fold redispatch consumed "Debt Decoded", which never
  // rendered; same root as Nov 15+16 → oXAT8NGLV4Q).
  if (!reviewScript?.id) try {
    const seams = await import('./lib/review-seams.mjs');
    const { getScriptStore } = await import('./lib/script-store.mjs');
    await seams.writeBackVideoId({
      scriptStore: await getScriptStore(), channelId: slug,
      jobId: process.env.PIPELINE_JOB_ID || null, kind: 'doc', videoId, slotDate: today(),
      log: (m) => console.log(`[review] ${m}`),
    });
  } catch { }

  const st = loadState();
  st[slug] = st[slug] || {};
  // deepdiveDate = TODAY in BOTH paths (safe direction): the doc slot is produced.
  st[slug].deepdiveDate = today();
  if (up.conflict) {
    // Round-1 MAJOR 4: claimed, not re-uploaded (a crashed run's episode is the
    // slot's product). Record ITS fingerprint — this run's narration text
    // belongs to no video and must never be embedded against the claimed id.
    // No FB outbox (wrong content), no seed write (this run's theme never
    // shipped — the next doc day may reuse it for a fresh episode).
    st[slug].deepdiveVideo = { videoId, publishAt, title: up.existing?.title_fingerprint || '', recovered: true };
    st[slug].uploadsToday = nextCounter(st[slug].uploadsToday);
    saveChannelState(slug, st[slug]);
    console.log(`[intent] conflict resolved: ${videoId} already on YouTube — claimed, NOT re-uploaded`);
    return { claimed: true, videoId };
  }
  if (longSeed) {
    st[slug].usedLongSeeds = [...(st[slug].usedLongSeeds || []), longSeed.title].slice(-40);
    st[slug].todayTopic = { at: today(), topic: longSeed.title };
  }
  // #105: narration text rides along in state (intro + chapters + outro) — the
  // pipeline embeds it into the Brain at publish time (AC-P3-2: upload accepted
  // first, so videoId is real here; the dup gate above exits without this write).
  st[slug].deepdiveVideo = { videoId, publishAt, title: docTitle, text: [script.intro, ...(script.chapters || []).map((c) => c?.text || ''), script.outro].filter(Boolean).join('\n\n') };
  // #99 shared-pool ledger: count this successful upload against the daily budget
  st[slug].uploadsToday = nextCounter(st[slug].uploadsToday);
  saveChannelState(slug, st[slug]);
  // #132 social distribution — fail-open; a no-op unless SOCIAL_V2=shadow (docs are not archived)
  try { await (await import('./lib/social/enqueue.mjs')).enqueueSafe({ slug, videoId, kind: 'doc', title: docTitle, description: String(description || '').slice(0, 1000), archived: false, jobId: process.env.PIPELINE_JOB_ID || null }); } catch { }

  // FB/IG outbox — episode cross-post (fb-crosspost posts it as scheduled video,
  // ig-crosspost posts it as feed VIDEO; long content is not a Reel)
  fs.mkdirSync(`fb-outbox/${slug}`, { recursive: true });
  const stamp = `ep-${Date.now()}`;
  fs.copyFileSync(final, `fb-outbox/${slug}/${stamp}.mp4`);
  fs.writeFileSync(`fb-outbox/${slug}/${stamp}.json`, JSON.stringify({ videoFile: `fb-outbox/${slug}/${stamp}.mp4`, publishAt, title: docTitle, description, slug, kind: 'episode' }, null, 2));

  for (const f of cleanupFiles) fs.rmSync(f, { force: true });
  console.log(`\n✅ ${b.label} EPISODE scheduled: https://youtube.com/watch?v=${videoId} → public ${publishAt} (${(total / 60).toFixed(1)} min) + FB/IG outbox`);
  return { ok: true, videoId };
}

// ---- #106 T5c SEAM 1 (resume side): an approval dispatched resume=<held job
// id>. The child renders the DOC from the STORED full_render_input —
// generation is structurally impossible in this path (pinned by
// tests/review-seams.test.mjs: the brain spy THROWS if it is touched, and the
// narration the render consumes EQUALS the stored JSON). The owner's dispatch
// bypasses the cadence guards below (pause/docDay/already-produced): an
// approval is a deliberate production order, and D8 recomputes publishAt from
// the kit's long slot so a review delay can never publish instantly. A store
// that is unreadable or has no approved script exits WITHOUT regenerating
// (fail-closed — the approval's whole point is that THIS episode ships).
async function resumeApprovedDoc({ slug, jobId, b }) {
  const log = (m) => console.log(`[review] ${m}`);
  let store = null;
  let seams = null;
  try {
    const [ss, seamsMod] = await Promise.all([import('./lib/script-store.mjs'), import('./lib/review-seams.mjs')]);
    seams = seamsMod;
    store = await ss.getScriptStore();
  } catch (e) {
    log(`resume: seam import failed (${String(e?.message || e).slice(0, 80)})`);
    return false;
  }
  if (!store) {
    log('resume: script store unavailable — refusing to re-generate (fail-closed). Re-dispatch once the database is reachable.');
    return false;
  }
  const found = await seams.findResumableScript({ scriptStore: store, jobId, channelId: slug });
  if (!found.ok) {
    log(`resume: script store read failed (${found.error}) — refusing to re-generate (fail-closed)`);
    return false;
  }
  // T5c round 1 (BLOCKER 1) + round 2 (RESIDUAL): the /review dispatch is
  // kind-agnostic — a resumed SHORTS job reaches this lane through the episode
  // step's inherited resume env. A foreign-kind row is NOT this lane's
  // dispatch: exit 0 WITHOUT rendering or consuming (pre-T5c behavior — never
  // a false 'Episode failed' ntfy, and a short script can never ship as a full
  // documentary). Round 2: the check runs BEFORE the null-refusal too — the
  // DOMINANT single-approval flow has already CONSUMED the shorts row by the
  // time this lane looks (yt-daily rendered + markConsumed it), so all three
  // resumable lookups miss it and only a KIND-AGNOSTIC, status-agnostic
  // latestForJob can still see whose dispatch this was. Exit 1 stays for
  // doc-kind rows and truly-absent jobs (fail-closed).
  if (found.script && found.script.kind && found.script.kind !== 'doc') {
    log(`resume: job ${String(jobId).slice(0, 12)}… holds a ${found.script.kind} script — not the doc lane's dispatch; skipping (the shorts lane owns that resume)`);
    return true;
  }
  if (!found.script && typeof store.latestForJob === 'function') {
    let foreign = null;
    try {
      const any = await store.latestForJob(jobId);
      if (any?.ok && any.script && any.script.kind && any.script.kind !== 'doc') foreign = any.script;
    } catch { }
    if (foreign) {
      log(`resume: job ${String(jobId).slice(0, 12)}… holds a ${foreign.kind} script (${foreign.status}) — not the doc lane's dispatch; skipping (the shorts lane owns that resume)`);
      return true;
    }
  }
  if (found.shipped) {
    log(`resume: job ${String(jobId).slice(0, 12)}… — its script already shipped (${found.videoId || 'video'}) in another run; nothing to render`);
    return true;
  }
  if (found.skippedUnrelated) log(`resume: approved script ${found.skippedUnrelated} belongs to another day — not rendered for this job`);
  if (!found.script) {
    log(`resume: no approved script for job ${String(jobId).slice(0, 12)}… / ${slug} — nothing to render (already consumed, or the approval never landed)`);
    return false;
  }
  const stored = seams.storedInputOf(found.script);
  if (!stored) {
    log(`resume: script ${found.script.id} has no usable stored render input — refusing to re-generate (D4)`);
    return false;
  }
  DOC_PACKAGING = stored.packaging || null; // the approved script's checked description + tags (stored with it)
  // Rebuild the EXACT doc structure the render path consumes from the stored
  // seam shape (hook=title, points=chapters, closing=outro, + the cold-open
  // intro) — this path never assembles a prompt, so there is no generate call
  // to remove.
  const script = {
    title: stored.hook,
    intro: typeof stored.intro === 'string' ? stored.intro : '',
    // + each chapter's key_line / footage / photos when stored (docs/qa/review-keeps-chapters-qa.md)
    chapters: seams.docChaptersOf(stored.points),
    outro: stored.closing || '',
    source: 'review-stored',
  };
  // topic + script were done by the HELD run; this run reuses them
  await resetStations(); // the doc lane starts from a clean strip
  await station('topic', 'skipped', 'reused: approved script');
  await station('script', 'skipped', 'reused: approved script');
  log(`resume: rendering the APPROVED doc from its STORED input (${found.via}) — zero generation calls`);
  // This branch runs BEFORE the cadence guards, so it builds its own clients
  // (the yt-daily resume mirror).
  const auth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID || '', process.env.YOUTUBE_CLIENT_SECRET || '');
  const envName = `YT_TOKEN_${slug.toUpperCase().replace(/-/g, '_')}`;
  const tokRaw = process.env[envName] || fs.readFileSync(path.resolve(HERE, `yt-mcp/channels/${slug}/token.json`), 'utf8');
  const tok = JSON.parse(tokRaw);
  auth.setCredentials({ refresh_token: tok.refresh_token });
  const yt = google.youtube({ version: 'v3', auth });
  // D8/AC-P4-19: publishAt recomputed from the kit's long slot BEFORE any
  // render spend — the stored publishAt is history by construction (the
  // approval came later), and a past publishAt would publish instantly. No
  // future long slot remains => take the skip terminal WITHOUT rendering.
  const publishAt = b.longSlot ? nextSlotOnDays(b.longSlot, docDaysOf(b)) : null;
  if (publishAt && new Date(publishAt).getTime() <= Date.now()) {
    log(`resume: no future long slot remains (publishAt ${publishAt} already past) — episode skipped before any render spend (AC-P4-19; the script STAYS approved)`);
    // Unreachable via nextFutureSlotISO (always future-or-null) — belt-and-braces for a null-slot fallback evolution.
    return false;
  }
  // 10-05 duplicate-title gate BEFORE the render spend — a near-dup episode
  // must never re-render; the script stays approved for a fixed redispatch.
  const docDup = findDup(script.title, await recentUploadTitles(yt));
  if (docDup) {
    log(`resume: duplicate episode title "${script.title}" ≈ "${docDup}" — refused before render spend; the script STAYS approved`);
    await station('render', 'skipped', 'duplicate title — refused before render; script stays approved');
    return false;
  }
  // M3 (SP24): the stored shadow story plan beside the storyboard in the work dir — read by nothing, a copy for checks
  if (stored.story_plan && typeof stored.story_plan === 'object') {
    try {
      fs.mkdirSync(`demos/deepdive-${slug}`, { recursive: true });
      fs.writeFileSync(path.join(`demos/deepdive-${slug}`, 'story-plan.json'), JSON.stringify(stored.story_plan, null, 2));
    } catch (e) { log(`resume: story-plan.json not written (${String(e?.message || e).slice(0, 80)}) — nothing else changes`); }
  }
  const intents = await getUploadIntentStore();
  const ship = await renderAndShipEpisode(script, {
    yt, auth, intents, longSeed: null,
    reviewScript: { id: found.script.id, store },
    docTemplateId: found.script.template_id ?? null,
    // P5 T5d round 1 (FIX 1): the compliance text the owner approved ships
    // VERBATIM — the live chain only covers rows that predate the block.
    docDisclaimerBlock: typeof stored.disclaimer_block === 'string' && stored.disclaimer_block.trim() ? stored.disclaimer_block : null,
  }).catch(async (e) => { await failOpenStations(e); throw e; }); // station record only — the throw is unchanged
  if (ship?.claimed) {
    // The slot was produced by a crashed run's video — claimed, not
    // re-uploaded. The approval row stands (a re-dispatch would re-render and
    // re-claim — wasteful, never unsafe).
    log(`resume: intent conflict resolved — ${ship.videoId} was already on YouTube, claimed, NOT re-uploaded (the script stays approved)`);
    return true;
  }
  if (!ship?.ok || !ship.videoId) {
    log(`resume: episode not shipped (${ship?.skipped || 'no videoId'}) — the script STAYS approved; fix and redispatch`);
    return false;
  }
  // the videoId landed — NOW the record retires (SEAM 3, by id: this IS the row)
  try {
    const mc = await store.markConsumed(found.script.id, ship.videoId);
    if (mc.ok) log(`script ${found.script.id} -> consumed (${ship.videoId})`);
    else if (mc.error) log(`WARN consume degraded (non-fatal): ${mc.error}`);
  } catch { }
  log(`✓ approved doc shipped — the approval loop is closed (hold → review → resume-render from the STORED input)`);
  return true;
}

// ---------- main ----------
const state = loadState();
// #106 T5c SEAM 1 (resume): runs BEFORE the cadence guards (pause/docDay/
// already-produced) — an approval is a deliberate production order (the
// yt-daily placement). Exit 1 surfaces a refused resume to the pipeline (the
// job records the failed step; the approval row stands for a later redispatch).
if (RESUME_SCRIPT_JOB) {
  // a deck-guard hold exits 75 (docs/superpowers/specs/2026-12-24-held-video-retry.md HR1); any other error is unchanged
  const okResume = await resumeApprovedDoc({ slug, jobId: RESUME_SCRIPT_JOB, b }).catch((e) => { exitIfHeld(e); throw e; });
  process.exit(okResume ? 0 : 1);
}
// 10-05 PAUSE GUARD — feed-collapse cooldown (same field yt-daily/sweeper use)
if ((state[slug]?.pausedUntil || '') >= today()) {
  console.log(`[${slug}] paused until ${state[slug].pausedUntil} — episode skipped`);
  process.exit(0);
}
// 10-05 CADENCE — docs are WEEKLY: each channel has a fixed docDay (brands).
// Daily 10-min docs got 0-37 views and read as mass-production; one weekly
// episode at a fixed slot is appointment viewing. --force overrides.
// #96: docDays ['Tue','Fri'] lists raise the cadence for the clips-first lane;
// the legacy single docDay keeps working. --force overrides.
const DOC_DAY_NAME = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date().getUTCDay()];
// #106 T5c: a GENERATE-ONLY run bypasses the docDay cadence — the review gate
// holds on ANY day for clips-source channels (the doc is their only script
// lane), so the /review desk would starve if scripts only generated on doc
// days. The already-produced and pause guards above/below still apply.
// force_doc=1 dispatches keep working exactly as before (--force). A RESUMED
// doc run never reaches this guard (the branch above exits first).
// audit 2026-11-13 #10 (catch-up): due when the latest doc day has no doc yet —
// a doc day missed by a dropped cron tick is made up on the next run (once).
// "Ask the factory": an owner-given documentary topic is a deliberate order —
// it bypasses the doc-day cadence too (never via --force), while the
// already-produced-today and pause guards still apply.
if (!isDocDue(b, lastLongDate(state[slug])) && !FORCE && !GENERATE_ONLY && !FACTORY_DOC_TOPIC) {
  const days = docDaysOf(b);
  console.log(`[${slug}] doc day${days.length === 1 ? '' : 's'} ${days.join('/') || '(none configured)'} (today is ${DOC_DAY_NAME}; last doc ${state[slug]?.deepdiveDate || 'never'}) — episode skipped`);
  process.exit(0);
}
const catchingUp = !FORCE && !GENERATE_ONLY && !FACTORY_DOC_TOPIC && !isDocDay(b);
if (catchingUp) console.log(`[${slug}] catching up a missed doc day (${mostRecentDocDay(b)}; last doc ${state[slug]?.deepdiveDate || 'never'})`);
if (state[slug]?.deepdiveDate === today() && !FORCE) {
  console.log(`[${slug}] deep-dive already produced today — skipping (--force to override)`);
  process.exit(0);
}
function today() { return new Date().toISOString().slice(0, 10); }

// Channel OAuth + yt client (moved up from the upload block — the D7a recovery
// needs the uploads playlist for its title-fingerprint lookup).
const auth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID || '', process.env.YOUTUBE_CLIENT_SECRET || '');
const envName = `YT_TOKEN_${slug.toUpperCase().replace(/-/g, '_')}`;
const tokRaw = process.env[envName] || fs.readFileSync(path.resolve(HERE, `yt-mcp/channels/${slug}/token.json`), 'utf8');
const tok = JSON.parse(tokRaw);
auth.setCredentials({ refresh_token: tok.refresh_token });
const yt = google.youtube({ version: 'v3', auth });

// #106 T3 (D7a/AC-P4-8): BEFORE any production spend, resolve ANY open doc
// upload intent for this channel — any day. A resolved intent = the episode
// is already on YouTube: mark the slot produced (deepdiveDate + state entry,
// publishAt RECOMPUTED from the kit's long slot per D8) and exit — never a
// second upload. Abandoned = produce fresh; open = the slot mutex holds.
const intents = await getUploadIntentStore();
if (intents) {
  const intentLog = (m) => console.log(`[intent] ${m}`);
  // Round-1 MAJOR 3: kind-scoped — the doc lane recovers only DOC intents.
  const rec = await recoverOpenIntents({
    store: intents, channelId: slug, kind: 'doc', findByTitle: makeFindByTitle(yt, { log: intentLog }), log: intentLog,
  });
  for (const o of rec.outcomes) {
    if (o.status === 'resolved' && o.kind === 'doc') {
      console.log(`[intent] doc upload already on YouTube (${o.videoId}) — slot marked produced, production skipped`);
      const stR = loadState();
      stR[slug] = stR[slug] || {};
      // deepdiveDate = TODAY (safe direction, D17-terminal family): the doc
      // slot IS produced — the video is on YouTube. Re-producing today would
      // be exactly the duplicate this lane exists to prevent; a "missing"
      // episode is free, a second episode <24h is not.
      stR[slug].deepdiveDate = today();
      stR[slug].deepdiveVideo = {
        videoId: o.videoId,
        // Minor 8: the committed schedule (probe body) or the long-slot time
        // ON THE RECOVERED SLOT'S DATE — never a rolled-forward occurrence.
        publishAt: o.publishAt || slotISOOnDate(o.slotDate, b.longSlot || '22:35'),
        title: o.title || o.intent.title_fingerprint || '',
        recovered: true,
      };
      stR[slug].uploadsToday = nextCounter(stR[slug].uploadsToday);
      saveChannelState(slug, stR[slug]);
      process.exit(0);
    }
    if (o.status === 'abandoned') console.log(`[intent] slot ${o.slotDate}#${o.slotIdx} abandoned — producing fresh`);
    else if (o.status === 'open') console.log(`[intent] slot ${o.slotDate}#${o.slotIdx} left open (${o.reason})`);
  }
}

// P5-T2e (D15/AC-P5-15): resolve the channel's ONE active template assignment —
// the same getActiveAssignment pattern the pipeline gate uses (resolveTemplateId
// wraps it). Fail-open null (registry dark) = today's template-less defaults.
// A shorts-only assignment skips the slot LOUDLY — one Action-required warning
// + log line, zero production: a shorts-shaped template is never rendered as a
// documentary. The resume branch above never reaches this (it renders the
// STORED approved script — no generation, no template read).
const docTemplateId = await resolveTemplateId(slug);
const docTemplate = docTemplateId ? (REGISTRY_META[docTemplateId] || null) : null;
const foreignDoc = foreignDocFormat(docTemplate);
if (foreignDoc) {
  let warnStore = null;
  try { warnStore = await (await import('./lib/warnings-store.mjs')).getDefaultWarningsStore(); } catch { }
  await skipForeignDocFormat({ slug, templateId: docTemplateId, foreign: foreignDoc, store: warnStore, log: console.log });
  process.exit(0);
}
const docPlan = docStoryPlan(docTemplate);
// TT1 to TT5: the title shape, the opening and the ending take turns from one video day to the next
const turn = turnFor(b);
const titleShapeNow = shapeForTurn(titleShapesOf(docTemplate?.story_structure), turn);
if (docPlan?.titleShapes?.length) docPlan.titleShapes = titleShapeNow;

console.log(`[long] ${b.label} — premium daily episode`);
// 09-30: episode topics are RESEARCH-LED too (static banks removed). The
// topic comes from the strongest current story in the niche; seeds already
// used are skipped so episodes never circle the same subject.
let theme = null;
let longSeed = null;
let quietStory = null;
let quietFinished = null;
// the finished, checked scripts of a look (SE7c, MP12, CD11); null = this look has none
const finishedBank = isCompassTemplate(docTemplate) ? await compassBank() : isPageTemplate(docTemplate) ? PAGE_LONG_BANK : isSimpleTemplate(docTemplate) ? SIMPLE_LONG_BANK : null;
await resetStations(); // the doc lane starts from a clean strip
// Topics from research (docs/superpowers/specs/2026-12-30-topics-from-research.md): the day's subject comes from what all of
// YouTube watches now. No fitting subject, or a script that fails its checks = the channel's own way below, as before.
const { fromResearch, longTheme, researchTopic, seedOf, titlesInTurn, usedFinds } = await import('./lib/topic-pick.mjs');
const docLook = isSpeechTemplate(docTemplate) ? 'speech' : isQuietTemplate(docTemplate) ? 'quiet' : isSimpleTemplate(docTemplate) ? 'simple' : isCompassTemplate(docTemplate) ? 'compass' : 'page';
const researched = !FACTORY_DOC_TOPIC && !isUrduTemplate(docTemplate) && fromResearch(slug)
  ? await researchTopic({ slug, kind: 'long', taken: usedFinds(state[slug]), look: docLook, audience: b.audience, used: [...(await recentUploadTitles(yt, { fallback: (state[slug]?.titleHistory || []).map((h) => h?.t).filter(Boolean) })), ...(docLook === 'quiet' ? QUIET_BANK.map((q) => q.who) : [])] }) : null;
if (researched && docLook === 'quiet') quietStory = { who: researched.who, page: researched.page, idea: researched.idea };
async function ownWayInstead(why) { // the same run once more without the research; a finished script or the usual pick takes over
  if (!researched) return;
  console.log(`[research] ${why}: this video is made the channel's usual way instead`);
  const { spawnSync } = await import('node:child_process');
  process.exit(spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, TOPICS_FROM: 'bank' } }).status ?? 1);
}
await station('topic', 'running');
if (FACTORY_DOC_TOPIC) {
  // the owner chose the topic: no trend pick, no seed (nothing rotates); the
  // script, review gate, render and upload below run exactly as normal
  console.log(`[factory] documentary topic given by the owner: ${FACTORY_DOC_TOPIC}`);
  theme = `Build today's documentary about this exact topic the channel owner chose: ${FACTORY_DOC_TOPIC}. Make it a deep, original ${b.label} episode with a fresh angle — stay on this topic.`;
} else if (researched) { theme = quietStory ? quietTheme(quietStory) : longTheme(researched, docLook, b.label);
} else if (isUrduTemplate(docTemplate)) { // picked below
} else if (isSpeechTemplate(docTemplate)) {
  // DS7: a speech is about a pain, not about this week's viral video — its own list of subjects, in turn
  theme = speechLongTheme(Math.floor(Date.now() / 86400000));
  console.log(`[long] speech subject: ${theme}`);
} else if (isQuietTemplate(docTemplate)) {
  // QD7: one true story per video, from a list of real people with a page that holds the facts
  // (finished scripts first: QD7d; then the AI writes, skipping the people those told)
  quietFinished = nextFinished(await recentUploadTitles(yt, { all: true, fallback: (state[slug]?.titleHistory || []).map((h) => h?.t).filter(Boolean) }));
  quietStory = quietFinished ? { who: quietFinished.who, idea: quietFinished.topics[0] } : quietSubject(Math.floor(Date.now() / 86400000), QUIET_BANK.map((q) => q.who));
  theme = quietTheme(quietStory);
  console.log(`[long] true story: ${theme}`);
} else if (finishedBank && (quietFinished = nextFinished(await recentUploadTitles(yt, { all: true, fallback: (state[slug]?.titleHistory || []).map((h) => h?.t).filter(Boolean) }), finishedBank))) {
  // the finished, checked scripts first, each once; when none is left the trend pick below runs as for every other channel
  theme = `${quietFinished.title}: ${quietFinished.topics.join('; ')}`;
  console.log(`[long] finished script: ${quietFinished.title}`);
} else try {
  const { researchTrend } = await import('./trend-research.mjs');
  const tokLong = JSON.parse(process.env[`YT_TOKEN_${slug.toUpperCase().replace(/-/g, '_')}`] || fs.readFileSync(path.resolve(HERE, `yt-mcp/channels/${slug}/token.json`), 'utf8'));
  const oauthLong = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
  oauthLong.setCredentials({ refresh_token: tokLong.refresh_token });
  const trend = await researchTrend(slug, oauthLong, [...b.niches, ...b.tags.slice(0, 2)]);
  const usedLong = Array.isArray(state[slug]?.usedLongSeeds) ? state[slug].usedLongSeeds : [];
  // 2026-12-22 (docs/qa/seed-topic-fit-qa.md): only a seed that fits the niche — a GTA "infinite
  // money glitch" video topped "money tips" on 20 Dec. None fit = no seed = the evergreen angle below.
  const { pickFittingSeed, fitLogLine } = await import('./lib/topic-fit.mjs');
  const pick = pickFittingSeed(trend.videos, usedLong, b);
  longSeed = pick.seed;
  const fitLine = fitLogLine(pick, trend.videos.length);
  if (fitLine) console.log(fitLine);
  if (longSeed) {
    theme = `Build today's documentary around the THEME of this proven viral video in the niche: "${longSeed.title}" (${longSeed.views.toLocaleString('en-US')} views in the last 14 days). Reimagine it as a deep, original ${b.label} episode — do NOT copy its title or content; go much deeper with a fresh angle. What is working right now: ${trend.hotKeywords.slice(0, 8).join(', ')}.`;
  }
} catch (e) { console.log(`[long] trend research failed: ${String(e.message).slice(0, 70)} — using evergreen niche angle`); }
if (isUrduTemplate(docTemplate)) { // UP5: finished, checked scripts only, each once; an owner's topic cannot be written by the AI here
  quietFinished = nextUrduDoc(await recentUploadTitles(yt, { all: true, fallback: (state[slug]?.titleHistory || []).map((h) => h?.t).filter(Boolean) }));
  if (!quietFinished) { await tellBankEmpty(slug, 'doc'); await station('topic', 'skipped', 'no finished script left'); process.exit(0); }
  theme = quietFinished.title;
  console.log(`[long] finished Urdu script: ${theme}`);
}
if (!theme) {
  // Last-resort evergreen angle (not a static list — derived from the niche).
  theme = `The most searched, most argued-about question in ${b.niche} right now, told as a story-driven documentary for ${b.label}.`;
}
await station('topic', 'succeeded');
await station('script', 'running');
// 2026-11-25 FACTS FIRST (docs/qa/facts-first-qa.md): the script may use only numbers,
// names and quotes found in fetched sources; lib/claim-check.mjs checks every sentence.
DOC_STYLE = styleForTurn(resolveStyle(docTemplate, { audience: b.audience, ctaStyle: b.ctaStyle, bannedPhrases: b.bannedPhrases, plainEnglish: b.plainEnglish, glossary: b.glossary, plainEnglishRewrite: b.plainEnglishRewrite }), turn, { fixedCta: !!b.ctaStyle });
if (!quietFinished) console.log(`[long] turn ${turn}: title shape ${titleShapeNow[0] || 'free'}; opening ${DOC_STYLE?.hook_styles?.[0] || 'free'}; ending ${DOC_STYLE?.cta?.style || 'free'}`);
// Script Intelligence Phase 5 (spec §11, R1–R5): an evidence-based audience brief (official YouTube Data API:
// 2 searches, video details, question comments) steers the ANGLE, never the facts. OFF unless the template sets
// quality.research. Any failure = no brief, the lane runs exactly as before (R4).
let researchRecord = null;
if (resolveQuality(docTemplate).research === 'on' && !quietFinished) {
  try {
    const { researchBrief, youtubeApi, briefBlock } = await import('./lib/research-brief.mjs');
    const { routeAndCall } = await import('./lib/ai-adapter.mjs');
    const tokR = JSON.parse(process.env[`YT_TOKEN_${slug.toUpperCase().replace(/-/g, '_')}`] || fs.readFileSync(path.resolve(HERE, `yt-mcp/channels/${slug}/token.json`), 'utf8'));
    const oauthR = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
    oauthR.setCredentials({ refresh_token: tokR.refresh_token });
    researchRecord = await researchBrief({
      topic: FACTORY_DOC_TOPIC || researched?.topic || longSeed?.title || b.niche,
      api: youtubeApi(google.youtube({ version: 'v3', auth: oauthR })),
      searchBudget: 2,
      call: async (p) => {
        const r = await routeAndCall('script-gen', { slug, jobId: `research:${slug}:${today()}`, prompt: p, temperature: 0.3 });
        if (!r.ok) throw new Error(r.error || 'no provider answered');
        return r.content;
      },
    });
    DOC_BRIEF = researchRecord ? briefBlock(researchRecord.brief) : null;
    console.log(`[research] ${researchRecord ? `brief from ${researchRecord.evidence.videos.length} videos, ${researchRecord.evidence.comments.length} viewer questions (${researchRecord.evidence.quota.search_calls} searches)` : 'no brief — writing as before'}`);
  } catch (e) { console.log(`[research] skipped (${String(e.message).slice(0, 80)}) — writing as before`); }
}
// DS8: short plain titles repeat easily; the writer sees the used ones and the pick below refuses them
const usedTitles = isSpeechTemplate(docTemplate) ? await recentUploadTitles(yt, { fallback: (state[slug]?.titleHistory || []).map((h) => h?.t).filter(Boolean) }) : [];
const { groundedScript, validQueries } = await import('./lib/grounded-script.mjs');
const grounded = quietFinished ? finishedScript(quietFinished) : await groundedScript({
  // P8 R13: a held-line template also asks for each chapter's key_line and footage ('' for every other template)
  prompt: [LONG_PROMPT(b, theme, docPlan), heldLinePrompt(docPresentation(docTemplate, b)), photoSearchPrompt(docPresentation(docTemplate, b)), usedTitles.length ? `Titles already used (choose a different one): ${usedTitles.slice(0, 30).map((t) => String(t).split(/\s[-|]\s/)[0]).join('; ')}.` : ''].filter(Boolean).join('\n'),
  theme,
  kit: { label: b.label, niche: b.niche, niches: b.niches },
  // a template's timed hook (docPlan.hook) is enforced as a quality retry, never a block: 85% of its floor
  minIntroWords: docPlan && docPlan.hook ? Math.round(docPlan.hook.minWords * 0.85) : isQuietTemplate(docTemplate) ? 55 : 0,
  ...(isSpeechTemplate(docTemplate) ? { makePack: speechPack() } : {}),
  ...(quietStory ? { makePack: quietPack(quietStory, (await import('./lib/fact-pack.mjs')).buildFactPack) } : {}),
  // E45: a template with a chapter word RANGE gets short chapters retried (85% of its floor); else 0 = unchanged
  chapterTarget: docPlan && docPlan.chapterMaxWords ? Math.round(docPlan.chapterMinWords * 0.85) : 0,
  write: (p) => llmScript(p, longSeed?.title || theme, docTemplateId),
  ask: async (p) => {
    const r = await callScriptBrain({ slug, jobId: `facts:${slug}:${today()}`, prompt: p, isValidJson: validQueries, maxAttempts: 1 });
    return r.ok ? r.parsed : null;
  },
  log: (m) => console.log(m),
}).catch(async (e) => { await ownWayInstead(`the script failed (${String(e.message).slice(0, 80)})`); await station('script', 'failed', e); throw e; }); // station record only — the throw is unchanged
if (grounded.factCheck.status !== 'passed') await ownWayInstead('the facts could not be verified');
if (researched) longSeed = { title: seedOf(researched) }; // from here on only the state's "used" list reads it
const script = grounded.script;
// no review desk on this path: unverified facts must never be rendered or published
if (!GENERATE_ONLY && grounded.factCheck.status !== 'passed') {
  await station('script', 'failed', 'facts could not be verified');
  throw new Error(`facts could not be verified — not published: ${grounded.factCheck.problems[0] || 'no sources'}`);
}

// Script Intelligence Phase 2 (spec §7.1 steps 7–8, docs/qa/script-intelligence-qa.md C1–C7): lint +
// rubric critic + refine of the weak sections only. OFF unless the template sets quality.mode (most templates
// set 'enforce' since 2026-12-17; older ones with no quality block stay off). shadow = scored and stored, the
// same words publish (C5); enforce = the refined words are used and a script still below the bar is held like
// a fact failure (C6). Any error leaves the script as is.
const docQuality = resolveQuality(docTemplate);
let qualityReview = null;
if (docQuality.mode !== 'off' && !quietFinished) {
  try {
    const { reviewAndRefine, docToSections, applySections } = await import('./lib/script-pipeline.mjs');
    const { routeAndCall } = await import('./lib/ai-adapter.mjs');
    qualityReview = await reviewAndRefine({
      script: docToSections(script), lane: 'doc', quality: docQuality, channel: b.label,
      style: DOC_STYLE,
      lintOpts: { factMarkers: false }, // the grounded script's [F#] markers are already stripped
      call: async (p) => {
        const r = await routeAndCall('script-gen', { slug, jobId: `quality:${slug}:${today()}`, prompt: p, temperature: 0.2 });
        if (!r.ok) throw new Error(r.error || 'no provider answered');
        return r.content;
      },
      log: (m) => console.log(m),
    });
    // Groq's free tier allows 8,000 tokens a minute (measured 2026-12-17): let that window reset before this job's
    // next LLM calls, so the review never starves them. QUALITY_COOLDOWN_MS=0 turns the pause off.
    if (qualityReview.calls > 0) await new Promise((r) => setTimeout(r, Number(process.env.QUALITY_COOLDOWN_MS ?? 60000)));
    if (qualityReview.mode === 'enforce' && qualityReview.changedSections.length) {
      const refined = applySections(script, qualityReview.script);
      script.intro = refined.intro; script.chapters = refined.chapters; script.outro = refined.outro;
    }
  } catch (e) { console.log(`[quality] review failed (${String(e.message).slice(0, 80)}) — script unchanged`); qualityReview = null; }
  if (qualityReview?.mode === 'enforce' && qualityReview.decision === 'hold') await ownWayInstead('the quality review held the script');
  if (qualityReview?.mode === 'enforce' && qualityReview.decision === 'hold' && !GENERATE_ONLY) {
    await station('script', 'failed', 'the quality review held the script');
    throw new Error(`quality review held the script — not published (score ${qualityReview.final.overall})`);
  }
}

// QD7c (quiet documentary): the last words before the title. A sentence about the real person that the facts do not hold is rewritten or removed.
if (quietStory && !quietFinished) {
  const { routeAndCall } = await import('./lib/ai-adapter.mjs');
  const kept = await keepToFacts(script, {
    facts: (grounded.pack?.facts || []).map((f) => f.text), who: quietStory.who, log: (m) => console.log(m),
    ask: async (p) => { const r = await routeAndCall('script-gen', { slug, jobId: `facts:${slug}:${today()}`, prompt: p, temperature: 0.3 }); if (!r.ok) throw new Error(r.error || 'no provider answered'); return JSON.parse(String(r.content).replace(/^[^{]*/, '').replace(/[^}]*$/, '')); },
  });
  script.intro = kept.script.intro; script.chapters = kept.script.chapters; script.outro = kept.script.outro;
}

if (isSpeechTemplate(docTemplate)) { // DS16: no sentence read out of an encyclopedia; its source goes with it
  const kept = dropCopied(script, grounded.pack?.facts);
  if (kept.dropped.length) {
    console.log(`[long] ${kept.dropped.length} encyclopedia sentence(s) taken out of the speech: ${kept.dropped[0].slice(0, 90)}`);
    script.intro = kept.script.intro; script.chapters = kept.script.chapters; script.outro = kept.script.outro;
    grounded.claims = grounded.claims.filter((c) => !kept.dropped.some((s) => s.includes(c.claim) || c.claim.includes(s)));
  }
}

// Script Intelligence Phase 4 (spec §10, P1–P5): typed title variants, thumbnail text, description parts and
// keywords with provenance, all checked in code. OFF unless the template sets quality.packaging. shadow =
// stored with the script only; on = the chosen title replaces the episode title (thumbnail and upload follow).
let packagingRecord = null;
if (quietFinished) packagingRecord = finishedPackaging(quietFinished, (b.tags || []).slice(0, 12));
else if (docQuality.packaging !== 'off') {
  try {
    const { packagingFor } = await import('./lib/packaging.mjs');
    const { routeAndCall } = await import('./lib/ai-adapter.mjs');
    const pk = await packagingFor({
      script, channel: b.label, niche: b.niche,
      // DS16: a speech lists only what its words really used; every other look as before
      sources: (isSpeechTemplate(docTemplate) ? usedSources(grounded.sources, grounded.claims) : grounded.sources || []).map((s) => s.url).filter(Boolean),
      titleShapes: titleShapeNow,
      recentTitles: (state[slug]?.titleHistory || []).map((h) => h?.t).filter(Boolean).slice(-10),
      typeOrder: docTemplate?.story_structure?.packaging?.title_types || [],
      call: async (p) => {
        const r = await routeAndCall('script-gen', { slug, jobId: `packaging:${slug}:${today()}`, prompt: p, temperature: 0.4 });
        if (!r.ok) throw new Error(r.error || 'no provider answered');
        return r.content;
      },
    });
    // same per-minute token guard as the review (a packaging prompt carries the whole script)
    if (pk.calls > 0) await new Promise((r) => setTimeout(r, Number(process.env.QUALITY_COOLDOWN_MS ?? 60000)));
    if (pk.ok) {
      packagingRecord = { mode: docQuality.packaging, original_title: script.title, ...pk, packagedAt: new Date().toISOString() };
      console.log(`[packaging] ${docQuality.packaging}: ${pk.titles.filter((t) => t.ok).length}/${pk.titles.length} titles pass; chosen: ${pk.chosen ? `"${pk.chosen.text}" (${pk.chosen.type})` : 'none'}`);
      if (docQuality.packaging === 'on' && pk.chosen) script.title = pk.chosen.text;
    } else console.log(`[packaging] failed (${pk.error}) — today's metadata unchanged`);
  } catch (e) { console.log(`[packaging] failed (${String(e.message).slice(0, 80)}) — today's metadata unchanged`); }
}
if (isSpeechTemplate(docTemplate)) {
  const short = speechLongTitle(packagingRecord?.original_title || script.title, { maxWords: docPackagingOf(docTemplate)?.titleMaxWords || 6, packaging: packagingRecord, recentTitles: usedTitles });
  if (short !== script.title) console.log(`[long] title "${script.title}" → "${short}"`);
  script.title = short;
  if (titlesInTurn(slug)) { // DS19
    const { routeAndCall } = await import('./lib/ai-adapter.mjs');
    const t = await patternTitle({ script, recentTitles: usedTitles, log: (m) => console.log(m), ask: async (p) => { const r = await routeAndCall('script-gen', { slug, jobId: `title:${slug}:${today()}`, prompt: p, temperature: 0.7 }); if (!r.ok) throw new Error(r.error || 'no provider answered'); return r.content; } });
    if (t) { console.log(`[long] title form "${t.pattern}": "${t.title}" (picture: "${t.thumb}")`); script.title = t.title; packagingRecord = { ...(packagingRecord || { mode: 'off' }), thumb_text: t.thumb }; }
  }
}
DOC_PACKAGING = packagingRecord;

// Plain English L2 (spec 2026-12-20-plain-english-l2-write-simply.md E5/E6): an English report, WARN ONLY — it never
// stops, changes or delays the script; a failure inside it becomes { error }. Every channel gets the one-line log;
// the report is STORED only for channels whose kit switches plain English on (Manage → Audience).
const plainEnglishRecord = plainEnglishReport(script, { level: DOC_STYLE?.plain_english?.level || null, glossary: DOC_STYLE?.plain_english?.glossary || [] });
if (plainEnglishRecord.error) console.log(`[plain-english] report failed (${plainEnglishRecord.error}) — the script is unchanged`);
else console.log(`[plain-english] ${plainEnglishRecord.level || 'off'}: known ${(100 * plainEnglishRecord.metrics.coverage).toFixed(1)}%, above B1 ${(100 * plainEnglishRecord.metrics.aboveB1Share).toFixed(1)}%, mean sentence ${plainEnglishRecord.metrics.meanSentence}; ${plainEnglishRecord.warnings.length ? `warnings: ${plainEnglishRecord.warnings.map((w) => w.code).join(', ')}` : 'no warnings'} (warn only)`);
// Plain English L3 (spec 2026-12-23-plain-english-l3.md): ONE checked rewrite of the sentences that still hold hard
// words — only when the channel kit sets plainEnglishRewrite (shadow | on) and the report above warns about words.
// shadow = stored, the original words publish; on = the rewritten words publish when the rewrite is kept. ONE call,
// no retry: any failure (Groq 429, Gemini 503, a bad reply) keeps the script exactly as it is. Absent = nothing runs.
let plainEnglishStored = plainEnglishRecord;
if (DOC_STYLE?.plain_english?.rewrite && !plainEnglishRecord.error && !quietFinished) {
  try {
    const { rewritePlainEnglish } = await import('./lib/plain-english-rewrite.mjs');
    const { routeAndCall } = await import('./lib/ai-adapter.mjs');
    const plainRewrite = await rewritePlainEnglish({
      script, mode: DOC_STYLE.plain_english.rewrite, level: DOC_STYLE.plain_english.level, glossary: DOC_STYLE.plain_english.glossary || [],
      report: plainEnglishRecord, always: isSimpleTemplate(docTemplate),
      call: async (p) => {
        const r = await routeAndCall('script-gen', { slug, jobId: `plain-english:${slug}:${today()}`, prompt: p, temperature: 0.2 });
        if (!r.ok) throw new Error(r.error || 'no provider answered');
        return r.content;
      },
      log: (m) => console.log(m),
    });
    // same per-minute token guard as the review and packaging steps
    if (plainRewrite.calls > 0) await new Promise((r) => setTimeout(r, Number(process.env.QUALITY_COOLDOWN_MS ?? 60000)));
    if (plainRewrite.mode === 'on' && plainRewrite.status === 'kept') {
      script.intro = plainRewrite.script.intro; script.chapters = plainRewrite.script.chapters; script.outro = plainRewrite.script.outro;
    }
    const n = plainRewrite.record;
    if (n?.after) console.log(`[plain-english] rewrite ${n.mode}: known ${(100 * n.before.coverage).toFixed(1)}% → ${(100 * n.after.coverage).toFixed(1)}%, above B1 ${(100 * n.before.aboveB1Share).toFixed(1)}% → ${(100 * n.after.aboveB1Share).toFixed(1)}% — ${n.status === 'kept' ? (n.mode === 'on' ? 'rewritten words used' : 'stored only, original words used') : 'original words used'}`);
    plainEnglishStored = { ...plainRewrite.report, rewrite: n };
  } catch (e) { console.log(`[plain-english] rewrite failed (${String(e.message).slice(0, 80)}) — the script is unchanged`); }
}

// Human tone clean-up, TEST MODE (spec 2026-12-25-human-tone-edit.md): one checked edit of the sentences that sound
// machine-written, after the facts passed. STORED with the script for the owner to compare, never used: `script` is
// not touched. Off unless the channel kit says humanToneEdit 'shadow'; only the review (generate-only) run stores it.
let humanToneRecord = null;
if (GENERATE_ONLY && b.humanToneEdit === 'shadow') {
  try {
    const { editHumanTone } = await import('./lib/human-tone-edit.mjs');
    const { routeAndCall } = await import('./lib/ai-adapter.mjs');
    const tone = await editHumanTone({
      script, mode: 'shadow', pack: grounded.pack,
      call: async (p) => {
        const r = await routeAndCall('script-gen', { slug, jobId: `human-tone:${slug}:${today()}`, prompt: p, temperature: 0.3 });
        if (!r.ok) throw new Error(r.error || 'no provider answered');
        return r.content;
      },
      log: (m) => console.log(m),
    });
    humanToneRecord = tone.record;
    // same per-minute token guard as the steps above
    if (tone.calls > 0) await new Promise((r) => setTimeout(r, Number(process.env.QUALITY_COOLDOWN_MS ?? 60000)));
  } catch (e) { console.log(`[human-tone] skipped (${String((e && e.message) || e).slice(0, 80)}) — the script is unchanged`); humanToneRecord = null; }
}

// M3 Story Plan + Hook Intelligence, SHADOW (spec 2026-12-23-m3-story-plan-shadow.md SP5): 4 hook concepts + a beat
// plan from the same topic, brief and facts the writer had, code gates, a judge from another provider, a code choice —
// STORED with the script for review, never used: the words, title, thumbnail and render are exactly as without it.
// Off unless the channel kit sets hookConcepts (shadow | on); only the review (generate-only) run, which stores it.
// Its own time budget (≤ 120 s, never past this child's 15-minute limit); any failure = one log line, nothing else.
let storyPlanRecord = null;
if (GENERATE_ONLY) {
  try {
    const { shadowStoryPlan } = await import('./lib/story-plan-shadow.mjs');
    storyPlanRecord = await shadowStoryPlan({
      slug, kit: b, template: docTemplate, pres: docPresentation(docTemplate, b), plan: docPlan,
      topic: theme, brief: researchRecord ? researchRecord.brief : null, pack: grounded.pack,
      recentTitles: (state[slug]?.titleHistory || []).map((h) => h?.t || h?.title).filter(Boolean).slice(-10).reverse(),
      log: (m) => console.log(m),
    });
  } catch (e) { console.log(`[story-plan] skipped: ${String((e && e.message) || e).slice(0, 160)}`); storyPlanRecord = null; }
}

// #106 T5c SEAM 1 (generate-only): the pipeline's gate held this run with no
// approved script — the doc generation ran EXACTLY as today (the brain's
// dedupe walk inside llmScript; an exhausted/blocked walk THREW above and
// never reaches this branch), so the survivor is persisted BEFORE any render
// (AC-P4-17) and this run STOPS here: no TTS, no music, no render, no upload.
// The dup gate runs first — a near-dup episode never sits in the review queue.
// deepdiveDate NEVER advances (the approval's resume must be able to render
// TODAY); the seed rotation DOES (the T5b round-1 pattern — an unapproved
// channel must diversify nightly, not re-pick the same wave).
// A private look at a script (DS19): written to one file, then stop. Nothing is saved, made or uploaded.
if (process.env.SCRIPT_TRY_FILE) {
  fs.writeFileSync(process.env.SCRIPT_TRY_FILE, JSON.stringify({ title: script.title, intro: script.intro, chapters: script.chapters, outro: script.outro, theme, thumb_text: packagingRecord?.thumb_text || null, resources: packagingRecord?.description?.resources || [], factCheck: grounded.factCheck }, null, 1));
  console.log(`[try] script written to ${process.env.SCRIPT_TRY_FILE}; nothing saved or uploaded`); process.exit(0);
}
if (GENERATE_ONLY) {
  const docDupGen = findDup(script.title, await recentUploadTitles(yt));
  if (docDupGen) {
    // T5c round 1 (minor 3): the blocked theme is CONSUMED for rotation even
    // though nothing saved — a gated clips channel must not re-derive the same
    // near-dup theme nightly (the yt-daily rejectedSeeds mirror).
    if (longSeed) {
      const stD = loadState();
      stD[slug] = { ...(stD[slug] || {}), usedLongSeeds: [...(stD[slug]?.usedLongSeeds || []), longSeed.title].slice(-40) };
      saveChannelState(slug, stD[slug]);
    }
    console.log(`GATE: duplicate episode title "${script.title}" ≈ "${docDupGen}" — doc script NOT saved (blocked); nothing to review`);
    await station('script', 'skipped', 'duplicate title — not saved for review');
    process.exit(0);
  }
  const seams = await import('./lib/review-seams.mjs');
  const { getScriptStore } = await import('./lib/script-store.mjs');
  const store = await getScriptStore();
  if (!store) {
    console.log('[review] script store unavailable — doc script NOT saved (fail-closed; the gate re-holds and this retries next run)');
    await station('script', 'failed', 'script store unavailable — not saved for review');
    process.exit(0);
  }
  const docTemplateId = await resolveTemplateId(slug);
  const saved = await seams.saveGeneratedScript({
    scriptStore: store,
    channelId: slug,
    templateId: docTemplateId || null,
    templateVersion: process.env.PIPELINE_TEMPLATE_VERSION || null,
    kind: 'doc',
    title: script.title,
    script: {
      hook: script.title,
      intro: script.intro,
      // {title, line} + the writer's key_line / footage / photos, so the resume renders them (docs/qa/review-keeps-chapters-qa.md)
      points: seams.docPointsOf(script.chapters),
      closing: script.outro,
      thumbHeadline: script.title,
    },
    // P5 round 1 (live MR pilot): the doc generation path does not track
    // per-claim sources — record that HONESTLY as empty arrays (the schema
    // allows it; sources added at review time) instead of letting an undefined
    // field crash the save. The /review desk's flagged-claims panel surfaces
    // required-sources docs as unsourced until the owner attaches sources.
    // 2026-11-25: they are tracked now — the desk shows every claim with its source
    sources: grounded.sources,
    claims: grounded.claims,
    factCheck: grounded.factCheck,
    quality: qualityReview ? (await import('./lib/script-pipeline.mjs')).qualityRecord(qualityReview) : null,
    packaging: packagingRecord,
    research: researchRecord ? { brief: researchRecord.brief, quota: researchRecord.evidence.quota, videos: researchRecord.evidence.videos.length, questions: researchRecord.evidence.comments.length, version: researchRecord.version } : null,
    // stored only for channels that switched plain English on — every other channel's record is byte-for-byte as before
    plainEnglish: DOC_STYLE?.plain_english ? plainEnglishStored : null,
    // M3: stored only for channels whose kit switched the story plan on — every other record is byte-for-byte as before
    storyPlan: storyPlanRecord,
    // human tone, test mode: stored only for channels whose kit switched it on
    humanTone: humanToneRecord,
    seed: longSeed?.title || null,
    themes: theme || null,
    publishAt: b.longSlot ? nextSlotOnDays(b.longSlot, docDaysOf(b)) : null,
    slotDate: process.env.REVIEW_SCRIPT_SLOT_DATE || today(),
    slotIdx: 0,
    jobId: process.env.PIPELINE_JOB_ID || null,
  });
  if (saved.ok) console.log(`[review] doc script saved awaiting_review (${saved.id}) — nothing renders until an owner approves at Studio > Review`);
  else console.log(`[review] WARN doc script not saved (${saved.error}) — the slot retries on the next run`);
  // saved for review = the script station is done; voice..upload stay unmarked
  if (saved.ok) await station('script', 'succeeded');
  else await station('script', 'failed', `script not saved for review (${saved.error})`);
  if (longSeed) {
    const stG = loadState();
    stG[slug] = { ...(stG[slug] || {}), usedLongSeeds: [...(stG[slug]?.usedLongSeeds || []), longSeed.title].slice(-40) };
    saveChannelState(slug, stG[slug]);
  }
  console.log(`[review] generate-only done: doc script ${saved.ok ? 'saved awaiting_review' : 'NOT saved'}, 0 renders, 0 uploads — approve at Studio > Review to resume at render`);
  process.exit(0);
}

// audit 2026-11-13 #6: exit explicitly — an open pooled DB connection kept the
// process alive after a successful upload until the pipeline's 45-min kill.
await station('script', 'succeeded');
const shipped = await renderAndShipEpisode(script, { yt, auth, intents, longSeed, docTemplateId })
  .catch(async (e) => { await failOpenStations(e); throw e; }); // station record only — the throw is unchanged
const { closeDb } = await import('./studio/lib/db.mjs');
await closeDb();
process.exit(shipExitCode(shipped));
