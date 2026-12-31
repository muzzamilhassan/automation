// What the finished scripts of every channel look like for the admin panel (docs/superpowers/specs/2027-01-01-calendar-ready.md).
// The panel is deployed from studio/ alone and cannot read the script files, so scripts/script-stock.mjs writes this as JSON.
import fs from 'node:fs';
import path from 'node:path';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';
import { ownShortsLook, savedTemplateId } from './speech-lane.mjs';
import { isSpeechTemplate } from './speech-reel.mjs';
import { isQuietTemplate } from './quiet-plan.mjs';
import { isSimpleTemplate } from './simple-plan.mjs';
import { isPageTemplate } from './page-plan.mjs';
import { isCompassTemplate } from './compass-plan.mjs';
import { isUrduTemplate, spoken } from './urdu-script.mjs';
import { fromResearch } from './topic-pick.mjs';
import { QUIET_BANK } from './quiet-bank.mjs';
import { QUIET_SHORTS, QUIET_SHORTS_UNTIL } from './quiet-short-bank.mjs';
import { SPEECH_BANK, BANK_UNTIL } from './speech-bank.mjs';
import { PAGE_LONG_BANK } from './page-long-bank.mjs';
import { PAGE_SHORTS } from './page-short-bank.mjs';
import { URDU_BANK } from './urdu-bank.mjs';
import { URDU_SHORTS } from './urdu-short-bank.mjs';
import { SIMPLE_LONG_BANK } from '../channels/yt-bot/scripts/long.mjs';
import { SIMPLE_SHORTS, SIMPLE_SHORTS_UNTIL } from '../channels/yt-bot/scripts/shorts.mjs';
import { compassBank } from './compass-write.mjs';
import { compassShortBank } from './compass-short.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
export const STOCK_DIR = path.join(ROOT, 'yt-mcp', 'script-stock');
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));

const named = (url) => { const u = new URL(url); return `${u.hostname.replace(/^www\./, '')}: ${decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '').replace(/\.\w{2,4}$/, '').replace(/[_-]+/g, ' ')}`.replace(/: $/, ''); };
const link = (s) => (Array.isArray(s) ? { name: String(s[0]), url: s[1] || '' } : s?.url ? { name: s.name || s.title || named(s.url), url: s.url } : /^https?:/.test(s) ? { name: named(s), url: String(s) } : { name: String(s), url: '' });
const links = (b) => [].concat(b.links || b.sources || b.source || []).filter(Boolean).map(link);
const chapters = (b) => [{ title: '', text: b.intro }, ...b.chapters.map((c) => ({ title: c.title, text: c.text })), { title: '', text: b.outro }].filter((p) => p.text);
const lines = (list) => list.map((text) => ({ title: '', text: text.split(' | ')[0] })); // after " | ": what the picture search looks for

// match = how the maker knows that a title is used: 'start' lib/quiet-bank.mjs nextFinished, 'dup' lib/dup-gate.mjs findDup, 'name' lib/urdu-script.mjs nextUnused
const BANKS = {
  quiet: { list: async () => QUIET_BANK, parts: chapters, match: 'start' },
  page: { list: async () => PAGE_LONG_BANK, parts: chapters, match: 'start' },
  simple: { list: async () => SIMPLE_LONG_BANK, parts: chapters, match: 'start' },
  compass: { list: compassBank, parts: chapters, match: 'start' },
  urdu: { list: async () => URDU_BANK, parts: (b) => lines(b.scenes.map(spoken).filter(Boolean)), match: 'name', lang: 'ur' },
};
const SHORT_BANKS = {
  quiet: { list: async () => QUIET_SHORTS, parts: (b) => lines(b.lines), match: 'dup', until: QUIET_SHORTS_UNTIL },
  speech: { list: async () => SPEECH_BANK, parts: (b) => lines(b.lines), match: 'dup', until: BANK_UNTIL },
  page: { list: async () => PAGE_SHORTS, parts: (b) => lines(b.says), match: 'dup' },
  simple: { list: async () => SIMPLE_SHORTS, parts: (b) => lines(b.says), match: 'dup', until: SIMPLE_SHORTS_UNTIL },
  compass: { list: compassShortBank, parts: (b) => lines(b.says), match: 'dup' },
  urdu: { list: async () => URDU_SHORTS, parts: (b) => lines(b.scenes.map(spoken).filter(Boolean)), match: 'name', lang: 'ur' },
};
/** The look that writes the channel's long videos, or null (a look without finished scripts). */
export const longLook = (meta) => (isUrduTemplate(meta) ? 'urdu' : isQuietTemplate(meta) ? 'quiet' : isPageTemplate(meta) ? 'page' : isSimpleTemplate(meta) ? 'simple' : isCompassTemplate(meta) ? 'compass' : isSpeechTemplate(meta) ? 'speech' : null);

