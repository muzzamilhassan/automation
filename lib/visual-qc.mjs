// M2 — deterministic visual QC, shadow (docs/superpowers/specs/2026-12-23-m2-visual-qc-shadow.md; plan
// docs/research/script-to-visual-storytelling-engine.md §8.1 T0/T1, §8.2, §18 M2).
//
// Pure checks over a storyboard (M1's SceneSpec v1) and what is known about its pictures: the fetchers' source
// records (provider, id, author, page, licence, the asset's own words, the search), and measurements made elsewhere
// (pHash, ffmpeg scdet cut times — lib/visual-qc-shadow.mjs). Out comes a resolved COPY of the storyboard with each
// scene's `asset` and `qc` filled, the findings, a summary with the M2 exit numbers, and the credits line.
//
// Shadow only: nothing here changes what a scene shows. It never throws, reads no file, calls no network or model,
// and knows no channel.
import { queryWords, effectiveFloor } from '../explainer/relevance-floor.mjs';
import { anachronisticClip } from './scene-media.mjs';

export const QC_VERSION = 1;
/** §8.1: two 64-bit pHashes this close are the same picture. */
export const HAMMING_SAME = 8;
/** §8.1 T0: the licences a stock picture may carry (both sites' own licences). */
export const ALLOWED_LICENCES = ['Pexels License', 'Pixabay Content License'];
/** §8.1: trademark and watermark words that reject footage (Pixabay's licence restricts trademark use). Whole words.
 *  Words with a common non-brand meaning (apple, amazon, windows, shell, target, corona…) are left out on purpose. */
export const BRAND_WORDS = [
  'logo', 'logos', 'watermark', 'trademark', 'copyright',
  'iphone', 'ipad', 'macbook', 'airpods', 'imac', 'coca-cola', 'cocacola', 'coke', 'pepsi', 'nike', 'adidas', 'puma', 'reebok',
  'starbucks', 'mcdonalds', "mcdonald's", 'kfc', 'burger king', 'subway sandwich', 'google', 'youtube', 'facebook', 'instagram',
  'tiktok', 'whatsapp', 'twitter', 'netflix', 'disney', 'lego', 'samsung', 'huawei', 'xiaomi', 'microsoft', 'playstation',
  'xbox', 'nintendo', 'rolex', 'gucci', 'prada', 'chanel', 'louis vuitton', 'ferrari', 'lamborghini', 'porsche', 'bmw',
  'mercedes', 'mercedes-benz', 'audi', 'toyota', 'tesla', 'volkswagen', 'visa', 'mastercard', 'paypal', 'ikea', 'walmart',
  'heineken', 'budweiser', 'red bull', 'redbull', 'monster energy',
];
export const FALLBACK_MAX_PCT = 10;
const CHECKS = ['relevance', 'provenance', 'duplicate', 'brand', 'anachronism', 'single_shot', 'repeat_30d'];
const REJECTS = ['relevance', 'provenance', 'duplicate', 'brand', 'anachronism'];
const DAY_MS = 86400000;
const PROVIDER_NAME = { pexels: 'Pexels', pixabay: 'Pixabay' };

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (v === null || v === undefined ? '' : String(v));
const errMsg = (e) => String((e && e.message) || e).slice(0, 120);
const clone = (x) => { try { return JSON.parse(JSON.stringify(x)); } catch { return null; } };
const isStock = (s) => isObj(s) && isObj(s.asset) && !!s.asset.file && s.asset.provider !== 'template';
const isClip = (s) => (isObj(s.visual) && s.visual.kind === 'stock_video') || /\.(mp4|mov|webm)$/i.test(str(s.asset && s.asset.file));
const lookup = (bag, key) => {
  if (!bag || !key) return null;
  if (typeof bag.get === 'function') return bag.get(key) ?? null;
  return Object.prototype.hasOwnProperty.call(bag, key) ? bag[key] ?? null : null;
};

// ---------------------------------------------------------------- small pure helpers (exported for tests and the I/O side)

