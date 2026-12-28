// #97 SHORTS CLIPPER — turns one long-form documentary into branded vertical
// Shorts candidates for the clips-first lane (#95).
//   node longvideo/shorts-clips.mjs ensure-queue <slug> [--max K] [--local <dir>] [--archive]
//     -- finds the newest successful doc render run, downloads the video + SRT
//     + meta artifacts, asks the LLM to rank the best self-contained moments,
//     cuts + repacks them vertical (brand-pad, house captions, title card),
//     uploads them as GitHub Release assets and writes the clip queue into the
//     channel state (yt-mcp/state/<slug>.json clipQueue) for the publisher (#98).
//     --local <dir> reads video.mp4 / episode.srt / meta.json from disk instead
//     of GitHub artifacts (offline dev/backfill mode; queue points at local files).
//     --archive (CI, #96) with --local: ALSO uploads the cut clips to the
//     clips Release — Actions runners are ephemeral, file:-only entries die
//     with the runner and every post-docDay clip fails forever.
// Needs: GITHUB_TOKEN (or GITHUB_PAT), ffmpeg on PATH, GEMINI/GROQ/CEREBRAS key.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { containsSyntheticMediaFor } from '../lib/synthetic-media.mjs';
import { loadEnv } from '../lib/env.mjs';
import { parseSrt } from '../lib/srt.mjs';
import { candidateWindows, capWindows, clipCaptionPlan, templateBurnsCaptions, parseSelection, pickTitles, cuesToWords, cardSvg, headerSvg, titleProblems, clipSeo, clipDescription } from '../lib/clipper.mjs';
import { checkSentence } from '../lib/claim-check.mjs';
import { buildAssCaptions, resolveTemplateId } from '../youtube-engine.mjs';
import { isDupTitle } from '../lib/dup-gate.mjs';
import { sendAlert } from '../lib/ntfy-alert.mjs';
import { loadChannelState, saveChannelState, loadAllStates } from '../lib/state.mjs';
import { resolveBrand } from '../lib/brand-resolve.mjs';
import { nextSlotOnDays } from '../lib/publish-days.mjs';
import { nextUnposted } from '../lib/clipper.mjs';
import { recentUploadTitles } from '../lib/dup-gate.mjs';
import { nextCounter } from '../lib/quota-ledger.mjs';
// #106 P5 T2c (D4/AC-P5-4): the deterministic-disclaimer helpers — the upload
// DESCRIPTION's machine append + the template_id chain resolution (pure
// module, no store/DB at import).
import { appendDisclaimers, declaredDisclaimers } from '../lib/review-seams.mjs';
// #106 T3 (S2): upload intents — the note before any videos.insert (D5), the
// two-step resumable upload (D6), the run-start open-intent resolution (D7a).
import { getUploadIntentStore, uploadWithIntent, recoverOpenIntents, makeFindByTitle, oauthAccessToken, titleFingerprint, matchUploadedIntentsToQueue, slotISOOnDate } from '../lib/upload-intents.mjs';

loadEnv();
const REPO = process.env.GH_REPO || 'muzzamilhassan/automation';
// Actions pass the workflow token as GH_TOKEN; local runs use GITHUB_TOKEN/GITHUB_PAT
const TOK = process.env.GITHUB_TOKEN || process.env.GITHUB_PAT || process.env.GH_TOKEN || '';
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
// Main-module guard (#96): importing this file (tests, channel-pipeline's args
// builder) must not read argv, resolve a brand or exit.
const IS_MAIN = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

// post-next exit contract (audit 2026-11-13 #7) — channel-pipeline reads it:
//   POSTED      a Short shipped (or was already shipped today / recovered)
//   NOTHING_DUE nothing was due: off day, or queue consumed with a fresh doc
//   NO_CLIP     a Short was due but none could be posted (empty+stale docs,
//               exhausted queue, quota) — the pipeline records a failed day
// Anything else = a failure. Declared ABOVE the top-level CLI dispatch: a
// const read before its declaration line throws (TDZ) — live run 43724498853
// exited 1 instead of 4 when this sat below `await postNext()`.
export const CLIP_EXIT = Object.freeze({ POSTED: 0, NOTHING_DUE: 3, NO_CLIP: 4 });

// Audit #9 — clip-feed run identity. The doc-day feed runs inside the SAME CI
// run that uploads the lf-<slug> artifact, so it must record that run's id:
// 'local-<ts>' made a fed doc look unclipped to the artifact self-feed.
export function localFeedRunId(env = process.env, nowMs = Date.now()) {
  return env.GITHUB_RUN_ID ? String(env.GITHUB_RUN_ID) : `local-${nowMs}`;
}

// Pure: pick the newest unexpired lf-<slug> artifact's run that is not yet
// clipped (artifacts newest-first, as GET actions/artifacts?name= returns them).
// Stops at the first already-clipped run — only the newest doc is a candidate.
export function pickDocRun(artifacts = [], clipQueue = {}) {
  const done = new Set((clipQueue?.doneRuns || []).map(String));
  const last = clipQueue?.lastRunId != null ? String(clipQueue.lastRunId) : null;
  for (const a of artifacts) {
    if (a?.expired) continue;
    const id = String(a?.workflow_run?.id ?? '');
    if (!id) continue;
    if (id === last || done.has(id)) return { runId: null, reason: `run ${id} already clipped` };
    return { runId: id };
  }
  return { runId: null, reason: 'no doc artifacts' };
}

// post-next's pick with ONE self-feed (2026-12-22, docs/qa/clips-refill-qa.md
// R1-R3). DFD's queue held 4 posted clips — not empty, so the empty-queue
// self-feed never ran and every run since 13 Dec skipped. Now: no usable pick
// (queue empty, or every entry posted / a live-title dup) ⇒ refill() once
// (ensureQueue: pickDocRun never re-cuts a doc in doneRuns/lastRunId), then
// pick again through the same pickFrom (posted + dup checks). fedThisRun: the
// empty-queue self-feed already ran this run — never a second refill.
export async function pickOrSelfFeed({ queue = [], pickFrom, refill, fedThisRun = false }) {
  const pick = queue.length ? pickFrom(queue) : null;
  if (pick || fedThisRun) return { pick, queue, refilled: false };
  const fresh = (await refill()) || [];
  return { pick: fresh.length ? pickFrom(fresh) : null, queue: fresh, refilled: true };
}

// LLM retry policy (2026-12-22, R5): the 21 Dec refill died on Gemini 429 →
// Groq 413 → Cerebras 402 with no retry. A busy answer (429/503) gets ONE more
// try after 5s; anything else goes straight to the next provider. Bounded so a
// CI run waits at most retries × backoffMs per provider.
export const LLM_RETRY = Object.freeze({ statuses: Object.freeze([429, 503]), retries: 1, backoffMs: 5000 });
export async function fetchWithRetry(doFetch, { retries = LLM_RETRY.retries, backoffMs = LLM_RETRY.backoffMs, statuses = LLM_RETRY.statuses, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), onRetry = () => { } } = {}) {
  for (let attempt = 0; ; attempt++) {
    const res = await doFetch();
    if (res.ok || attempt >= retries || !statuses.includes(res.status)) return res;
    onRetry(res.status);
    await sleep(backoffMs);
  }
}

