// FACT PACK — sourced sentences a documentary script is allowed to use
// (docs/qa/facts-first-qa.md, owner 2026-11-25: "facts first").
//
// Every fact is one sentence copied WORD FOR WORD from a page we fetched, so a
// fact can never be invented here: Wikipedia (API) and news articles found with
// GDELT (both free, no key). Best-effort by contract: a source that fails is
// skipped, and an empty pack means "use no numbers and no names" — never "anything
// goes" (lib/claim-check.mjs decides). FACT_PACK_OFFLINE=1 = no network.

const UA = 'Mozilla/5.0 (compatible; QuarryFactPack/1.0)';
export const MAX_FACTS = 34;
const PER_SOURCE = 7;
export const STOP = new Set('the a an and or of to in on for with from by at as is are was were be been it its this that these those their they them we you your our he she his her not no but than then into over about how why what who when where which will would can could should may might more most very just one'.split(' '));

export const words = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9%$. ]+/g, ' ').split(/\s+/).map((w) => w.replace(/^[.]+|[.]+$/g, '')).filter((w) => w.length > 2 && !STOP.has(w));

/** Plain sentences (abbreviations and decimals kept whole). */
export function sentences(text) {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .replace(/\b(Mr|Mrs|Ms|Dr|St|vs|etc|e\.g|i\.e|U\.S|U\.K|Inc|Corp|Co|Ltd|No)\./g, (m) => m.replace(/\./g, '\u0001'))
    .split(/(?<=[.!?]["”’)]?)(?<!(?:^|[\s(“"])[A-Z]\.)\s+(?=["“‘(]?[A-Z0-9$])/)
    .map((s) => s.replace(/\u0001/g, '.').trim())
    .filter(Boolean);
}

/** HTML page → readable text of its paragraphs. */
export function pageText(html) {
  const body = String(html ?? '').replace(/<(script|style|noscript|svg|header|footer|nav|aside|form)[\s\S]*?<\/\1>/gi, ' ');
  const paras = [...body.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => m[1]);
  const decode = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&rsquo;|&lsquo;/g, "'").replace(/&ldquo;|&rdquo;/g, '"').replace(/&mdash;|&ndash;/g, '-').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&[a-z]+;/g, ' ');
  return paras.map(decode).map((p) => p.replace(/\s+/g, ' ').trim()).filter((p) => p.length > 60).join('\n');
}

const hasFigure = (s) => /\d/.test(s);
/** A speech theme ends with an instruction to the writer; its words ("someone", "living", "tonight") are not the subject. */
export const aboutOnly = (theme) => String(theme ?? '').replace(/\.\s*Speak to someone who is living it tonight\.?\s*$/i, '');

/**
 * F8 (2026-12-16): the episode's SUBJECT words, never the theme's instruction words. The theme is
 * wrapped in instructions ("Build today's documentary around the THEME of this proven viral video…"),
 * so the subject is: the quoted video title, else the topic the owner chose, else the niche of the
 * "most searched question in <niche>" theme, else (a plain theme) the theme itself.
 */
export function subjectWords(theme, niches = []) {
  const t = aboutOnly(theme);
  const quoted = t.match(/"([^"]{6,90})"/);
  if (quoted) return words(quoted[1]);
  const chose = t.match(/owner chose:\s*(.+?)\.\s/);
  if (chose) return words(chose[1]);
  const niche = t.match(/question in (.+?) right now/);
  if (niche) return words(niche[1]);
  if (/^(Build|The most searched)/.test(t) && Array.isArray(niches) && niches.length) return words(niches.join(' '));
  return words(t);
}

/** A word matches a set word exactly, or as a form of it ("respected" ~ "respect"), for words of 5+ letters. */
export const inSet = (w, set) => set.has(w) || (w.length >= 5 && [...set].some((q) => q.length >= 5 && (w.startsWith(q) || q.startsWith(w))));

/**
 * Usable fact sentences of one text, best first: about the topic, with a figure, readable aloud.
 * With `subject` (F8): a sentence must name a SUBJECT word (the episode's own title), or TWO different
 * words of the channel's `niche` — one broad niche word ("psychology") is the old bug again — and
 * also two distinct topic words or a figure. One search word plus any number no longer passes.
 * Without `subject`: as before.
 */
