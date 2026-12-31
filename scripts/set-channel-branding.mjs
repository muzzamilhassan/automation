// Set one channel's description, keywords, country and banner from a kit in yt-brands/kits/.
//   node scripts/set-channel-branding.mjs <kit file> [--apply]
// Without --apply it only shows what would change. Name, handle and picture are set by hand in YouTube Studio
// (the API cannot). QA: docs/qa/channel-branding-qa.md
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isKitFile } from '../lib/channel-files.mjs';

/** YouTube keyword string: phrases with spaces go in quotes. */
export const keywordString = (list) => list.map((k) => (/\s/.test(k) ? `"${k}"` : k)).join(' ');

/** What to send, or why not. `channel` = channels.list item with snippet + brandingSettings. */
export function planBranding({ kit, channel }) {
  if (!channel || channel.id !== kit.channelId) return { ok: false, reason: 'the sign-in belongs to another channel' };
  if (channel.snippet?.title !== kit.title) return { ok: false, reason: `the channel is called "${channel.snippet?.title}", expected "${kit.title}"` };
  const description = kit.description.join('\n');
  const keywords = keywordString(kit.keywords);
  if (description.length > 1000) return { ok: false, reason: `description has ${description.length} characters, limit 1000` };
  if (keywords.length > 500) return { ok: false, reason: `keywords have ${keywords.length} characters, limit 500` };
  if (/[<>]/.test(description)) return { ok: false, reason: 'description may not contain < or >' };
  // channels.update replaces the whole brandingSettings.channel part: start from what is there
  return { ok: true, channel: { ...channel.brandingSettings?.channel, description, keywords, country: kit.country } };
}

/** A kit with only "remove": take these words out of the live description and change nothing else. */
export function planRemoval({ kit, channel }) {
  if (!channel || channel.id !== kit.channelId) return { ok: false, reason: 'the sign-in belongs to another channel' };
  const live = channel.brandingSettings?.channel || {};
  const description = kit.remove.reduce((d, x) => d.split(x).join(''), live.description || '');
  if (!description.trim()) return { ok: false, reason: 'nothing would be left of the description' };
  return { ok: true, changed: description !== live.description, channel: { ...live, description } };
}

async function main([file, flag]) {
  if (!isKitFile(file)) throw new Error('usage: set-channel-branding.mjs <yt-brands/kits/name.json or channels/slug/branding/name.json> [--apply]');
  const kit = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { google } = await import('googleapis');
  const raw = process.env[`YT_TOKEN_${kit.slug.toUpperCase().replace(/-/g, '_')}`];
  if (!raw) throw new Error(`no sign-in for ${kit.slug}`);
  const auth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: JSON.parse(raw).refresh_token });
  const yt = google.youtube({ version: 'v3', auth });
  const read = async () => (await yt.channels.list({ part: ['snippet', 'brandingSettings', 'status'], mine: true })).data.items?.[0];
  const now = await read();
  console.log(`[branding] now: ${now?.snippet?.title} ${now?.snippet?.customUrl} | country ${now?.snippet?.country} | custom thumbnails need a verified phone: longUploads=${now?.status?.longUploadsStatus}`);
  if (kit.remove) {
    const p = planRemoval({ kit, channel: now });
    if (!p.ok) throw new Error(p.reason);
    console.log(`[branding] description ${p.changed ? 'will be' : 'is already'}: ${p.channel.description}`);
    if (!p.changed || flag !== '--apply') return;
    await yt.channels.update({ part: ['brandingSettings'], requestBody: { id: kit.channelId, brandingSettings: { channel: p.channel } } });
    for (let i = 0; i < 15; i++) { await new Promise((ok) => setTimeout(ok, 4000)); if ((await read()).brandingSettings.channel.description.trim() === p.channel.description.trim()) return console.log(`::notice::${now.snippet.title}: the words are removed from the description`); }
    throw new Error('YouTube does not show the new description yet');
  }
  const plan = planBranding({ kit, channel: now });
  if (!plan.ok) throw new Error(plan.reason);
  if (flag !== '--apply') return console.log(`[branding] ready: description ${plan.channel.description.length}, keywords ${plan.channel.keywords.length} characters (read only, add --apply)`);
  await yt.channels.update({ part: ['brandingSettings'], requestBody: { id: kit.channelId, brandingSettings: { channel: plan.channel } } });
  const url = (await yt.channelBanners.insert({ requestBody: {}, media: { mimeType: 'image/png', body: fs.createReadStream(kit.banner) } })).data.url;
  await yt.channels.update({ part: ['brandingSettings'], requestBody: { id: kit.channelId, brandingSettings: { channel: plan.channel, image: { bannerExternalUrl: url } } } });
  const oldBanner = now.brandingSettings?.image?.bannerExternalUrl; // run 52505701570 read the OLD banner back and called it done
  let after; // YouTube can answer with the old settings for a while
  let good = false;
  for (let i = 0; i < 15 && !good; i++) {
    await new Promise((r) => setTimeout(r, 4000));
    after = (await read()).brandingSettings;
    good = after.channel.description === plan.channel.description && after.channel.country === kit.country && !!after.channel.keywords && !!after.image?.bannerExternalUrl && after.image.bannerExternalUrl !== oldBanner;
  }
  console.log(`[branding] title ${after.channel.title} | country ${after.channel.country} | keywords ${after.channel.keywords} | banner ${after.image?.bannerExternalUrl}`);
  if (!good) throw new Error('YouTube does not show all the new settings yet');
  console.log(`::notice::${kit.title}: description, keywords, country and banner are set`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => { console.error(`::error::${String(e.message || e).slice(0, 300)}`); process.exit(1); });
}
