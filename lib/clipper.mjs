// #97 CLIPPER PURE CORE — candidate windows, LLM-selection parsing, dup-safe
// titles, caption re-timing and the branded title card. All network/ffmpeg I/O
// lives in longvideo/shorts-clips.mjs; this module is unit-tested.
import { docRenderOf, docPresentation } from './doc-storybook.mjs';

// ---- No double subtitles (2026-12-22, docs/qa/clip-captions-qa.md) ----
// Does a documentary render already show the narration as captions? Read from
// the compositions: storybook DocV2 burns karaoke captions (the clean copy turns
// them off); the diagram lane's CxbDeck (style 'editorial') and LivingDiagram/
// LivingMap have none; ImageDoc/MixedDoc show them only when the episode is
// mixed (only then do its lines carry word times); the b-roll lane (no
// doc_render) shows lower-thirds, not captions. null = not known.
// D4 (spec 2026-12-23-qq-quote-only.md Q7): `captions` = the DocV2 props' own flag — a quote-only storybook
// render carries captions:false and burns none. Absent = as before.
export function docBurnsCaptions({ lane = null, style, mixed, captions } = {}) {
  if (lane === 'storybook') return captions !== false;
  if (lane === 'diagram') {
    if (style === 'speech') return true; // the spoken phrase is the picture's only text (DS3)
    if (style === 'words') return true; // Word by Word runs the spoken words along the bottom (WW11)
    if (style === 'map' || style === 'images') return typeof mixed === 'boolean' ? mixed : null;
    return false;
  }
  return false;
}

/** The same answer from a template's registry DATA (for documentaries staged before the flag existed). */
export function templateBurnsCaptions(regMeta) {
  if (!regMeta || typeof regMeta !== 'object') return null;
  const pres = docPresentation(regMeta, {});
  return docBurnsCaptions({ lane: docRenderOf(regMeta), style: pres.style, captions: pres.textCards === 'quote_only' ? false : undefined });
}

// Burn the clip's own captions? Only on a video without captions: the clean
// copy, a render that says it has none (meta.captionsBurnt false), or — for an
// older render with no flag — a template whose render has none. Anything not
// known = no clip captions: a Short without captions beats one with two layers.
export function clipCaptionPlan({ clean = false, meta = null, templateHint = null } = {}) {
  if (clean) return { burn: true, reason: 'cut from the caption-free copy' };
  const flag = meta && typeof meta.captionsBurnt === 'boolean' ? meta.captionsBurnt : null;
  if (flag === false) return { burn: true, reason: 'the documentary has no captions of its own' };
  if (flag === true) return { burn: false, reason: 'the documentary already shows captions — clip captions skipped (no double subtitles)' };
  if (templateHint === false) return { burn: true, reason: "the channel's template renders no captions" };
  if (templateHint === true) return { burn: false, reason: 'the documentary already shows captions (template) — clip captions skipped (no double subtitles)' };
  return { burn: false, reason: 'not known whether the documentary shows captions — clip captions skipped (no double subtitles)' };
}

/** lf-meta for a staged doc: title + keyword, plus captionsBurnt when the render reported it. */
export function stagedDocMeta({ title, keyword, render = null }) {
  return { title, keyword, ...(render && typeof render.captionsBurnt === 'boolean' ? { captionsBurnt: render.captionsBurnt } : {}) };
}

/** The doc-day feed's meta describes the video it feeds: the caption-free copy has no captions. */
export function feedDocMeta(meta, { clean = false } = {}) {
  return clean ? { ...(meta || {}), captionsBurnt: false } : meta;
}

// cues: [{start, end, text}] (seconds) from the episode SRT. Builds candidate
// clip windows of >= minDur seconds (capped at maxDur) sliding stepCues at a
// time, so the LLM ranks a handful of discrete options instead of the whole
// transcript.
export function candidateWindows(cues, { minDur = 20, maxDur = 60, stepCues = 2 } = {}) {
  const out = [];
  if (!Array.isArray(cues) || !cues.length) return out;
  for (let i = 0; i < cues.length; i += stepCues) {
    const start = cues[i].start;
    let j = i;
    let end = cues[i].end;
    const texts = [];
    while (j < cues.length && end - start < maxDur) {
      texts.push(cues[j].text);
      end = cues[j].end;
      j++;
      if (end - start >= minDur) break;
    }
    const durSec = Math.round((end - start) * 10) / 10;
    if (durSec < minDur) continue; // tail fragments below the minimum are not highlight candidates
    out.push({
      i: out.length,
      startSec: Math.round(start * 10) / 10,
      endSec: Math.round(end * 10) / 10,
      durSec,
      text: texts.join(' ').replace(/\s+/g, ' ').trim(),
    });
    if (end >= cues[cues.length - 1].end) break;
  }
  return out;
}

