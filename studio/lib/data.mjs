// Server-side data loaders for the Quarry Studio command center.
// Works in TWO modes automatically:
//  - LOCAL:  running on the PC (repo files exist) — reads yt-mcp/ + fb-outbox/ + .env
//  - CLOUD:  running on Vercel — reads state files from the GitHub repo API
//            using GITHUB_TOKEN, and everything else from environment vars.
// Set FORCE_GITHUB=1 to test cloud mode locally.
import fs from 'node:fs';
import path from 'node:path';
import { GRAPH_BASE } from './graph-version.mjs';

// Next dev runs with cwd = studio/. ROOT = the repo root (studio/..).
const ROOT = path.resolve(process.cwd(), '..');
const LIB = path.resolve(process.cwd(), 'lib');

// process.env first (Vercel injects there), .env file overlaid (local dev keeps old behavior).
const envFromFile = (() => {
  try {
    return Object.fromEntries(
      [...fs.readFileSync(path.resolve(ROOT, '.env'), 'utf8').matchAll(/^([A-Z_0-9]+)=(.*)$/gm)].map((m) => [m[1], m[2].trim()])
    );
  } catch {
    return {};
  }
})();
export const ENV = { ...process.env, ...envFromFile };

const GITHUB_REPO = ENV.GITHUB_REPO || 'muzzamilhassan/automation';
const GH_TOKEN = ENV.GITHUB_TOKEN || ENV.GITHUB_PAT || '';
const HAS_LOCAL_REPO = fs.existsSync(path.resolve(ROOT, 'yt-mcp'));
const CLOUD = ENV.FORCE_GITHUB === '1' || !HAS_LOCAL_REPO;
export const MODE = CLOUD ? 'cloud' : 'local';

let cache = {};
const cached = (key, ms, fn) => {
  if (cache[key] && Date.now() - cache[key].at < ms) return cache[key].val;
  const p = Promise.resolve().then(fn).then(v => { cache[key] = { at: Date.now(), val: v }; return v; }).catch(e => { console.error('[data]', key, e.message); return null; });
  return p;
};

// ---------- GitHub file access (cloud mode) ----------

