// YouTube Shorts Engine v2 — a DEDICATED YouTube format, deliberately different
// from the FB/IG cinematic reels but driven by the same content batch.
//
//   • Topic-matched 4K Pixabay footage per quote (Gemini picks the search query)
//   • Human-feel narration: OpenAI gpt-4o-mini-tts "documentary narrator"
//     instructions (Edge-TTS fallback) + whisper word-level alignment
//   • Trending "Hormozi" captions: ALL-CAPS Anton, thick black outline,
//     1-3 words per cue, yellow keyword, pop-in scale, burned via libass ASS
//   • Hook in frame 1 (<=7 words), loopable, ~12-30s, safe-zone layout
//   • SEO metadata + scheduled uploads at the 05:45/13:30/18:45 PKT slots
import fs from 'node:fs';
import path from 'node:path'; // restored — the #72 dead-code range accidentally cut this mid-file import (IC heal regression)
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { EMBEDDED_FONTS_CSS } from './typography-poster-engine.mjs';
import { routeAndCall } from './lib/ai-adapter.mjs';
import { capabilityProviders } from './studio/lib/provider-catalog.js';
import { REGISTRY_META } from './studio/lib/template-registry.data.js';

import { resolveBinary } from './lib/ffmpeg.mjs';
import { loadEnv } from './lib/env.mjs';

loadEnv();
const FF = resolveBinary('ffmpeg');
const POOL_DIR = 'pixabay-pool';
import { nextSimpleShort, noteFor, readSimpleShort, simpleShortMeta, simpleShortProblems, simpleShortPrompt, simpleShortScript, SIMPLE_SHORT_TOPICS } from './lib/simple-short.mjs';
import { resolveBrand as resolveBrandKit } from './lib/brand-resolve.mjs';