// CLI wiring — module-level lets so ensureQueue/postNext keep their closures;
// only initialized when this file IS the script being run.
let MODE = '', slug = null, localDir = null, maxArg = 3, archiveMode = false, b = null;
let PAD = '0x0A0A0A';
let log = (m) => console.log(m);
let fail = async (why) => { throw new Error(why); };
async function initCli() {
  MODE = process.argv[2] || '';
  slug = process.argv[3] || null;
  const args = process.argv.slice(4);
  archiveMode = args.includes('--archive');
  localDir = args.includes('--local') ? args[args.indexOf('--local') + 1] : null;
  maxArg = args.includes('--max') ? Number(args[args.indexOf('--max') + 1]) || 3 : 3;
  if (MODE !== 'ensure-queue' && MODE !== 'post-next') {
    console.log('usage: node longvideo/shorts-clips.mjs ensure-queue <slug> [--max K] [--local <dir>] [--archive]');
    console.log('       node longvideo/shorts-clips.mjs post-next <slug>');
    process.exit(2);
  }
  b = await resolveBrand(slug);
  if (!b) { console.error(`[clips] unknown slug: ${slug}`); process.exit(1); }
  PAD = (b.bg || '#0A0A0A').replace('#', '0x');
  log = (m) => console.log(`[clips:${slug}] ${m}`);
  fail = async (why, err) => {
    const detail = err ? String(err.message || err).slice(0, 200) : null;
    log(`✗ ${why}${detail ? ': ' + detail.slice(0, 120) : ''}`);
    await sendAlert({
      kind: 'problem',
      channel: slug,
      title: 'the clip queue could not be prepared, so no Short today',
      message: `${why.charAt(0).toUpperCase()}${why.slice(1)}. Without a queue there is nothing to cut a Short from, so today's Short is skipped.`,
      action: 'Open the run log for this channel and re-run once the cause is fixed.',
      details: detail,
    });
    process.exit(1);
  };
}
if (IS_MAIN) await initCli();

// CLI contract for the doc-day pipeline feed (channel-pipeline Phase 5b):
// --local cuts from the fresh in-job render (its artifacts upload only later in
// the workflow); --archive ALSO pushes the cut clips to the clips Release —
// Actions runners are ephemeral, so file:-only entries die with the runner and
// every post-docDay clip fails forever (#96 hotfix). Dev runs stay pure-local.
export function ensureQueueArgs({ slug, feedDir, max = 4, ci = false }) {
  const args = ['ensure-queue', slug, '--local', feedDir, '--max', String(max)];
  if (ci) args.push('--archive');
  return args;
}

// ---------- gh api (artifact/release access) ----------
const ghApi = async (pathname) => {
  const r = await fetch(`https://api.github.com/repos/${REPO}/${pathname}`, {
    headers: { Authorization: `Bearer ${TOK}`, Accept: 'application/vnd.github+json', 'User-Agent': 'quarry-clips' },
  });
  if (!r.ok) throw new Error(`gh api ${pathname}: HTTP ${r.status}`);
  return r.json();
};
async function downloadArtifact(art, into) {
  const r = await fetch(art.archive_download_url, { headers: { Authorization: `Bearer ${TOK}`, 'User-Agent': 'quarry-clips' } });
  const zip = path.join(into, art.name + '.zip');
  fs.writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
  spawnSync('unzip', ['-o', zip, '-d', into], { stdio: 'ignore' });
  fs.rmSync(zip, { force: true });
}

