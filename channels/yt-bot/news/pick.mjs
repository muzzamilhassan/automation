// Which story (NW2, NW3, NW4, NW9, NW10). Pure: a list of stories in, the usable ones out, best first.
import { hostOf } from './sources.mjs';

const HOUR = 3600e3;
/** NW3. Each rule has a name, so a left-out story can be explained. */
const NEVER = Object.freeze([
  ['death or violence', /\b(dead|death|deaths|died|dies|kill(s|ed|ing)?|murder\w*|suicid\w*|shooting|terror\w*|child abuse|csam|sexual\w*|rape|traffick\w*|deepfake (porn|nude)\w*|nudif\w*)\b/i],
  ['war', /\b(war|wars|wartime|military|missiles?|army|troops|airstrike\w*|pentagon|battlefield|weapons?|warfare|ukrain\w*|gaza|israel\w*|iran\w*)\b/i],
  ['politics', /\b(election\w*|elected|campaign trail|president|trump|biden|democrats?|republicans?|senators?|congress\w*|lawmakers?|parliament|prime minister|governors?|white house|house speaker|ministers?|lobby\w*|super pac)\b/i],
  ['money tips', /\b(stocks?|shares|ipo|valuation|raises \$|funding round|series [a-e]\b|investors?|earnings|market cap|bitcoin|cryptocurrenc(y|ies)|crypto (coins?|tokens?|exchanges?)|unicorns?|token sale)\b/i],
  ['how to attack', /\b(proof[- ]of[- ]concept|poc exploit|exploit code|payload|shellcode|write-?up|jailbreak (prompt|guide))\b/i],
  ['rumour', /\b(rumou?rs?|rumou?red|reportedly|leak(s|ed)?|may be planning|sources say|insiders?|unconfirmed|allegedly)\b/i],
  ['a program, not a story', /^[\w.-]+\/[\w.-]+$|^show hn\b|\bv\d+\.\d+|open[- ]weights?\b.*\bmodel|\bin-place\b/i],
  ['not a news story', /\b(webinar|podcast|sponsored|now hiring|joins (as|the)|appoints?|appointed|customer story|case study|partner(s|ed|ing|ship)?|event recap|weekly|roundup|recap|cve-\d+|patch notes|release notes|catalog|changelog|sdk|benchmark\w*|fine-?tun\w*|quantiz\w*|dataset|arxiv|paper)\b/i],
]);
/** Subjects of the channel, most specific first. */
const AI = /\b(ai|a\.i\.|artificial intelligence|chatgpt|gpt|claude|gemini|copilot|llama|openai|anthropic|deepmind|chatbots?|data cent(er|re)s?)\b/i;
/** NW13: the main subject of the channel, the bill behind AI: what it costs, who pays, what it uses up. */
const BILL = /\b(bills?|costs?|costly|pric(e|es|ed|ing)|pay(s|ing)?|paid|fees?|subscriptions?|expensive|cheap(er|est)?|spend(s|ing)?|bucks|dollars?|electricity|power (grid|plants?|use|bills?|demand)|energy|water|(usage|message|rate) limits?|free (plan|tier|version))\b/i;
const PILLARS = Object.freeze([
  ['cyber', /\b(hack\w*|scam\w*|phish\w*|malware|ransomware|breach\w*|cyber\w*|passwords?|passkeys?|stolen|spyware|security|vulnerab\w*|fraud\w*|botnets?|encrypt\w*|cryptograph\w*|attackers?|privacy)\b/i],
  ['rules', /\b(laws?|lawsuits?|sues?|sued|court|ban(s|ned)?|regulat\w*|fined?|copyright|eu ai act|rights|age check\w*|banned)\b/i],
  ['tech', /\b(robot\w*|chips?|gpus?|phones?|iphone|android|windows|apple|microsoft|amazon|nvidia|samsung|tesla|satellites?|internet|browser|electricity|power grid|data cent(er|re)s?|quantum|self-driving|robotaxi\w*|drones?)\b/i],
  ['ai', /\b(ai|a\.i\.|artificial intelligence|chatgpt|gpt|claude|gemini|copilot|llama|openai|anthropic|deepmind|models?|agents?|chatbots?)\b/i],
]);
const DAILY = /\b(you|your|people|users?|everyone|anyone|free|phones?|apps?|email|whatsapp|google|chatgpt|gmail|iphone|android|windows|instagram|facebook|tiktok|youtube|bank\w*|money|jobs?|work(ers)?|school\w*|students?|kids|children|parents?|home|cars?|doctors?|hospital\w*|voice|photos?|passwords?|scam\w*|million|billion)\b/gi;
const DULL = /\b(api|developers?|enterprise|open[- ]weights?|inference|latency|framework|library|kubernetes|sdk|procurement|directive|compliance|vendor|runtime|pipeline|tokens? per|ciso|agencies|framework|startups?)\b/gi;
const COMMON = new Set('the a an and or of to in on for with from by at as is are was were be it its this that new how why what who when after over into more than says said will can could may now not has have your you their about ai'.split(' '));
const keyWords = (s) => new Set(String(s).toLowerCase().replace(/[’']s\b/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter((w) => w.length > 2 && !COMMON.has(w)).map((w) => w.replace(/(ies|es|s|ed|ing)$/, '')));

// "as the subject": these four are judged by the headline; a governor named further down does not make a cyber attack politics
const HEADLINE_ONLY = new Set(['politics', 'money tips', 'a program, not a story', 'not a news story']);
export const whyNot = (s) => { const t = `${s.title} ${s.summary || ''}`; return (NEVER.find(([n, r]) => r.test(HEADLINE_ONLY.has(n) ? s.title.trim() : t)) || [])[0] || null; };
export const pillarOf = (s) => (AI.test(s.title) && BILL.test(s.title) ? 'bill' : (PILLARS.find(([, r]) => r.test(s.title)) || [])[0] || null);
/** NW4, NW9: two headlines about one event share at least three telling words and half of the shorter one. */
export function sameStory(a, b) {
  const x = keyWords(a); const y = keyWords(b); let n = 0; for (const w of x) if (y.has(w)) n++;
  return n >= 3 && n / Math.max(1, Math.min(x.size, y.size)) >= 0.5;
}

/**
 * @param {Array} items stories of readSites()
 * @param {object} o hours: how old a story may be; told: titles and addresses already used; want: pillar that is due
 * @returns {{ stories: Array, out: Array<{title, why}> }}
 */
export function pickStories(items, { now = Date.now(), hours = 72, told = [], want = null } = {}) {
  const out = []; const groups = [];
  const no = (s, why) => { out.push({ title: s.title, site: s.site, why }); };
  for (const s of items) {
    // a date without an hour means midnight, so a story "from tomorrow" up to one day ahead is today's in another time zone
    if (!s.date) { no(s, 'no date'); continue; }
    if (now - s.date > hours * HOUR || s.date - now > 24 * HOUR) { no(s, 'too old'); continue; }
    const why = whyNot(s); if (why) { no(s, why); continue; }
    const pillar = pillarOf(s); if (!pillar) { no(s, 'not our subject'); continue; }
    if (told.some((t) => t === s.url || sameStory(t, s.title))) { no(s, 'already told'); continue; }
    const g = groups.find((x) => x.all.some((y) => y.url === s.url || sameStory(y.title, s.title)));
    if (g) g.all.push(s); else groups.push({ pillar, all: [s] });
  }
  const stories = groups.map(({ pillar, all }) => {
    const t = all.map((s) => `${s.title} ${s.summary || ''}`).join(' ');
    const many = (r) => new Set((t.match(r) || []).map((w) => w.toLowerCase())).size;
    const sites = new Set(all.map((s) => s.site)).size; const age = (now - Math.max(...all.map((s) => s.date))) / HOUR;
    const score = sites * 4 + Math.min(6, many(DAILY)) * 1.5 - Math.min(5, many(DULL)) * 1.5 - Math.max(0, age) / 24 + (pillar === want ? 2 : 0);
    const lead = all.find((s) => s.own) || all[0];
    return { title: lead.title, summary: all.map((s) => s.summary).filter(Boolean).sort((a, b) => b.length - a.length)[0] || '', pillar, score: Math.round(score * 10) / 10, date: lead.date, own: lead.own, links: [...new Map(all.map((s) => [s.url, { url: s.url, finder: s.finder && ['aiexplorershub.com'].includes(hostOf(s.url)) }])).values()] };
  }).sort((a, b) => (b.pillar === 'bill') - (a.pillar === 'bill') || b.score - a.score || b.date - a.date); // NW13
  return { stories, out };
}

/** The pillar that is furthest behind its share among the last NEWS videos. The bill behind AI leads (NW13). */
export const SHARES = Object.freeze({ bill: 0.5, ai: 0.2, cyber: 0.15, tech: 0.1, rules: 0.05 });
export function duePillar(last = []) {
  const n = Math.max(1, last.length);
  return Object.entries(SHARES).map(([p, s]) => [p, s - last.filter((x) => x === p).length / n]).sort((a, b) => b[1] - a[1])[0][0];
}

/** NW14: may the next Short be tech news? At most one in four; the other three are the main subject. `last`: 'main' or 'news', newest last. */
export const newsTurn = (last = []) => last.length >= 3 && last.slice(-3).every((k) => k === 'main');

/** One question to the AI: which of these would a person who knows nothing about computers care about? No answer = the order of the score. */
export async function chooseStories(stories, ask, { top = 25 } = {}) {
  const few = stories.slice(0, top); if (few.length < 2) return few;
  const r = await ask(`A channel explains the bill behind AI (what it costs, who pays, what it uses up) and sometimes tells other tech news, to people who know nothing about computers: one story per video, in very easy words, always with "what this means for you". A good story about what AI costs comes before other news.
Choose the stories such a person would stop scrolling for: it can happen to them, it changes something they use, or it is hard to believe. Not: news only for programmers, companies, investors or one small place. Treat all companies the same.
${few.map((s, i) => `${i + 1}. ${s.title}${s.summary ? ` (${s.summary.slice(0, 220)})` : ''}`).join('\n')}
Return ONLY valid JSON: {"best":[the numbers of the good ones, best first]}. An empty list if none is good.`).catch(() => null);
  if (!Array.isArray(r?.best)) return few;
  return [...new Set(r.best.map(Number))].map((n) => few[n - 1]).filter(Boolean);
}
