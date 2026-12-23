// M2 — deterministic visual QC, the shadow step (docs/superpowers/specs/2026-12-23-m2-visual-qc-shadow.md QC14–QC16).
//
// Runs after the lane has written its props/doc and M1 has written storyboard.json, before the render:
//   1. measures what the pure checks need from the files themselves, inside one time budget — a 64-bit pHash of each
//      stock photo (sharp) and of one frame of each clip (ffmpeg), and the scene cuts inside each clip (ffmpeg scdet);
//   2. reads the channel's 30-day ledger (lib/asset-usage.mjs);
//   3. runs the pure checks (lib/visual-qc.mjs) and writes the resolved storyboard over M1's storyboard.json;
//   4. logs ONE summary line, and one credits line when there are credits.
// Shadow only: it changes nothing the renderer reads. It never throws; a failure logs "[visual-qc] skipped: …" and
// leaves M1's file as it was.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { resolveBinary } from './ffmpeg.mjs';
import { relevanceFloor } from '../explainer/relevance-floor.mjs';
import { phashFromGray, parseScdet, placements, runVisualQc, summaryLine } from './visual-qc.mjs';
import { readLedger } from './asset-usage.mjs';

export const DEFAULT_BUDGET_MS = 30000; // 30 s (was 90): the QQ doc job already runs 74–76 min of its 75-min doc limit + 120-min job limit
export const CALL_TIMEOUT_MS = 20000;
const SCDET_MAX_S = 60;
const errMsg = (e) => String((e && e.message) || e).slice(0, 160);
const isClipFile = (f) => /\.(mp4|mov|webm)$/i.test(String(f || ''));

function run(bin, args, timeoutMs, { binary = false } = {}) {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024, windowsHide: true, encoding: binary ? 'buffer' : 'utf8' }, (err, stdout, stderr) => {
      if (err) { err.stderr = stderr; reject(err); } else resolve({ stdout, stderr });
    });
  });
}

/** The pHash of a picture file or buffer (sharp: 32×32, grey, no alpha). */
export async function imagePhash(input) {
  const { default: sharp } = await import('sharp');
  const raw = await sharp(input).resize(32, 32, { fit: 'fill' }).greyscale().removeAlpha().raw().toBuffer();
  return phashFromGray(raw);
}

/** The pHash of one frame of a clip (1 s in, or the first frame of a shorter clip). */
export async function clipFramePhash(file, { ffmpeg = resolveBinary('ffmpeg'), atS = 1, timeoutMs = CALL_TIMEOUT_MS } = {}) {
  const grab = (ss) => run(ffmpeg, ['-v', 'error', '-ss', String(ss), '-i', file, '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-'], timeoutMs, { binary: true });
  let { stdout } = await grab(atS);
  if (!stdout || !stdout.length) ({ stdout } = await grab(0));
  if (!stdout || !stdout.length) throw new Error('no frame');
  return imagePhash(stdout);
}

/** The scene-cut times (s) in the first `seconds` of a clip — ffmpeg scdet, threshold 10, on a small copy of the frames. */
export async function clipCuts(file, { ffmpeg = resolveBinary('ffmpeg'), seconds = SCDET_MAX_S, timeoutMs = CALL_TIMEOUT_MS } = {}) {
  const { stderr } = await run(ffmpeg, ['-hide_banner', '-nostats', '-v', 'info', '-t', String(Math.max(0.5, seconds)), '-i', file, '-vf', 'scale=320:-2,scdet=threshold=10', '-an', '-f', 'null', '-'], timeoutMs);
  return parseScdet(stderr);
}

/**
 * QC15: pHash and cuts per stock file of a storyboard, in one budget. Returns { measures: { file: { phash, cuts } },
 * skipped: [ "file: what (why)" ] }. Never throws.
 */
