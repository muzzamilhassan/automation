// Daily rival check (docs/superpowers/specs/2026-12-29-rival-check.md). Reads only.
//   node scripts/rival-check.mjs [file with ids listed before]
// needs YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET and a channel sign-in in RIVALS_TOKEN
import fs from 'node:fs';
import { google } from 'googleapis';
import { breakouts, report, seconds } from '../lib/rivals.mjs';
import { wideSearch } from '../lib/wide-search.mjs';
import { allRivals } from '../lib/channel-files.mjs';
import { searchedToday, storeHits } from '../lib/topic-pick.mjs';

const raw = process.env.RIVALS_TOKEN;
if (!raw) { console.error('no RIVALS_TOKEN'); process.exit(1); }
const auth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
auth.setCredentials({ refresh_token: JSON.parse(raw).refresh_token });
const yt = google.youtube({ version: 'v3', auth }), opt = { timeout: 30000 };

async function read(handle) {
  const c = (await yt.channels.list({ part: 'snippet,contentDetails', ...(handle.startsWith('UC') ? { id: handle } : { forHandle: handle }) }, opt)).data.items?.[0];
  if (!c) throw new Error('no such channel');
  const list = await yt.playlistItems.list({ part: 'contentDetails', playlistId: c.contentDetails.relatedPlaylists.uploads, maxResults: 50 }, opt);
  const ids = list.data.items.map((i) => i.contentDetails.videoId);
  const vids = (await yt.videos.list({ part: 'snippet,statistics,contentDetails', id: ids.join(','), maxResults: 50 }, opt)).data.items;
  const hits = breakouts(vids.map((v) => ({ id: v.id, title: v.snippet.title, views: Number(v.statistics?.viewCount || 0), secs: seconds(v.contentDetails?.duration), at: Date.parse(v.snippet.publishedAt) })));
  console.log(`read ${handle}: "${c.snippet.title}", ${vids.length} videos, ${hits.length} breakouts`);
  return hits.map((h) => ({ ...h, rival: c.snippet.title }));
}
const again = searchedToday(); // a second run on one day must not use up the 100 searches all channels share
if (again) console.log('YouTube was already searched in the last 18 hours: only the rivals are read');
const { channels, searchNot } = allRivals();
let good = 0;
const groups = await Promise.all(channels.map(async (g) => {
  const hits = [], failed = [];
  for (const h of g.rivals) {
    try { hits.push(...await read(h)); good++; } catch (e) { console.log(`could not read ${h}: ${String(e.message).slice(0, 120)}`); failed.push(h); }
  }
  let all = { wide: [], wideFailed: 0 };
  if (!again) try { all = await wideSearch(yt, { label: g.label, search: { ...g.search, not: searchNot } }); } catch (e) { all.wideFailed = g.search.words.length; console.log(`search for ${g.label} failed: ${String(e.message).slice(0, 120)}`); }
  return { label: g.label, slug: g.slug, hits, failed, ...all, ...(again ? { wide: undefined } : {}) };
}));
if (!again) storeHits(Object.fromEntries(groups.map((g) => [g.slug, [...g.wide, ...g.hits]])));
const file = process.argv[2], seen = new Set(file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []);
const md = report(groups, seen);
console.log(md);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`);
if (!good) { console.error('no rival could be read'); process.exit(1); }
if (file) fs.writeFileSync(file, JSON.stringify([...seen, ...groups.flatMap((g) => [...g.hits, ...(g.wide || [])].map((h) => h.id)).filter((id) => !seen.has(id))].slice(-2000)));
