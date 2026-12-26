// Upload a finished video again when YouTube no longer has it (e.g. a long video from before the channel was verified).
//   node scripts/upload-again.mjs <slug> <folder> [--apply]
// Folder: video.mp4, captions.srt, thumb.jpg, meta.json { title, description, tags, containsSyntheticMedia, replaces }.
// Private first, then thumbnail and captions; public only once YouTube has processed it. Without --apply it only reads.
// Needs YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YT_TOKEN_<SLUG> (workflow upload-again.yml). QA: docs/qa/upload-again-qa.md
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const plain = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Why this must not be uploaded, or null. `old` = the replaced video's videos.list item; `titles` = the channel's uploads. */
export function refusal({ meta, old, titles, longUploads, seconds }) {
  if (!meta?.title || meta.title.length > 100 || !meta.description || meta.description.length > 5000) return 'title or description missing or too long';
  if (!/^[\w-]{11}$/.test(meta.replaces || '')) return 'meta.replaces must be the id of the video that is gone';
  if (old) return 'the old video is still on YouTube';
  if (titles.some((t) => plain(t) === plain(meta.title) || plain(t).startsWith(`${plain(meta.title)} `))) return 'the channel already has a video with this title';
  if (!(seconds > 0)) return 'could not read the video length';
  if (seconds > 900 && longUploads !== 'allowed') return 'over 15 minutes and the channel is not verified';
  return null;
}

async function main([slug, dir, ...flags]) {
  if (!/^[a-z0-9-]+$/.test(slug || '') || !dir) throw new Error('usage: upload-again.mjs <slug> <folder> [--apply]');
  const at = (f) => path.join(dir, f);
  for (const f of ['video.mp4', 'captions.srt', 'thumb.jpg', 'meta.json']) if (!fs.existsSync(at(f))) throw new Error(`missing ${f}`);
  const meta = JSON.parse(fs.readFileSync(at('meta.json'), 'utf8'));
  const { google } = await import('googleapis');
  const raw = process.env[`YT_TOKEN_${slug.toUpperCase().replace(/-/g, '_')}`];
  if (!raw) throw new Error(`no sign-in for ${slug}`);
  const auth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: JSON.parse(raw).refresh_token });
  const yt = google.youtube({ version: 'v3', auth });
  const own = (await yt.channels.list({ part: ['snippet', 'status', 'contentDetails'], mine: true })).data.items?.[0];
  const titles = [];
  for (let pageToken; ;) {
    const r = (await yt.playlistItems.list({ part: ['snippet'], playlistId: own.contentDetails.relatedPlaylists.uploads, maxResults: 50, pageToken })).data;
    titles.push(...(r.items || []).map((i) => i.snippet.title));
    if (!(pageToken = r.nextPageToken)) break;
  }
  const old = (await yt.videos.list({ part: ['id'], id: [meta.replaces] })).data.items?.[0];
  const why = refusal({ meta, old, titles, longUploads: own.status?.longUploadsStatus, seconds: Number(process.env.VIDEO_SECONDS) });
  if (why) throw new Error(why);
  console.log(`[again] ${own.snippet.title}: "${meta.title}", ${Math.round(Number(process.env.VIDEO_SECONDS))} s, ${titles.length} videos on the channel`);
  if (!flags.includes('--apply')) return console.log('[again] would be uploaded (read only; add --apply)');
  const status = { selfDeclaredMadeForKids: false, containsSyntheticMedia: meta.containsSyntheticMedia === true };
  const id = (await yt.videos.insert({
    part: ['snippet', 'status'],
    requestBody: { snippet: { title: meta.title, description: meta.description, tags: meta.tags || [], categoryId: '27', defaultLanguage: 'en', defaultAudioLanguage: 'en' }, status: { privacyStatus: 'private', ...status } },
    media: { mimeType: 'video/mp4', body: fs.createReadStream(at('video.mp4')) },
  })).data.id;
  console.log(`::notice::uploaded as private: ${id}`);
  await yt.thumbnails.set({ videoId: id, media: { mimeType: 'image/jpeg', body: fs.createReadStream(at('thumb.jpg')) } });
  await yt.captions.insert({ part: ['snippet'], requestBody: { snippet: { videoId: id, language: 'en', name: 'English' } }, media: { mimeType: 'text/plain', body: fs.createReadStream(at('captions.srt')) } });
  console.log('[again] thumbnail and captions added');
  let v;
  for (let i = 0; i < 60; i++) {
    v = (await yt.videos.list({ part: ['status', 'processingDetails'], id: [id] })).data.items?.[0];
    if (v?.status?.uploadStatus === 'processed' || ['rejected', 'failed', 'deleted'].includes(v?.status?.uploadStatus)) break;
    await new Promise((r) => setTimeout(r, 20000));
  }
  if (v?.status?.uploadStatus !== 'processed') throw new Error(`${id} stays private: YouTube says ${v?.status?.uploadStatus} ${v?.status?.rejectionReason || v?.status?.failureReason || ''}`);
  await yt.videos.update({ part: ['status'], requestBody: { id, status: { privacyStatus: 'public', embeddable: true, publicStatsViewable: true, license: 'youtube', ...status } } });
  console.log(`::notice::public: https://youtube.com/watch?v=${id}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => { console.error(`::error::${String(e.message || e).slice(0, 200)}`); process.exit(1); });
}