async function ghFile(repoPath) {
  if (!GH_TOKEN) throw new Error('no GITHUB_TOKEN — state files unavailable in cloud mode');
  return cached('gh:' + repoPath, 60_000, async () => {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/contents/${repoPath}?ref=main`, {
      headers: {
        Authorization: `Bearer ${GH_TOKEN}`,
        Accept: 'application/vnd.github.raw',
        'User-Agent': 'quarry-studio',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
    if (!res.ok) throw new Error(`github ${res.status} for ${repoPath}`);
    return JSON.parse(await res.text());
  });
}

// ---------- shared loaders ----------

export function brands() {
  return JSON.parse(fs.readFileSync(path.join(LIB, 'brands.json'), 'utf8'));
}

// T4d (#106): the slug universe every dashboard read iterates, derived from
// the registry — never a hardcoded list (G8, no-static-maps directive). Pure
// so tests can pin it. Parked entries (active === false) and garbage drop out.
export function registrySlugs(entries) {
  const seen = new Set();
  const out = [];
  for (const e of entries || []) {
    if (!e || !e.slug || e.active === false || seen.has(e.slug)) continue;
    seen.add(e.slug);
    out.push(e.slug);
  }
  return out;
}

// Registry read-through with the house 60s memo — one Neon/repo read shared by
// state(), ytChannels() and the routes instead of one per surface per request.
// A registry failure resolves to [] (callers just cover no extra channels).
function registryMemo() {
  return cached('registry', 60_000, async () => {
    const { registryChannels } = await import('./channels-registry.js');
    return (await registryChannels()) || [];
  });
}

// T4d round 1 (#106): per-channel state files are read through a memo that
// caches NEGATIVE results too — ghFile only memoizes successes, so in cloud
// mode a registry channel without a state file yet re-fetched a 404 on every
// dashboard request (N channels × polling = a 404 storm). 60s, like ghFile.
const stateFileMemo = {}; // slug → { at, val }
async function readStateFile(slug) {
  const m = stateFileMemo[slug];
  if (m && Date.now() - m.at < 60_000) return m.val;
  const val = await (CLOUD
    ? ghFile(`yt-mcp/state/${slug}.json`)
    : Promise.resolve().then(() => JSON.parse(fs.readFileSync(path.resolve(ROOT, `yt-mcp/state/${slug}.json`), 'utf8'))).catch(() => null));
  stateFileMemo[slug] = { at: Date.now(), val: val || null };
  return val || null;
}

// Per-channel state files (yt-mcp/state/<slug>.json) are the source of truth
// since 09-20 — the legacy schedule-state.json is a best-effort mirror. Merge
// both, per-channel file wins, so episodes + QQ videos always show.
export async function state() {
  const merged = {};
  const legacy = await (async () => {
    if (!CLOUD) {
      try { return JSON.parse(fs.readFileSync(path.resolve(ROOT, 'yt-mcp/schedule-state.json'), 'utf8')); } catch { return {}; }
    }
    try { return (await ghFile('yt-mcp/schedule-state.json')) || {}; } catch { return {}; }
  })();
  Object.assign(merged, legacy);

  // T4d (#106): every registry channel's state file is readable (G8). The
  // per-file read stays fail-soft — a channel without a state file yet is
  // simply skipped, and the schedule-state mirror above still answers.
  const entries = (await registryMemo()) || [];
  for (const slug of registrySlugs(entries)) {
    const per = await readStateFile(slug).catch(() => null);
    if (per) merged[slug] = { ...(merged[slug] || {}), ...per };
  }
  return merged;
}

// Refresh button support: drop memoized data so the next fetch is truly fresh.
export function bustCache() {
  cache = {};
}

export async function trend(slug) {
  if (!CLOUD) {
    try { return JSON.parse(fs.readFileSync(path.resolve(ROOT, `yt-mcp/trends-${slug}.json`), 'utf8')); } catch { return null; }
  }
  try { return await ghFile(`yt-mcp/trends-${slug}.json`); } catch { return null; }
}

// Real viewer search terms (insightTrafficSourceDetail==YT_SEARCH, 28 days,
// written by viewer-terms.mjs in the CI engine). Cached 3 days by the writer.
export async function terms(slug) {
  if (!CLOUD) {
    try { return JSON.parse(fs.readFileSync(path.resolve(ROOT, `yt-mcp/terms-${slug}.json`), 'utf8')); } catch { return null; }
  }
  try { return await ghFile(`yt-mcp/terms-${slug}.json`); } catch { return null; }
}

export async function fbPages() {
  return cached('fb', 5 * 60000, async () => {
    const res = await fetch(`${GRAPH_BASE}/me/accounts?fields=id,name,username,fan_count,followers_count,about,instagram_business_account{username,name,followers_count,media_count,biography,profile_picture_url}&access_token=${encodeURIComponent(ENV.FB_PAGE_TOKEN || '')}`);
    const data = await res.json();
    return (data.data || []).map(p => ({
      id: p.id, name: p.name, username: p.username || null,
      followers: p.followers_count || 0,
      about: (p.about || '').slice(0, 90),
      ig: p.instagram_business_account ? { username: p.instagram_business_account.username, followers: p.instagram_business_account.followers_count || 0, posts: p.instagram_business_account.media_count || 0, bio: p.instagram_business_account.biography || '' } : null
    }));
  });
}

export async function ytAccessToken(refreshToken) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: ENV.YOUTUBE_CLIENT_ID, client_secret: ENV.YOUTUBE_CLIENT_SECRET, refresh_token: refreshToken, grant_type: 'refresh_token' })
  });
  const d = await res.json();
  if (!d.access_token) throw new Error('no yt token');
  return d.access_token;
}

// 10-08 CHANNEL FACTORY: one token source for any slug — Vercel env (legacy 4)
// → local gitignored token file (local dev) → encrypted registry token (wizard
// channels; AES-GCM with the STUDIO_PASSWORD key, private repo only).
// The server's YT_TOKEN_* values are older than any sign-in made in the panel
// from this day on, so a newer panel sign-in wins ("Sign in again" must help).
const PANEL_SIGN_IN_WINS_FROM = Date.parse('2026-12-31T00:00:00Z');

export async function ytTokenRaw(slug) {
  let saved = '';
  let signedInAt = 0;
  try {
    const { registryChannels, decryptJSON } = await import('./channels-registry.js');
    const e = (await registryChannels()).find((c) => c.slug === slug);
    const t = e?.tokenEnc ? decryptJSON(e.tokenEnc) : null;
    if (t?.refresh_token) saved = JSON.stringify(t);
    signedInAt = Date.parse(e?.connectedAt || '') || 0;
  } catch { }
  if (saved && signedInAt >= PANEL_SIGN_IN_WINS_FROM) return saved;
  let raw = ENV[`YT_TOKEN_${slug.toUpperCase().replace(/-/g, '_')}`] || '';
  if (!raw) {
    try { raw = fs.readFileSync(path.resolve(ROOT, `yt-mcp/channels/${slug}/token.json`), 'utf8'); } catch { }
  }
  return raw || saved;
}

// T4d (#106): ONE registry-derived loop in cloud mode — every registry
// channel (legacy 4 and wizard alike) resolves its token the same way (G8;
// the wizard channels no longer trail in a second hardcoded-skip loop).
export async function ytChannels() {
  return cached('yt', 5 * 60000, async () => {
    const out = [];
    if (!CLOUD) {
      const dir = path.resolve(ROOT, 'yt-mcp/channels');
      for (const slug of fs.readdirSync(dir)) {
        const tf = path.join(dir, slug, 'token.json');
        if (!fs.existsSync(tf)) continue;
        try {
          const t = JSON.parse(fs.readFileSync(tf, 'utf8'));
          const at = await ytAccessToken(t.refresh_token);
          const res = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true', { headers: { Authorization: `Bearer ${at}` } });
          const d = await res.json();
          const c = d.items?.[0];
          out.push({ slug, ytTitle: c?.snippet?.title || '?', ytCustomUrl: c?.snippet?.customUrl || '', subs: Number(c?.statistics?.subscriberCount || 0), views: Number(c?.statistics?.viewCount || 0), videos: Number(c?.statistics?.videoCount || 0) });
        } catch (e) { out.push({ slug, error: e.message.slice(0, 60) }); }
      }
      return out;
    }
    const entries = (await registryMemo()) || [];
    for (const e of entries) {
      try {
        // Cloud: per-channel tokens come from env (same YT_TOKEN_* secrets the
        // GitHub Actions workflows use) → local gitignored file (irrelevant on
        // the server) → encrypted registry copy (wizard channels).
        const raw = await ytTokenRaw(e.slug);
        if (!raw) throw new Error(e.tokenEnc ? 'no token on the server' : 'no encrypted token — re-connect once in Studio to upgrade');
        const t = typeof raw === 'string' ? JSON.parse(raw) : raw;
        const at = await ytAccessToken(t.refresh_token);
        const res = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true', { headers: { Authorization: `Bearer ${at}` } });
        const d = await res.json();
        const c = d.items?.[0];
        out.push({ slug: e.slug, ytTitle: c?.snippet?.title || e.label || '?', ytCustomUrl: c?.snippet?.customUrl || e.handle || '', subs: Number(c?.statistics?.subscriberCount || e.subs || 0), views: Number(c?.statistics?.viewCount || 0), videos: Number(c?.statistics?.videoCount || 0) });
      } catch (err) { out.push({ slug: e.slug, error: err.message.slice(0, 60) }); }
    }
    return out;
  });
}

export function outbox() {
  if (CLOUD) return []; // outbox lives in Actions caches; state files carry the publish history
  const dir = path.resolve(ROOT, 'fb-outbox');
  const out = [];
  try {
    for (const d of fs.readdirSync(dir)) {
      const dd = path.join(dir, d);
      if (!fs.statSync(dd).isDirectory()) continue;
      for (const f of fs.readdirSync(dd)) {
        if (f.endsWith('.json') || f.endsWith('.fb-done')) {
          try { const m = JSON.parse(fs.readFileSync(path.join(dd, f), 'utf8')); out.push({ ...m, state: f.endsWith('.fb-done') ? 'FB posted — IG pending' : 'pending', file: path.join(dd, f) }); } catch { }
        } else if (f.endsWith('.json.done')) {
          try { const m = JSON.parse(fs.readFileSync(path.join(dd, f), 'utf8')); out.push({ ...m, state: 'published FB+IG' }); } catch { }
        }
      }
    }
  } catch { }
  return out.sort((a, b) => (b.publishAt || '').localeCompare(a.publishAt || ''));
}

// Long-form episodes recorded by the CI uploader (state/longform-uploads.json,
// written by quarry-render's upload workflow) — this is where recent episodes
// live; the per-channel deepdiveVideo field only covers the legacy local path.
export async function longformUploads() {
  if (!CLOUD) {
    try { return JSON.parse(fs.readFileSync(path.resolve(ROOT, 'state/longform-uploads.json'), 'utf8')); } catch { return {}; }
  }
  try { return (await ghFile('state/longform-uploads.json')) || {}; } catch { return {}; }
}

export async function allLogs() {
  const st = await state();
  const logs = [];
  // legacy episode field (old local path) — collected first so CI records can override
  const legacyEpisodes = [];
  for (const [slug, s] of Object.entries(st)) {
    for (const v of s.lastVideos || []) logs.push({ platform: 'YouTube', slug, title: v.title, at: v.publishAt, videoId: v.videoId, kind: 'Short' });
    if (s.deepdiveVideo) legacyEpisodes.push({ platform: 'YouTube', slug, title: s.deepdiveVideo.title, at: s.deepdiveVideo.publishAt, videoId: s.deepdiveVideo.videoId, kind: 'Episode' });
  }
  // CI long-form uploads — the real episode record
  const lu = await longformUploads();
  const ciEpisodeIds = new Set();
  for (const [slug, arr] of Object.entries(lu)) {
    for (const e of arr || []) {
      if (!e.videoId) continue;
      ciEpisodeIds.add(e.videoId);
      logs.push({ platform: 'YouTube', slug, title: e.title, at: e.publishAt || (e.date ? e.date + 'T00:00:00Z' : null), videoId: e.videoId, kind: 'Episode' });
    }
  }
  // keep legacy episodes only if the CI record doesn't already have that video
  for (const l of legacyEpisodes) if (!ciEpisodeIds.has(l.videoId)) logs.push(l);

  for (const o of outbox()) logs.push({ platform: 'FB/IG', slug: o.slug, title: o.title, at: o.publishAt, videoId: null, kind: 'Cross-post (' + o.state + ')' });

  // status: publishAt in the future = still scheduled; past = published
  const now = Date.now();
  for (const l of logs) {
    const t = l.at ? Date.parse(l.at) : NaN;
    l.status = Number.isFinite(t) && t > now ? 'scheduled' : (l.at ? 'published' : null);
  }
  return logs.sort((a, b) => (b.at || '').localeCompare(a.at || ''));
}