// Resolve the brand for a page/channel. Delegates to unified lib/brand-resolve.mjs.
function resolveBrand(page) {
  if (page?.ytBrand) {
    const b = page.ytBrand;
    const followName = b.followName || (b.label ? b.label.split(' ').map((w) => w[0] + w.slice(1).toLowerCase()).join(' ') : 'us');
    return { ...b, followName };
  }
  const slug = page?.ytSlug || page?.slug || page?.id;
  const brand = resolveBrandKit(slug);
  const followName = brand?.label ? brand.label.split(' ').map((w) => w[0] + w.slice(1).toLowerCase()).join(' ') : 'us';
  return { ...brand, followName };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function wrapTextToLines(text, maxChars) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const w of words) {
    if ((current ? current + ' ' + w : w).length <= maxChars) {
      current = current ? current + ' ' + w : w;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

const escapeXml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * R4 (red-flags spec) — the active doc template's thumb_design block, or
 * null. Registry DATA only: the doc lane passes it to renderYouTubeThumbnail
 * as opts.thumbDesign; templates without the block render byte-identical to
 * today (R5, default-inert). Never a hardcoded per-channel map.
 */
export function thumbDesignFor(templateId) {
  const meta = templateId ? REGISTRY_META[templateId] : null;
  const td = meta && typeof meta === 'object' ? meta.thumb_design : null;
  return td && typeof td === 'object' && !Array.isArray(td) ? td : null;
}

/**
 * The left-stack doc-thumb overlay (owner reference BFCa-bRy-3M): full-bleed
 * frame + red-tinted scrim, top-left chip (accent dot + letterspaced caps),
 * accent eyebrow above a LEFT-anchored Anton headline whose LAST word takes
 * the accent tspan, bottom-right diamond brand mark. Pure SVG string — the
 * tests assert its elements without sharp. Only reached via thumb_design.
 */
// ---- P6 (owner 2026-11-05): DYNAMIC gradient from the background itself ----
// The text region (left ~55%, where the headline sits) is measured; the
// gradient alpha is solved so the region lands at a readable luminance
// (target ~0.16 post-overlay). Bright backgrounds get a stronger, longer
// gradient; already-dark ones get barely a veil. Pure — pinned.
function gradientForLum(lum) {
  const l = Math.min(Math.max(Number(lum) || 0, 0), 1);
  const a0 = Math.min(Math.max(1 - 0.16 / Math.max(l, 0.08), 0.35), 0.94);
  const a55 = Math.min(a0 * 0.45, 0.55);
  const x2 = Math.min(Math.max(0.42 + l * 0.36, 0.46), 0.74);
  return { a0: Number(a0.toFixed(2)), a55: Number(a55.toFixed(2)), x2: Number(x2.toFixed(2)) };
}

async function gradientForPhoto(photoPath) {
  try {
    const { data } = await sharp(photoPath).resize(24, 14, { fit: 'cover', position: 'attention' }).greyscale().raw().toBuffer({ resolveWithObject: true });
    // the text column = the left 55% of the rows (the headline's zone)
    const cols = Math.floor(24 * 0.55);
    let sum = 0, n = 0;
    for (let y = 0; y < 14; y++) {
      for (let x = 0; x < cols; x++) { sum += data[y * 24 + x]; n++; }
    }
    return gradientForLum(sum / (n * 255));
  } catch {
    return { a0: 0.9, a55: 0.42, x2: 0.62 }; // the fixed defaults when the probe fails
  }
}

function leftStackThumbOverlay({ lines, size, accent, eyebrow, b64, td, grad = null }) {
  // P6: grad = { a0, a55, x2 } measured from the photo (gradientForPhoto);
  // null = the fixed defaults (the pre-P6 values, byte-identical).
  const g = grad || { a0: 0.9, a55: 0.42, x2: 0.62 };
  const n = lines.length;
  const lastLine = lines[n - 1] || '';
  const words = lastLine.split(/\s+/).filter(Boolean);
  const lastWord = words[words.length - 1] || '';
  const escLast = lastWord ? lastWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : null;
  const lineEls = lines.map((line, i) => {
    let inner = escapeXml(line);
    let shadowInner = inner;
    if (escLast && i === n - 1 && line.includes(lastWord)) {
      inner = line.split(new RegExp(`(${escLast})`)).map((p) => (p === lastWord
        ? `<tspan fill="${accent}">${escapeXml(p)}</tspan>`
        : escapeXml(p))).join('');
      // owner directive 2026-11-05: the accent word is CRISP — the blurred
      // shadow layer skips it (spaces keep the shadow words in place). Safe
      // because the accent is the line's LAST word (nothing follows it).
      shadowInner = escapeXml(line.replace(new RegExp(`(${escLast})`), ' '.repeat(lastWord.length)));
    }
    const y = 648 - (n - 1 - i) * (size + 16);
    return `<text text-anchor="start" x="72" y="${y}" font-family="'Anton', 'Impact', 'Arial Black', sans-serif" font-size="${size}" fill="#000000" opacity="0.65" filter="url(#soft)" transform="translate(0,10)">${shadowInner}</text>
  <text text-anchor="start" x="72" y="${y}" font-family="'Anton', 'Impact', 'Arial Black', sans-serif" font-size="${size}" fill="#FFFFFF">${inner}</text>`;
  }).join('\n  ');
  const chipText = String(td.chip || '').trim();
  const chip = chipText ? `<g data-thumb="chip">
    <rect x="72" y="56" width="${72 + chipText.length * 19}" height="52" rx="26" fill="rgba(10,10,10,0.72)" stroke="rgba(255,255,255,0.45)" stroke-width="2"/>
    <circle cx="104" cy="82" r="7" fill="${accent}"/>
    <text x="122" y="93" font-family="'Oswald', 'Arial Narrow', sans-serif" font-weight="600" font-size="28" letter-spacing="8" fill="#FFFFFF">${escapeXml(chipText.toUpperCase())}</text>
  </g>` : '';
  const brand = String(td.brandmark || '').trim();
  // owner directive 2026-11-05: the diamond is gone — letterspaced text only
  const brandmark = brand ? `<g data-thumb="brandmark">
    <text x="1208" y="668" text-anchor="end" font-family="'Oswald', 'Arial Narrow', sans-serif" font-weight="600" font-size="30" letter-spacing="6" fill="#FFFFFF" fill-opacity="0.92">${escapeXml(brand.toUpperCase())}</text>
  </g>` : '';
  const eyebrowY = 648 - (n - 1) * (size + 16) - size - 34;
  const eyebrowRow = String(eyebrow || '').trim()
    ? `<text x="72" y="${eyebrowY}" font-family="'Oswald', 'Arial Narrow', sans-serif" font-weight="600" font-size="34" letter-spacing="10" fill="${accent}">${escapeXml(String(eyebrow).toUpperCase())}</text>`
    : ''; // no eyebrow declared — the row is omitted entirely
  // owner directive 2026-11-05: NO full-frame overlay. A black gradient from
  // the LEFT only — dark at the edge for the text, fading to fully clear just
  // past the middle — the right side keeps the photo's original colors and
  // brightness (no tint, no wash).
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
  <defs><style>${EMBEDDED_FONTS_CSS}</style>
    <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="12"/></filter>
    <linearGradient id="lg" x1="0" y1="0" x2="${g.x2}" y2="0">
      <stop offset="0" stop-color="rgba(0,0,0,${g.a0})"/>
      <stop offset="0.55" stop-color="rgba(0,0,0,${g.a55})"/>
      <stop offset="1" stop-color="rgba(0,0,0,0)"/>
    </linearGradient>
  </defs>
  <image href="data:image/jpeg;base64,${b64.toString('base64')}" x="0" y="0" width="1280" height="720" preserveAspectRatio="xMidYMid slice"/>
  <rect width="1280" height="720" fill="url(#lg)"/>
  ${eyebrowRow}
  ${chip}
  ${lineEls}
  ${brandmark}
</svg>`;
}

/**
 * TH2 (spec 2026-12-26-thumbnail-and-opening-match.md): the WHOLE title, never cut in the middle.
 * It fits in 3 lines of `width` = exactly those lines. Else the part before the colon (3+ words) when that
 * fits, else more letters per line and up to 4 lines, `shrunk` = the caller's smaller size.
 */
function fitThumbLines(raw, width) {
  const text = String(raw || '').trim();
  const lines = wrapTextToLines(text, width);
  if (lines.length <= 3) return { lines, shrunk: false };
  const head = text.split(/:\s/)[0].trim();
  if (head !== text && head.split(/\s+/).length >= 3) {
    const h = wrapTextToLines(head, width);
    if (h.length <= 3) return { lines: h, shrunk: false };
  }
  const base = head !== text && head.split(/\s+/).length >= 3 ? head : text;
  for (const w of [width + 3, width + 6, width + 9]) {
    const l = wrapTextToLines(base, w);
    if (l.length <= 4) return { lines: l, shrunk: true };
  }
  return { lines: wrapTextToLines(base, Math.ceil(base.length / 4) + 8).slice(0, 4), shrunk: true };
}

export async function renderYouTubeThumbnail(headline, cleanFrameFile, opts = {}) {
  if (opts.thumbDesign && opts.thumbDesign.layout === 'simple') { // SE10: the topic in big words under four AI tool icons; no photo
    try {
      const { renderSimpleThumb } = await import('./lib/simple-render.mjs');
      return await renderSimpleThumb(headline);
    } catch (e) { console.log(`      [thumb] simple layout failed (${String(e.message).slice(0, 80)}) — left-stack instead`); opts = { ...opts, thumbDesign: { ...opts.thumbDesign, layout: 'left-stack', accent_word: 'last', scrim_tint: '#0F172A' } }; }
  }
  const accent = opts.accent || '#F5E31C';
  const eyebrow = opts.eyebrow || 'QUOTE QUARRY';
  const b64 = await sharp(cleanFrameFile).resize(1280, 720, { fit: 'cover', position: 'attention' }).jpeg({ quality: 95 }).toBuffer();

  const raw = String(headline || 'DAILY MOTIVATION')
    .replace(/#[\w]+/g, '').replace(/[—|].*$/, '').trim().toUpperCase();
  // R4 (red-flags spec): a template-declared thumb_design switches the frame
  // thumbnail to the left-stack design (chip / brandmark / last-word accent /
  // tinted scrim). Everything below this branch is the DEFAULT path, untouched
  // byte-for-byte (R5 default-inert — the incident-sensitive guard).
  if (opts.thumbDesign && opts.thumbDesign.layout === 'left-stack') {
    const td = opts.thumbDesign;
    const { lines: tdLines, shrunk } = fitThumbLines(raw, 18);
    const longest = Math.max(...tdLines.map((l) => l.length));
    let tdSize = shrunk ? Math.min(92, Math.floor(1730 / longest)) : longest > 15 ? 96 : 112;
    if (tdLines.length === 1 && tdLines[0].length <= 8) tdSize = 128;
    // eyebrow comes from the TEMPLATE only (absent = no row rendered); the
    // kit/QUOTE QUARRY fallbacks never leak into the left-stack design.
    // P6 (owner 2026-11-05): the gradient strength is DYNAMIC — measured from
    // the photo's text region, so the headline is crystal clear on ANY
    // background (bright scenes get a stronger, longer gradient; already-dark
    // ones get barely a veil).
    // TH5: a stock photo can be bright right where the accent word ends — a longer, fixed shade; the right side stays clear.
    const grad = td.photo === 'stock' ? { a0: 0.86, a55: 0.64, x2: 0.96 } : await gradientForPhoto(cleanFrameFile);
    const tdSvg = leftStackThumbOverlay({ lines: tdLines, size: tdSize, accent: td.accent || accent, eyebrow: td.eyebrow ?? '', b64, td, grad });
    return sharp(Buffer.from(tdSvg), { density: 150 }).resize(1280, 720).jpeg({ quality: 95 }).toBuffer();
  }
  const { lines, shrunk } = fitThumbLines(raw, 13);
  let size = shrunk ? Math.min(100, Math.floor(2200 / Math.max(...lines.map((l) => l.length)))) : lines.some((l) => l.length > 10) ? 128 : 150;
  if (lines.length === 1 && lines[0].length <= 8) size = 180;
  const accentWord = lines.join(' ').split(/\s+/).filter((w) => w.length > 3).sort((a, b) => b.length - a.length)[0] || null;

  const esc = accentWord ? accentWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : null;
  const lineEls = lines.map((line, i) => {
    let inner = escapeXml(line);
    if (esc && line.includes(accentWord)) {
      inner = line.split(new RegExp(`(${esc})`)).map((p) => (p === accentWord
        ? `<tspan fill="${accent}">${escapeXml(p)}</tspan>`
        : escapeXml(p))).join('');
    }
    const y = 330 + i * (size + 18);
    return `<text text-anchor="middle" x="640" y="${y}" font-family="'Anton', 'Impact', 'Arial Black', sans-serif" font-size="${size}" fill="#000000" opacity="0.65" filter="url(#soft)" transform="translate(0,10)">${escapeXml(line)}</text>
  <text text-anchor="middle" x="640" y="${y}" font-family="'Anton', 'Impact', 'Arial Black', sans-serif" font-size="${size}" fill="#FFFFFF">${inner}</text>`;
  }).join('\n  ');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
  <defs><style>${EMBEDDED_FONTS_CSS}</style>
    <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="12"/></filter>
    <linearGradient id="vg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="rgba(0,0,0,0.42)"/><stop offset="0.55" stop-color="rgba(0,0,0,0.62)"/><stop offset="1" stop-color="rgba(0,0,0,0.85)"/>
    </linearGradient>
  </defs>
  <image href="data:image/jpeg;base64,${b64.toString('base64')}" x="0" y="0" width="1280" height="720" preserveAspectRatio="xMidYMid slice"/>
  <rect width="1280" height="720" fill="url(#vg)"/>
  <text text-anchor="middle" x="640" y="120" font-family="'Oswald', 'Arial Narrow', sans-serif" font-weight="600" font-size="34" letter-spacing="10" fill="${accent}">${escapeXml(String(eyebrow).toUpperCase())}</text>
  <rect x="560" y="150" width="160" height="7" rx="3.5" fill="${accent}"/>
  ${lineEls}
</svg>`;
  return sharp(Buffer.from(svg), { density: 150 }).resize(1280, 720).jpeg({ quality: 92 }).toBuffer();
}

// ---------------------------------------------------------------------------
// #104 Task 6 — the script brain routes through the capability registry
// (lib/ai-adapter.mjs). The hand-coded provider chains (doc: gemini → groq →
// cloudflare; shorts: gemini → groq → cerebras → mistral → hf) are GONE per
// AC-P2-10: provider ORDER and FALLBACK now belong to routeAndCall('script-gen')
// — channel routes → workspace default → catalog baseline. What stays
// caller-owned is the JSON CONTRACT (prompt + shape validation — only the
// brain knows what a usable script looks like) and the escalation-retry walk
// (the retired per-provider "reply with raw JSON ONLY" retries, now
// chain-wide). Two seams preserve the retired chains' semantics across the
// swap:
//   - scriptGenRouting(): hf is FILTERED at the selection seam (dead paid
//     lane — zero free credits, Task 1 review carry-forward) and openai is
//     only ever reachable via an EXPLICIT route (a paid lane must never enter
//     the zero-config baseline);
//   - scriptShapeGate(): a provider reply that parses but fails the brain's
//     shape check is surfaced to the adapter as unusable content, so
//     fail-continue still walks to the next provider (the retired chains'
//     bad-shape fall-through).
// ---------------------------------------------------------------------------

// Shared loose parse (deepdive's old parseLoose): tolerates code fences and
// prose around the JSON object. Throws when no JSON object is present.
function parseScriptJson(content) {
  const t = String(content || '').replace(/```json|```/g, '').trim();
  return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
}

// Dead paid lane — never routed, never a fallback candidate (research
// 2026-10-28: HF free tier ships zero monthly credits; Llama-3.1-8B was the
// known long-JSON truncator).
const SCRIPT_GEN_DEAD_LANES = ['hf'];
// Paid lanes excluded from the IMPLICIT baseline only: with zero routes
// configured the brain stays on today's free behavior; an explicit route
// (user story 10's slot-0 UI action) reaches openai's adapter-pinned chat lane.
const SCRIPT_GEN_BASELINE_PAID = ['openai'];

function filterScriptGenRoutes(routes) {
  return (Array.isArray(routes) ? routes : []).filter((r) => r && !SCRIPT_GEN_DEAD_LANES.includes(r.providerId));
}

function baselineScriptGenRoutes() {
  return capabilityProviders('script-gen')
    .filter((id) => !SCRIPT_GEN_DEAD_LANES.includes(id) && !SCRIPT_GEN_BASELINE_PAID.includes(id))
    .map((providerId, i) => ({ providerId, priority: i + 1, source: 'baseline' }));
}

// Routing wrapper passed to routeAndCall as injected.routing: delegates to the
// real Task-3 routing (lazy — importing this module never touches the DB),
// filters the dead lanes, and substitutes the FILTERED baseline whenever
// routing is unavailable or empty (otherwise routeAndCall would build its own
// UNfiltered baseline). Non-script-gen capabilities delegate verbatim and
// return [] on failure — routeAndCall's own baseline is correct for those.
function scriptGenRouting(realRouting = null) {
  return {
    async resolveCapability(capability, channelId) {
      if (capability !== 'script-gen') {
        if (!realRouting) return [];
        try { return await realRouting.resolveCapability(capability, channelId); } catch { return []; }
      }
      let routes = [];
      try {
        if (!realRouting) {
          const { getProviderRouting } = await import('./studio/lib/provider-routing.js');
          realRouting = await getProviderRouting();
        }
        routes = await realRouting.resolveCapability(capability, channelId);
      } catch (e) {
        console.log(`[script-brain] routing unavailable — filtered baseline (${String(e?.message || e).slice(0, 80)})`);
        routes = [];
      }
      const filtered = filterScriptGenRoutes(routes);
      return filtered.length > 0 ? filtered : baselineScriptGenRoutes();
    },
  };
}

// Mirror of the adapter's content extraction (callGemini reads
// candidates[0].content.parts[0].text; the one OpenAI-compatible client reads
// choices[0].message.content) so the gate inspects exactly what the adapter
// will return. Returns null for non-JSON bodies — those pass through and the
// adapter classifies parse_error itself.
function extractScriptText(url, text) {
  let j;
  try { j = JSON.parse(text); } catch { return null; }
  if (String(url).includes('generativelanguage.googleapis.com')) {
    return j?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  }
  return j?.choices?.[0]?.message?.content || '';
}

// Fetch wrapper: a usable reply passes through byte-identical; a reply whose
// content fails the brain's shape check is rebuilt with an EMPTY body at the
// same status, which the adapter reads as parse_error and fail-continues to
// the next provider (no doomed retries, no lost fallback).
function scriptShapeGate(fetchImpl, isUsableContent) {
  const rebuild = (text, res) => {
    try {
      return new Response(text, { status: res.status || 200, statusText: res.statusText || '', headers: res.headers || undefined });
    } catch { return res; }
  };
  const usable = (content) => {
    try { return isUsableContent(content); } catch { return false; } // a throwing validator = unusable
  };
  return async (url, init) => {
    const res = await fetchImpl(url, init);
    if (!res || !res.ok) return res;
    const text = await res.text();
    const extracted = extractScriptText(url, text);
    if (extracted === null || usable(extracted)) return rebuild(text, res);
    return rebuild('', res);
  };
}

// ---------------------------------------------------------------------------
// #105 Task 7 — the generators ask the brain (Phase 3 RAG wiring).
//
// Zero-config = committed behavior: with BRAIN_ENABLED unset nothing below
// fetches, prompts stay byte-identical, and the walk/terminal contracts are
// untouched (pinned by tests/brain-wiring.test.mjs).
//
// Enabled + sidecar FULLY ready (one cached /health probe per process; arming
// requires status ok + model_loaded + pgvector_reachable — a 200 alone would
// arm a half-ready sidecar):
//   - /context is fetched BEFORE prompt assembly and the retrieved
//     exemplars+performance are appended as the labeled "YOUR PAST VIDEOS"
//     section; the retrieved ids are logged machine-parseably
//     (`[brain-context] ... ids=`) so the E2E task can prove provenance.
//   - /dedupe gates the walk between shape validation and return, with the
//     D6 TIERING MATRIX (gatedReview = the template's registry meta
//     review_required is non-empty — ANY review class: finance/medical/
//     health/all; P5-T2b, D3/AC-P5-6):
//       brain UP   + BLOCK + gated     -> BLOCK consumes the walk (retry with
//                                         vary-guidance); exhausted -> lane terminal
//       brain UP   + BLOCK + un-gated  -> downgraded to a recorded WARN;
//                                         proceed (fewer videos is never the
//                                         failure mode; a flagged script is)
//       brain DOWN + gated             -> FAIL-CLOSED: walk consumed, lane
//                                         terminal (never publish un-gated)
//       brain DOWN + un-gated          -> fail-open (legacy behavior + one warning)
//       WARN / PASS                    -> proceed always
//     Exhausted walks land on the lane's existing terminal unchanged.
//     Verdicts are recorded machine-parseably (`[brain-dedupe] ... verdict=`).
//
// Disabled = silent; enabled-but-down = exactly one warning, then the matrix.
// The sidecar lives on localhost inside the CI job (port via BRAIN_PORT,
// default 8000).
// ---------------------------------------------------------------------------

const BRAIN_ENABLED_ENV = 'BRAIN_ENABLED';
const BRAIN_TRUTHY = new Set(['1', 'true', 'yes', 'on']);
const BRAIN_HEALTH_TIMEOUT_MS = 2000;  // one fast probe, fail fast
const BRAIN_CALL_TIMEOUT_MS = 10000;   // context/dedupe round-trips
const BRAIN_CONTEXT_K = 3;             // exemplars injected per prompt
const BRAIN_DEFAULT_VARIATION_THRESHOLD = 0.85;      // D8 default
const BRAIN_DEFAULT_CROSS_CHANNEL_THRESHOLD = 0.90;  // D8 default (variation + 0.05)

function brainBaseUrl(env = process.env) {
  const port = String(env.BRAIN_PORT ?? '').replace(/[^0-9]/g, '');
  return `http://127.0.0.1:${port || '8000'}`;
}

// Per-process health cache: one /health probe per flag value (the flag value
// keys the cache so tests can flip the env without a reset seam —
// resetBrainHealth() exists for explicit isolation anyway).
let brainHealthCache = null;

/**
 * 'off' (flag unset — silent, zero calls) | 'down' (enabled but the sidecar
 * is unreachable or not fully ready — one warning per process) | 'up'.
 */
async function brainState(injected = null) {
  const flag = String(process.env[BRAIN_ENABLED_ENV] || '').trim().toLowerCase();
  if (!BRAIN_TRUTHY.has(flag)) return 'off';
  if (brainHealthCache && brainHealthCache.flag === flag) return brainHealthCache.up ? 'up' : 'down';
  let up = false;
  try {
    const res = await (injected?.brainFetch || fetch)(
      `${brainBaseUrl()}/health`, { signal: AbortSignal.timeout(BRAIN_HEALTH_TIMEOUT_MS) });
    const body = res && res.ok ? await res.json().catch(() => null) : null;
    up = Boolean(body && body.status === 'ok'
      && body.model_loaded === true && body.pgvector_reachable === true);
  } catch { up = false; }
  brainHealthCache = { flag, up };
  if (!up) console.log('[brain] enabled but sidecar not ready (unreachable / model unloaded / pg down) — D6 matrix applies');
  return up ? 'up' : 'down';
}

/**
 * /context before prompt assembly. Returns the retrieved exemplars
 * [{id, score, performance, excerpt}] when the brain was consulted (possibly
 * []), or null when disabled/unreachable/failed (fail-open). Logs the
 * machine-parseable provenance line for every consultation.
 */
export async function fetchBrainContext({ channel, kind, topic, k = BRAIN_CONTEXT_K, jobId = null, injected = null }) {
  if (!channel || !kind || !topic) return null;
  if ((await brainState(injected)) !== 'up') return null;
  try {
    const res = await (injected?.brainFetch || fetch)(`${brainBaseUrl()}/context`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ channel, kind, topic, k }),
      signal: AbortSignal.timeout(BRAIN_CALL_TIMEOUT_MS),
    });
    if (!res || !res.ok) throw new Error(`status ${res ? res.status : 'no response'}`);
    const items = await res.json();
    if (!Array.isArray(items)) throw new Error('context: non-array body');
    const ids = items.map((c) => c?.id).filter((x) => x !== null && x !== undefined);
    console.log(`[brain-context] job=${jobId || 'unknown'} channel=${channel} kind=${kind} ids=${ids.join(',')}`);
    return items;
  } catch (e) {
    console.log(`[brain] /context failed (${String(e?.message || e).slice(0, 80)}) — legacy prompt (fail-open, D6)`);
    return null;
  }
}