/** Bits that differ between two 64-bit pHashes (16 hex characters); null when either is not one. */
export function hamming(a, b) {
  if (!/^[0-9a-f]{16}$/i.test(str(a)) || !/^[0-9a-f]{16}$/i.test(str(b))) return null;
  let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let n = 0;
  while (x) { n += Number(x & 1n); x >>= 1n; }
  return n;
}

/** The 64-bit perceptual hash of a 32×32 grey picture (1024 values 0–255, row by row): the 8×8 lowest DCT
 *  frequencies, each bit = above the median of the 63 non-DC values. 16 hex characters, or null. */
export function phashFromGray(gray) {
  if (!gray || gray.length !== 1024) return null;
  const N = 32;
  const cos = [];
  for (let u = 0; u < 8; u++) { cos.push([]); for (let x = 0; x < N; x++) cos[u].push(Math.cos(((2 * x + 1) * u * Math.PI) / (2 * N))); }
  const coef = [];
  for (let v = 0; v < 8; v++) {
    for (let u = 0; u < 8; u++) {
      let sum = 0;
      for (let y = 0; y < N; y++) { const cy = cos[v][y]; for (let x = 0; x < N; x++) sum += Number(gray[y * N + x]) * cos[u][x] * cy; }
      coef.push(sum);
    }
  }
  const ac = coef.slice(1).sort((p, q) => p - q);
  const median = (ac[31] + ac[32]) / 2;
  let h = 0n;
  for (const c of coef) h = (h << 1n) | (c > median ? 1n : 0n);
  return h.toString(16).padStart(16, '0');
}

/** The scene-cut times (seconds) in ffmpeg's `scdet` log (`lavfi.scd.time: <s>` lines). */
export function parseScdet(stderr) {
  const out = [];
  for (const m of str(stderr).matchAll(/lavfi\.scd\.time:\s*([0-9.]+)/g)) { const t = Number(m[1]); if (Number.isFinite(t)) out.push(t); }
  return out;
}

/** The longest stretch of [0, spanS] with no cut in it. */
export function singleShotWindow(cuts, spanS) {
  const pts = [0, ...(cuts || []).filter((t) => t > 0 && t < spanS).sort((a, b) => a - b), spanS];
  let best = { start_s: 0, end_s: spanS };
  let len = -1;
  for (let i = 0; i + 1 < pts.length; i++) if (pts[i + 1] - pts[i] > len) { len = pts[i + 1] - pts[i]; best = { start_s: pts[i], end_s: pts[i + 1] }; }
  return best;
}

/** The first brand or watermark word in a text (whole words or phrases, any case), or null. */
export function brandHit(text) {
  const t = ` ${str(text).toLowerCase().replace(/[^a-z0-9'-]+/g, ' ')} `;
  if (!t.trim()) return null;
  for (const w of BRAND_WORDS) if (t.includes(` ${w} `)) return w;
  return null;
}

/** The key one picture is known by: provider:id, else its bytes, else its file. Null for a drawn picture. */
export function assetKey(a) {
  if (!isObj(a) || a.provider === 'template') return null;
  if (str(a.provider) && str(a.provider) !== 'stock' && str(a.id)) return `${a.provider}:${a.id}`;
  if (/^[0-9a-f]{64}$/.test(str(a.sha256))) return `sha256:${a.sha256}`;
  return a.file ? `file:${a.file}` : null;
}

/** Runs of consecutive scenes showing the same file (one storybook shot = one clip behind several beats = one use). */
export function placements(scenes) {
  const out = [];
  (scenes || []).forEach((s, i) => {
    if (!isStock(s)) return;
    const last = out[out.length - 1];
    if (last && last.file === s.asset.file && last.scenes[last.scenes.length - 1] === i - 1) last.scenes.push(i);
    else out.push({ file: s.asset.file, scenes: [i] });
  });
  return out;
}

// ---------------------------------------------------------------- credits

