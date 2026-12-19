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
export const CAPTION_MAX = 2000;

const YT_LINE = /(youtube\.com|youtu\.be)|\bsubscribe\b/i;
const SHORTS_TAG = /(^|\s)#shorts\b/gi;

const clean = (s) => String(s ?? '').replace(/\r\n?/g, '\n');

export function buildCaption({ title = '', description = '', caption = '' } = {}) {
  const t = clean(title).trim();
  const body = clean(description || caption);
  const lines = [];
  for (const raw of body.split('\n')) {
    const line = raw.replace(SHORTS_TAG, '$1').replace(/[ \t]+$/g, '').replace(/^\s+$/, '');
    if (YT_LINE.test(line)) continue;
    if (t && line.trim() === t) continue; // the title goes on top, once
    if (/^#?\s*$/.test(line) && raw.trim() && /#shorts/i.test(raw)) continue; // a line that was only #shorts
    lines.push(line.trim() === '' ? '' : line);
  }
  const text = [t, lines.join('\n')].filter((x) => x.trim()).join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
  if (text.length <= CAPTION_MAX) return text;
  const cut = text.slice(0, CAPTION_MAX);
  const nl = cut.lastIndexOf('\n');
  return (nl > CAPTION_MAX / 2 ? cut.slice(0, nl) : cut).trim();
}