// The ranking prompt's bound (2026-12-22, docs/qa/clips-refill-qa.md R4): a
// 17-min documentary gave 165 windows (~58k chars, ~14.6k tokens) and Groq
// refused the prompt (413). Windows overlap (one starts every 2 cues), so an
// even spread from first to last still covers the whole documentary. The
// chosen windows are re-numbered 0..n-1 (parseSelection validates against
// the array the prompt was built from). Inputs are not mutated.
export function capWindows(windows, { max = 60, maxChars = 24000 } = {}) {
  const all = Array.isArray(windows) ? windows : [];
  const chars = all.reduce((a, w) => a + String(w?.text || '').length, 0);
  const avg = all.length ? chars / all.length : 0;
  const n = Math.max(1, Math.min(max, avg > 0 ? Math.floor(maxChars / avg) : max));
  if (all.length <= n) return all;
  const out = [];
  for (let k = 0; k < n; k++) {
    const src = all[n === 1 ? 0 : Math.round((k * (all.length - 1)) / (n - 1))];
    out.push({ ...src, i: k });
  }
  return out;
}

// Extract the ranked picks JSON from raw LLM output; index refers to the
// candidate window index and is validated against the windows we sent.
export function parseSelection(llmText, windows) {
  let parsed = null;
  try {
    const m = String(llmText || '').match(/\{[\s\S]*\}/);
    if (m) parsed = JSON.parse(m[0]);
  } catch { }
  const picks = Array.isArray(parsed?.picks) ? parsed.picks : [];
  return picks
    .filter((p) => Number.isInteger(p?.index) && p.index >= 0 && p.index < windows.length)
    .map((p) => {
      const base = { index: p.index, title: String(p.title || '').trim(), altTitle: String(p.altTitle || '').trim() };
      // packaged clip titles (2026-12-19): typed variants, kept only when the model sends them
      const titles = Array.isArray(p.titles) ? p.titles.filter((t) => t && typeof t.text === 'string' && t.text.trim()).map((t) => ({ text: t.text.trim(), type: String(t.type || '') })).slice(0, 3) : [];
      return titles.length ? { ...base, titles } : base;
    });
}

// Packaged clip titles (owner 2026-12-19): the first two typed variants that pass check(text, type, clipText)
// (lib/packaging.mjs checkTitleAgainst: no bait, no unsaid numbers or number words, no advice, mostly the clip's
// own words) become title/altTitle; none passing = the pick's original titles. pickTitles then runs as before.
// enforce (owner 2026-12-19, quality.clip_titles 'enforce'): only titles that pass the checks may go out — the
// originals count only if they pass too (checked type-agnostic); nothing passing = the clip is dropped (rejected).
export function packClipPick(pick, clipText, check, { enforce = false } = {}) {
  const typed = Array.isArray(pick?.titles) ? pick.titles.filter((t) => check(t.text, t.type, clipText)?.ok) : [];
  if (!enforce) {
    if (!Array.isArray(pick?.titles) || !pick.titles.length) return pick;
    if (!typed.length) return { ...pick, packaged: false };
    return { ...pick, title: typed[0].text, altTitle: typed[1]?.text || pick.title, titleType: typed[0].type, packaged: true };
  }
  const originals = [pick?.title, pick?.altTitle].filter((t) => t && check(t, 'search', clipText)?.ok && !typed.some((x) => x.text === t)).map((t) => ({ text: t, type: 'original' }));
  const ok = [...typed, ...originals];
  if (!ok.length) return { ...pick, title: '', altTitle: '', packaged: false, rejected: true };
  return { ...pick, title: ok[0].text, altTitle: ok[1]?.text || '', titleType: ok[0].type, packaged: typed.length > 0 };
}