export function factSentences(text, topicWords, limit = PER_SOURCE, subject = null, niche = []) {
  const topic = new Set(topicWords);
  const subj = new Set(Array.isArray(subject) ? subject : []);
  const nich = new Set(Array.isArray(niche) ? niche : []);
  const readable = (s) => s.length >= 40 && s.length <= 280 && /[.!?]["”’)]?$/.test(s) && !/[{}<>|]|https?:|cookie|subscribe|sign up|newsletter|copyright|all rights/i.test(s);
  const scored = subj.size
    ? sentences(text).filter(readable).map((s, i) => {
      const ws = [...new Set(words(s))];
      const subjHits = ws.filter((w) => inSet(w, subj)).length;
      const nicheHits = ws.filter((w) => inSet(w, nich)).length;
      const topicHits = ws.filter((w) => inSet(w, topic) || inSet(w, subj) || inSet(w, nich)).length;
      const keep = (subjHits >= 1 || nicheHits >= 2) && (topicHits >= 2 || hasFigure(s));
      return { s, i, keep, score: subjHits * 3 + nicheHits * 2 + topicHits * 2 + (hasFigure(s) ? 1 : 0) };
    }).filter((x) => x.keep)
    : sentences(text).filter(readable).map((s, i) => ({ s, i, score: words(s).filter((w) => topic.has(w)).length * 2 + (hasFigure(s) ? 2 : 0) })).filter((x) => x.score >= 3);
  return scored
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.s);
}

/**
 * The page about the person a story is told about (quiet documentary, 2026-12-28): its sentences say "he" or "she",
 * so the subject rule above would drop nearly all of them. Who they were (the first six readable sentences), then the
 * ones about money or work, in the page's own order.
 */