/** QC12: every distinct author per provider of the stock pictures on screen, and the one-line credit. */
export function creditsFor(sb) {
  const by = new Map();
  const seenUnnamed = new Set();
  let unnamed = 0;
  for (const s of (isObj(sb) && Array.isArray(sb.scenes) ? sb.scenes : [])) {
    if (!isStock(s)) continue;
    const a = s.asset;
    const author = str(a.author).trim();
    if (!author) { const k = assetKey(a); if (!seenUnnamed.has(k)) { seenUnnamed.add(k); unnamed++; } continue; }
    const p = PROVIDER_NAME[str(a.provider).toLowerCase()] || str(a.provider) || 'stock';
    if (!by.has(p)) by.set(p, []);
    if (!by.get(p).includes(author)) by.get(p).push(author);
  }
  const entries = [...by].map(([provider, authors]) => ({ provider, authors }));
  const total = entries.reduce((n, e) => n + e.authors.length, 0);
  const build = (cap) => {
    let left = cap;
    const parts = [];
    for (const e of entries) {
      const names = e.authors.slice(0, Math.max(0, left));
      left -= names.length;
      if (names.length) parts.push(`${names.join(', ')} (${e.provider})`);
    }
    const more = total - Math.min(cap, total);
    return parts.length ? `Footage and photos: ${parts.join('; ')}${more ? ` and ${more} more` : ''}.` : '';
  };
  let cap = total;
  let text = build(cap);
  while (text.length > 500 && cap > 0) text = build(--cap);
  return { text, entries, unnamed };
}

// ---------------------------------------------------------------- the checks

const GATE_OF = { relevance: 'relevance', provenance: 'licence', duplicate: 'repeat', repeat_30d: 'repeat', brand: 'brand', anachronism: 'anachronism', single_shot: 'single_shot' };
const naGates = () => ({ licence: 'n/a', relevance: 'n/a', repeat: 'n/a', brand: 'n/a', anachronism: 'n/a', single_shot: 'n/a' });

/** The scene's asset filled from its source record (the fetcher's own words), keeping what M1 recorded. */
function resolveAsset(a, rec, meas) {
  const r = isObj(rec) ? rec : {};
  const provider = str(r.provider) || str(a.provider);
  const id = str(r.id) || str(a.id);
  const author = str(r.author);
  const name = PROVIDER_NAME[provider.toLowerCase()] || provider;
  return {
    ...a,
    provider: provider || a.provider,
    id: id || null,
    url: str(r.page_url) || a.url || null,
    licence: str(r.licence) || a.licence || null,
    credit: author ? `${author} (${name})` : a.credit || null,
    provenance: isObj(rec) ? `${provider || '?'}:${id || '?'}${author ? ` by ${author}` : ''}${r.page_url ? ` — ${r.page_url}` : ''}` : a.provenance || null,
    phash: (isObj(meas) && meas.phash) || a.phash || null,
    author: author || null,
    author_url: str(r.author_url) || null,
    download_url: str(r.download_url) || null,
    text: str(r.text) || null,
    query: str(r.query) || null,
    source_duration_s: Number.isFinite(Number(r.duration)) && r.duration !== null && r.duration !== '' ? Number(r.duration) : null,
  };
}

function searchOf(a) {
  if (a.query) return a.query;
  const req = isObj(a.request) ? a.request : {};
  if (req.photo_query) return str(req.photo_query);
  if (Array.isArray(req.footage) && req.footage.length) return str(req.footage[0]);
  return '';
}

/**
 * QC1–QC11: the resolved storyboard, the findings, the summary and the credits. Never throws.
 * ctx: { sources (file → source record; object or Map), measures (file → { phash, cuts }), ledger (entries of this
 *        channel, lib/asset-usage.mjs), floor (relevance floor, default 1), now (ms), days (default 30) }
 */
