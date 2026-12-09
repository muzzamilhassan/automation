#!/usr/bin/env node
// Build lib/geo-places.json — the Living Map place list (issue #128).
//
// Sources:
//   1. Natural Earth 10m populated places (simple) — modern cities, public domain
//      https://naciscdn.org/naturalearth/10m/cultural/ne_10m_populated_places_simple.zip
//   2. Natural Earth 50m admin-0 countries — ISO codes + country label points, public domain
//      https://naciscdn.org/naturalearth/50m/cultural/ne_50m_admin_0_countries.zip
//   3. lib/geo-historic.mjs — hand-written historic places, old names, regions, seas
//   4. explainer/node_modules/world-atlas/countries-50m.json — the shapes the renderer draws
//
// Usage (from the repo root):
//   node scripts/build-geo-places.mjs <ne_places.geojson> <ne_countries.geojson> [--out lib/geo-places.json]
//
// The output is committed, so nothing downloads at run time. The two Natural
// Earth files are not committed: download them again to rebuild.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HISTORIC, COUNTRY_ALIASES } from '../lib/geo-historic.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const files = args.filter((a) => !a.startsWith('--'));
const outIdx = args.indexOf('--out');
const OUT = path.resolve(ROOT, outIdx > 0 ? args[outIdx + 1] : 'lib/geo-places.json');
if (files.length < 2) {
  console.error('usage: node scripts/build-geo-places.mjs <ne_places.geojson> <ne_countries.geojson> [--out file]');
  process.exit(2);
}
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const fail = (m) => { console.error(`build-geo-places: ${m}`); process.exit(1); };

// ---- ids and matching keys --------------------------------------------------
// key: the words a name is matched by in narration ("saint petersburg")
// id:  the same with dashes ("saint-petersburg")
const slug = (s) => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const keyOf = (s) => slug(s).replace(/-/g, ' ');
const num = (v) => (Number.isFinite(+v) ? +v : 0);
const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const SEA = /\b(sea|ocean|gulf|channel|strait|bosphorus)\b/i;
// "St. Petersburg", "St Petersburg" and "Saint Petersburg" are all written: a
// key is matched by the other spelling too, so the city is found either way
const saintForms = (k) => (/^st /.test(k) ? [k, `saint ${k.slice(3)}`] : /^saint /.test(k) ? [k, `st ${k.slice(6)}`] : [k]);
const tidy = (s) => String(s).replace(/\s+/g, ' ').trim(); // Natural Earth writes "St.  Petersburg"

// A same-named pair where the bare id should NOT go to the larger city (in
// history videos the name means the old-world city).
const PREFER = {
  toledo: 'ES', cordoba: 'ES', valencia: 'ES', cartagena: 'ES', leon: 'ES', salamanca: 'ES', cadiz: 'ES',
  pamplona: 'ES', valladolid: 'ES', granada: 'ES', jaen: 'ES', brest: 'FR', syracuse: 'IT', nara: 'JP',
  york: 'GB', durham: 'GB', winchester: 'GB', windsor: 'GB', bath: 'GB', cambridge: 'GB', lancaster: 'GB',
  newcastle: 'GB', plymouth: 'GB', canterbury: 'GB', oxford: 'GB', hastings: 'GB', reading: 'GB', dover: 'GB',
  bristol: 'GB', 'san jose': 'CR', 'santa fe': 'US', 'la paz': 'BO', merida: 'MX', guadalajara: 'MX', tula: 'MX',
};
// Natural Earth rows without an ISO code: the country they sit in today
const NO_ISO = { Somaliland: 'SO', Kosovo: 'XK', 'Northern Cyprus': 'CY' };
// places whose ISO code is not a shape of their own: they belong to a parent country
const PARENT_CC = { MQ: 'FR', GP: 'FR', GF: 'FR', RE: 'FR', YT: 'FR', GI: 'GB', SJ: 'NO' };
// Natural Earth leaves ISO numeric empty for two countries (the map shapes have it)
const A3_TO_N3 = { NOR: '578', FRA: '250' };
// ISO alpha-2 is missing for a few rows: ISO alpha-3 is not
const A3_TO_A2 = { NOR: 'NO', FRA: 'FR', KOS: 'XK', ATC: 'AU' };
// display names where Natural Earth's own short name is not what a viewer expects
const DISPLAY = { US: 'United States', KR: 'South Korea', KP: 'North Korea', CD: 'DR Congo', CG: 'Congo', CI: 'Ivory Coast', VA: 'Vatican City', PS: 'Palestine', TW: 'Taiwan', BO: 'Bolivia', VE: 'Venezuela', IR: 'Iran', SY: 'Syria', LA: 'Laos', VN: 'Vietnam', MD: 'Moldova', MK: 'North Macedonia', BF: 'Burkina Faso', CZ: 'Czechia', GB: 'United Kingdom', RU: 'Russia', TZ: 'Tanzania' };

