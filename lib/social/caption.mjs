// #132 Phase 2 (spec D10; EARS S2-16) — the Facebook caption for a clip.
//
// Built from the row's stored title + description (or the joined caption the
// Phase 1 enqueue stored) at POST time, so later caption fixes apply:
//   - the title once (descriptions often repeat it),
//   - minus lines that only make sense on YouTube (youtube.com / youtu.be
//     links, "subscribe" calls) and the #shorts tag,
//   - blank-line runs collapsed, at most CAPTION_MAX characters, cut at a
//     line break when one is available.
// Pure: no I/O, never throws.
//
// #132 Phase 3 (owner decision 4; EARS S3-8): { platform: 'instagram' } adds
// Instagram's limits on top — no web links at all (they aren't clickable
// there; a label left empty by a removed link goes too), at most 30 hashtags
// (the first 30 are kept) and at most IG_CAPTION_MAX characters. The default
// (Facebook) output is unchanged.
export const CAPTION_MAX = 2000;
export const IG_CAPTION_MAX = 2200;
export const IG_MAX_HASHTAGS = 30;
// #132 public service S9 (spec D9): { platform: 'tiktok' } — the owner's TikTok
// row's preset caption (editable in the composer). Links aren't clickable on
// TikTok either, so they go as on Instagram; TikTok's limit is 2,200 UTF-16
// units (= JS string length). No hashtag cap. Facebook/Instagram unchanged.
export const TIKTOK_CAPTION_MAX = 2200;

const YT_LINE = /(youtube\.com|youtu\.be)|\bsubscribe\b/i;
const SHORTS_TAG = /(^|\s)#shorts\b/gi;

const clean = (s) => String(s ?? '').replace(/\r\n?/g, '\n');
const WEB_LINK = /\b(?:https?:\/\/|www\.)[^\s]+/gi;
const HASHTAG = /#[\p{L}\p{N}_]+/gu;

function stripLinks(line) {
  if (!WEB_LINK.test(line)) return line;
  WEB_LINK.lastIndex = 0;
  const out = line.replace(WEB_LINK, '').replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+([.,;!?])/g, '$1').trim();
  // "Read the guide:" with its link gone says nothing — drop it
  return /^[\s\p{P}]*$/u.test(out) || /:\s*$/.test(out) ? null : out;
}

function capHashtags(text, max) {
  let n = 0;
  return text.replace(HASHTAG, (tag) => (++n <= max ? tag : '')).replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+$/gm, '');
}

function cutAt(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const nl = cut.lastIndexOf('\n');
  return (nl > max / 2 ? cut.slice(0, nl) : cut).trim();
}

export function buildCaption({ title = '', description = '', caption = '' } = {}, { platform = 'facebook' } = {}) {
  const ig = platform === 'instagram';
  const tt = platform === 'tiktok';
  const t = clean(title).trim();
  const body = clean(description || caption);
  const lines = [];
  for (const raw of body.split('\n')) {
    const line = raw.replace(SHORTS_TAG, '$1').replace(/[ \t]+$/g, '').replace(/^\s+$/, '');
    if (YT_LINE.test(line)) continue;
    if (t && line.trim() === t) continue; // the title goes on top, once
    if (/^#?\s*$/.test(line) && raw.trim() && /#shorts/i.test(raw)) continue; // a line that was only #shorts
    const kept = ig || tt ? stripLinks(line) : line;
    if (kept === null) continue;
    lines.push(kept.trim() === '' ? '' : tt ? kept.trimStart() : kept);
  }
  let text = [t, lines.join('\n')].filter((x) => x.trim()).join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
  if (tt) return cutAt(text, TIKTOK_CAPTION_MAX);
  if (!ig) return cutAt(text, CAPTION_MAX);
  text = capHashtags(text, IG_MAX_HASHTAGS).replace(/\n{3,}/g, '\n\n').trim();
  return cutAt(text, IG_CAPTION_MAX);
}
