// How alike are a channel's videos? Report only: nothing here blocks or changes a video (owner plan 29 Dec 2026, step 1).
// Spec: docs/superpowers/specs/2026-12-29-variety-check.md
const words = (s) => String(s || '').toLowerCase().replace(/[’']/g, '').match(/[\p{L}\p{N}]+/gu) || [];

/** The pattern of a title, whatever the subject: "How Silent Habits Grow Wealth" -> "how". */
export function titleShape(title) {
  const t = String(title || '').split('|')[0].trim();
  if (/^the .*\b(hidden|silent|quiet|secret)\b/i.test(t)) return 'the hidden/silent …';
  const m = t.match(/^(how|why|when|what|who|can|do|does|is|are)\b/i);
  if (m) return `${m[1].toLowerCase()} …`;
  if (/^\d|^the (two|three|four|five|six|seven|eight|nine|ten)\b/i.test(t)) return 'number list';
  if (/\?\s*$/.test(t)) return 'question';
  return 'other';
}
export function openingShape(text) {
  const t = String(text || '').trim();
  if (/^(before (dawn|sunrise)|at (dawn|midnight)|late (at night|one night))/i.test(t)) return 'time of day';
  if (/^(imagine|picture)\b/i.test(t)) return 'imagine';
  if (/^(in|on|by) ([a-z]+ )?(\d{1,2},? )?\d{4}\b/i.test(t)) return 'in a year';
  if (/^[^.?!]{1,160}\?/.test(t)) return 'question';
  return 'other';
}
export function endingShape(text) {
  const t = String(text || '').slice(-260);
  return /subscribe|hit the bell|notifications/i.test(t) ? 'asks to subscribe' : /\?\s*$/.test(t) ? 'question' : 'other';
}
const grams = (text) => { const w = words(text); return new Set(w.slice(0, -4).map((_, i) => w.slice(i, i + 5).join(' '))); };

/** Compare one video with the ones before it. Videos: { title, text }, newest first in `before`. */
export function compareVideo(video, before, { last = 10 } = {}) {
  const old = before.slice(0, last);
  if (old.length < 3) return [];
  const out = [];
  const check = (name, fn, value, limit) => {
    const mine = fn(value(video));
    if (mine === 'other') return;
    const same = old.filter((o) => fn(value(o)) === mine).length;
    if (same >= 2 && same / old.length >= limit) out.push({ sign: name, pattern: mine, same, of: old.length });
  };
  check('title', titleShape, (v) => v.title, 0.3);
  check('opening', openingShape, (v) => v.text, 0.2);
  check('ending', endingShape, (v) => v.text, 0.6);
  const mine = grams(video.text);
  if (mine.size) {
    const top = old.map((o) => { const g = grams(o.text); let n = 0; for (const x of mine) if (g.has(x)) n++; return { title: o.title, share: n / mine.size }; }).sort((a, b) => b.share - a.share)[0];
    if (top.share > 0.08) out.push({ sign: 'wording', pattern: `${Math.round(top.share * 100)}% the same as "${top.title}"`, same: 1, of: old.length });
  }
  return out;
}

/** Description lines and hashtag lines that come back in most of the recent uploads. */
export function repeatedLines(descriptions, share = 0.5) {
  const n = new Map();
  for (const d of descriptions) for (const l of new Set(String(d || '').split('\n').map((x) => x.trim()).filter((x) => x.length > 15))) n.set(l, (n.get(l) || 0) + 1);
  return [...n].filter(([, c]) => c >= 3 && c / descriptions.length >= share).map(([line, count]) => ({ line, count, of: descriptions.length }));
}