// ---- 1. countries -----------------------------------------------------------
const neCountries = readJson(files[1]).features;
const atlas = readJson(path.join(ROOT, 'explainer/node_modules/world-atlas/countries-50m.json'));
const atlasGeoms = atlas.objects.countries.geometries;
const byN3 = new Map();
for (const f of neCountries) {
  const p = f.properties;
  if (p.ISO_N3 && p.ISO_N3 !== '-99') byN3.set(String(p.ISO_N3).padStart(3, '0'), p);
  else if (A3_TO_N3[p.ADM0_A3]) byN3.set(A3_TO_N3[p.ADM0_A3], p);
}
const countries = [];
const unmapped = [];
for (const g of atlasGeoms) {
  const n3 = g.id === undefined ? null : String(g.id).padStart(3, '0');
  const p = n3 ? byN3.get(n3) : null;
  if (!p) { unmapped.push(`${g.properties?.name} (no ISO numeric id)`); continue; }
  let a2 = p.ISO_A2_EH !== '-99' ? p.ISO_A2_EH : p.ISO_A2;
  if (a2 === '-99' || !a2) a2 = A3_TO_A2[p.ADM0_A3] ?? null;
  if (!a2) { unmapped.push(`${g.properties?.name} (no ISO alpha-2)`); continue; }
  const al = [...new Set([p.NAME, p.NAME_EN, p.NAME_LONG, p.NAME_ALT, ...(COUNTRY_ALIASES[a2] || [])]
    .filter((s) => s && s !== '-99' && !/\.\s|\.$/.test(s))
    .map(keyOf))];
  const name = DISPLAY[a2] || (p.NAME.includes('.') ? p.NAME_EN : p.NAME);
  countries.push({ id: a2.toLowerCase(), name, lat: round(num(p.LABEL_Y)), lon: round(num(p.LABEL_X)), cc: a2, kind: 'country', n3, al });
}
const countryName = new Map(countries.map((c) => [c.cc, c.name]));

// ---- 2. Natural Earth cities ----------------------------------------------
const nePlaces = readJson(files[0]).features;
const prop = (f) => f.properties;
const cityKey = (f) => keyOf(prop(f).nameascii || prop(f).name);
const ccOf = (f) => { const raw = prop(f).iso_a2 !== '-99' ? prop(f).iso_a2 : NO_ISO[prop(f).adm0name]; return (raw && PARENT_CC[raw]) || raw || null; };
const byName = new Map();
for (const f of nePlaces) {
  if (!ccOf(f)) continue;
  const k = cityKey(f);
  if (!byName.has(k)) byName.set(k, []);
  byName.get(k).push(f);
}
// the modern city an old name stands on: same country first, else the largest
const nearCity = (near, cc) => {
  const list = byName.get(keyOf(near));
  if (!list) return null;
  return list.find((f) => ccOf(f) === cc) || [...list].sort((a, b) => num(prop(b).pop_max) - num(prop(a).pop_max))[0];
};

// ---- 3. rows (before ids) ---------------------------------------------------
const rows = [];              // { k, name, lat, lon, cc, kind, pop?, n3?, al, historic }
const extraNames = new Map(); // "<city key>|<cc>" -> extra name keys for a city the list already has
const suppressed = new Set(); // "<city key>|<cc>" of list cities replaced by a hand row
const aliasSet = (names) => [...new Set(names.filter(Boolean).map(keyOf))].sort();
const nearReport = [];
const lost = [];

for (const h of HISTORIC) {
  if (h.region) {
    rows.push({ k: keyOf(h.name), name: h.name, lat: round(h.lat), lon: round(h.lon), cc: h.cc || null, kind: SEA.test(h.name) ? 'sea' : 'region', al: aliasSet(h.aliases), historic: true });
    continue;
  }
  if (h.lat !== undefined) {
    suppressed.add(`${keyOf(h.name)}|${h.cc}`);
    rows.push({ k: keyOf(h.name), name: h.name, lat: round(h.lat), lon: round(h.lon), cc: h.cc, kind: 'city', al: aliasSet(h.aliases), historic: true });
    continue;
  }
  const f = nearCity(h.near, h.cc);
  if (!f) { lost.push(`${h.name} -> "${h.near}" (${h.cc})`); continue; }
  const p = prop(f);
  const kk = `${cityKey(f)}|${ccOf(f)}`;
  nearReport.push(`${h.name} -> ${p.name} (${ccOf(f)}) ${round(p.latitude)}, ${round(p.longitude)}`);
  if (cityKey(f) === keyOf(h.name)) { extraNames.set(kk, aliasSet([...(extraNames.get(kk) || []), ...h.aliases])); continue; }
  rows.push({ k: keyOf(h.name), name: h.name, lat: round(num(p.latitude)), lon: round(num(p.longitude)), cc: h.cc, kind: 'city', pop: num(p.pop_max) || undefined, al: aliasSet(h.aliases), historic: true });
}
if (lost.length) fail(`historic entries whose modern city is not in the Natural Earth list: ${lost.join('; ')}`);
for (const c of countries) rows.push({ k: c.id, name: c.name, lat: c.lat, lon: c.lon, cc: c.cc, kind: 'country', n3: c.n3, al: c.al });

