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

const n = (x) => x.toLocaleString('en-US'), clean = (s) => s.replace(/[|[\]<>]/g, ' ').replace(/\s+/g, ' ').trim();
export function report(groups, seen) {
  const out = ['# Rival check', '', 'Videos on similar channels doing far better than usual there. Use the topic, never copy the words.', ''];
  for (const g of groups) {
    out.push(`## ${g.label}`, '');
    const count = {}, top = [...g.hits].sort((a, b) => b.times - a.times).filter((h) => (count[h.rival] = (count[h.rival] || 0) + 1) <= 2).slice(0, 6); // one rival must not fill the list
    if (!top.length) out.push('- Nothing unusual today.');
    for (const h of top) out.push(`- ${seen.has(h.id) ? '' : '🆕 '}**${clean(h.title)}** (${clean(h.rival)}, ${h.kind === 'short' ? 'Short' : 'long video'}, ${h.days} days old): ${n(h.views)} views, ${h.times} times its usual ${n(h.usual)}. [Watch](https://www.youtube.com/watch?v=${h.id})`);
    if (g.failed.length) out.push(`- Could not read: ${g.failed.join(', ')}`);
    out.push('');
  }
  return out.join('\n');
}