/** The labeled prompt section the retrieved exemplars ride in. */
export function brainContextSection(items) {
  const rows = (Array.isArray(items) ? items : []).map((c, i) => {
    const perf = c?.performance && typeof c.performance === 'object' && !Array.isArray(c.performance)
      ? Object.entries(c.performance).map(([k, v]) => `${k}=${v}`).join(' ')
      : '';
    const excerpt = String(c?.excerpt || '').replace(/\s+/g, ' ').trim();
    return `${i + 1}. [id=${c?.id ?? 'unknown'}${perf ? ` | ${perf}` : ''}] ${excerpt}`;
  });
  return `\nYOUR PAST VIDEOS — learn from these; vary from them (never repeat their hooks, examples, or angle):\n${rows.join('\n')}`;
}

/**
 * Internal gate probe. Returns { state: 'disabled' | 'down' | 'ok', verdict? }:
 *   'disabled' — feature flag off (zero-config, SILENT; never a D6 event)
 *   'down'     — enabled but the sidecar is unreachable/not ready, or the
 *                /dedupe call failed (warning already logged)
 *   'ok'       — verdict response in `verdict`
 */
async function dedupeCheck({ channel, kind, templateId = null, threshold = null, crossThreshold = null, jobId = null, chunks = [], injected = null }) {
  if (!channel || !kind || !Array.isArray(chunks) || chunks.length === 0) return { state: 'disabled' };
  const state = await brainState(injected);
  if (state !== 'up') return { state: state === 'off' ? 'disabled' : 'down' };
  try {
    const body = { channel, kind, chunks };
    if (templateId) body.template_id = templateId;
    if (threshold !== null && threshold !== undefined) body.threshold = threshold;
    if (crossThreshold !== null && crossThreshold !== undefined) body.cross_channel_threshold = crossThreshold;
    if (jobId) body.job_id = jobId;
    const res = await (injected?.brainFetch || fetch)(`${brainBaseUrl()}/dedupe`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(BRAIN_CALL_TIMEOUT_MS),
    });
    if (!res || !res.ok) throw new Error(`status ${res ? res.status : 'no response'}`);
    const out = await res.json();
    if (!out || typeof out.verdict !== 'string') throw new Error('dedupe: bad verdict shape');
    return { state: 'ok', verdict: out };
  } catch (e) {
    console.log(`[brain] /dedupe failed (${String(e?.message || e).slice(0, 80)}) — variation gate unavailable (D6 matrix applies)`);
    return { state: 'down' };
  }
}

