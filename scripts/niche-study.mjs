// What works in a niche, in real numbers. Reads only; its result is on the run's summary page and in niche-study.json.
//   STUDY_HANDLES="@a,@b" STUDY_WORDS="ai news|data breach" node scripts/niche-study.mjs
// A handle costs 3 small reads; each search word costs 2 of the 100 searches a day all channels share (at most 8 words).
import fs from 'node:fs';
import { google } from 'googleapis';
import { seconds } from '../lib/rivals.mjs';

const DAY = 864e5;
export const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2)) : 0; };
export function channelLine(vids, now = Date.now()) {
  const old = vids.filter((v) => now - v.at > 2 * DAY); // a video needs two days before its views say something
  const of = (short) => { const l = old.filter((v) => (v.secs <= 180) === short); const span = l.length > 1 ? (Math.max(...l.map((v) => v.at)) - Math.min(...l.map((v) => v.at))) / (7 * DAY) : 0; return { n: l.length, views: median(l.map((v) => v.views)), week: span ? Math.round((l.length / span) * 10) / 10 : 0, mins: Math.round(median(l.map((v) => v.secs)) / 6) / 10, best: l.sort((a, b) => b.views - a.views).slice(0, 5).map(({ id, title, views, secs, at }) => ({ id, title, views, secs, day: new Date(at).toISOString().slice(0, 10) })) }; };
  return { long: of(false), short: of(true) };
}
async function main() {
  const auth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: JSON.parse(process.env.STUDY_TOKEN).refresh_token });
  const yt = google.youtube({ version: 'v3', auth }), opt = { timeout: 30000 };
  const row = (v) => ({ id: v.id, title: v.snippet.title, channel: v.snippet.channelTitle, views: Number(v.statistics?.viewCount || 0), secs: seconds(v.contentDetails?.duration), at: Date.parse(v.snippet.publishedAt) });
  const details = async (ids) => (ids.length ? (await yt.videos.list({ part: 'snippet,statistics,contentDetails', id: ids.join(','), maxResults: 50 }, opt)).data.items.map(row) : []);
  const channels = [], searches = [];
  for (const h of String(process.env.STUDY_HANDLES || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 40)) {
    try {
      const c = (await yt.channels.list({ part: 'snippet,contentDetails,statistics', forHandle: h }, opt)).data.items?.[0]; if (!c) throw new Error('no such channel');
      const l = await yt.playlistItems.list({ part: 'contentDetails', playlistId: c.contentDetails.relatedPlaylists.uploads, maxResults: 50 }, opt);
      channels.push({ handle: h, name: c.snippet.title, subs: Number(c.statistics.subscriberCount || 0), since: c.snippet.publishedAt.slice(0, 10), ...channelLine(await details(l.data.items.map((i) => i.contentDetails.videoId))) });
    } catch (e) { console.log(`could not read ${h}: ${String(e.message).slice(0, 120)}`); }
  }
  const after = new Date(Date.now() - 21 * DAY).toISOString();
  for (const q of String(process.env.STUDY_WORDS || '').split('|').map((x) => x.trim()).filter(Boolean).slice(0, 8)) for (const dur of ['short', 'medium']) {
    try { const r = await yt.search.list({ part: 'id', type: 'video', q, order: 'viewCount', publishedAfter: after, videoDuration: dur, relevanceLanguage: 'en', maxResults: 25 }, opt);
      searches.push({ q, dur, hits: (await details(r.data.items.map((i) => i.id.videoId))).sort((a, b) => b.views - a.views).slice(0, 12).map(({ at, ...v }) => ({ ...v, day: new Date(at).toISOString().slice(0, 10) })) }); } catch (e) { console.log(`search "${q}" failed: ${String(e.message).slice(0, 120)}`); }
  }
  fs.writeFileSync('niche-study.json', JSON.stringify({ at: new Date().toISOString(), channels, searches }, null, 1));
  const n = (x) => x.toLocaleString('en-US');
  const md = ['| Channel | Subscribers | Long: usual views | a week | minutes | Shorts: usual views | a week |', '|---|---|---|---|---|---|---|', ...channels.sort((a, b) => b.long.views - a.long.views).map((c) => `| ${c.name} (${c.handle}) | ${n(c.subs)} | ${n(c.long.views)} (${c.long.n}) | ${c.long.week} | ${c.long.mins} | ${n(c.short.views)} (${c.short.n}) | ${c.short.week} |`)].join('\n');
  console.log(md); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`);
  if (!channels.length && !searches.length) process.exit(1);
}
if (process.env.STUDY_TOKEN) await main();
