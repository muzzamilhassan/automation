// Daily rival check (docs/superpowers/specs/2026-12-29-rival-check.md). Reads only.
//   node scripts/rival-check.mjs [file with ids listed before]
// needs YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET and a channel sign-in in RIVALS_TOKEN
import fs from 'node:fs';
import { google } from 'googleapis';
import { breakouts, report, seconds } from '../lib/rivals.mjs';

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
const { channels } = JSON.parse(fs.readFileSync('yt-brands/rivals.json', 'utf8'));
let good = 0;
const groups = await Promise.all(channels.map(async (g) => {
  const hits = [], failed = [];
  for (const h of g.rivals) {
    try { hits.push(...await read(h)); good++; } catch (e) { console.log(`could not read ${h}: ${String(e.message).slice(0, 120)}`); failed.push(h); }
  }
  return { label: g.label, hits, failed };
}));
const file = process.argv[2], seen = new Set(file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []);
const md = report(groups, seen);
console.log(md);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`);
if (!good) { console.error('no rival could be read'); process.exit(1); }
if (file) fs.writeFileSync(file, JSON.stringify([...seen, ...groups.flatMap((g) => g.hits.map((h) => h.id)).filter((id) => !seen.has(id))].slice(-2000)));