/**
 * D8 — thresholds and the review-gating signals are registry DATA.
 * finance-explainers carries explicit values in template-registry.data.js;
 * every other template (and the template-less lanes) inherits the documented
 * defaults — variation 0.85, cross-channel 0.90. `financeGated` mirrors the
 * template's safety.review_required containing 'finance' (the D6 tiering
 * input as originally shipped); `gatedReview` mirrors ANY non-empty
 * review_required — the P5-T2b tiering key (D3/AC-P5-6): a dedupe BLOCK on
 * any review-gated class fails closed instead of downgrading to WARN.
 * Never a hardcoded per-channel map.
 *
 * KIND-SAFE IDENTITY (Phase 5 T1, D1/D19): `templateId` is the registry KEY —
 * the one string of the four-homes invariant (assignment id == registry key ==
 * brain-gate id == review-gate meta id). REGISTRY_META is keyed by that exact
 * string, so the resolution below reads the ASSIGNED template's own block and
 * never falls back to its visual family's historical association (there is
 * deliberately NO family fallback here: for legacy rows the assignment string
 * already IS the family id, and re-deriving a family's meta for a v2 template
 * would gate on the wrong block).
 */
export function registryThresholds(templateId) {
  const meta = templateId ? REGISTRY_META[templateId] : null;
  const reviewRequired = Array.isArray(meta?.safety?.review_required)
    ? meta.safety.review_required : [];
  return {
    variation: typeof meta?.variation_threshold === 'number'
      ? meta.variation_threshold : BRAIN_DEFAULT_VARIATION_THRESHOLD,
    crossChannel: typeof meta?.cross_channel_threshold === 'number'
      ? meta.cross_channel_threshold : BRAIN_DEFAULT_CROSS_CHANNEL_THRESHOLD,
    reviewRequired,
    financeGated: reviewRequired.includes('finance'),
    // P5-T2b (D3/AC-P5-6): the fail-closed tiering arms on ANY non-empty
    // review_required — keying on finance alone downgraded a medical BLOCK
    // to WARN-and-ship (the adversarial C2 gap).
    gatedReview: reviewRequired.length > 0,
  };
}

