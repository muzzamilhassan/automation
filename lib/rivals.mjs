// Finds videos on similar channels that do far better than usual there. Pure functions, no network.
export const seconds = (iso) => { const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso || ''); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0; };
export const RULES = { days: 14, times: 3, views: 5000, compare: 5, shortSecs: 180 };
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// videos: { id, title, views, secs, at (ms) }
export function breakouts(videos, now = Date.now(), r = RULES) {
  const out = [];
  const real = videos.filter((v) => v.secs > 0); // live streams and premieres have no length yet
  for (const kind of ['short', 'long']) {
    const same = real.filter((v) => (v.secs <= r.shortSecs) === (kind === 'short'));
    for (const v of same) {
      const others = same.filter((o) => o !== v), days = (now - v.at) / 864e5;
      if (others.length < r.compare || days > r.days || v.views < r.views) continue;
      const usual = Math.round(median(others.map((o) => o.views))), times = v.views / Math.max(1, usual);
      if (times >= r.times) out.push({ ...v, kind, usual, times: Math.round(times * 10) / 10, days: Math.max(0, Math.floor(days)) });
    }
  }
  return out.sort((a, b) => b.times - a.times);
}

// The YouTube-wide search (spec RC7–RC11). A tiny channel's one lucky video looks like "1,000 times", so the usual counts as
// at least `floor`; a video with almost no likes for its views was probably shown as a paid ad.
export const WIDE = { days: 30, views: 10000, times: 3, floor: 1000, compare: 5, likes: 0.002, max: 5, look: 20 };
const LATIN = /^[\p{Script=Latin}\p{N}\p{P}\p{S}\p{M}\s\p{Extended_Pictographic}\u200d\ufe0f]*$/u;
/** Which found videos are worth comparing. v: { id, title, views, likes|null, secs, at, cid, lang } */
export function worthLooking(videos, { title, lang, not = '' }, now = Date.now(), r = WIDE) {
  const about = new RegExp(title, 'iu'), off = not ? new RegExp(not, 'iu') : null, done = new Set();
  // hashtags do not make a topic: the words before them must say one (3 words or more, and no more than 3 tags)
  const said = (t) => t.replace(/#[^\s#]+/g, ' '), topic = (t) => (t.match(/#[^\s#]+/g) || []).length <= 3 && said(t).split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)).length >= 3 && about.test(said(t)) && !off?.test(t);
  return videos.filter((v) => v.secs > 0 && v.views >= r.views && (now - v.at) / 864e5 <= r.days && topic(v.title)
    && (lang !== 'en' || (LATIN.test(v.title) && (!v.lang || /^en/i.test(v.lang))))
    && (v.likes == null || v.likes / v.views >= r.likes) && !done.has(v.id) && done.add(v.id))
    .sort((a, b) => b.views - a.views).slice(0, r.look);
}
/** v against the channel's other videos ({ id, views, secs }) → the breakout or null. */
export function against(v, others, now = Date.now(), r = WIDE) {
  const short = v.secs <= RULES.shortSecs, same = others.filter((o) => o.id !== v.id && o.secs > 0 && (o.secs <= RULES.shortSecs) === short);
  if (same.length < r.compare) return null;
  const usual = Math.round(median(same.map((o) => o.views))), times = Math.round((v.views / Math.max(r.floor, usual)) * 10) / 10;
  return times >= r.times ? { ...v, kind: short ? 'short' : 'long', usual, times, days: Math.max(0, Math.floor((now - v.at) / 864e5)) } : null;
}
export function widest(hits, r = WIDE) {
  const from = new Set();
  return [...hits].sort((a, b) => b.times - a.times).filter((h) => !from.has(h.rival) && from.add(h.rival)).slice(0, r.max);
}

const n = (x) => x.toLocaleString('en-US'), clean = (s) => s.replace(/[|[\]<>]/g, ' ').replace(/\s+/g, ' ').trim();
const row = (h, seen) => `- ${seen.has(h.id) ? '' : '🆕 '}**${clean(h.title)}** (${clean(h.rival)}, ${h.kind === 'short' ? 'Short' : 'long video'}, ${h.days} days old): ${n(h.views)} views, ${h.times} times its usual ${n(h.usual)}. [Watch](https://www.youtube.com/watch?v=${h.id})`;
export function report(groups, seen) {
  const out = ['# Rival check', '', 'Videos on similar channels doing far better than usual there. Use the topic, never copy the words.', ''];
  for (const g of groups) {
    out.push(`## ${g.label}`, '');
    const count = {}, top = [...g.hits].sort((a, b) => b.times - a.times).filter((h) => (count[h.rival] = (count[h.rival] || 0) + 1) <= 2).slice(0, 6); // one rival must not fill the list
    if (!top.length) out.push('- Nothing unusual today.');
    for (const h of top) out.push(row(h, seen));
    if (g.failed.length) out.push(`- Could not read: ${g.failed.join(', ')}`);
    if (g.wide) {
      out.push('', '**From all of YouTube (last 30 days):**', '');
      const all = widest(g.wide.filter((h) => !top.some((t) => t.id === h.id)));
      out.push(...(all.length ? all.map((h) => row(h, seen)) : ['- Nothing unusual found.']));
      if (g.wideFailed) out.push(`- Searches that did not work: ${g.wideFailed}`);
    }
    out.push('');
  }
  return out.join('\n');
}
