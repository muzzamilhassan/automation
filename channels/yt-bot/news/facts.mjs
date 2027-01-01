// The facts of one story, word for word from the articles (NW5, NW6). Nothing is written here, only copied out.
import { sentences } from '../code/lib/fact-pack.mjs';
import { getPage, hostOf, mayRead, textOf, decode } from './sources.mjs';

const JUNK = /[{}<>|]|https?:|cookie|subscribe|sign up|newsletter|copyright|all rights|advertis|read more|click here|updated on|photo:|image:|getty/i;
const HUB = 'aiexplorershub.com';
const SOCIAL = /(^|\.)(x|twitter|facebook|linkedin|reddit|youtube|t|threads|instagram|github)\.(com|co|net)$/;

/** The readable sentences of an article page. */
export function articleText(html) {
  const body = String(html ?? '').replace(/<(script|style|noscript|svg|header|footer|nav|aside|form|figure|button)\b[\s\S]*?<\/\1>/gi, ' ');
  const main = (body.match(/<article[\s\S]*<\/article>/i) || body.match(/<main[\s\S]*<\/main>/i) || [body])[0];
  const paras = [...main.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => textOf(m[1])).filter((p) => p.length > 50);
  return [...new Set(paras)].join('\n');
}
/** The hub page names the reports it used. */
export const hubSources = (html) => [...((String(html).match(/<p class="eh-sources">[\s\S]*?<\/p>/) || [''])[0]).matchAll(/href="(https:[^"]+)"/g)].map((m) => decode(m[1]));

/** → { facts: [{ text, host }], sources: [{ url, host }], hosts } ; an empty list means the story is not used. */
export async function storyFacts(story, { max = 4, perSource = 14, log = () => {}, ...opts } = {}) {
  const urls = [];
  for (const l of story.links) {
    if (hostOf(l.url) !== HUB) { urls.push(l.url); continue; }
    if (await mayRead(l.url, opts)) urls.push(...hubSources(await getPage(l.url, opts)));
  }
  const facts = []; const sources = []; const hosts = new Set();
  for (const url of [...new Set(urls)]) {
    const host = hostOf(url); if (sources.length >= max || !host || hosts.has(host) || SOCIAL.test(host)) continue;
    if (!(await mayRead(url, opts))) { log(`[news] ${host} does not allow reading, left out`); continue; }
    const good = sentences(articleText(await getPage(url, opts))).filter((s) => s.length >= 40 && s.length <= 320 && /[.!?]["”’)]?$/.test(s) && !JUNK.test(s)).slice(0, perSource);
    if (good.length < 4) { log(`[news] ${host}: no readable article`); continue; }
    hosts.add(host); sources.push({ url, host }); facts.push(...good.map((text) => ({ text, host })));
  }
  return { facts, sources, hosts: [...hosts] };
}