/**
 * D8 threading: the channel's ACTIVE template assignment (slug -> template id
 * -> registry meta). Fail-open null on any failure — template-less lanes get
 * the documented default thresholds and are NOT finance-gated. Lazy: no DB
 * import/network until called.
 *
 * KIND-SAFE IDENTITY (Phase 5 T1, D1/D19): the returned string is the
 * assignment row's id — the registry KEY (template_id). For pre-Phase-5 rows
 * that string equals the family id (template_id == family_id for the legacy
 * 7, zero migration); for schema v2 rows it is the template's own id. Whatever
 * comes back feeds registryThresholds/REGISTRY_META[...] unchanged — every
 * consumer reads the SAME string the assignment stores.
 */
export async function resolveTemplateId(channelId) {
  if (!channelId) return null;
  try {
    const { getRegistryDb } = await import('./studio/lib/template-registry-db.js');
    const db = await getRegistryDb();
    const row = await db.getActiveAssignment(channelId);
    return row?.family_id || null;
  } catch (e) {
    // 2026-11-27: a database hiccup must not silently render the OLD look — use the
    // template the panel mirrored into the engine registry (kit.templateId).
    const mirrored = mirroredTemplateId(channelId);
    console.log(`[brain] template lookup unavailable (${String(e?.message || e).slice(0, 80)}) — ${mirrored ? `using the panel's saved template ${mirrored}` : 'template-less thresholds (D8 defaults)'}`);
    return mirrored;
  }
}

/** The channel's template as last saved by the panel into yt-mcp/studio-channels.json. */
function mirroredTemplateId(channelId, file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../yt-mcp/studio-channels.json')) {
  try {
    const reg = JSON.parse(fs.readFileSync(file, 'utf8'));
    const id = (reg.channels || []).find((c) => c?.slug === channelId)?.kit?.templateId;
    return typeof id === 'string' && id ? id : null;
  } catch { return null; }
}

// Adapter error classes worth an escalation walk: the provider RESPONDED but
// the payload was unusable, so the raw-JSON-only suffix can help. HTTP/network
// failures never re-walk (outage economics preserved: one walk, fail fast).
const SHAPE_RETRY_CLASSES = new Set(['parse_error', 'empty_response']);

// 2026-12-20 (docs/qa/script-outage-retry-qa.md): Money Rulebook lost its Sunday documentary to ONE second of
// Groq HTTP 429 + Gemini HTTP 503 — the walk ended at once. A TEMPORARY outage (every provider that was actually
// called answered 408/429/5xx or failed at the network) now waits and walks the chain again, at most twice.
// Permanent failures (401/402/400…) and timeouts (already up to 240 s each; the doc lane has a 75-min budget) are
// NOT retried, so the old outage economics hold for them. The diagram planners already wait like this
// (lib/diagram-plan.mjs outageWaitMs).
const OUTAGE_WAITS_MS = Object.freeze([30000, 90000]);
const TRANSIENT_HTTP = /^HTTP (?:408|429|5\d\d)\b/;
/** true when at least one provider was called and EVERY called provider failed in a temporary way. */
function transientOutage(attempts) {
  const called = (attempts || []).filter((a) => !a?.skipped);
  return called.length > 0 && called.every((a) => !a.ok && (a.error_class === 'network_error' || (a.error_class === 'http_error' && TRANSIENT_HTTP.test(String(a.detail || '')))));
}
const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * One script-brain request over the capability registry. Walks routeAndCall
 * up to maxAttempts times (attempt n>1 appends `suffix` to the prompt chain-
 * wide — the retired per-provider escalation retries). The shape gate keeps
 * bad-shape replies flowing to later providers WITHIN a walk. Never throws.
 * @param {object} o { slug, jobId, prompt, isValidJson(parsed)=>bool,
 *   maxAttempts, suffix, injected,
 *   dedupe?: { channel, kind, templateId?, threshold?, crossThreshold?,
 *              financeGated?, toChunks(parsed) } —
 *   the #105 checkDup hook, gated through POST /dedupe between shape
 *   validation and return, with the D6 tiering matrix (see the block
 *   comment at the top of the brain section). Since P5-T2b (D3/AC-P5-6) the
 *   tiering key is gatedReview — ANY non-empty review_required, derived from
 *   the descriptor's templateId through registryThresholds (the one identity
 *   string, D19); the financeGated descriptor flag composes (finance
 *   templates are a subset of gated) but no longer arms the tiering alone:
 *   BLOCK+gated consumes the walk (retry with vary-guidance naming the top
 *   match); BLOCK+un-gated downgrades to a recorded WARN and proceeds;
 *   gate-down+gated fails closed (walk consumed, lane terminal on
 *   exhaustion); gate-down+un-gated and disabled proceed fail-open;
 *   WARN/PASS proceed always.
 * }
 * @returns {Promise<{ ok: true, parsed: object, provider: string, model: string|null, attempts: object[], walk: number }
 *                   |{ ok: false, attempts: object[], error: string }>}
 */
