// Multi-provider b-roll fetcher: Pexels + Pixabay searched in parallel,
// candidates merged and scored (relevance -> duration fit -> size), best wins.
// Resilient: if one provider fails the other still answers; total failure = null.
import fs from "node:fs";
import { fetchBuffer } from "../lib/fetch-safe.mjs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { resolveBinary } from '../lib/ffmpeg.mjs';
import { queryWords as qWords, relevanceFloor, effectiveFloor } from "./relevance-floor.mjs";

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";

const scoreText = (text, words) => words.filter((w) => String(text).toLowerCase().includes(w)).length;

async function jget(url, headers, timeout = 25000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await fetch(url, { headers, signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

async function pexelsCandidates(key, query) {
  if (!key) throw new Error("no pexels key");
  const d = await jget(`https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=15&orientation=landscape`,
    { Authorization: key, "User-Agent": UA });
  const words = qWords(query);
  const out = [];
  for (const v of d.videos || []) {
    const slug = decodeURIComponent((v.url || "").split("/video/")[1] || "").replace(/-\d+\/?$/, "").replace(/-/g, " ");
    const relevance = scoreText(slug, words);
    const files = (v.video_files || []).filter((f) => f.file_type === "video/mp4" && f.width >= 1280)
      .sort((a, b) => (a.width * (a.height || 1)) - (b.width * (b.height || 1)));
    if (!files.length) continue;
    const f = files[0];
    out.push({ provider: "pexels", url: f.link, width: f.width, height: f.height, duration: v.duration, relevance, size: (f.width * f.height) / 1e6, text: slug,
      id: v.id ?? null, author: v.user?.name || null, author_url: v.user?.url || null, page_url: v.url || null });
  }
  return out;
}

async function pixabayCandidates(key, query) {
  if (!key) throw new Error("no pixabay key");
  const words = qWords(query);
  const out = [];
  for (const vt of ["film", "stock_footage", "all"]) {
    const d = await jget(`https://pixabay.com/api/videos/?key=${key}&q=${encodeURIComponent(query)}&video_type=${vt}&per_page=15`, {});
    const hits = d?.hits || [];
    if (hits.length) {
      for (const h of hits) {
        const v = h.videos?.large?.width >= 1280 ? h.videos.large : (h.videos?.medium || h.videos?.large || h.videos?.small);
        if (!v) continue;
        out.push({ provider: "pixabay", url: v.url, width: v.width, height: v.height, duration: h.duration, relevance: scoreText(h.tags, words), size: (v.width * v.height) / 1e6, text: h.tags || "",
          id: h.id ?? null, author: h.user || null, author_url: h.user && h.user_id ? `https://pixabay.com/users/${h.user}-${h.user_id}/` : null, page_url: h.pageURL || null });
      }
      break;
    }
    await sleep(300);
  }
  return out;
}

async function download(url, outPath) {
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 100 * 1024) return true;
  for (let a = 0; a < 2; a++) {
    try {
      // #65: shared helper — the deadline now covers the body transfer too
      const { buf } = await fetchBuffer(url, { headers: { "User-Agent": UA } });
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, buf);
      return fs.statSync(outPath).size > 100 * 1024;
    } catch (e) {
      if (a === 1) throw e;
      await sleep(2000);
    }
  }
  return false;
}

// Pre-process for fast rendering: scale to 1080p once + pre-extend to ~150s
// (renderer never decodes 4K and never needs looping).
function prepForRender(srcPath, displayPath, seconds = 150) {
  const FF = resolveBinary('ffmpeg');
  try {
    execFileSync(FF, ["-y", "-v", "error", "-stream_loop", "30", "-i", srcPath,
      "-vf", "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080",
      "-t", String(seconds), "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
      "-pix_fmt", "yuv420p", "-movflags", "+faststart", displayPath], { timeout: 300000 });
    return fs.existsSync(displayPath) && fs.statSync(displayPath).size > 100 * 1024;
  } catch {
    return false;
  }
}

// P8 R18 (docs/qa/doc-layouts-qa.md): true when a clip's title/tags contain an avoided word as a
// whole word. No text or no list = never avoided (an untagged clip is kept).
export function avoidHit(text, avoid) {
  if (!text || !Array.isArray(avoid) || !avoid.length) return false;
  const have = new Set(String(text).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
  return avoid.some((w) => have.has(String(w).toLowerCase()));
}

// The one clip to use from the merged candidates (throws when none is left). M2 step 1: with
// minRelevance >= 1 (STOCK_RELEVANCE_FLOOR) a clip whose relevance is below the floor is dropped
// first; 0/absent = exactly the pre-M2 choice (tests/m2-relevance-floor.test.mjs R1).
export function chooseBroll(cands, { query, minDurationSec = 10, excludeUrls, avoid, minRelevance } = {}) {
  if (!cands.length) throw new Error("no candidates from any provider");
  if (excludeUrls && excludeUrls.size) cands = cands.filter((c) => !excludeUrls.has(c.url));
  if (!cands.length) throw new Error("all candidates already used");
  if (Array.isArray(avoid) && avoid.length) {
    cands = cands.filter((c) => !avoidHit(c.text, avoid));
    if (!cands.length) throw new Error("all candidates avoided");
  }
  const floor = effectiveFloor(minRelevance, query);
  if (floor) {
    cands = cands.filter((c) => c.relevance >= floor);
    if (!cands.length) throw new Error(`all candidates below the relevance floor (${floor})`);
  }

  const minDur = Math.max((minDurationSec || 10) * 0.8, 6);
  const scored = cands
    .map((c) => ({ ...c, fits: c.duration >= minDur ? 1 : 0 }))
    .sort((a, b) => (b.relevance - a.relevance) || (b.fits - a.fits) || (a.size - b.size));

  return scored.find((c) => c.fits) || scored.sort((a, b) => b.duration - a.duration)[0];
}

// M2 QC17 (docs/superpowers/specs/2026-12-23-m2-visual-qc-shadow.md): where the chosen clip came from, for the visual
// QC and the credits. Read by nobody else; the pick is unchanged.
export const LICENCE = { pexels: "Pexels License", pixabay: "Pixabay Content License" };
export function clipSource(best, query) {
  return {
    provider: best.provider, id: best.id === undefined || best.id === null ? null : String(best.id), author: best.author || null, author_url: best.author_url || null,
    page_url: best.page_url || null, download_url: best.url || null, licence: LICENCE[best.provider] || null, text: best.text || "", query: query || "",
    relevance: best.relevance, duration: best.duration, width: best.width, height: best.height,
  };
}

export async function fetchBestBroll({ query, minDurationSec = 10, outPath, pixabayKey, pexelsKey, excludeUrls, avoid, minRelevance = relevanceFloor(process.env.STOCK_RELEVANCE_FLOOR) }) {
  try {
    const words = qWords(query);
    const results = await Promise.allSettled([pexelsCandidates(pexelsKey, query), pixabayCandidates(pixabayKey, query)]);
    let cands = [];
    for (const r of results) if (r.status === "fulfilled") cands.push(...r.value);
    const best = chooseBroll(cands, { query, minDurationSec, excludeUrls, avoid, minRelevance });
    const ok = await download(best.url, outPath);
    if (!ok) throw new Error("download failed");
    // display version: 1080p, pre-extended — the renderer-decodes-cheap version
    const displayPath = outPath.replace(/\.mp4$/, "-display.mp4");
    const prepSeconds = Math.min(Math.max((minDurationSec || 10) * 2, 20), 150);
    if (prepForRender(outPath, displayPath, prepSeconds)) {
      return { file: path.resolve(displayPath), url: best.url, provider: best.provider, width: 1920, height: 1080, duration: Math.min(best.duration, prepSeconds), relevance: best.relevance, source: clipSource(best, query) };
    }
    return { file: path.resolve(outPath), url: best.url, provider: best.provider, width: best.width, height: best.height, duration: best.duration, relevance: best.relevance, source: clipSource(best, query) };
  } catch (e) {
    console.warn(`  [broll] SKIP (${query}): ${String(e.message).slice(0, 90)}`);
    return null;
  }
}
