// Proof-of-publication (09-20): after a channel run, verify the uploads the
// run claims REALLY exist on YouTube. Lesson from 09-19: a dead token still
// printed "✓ Shorts queued / Errors: 0" while nothing was uploaded.
// Usage: node verify-run.mjs <slug> [--min N]
//   reads lastVideos from the channel's state, checks each videoId on YouTube.
//   any missing id, or fewer than --min claimed → ntfy alert + exit 1.
import fs from 'node:fs';
import { google } from 'googleapis';
import { loadChannelState } from './lib/state.mjs';
import { sendAlert } from './lib/ntfy-alert.mjs';
import { loadEnv } from './lib/env.mjs';
import { resolveBrand } from './lib/brand-resolve.mjs';
import { isPublishDay } from './lib/publish-days.mjs';

loadEnv();




const slug = process.argv[2];
const minArg = process.argv.indexOf('--min');
const MIN = minArg > 0 ? Math.max(1, Number(process.argv[minArg + 1]) || 1) : 1;
if (!slug) { console.error('usage: node verify-run.mjs <slug> [--min N]'); process.exit(2); }

const st = loadChannelState(slug);
const claimed = (st.lastVideos || []).filter(v => v && v.videoId);
console.log(`[verify] ${slug}: run claims ${claimed.length} upload(s), minimum expected ${MIN}`);

async function alert(text, details = null) {
  console.log(`[verify] ALERT: ${text}`);
  // #91: the old inline push was silent-by-design — missing topic returned
  // without a word (Oct-9 ALERT died there) and `catch {}` swallowed failures
  // with no retry and no second channel. sendAlert logs every outcome, retries
  // ntfy 3x, then files a GitHub issue; a silent skip can never stay silent.
  const r = await sendAlert({
    kind: 'problem',
    channel: slug,
    title: 'a video we said we posted is not on YouTube',
    message: text,
    action: 'Check the run log. If the video is really missing, make the slot again.',
    details,
    issueTitle: `verify-run: upload verification FAILED (${slug})`,
    issueSearch: 'verify-run: upload verification in:title',
  });
  console.log(`[verify] alert delivered via ${r.channel}${r.ok ? '' : ' — NOT delivered (all channels failed)'}`);
}

// P9 (docs/qa/publish-days-qa.md): a new channel that never made a Short, on a day that is not a Shorts day
let shortDays = null;
try { shortDays = resolveBrand(slug)?.shortDays; } catch { }
if (!claimed.length && !st.lastRunDate && !isPublishDay(shortDays)) { console.log(`[verify] ${slug}: no Short made yet and today is not a Shorts day — nothing to check`); process.exit(0); }

let missing = [];
try {
  const tokenFile = `yt-mcp/channels/${slug}/token.json`;
  const raw = process.env[`YT_TOKEN_${slug.toUpperCase().replace(/-/g, '_')}`] || (fs.existsSync(tokenFile) ? fs.readFileSync(tokenFile, 'utf8') : '');
  if (!raw) throw new Error('no token');
  const t = JSON.parse(raw);
  const auth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: t.refresh_token });
  const yt = google.youtube({ version: 'v3', auth });
  for (const v of claimed) {
    const r = await yt.videos.list({ part: 'id', id: v.videoId });
    if (!(r.data.items || []).length) missing.push(v.videoId);
  }
} catch (e) {
  // verifier could not even talk to YouTube — that is a failure too
  await alert(
    'The check could not reach YouTube, so we cannot confirm today\'s uploads. They may still be fine.',
    `verify error: ${String(e.message).slice(0, 200)}; claimed: ${claimed.map(v => v.videoId).join(', ') || 'none'}`,
  );
  process.exit(1);
}

if (missing.length) {
  await alert(
    `${missing.length} video${missing.length === 1 ? ' that this run said it posted is' : 's that this run said it posted are'} not on the channel. The upload was reported as accepted but YouTube does not have it.`,
    `missing video ids: ${missing.join(', ')}`,
  );
  process.exit(1);
}
if (claimed.length < MIN) {
  await alert(
    `This run only posted ${claimed.length} of the ${MIN} videos it should have.`,
    `claimed ${claimed.length}/${MIN}; ids: ${claimed.map(v => v.videoId).join(', ') || 'none'}`,
  );
  process.exit(1);
}
console.log(`[verify] OK — all ${claimed.length} upload(s) exist on YouTube`);
