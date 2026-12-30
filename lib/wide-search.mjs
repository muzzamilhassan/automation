// All of YouTube for one of our channels (docs/superpowers/specs/2026-12-29-rival-check.md RC7-RC11). Reads only.
// 3 searches of the 100 a day and about 45 units of the 10,000.
import { against, seconds, WIDE, worthLooking } from './rivals.mjs';

const opt = { timeout: 30000 };
const facts = (v) => ({ id: v.id, title: v.snippet?.title, rival: v.snippet?.channelTitle, cid: v.snippet?.channelId, lang: v.snippet?.defaultAudioLanguage || v.snippet?.defaultLanguage, at: Date.parse(v.snippet?.publishedAt), views: Number(v.statistics?.viewCount || 0), likes: v.statistics?.likeCount === undefined ? null : Number(v.statistics.likeCount), secs: seconds(v.contentDetails?.duration) });

/** search { words, lang, region, title, not } → { wide: breakouts, wideFailed: how many searches did not work } */
export async function wideSearch(yt, { label = '', search }, { log = console.log, now = Date.now() } = {}) {
  const some = async (ids, part) => { const out = []; for (let k = 0; k < ids.length; k += 50) out.push(...((await yt.videos.list({ part, id: ids.slice(k, k + 50).join(','), maxResults: 50 }, opt)).data.items || [])); return out.map(facts); };
  const ids = new Set(); let bad = 0;
  for (const q of search.words) {
    try {
      const r = await yt.search.list({ part: 'id', q, type: 'video', order: 'viewCount', publishedAfter: new Date(now - WIDE.days * 864e5).toISOString(), relevanceLanguage: search.lang, regionCode: search.region, maxResults: 50 }, opt);
      for (const i of r.data.items || []) if (i.id?.videoId) ids.add(i.id.videoId);
    } catch (e) { bad++; log(`search "${q}" failed: ${String(e.message).slice(0, 120)}`); }
  }
  const look = worthLooking(await some([...ids], 'snippet,statistics,contentDetails'), search, now), hits = [];
  for (const v of look) {
    try {
      const list = await yt.playlistItems.list({ part: 'contentDetails', playlistId: `UU${v.cid.slice(2)}`, maxResults: 50 }, opt);
      const hit = against(v, await some(list.data.items.map((i) => i.contentDetails.videoId), 'statistics,contentDetails'), now);
      if (hit) hits.push(hit);
    } catch (e) { log(`could not compare ${v.id}: ${String(e.message).slice(0, 80)}`); }
  }
  log(`searched for ${label}: ${ids.size} found, ${look.length} compared, ${hits.length} breakouts`);
  return { wide: hits, wideFailed: bad };
}