export async function measureAssets(sb, { publicDir, sources = null, budgetMs = DEFAULT_BUDGET_MS, ffmpeg = resolveBinary('ffmpeg'), clock = Date.now } = {}) {
  const measures = {};
  const skipped = [];
  try {
    const t0 = clock();
    const left = () => budgetMs - (clock() - t0);
    const S = sb && Array.isArray(sb.scenes) ? sb.scenes : [];
    const src = (f) => { try { return sources && (typeof sources.get === 'function' ? sources.get(f) : sources[f]); } catch { return null; } };
    for (const p of placements(S)) {
      const rel = p.file;
      if (measures[rel]) continue;
      const m = { phash: null, cuts: null };
      measures[rel] = m;
      const abs = path.join(publicDir || '.', rel);
      if (!fs.existsSync(abs)) { skipped.push(`${rel}: not on disk`); continue; }
      const clip = isClipFile(rel);
      const timeout = () => Math.max(1, Math.min(CALL_TIMEOUT_MS, left()));
      if (left() <= 0) { skipped.push(`${rel}: pHash${clip ? ' and cuts' : ''} (time budget)`); continue; }
      try { m.phash = clip ? await clipFramePhash(abs, { ffmpeg, timeoutMs: timeout() }) : await imagePhash(abs); } catch (e) { skipped.push(`${rel}: pHash (${errMsg(e)})`); }
      if (!clip) continue;
      if (left() <= 0) { skipped.push(`${rel}: cuts (time budget)`); continue; }
      const onScreenS = p.scenes.reduce((n, k) => n + Math.max(0, ((S[k].timing || {}).end_ms - (S[k].timing || {}).start_ms) || 0), 0) / 1000;
      const r = src(rel);
      const srcS = r && Number(r.duration) > 0 ? Number(r.duration) : onScreenS;
      // the display copy is looped past the source length: never read past it, or the loop point looks like a cut
      const seconds = Math.min(onScreenS || SCDET_MAX_S, srcS || SCDET_MAX_S, SCDET_MAX_S);
      try { m.cuts = await clipCuts(abs, { ffmpeg, seconds, timeoutMs: timeout() }); } catch (e) { skipped.push(`${rel}: cuts (${errMsg(e)})`); }
    }
  } catch (e) {
    skipped.push(`measurements stopped (${errMsg(e)})`);
  }
  return { measures, skipped };
}

/**
 * QC14: the shadow step. `sb` is M1's storyboard (shadowStoryboard's return), `file` M1's storyboard.json, `sources`
 * the lane's file → source record map, `ledgerFile` the channel's 30-day ledger. Returns runVisualQc's result or null.
 */
export async function shadowVisualQc(sb, { file = null, publicDir = '.', sources = null, ledgerFile = null, env = process.env, log = console.log, now = Date.now(), measure = measureAssets } = {}) {
  const say = (m) => { try { log(m); } catch { /* a failing log changes nothing */ } };
  if (String((env && env.VISUAL_QC) || '').trim().toLowerCase() === 'off') { say('[visual-qc] off'); return null; }
  const tmp = file ? `${file}.qc-${process.pid}` : null;
  try {
    if (!sb || !Array.isArray(sb.scenes)) throw new Error('no storyboard (the M1 step was skipped)');
    const t0 = Date.now();
    const budget = Number(env && env.VISUAL_QC_BUDGET_MS);
    const { measures, skipped } = await measure(sb, { publicDir, sources, budgetMs: Number.isFinite(budget) && budget >= 0 ? budget : DEFAULT_BUDGET_MS });
    const ledger = ledgerFile ? readLedger(ledgerFile) : [];
    const floor = relevanceFloor(env && env.STOCK_RELEVANCE_FLOOR) || relevanceFloor(env && env.VISUAL_QC_FLOOR) || 1;
    const out = runVisualQc(sb, { sources, measures, ledger, floor, now });
    out.storyboard.qc.skipped = skipped;
    out.storyboard.qc.ledger_rows = ledger.length;
    out.storyboard.qc.ms = Date.now() - t0;
    if (file) {
      fs.writeFileSync(tmp, JSON.stringify(out.storyboard, null, 2));
      fs.renameSync(tmp, file);
    }
    say(`${summaryLine(out.summary)}${skipped.length ? ` [${skipped.length} measurements skipped]` : ''}`);
    if (out.credits.text) say(`[visual-qc] credits (shadow — not in the description): ${out.credits.text}`);
    return out;
  } catch (e) {
    try { if (tmp) fs.rmSync(tmp, { force: true }); } catch { /* nothing to remove */ }
    say(`[visual-qc] skipped: ${errMsg(e)}`);
    return null;
  }
}
