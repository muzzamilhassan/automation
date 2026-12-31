// Gives the uploaded Urdu videos their current title, description and tags from the finished scripts
// (docs/superpowers/specs/2026-12-31-urdu-channel-texts.md UT5). A video is found by its English or its earlier Urdu title;
// every other video is left alone. Run by .github/workflows/urdu-texts.yml.
//   node scripts/urdu-texts.mjs [--apply]
import { pathToFileURL } from 'node:url';
import { URDU_BANK } from '../lib/urdu-bank.mjs';
import { URDU_SHORTS } from '../lib/urdu-short-bank.mjs';
import { byTitle } from '../lib/urdu-script.mjs';
import { urduDocMeta, urduShortMeta } from '../lib/urdu-lane.mjs';

const CHANNEL = 'UCi0Qztn9WEYLvh7uPEEdAZw';
/** YouTube videos (id, snippet) in, only those whose texts must change out, with the whole new snippet. */
export function planTexts(videos) {
  const out = [];
  for (const v of videos) {
    const s = v.snippet; const doc = byTitle(URDU_BANK, s.title), short = doc ? null : byTitle(URDU_SHORTS, s.title);
    if (!doc && !short) continue;
    const m = doc ? urduDocMeta(doc.title) : urduShortMeta(short);
    if (s.title === m.title && String(s.description).trim() === m.description.trim() && [...(s.tags || [])].sort().join('|') === [...m.tags].sort().join('|')) continue;
    out.push({ id: v.id, was: s.title, snippet: { title: m.title, description: m.description, tags: m.tags, categoryId: s.categoryId || '27', defaultLanguage: m.textLanguage, defaultAudioLanguage: m.language } });
  }
  return out;
}

async function main([flag]) {
  const { google } = await import('googleapis');
  if (!process.env.YT_TOKEN_FAJROFQURAN) throw new Error('no sign-in for fajrofquran');
  const auth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: JSON.parse(process.env.YT_TOKEN_FAJROFQURAN).refresh_token });
  const yt = google.youtube({ version: 'v3', auth });
  const own = (await yt.channels.list({ part: ['id', 'contentDetails'], mine: true })).data.items?.[0];
  if (own?.id !== CHANNEL) throw new Error('the sign-in belongs to another channel');
  const ids = ((await yt.playlistItems.list({ part: ['contentDetails'], playlistId: own.contentDetails.relatedPlaylists.uploads, maxResults: 50 })).data.items || []).map((i) => i.contentDetails.videoId);
  const read = async (id) => (id.length ? (await yt.videos.list({ part: ['snippet', 'status'], id })).data.items || [] : []);
  const now = await read(ids); const plan = planTexts(now);
  for (const v of now) console.log(`[texts] ${v.id} ${v.status.privacyStatus} ${v.status.publishAt || ''} | ${v.snippet.title}`);
  for (const p of plan) console.log(`[texts] ${p.id} will be: ${p.snippet.title}`);
  if (flag !== '--apply') return console.log('[texts] read only (add --apply)');
  for (const p of plan) await yt.videos.update({ part: ['snippet'], requestBody: { id: p.id, snippet: p.snippet } });
  for (let i = 0; i < 8; i++) { // YouTube can answer with the old texts for a while
    const left = planTexts(await read(plan.map((p) => p.id)));
    if (!left.length) return console.log(`::notice::${plan.length} videos have the new texts`);
    await new Promise((r) => setTimeout(r, 5000));
  }
  throw new Error('YouTube does not show all the new texts yet');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2)).catch((e) => { console.error(`::error::${String(e.message || e).slice(0, 300)}`); process.exit(1); });
