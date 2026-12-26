// Clean photos for a thumbnail (docs/superpowers/specs/2026-12-26-thumbnail-and-opening-match.md TH5): a video whose every
// frame carries its own words (the editorial decks) must not lend a frame to the title. Template DATA switches it on:
// thumb_design.photo = 'stock'. Any failure returns what was found; with none the caller keeps today's frame.
import path from 'node:path';

const STOP = new Set('a an and are as at be beats behind but by can do does for from get gets gives had has have hidden hits hit how in into is it its keep keeps let made make makes matter matters more most never no nobody not of off on or our out over preserve preserves really rules rule secures secret should so still than that the their them they this those threaten threatens to true turned turns under up was what when where which who why will with without you your boost boosts break breaks'.split(' '));
export const THUMB_PHOTO_AVOID = Object.freeze(['text', 'sign', 'letters', 'words', 'logo', 'illustration', 'template', 'screenshot', 'crypto', 'cryptocurrency', 'bitcoin', 'bikini', 'lingerie', 'gun', 'blood', 'food', 'vegetable', 'vegetables', 'fruit', 'buffet', 'snack', 'potato', 'scrabble', 'tiles', 'alphabet', 'letter', 'dice', 'passport', 'mastercard', 'visa', 'paypal', 'parking']);
// A photo search cannot find a named person: it finds something else (Buffett → a vegetable buffet). The name stays in the title only.
const NAMES = new Set('warren buffett buffet charlie munger benjamin graham peter lynch ray dalio jack bogle john templeton george soros legend legends openai chatgpt nvidia google microsoft amazon apple meta tesla anthropic deepseek intel amd oracle musk altman'.split(' '));
// Subjects whose plain words find the wrong thing (AI chip → potato chips). Several searches each, so two videos on one
// subject do not get the same photo: the title picks where to start.
const SUBJECTS = [
  [/\blayoffs?\b|\blaid off\b|\bfired\b/i, ['employee carrying box leaving office', 'empty office desks', 'person packing office desk']],
  [/\b(ai|computer|gpu|memory|nvidia)\b.*\bchips?\b|\bchips?\b.*\b(shortage|war|maker)|\bgpus?\b|\bsemiconductors?\b|\bnvidia\b/i, ['computer processor macro', 'circuit board macro', 'microchip closeup']],
  [/\b(electricity|energy|power) (bills?|grid|plants?|demand|costs?)\b|\belectricity\b/i, ['power lines sunset', 'electricity pylon', 'electrical substation']],
  [/\bdata cent(er|re)s?\b|\bai infrastructure\b|\bservers?\b|\b(openai|chatgpt|anthropic|deepseek)\b/i, ['data center servers', 'data center corridor', 'network cables server']],
  [/\bai\b.*\b(jobs?|workers?)\b|\b(jobs?|workers?)\b.*\bai\b/i, ['robot arm factory', 'office worker computer night', 'empty office desks']],
];
function subjectSearches(title) {
  const found = SUBJECTS.find(([re]) => re.test(title))?.[1];
  if (!found) return [];
  const start = [...title].reduce((n, c) => n + c.codePointAt(0), 0) % found.length;
  return [...found.slice(start), ...found.slice(0, start)];
}
// A title that accuses (fake, scam, fraud…) must never sit on a real company's app, screen, shop or building.
const ACCUSES = /\b(fake|scam|fraud|ponzi|swindle|steal|stole|theft|cheat|lie[sd]?|lying|rigged|illegal|collapse|bankrupt)/i;
const ACCUSED_SEARCHES = ['worried man at desk at night', 'stressed person dark office', 'person thinking window night'];
const ACCUSED_AVOID = ['app', 'apps', 'phone', 'smartphone', 'iphone', 'screen', 'website', 'laptop', 'store', 'bank', 'building', 'brand'];

/** Searches, most specific first: the title's own subject words, the same with the channel's theme, then the niche. */
export function thumbPhotoQueries(title, { theme = '', niches = [] } = {}) {
  if (ACCUSES.test(String(title || ''))) return [...ACCUSED_SEARCHES];
  const words = [...new Set(String(title || '').toLowerCase().replace(/['’]s\b/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !STOP.has(w) && !NAMES.has(w)))];
  const t = String(theme || '').toLowerCase().trim();
  const list = [...subjectSearches(String(title || '')), words.slice(0, 4).join(' '), [...words.slice(0, 2), t].join(' '), ...niches.map((n) => String(n || '')).filter((n) => !n.toLowerCase().split(' ').some((w) => NAMES.has(w))), t];
  return [...new Set(list.map((q) => q.replace(/\s+/g, ' ').trim()).filter(Boolean))];
}

/** Up to n different landscape photos in dir. fetchers: fetchPhoto-shaped functions, tried in order. → [paths] */
export async function fetchThumbPhotos({ title, kit = {}, dir, n = 1, fetchers = [] }) {
  const used = new Set(), out = [];
  const avoid = ACCUSES.test(String(title || '')) ? [...THUMB_PHOTO_AVOID, ...ACCUSED_AVOID] : THUMB_PHOTO_AVOID;
  for (const query of thumbPhotoQueries(title, kit)) {
    for (const f of fetchers) {
      while (out.length < n) {
        const outPath = path.join(dir, `thumb-photo-${out.length + 1}.jpg`);
        let r = null;
        try { r = await f({ query, outPath, orientation: 'landscape', match: { used, avoid } }); } catch { r = null; }
        if (!r) break;
        out.push(outPath);
        if (out.length === 1 && n > 1) break; // the first is the best match; the others come from the next searches
      }
      if (out.length >= n) return out;
    }
  }
  return out;
}