export function runVisualQc(sb, { sources = null, measures = null, ledger = null, floor = 1, now = Date.now(), days = 30 } = {}) {
  const findings = [];
  const empty = (n = 0) => ({ storyboard: isObj(sb) ? clone(sb) : sb, findings, summary: summarize([], findings, n), credits: { text: '', entries: [], unnamed: 0 } });
  let out;
  try {
    if (!isObj(sb) || !Array.isArray(sb.scenes)) return empty();
    out = clone(sb);
    if (!out) return empty();
  } catch { return empty(); }
  const S = out.scenes;
  const add = (scene, check, severity, message, extra = {}) => findings.push({ scene, check, severity, message, ...extra });
  const floorN = Number.isInteger(floor) && floor >= 1 ? floor : 0;

  // 1. per scene: the asset filled from its source record, and the single-picture checks
  S.forEach((s, i) => {
    try {
      if (!isObj(s)) return;
      const prevQc = isObj(s.qc) ? s.qc : {};
      s.qc = { gates: naGates(), text_match: null, judge: prevQc.judge ?? null, novelty: null, score: prevQc.score ?? null, decision: null, fallback_used: prevQc.fallback_used ?? null, findings: [] };
      if (!isStock(s)) return;
      const id = s.id || `S${String(i + 1).padStart(2, '0')}`;
      const rec = lookup(sources, s.asset.file);
      const meas = lookup(measures, s.asset.file);
      s.asset = resolveAsset(s.asset, rec, meas);
      const a = s.asset;
      const g = s.qc.gates;
      g.single_shot = isClip(s) ? 'unknown' : 'n/a';
      g.repeat = 'pass';
      // licence and provenance (QC4)
      if (!isObj(rec)) {
        g.licence = 'fail';
        add(id, 'provenance', 'reject', `${a.file}: no source record (provider, id, author, page, licence unknown)`);
      } else {
        const missing = [['provider', a.provider && a.provider !== 'stock'], ['id', a.id], ['author', a.author], ['page url', a.url], ['licence', a.licence]].filter(([, v]) => !v).map(([k]) => k);
        const badLicence = a.licence && !ALLOWED_LICENCES.includes(a.licence);
        g.licence = missing.length || badLicence ? 'fail' : 'pass';
        if (missing.length) add(id, 'provenance', 'reject', `${a.file}: missing ${missing.join(', ')}`);
        else if (badLicence) add(id, 'provenance', 'reject', `${a.file}: licence "${a.licence}" is not one of ${ALLOWED_LICENCES.join(', ')}`);
      }
      // relevance (QC3)
      const search = searchOf(a);
      const words = queryWords(search);
      if (!search || !a.text) g.relevance = 'unknown';
      else {
        const hits = words.filter((w) => a.text.toLowerCase().includes(w)).length;
        s.qc.text_match = words.length ? Math.round((hits / words.length) * 100) / 100 : null;
        const need = effectiveFloor(floorN, search);
        g.relevance = hits >= need ? 'pass' : 'fail';
        if (hits < need) add(id, 'relevance', 'reject', `${a.file}: ${hits} of the search words "${search}" in its own words "${a.text.slice(0, 80)}" (floor ${need})`);
      }
      // brand / watermark words (QC6)
      if (!a.text) g.brand = 'unknown';
      else {
        const b = brandHit(a.text);
        g.brand = b ? 'fail' : 'pass';
        if (b) add(id, 'brand', 'reject', `${a.file}: its own words name "${b}"`);
      }
      // anachronism, step 1's own check (QC7) — about footage of people/animals moving
      if (!isClip(s)) g.anachronism = 'n/a';
      else if (!search || !a.text) g.anachronism = 'unknown';
      else {
        const bad = anachronisticClip(search, a.text);
        g.anachronism = bad ? 'fail' : 'pass';
        if (bad) add(id, 'anachronism', 'reject', `${a.file}: a modern vehicle for "${search}"`);
      }
    } catch (e) {
      add(isObj(s) && s.id ? s.id : `S${String(i + 1).padStart(2, '0')}`, 'qc_error', 'info', `could not be checked (${errMsg(e)})`);
    }
  });

  // 2. per placement: duplicates in the episode (QC5), cuts inside a clip (QC8), the channel's last 30 days (QC9)
  let pls = [];
  try { pls = placements(S); } catch { pls = []; }
  const seen = [];
  const recent = (Array.isArray(ledger) ? ledger : []).filter((e) => isObj(e) && Number.isFinite(Date.parse(e.date)) && now - Date.parse(e.date) <= days * DAY_MS && Date.parse(e.date) <= now + DAY_MS);
  let repeats = 0;
  let multiShot = 0;
  for (const p of pls) {
    const first = S[p.scenes[0]];
    const id = first.id;
    try {
      const a = first.asset;
      const key = assetKey(a);
      const mark = (gate, val) => p.scenes.forEach((k) => { if (isObj(S[k].qc) && isObj(S[k].qc.gates)) S[k].qc.gates[gate] = val; });
      const callback = p.scenes.some((k) => S[k].purpose === 'callback');
      const prev = seen.find((q) => (key && q.key === key) || (/^[0-9a-f]{64}$/.test(str(a.sha256)) && q.sha256 === a.sha256) || (a.phash && q.phash && hamming(a.phash, q.phash) <= HAMMING_SAME));
      if (prev && !callback) {
        const how = prev.file === a.file ? 'the same file as' : key && prev.key === key ? `the same ${key} as` : prev.sha256 && prev.sha256 === a.sha256 ? 'the same bytes as' : 'looks the same as';
        add(id, 'duplicate', 'reject', `${a.file}: ${how} ${prev.id}`, { of: prev.id });
        mark('repeat', 'fail');
      }
      seen.push({ id, key, file: a.file, sha256: a.sha256 || null, phash: a.phash || null });
      // cross-video (a warning: §8.2 makes it an episode gate)
      const hit = recent.find((e) => (key && e.key === key) || (/^[0-9a-f]{64}$/.test(str(a.sha256)) && e.sha256 === a.sha256) || (a.phash && e.phash && hamming(a.phash, e.phash) <= HAMMING_SAME));
      if (hit) {
        repeats++;
        add(id, 'repeat_30d', 'warn', `${a.file}: used by this channel on ${hit.date}${hit.video_id ? ` (${hit.video_id})` : ''}${hit.title ? ` "${str(hit.title).slice(0, 60)}"` : ''}`, { date: hit.date, video_id: hit.video_id || null });
        p.scenes.forEach((k) => { if (S[k].qc.gates.repeat === 'pass') S[k].qc.gates.repeat = 'warn'; });
      }
      p.repeat = !!(prev && !callback) || !!hit;
      // single shot (report only)
      if (isClip(first)) {
        const meas = lookup(measures, a.file);
        const cutsAll = isObj(meas) && Array.isArray(meas.cuts) ? meas.cuts.filter((t) => Number.isFinite(t)) : null;
        if (cutsAll) {
          const onScreenS = p.scenes.reduce((n, k) => n + Math.max(0, (Number(S[k].timing && S[k].timing.end_ms) - Number(S[k].timing && S[k].timing.start_ms)) || 0), 0) / 1000;
          const srcS = Number.isFinite(a.source_duration_s) && a.source_duration_s > 0 ? a.source_duration_s : onScreenS;
          const span = Math.min(onScreenS, srcS);
          const cuts = cutsAll.filter((t) => t > 0 && t < span);
          if (cuts.length) {
            multiShot++;
            const loops = onScreenS > srcS + 0.05;
            add(id, 'single_shot', 'warn', `${a.file}: ${cuts.length} cut${cuts.length > 1 ? 's' : ''} at ${cuts.map((t) => `${t}s`).join(', ')} in its ${Math.round(span * 10) / 10}s on screen${loops ? ` (and it loops: ${Math.round(onScreenS)}s on screen, ${Math.round(srcS)}s long)` : ''}`, { cuts_s: cuts, window: singleShotWindow(cuts, span) });
            mark('single_shot', 'warn');
          } else mark('single_shot', 'pass');
        }
      }
    } catch (e) {
      add(id || '?', 'qc_error', 'info', `placement could not be checked (${errMsg(e)})`);
    }
  }

  // 3. per scene: its findings, novelty and decision
  const byScene = new Map();
  for (const f of findings) { if (!byScene.has(f.scene)) byScene.set(f.scene, []); byScene.get(f.scene).push(f); }
  const plOf = new Map();
  pls.forEach((p) => p.scenes.forEach((k) => plOf.set(k, p)));
  S.forEach((s, i) => {
    try {
      if (!isObj(s) || !isObj(s.qc) || !isStock(s)) return;
      const p = plOf.get(i);
      const own = [...(byScene.get(s.id) || []), ...(p && p.scenes[0] !== i ? byScene.get(S[p.scenes[0]].id) || [] : [])];
      s.qc.findings = own.map(({ check, severity, message }) => ({ check, severity, message }));
      if (own.some((f) => f.check === 'qc_error')) return;
      s.qc.novelty = p && p.repeat ? 0 : 1;
      s.qc.decision = own.some((f) => f.severity === 'reject') ? 'reject' : 'accept';
    } catch { /* the scene keeps what it has */ }
  });

  const summary = summarize(S, findings, S.length, { repeats, multiShot, placements: pls.length, floor: floorN });
  let credits = { text: '', entries: [], unnamed: 0 };
  try { credits = creditsFor(out); } catch { /* none */ }
  out.qc = { version: QC_VERSION, mode: 'shadow', floor: floorN, summary, credits };
  return { storyboard: out, findings, summary, credits };
}