// ---------- LLM moment ranking (compact chain: gemini -> groq -> cerebras) ----------
async function llm(prompt) {
  // retries: Gemini/Groq get LLM_RETRY's one retry on 429/503; Cerebras none
  const call = async (name, url, headers, body, pick, retries) => {
    try {
      const res = await fetchWithRetry(() => fetch(url, { method: 'POST', headers, body: JSON.stringify(body) }), {
        retries,
        onRetry: (status) => log(`  [brain] ${name} HTTP ${status} — retrying once in ${LLM_RETRY.backoffMs / 1000}s`),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const txt = pick(await res.json());
      if (txt && String(txt).trim().length > 10) return String(txt);
      throw new Error('short/empty');
    } catch (e) { log(`  [brain] provider failed: ${String(e.message).slice(0, 60)}`); return null; }
  };
  let t = null;
  if (process.env.GEMINI_API_KEY) {
    t = await call('gemini', `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
      { 'Content-Type': 'application/json' },
      { contents: [{ parts: [{ text: prompt }] }] },
      (j) => j?.candidates?.[0]?.content?.parts?.[0]?.text, LLM_RETRY.retries);
  }
  if (!t && process.env.GROQ_API_KEY) {
    t = await call('groq', 'https://api.groq.com/openai/v1/chat/completions',
      { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      { model: 'openai/gpt-oss-120b', messages: [{ role: 'user', content: prompt }], temperature: 0.4 },
      (j) => j?.choices?.[0]?.message?.content, LLM_RETRY.retries);
  }
  if (!t && process.env.CEREBRAS_API_KEY && !String(process.env.AI_DISABLED_PROVIDERS || '').toLowerCase().split(',').map((s) => s.trim()).includes('cerebras')) { // 2026-12-24: AI_DISABLED_PROVIDERS
    t = await call('cerebras', 'https://api.cerebras.ai/v1/chat/completions',
      { Authorization: `Bearer ${process.env.CEREBRAS_API_KEY}`, 'Content-Type': 'application/json' },
      { model: 'gpt-oss-120b', messages: [{ role: 'user', content: prompt }], temperature: 0.4 },
      (j) => j?.choices?.[0]?.message?.content, 0);
  }
  return t;
}

// ---------- ffmpeg: cut + vertical repack + captions + title card ----------
// 2026-11-27 (owner: the Shorts looked empty): the whole 9:16 frame is used — a
// blurred, darkened copy of the moment fills it, the moment sits above the middle,
// its title stays on top and the captions sit below (CLIP_LAYOUT), never black bars.
export const CLIP_LAYOUT = Object.freeze({ videoY: 560, captionY: 1430 });
export function clipFilter(assFile, layout = CLIP_LAYOUT) {
  const capFilter = assFile ? `,subtitles='${assFile.replace(/\\/g, '/').replace(/:/g, '\\:')}':fontsdir=image-tools/fonts` : '';
  return `[0:v]split=2[src][fgsrc];` +
    `[src]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,boxblur=28:2,eq=brightness=-0.38:saturation=0.7[bg];` +
    `[fgsrc]scale=1080:-2,setsar=1[fg];` +
    `[bg][fg]overlay=0:${layout.videoY}[base];` +
    `[base][2:v]overlay=0:0[hd];` +
    `[hd][1:v]overlay=0:0:enable='lte(t,0.8)'[pc];` +
    `[pc]format=yuv420p${capFilter}[v]`;
}

function cutClip(videoFile, out, startSec, durSec, assFile, cardPng, headerPng) {
  const vf = clipFilter(assFile);
  const r = spawnSync(FFMPEG, ['-y', '-v', 'error', '-ss', String(startSec), '-t', String(durSec), '-i', videoFile,
    '-i', cardPng, '-i', headerPng, '-filter_complex', `${vf}`, '-map', '[v]', '-map', '0:a?',
    '-t', String(durSec), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-c:a', 'aac', '-b:a', '128k', '-ar', '44100',
    '-avoid_negative_ts', 'make_zero', '-max_muxing_queue_size', '1024', '-movflags', '+faststart', out],
    { stdio: ['ignore', 'ignore', 'pipe'], timeout: 600000 });
  if (r.status !== 0 || !fs.existsSync(out) || fs.statSync(out).size < 50000) {
    throw new Error(`ffmpeg cut failed: ${String(r.stderr).slice(-200)}`);
  }
}

// ---------- Release archive + queue mapping (exported for tests) ----------
// Uploads the cut clips to the Release `clips-<slug>-<docRunId>` (09-14 archive
// pattern — the publisher never re-downloads from YouTube) and maps them to
// queue entries. Runs whenever the queue must be Release-backed: artifact mode,
// or --local --archive in CI (#96). Each asset POST retries 3× (2s backoff;
// thrown fetch errors count as failed attempts) and a clip that never uploads
// is DROPPED with a loud [alert] log + ntfy — a queued entry without a
// servable url fails forever with "neither a local file nor a Release asset
// URL" once the runner that cut it is gone. If the Release itself can't be
// created/found the run fails loudly (no unhandled throw). Pure --local dev
// mode (archive=false) skips the Release entirely and queues file: paths.
export async function archiveAndMapClips({ slug, docRunId, clips, archive, local, backoffMs = 2000, tok = TOK, repo = REPO, log = (m) => console.log(m), alert = sendAlert, fetchImpl = fetch }) {
  if (archive) {
    const tag = `clips-${slug}-${docRunId}`;
    const ghApi = async (pathname) => {
      const r = await fetchImpl(`https://api.github.com/repos/${repo}/${pathname}`, {
        headers: { Authorization: `Bearer ${tok}`, Accept: 'application/vnd.github+json', 'User-Agent': 'quarry-clips' },
      });
      if (!r.ok) throw new Error(`gh api ${pathname}: HTTP ${r.status}`);
      return r.json();
    };
    let rel = null;
    try { rel = await ghApi(`releases/tags/${tag}`); } catch { }
    if (!rel || !rel.id) {
      try {
        const cr = await fetchImpl(`https://api.github.com/repos/${repo}/releases`, {
          method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', 'User-Agent': 'quarry-clips' },
          body: JSON.stringify({ tag_name: tag, name: `Clips ${slug} ${docRunId}`, body: `Vertical Shorts candidates from doc run ${docRunId} (#97).` }),
        });
        rel = cr.ok ? await cr.json() : await ghApi(`releases/tags/${tag}`);
      } catch { }
      if (!rel || !rel.id) await fail(`Release ${tag} unavailable (create + lookup failed) — clips cannot be archived`);
    }
    const dropped = [];
    const kept = [];
    for (const c of clips) {
      const name = path.basename(c.file);
      const existing = (rel.assets || []).find((a) => a.name === name);
      if (existing) { c.asset = existing.name; c.url = existing.url; kept.push(c); continue; }
      let up = null;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          up = await fetchImpl(`https://uploads.github.com/repos/${repo}/releases/${rel.id}/assets?name=${name}`, {
            method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/octet-stream', 'User-Agent': 'quarry-clips' }, body: fs.readFileSync(c.file),
          });
        } catch (e) {
          up = null; // a thrown fetch (ECONNRESET on a 25-60MB body) = failed attempt
          log(`[warn] asset upload attempt ${attempt}/3 threw for ${name}: ${String(e.message).slice(0, 80)}`);
        }
        if (up && up.ok) break;
        if (attempt < 3) { log(`[warn] asset upload attempt ${attempt}/3 failed for ${name}${up ? ` (HTTP ${up.status})` : ''} — retrying`); await new Promise((r) => setTimeout(r, backoffMs)); }
      }
      if (!up || !up.ok) {
        dropped.push(c);
        log(`[alert] DROPPED part ${c.part} "${c.title}" — Release asset ${name} failed to upload after 3 attempts; queueing it would fail forever with "neither a local file nor a Release asset URL"`);
        continue;
      }
      const asset = await up.json();
      c.asset = asset.name; c.url = asset.url;
      kept.push(c);
    }
    if (dropped.length) {
      // the #96 orphaned-clip failure mode was DISCOVERED via ntfy — a drop
      // must push too (sendAlert never throws; the queue save must not die here)
      const names = dropped.map((c) => `part ${c.part} "${c.title}"`);
      await alert({
        kind: 'warning',
        channel: slug,
        title: `${dropped.length} clip${dropped.length === 1 ? '' : 's'} could not be saved - the rest are queued`,
        message: `${names.join(', ')} could not be stored for posting, so ${dropped.length === 1 ? 'it was' : 'they were'} dropped from the queue. A clip with no stored file would fail forever.`,
        action: dropped.length === clips.length ? 'Re-run the clip step once GitHub is reachable.' : 'Nothing needed for the clips that saved; the rest go out as planned.',
        details: `${names.join(', ')} — Release asset upload failed after 3 attempts. ${kept.length}/${clips.length} clips queued.`,
      });
    }
    clips = kept;
  }
  return clips.map((c) => ({ part: c.part, title: c.title, asset: c.asset, url: c.url, startSec: c.startSec, durSec: c.durSec, file: local ? c.file : undefined }));
}

// One on-the-fly lookup for a queued clip that lost its local file AND its url
// (e.g. queued by a pre-#96 --local run from a since-dead runner): find the
// asset on the doc run's clips Release before giving up. Returns {asset,url}
// or null — null falls through to the existing fail (its ntfy already fires).
export async function lookupQueuedClipAsset({ slug, docRunId, clip, tok = TOK, repo = REPO, fetchImpl = fetch }) {
  if (!docRunId) return null;
  try {
    const r = await fetchImpl(`https://api.github.com/repos/${repo}/releases/tags/clips-${slug}-${docRunId}`, {
      headers: { Authorization: `Bearer ${tok}`, Accept: 'application/vnd.github+json', 'User-Agent': 'quarry-clips' },
    });
    if (!r.ok) return null;
    const rel = await r.json();
    const name = clip.asset || `clip-${String(clip.part).padStart(2, '0')}.mp4`;
    const a = (rel.assets || []).find((x) => x.name === name);
    return a ? { asset: a.name, url: a.url } : null;
  } catch { return null; }
}

