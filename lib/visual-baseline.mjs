// M0 visual baseline — pure helpers (spec docs/superpowers/specs/2026-12-19-visual-storytelling-m0-baseline.md).
// No I/O here: the CLI (scripts/visual-baseline.mjs) runs ffmpeg and hands the text/pixels in.
// The perceptual hash is reused later by Visual QC (plan §8.1, repetition gate), so keep it dependency-free.

const toMs = (h, m, s, ms) => ((+h * 60 + +m) * 60 + +s) * 1000 + +ms;

/** B1: SRT text → [{startMs, endMs, text}] (wrapped lines joined with a space). */
export function parseSrt(text) {
  const out = [];
  for (const block of String(text || '').replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const ti = lines.findIndex((l) => l.includes('-->'));
    if (ti < 0) continue;
    const m = lines[ti].match(/(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)/);
    if (!m) continue;
    out.push({ startMs: toMs(m[1], m[2], m[3], m[4]), endMs: toMs(m[5], m[6], m[7], m[8]), text: lines.slice(ti + 1).join(' ') });
  }
  return out;
}

/** B1: cut times (seconds) from ffmpeg `showinfo` log lines. */
export function parseShowinfoTimes(log) {
  const out = [];
  for (const m of String(log || '').matchAll(/Parsed_showinfo[^\n]*?pts_time:\s*([\d.]+)/g)) out.push(+m[1]);
  return out;
}

/** B1: per-frame scene scores from ffmpeg `metadata=print:key=lavfi.scene_score` output → [[seconds, score]]. */
export function parseSceneScores(text) {
  const out = [];
  for (const m of String(text || '').matchAll(/pts_time:([\d.]+)\s*\r?\n\s*lavfi\.scene_score=([\d.]+)/g)) out.push([+m[1], +m[2]]);
  return out;
}

/**
 * B1: cut times from per-frame scene scores. One fixed threshold does not fit every look: a white editorial
 * deck cuts at 0.04–0.11 over a ~0 background (measured on the 14 Dec yt-bot video, p99 of all frames 0.016),
 * while footage moves at 0.03–0.06 all the time and cuts far higher. A cut is a local peak (±peakS) that is at
 * least `absMin` AND `ratio` × the median score of the surrounding ±windowS.
 */
export function cutsFromScores(scores, { absMin = 0.03, ratio = 4, windowS = 1, peakS = 0.3 } = {}) {
  const cuts = [];
  for (let k = 0; k < scores.length; k++) {
    const [t, s] = scores[k];
    if (s < absMin) continue;
    let peak = true;
    const around = [];
    for (let j = k - 1; j >= 0 && scores[j][0] >= t - windowS; j--) { if (scores[j][0] >= t - peakS && scores[j][1] > s) peak = false; around.push(scores[j][1]); }
    for (let j = k + 1; j < scores.length && scores[j][0] <= t + windowS; j++) { if (scores[j][0] <= t + peakS && scores[j][1] >= s) peak = false; around.push(scores[j][1]); }
    if (!peak) continue;
    around.sort((a, b) => a - b);
    const med = around.length ? around[around.length >> 1] : 0;
    if (s >= ratio * med) cuts.push(t);
  }
  return cuts;
}

/**
 * B1: boundaries the score peaks miss — fades and morphs change the picture over a second or more, so no single
 * frame scores high (the money-flow-diagram look gave 1–5 "shots" in 20-minute videos on the 19 Dec run).
 * A boundary is where the picture moves more than `threshold` bits from the shot's first frame and stays there
 * for `holdS`. Conservative on purpose: on the white deck, frames inside one scene differ by up to 24 bits as
 * diagrams build (measured 19 Dec), so this only supplements score cuts (see mergeCuts).
 * @param {{t:number, hash:string}[]} frames  in time order (2 fps in the CLI)
 */
export function hashBoundaries(frames, { threshold = 26, holdS = 1.5 } = {}) {
  const out = [];
  let anchor = 0;
  let over = null;
  for (let k = 1; k < frames.length; k++) {
    if (hamming(frames[anchor].hash, frames[k].hash) > threshold) {
      if (over === null) over = k;
      if (frames[k].t - frames[over].t >= holdS) { out.push(frames[over].t); anchor = k; over = null; }
    } else over = null;
  }
  return out;
}

/** B1: every score cut, plus hash boundaries that have no score cut within ±gapS. */
export function mergeCuts(scoreCuts, hashCuts, { gapS = 2 } = {}) {
  const extra = hashCuts.filter((h) => !scoreCuts.some((c) => Math.abs(c - h) <= gapS));
  return [...scoreCuts, ...extra].sort((a, b) => a - b);
}

/** B3: freezes from ffmpeg `freezedetect` log lines; an unfinished freeze runs to the end of the video. */
export function parseFreezes(log, durationS) {
  const out = [];
  let open = null;
  for (const m of String(log || '').matchAll(/freeze_(start|duration):\s*([\d.]+)/g)) {
    if (m[1] === 'start') { if (open != null) out.push({ start: open, dur: round(durationS - open) }); open = +m[2]; }
    else if (open != null) { out.push({ start: open, dur: +m[2] }); open = null; }
  }
  if (open != null) out.push({ start: open, dur: round(durationS - open) });
  return out;
}

const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