// Dup-gate at queue time: prefer title, then altTitle, then drop the clip.
// isDup injects lib/dup-gate.mjs isDupTitle(title, existing) — the same
// signature used everywhere else.
// 2026-11-27 (facts first, docs/qa/facts-first-qa.md C1): `grounded(title, pick)`
// may refuse a title whose numbers/names the clip itself never says.
export function pickTitles(picks, recentTitles, isDup, grounded = () => true) {
  const out = [];
  const dup = (t) => (recentTitles || []).some((r) => isDup(t, r));
  const ok = (t, p) => t && !dup(t) && grounded(t, p);
  for (const p of picks || []) {
    if (ok(p.title, p)) { out.push({ ...p, title: p.title }); continue; }
    if (ok(p.altTitle, p)) { out.push({ ...p, title: p.altTitle }); continue; }
    // both titles collide with the channel's recent uploads — clip is skipped
  }
  return out;
}

// Research for Shorts (owner 2026-12-19, research-led clip titles): the source documentary's saved audience
// brief (lib/research-brief.mjs) → lines for the clip-ranking prompt. Only verbatim viewer questions (kind
// 'observed') and the documentary's angle; told plainly they are not facts. '' when there is nothing to add.
export function clipBriefLines(brief) {
  if (!brief || typeof brief !== 'object') return '';
  const qs = (Array.isArray(brief.questions) ? brief.questions : []).filter((q) => q?.kind === 'observed' && q.text).map((q) => String(q.text).trim()).slice(0, 4);
  const angle = brief.recommended_angle?.text ? String(brief.recommended_angle.text).trim() : '';
  if (!qs.length && !angle) return '';
  return [
    qs.length ? 'WHAT VIEWERS ASK (real comments on related videos; they are not facts):' : '',
    ...qs.map((q) => `- "${q}"`),
    angle ? `Angle of this documentary (a hypothesis, not a fact): ${angle}` : '',
    qs.length
      ? 'Prefer moments that answer one of these questions, and word the titles in the viewer\'s terms. Titles still use only numbers and names spoken in the segment.'
      : 'Prefer moments that fit this angle. Titles still use only numbers and names spoken in the segment.',
  ].filter(Boolean).join('\n');
}