export async function callScriptBrain({ slug = null, jobId = null, prompt, isValidJson, maxAttempts = 1, suffix = '', injected = null, dedupe = null }) {
  const isUsableContent = (content) => {
    try { return isValidJson(parseScriptJson(content)); } catch { return false; }
  };
  const injectedAdapter = {
    routing: scriptGenRouting(injected?.realRouting || null),
    keys: injected?.keys,
    writer: injected?.writer,
    fetch: scriptShapeGate(injected?.fetch || fetch, isUsableContent),
    env: injected?.env,
  };
  let last = null;
  let varyFrom = null; // top match of the last BLOCK — names the vary guidance on later walks
  for (let attempt = 1; attempt <= Math.max(1, maxAttempts); attempt++) {
    const varyGuidance = attempt > 1 && varyFrom !== null
      ? `\nYour previous video ('${varyFrom}') covered this — vary the hook and examples.`
      : '';
    const callOnce = () => routeAndCall('script-gen', {
      slug: slug || undefined,
      jobId: jobId || undefined,
      prompt: attempt > 1 ? prompt + suffix + varyGuidance : prompt,
      injected: injectedAdapter,
    });
    let res = await callOnce();
    // a temporary outage on every provider: wait, then the SAME walk again (not an escalation walk)
    for (let w = 0; !res.ok && w < OUTAGE_WAITS_MS.length && transientOutage(res.attempts); w++) {
      const seen = (res.attempts || []).filter((a) => !a.skipped).map((a) => `${a.provider} ${a.detail || a.error_class}`).join(', ');
      console.log(`[script-brain] every provider was busy or down (${seen}) — waiting ${OUTAGE_WAITS_MS[w] / 1000}s, then trying again (${w + 1}/${OUTAGE_WAITS_MS.length})`);
      await (injected?.sleep || realSleep)(OUTAGE_WAITS_MS[w]);
      res = await callOnce();
    }
    last = res;
    if (res.ok) {
      let parsed = null;
      try { parsed = parseScriptJson(res.content); } catch { parsed = null; }
      if (parsed && isValidJson(parsed)) {
        if (dedupe) {
          // P5-T2b (D3/AC-P5-6): the fail-closed tiering arms on ANY non-empty
          // review_required — derived from the descriptor's own templateId
          // through the registry (the one identity string, D19), so both the
          // shorts threading and the doc lane's T2e financeGated derivation
          // compose unchanged. Class-less templates keep the exact WARN
          // downgrade.
          const gatedReview = registryThresholds(dedupe.templateId ?? null).gatedReview;
          const gate = await dedupeCheck({
            channel: dedupe.channel,
            kind: dedupe.kind,
            templateId: dedupe.templateId ?? null,
            threshold: dedupe.threshold ?? null,
            crossThreshold: dedupe.crossThreshold ?? null,
            jobId,
            chunks: dedupe.toChunks ? dedupe.toChunks(parsed) : [],
            injected,
          });
          // D6 tier 1: brain unreachable + review-gated template -> FAIL-CLOSED
          // (never publish un-gated). The walk is consumed; exhausted walks
          // land on the lane's existing terminal.
          if (gate.state === 'down' && gatedReview) {
            console.log(`[brain-dedupe] job=${jobId || 'unknown'} channel=${dedupe.channel} kind=${dedupe.kind} verdict=BLOCK score=0 top_match=null reason=gate-unreachable+review-gated (D6 tier 1 fail-closed) — walk consumed`);
            continue;
          }
          if (gate.state === 'ok') {
            const v = gate.verdict;
            // Guidance source for any later walk — set for WARN too (the
            // writer should know which video the script risks converging with).
            if (v.top_match_id !== null && v.top_match_id !== undefined) varyFrom = v.top_match_id;
            const downgraded = v.verdict === 'BLOCK' && !gatedReview;
            console.log(`[brain-dedupe] job=${jobId || 'unknown'} channel=${dedupe.channel} kind=${dedupe.kind} verdict=${downgraded ? 'WARN' : v.verdict} score=${v.score} top_match=${v.top_match_id}${downgraded ? ' (BLOCK downgraded: un-gated lane, D6 tier 4)' : ''}`);
            // D6 tier 3: brain UP + BLOCK + review-gated -> fail the walk
            // (retry with vary-guidance); exhausted walks -> lane terminal.
            if (v.verdict === 'BLOCK' && gatedReview) continue;
            // D6 tiers 2/4/5: gate-down+un-gated, BLOCK-downgraded, WARN
            // and PASS all proceed with the script.
          }
        }
        return { ok: true, parsed, provider: res.usage?.provider || 'unknown', model: res.usage?.model || null, attempts: res.attempts, walk: attempt };
      }
    }
    if (!(res.attempts || []).some((a) => SHAPE_RETRY_CLASSES.has(a.error_class))) break;
  }
  return { ok: false, attempts: last?.attempts || [], error: last?.error || 'script_brain_exhausted' };
}

