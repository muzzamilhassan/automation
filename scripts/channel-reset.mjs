// Empty one channel before it starts again: delete its OLD videos for good. Owner request 2026-12-29 (Fajr of Qur'an).
//   node scripts/channel-reset.mjs <slug> [--delete <expected count>]
// Without --delete it only lists. Only a channel in RESETS can be emptied, and only videos uploaded before its date,
// so the live channels and everything uploaded after the restart are out of reach. QA: docs/qa/channel-reset-qa.md
import { pathToFileURL } from 'node:url';

export const RESETS = Object.freeze({
  fajrofquran: { channelId: 'UCi0Qztn9WEYLvh7uPEEdAZw', before: '2026-12-29T00:00:00Z' },
});

/** Which videos go, or why nothing goes. `videos` = videos.list items, `expected` = the count the last list showed. */
export function planReset({ slug, ownChannelId, videos, expected }) {
  const lock = Object.hasOwn(RESETS, slug) ? RESETS[slug] : null;
  if (!lock) return { ok: false, reason: `${slug} is not on the reset list` };
  if (ownChannelId !== lock.channelId) return { ok: false, reason: 'the sign-in belongs to another channel' };
  const old = videos.filter((v) => v.snippet?.channelId === lock.channelId && Date.parse(v.snippet?.publishedAt) < Date.parse(lock.before));
  if (expected !== undefined && expected !== old.length) return { ok: false, reason: `expected ${expected} videos, found ${old.length}: list again` };
  return { ok: true, remove: old, keep: videos.filter((v) => !old.includes(v)) };
}

async function main([slug, flag, count]) {
  if (flag && (flag !== '--delete' || !/^\d+$/.test(count || ''))) throw new Error('usage: channel-reset.mjs <slug> [--delete <expected count>]');
  if (!Object.hasOwn(RESETS, slug)) throw new Error(`${slug} is not on the reset list`);
  const { google } = await import('googleapis');
  const raw = process.env[`YT_TOKEN_${slug.toUpperCase().replace(/-/g, '_')}`];
  if (!raw) throw new Error(`no sign-in for ${slug}`);
  const auth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: JSON.parse(raw).refresh_token });
  const yt = google.youtube({ version: 'v3', auth });
  const own = (await yt.channels.list({ part: ['id', 'contentDetails', 'statistics'], mine: true })).data.items?.[0];
  const readAll = async () => {
    const ids = [];
    let pageToken;
    do {
      const p = (await yt.playlistItems.list({ part: ['contentDetails'], maxResults: 50, playlistId: own.contentDetails.relatedPlaylists.uploads, pageToken })).data;
      ids.push(...p.items.map((i) => i.contentDetails.videoId));
      pageToken = p.nextPageToken;
    } while (pageToken);
    const out = [];
    for (let i = 0; i < ids.length; i += 50) out.push(...(await yt.videos.list({ part: ['snippet', 'status', 'contentDetails', 'statistics'], id: ids.slice(i, i + 50) })).data.items);
    return out;
  };
  const plan = planReset({ slug, ownChannelId: own?.id, videos: await readAll(), expected: flag ? Number(count) : undefined });
  if (!plan.ok) throw new Error(plan.reason);
  const line = (v) => `${v.id} ${v.snippet.publishedAt.slice(0, 10)} ${v.contentDetails.duration} ${v.status.privacyStatus} ${v.statistics?.viewCount ?? 0} views | ${v.snippet.title}`;
  console.log(`[reset] ${slug}: ${own.statistics.subscriberCount} subscribers, ${plan.remove.length} old videos, ${plan.keep.length} to keep`);
  for (const v of plan.remove) console.log(`  OLD  ${line(v)}`);
  for (const v of plan.keep) console.log(`  KEEP ${line(v)}`);
  const lists = (await yt.playlists.list({ part: ['snippet', 'contentDetails'], mine: true, maxResults: 50 })).data.items || [];
  for (const p of lists) console.log(`  PLAYLIST ${p.id} ${p.contentDetails.itemCount} videos | ${p.snippet.title}`);
  if (!flag) return console.log('[reset] read only, nothing deleted');
  const failed = [];
  for (const v of plan.remove) {
    try { await yt.videos.delete({ id: v.id }); console.log(`  deleted ${v.id}`); }
    catch (e) { failed.push(v.id); console.log(`  FAILED ${v.id}: ${String(e.message).slice(0, 120)}`); }
  }
  console.log(`::notice::${slug}: deleted ${plan.remove.length - failed.length} of ${plan.remove.length}`);
  if (failed.length) throw new Error(`${failed.length} not deleted: ${failed.join(' ')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => { console.error(`::error::${String(e.message || e).slice(0, 300)}`); process.exit(1); });
}
