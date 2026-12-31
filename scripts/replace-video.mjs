// Swap a video that is still waiting for its publish time for a corrected file: same title, text, tags and time.
//   node scripts/replace-video.mjs <slug> <old video id> <folder with video.mp4, thumb.jpg, optional title.txt, description.txt and captions.srt> [--apply]
// The new one goes up first; the old one is deleted only when YouTube has processed the new one and holds the same publish time.
// A waiting video that goes public within 30 minutes is never touched.
// With --publish-at=<UTC time> the old video is a PUBLIC one: the corrected copy waits for that time, and once YouTube has
// processed it the old one is made private, never deleted. Workflow replace-video.yml. QA: docs/qa/replace-video-qa.md
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { planPrivacy } from './set-video-privacy.mjs';

/** Why nothing may start, or null. `old` = the videos.list item, `ids` = the channel's uploads with that title. */
export function refusal({ old, ownChannelId, sameTitle = [], publishAt = '', now = Date.now() }) {
  if (!old) return 'the old video is not on YouTube';
  if (old.snippet?.channelId !== ownChannelId) return 'the video belongs to another channel';
  if (publishAt) {
    if (old.status?.privacyStatus !== 'public') return 'a publish time is only for a video that is public';
    if (!(Date.parse(publishAt) > now + 30 * 60e3) || Date.parse(publishAt) > now + 14 * 86400e3) return 'the publish time must be 30 minutes to 14 days from now';
  } else if (old.status?.privacyStatus !== 'private' || !old.status?.publishAt) return 'the old video is not waiting for a publish time';
  if (!publishAt && !(Date.parse(old.status.publishAt) > now + 30 * 60e3)) return 'it goes public in less than 30 minutes';
  if (sameTitle.some((id) => id !== old.id)) return 'the channel already has another video with this title';
  return null;
}
/** The new upload carries everything the old one had. */
export function copyOf(old, text = '', publishAt = old.status.publishAt, newTitle = '') {
  const title = newTitle.trim() || old.snippet.title; // title.txt: another video takes the place
  const { tags, categoryId, defaultLanguage, defaultAudioLanguage } = old.snippet;
  const description = text.trim() || old.snippet.description; // new chapter times or music credit come in description.txt
  return {
    snippet: { title, description, tags: tags || [], categoryId, defaultLanguage, defaultAudioLanguage },
    status: { privacyStatus: 'private', publishAt, selfDeclaredMadeForKids: false, containsSyntheticMedia: old.status.containsSyntheticMedia === true },
  };
}
/** True only when the new video can take the old one's place. */
export const ready = (v, old, publishAt = old.status.publishAt, title = old.snippet.title) => v?.status?.uploadStatus === 'processed' && v.status.privacyStatus === 'private' && Date.parse(v.status.publishAt) === Date.parse(publishAt) && v.snippet?.title === title;