function summarize(S, findings, n, { repeats = 0, multiShot = 0, placements: nPl = 0, floor = 0 } = {}) {
  const rejects = Object.fromEntries(REJECTS.map((c) => [c, 0]));
  const counted = new Set();
  for (const f of findings) if (f.severity === 'reject' && f.check in rejects && !counted.has(`${f.check}:${f.scene}`)) { counted.add(`${f.check}:${f.scene}`); rejects[f.check]++; }
  let applied = 0;
  let would = 0;
  let either = 0;
  let stock = 0;
  for (const s of S) {
    if (!isObj(s)) continue;
    if (isStock(s)) stock++;
    const a = !!(isObj(s.qc) && s.qc.fallback_used);
    const w = !!(isObj(s.qc) && s.qc.decision === 'reject');
    if (a) applied++;
    if (w && !a) would++;
    if (a || w) either++;
  }
  const pct = n ? Math.round((either / n) * 100) : 0;
  const duplicates = rejects.duplicate;
  const exit = { fallbacks_max_pct: FALLBACK_MAX_PCT, fallbacks_ok: pct <= FALLBACK_MAX_PCT, duplicates_ok: duplicates === 0 };
  exit.pass = exit.fallbacks_ok && exit.duplicates_ok;
  return {
    scenes: n, stock_scenes: stock, stock_placements: nPl,
    fallbacks_applied: applied, fallbacks_would_apply: would, fallbacks: either, fallback_pct: pct,
    duplicates, repeats_30d: repeats, cross_video_reuse_pct: nPl ? Math.round((repeats / nPl) * 100) : 0,
    multi_shot: multiShot, rejects, floor,
    errors: findings.filter((f) => f.check === 'qc_error').length,
    exit,
  };
}

/** QC14: the one summary line. */
export function summaryLine(s) {
  const r = s.rejects || {};
  return `[visual-qc] shadow: ${s.scenes} scenes, ${s.stock_scenes} stock, ${s.fallbacks} fallbacks would apply (${s.fallback_pct}%), ${s.duplicates} duplicates, ${s.repeats_30d} 30-day repeats, ${r.relevance || 0} off-topic, ${r.provenance || 0} without licence record, ${r.brand || 0} brand, ${r.anachronism || 0} anachronism, ${s.multi_shot} multi-shot clips${s.errors ? `, ${s.errors} not checked` : ''} — exit ${s.exit.pass ? 'PASS' : 'FAIL'} (fallbacks ≤ ${s.exit.fallbacks_max_pct}%: ${s.exit.fallbacks_ok ? 'yes' : 'no'}, 0 duplicates: ${s.exit.duplicates_ok ? 'yes' : 'no'})`;
}

export { CHECKS };
