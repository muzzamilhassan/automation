// The seven websites the owner chose for Behind The AI Bill (docs/superpowers/specs/2027-01-01-ai-bill-news-niche.md NW1, NW6).
// Reads only public lists and pages, one request at a time per site, and never a page whose robots.txt says no.
const UA = 'Mozilla/5.0 (compatible; NewsReader/1.0)';
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', mdash: '-', ndash: '-', hellip: '...' };
export const decode = (s) => String(s ?? '').replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
export const textOf = (h) => decode(decode(String(h ?? '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ')).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
export const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const day = (s) => { const t = Date.parse(String(s ?? '').trim()); return Number.isFinite(t) ? t : null; };

/** One page as text, or null. Never throws. */
export async function getPage(url, { fetchImpl = fetch, ms = 30000 } = {}) {
  try { const r = await fetchImpl(url, { headers: { 'User-Agent': UA, Accept: 'text/html,application/xml,*/*' }, redirect: 'follow', signal: AbortSignal.timeout(ms) }); return r.ok ? await r.text() : null; } catch { return null; }
}

/** robots.txt for "everybody": the longest matching rule wins. No file = allowed. */
export function robotsAllow(txt, pathname) {
  const groups = []; let g = null; let rules = false;
  for (const raw of String(txt ?? '').split(/\r?\n/)) {
    const m = raw.replace(/#.*/, '').match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i); if (!m) continue;
    const k = m[1].toLowerCase();
    if (k === 'user-agent') { if (!g || rules) { g = { who: [], rules: [] }; groups.push(g); rules = false; } g.who.push(m[2].toLowerCase()); } else if (g) { rules = true; if (m[2]) g.rules.push([k === 'allow', m[2]]); }
  }
  const hit = groups.filter((x) => x.who.includes('*')).flatMap((x) => x.rules)
    .filter(([, p]) => new RegExp(`^${p.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$(?!$)/g, '\\$')}`).test(pathname))
    .sort((a, b) => b[1].length - a[1].length || Number(b[0]) - Number(a[0]))[0];
  return hit ? hit[0] : true;
}
const ROBOTS = new Map();
export async function mayRead(url, opts = {}) {
  const u = new URL(url); const cache = opts.robots || ROBOTS;
  if (!cache.has(u.origin)) cache.set(u.origin, await getPage(`${u.origin}/robots.txt`, { ...opts, ms: 15000 }));
  return robotsAllow(cache.get(u.origin), u.pathname + u.search);
}

const feed = (xml) => [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, x]) => {
  const tag = (n) => textOf((x.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`)) || [])[1]);
  return { title: tag('title'), url: tag('link'), date: day(tag('pubDate')), summary: tag('description').slice(0, 600) };
});
const cyberstack = (html) => [...String(html).matchAll(/<article class="ds-item"[\s\S]*?<\/article>/g)].map(([x]) => {
  const a = x.match(/<h3><a href="([^"]+)"[^>]*>([\s\S]*?)<\/a><\/h3>/) || [];
  return { title: textOf(a[2]), url: decode(a[1]), date: day((x.match(/<time datetime="([^"]+)"/) || [])[1]), summary: textOf((x.match(/<\/h3><p>([\s\S]*?)<\/p>/) || [])[1]), kind: textOf((x.match(/class="ds-tag">([^<]*)/) || [])[1]) };
});
const MONTHS = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\.? \\d{1,2}, \\d{4}';
/** A list of cards without a feed: every link to a post with its own title and the nearest date. */
const cards = (link, base) => (html) => {
  const t = String(html); const out = new Map();
  for (const m of t.matchAll(link)) {
    const url = new URL(decode(m[1]), base).href; const title = textOf(m[2]);
    if (title.length < 12 || out.get(url)?.date) continue;
    const near = [...t.slice(Math.max(0, m.index - 500), m.index).matchAll(new RegExp(MONTHS, 'g'))].at(-1)?.[0] ?? (t.slice(m.index, m.index + m[0].length + 400).match(new RegExp(MONTHS)) || [])[0];
    out.set(url, { title, url, date: day(near), summary: textOf((t.slice(m.index, m.index + 900).match(/<p[^>]*>([\s\S]*?)<\/p>/) || [])[1]).slice(0, 600) });
  }
  return [...out.values()];
};

// finder: links to other publishers' articles. own: the company's own news, so the video says "X says".
export const SITES = Object.freeze([
  { id: 'aiexplorershub', url: 'https://aiexplorershub.com/rss.xml', finder: true, read: feed },
  { id: 'cyberstack', url: 'https://cyberstack.org/dailystack', finder: true, read: cyberstack },
  { id: 'openai', url: 'https://openai.com/news/rss.xml', own: 'OpenAI', read: feed },
  { id: 'huggingface', url: 'https://huggingface.co/blog/feed.xml', own: 'Hugging Face', read: feed },
  { id: 'deepmind', url: 'https://deepmind.google/blog/rss.xml', own: 'Google', read: feed },
  { id: 'anthropic', url: 'https://www.anthropic.com/news', own: 'Anthropic', read: cards(/<a[^>]+href="(\/news\/[a-z0-9-]+)"[^>]*>\s*(<h\d[\s\S]*?<\/h\d>)/g, 'https://www.anthropic.com') },
  { id: 'meta', url: 'https://ai.meta.com/blog/', own: 'Meta', read: cards(/<a[^>]+href="(https:\/\/ai\.meta\.com\/blog\/[^"?]+)"[^>]*>([\s\S]*?)<\/a>/g, 'https://ai.meta.com') },
]);

/** NW1: every story of the seven sites. → { items, sites: { id: number of stories, or 'no answer' } } */
export async function readSites({ sites = SITES, ...opts } = {}) {
  const report = {};
  const lists = await Promise.all(sites.map(async (s) => {
    try {
      if (!(await mayRead(s.url, opts))) { report[s.id] = 'may not be read'; return []; }
      const t = await getPage(s.url, opts); if (t === null) { report[s.id] = 'no answer'; return []; }
      const items = s.read(t).filter((x) => x.title && /^https:/.test(x.url)).map((x) => ({ ...x, site: s.id, finder: !!s.finder, own: s.own || null }));
      report[s.id] = items.length; return items;
    } catch (e) { report[s.id] = `not understood (${String(e?.message || e).slice(0, 60)})`; return []; }
  }));
  return { items: lists.flat(), sites: report };
}