// ---------------------------------------------------------------------------
// Phase 5 T2a (spec D2) — story_structure prompt threading. A template's
// story_structure authors POINT-SLOT CONSTRAINTS over the immutable shorts
// skeleton (hook + 4-5 numbered points + closing — validShortsScript above
// never changes); it never redefines the JSON shape. Every helper below
// returns '' / null for a template without the field, so the kit path stays
// byte-identical (AC-P5-3).
// ---------------------------------------------------------------------------

// docs/superpowers/specs/2026-12-29-simple-explainer-template.md SE9: the finished ones first; then one written from a note of checked facts.
async function generateSimpleShort(page, brand, topic, opts) {
  const slug = page?.ytSlug || page?.slug || page?.id || null;
  const recentTitles = opts.recentTitles || []; const used = opts.usedTitles || recentTitles;
  const ready = !topic || SIMPLE_SHORT_TOPICS.includes(topic) ? nextSimpleShort({ recentTitles: used }) : null; // an owner's topic is written
  if (ready) { console.log(`      [YT Script] finished simple Short: "${ready.title}"`); return simpleShortScript(ready, 'simple-bank'); }
  const about = topic || SIMPLE_SHORT_TOPICS[0];
  const note = noteFor(about);
  const prompt = simpleShortPrompt({ topic: about, note, recentTitles });
  let why = [];
  try {
    for (let round = 1; round <= 3; round++) {
      const res = await callScriptBrain({
        slug, jobId: `ytsimple:${slug || 'unknown'}:${new Date().toISOString().slice(0, 10)}`,
        prompt: why.length ? `${prompt}\n\nYour last version was refused: ${why.join('; ')}. Write a new one that fixes this.` : prompt,
        isValidJson: (p) => { const bad = simpleShortProblems(readSimpleShort(p), { recentTitles, note }); if (bad.length) { why = bad; console.log(`      [YT Script] simple Short refused: ${bad.join('; ')}`); } return !bad.length; },
        maxAttempts: 1, injected: opts.injected || null,
        dedupe: { channel: slug, kind: 'shorts', templateId: null, threshold: registryThresholds(opts.templateId).variation, crossThreshold: registryThresholds(opts.templateId).crossChannel, toChunks: (p) => [{ chunk_kind: 'pooled', text: readSimpleShort(p).says.join('\n') }] },
      });
      if (res.ok) { console.log(`      [YT Script] ${res.provider} simple Short OK: "${res.parsed.title}"`); return simpleShortScript(readSimpleShort({ ...res.parsed, scenes: undefined }), res.provider); }
      if (!why.length) break; // nobody answered: a new wording will not help
    }
  } catch (e) { console.log(`      [YT Script] simple writer failed (${String(e?.message || e).slice(0, 80)})`); }
  const spare = nextSimpleShort({ recentTitles: used });
  if (spare) { console.log(`      [YT Script] the writer gave nothing usable — finished simple Short "${spare.title}"`); return simpleShortScript(spare, 'simple-bank'); }
  return { hook: '', points: [], closing: '', thumbHeadline: `no simple short ${new Date().toISOString().slice(0, 10)}`, source: 'fallback' }; // the caller skips the slot
}

