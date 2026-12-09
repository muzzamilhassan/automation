// Living Map place lookup (issue #128). Reads lib/geo-places.json (built by
// scripts/build-geo-places.mjs: public-domain Natural Earth cities + the hand
// list in lib/geo-historic.mjs) and finds the places a narration mentions.
// Coordinates never come from the LLM: the planner may only use ids found here.
// Pure (reads one data file at load).
import fs from 'node:fs';

const DATA = JSON.parse(fs.readFileSync(new URL('./geo-places.json', import.meta.url), 'utf8'));

// matching key: lowercase, diacritics stripped, words separated by single spaces ("xi an")
const keyOf = (s) => (String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).join(' ');

const byId = new Map();
const byKey = new Map(); // matching key ("saint petersburg") -> places, best first
for (const p of DATA.places) {
  byId.set(p.id, p);
  // a city's id carries the name it was built with ("kiev" while it shows "Kyiv");
  // a country's id is only its ISO code ("in"), never a word
  const keys = p.kind === 'country' ? [keyOf(p.name), ...(p.al || [])] : [p.id.replace(/-/g, ' '), keyOf(p.name), ...(p.al || [])];
  for (const k of new Set(keys)) {
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(p);
  }
}
const countryByCc = new Map(DATA.places.filter((p) => p.kind === 'country').map((p) => [p.cc, p]));

// leading words written lowercase inside names ("al-Fustat", "the Steppe"):
// the capital-letter test looks at the next word instead
const PARTICLES = new Set(['the', 'of', 'and', 'la', 'le', 'el', 'al', 'de', 'do', 'da', 'di', 'du', 'del', 'der', 'die', 'das', 'las', 'los', 'les']);
// names that are also common words: at the start of a sentence the capital
// letter means nothing, so there they are not places ("Nice weather ...")
const COMMON = new Set(['nice', 'split', 'mobile', 'reading', 'orange', 'bath', 'sale', 'hope', 'care', 'comfort', 'cocoa', 'coffee', 'rice', 'corn', 'ham', 'toast', 'cheese', 'apple', 'peach', 'plum', 'lemon', 'lime', 'olive', 'onion', 'garlic', 'pepper', 'salt', 'sugar', 'mammoth', 'sunrise', 'diamond', 'crystal', 'friendly', 'pleasant', 'liberty', 'pagan', 'dali', 'marathon']);
const MAX_WORDS = 6; // longest name: "Democratic Republic of the Congo"
const MAX_PER_KEY = 3; // same-named towns shown to the planner: the best, then at most two others

export function placeById(id) {
  return byId.get(String(id || '')) || null;
}

/** The display name of a country by ISO alpha-2 code, or null. */
export function countryName(cc) {
  return (countryByCc.get(String(cc || '').toUpperCase()) || {}).name || null;
}

/** "chang-an — Chang’an (China) [city]" — how a place is shown to the planner. */
export function placeLine(p) {
  const c = p.cc ? countryName(p.cc) || p.cc : '';
  return `${p.id} — ${p.name}${c ? ` (${c})` : ''} [${p.kind}]`;
}

/** Every place a text mentions, in story order (first mention first).
 * Matching is by whole words; the first name word must be written as a name
 * (capital letter), so lowercase "split", "reading" or "china" never match.
 * A longer name wins over a word inside it ("New York" beats "York").
 * @returns {Array<{id:string,name:string,cc:string|null,kind:string,country:string|null,at:number,surface:string}>} */
export function findPlaces(text) {
  const str = String(text || '');
  const out = [];
  const seen = new Set();
  const toks = [];
  const re = /[\p{L}\p{M}\p{N}]+/gu;
  let m;
  while ((m = re.exec(str))) toks.push({ s: m.index, w: m[0], k: keyOf(m[0]) });
  // sentence starts: the first token, and the first token after . ! ? or a line break
  const starts = toks.map((t, i) => i === 0 || /[.!?]\s*$|\n\s*$/.test(str.slice(toks[i - 1].s, t.s)));
  for (let i = 0; i < toks.length; i++) {
    let hit = null;
    for (let n = Math.min(MAX_WORDS, toks.length - i); n >= 1; n--) {
      const key = toks.slice(i, i + n).map((t) => t.k).join(' ');
      const list = byKey.get(key);
      if (!list) continue;
      const off = key.split(' ').findIndex((w) => !PARTICLES.has(w));
      const first = toks[i + Math.max(0, off)];
      if (!/^\p{Lu}/u.test(first.w)) continue; // written as a common word, not as a name
      if (starts[i + Math.max(0, off)] && COMMON.has(first.k)) continue;
      hit = { list, n, surface: toks[i].w };
      break;
    }
    if (!hit) continue;
    let shown = 0;
    const countries = new Set();
    for (const p of hit.list) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      // one same-named town per country is enough for the planner to choose
      if (countries.has(p.cc)) continue;
      countries.add(p.cc);
      if (shown++ < MAX_PER_KEY) out.push({ id: p.id, name: p.name, cc: p.cc || null, kind: p.kind, country: p.cc ? countryName(p.cc) : null, at: i, surface: hit.surface });
    }
    i += hit.n - 1;
  }
  return out;
}