const day = (v) => (v == null ? undefined : new Date(typeof v === 'number' ? v : Date.parse(v)).toISOString());
async function lane(kind, bank) {
  if (!bank) return { items: [], texts: {} };
  const items = []; const texts = {};
  for (const [i, b] of (await bank.list()).entries()) {
    const id = `${kind}-${String(i + 1).padStart(2, '0')}`;
    if (b.published) continue;
    const until = [day(b.until), day(bank.until)].filter(Boolean).sort()[0];
    items.push({ id, title: b.title, ...(b.old ? { also: b.old } : {}), ...(b.from ? { from: day(b.from) } : {}), ...(until ? { until } : {}) });
    texts[id] = { title: b.title, lang: bank.lang || 'en', parts: bank.parts(b), sources: links(b) };
  }
  return { items, texts };
}

/**
 * mode of a lane: 'finished' (only finished scripts), 'then-ai' (finished ones first, then the AI writes on the day),
 * 'daily' (written on the day), 'research' (topic from YouTube on the day; the finished ones are spares), 'clips' (cut from the long video).
 */
export async function buildStock({ registry = readJson('yt-mcp/studio-channels.json'), cadence = readJson('yt-mcp/cadence.json'), templates = REGISTRY_META } = {}) {
  const channels = {}; const texts = {};
  for (const c of registry.channels) {
    const slug = c.slug; const template = c.kit?.templateId || savedTemplateId(slug); const meta = templates[template];
    const long = longLook(meta); const source = cadence[slug]?.shortsSource || c.kit?.shortsSource || 'generated';
    const short = ownShortsLook({ slug, shortsSource: source, templateId: template, registry: templates });
    const L = await lane('long', BANKS[long]); const S = await lane('short', SHORT_BANKS[short]);
    const longMode = long === 'urdu' ? 'finished' : fromResearch(slug, { env: {} }) ? 'research' : BANKS[long] ? 'then-ai' : 'daily';
    const shortMode = !short ? (source === 'clips' ? 'clips' : 'daily') : short === 'urdu' ? 'finished' : fromResearch(slug, { kind: 'short', env: {} }) ? 'research' : short === 'speech' ? 'daily' : 'then-ai';
    channels[slug] = {
      long: { mode: longMode, match: BANKS[long]?.match || 'dup', items: L.items },
      short: { mode: shortMode, match: SHORT_BANKS[short]?.match || 'dup', items: S.items },
    };
    texts[slug] = { ...L.texts, ...S.texts };
  }
  return { index: { note: 'Written by scripts/script-stock.mjs from the finished scripts. Do not edit.', channels }, texts };
}
/** The files as they should be: [[path, text], …]. */
export async function stockFiles(opts) {
  const { index, texts } = await buildStock(opts); const json = (o) => `${JSON.stringify(o, null, 1)}\n`;
  return [['index.json', json(index)], ...Object.entries(texts).map(([slug, t]) => [`${slug}.json`, json(t)])];
}
