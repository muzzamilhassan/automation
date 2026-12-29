// Set the watermark and upload finished videos on a schedule, from a kit in yt-brands/kits/.
//   node scripts/channel-publish.mjs <kit file> <folder with the videos> [--apply]
// Videos go up private with a publish time. A video whose title is already on the channel is skipped, so a second
// run never uploads twice; if it is not public yet, only its thumbnail is set again. QA: docs/qa/channel-publish-qa.md
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const plain = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** What to do per video, or why nothing may start. `titles` = titles already on the channel. */
export function planUploads({ kit, ownChannelId, titles, now = Date.now(), exists = () => true }) {
  if (ownChannelId !== kit.channelId) return { ok: false, reason: 'the sign-in belongs to another channel' };
  const have = new Set(titles.map(plain));
  const steps = [];
  for (const v of kit.videos) {
    if (have.has(plain(v.title))) { steps.push({ skip: 'already on the channel', v, newThumb: Date.parse(v.publishAt) > now && exists(v.thumb) }); continue; }
    const text = v.description.join('\n');
    if (!v.title || v.title.length > 100 || /[<>]/.test(v.title + text) || text.length > 5000) return { ok: false, reason: `${v.file}: title or description not allowed` };
    if (!(Date.parse(v.publishAt) > now + 15 * 60e3)) return { ok: false, reason: `${v.file}: the publish time must be at least 15 minutes ahead` };
    if (!exists(v.file) || !exists(v.thumb)) return { ok: false, reason: `${v.file}: video or thumbnail file is missing` };
    steps.push({ v, body: {
      snippet: { title: v.title, description: text, tags: v.tags, categoryId: '27', defaultLanguage: kit.language, defaultAudioLanguage: kit.language },
      status: { privacyStatus: 'private', publishAt: v.publishAt, selfDeclaredMadeForKids: false },
    } });
  }
  return { ok: true, steps };
}

async function main([file, dir, flag]) {
  if (!/^yt-brands\/kits\/[a-z0-9-]+\.json$/.test(file || '') || !dir) throw new Error('usage: channel-publish.mjs yt-brands/kits/<name>.json <folder> [--apply]');
  const kit = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { google } = await import('googleapis');
  const raw = process.env[`YT_TOKEN_${kit.slug.toUpperCase().replace(/-/g, '_')}`];
  if (!raw) throw new Error(`no sign-in for ${kit.slug}`);
  const auth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: JSON.parse(raw).refresh_token });
  const yt = google.youtube({ version: 'v3', auth });
  const own = (await yt.channels.list({ part: ['id', 'contentDetails'], mine: true })).data.items?.[0];
  const titles = [];
  const idOf = new Map();
  for (let pageToken; ;) {
    const r = (await yt.playlistItems.list({ part: ['snippet'], playlistId: own.contentDetails.relatedPlaylists.uploads, maxResults: 50, pageToken })).data;
    for (const i of r.items || []) { titles.push(i.snippet.title); idOf.set(plain(i.snippet.title), i.snippet.resourceId.videoId); }
    if (!(pageToken = r.nextPageToken)) break;
  }
  const at = (f) => path.join(dir, f);
  const plan = planUploads({ kit, ownChannelId: own.id, titles, exists: (f) => fs.existsSync(at(f)) });
  if (!plan.ok) throw new Error(plan.reason);
  for (const s of plan.steps) console.log(`[publish] ${s.skip ? `skip (${s.skip})` : `upload for ${s.v.publishAt}`}: ${s.v.title}`);
  if (flag !== '--apply') return console.log('[publish] read only (add --apply)');
  await yt.watermarks.set({ channelId: kit.channelId, requestBody: { timing: { type: 'offsetFromStart', offsetMs: '0' } }, media: { mimeType: 'image/png', body: fs.createReadStream(kit.watermark) } });
  console.log('::notice::watermark sent (YouTube has no way to read it back)');
  for (const { v } of plan.steps.filter((s) => s.newThumb)) {
    await yt.thumbnails.set({ videoId: idOf.get(plain(v.title)), media: { mimeType: 'image/png', body: fs.createReadStream(at(v.thumb)) } });
    console.log(`::notice::${idOf.get(plain(v.title))} thumbnail set again`);
  }
  const bad = [];
  for (const { v, body } of plan.steps.filter((s) => !s.skip)) {
    const id = (await yt.videos.insert({ part: ['snippet', 'status'], requestBody: body, media: { mimeType: 'video/mp4', body: fs.createReadStream(at(v.file)) } })).data.id;
    console.log(`[publish] uploaded ${id}`);
    await yt.thumbnails.set({ videoId: id, media: { mimeType: 'image/png', body: fs.createReadStream(at(v.thumb)) } });
    let now;
    for (let i = 0; i < 30; i++) {
      now = (await yt.videos.list({ part: ['status', 'contentDetails', 'snippet'], id: [id] })).data.items?.[0];
      if (now?.status?.uploadStatus !== 'uploaded') break;
      await new Promise((r) => setTimeout(r, 8000));
    }
    const good = now?.status?.uploadStatus === 'processed' && Date.parse(now.status.publishAt) === Date.parse(v.publishAt);
    console.log(`::${good ? 'notice' : 'error'}::${id} ${now?.status?.uploadStatus} ${now?.status?.privacyStatus} public at ${now?.status?.publishAt} ${now?.contentDetails?.duration} thumb ${now?.snippet?.thumbnails?.maxres?.url || '?'} | ${v.title}`);
    if (!good) bad.push(id);
  }
  if (bad.length) throw new Error(`check these by hand: ${bad.join(' ')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => { console.error(`::error::${String(e.message || e).slice(0, 300)}`); process.exit(1); });
}