// modern cities: large places and capitals (small towns are rarely narrated)
const MIN_POP = 20000;
const kept = nePlaces
  .filter((f) => {
    const p = prop(f);
    // a one- or two-letter name ("Ye", "Bo") reads as a word, not as a place
    return ccOf(f) && keyOf(p.nameascii).length >= 3 && (num(p.pop_max) >= MIN_POP || p.adm0cap === 1 || /capital/i.test(p.featurecla));
  })
  .sort((a, b) => num(prop(b).pop_max) - num(prop(a).pop_max));
for (const f of kept) {
  const p = prop(f);
  const kk = `${cityKey(f)}|${ccOf(f)}`;
  if (suppressed.has(kk)) continue;
  const al = [...saintForms(keyOf(p.name)), ...(extraNames.get(kk) || [])];
  if (p.namealt && p.namealt.length <= 30) al.push(...saintForms(keyOf(p.namealt)));
  rows.push({ k: cityKey(f), name: tidy(p.name), lat: round(num(p.latitude)), lon: round(num(p.longitude)), cc: ccOf(f), kind: 'city', pop: num(p.pop_max) || undefined, al: aliasSet(al) });
}

// ---- 4. ids -----------------------------------------------------------------
// A name shared by several places: the bare id goes to the preferred country,
// else to a hand-written row, else to the larger city. The rest get the
// country added (toledo-es / toledo-us), or a number when two share a country
// (springfield-2, springfield-3).
const groups = new Map();
for (const r of rows) {
  if (!groups.has(r.k)) groups.set(r.k, []);
  groups.get(r.k).push(r);
}
const rank = (r) => (PREFER[r.k] === r.cc ? 2 : 0) + (r.historic ? 1 : 0);
const places = [];
const used = new Set();
for (const [k, list] of groups) {
  list.sort((a, b) => rank(b) - rank(a) || num(b.pop) - num(a.pop));
  const sameCc = new Map();
  for (const r of list) sameCc.set(r.cc, (sameCc.get(r.cc) || 0) + 1);
  list.forEach((r, i) => {
    let id = slug(k);
    if (i > 0) id = sameCc.get(r.cc) === 1 ? `${id}-${String(r.cc).toLowerCase()}` : `${id}-${i + 1}`;
    for (let n = 2; used.has(id); n++) if (!used.has(`${slug(k)}-${n}`)) id = `${slug(k)}-${n}`;
    used.add(id);
    r.id = id;
    const al = (r.al || []).filter((a) => a && a !== r.k);
    places.push({ id, k, name: r.name, lat: r.lat, lon: r.lon, cc: r.cc, kind: r.kind, ...(r.pop ? { pop: r.pop } : {}), ...(r.n3 ? { n3: r.n3 } : {}), ...(al.length ? { al } : {}) });
  });
}

// ---- 5. checks ---------------------------------------------------------------
// Kosovo and Tuvalu have places but no map shape of their own, so no country row
const knownCc = new Set([...countryName.keys(), 'XK', 'TV']);
for (const e of places) {
  if (!Number.isFinite(e.lat) || !Number.isFinite(e.lon) || Math.abs(e.lat) > 90 || Math.abs(e.lon) > 180) fail(`bad coordinates for "${e.id}"`);
  if (e.cc && !knownCc.has(e.cc)) fail(`"${e.id}" has an unknown country code ${e.cc}`);
}
// every country row needs a shape the renderer can draw
const atlasIds = new Set(atlasGeoms.map((g) => (g.id === undefined ? null : String(g.id).padStart(3, '0'))).filter(Boolean));
const noShape = countries.filter((c) => !atlasIds.has(c.n3)).map((c) => c.name);
if (noShape.length) fail(`country rows without a map shape: ${noShape.join(', ')}`);

// ---- 6. write ----------------------------------------------------------------
places.sort((a, b) => (a.id < b.id ? -1 : 1));
const out = {
  v: 1,
  source: 'Natural Earth (public domain) + lib/geo-historic.mjs — rebuild with scripts/build-geo-places.mjs',
  places: places.map(({ k, ...e }) => e),
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out) + '\n');

// ---- 7. report ---------------------------------------------------------------
const count = (kind) => places.filter((e) => e.kind === kind).length;
console.log(`wrote ${path.relative(ROOT, OUT)}: ${places.length} places — ${count('city')} cities (Natural Earth rows kept: ${kept.length}, dropped below ${MIN_POP} and not a capital: ${nePlaces.length - kept.length}), ${count('country')} countries, ${count('region')} regions, ${count('sea')} seas; ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`);
console.log(`map shapes without a country row: ${unmapped.length ? unmapped.join('; ') : 'none'}`);
console.log('--- old names placed on their modern city ---');
for (const line of nearReport) console.log(`  ${line}`);
console.log('--- names shared by several places ---');
for (const [k, list] of groups) {
  if (list.length < 2) continue;
  console.log(`  ${k} => ${list.map((r) => r.id).join(' | ')}`);
}