// ---------- ensure-queue ----------
async function ensureQueue() {
const st = loadChannelState(slug);
const docTitle = (meta) => meta?.title || `${b.label} documentary`;
const tmp = localDir ? null : path.join('longvideo', `sc-tmp-${slug}`);
let videoFile, srtFile, meta, docRunId;
let usedClean = false; // cut from the caption-free copy (artifact mode; the doc-day feed says so in its meta)

if (localDir) {
  docRunId = localFeedRunId(process.env, Date.now());
  videoFile = path.join(localDir, 'video.mp4');
  srtFile = path.join(localDir, 'episode.srt');
  meta = JSON.parse(fs.readFileSync(path.join(localDir, 'meta.json'), 'utf8'));
  if (!fs.existsSync(videoFile) || !fs.existsSync(srtFile)) await fail(`--local dir needs video.mp4 + episode.srt`);
  log(`local mode: ${videoFile}`);
} else {
  if (!TOK) await fail('GITHUB_TOKEN/GITHUB_PAT missing — cannot read doc artifacts');
  // Audit #9: find docs by artifact NAME. Scanning the 14 newest successful
  // runs covered ~7h once the external 30-min heartbeat started (48 runs/day).
  const docArts = (await ghApi(`actions/artifacts?name=lf-${slug}&per_page=10`)).artifacts || [];
  const pick = pickDocRun(docArts, st.clipQueue);
  if (!pick.runId) { log(`nothing new to clip (${pick.reason})`); return 'nothing-new'; }
  const arts = (await ghApi(`actions/runs/${pick.runId}/artifacts`)).artifacts || [];
  const chosen = {
    runId: pick.runId,
    // 2026-11-27: the caption-free copy first — the full render has captions burnt in
    clean: arts.find((a) => a.name === `lf-clean-${slug}` && !a.expired),
    vid: arts.find((a) => a.name === `lf-${slug}` && !a.expired),
    srt: arts.find((a) => a.name === `lf-srt-${slug}` && !a.expired),
    meta: arts.find((a) => a.name === `lf-meta-${slug}` && !a.expired),
  };
  if (!chosen.vid) await fail(`doc run ${chosen.runId}: lf-${slug} artifact vanished between listing and download`);
  if (!chosen.srt) await fail(`doc run ${chosen.runId} has no lf-srt-${slug} artifact — it predates #96; wait for the next docDay run`);
  docRunId = chosen.runId;
  fs.mkdirSync(tmp, { recursive: true });
  log(`clipping doc run ${docRunId}`);
  if (chosen.clean) await downloadArtifact(chosen.clean, tmp);
  else await downloadArtifact(chosen.vid, tmp);
  await downloadArtifact(chosen.srt, tmp);
  if (chosen.meta) await downloadArtifact(chosen.meta, tmp);
  videoFile = path.join(tmp, chosen.clean ? `lf-clean-${slug}.mp4` : `lf-${slug}.mp4`);
  usedClean = Boolean(chosen.clean);
  log(chosen.clean ? 'clipping the caption-free copy' : 'no caption-free copy for this doc — clipping the full render');
  srtFile = path.join(tmp, `lf-srt-${slug}.srt`);
  const metaPath = path.join(tmp, `lf-meta-${slug}.json`);
  meta = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf8')) : {};
  if (!fs.existsSync(videoFile)) await fail('video mp4 missing after artifact extract');
}

// ---------- candidates -> LLM ranking -> dup-safe titles ----------
const cues = parseSrt(fs.readFileSync(srtFile, 'utf8'));
if (!cues.length) await fail('SRT parsed to zero cues', new Error('empty srt'));
const allWindows = candidateWindows(cues, { minDur: 20, maxDur: 60, stepCues: 2 });
if (!allWindows.length) await fail('no candidate windows built from SRT');
// R4 (docs/qa/clips-refill-qa.md): a bounded, evenly spread set goes to the ranking —
// every later windows[p.index] reads THIS array (re-numbered 0..n-1)
const windows = capWindows(allWindows);
log(`${allWindows.length} candidate windows, ${windows.length} sent to the ranking (target ${maxArg})`);

// Research for Shorts (owner 2026-12-19: research-led clip titles). When the channel's template turns research on,
// the source documentary's saved audience brief (scripts.full_render_input.research) steers which moments are picked
// and how they are titled. Titles keep every check below (numbers and names spoken in the clip, no advice, no dups).
// Any failure = no brief, the prompt is exactly as before.
let clipBrief = '';
let clipPackaging = false; // packaged clip titles (owner 2026-12-19) when the template has quality.packaging on
let docPackagingRec = null; // the clipped documentary's checked packaging (descriptions + tags for clips, 2026-12-19)
let clipEnforce = false; // enforced clip titles (owner 2026-12-19): quality.clip_titles 'enforce' — unchecked titles never go out
let clipAccent = b.accent; // a template with its own accent (doc_presentation.accent) colours its Shorts too
let templateHint = null; // does this channel's template render captions? (older lf-meta has no captionsBurnt flag)
try {
  const { REGISTRY_META } = await import('../studio/lib/template-registry.data.js');
  const { resolveQuality } = await import('../lib/script-styles.mjs');
  const { clipBriefLines, scriptForDoc } = await import('../lib/clipper.mjs');
  const clipTemplateId = await resolveTemplateId(slug);
  templateHint = templateBurnsCaptions(clipTemplateId ? REGISTRY_META[clipTemplateId] : null);
  clipAccent = REGISTRY_META[clipTemplateId]?.doc_presentation?.accent || clipAccent;
  if (clipTemplateId && REGISTRY_META[clipTemplateId]) clipPackaging = resolveQuality(REGISTRY_META[clipTemplateId]).packaging === 'on';
  if (clipTemplateId && REGISTRY_META[clipTemplateId]) clipEnforce = clipPackaging && resolveQuality(REGISTRY_META[clipTemplateId]).clip_titles === 'enforce';
  const clipResearch = Boolean(clipTemplateId && REGISTRY_META[clipTemplateId]) && resolveQuality(REGISTRY_META[clipTemplateId]).research === 'on';
  if (clipResearch || clipPackaging) {
    const { db, dbReady } = await import('../studio/lib/db.mjs');
    if (dbReady && db) {
      const rows = await db`SELECT title, full_render_input->'research'->'brief' AS brief, full_render_input->'packaging' AS packaging FROM scripts WHERE channel_id = ${slug} AND kind = 'doc' ORDER BY created_at DESC LIMIT 10`;
      const row = scriptForDoc(rows, docTitle(meta), isDupTitle);
      if (clipResearch) {
        clipBrief = clipBriefLines(row?.brief);
        log(clipBrief ? `research: the clips use "${String(row.title).slice(0, 50)}"'s audience brief` : 'research: no brief saved for this documentary — titles as before');
      }
      if (clipPackaging) {
        docPackagingRec = row?.packaging && typeof row.packaging === 'object' ? row.packaging : null;
        log(docPackagingRec ? 'packaging: clip descriptions and tags come from the documentary\'s checked packaging' : 'packaging: no packaging saved for this documentary — clip descriptions and tags as before');
      }
    }
  }
} catch (e) { clipBrief = ''; log(`research: skipped (${String(e.message).slice(0, 80)}) — titles as before`); }

const CLIP_TITLES_ASK = '\nPackaging: for EACH pick also return "titles": up to 3 title variants [{"text":"...","type":"search|curiosity|problem|educational|story"}], each a different type, under 60 characters. Build every title mostly from words that appear in that segment (a checker rejects titles whose main words the segment does not use, including synonyms, and any detail it does not say); no clickbait, no ALL CAPS, no advice, no numbers the segment does not say.';
const rankingPrompt = `You are a YouTube Shorts editor. Below are numbered candidate segments (transcripts) from one documentary titled "${docTitle(meta)}" in the ${b.niche} niche.
Pick the ${maxArg} BEST standalone Shorts moments: self-contained story, strong hook potential, works without the surrounding context. Prefer segments that end on a payoff.
For EACH pick return: index (the candidate number), title (a Shorts title, max 60 chars, no channel suffix), altTitle (a different angle on the same clip).
Titles may only use numbers, amounts, percentages and names that are SPOKEN in that segment; never invent a statistic. A title without numbers is fine.${clipBrief ? `\n${clipBrief}` : ''}${clipPackaging ? CLIP_TITLES_ASK : ''}
Reply with ONLY JSON: {"picks":[{"index":0,"title":"...","altTitle":"..."}]} ranked best first.

CANDIDATES:
${windows.map((w) => `[${w.i}] (${w.startSec}s-${w.endSec}s) ${w.text}`).join('\n\n')}`;

const raw = await llm(rankingPrompt);
if (!raw) await fail('LLM moment selection failed (all providers)');
const picked = parseSelection(raw, windows);
const { packClipPick } = await import('../lib/clipper.mjs');
const { checkTitleAgainst } = await import('../lib/packaging.mjs');
const picks = clipPackaging ? picked.map((p) => packClipPick(p, windows[p.index]?.text, checkTitleAgainst, { enforce: clipEnforce })) : picked;
if (clipPackaging) log(`packaging${clipEnforce ? ' (enforce)' : ''}: ${picks.filter((p) => p.packaged).length}/${picks.length} clips got a checked typed title${clipEnforce ? `, ${picks.filter((p) => p.rejected).length} dropped (no title passed)` : ''}`);
if (!picks.length) await fail('LLM returned no valid picks', new Error(raw.slice(0, 120)));

const recent = (st.titleHistory || []).map((h) => h.t || h).filter(Boolean);
const grounded = (t, p) => {
  const bad = titleProblems(t, windows[p.index]?.text, checkSentence);
  if (bad.length) log(`  title refused ("${t}"): ${bad[0]}`);
  return bad.length === 0;
};
const titled = pickTitles(picks, recent, isDupTitle, grounded).slice(0, maxArg);
if (!titled.length) await fail(picks.some((p) => p.rejected) ? 'no clip had a title that passed the title checks and was not a recent duplicate — no Shorts from this documentary' : 'every picked clip title collided with recent uploads');

// ---------- cut + repack + release/queue ----------
// No double subtitles (docs/qa/clip-captions-qa.md): clip captions only on a video without its own
const capPlan = clipCaptionPlan({ clean: usedClean, meta, templateHint });
log(`captions: ${capPlan.burn ? 'clip captions on' : 'no clip captions'} — ${capPlan.reason}`);
const workDir = localDir ? path.join(localDir, 'clips') : tmp;
fs.mkdirSync(workDir, { recursive: true });
const clips = [];
for (let n = 0; n < titled.length; n++) {
  const p = titled[n];
  const w = windows[p.index];
  const out = path.join(workDir, `clip-${String(n + 1).padStart(2, '0')}.mp4`);
  const cardPng = path.join(workDir, `card-${n + 1}.png`);
  await sharp(Buffer.from(cardSvg({ title: p.title, brand: b.label, subline: docTitle(meta), accent: clipAccent, bg: b.bg || '#0A0A0A' }))).png().toFile(cardPng);
  const winCues = cues.filter((c) => c.start >= w.startSec - 0.5 && c.end <= w.endSec + 0.5);
  let assFile = null;
  if (capPlan.burn) {
    try {
      const ass = buildAssCaptions(cuesToWords(winCues, w.startSec), { w: 1080, h: 1920, y: CLIP_LAYOUT.captionY, ...(clipAccent !== b.accent && /^#[0-9a-f]{6}$/i.test(clipAccent) ? { keyColour: `&H00${clipAccent.slice(5, 7)}${clipAccent.slice(3, 5)}${clipAccent.slice(1, 3)}&`.toUpperCase() } : {}) });
      assFile = path.join(workDir, `cap-${n + 1}.ass`);
      fs.writeFileSync(assFile, ass, 'utf8');
    } catch (e) { log(`  [warn] captions skipped: ${String(e.message).slice(0, 60)}`); }
  }
  const headerPng = path.join(workDir, `head-${n + 1}.png`);
  await sharp(Buffer.from(headerSvg({ title: p.title, brand: b.label, accent: clipAccent }))).png().toFile(headerPng);
  cutClip(videoFile, out, w.startSec, w.durSec, assFile, cardPng, headerPng);
  clips.push({ part: n + 1, file: out, title: p.title, startSec: w.startSec, durSec: w.durSec, ...(clipPackaging && docPackagingRec ? { seo: clipSeo({ clipText: w.text, docPackaging: docPackagingRec }) } : {}) });
  log(`✓ clip ${n + 1}: "${p.title}" (${w.startSec}s +${w.durSec}s)`);
}
if (!clips.length) await fail('zero clips encoded');

// GitHub Release assets (09-14 archive pattern — the publisher never re-downloads from YouTube)
// + queue mapping. #96: --archive extends this to the --local doc-day feed in
// CI; failed uploads are DROPPED with a loud [alert] in every Release-backed
// mode — never queue an entry without a servable url.
const entries = await archiveAndMapClips({ slug, docRunId, clips, archive: !localDir || archiveMode, local: !!localDir, log });
// #96 review r1: an ALL-fail batch must fail loudly BEFORE saveChannelState —
// saving it would append the run to doneRuns (artifact path: marked
// "already clipped" forever) and arm Phase 5b's fedToday guard against a
// same-day retry, while post-next's empty queue is a silent skip on fresh docs.
// The per-clip drops were already ntfy'd inside the uploader.
if (entries.length === 0) await fail(`all ${clips.length} clips failed Release upload`);

// queue into the channel state (publisher #98 consumes it)
st.clipQueue = {
  lastRunId: docRunId,
  doneRuns: [...(st.clipQueue?.doneRuns || []), String(docRunId)].slice(-12),
  docTitle: docTitle(meta),
  createdAt: new Date().toISOString(),
  local: localDir ? true : undefined,
  clips: entries,
};
saveChannelState(slug, st);
if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
log(`queue ready: ${entries.length} clips from run ${docRunId} -> yt-mcp/state/${slug}.json clipQueue`);
return 'clipped';
}

if (IS_MAIN) {
  if (MODE === 'ensure-queue') await ensureQueue();
  else if (MODE === 'post-next') await postNext();
  else console.log('usage: node longvideo/shorts-clips.mjs ensure-queue <slug> | post-next <slug>');
}

// ---------- post-next (#98): publish one queued clip ----------
// Fail-closed: empty/exhausted queue = logged skip + ntfy alert, never a
// re-upload. Title re-checked against LIVE recent uploads (the queue-time
// check was against titleHistory); dup clips are skipped, not re-titled.
async function postNext() {
  let st = loadChannelState(slug);
  const todayUTC = new Date().toISOString().slice(0, 10);
  if (st.clipLastPostDate === todayUTC && !process.env.CLIPS_FORCE) {
    log(`clip Short already posted today — done`);
    process.exit(0);
  }
  // #100: scheduled-off day (kit shortDays, Studio-set) — silent skip, no alert
  const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const todayName = DAY_NAMES[new Date().getUTCDay()];
  const shortDays = Array.isArray(b.shortDays) ? b.shortDays : [];
  if (shortDays.length && !shortDays.includes(todayName)) {
    log(`${todayName} is not a short day (${shortDays.join('/')}) — skipped`);
    process.exit(CLIP_EXIT.NOTHING_DUE);
  }
  // #99/#104 shared-pool ledger: use the active quota model (100 units/upload
  // default) so the legacy 1,700/upload cap doesn't block multi-channel days.
  const { evaluate, loadQuotaModel } = await import('../lib/quota-ledger.mjs');
  let quotaModel = null;
  try {
    const { db, dbReady } = await import('../studio/lib/db.mjs');
    if (dbReady && db) {
      const { adaptPostgres } = await import('../studio/lib/provider-routing.js');
      quotaModel = await loadQuotaModel(process.env.YT_GCP_PROJECT_ID || 'workspace-default', adaptPostgres(db));
    }
  } catch { quotaModel = null; }
  if (!quotaModel) quotaModel = await loadQuotaModel(process.env.YT_GCP_PROJECT_ID || 'workspace-default', null);
  const q = evaluate(loadAllStates(), { model: quotaModel });
  if (!q.allowed) {
    log(`[quota] upload skipped — shared pool ${q.usedUnits}/${q.dailyLimit} units today (${q.uploadsToday} uploads) — resets midnight PT`);
    await sendAlert({
      kind: 'warning',
      channel: slug,
      title: 'no Short today - the daily upload budget is used up',
      message: `The workspace's YouTube budget for today is spent (${q.usedUnits}/${q.dailyLimit} units), so this clip was not uploaded. It stays in the queue and goes out on a later day.`,
      action: 'Nothing to do - the budget resets at midnight PT.',
      details: `quota: ${q.usedUnits}/${q.dailyLimit}, ${q.uploadsToday} uploads today`,
    });
    process.exit(CLIP_EXIT.NO_CLIP);
  }
  let queue = st.clipQueue?.clips || [];
  let fedThisRun = false; // one self-feed per run (R2, docs/qa/clips-refill-qa.md)
  if (!queue.length) {
    // #101 self-feed: nothing queued — try clipping the newest doc before giving up
    log('queue empty — checking for a new doc to clip...');
    await ensureQueue();
    fedThisRun = true;
    st = loadChannelState(slug);
    queue = (st.clipQueue && st.clipQueue.clips) || [];
    if (!queue.length) {
      // expected dry day (queue consumed, next doc day ahead) → silent skip;
      // alert only when docs are STALE (weekly cadence broken = real problem)
      const dd = st.deepdiveDate ? new Date(st.deepdiveDate).getTime() : 0;
      const stale = !dd || (Date.now() - dd) > 8 * 86400000;
      if (stale) {
        log(`clip queue empty AND docs stale (last ${st.deepdiveDate || 'never'}) — alerting`);
        await sendAlert({
          kind: 'problem',
          channel: slug,
          title: 'no Short today - the clip queue is empty and the long videos are stale',
          message: `There were no clips left to cut, and the last long video is from ${st.deepdiveDate || 'before any were made'}. Something is stopping the long videos from being made.`,
          action: 'Check that the long videos are still being produced for this channel.',
          details: `last doc: ${st.deepdiveDate || 'never'}`,
        });
      } else {
        log(`queue consumed — next doc day will refill (last doc ${st.deepdiveDate}) — silent skip`);
      }
      process.exit(stale ? CLIP_EXIT.NO_CLIP : CLIP_EXIT.NOTHING_DUE);
    }
  }

  // live dup gate needs the channel's recent upload titles
  const { google } = await import('googleapis');
  const envName = `YT_TOKEN_${slug.toUpperCase().replace(/-/g, '_')}`;
  const tokenFile = path.join('yt-mcp', 'channels', slug, 'token.json');
  const tokRaw = process.env[envName] || (fs.existsSync(tokenFile) ? fs.readFileSync(tokenFile, 'utf8') : '');
  if (!tokRaw) await fail('no YouTube token for live dup gate');
  const auth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: JSON.parse(tokRaw).refresh_token });
  const yt = new google.youtube({ version: 'v3', auth });

  // #106 T3 (D7a/AC-P4-8): resolve ANY open clip upload intent BEFORE picking.
  // A resolved intent = the clip is already on YouTube (a crashed run posted
  // it): mark the matching queue entry posted + today's state marks — the slot
  // is produced, never re-picked, never re-uploaded. Abandoned = a fresh clip
  // proceeds; open = the intent mutex guards the slot (the upload below then
  // conflict-skips).
  const intents = await getUploadIntentStore();
  if (intents) {
    const rec = await recoverOpenIntents({ store: intents, channelId: slug, kind: 'short', findByTitle: makeFindByTitle(yt, { log }), log });
    for (const o of rec.outcomes) {
      if (o.status === 'resolved' && o.kind === 'short') {
        log(`recovered clip upload ${o.videoId} (${o.slotDate}#${o.slotIdx}, ${o.via}) — marking the queue entry posted`);
        const fp = o.intent.title_fingerprint;
        const entry = (st.clipQueue?.clips || []).find((c) => !c.postedAt && titleFingerprint(c.title) === fp);
        if (entry) entry.postedAt = new Date().toISOString();
        else log(`  [warn] no unposted queue entry matches the recovered title — state marks still written`);
        st.clipLastPostDate = todayUTC;
        st.uploadsToday = nextCounter(st.uploadsToday);
        // Minor 8: the recovered clip's OWN schedule — committed publishAt
        // from the probe body, else the slot time on its own slot_date.
        const rp = o.publishAt || slotISOOnDate(o.slotDate, (b.slots && b.slots[0]) || '22:35');
        st.lastVideos = [{ videoId: o.videoId, publishAt: rp, title: o.title || o.intent.title_fingerprint || '', recovered: true }];
        // J2: keep the videoId (v) so the Library can link every Short, not just the newest
        st.titleHistory = [...(st.titleHistory || []), { t: o.title || o.intent.title_fingerprint || '', at: rp, v: o.videoId || undefined }].slice(-60);
        saveChannelState(slug, st);
        process.exit(0);
      }
      if (o.status === 'abandoned') log(`open intent ${o.slotDate}#${o.slotIdx} abandoned — proceeding with a fresh clip`);
      else if (o.status === 'open') log(`open intent ${o.slotDate}#${o.slotIdx} left open (${o.reason}) — the slot mutex holds`);
    }
  }
  // Round-1 MAJOR 4 TERMINAL SWEEP: a run that died AFTER markUploaded but
  // BEFORE its queue entry was marked posted would let title rotation
  // re-pick — and weeks later RE-UPLOAD — the same clip. The intent row
  // holds the fingerprint that prevents it: mark those entries posted
  // before picking. Bookkeeping only — the pick below still proceeds.
  // A function since 2026-12-22: a refilled queue (R3) is swept too.
  const sweepUploaded = async () => {
    if (!intents) return;
    try {
      const done = await intents.uploadedIntentsFor(slug, { sinceMs: 7 * 24 * 3600_000 });
      const matches = matchUploadedIntentsToQueue({ uploadedIntents: done.ok ? done.intents : [], clips: st.clipQueue?.clips || [] });
      if (matches.length) {
        for (const { entry } of matches) entry.postedAt = entry.postedAt || new Date().toISOString();
        saveChannelState(slug, st);
        log(`sweep: ${matches.length} queued clip(s) already uploaded per the intent ledger — marked posted, never re-picked`);
      }
    } catch (e) {
      log(`terminal sweep skipped (non-fatal): ${String(e.message).slice(0, 80)}`);
    }
  };
  await sweepUploaded();

  const liveTitles = await recentUploadTitles(yt, { max: 45 });
  // R1-R3 (docs/qa/clips-refill-qa.md): no usable clip (all posted / dup vs
  // live) ⇒ cut the newest unclipped doc ONCE, then pick again. DFD's 4 posted
  // clips blocked this from 13 Dec — the self-feed above ran only when empty.
  const fed = await pickOrSelfFeed({
    queue,
    fedThisRun,
    pickFrom: (q) => nextUnposted(q, liveTitles, isDupTitle),
    refill: async () => {
      log('no clip left to post — checking for a new documentary to clip...');
      await ensureQueue();
      st = loadChannelState(slug);
      await sweepUploaded();
      return st.clipQueue?.clips || [];
    },
  });
  queue = fed.queue;
  const pick = fed.pick;
  if (!pick) {
    log(`queue exhausted (all posted or dup vs live uploads) — Shorts skipped today`);
    await sendAlert({
      kind: 'problem',
      channel: slug,
      title: 'no Short today - every queued clip is already used',
      message: `All the clips in the queue have been posted or were skipped as duplicates of videos already on the channel. There is nothing left to post until the next long video is cut into clips.`,
      action: 'A new long video will refill the queue; check that one is due soon.',
    });
    process.exit(CLIP_EXIT.NO_CLIP);
  }
  const { clip, skipped } = pick;
  skipped.forEach((s) => log(`  skip part ${s.part}: ${s.reason}`));

  // fetch the clip file: local path (dev queue) or GitHub Release asset
  let file = clip.file;
  if (!file || !fs.existsSync(file)) {
    if (!clip.url) {
      // #96 hotfix: the entry may predate its Release upload (cut on a runner
      // that is long gone) — one on-the-fly lookup before giving up
      const docRunId = st.clipQueue?.lastRunId;
      const found = await lookupQueuedClipAsset({ slug, docRunId, clip });
      if (found) {
        log(`release fallback: found ${found.asset} on clips-${slug}-${docRunId}`);
        clip.asset = found.asset; clip.url = found.url;
      } else {
        await fail(`clip part ${clip.part} has neither a local file nor a Release asset URL`);
      }
    }
    if (!TOK) await fail('GITHUB_TOKEN/GITHUB_PAT missing — cannot download the clip asset');
    log(`downloading ${clip.asset}...`);
    const r = await fetch(clip.url, {
      headers: {
        Authorization: `Bearer ${TOK}`,
        Accept: 'application/octet-stream',
        'User-Agent': 'quarry-clips',
      },
    });
    if (!r.ok) await fail(`asset download HTTP ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 50000) {
      const preview = buf.subarray(0, 200).toString('utf8');
      await fail(`downloaded asset ${clip.asset} is too small (${buf.length} bytes): ${preview}`);
    }
    const magic = buf.subarray(4, 8).toString('utf8');
    if (magic !== 'ftyp' && buf.subarray(0, 4).toString('utf8') !== 'ftyp') {
      const preview = buf.subarray(0, 200).toString('utf8');
      await fail(`downloaded asset ${clip.asset} is not a valid MP4 (magic='${magic}'): ${preview}`);
    }
    fs.mkdirSync(`longvideo/sc-tmp-${slug}`, { recursive: true });
    file = path.join(`longvideo/sc-tmp-${slug}`, clip.asset || `clip-${clip.part}.mp4`);
    fs.writeFileSync(file, buf);
  }

  const publishAt = nextSlotOnDays((b.slots && b.slots[0]) || '22:35', b.shortDays); // only on a Shorts day
  // #106 P5 T2c (D4/AC-P5-4): the channel's active template may declare fixed
  // disclaimers — the upload DESCRIPTION carries them machine-appended (code,
  // never the LLM). Fail-open: no assignment / registry unreadable / nothing
  // declared = the description is byte-identical.
  let clipDisclaimers = null;
  try { clipDisclaimers = await declaredDisclaimers(await resolveTemplateId(slug)); } catch { }
  // Clip descriptions and tags (owner 2026-12-19): a clip cut with packaging on carries `seo` (its own first
  // sentence + the documentary's checked tags/hashtags); older queue entries keep today's text.
  const clipDescText = clip.seo ? clipDescription({ title: clip.title, seo: clip.seo, docTitle: st.clipQueue?.docTitle || b.label, label: b.label }) : [
    clip.title,
    '',
    `From our documentary "${st.clipQueue?.docTitle || b.label}".`,
    `Follow for daily ${b.kwShort || b.niche}.`,
    ...(b.hashtags ? [b.hashtags] : []),
  ].join('\n').trim();
  const description = appendDisclaimers(clipDescText, clipDisclaimers);
  const clipTags = clip.seo?.tags?.length >= 3 ? clip.seo.tags : (b.tags || []).slice(0, 12);

  log(`posting "${clip.title}" (part ${clip.part}) -> public ${publishAt}`);
  // #106 T3 (D6/AC-P4-6/7): two-step resumable upload — the intent row is the
  // INSERT mutex; the session URI is persisted BEFORE the first byte; the
  // videoId lands on the row on 201. Minor 7: the intent fingerprints the
  // EXACT uploaded title (sliced, as the resource sends it).
  const clipUploadTitle = clip.title.slice(0, 100);
  const up = await uploadWithIntent({
    store: intents, channelId: slug, slotDate: todayUTC, kind: 'short', slotIdx: 0,
    title: clipUploadTitle, jobId: process.env.PIPELINE_JOB_ID || null,
    accessToken: await oauthAccessToken(auth),
    resource: {
      snippet: { title: clipUploadTitle, description, tags: clipTags, categoryId: '27', defaultLanguage: 'en', defaultAudioLanguage: 'en' },
      status: { privacyStatus: 'private', publishAt, selfDeclaredMadeForKids: false, containsSyntheticMedia: containsSyntheticMediaFor({ kit: b }) },
    },
    bytes: fs.readFileSync(file), mediaPath: file, publishAt,
    log,
  });
  if (up.skipProduction && !up.videoId) {
    log(`clip upload skipped (intent conflict or past publishAt — the safe direction, AC-P4-6/D8)`);
    process.exit(0);
  }
  if (!up.ok) await fail(`clip upload failed: ${up.error}`);
  const videoId = up.videoId;
  if (up.conflict) {
    // Round-1 MAJOR 4: the slot was produced by a crashed run's clip — mark
    // THAT clip's queue entry (by the claimed intent's fingerprint), never
    // the current pick's. The current pick stays queued for its own day.
    log(`✓ claimed already-uploaded clip ${videoId} (intent conflict) — NOT re-uploaded`);
    const claimed = (st.clipQueue?.clips || []).find((c) => titleFingerprint(c.title) === up.existing?.title_fingerprint);
    if (claimed) {
      claimed.postedAt = claimed.postedAt || new Date().toISOString();
      log(`  marked "${String(claimed.title).slice(0, 50)}" posted (the claimed upload)`);
    } else {
      log(`  [warn] no queue entry matches the claimed title fingerprint`);
    }
    st.clipLastPostDate = todayUTC;
    st.uploadsToday = nextCounter(st.uploadsToday);
    saveChannelState(slug, st);
    process.exit(0);
  }
  log(`✓ queued ${videoId} -> https://youtube.com/shorts/${videoId}`);

  // #106 T5b SEAM 3 (D14): the video_id write-back — fail-soft; clips channels
  // never generate scripts, so this is a silent no-op (and the kind guard
  // keeps a claimed clip from stamping a generated shorts script row).
  try {
    const seams = await import('../lib/review-seams.mjs');
    const { getScriptStore } = await import('../lib/script-store.mjs');
    await seams.writeBackVideoId({
      scriptStore: await getScriptStore(), channelId: slug,
      jobId: process.env.PIPELINE_JOB_ID || null, kind: 'short', videoId, slotDate: todayUTC,
      log: (m) => log(`[review] ${m}`),
    });
  } catch { }

  // ledger (#99) + state marks (publisher once-per-day, verify claims, history)
  const now = new Date().toISOString();
  clip.postedAt = now;
  st.clipLastPostDate = todayUTC;
  st.uploadsToday = nextCounter(st.uploadsToday);
  st.lastVideos = [{ videoId, publishAt, title: clip.title }];
  st.titleHistory = [...(st.titleHistory || []), { t: clip.title, at: publishAt, v: videoId || undefined }].slice(-60); // J2: + videoId
  saveChannelState(slug, st);

  // FB/IG outbox — existing crosspost lanes pick it up unchanged
  fs.mkdirSync(`fb-outbox/${slug}`, { recursive: true });
  const stamp = `clip-${Date.now()}`;
  fs.copyFileSync(file, `fb-outbox/${slug}/${stamp}.mp4`);
  fs.writeFileSync(`fb-outbox/${slug}/${stamp}.json`, JSON.stringify({ videoFile: `fb-outbox/${slug}/${stamp}.mp4`, publishAt, title: clip.title, description, tags: clipTags, slug }, null, 2));
  log(`✓ fb-outbox staged (${stamp}.mp4)`);

  try {
    await yt.commentThreads.insert({ part: 'snippet', requestBody: { snippet: { videoId, topLevelComment: { snippet: { textOriginal: `Which one hit hardest? 👇 Subscribe for daily ${b.kwShort || b.niche}.` } } } } });
  } catch { }

  // archive the render (09-14 pattern) so the clip is never YouTube-dependent
  let archivedOk = false;
  try {
    if (process.env.GH_TOKEN || process.env.GITHUB_PAT) {
      const { archiveUpload } = await import('../yt-archive.mjs');
      await archiveUpload(videoId, file, (m) => log('  ' + m));
      archivedOk = true;
    }
  } catch (e) { log(`  [archive] skipped: ${String(e.message).slice(0, 60)}`); }
  // #132 social distribution — fail-open; a no-op unless SOCIAL_V2=shadow
  try { await (await import('../lib/social/enqueue.mjs')).enqueueSafe({ slug, videoId, kind: 'clip', title: clipUploadTitle, description, archived: archivedOk, publishAt, jobId: process.env.PIPELINE_JOB_ID || null }); } catch { }

  // proof-of-publication — verify-run alerts + exits non-zero on a miss
  const v = spawnSync('node', ['verify-run.mjs', slug], { stdio: 'inherit', timeout: 300000 });
  // audit #7: status is null when verify-run is killed or times out — that
  // used to read as success (`|| 0`). No proof of publication = failure.
  if (v.status === null) log(`verify-run ended without an exit status (signal=${v.signal || 'none'}${v.error?.code === 'ETIMEDOUT' ? ', TIMEOUT 300s' : ''}) — treating as failed`);
  process.exit(v.status ?? 1);
}
