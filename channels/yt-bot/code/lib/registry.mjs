// Channel registry — the ONE place that answers "what channels exist and where do they publish?".
// Merges the legacy 4-brand kit (lib/brands.json) with Studio wizard channels
// (yt-mcp/studio-channels.json), same merge semantics sweeper.mjs uses:
// legacy slugs win collisions; wizard channels join unless active === false.
// Pure data access — no env reads, no side effects at import, NO silent fallback
// (unknown slugs resolve to undefined; contrast lib/brand-resolve.mjs which
// falls back to quotequarry — that guard-bypass bug is tracked in #72).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../../../..');

// Canonical slug order for the legacy fleet (report tables, health checks).
const LEGACY_SLUGS = ['quotequarry', 'investors-compass', 'money-rulebook'];

// Canonical FB page destinations (single source of truth — was duplicated 3×
// with live drift: yt-daily.mjs still mapped quotequarry to the retired
// Strategic Silence page while fb-crosspost + daily-excel had the 09-20 swap
// to Reliq North. See issue #38).
const FB_DESTINATIONS = {
  'quotequarry': '114550268199751',       // Reliq North (8.6k followers, 09-20 swap)
  'investors-compass': '116157974886564', // Silent Wealth
  'money-rulebook': '1077306835630491'    // Eon Ventures
};

function loadLegacy() {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, 'lib', 'brands.json'), 'utf8'));
  } catch {
    return {};
  }
}

function loadRegistryEntries() {
  try {
    const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'yt-mcp', 'studio-channels.json'), 'utf8'));
    return reg.channels || [];
  } catch {
    return [];
  }
}

// Pure merge — exported for tests. Legacy wins slug collisions; wizard
// channels join unless active === false; each result carries `source`.
function mergeChannels(legacyBrands, registryEntries) {
  const out = [];
  const seen = new Set();
  for (const slug of LEGACY_SLUGS) {
    if (legacyBrands[slug]) {
      out.push({ slug, source: 'legacy', ...legacyBrands[slug] });
      seen.add(slug);
    }
  }
  // legacy kit files may contain non-fleet brands (16 total) — include them too
  for (const [slug, kit] of Object.entries(legacyBrands)) {
    if (!seen.has(slug) && kit && kit.active !== false) {
      out.push({ slug, source: 'legacy', ...kit });
      seen.add(slug);
    }
  }
  for (const entry of registryEntries || []) {
    if (!entry || !entry.slug || seen.has(entry.slug) || entry.active === false) continue;
    out.push({ source: 'registry', ...entry });
    seen.add(entry.slug);
  }
  return out;
}

let cache = null; // { at, channels } — per-process memo; scripts are short-lived
function channels() {
  if (!cache || Date.now() - cache.at > 60_000) {
    cache = { at: Date.now(), channels: mergeChannels(loadLegacy(), loadRegistryEntries()) };
  }
  return cache.channels;
}

export function fbPageId(slug) {
  if (FB_DESTINATIONS[slug]) return FB_DESTINATIONS[slug];
  const entry = channels().find((c) => c.slug === slug);
  return entry?.destinations?.fbPageId || undefined;
}

// #106 T4c — social destinations for a slug, the ONE resolution the social
// lanes (fb-images, ig-crosspost, threads-daily, daily-excel-report) share:
//   fbPageId      — the legacy oracle floor (FB_DESTINATIONS), then the entry
//   igHandle / threadsHandle / tiktokHandle — the studio registry entry's
//                 destinations block (T4d seeds + the Studio profile editor).
//                 Read from the RAW registry entries because the merged view
//                 drops the registry row for legacy slugs (legacy kit wins
//                 the collision, and the brand kits predate the schema).
// Handles are normalized (leading @ stripped — the importer's normHandle
// convention). Absent = undefined, never a fallback; unknown slugs resolve
// to undefined entirely.
function normHandle(h) {
  const s = String(h ?? '').trim().replace(/^@+/, '').toLowerCase();
  return s || undefined;
}

export function destinationsFor(slug) {
  const merged = channels().find((c) => c.slug === slug);
  if (!merged) return undefined;
  const regDest = loadRegistryEntries().find((e) => e && e.slug === slug)?.destinations || {};
  const entryDest = merged.destinations || {};
  return {
    fbPageId: FB_DESTINATIONS[slug] || entryDest.fbPageId || regDest.fbPageId || undefined,
    igHandle: normHandle(entryDest.igHandle ?? regDest.igHandle),
    threadsHandle: normHandle(entryDest.threadsHandle ?? regDest.threadsHandle),
    tiktokHandle: normHandle(entryDest.tiktokHandle ?? regDest.tiktokHandle),
  };
}