// Clip descriptions and tags (owner 2026-12-19). Built at cut time from what is already checked: the clip's own
// first sentence (verbatim narration), the source documentary's checked tags (the ones this clip talks about first)
// and ≤3 of its checked hashtags. null without the documentary's packaging record.
export function clipSeo({ clipText, docPackaging }) {
  if (!docPackaging || typeof docPackaging !== 'object') return null;
  const text = String(clipText || '').replace(/\s+/g, ' ').trim();
  const lead = (text.match(/^.*?[.!?](?=\s|$)/)?.[0] || '').slice(0, 200);
  const words = (t) => (String(t).toLowerCase().match(/[a-z][a-z'-]{3,}/g) || []).map((w) => w.slice(0, 5));
  const said = new Set(words(text));
  const docTags = (Array.isArray(docPackaging.tags) ? docPackaging.tags : []).map(String).filter(Boolean);
  const about = (t) => words(t).some((w) => said.has(w));
  const tags = [...docTags.filter(about), ...docTags.filter((t) => !about(t))].slice(0, 12);
  const hashtags = (Array.isArray(docPackaging.hashtags) ? docPackaging.hashtags : []).map(String).filter(Boolean).slice(0, 3);
  if (!lead && !tags.length) return null;
  return { lead, tags, hashtags };
}

/** The clip's upload description: title, its own line, the documentary it comes from, subscribe, hashtags. */
export function clipDescription({ title, seo, docTitle, label }) {
  return [
    String(title || '').trim(),
    '',
    ...(seo?.lead ? [seo.lead, ''] : []),
    `From our documentary "${String(docTitle || label || '').trim()}". Watch the full episode on the channel.`,
    `Subscribe to ${String(label || '').trim()} for more.`,
    ...(seo?.hashtags?.length ? [seo.hashtags.join(' ')] : []),
  ].join('\n').trim();
}

/** The newest saved doc script whose title matches the clipped documentary (its uploaded title may carry a suffix). */
export function scriptForDoc(rows, docTitle, isDup) {
  return (rows || []).find((r) => r?.title && isDup(String(r.title), String(docTitle || ''))) || null;
}

/** A clip title may only use numbers the clip itself says (and gives no advice). */
export function titleProblems(title, clipText, checkSentence) {
  const text = String(clipText || '');
  return checkSentence(String(title || ''), { sources: [{ url: 'clip' }], facts: [{ n: 1, text, source: 0 }], corpus: text }, { title: true }).problems; // Title Case reads as names, so titles check numbers + advice
}

// Cues -> word timestamps [{w, s, d}] relative to the clip start, the input
// shape youtube-engine buildAssCaptions expects (house caption style).
export function cuesToWords(cues, clipStartSec) {
  const words = [];
  for (const c of cues || []) {
    const rel = c.start - clipStartSec;
    const parts = String(c.text || '').split(/\s+/).filter(Boolean);
    if (!parts.length || rel < 0) continue;
    const span = Math.max(0.5, c.end - c.start);
    const per = span / parts.length;
    parts.forEach((w, i) => words.push({ w, s: +(rel + i * per).toFixed(3), d: +per.toFixed(3) }));
  }
  return words;
}

// Pick the next clip to publish: first queue entry that is neither already
// posted nor a title-dup against the channel's LIVE recent uploads. Returns
// { clip, skipped } or null when the queue is exhausted. Pure — the caller
// marks postedAt and persists.
export function nextUnposted(clips, liveTitles, isDup) {
  const skipped = [];
  const dup = (t) => (liveTitles || []).some((r) => isDup(t, r));
  for (const c of clips || []) {
    if (c.postedAt) { skipped.push({ part: c.part, reason: 'posted' }); continue; }
    if (c.title && dup(c.title)) { skipped.push({ part: c.part, reason: 'dup' }); continue; }
    return { clip: c, skipped };
  }
  return null;
}

// The title that stays on screen above the moment (transparent 1080x1920; the
// moment starts at y=560, so the text ends above ~520). 2026-11-27.
export function headerSvg({ title, brand, accent = '#F5E31C' }) {
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const lines = [];
  let cur = '';
  for (const w of String(title || '').split(/\s+/).filter(Boolean)) {
    if ((cur + ' ' + w).trim().length > 22) { if (cur) lines.push(cur.trim()); cur = w; } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur.trim());
  const shown = lines.slice(0, 3);
  const top = 520 - shown.length * 84;
  const els = shown.map((l, i) => `<text x="540" y="${top + 66 + i * 84}" text-anchor="middle" font-family="Anton, Archivo Black, sans-serif" font-size="70" fill="#FFFFFF">${esc(l)}</text>`).join('\n  ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
  <text x="540" y="${top - 26}" text-anchor="middle" font-family="Oswald, sans-serif" font-size="34" letter-spacing="6" fill="${esc(accent)}">${esc(String(brand || '').toUpperCase())}</text>
  ${els}
</svg>`;
}

// Branded 1080x1920 title card SVG (brand-padded top zone), rendered to PNG by
// sharp in the CLI and overlaid on the first ~0.8s (Shorts API can't take
// custom thumbnails).
export function cardSvg({ title, brand, subline = '', accent = '#F5E31C', bg = '#0A0A0A' }) {
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const words = String(title || '').split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > 16) { if (cur) lines.push(cur.trim()); cur = w; }
    else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur.trim());
  const titleEls = lines.slice(0, 4).map((l, i) =>
    `<text x="60" y="${560 + i * 130}" font-family="Anton, Archivo Black, sans-serif" font-size="104" font-weight="700" fill="#FFFFFF">${esc(l)}</text>`).join('\n  ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
  <rect width="1080" height="1920" fill="${esc(bg)}"/>
  <rect x="60" y="380" width="130" height="10" fill="${esc(accent)}"/>
  <text x="60" y="330" font-family="Oswald, sans-serif" font-size="40" letter-spacing="8" fill="${esc(accent)}">${esc(brand)}</text>
  ${titleEls}
  ${subline ? `<text x="60" y="${560 + Math.min(lines.length, 4) * 130 + 40}" font-family="Oswald, sans-serif" font-size="44" fill="#FFFFFF" fill-opacity="0.65">${esc(subline)}</text>` : ''}
</svg>`;
}
