// Hide one published video: private or unlisted, never public (publishing stays with the lanes and their gates).
//   node scripts/set-video-privacy.mjs <slug> <videoId> <private|unlisted> [--apply]
// Without --apply it only reads. Needs YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET and YT_TOKEN_<SLUG>
// (workflow video-privacy.yml passes them). QA: docs/qa/video-privacy-qa.md
import { pathToFileURL } from 'node:url';

export const ALLOWED = ['private', 'unlisted'];
// videos.update replaces the WHOLE status part: anything left out goes back to its default, so send it all back
const KEEP = ['embeddable', 'license', 'publicStatsViewable', 'selfDeclaredMadeForKids', 'containsSyntheticMedia'];

/** What to send, or why not. `video` = a videos.list item, `ownChannelId` = the signed-in channel. */
export function planPrivacy({ video, ownChannelId, privacy }) {
  if (!ALLOWED.includes(privacy)) return { ok: false, reason: `privacy must be ${ALLOWED.join(' or ')}` };
  if (!video) return { ok: false, reason: 'video not found' };
  if (!ownChannelId || video.snippet?.channelId !== ownChannelId) return { ok: false, reason: 'the video belongs to another channel' };
  if (video.status?.privacyStatus === privacy && !video.status?.publishAt) return { ok: true, done: true };
  const status = { privacyStatus: privacy };
  for (const k of KEEP) if (video.status?.[k] !== undefined) status[k] = video.status[k];
  return { ok: true, done: false, body: { id: video.id, status } };
}

async function main([slug, id, privacy, ...flags]) {
  if (!/^[a-z0-9-]+$/.test(slug || '') || !/^[\w-]{11}$/.test(id || '')) throw new Error('usage: set-video-privacy.mjs <slug> <videoId> <private|unlisted> [--apply]');
  const { google } = await import('googleapis');
  const raw = process.env[`YT_TOKEN_${slug.toUpperCase().replace(/-/g, '_')}`];
  if (!raw) throw new Error(`no sign-in for ${slug}`);
  const auth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: JSON.parse(raw).refresh_token });
  const yt = google.youtube({ version: 'v3', auth });
  const read = async () => (await yt.videos.list({ part: ['snippet', 'status'], id: [id] })).data.items?.[0];
  const own = (await yt.channels.list({ part: ['id'], mine: true })).data.items?.[0]?.id;
  const video = await read();
  const plan = planPrivacy({ video, ownChannelId: own, privacy });
  if (!plan.ok) throw new Error(plan.reason);
  console.log(`[privacy] "${video.snippet.title}" is ${video.status.privacyStatus}`);
  if (plan.done) return console.log('[privacy] nothing to do');
  if (!flags.includes('--apply')) return console.log(`[privacy] would become ${privacy} (read only; add --apply)`);
  await yt.videos.update({ part: ['status'], requestBody: plan.body });
  let now; // YouTube can answer with the old setting for a few seconds
  for (let i = 0; i < 6 && now !== privacy; i++) { await new Promise((r) => setTimeout(r, 5000)); now = (await read())?.status?.privacyStatus; }
  if (now !== privacy) throw new Error(`YouTube still says ${now}`);
  console.log(`::notice::${id} is now ${now}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => { console.error(`::error::${String(e.message || e).slice(0, 200)}`); process.exit(1); });
}