const MONEY_LIFE = /\$|£|\b(debts?|owed|bankrupt\w*|creditors?|saved|savings|estate|fortune|wealth|invest\w*|stocks?|shares|donat\w*|worth|salary|wages|poor|paid|loans?|frugal\w*|spent|sold|bought|job|worked)\b/i;
export function personSentences(text, limit = 24) {
  const all = sentences(text).filter((s) => s.length >= 40 && s.length <= 280 && /[.!?]["”’)]?$/.test(s) && !/[{}<>|]|https?:|all rights/i.test(s)).map((s, i) => ({ s, i }));
  const money = all.slice(6).filter((x) => MONEY_LIFE.test(x.s)).sort((a, b) => (b.s.match(new RegExp(MONEY_LIFE, 'gi')).length + (/\d/.test(b.s) ? 1 : 0)) - (a.s.match(new RegExp(MONEY_LIFE, 'gi')).length + (/\d/.test(a.s) ? 1 : 0)) || a.i - b.i);
  const first = [...all.slice(0, 6), ...money].slice(0, limit);
  const rest = all.filter((x) => !first.includes(x)).slice(0, Math.max(0, limit - first.length));
  return [...first, ...rest].sort((a, b) => a.i - b.i).map((x) => x.s);
}

async function getText(fetchImpl, url, ms = 15000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetchImpl(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: ctl.signal });
    if (!r.ok) return null;
    return await r.text();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** One page by its exact title, or null. */
async function wikiPage(fetchImpl, title) {
  const page = await getText(fetchImpl, `https://en.wikipedia.org/w/api.php?format=json&action=query&prop=extracts&explaintext=1&redirects=1&titles=${encodeURIComponent(title)}`);
  try {
    const p = Object.values(JSON.parse(page).query.pages)[0];
    const text = String(p.extract || '').replace(/={2,}[^=\n]+={2,}/g, '\n');
    if (text.length > 400) return { url: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`, title: `${p.title} — Wikipedia`, text: text.slice(0, 60000) };
  } catch { /* skipped */ }
  return null;
}

async function wikipedia(fetchImpl, query, count = 2) {
  const api = 'https://en.wikipedia.org/w/api.php?format=json&action=query';
  const raw = await getText(fetchImpl, `${api}&list=search&srlimit=${count}&srsearch=${encodeURIComponent(query)}`);
  let titles = [];
  try { titles = JSON.parse(raw).query.search.map((x) => x.title).filter((t) => !/disambiguation|^List of/i.test(t)); } catch { return []; }
  const out = [];
  for (const title of titles) { const p = await wikiPage(fetchImpl, title); if (p) out.push(p); }
  return out;
}

async function news(fetchImpl, query, sleep, count = 3) {
  let list = await getText(fetchImpl, `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(`${query} sourcelang:english`)}&mode=artlist&format=json&maxrecords=12&sort=hybridrel&timespan=3m`, 20000);
  if (!list) { await sleep(8000); list = await getText(fetchImpl, `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(`${query} sourcelang:english`)}&mode=artlist&format=json&maxrecords=12&sort=hybridrel&timespan=3m`, 20000); } // busy: one more try
  await sleep(6000); // GDELT asks for at most one request every 5 seconds
  let arts = [];
  try { arts = JSON.parse(list).articles || []; } catch { return []; }
  const seen = new Set();
  const out = [];
  for (const a of arts) {
    if (out.length >= count) break;
    if (!/^https?:\/\//.test(a?.url || '') || seen.has(a.domain)) continue;
    seen.add(a.domain);
    const text = pageText(await getText(fetchImpl, a.url));
    if (text.length > 800) out.push({ url: a.url, title: String(a.title || a.domain).slice(0, 160), text: text.slice(0, 30000), date: String(a.seendate || '').slice(0, 8) });
  }
  return out;
}

/** Search phrases from a theme when the AI gave none. */
export function fallbackQueries(theme, niches = []) {
  const quoted = [...String(theme ?? '').matchAll(/"([^"]{6,90})"/g)].map((m) => m[1]);
  const base = quoted[0] || aboutOnly(theme);
  return [...new Set([words(base).slice(0, 5).join(' '), ...(Array.isArray(niches) ? niches.slice(0, 2) : [])].map((q) => String(q).trim()).filter(Boolean))];
}

/**
 * @returns {Promise<{ sources: Array<{url,title}>, facts: Array<{n,text,source}>, corpus: string }>}
 *   facts[].source = index into sources; corpus = all fetched text (name checks)
 */
export async function buildFactPack({ theme, queries = [], niches = [], fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), log = () => {}, env = process.env, person = null, mentions = null, onlyPages = null } = {}) {
  const empty = { sources: [], facts: [], corpus: '' };
  if (String(env?.FACT_PACK_OFFLINE || '') === '1') return empty;
  const qs = (Array.isArray(queries) && queries.length ? queries : fallbackQueries(theme, niches)).map((q) => String(q).slice(0, 80)).slice(0, 5);
  const topic = [...new Set(words([aboutOnly(theme), ...qs].join(' ')))];
  // F8: every kept fact names the episode's subject (see subjectWords), or two words of the channel's
  // own niche. Niche words count only at 4+ letters, so "old" (old money) never lets "the Old Vic" in.
  const subject = subjectWords(theme, niches);
  const nicheWords = [...new Set(words((Array.isArray(niches) ? niches : []).join(' ')).filter((w) => w.length >= 4))];
  const pages = [];
  if (onlyPages) { // a fixed list of page titles (speeches): no search at all; a busy answer is asked for twice more
    for (const t of onlyPages) { let p = null; for (const wait of [0, 4000, 12000]) { if (wait) await sleep(wait); p = await wikiPage(fetchImpl, t); if (p) break; } if (p) pages.push(p); await sleep(400); }
  } else {
    for (const q of qs) pages.push(...await wikipedia(fetchImpl, q));
    for (const q of qs.slice(0, 2)) pages.push(...await news(fetchImpl, q, sleep));
  }
  // a true story (2026-12-28) keeps only the pages that name its person in full: never another Ronald
  const byUrl = [...new Map(pages.map((p) => [p.url, p])).values()].filter((p) => !mentions || `${p.title}\n${p.text}`.toLowerCase().includes(String(mentions).toLowerCase()));
  const sources = [];
  const facts = [];
  const used = new Set();
  for (const p of byUrl) {
    if (facts.length >= MAX_FACTS) break;
    const own = person && p.title.toLowerCase().startsWith(String(person).toLowerCase());
    const picked = (own ? personSentences(p.text) : factSentences(p.text, topic, undefined, subject, nicheWords)).filter((s) => !used.has(s.toLowerCase())).slice(0, MAX_FACTS - facts.length);
    if (!picked.length) continue;
    sources.push({ url: p.url, title: p.title });
    for (const s of picked) {
      used.add(s.toLowerCase());
      facts.push({ n: facts.length + 1, text: s, source: sources.length - 1 });
    }
  }
  log(`[facts] ${facts.length} facts from ${sources.length} source(s) (${byUrl.length} page(s) read; queries: ${qs.join(' | ')})`);
  return { sources, facts, corpus: byUrl.map((p) => `${p.title}\n${p.text}`).join('\n') };
}

/** The prompt block that goes after the script instructions. */
export function factPromptSection(pack) {
  const rules = [
    'FACT RULES (a checker rejects every violation):',
    // F9 (2026-12-16): the facts are a menu, not a checklist — off-topic ones pulled whole videos off their subject
    "- Use a FACT only if it is about this episode's subject. Skip every other FACT: an unrelated fact is worse than none, so never bend the story to fit one in.",
    '- Write NO digit, percentage, money amount, year, statistic or quantity unless it is in a FACT below. Write numbers as DIGITS, exactly as the FACT writes them (never spelled out, never rounded).',
    '- After a sentence that uses a fact, put its marker, like [F3]. Two facts: [F3][F7].',
    '- Name a company, person, product, study or place ONLY if it appears in the FACTS. No invented people, families, apps or companies.',
    '- No quotation marks around words someone said, unless that exact quote is in a FACT.',
    '- No predictions and no advice to buy, sell or invest. Never promise results.',
    '- The title follows the same rules (no marker needed in the title).',
    '- You may explain ideas, causes and consequences in your own words without numbers. For a made-up example start the sentence with "Imagine".',
  ];
  if (!pack?.facts?.length) return `\n\n${[...rules, 'FACTS: none were found. Use no numbers and no names at all.'].join('\n')}`;
  return `\n\n${rules.join('\n')}\nFACTS:\n${pack.facts.map((f) => `[F${f.n}] ${f.text}`).join('\n')}`;
}