async function main([slug, oldId, dir, ...flags]) {
  const given = flags.find((f) => f.startsWith('--publish-at='))?.slice(13) || '';
  if (given && !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?Z$/.test(given)) throw new Error('the publish time must look like 2026-12-31T13:00:00Z');
  const publishAt = given && new Date(given).toISOString();
  if (!/^[a-z0-9-]+$/.test(slug || '') || !/^[\w-]{11}$/.test(oldId || '') || !dir) throw new Error('usage: replace-video.mjs <slug> <old id> <folder> [--apply]');
  const at = (f) => path.join(dir, f);
  for (const f of ['video.mp4', 'thumb.jpg']) if (!fs.existsSync(at(f))) throw new Error(`missing ${f}`);
  const { google } = await import('googleapis');
  const raw = process.env[`YT_TOKEN_${slug.toUpperCase().replace(/-/g, '_')}`];
  if (!raw) throw new Error(`no sign-in for ${slug}`);
  const auth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: JSON.parse(raw).refresh_token });
  const yt = google.youtube({ version: 'v3', auth });
  const read = async (id) => (await yt.videos.list({ part: ['snippet', 'status', 'contentDetails'], id: [id] })).data.items?.[0];
  const own = (await yt.channels.list({ part: ['id', 'contentDetails'], mine: true })).data.items?.[0];
  const old = await read(oldId);
  const newTitle = fs.existsSync(at('title.txt')) ? fs.readFileSync(at('title.txt'), 'utf8').trim() : '';
  if (newTitle.length > 100 || /[<>\n]/.test(newTitle)) throw new Error('the title is not allowed');
  const recent = (await yt.playlistItems.list({ part: ['snippet'], playlistId: own.contentDetails.relatedPlaylists.uploads, maxResults: 50 })).data.items || [];
  const why = refusal({ old, ownChannelId: own.id, publishAt, sameTitle: recent.filter((i) => [old?.snippet?.title, newTitle].includes(i.snippet.title)).map((i) => i.snippet.resourceId.videoId) });
  if (why) throw new Error(why);
  const body = copyOf(old, fs.existsSync(at('description.txt')) ? fs.readFileSync(at('description.txt'), 'utf8') : '', publishAt || undefined, newTitle);
  if (body.snippet.description.length > 5000 || /[<>]/.test(body.snippet.description)) throw new Error('the description is not allowed');
  console.log(`[replace] ${oldId} ${old.contentDetails.duration} ${publishAt ? `is public; the copy waits for ${publishAt}` : `public at ${old.status.publishAt}`} | ${old.snippet.title}${newTitle ? ` -> ${newTitle}` : ''}\n${body.snippet.description}\n[replace] tags: ${body.snippet.tags.join(', ')}; AI label ${body.status.containsSyntheticMedia}`);
  if (!flags.includes('--apply')) return console.log('[replace] read only (add --apply)');
  const id = (await yt.videos.insert({ part: ['snippet', 'status'], requestBody: body, media: { mimeType: 'video/mp4', body: fs.createReadStream(at('video.mp4')) } })).data.id;
  console.log(`::notice::uploaded ${id}`);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `new_id=${id}\n`);
  await yt.thumbnails.set({ videoId: id, media: { mimeType: 'image/jpeg', body: fs.createReadStream(at('thumb.jpg')) } });
  let v;
  for (let i = 0; i < 45; i++) { v = await read(id); if (v && v.status.uploadStatus !== 'uploaded') break; await new Promise((r) => setTimeout(r, 10000)); }
  if (!ready(v, old, publishAt || undefined, body.snippet.title)) throw new Error(`${id} is not right yet (${v?.status?.uploadStatus} ${v?.status?.privacyStatus} ${v?.status?.publishAt}); the old video ${oldId} was kept, so one of the two must be removed by hand`);
  if (publishAt) {
    const plan = planPrivacy({ video: await read(oldId), ownChannelId: own.id, privacy: 'private' });
    if (!plan.ok) throw new Error(`the old video was not hidden: ${plan.reason}`);
    if (!plan.done) await yt.videos.update({ part: ['status'], requestBody: plan.body });
    let is; for (let i = 0; i < 6 && is !== 'private'; i++) { await new Promise((r) => setTimeout(r, 5000)); is = (await read(oldId))?.status?.privacyStatus; }
    console.log(`::notice::${id} ${v.contentDetails.duration} public at ${v.status.publishAt}; ${oldId} is now ${is}`);
    if (is !== 'private') throw new Error('YouTube does not show the old video as private yet');
  } else {
    await yt.videos.delete({ id: oldId });
    console.log(`::notice::${id} ${v.contentDetails.duration} public at ${v.status.publishAt}; ${oldId} deleted; still there: ${Boolean(await read(oldId))}`);
  }
  if (fs.existsSync(at('captions.srt'))) { // captions belong to a video, so the old one's are gone; without them YouTube makes its own
    try {
      await yt.captions.insert({ part: ['snippet'], requestBody: { snippet: { videoId: id, language: body.snippet.defaultAudioLanguage?.slice(0, 2) || 'en', name: 'English' } }, media: { mimeType: 'text/plain', body: fs.createReadStream(at('captions.srt')) } });
      console.log('::notice::captions added');
    } catch (e) { console.log(`::warning::captions not added: ${String(e.message).slice(0, 120)}`); }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => { console.error(`::error::${String(e.message || e).slice(0, 300)}`); process.exit(1); });
}