export async function generateYouTubeScript(page, forcedTheme = null, opts = {}) {
  const brand = resolveBrand(page);
  return generateSimpleShort(page, brand, forcedTheme, opts);
}

// SE8/SE10: the simple Short and its thumbnail. No music (SE11).
async function renderSimpleScriptShort(page, brand, script, opts) {
  const slug = page.ytSlug || page.slug || page.id;
  const [{ renderSimpleShort, renderSimpleThumb }, { docPresentation }, { isDiagramPlanReply }] = await Promise.all([import('./lib/simple-render.mjs'), import('./lib/doc-storybook.mjs'), import('./lib/diagram-episode.mjs')]);
  const meta = REGISTRY_META[opts.templateId || await resolveTemplateId(slug)] || null;
  console.log(`[YouTube Simple Short] ${brand.label} ("${script.thumbHeadline}", ${script.source})...`);
  const workDir = path.resolve(POOL_DIR, `simple-short-${page.id}`);
  const call = async (prompt) => { const r = await callScriptBrain({ slug, jobId: `simple-short:${slug}`, prompt, isValidJson: isDiagramPlanReply, maxAttempts: 2, suffix: '\nReply with the raw JSON object ONLY.' }); return r.ok ? r.parsed : null; };
  const r = await renderSimpleShort({ kit: brand, script, pres: docPresentation(meta, brand), call, workDir });
  const buffer = fs.readFileSync(r.file);
  const thumbs = [];
  try { thumbs.push(await renderSimpleThumb(script.thumbHeadline)); } catch (e) { console.log(`      [YT Script] Thumbnail skipped (${String(e.message).slice(0, 80)})`); }
  if (opts.keepDir) console.log(`      (kept: ${workDir})`); else fs.rmSync(workDir, { recursive: true, force: true });
  console.log(`      ✓ Simple Short rendered (${Math.round(buffer.length / 1024)} KB, ${r.total.toFixed(1)}s)`);
  return { buffer, thumb: thumbs[0] || null, thumbs, meta: buildScriptMeta(page, script), duration: r.total, thumbDesigns: null };
}

export async function renderYouTubeScriptShort(page, script, musicOverride = null, opts = {}) {
  const brand = resolveBrand(page);
  if (!brand) throw new Error('no YouTube config for page ' + page?.id);
  return renderSimpleScriptShort(page, brand, script, opts);

}

export function buildScriptMeta(page, script, musicLabel = '') {
  const brand = resolveBrand(page);
  return simpleShortMeta(script, brand);
}