/** B1: cut times → contiguous shots covering [0, duration]; cuts closer than minShotS are dropped. */
export function shotsFromCuts(cuts, durationS, { minShotS = 0.8 } = {}) {
  const bounds = [0];
  for (const c of [...cuts].sort((a, b) => a - b)) {
    if (c - bounds[bounds.length - 1] >= minShotS && durationS - c >= minShotS) bounds.push(c);
  }
  bounds.push(durationS);
  return bounds.slice(0, -1).map((start, i) => ({ i, start, end: bounds[i + 1] }));
}

/** B1: the words spoken during a shot — cues at least half inside the shot, or covering half the shot. */
export function narrationFor(shot, cues) {
  const s = shot.start * 1000;
  const e = shot.end * 1000;
  return cues
    .filter((c) => {
      const ov = Math.min(e, c.endMs) - Math.max(s, c.startMs);
      if (ov <= 0) return false;
      return ov >= 0.5 * (c.endMs - c.startMs) || ov >= 0.5 * (e - s);
    })
    .map((c) => c.text)
    .join(' ')
    .trim();
}

function seededRandom(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (const ch of String(seed)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * B2: the labelling sample — every shot that starts in the hook window (capped), plus `later` shots after it,
 * chosen by a seeded draw (same seed → same sample). Later shots shorter than 1 s are avoided when possible.
 */
export function pickSample(shots, { seed = 'm0', hookS = 30, hookCap = 8, later = 6 } = {}) {
  const hook = shots.filter((s) => s.start < hookS).slice(0, hookCap).map((s) => ({ ...s, hook: true }));
  const after = shots.filter((s) => s.start >= hookS);
  const longEnough = after.filter((s) => s.end - s.start >= 1);
  const pool = [...(longEnough.length >= later ? longEnough : after)];
  const rnd = seededRandom(seed);
  for (let k = pool.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [pool[k], pool[j]] = [pool[j], pool[k]]; }
  const picked = pool.slice(0, later).sort((a, b) => a.i - b.i).map((s) => ({ ...s, hook: false }));
  return [...hook, ...picked];
}

// 1-D DCT-II basis for N=32, cached
const N = 32;
const COS = Array.from({ length: 8 }, (_, u) => Array.from({ length: N }, (_, x) => Math.cos(((2 * x + 1) * u * Math.PI) / (2 * N))));

/** B7: 64-bit perceptual hash (DCT, low 8×8, above-median bits) of a 32×32 grayscale image → 16 hex digits. */
export function phash(gray) {
  if (!gray || gray.length !== N * N) throw new Error('phash needs 32×32 grayscale pixels');
  const rows = Array.from({ length: N }, (_, y) => COS.map((cu) => { let s = 0; for (let x = 0; x < N; x++) s += cu[x] * gray[y * N + x]; return s; }));
  const coef = [];
  for (let v = 0; v < 8; v++) for (let u = 0; u < 8; u++) { let s = 0; for (let y = 0; y < N; y++) s += COS[v][y] * rows[y][u]; coef.push(s); }
  const sorted = coef.slice(1).sort((a, b) => a - b);
  const median = (sorted[31] + sorted[32]) / 2;
  let bits = 0n;
  for (const c of coef) bits = (bits << 1n) | (c > median ? 1n : 0n);
  return bits.toString(16).padStart(16, '0');
}

/** Frames with almost no detail (blank, single colour) hash alike and must not count as repeats. */
export function isFlat(gray, { minStd = 6 } = {}) {
  let sum = 0; for (const v of gray) sum += v;
  const mean = sum / gray.length;
  let sq = 0; for (const v of gray) sq += (v - mean) ** 2;
  return Math.sqrt(sq / gray.length) < minStd;
}

/** B7: number of differing bits between two 16-hex-digit hashes. */
export function hamming(a, b) {
  let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let n = 0;
  while (x) { n += Number(x & 1n); x >>= 1n; }
  return n;
}

/**
 * B3: near-duplicate shots. `within`: same video, not neighbours (a neighbour is usually the same shot continuing);
 * `across`: different videos. Flat frames are ignored.
 */
export function findRepeats(items, { maxDist = 8 } = {}) {
  const within = [];
  const across = [];
  const live = items.filter((x) => !x.flat && x.hash);
  for (let p = 0; p < live.length; p++) {
    for (let q = p + 1; q < live.length; q++) {
      const a = live[p]; const b = live[q];
      const d = hamming(a.hash, b.hash);
      if (d > maxDist) continue;
      if (a.video === b.video) { if (Math.abs(a.i - b.i) > 1) within.push({ a, b, d }); }
      else across.push({ a, b, d });
    }
  }
  return { within, across };
}

/** B3: per-video numbers. */
export function shotStats(shots, freezes, durationS) {
  const lens = shots.map((s) => s.end - s.start).sort((a, b) => a - b);
  const mid = lens.length >> 1;
  const median = lens.length % 2 ? lens[mid] : (lens[mid - 1] + lens[mid]) / 2;
  const staticS = freezes.reduce((n, f) => n + f.dur, 0);
  return {
    shots: shots.length,
    medianShotS: round(median, 2),
    staticS: round(staticS, 2),
    staticShare: round(staticS / durationS, 4),
    longestStaticS: round(freezes.reduce((m, f) => Math.max(m, f.dur), 0), 2),
  };
}
