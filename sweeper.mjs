// Self-healing sweeper for the 4 live channels.
// Every night it counts each channel's reels that go live TODAY (scheduled or
// already public). A channel short on reels gets just the missing ones re-produced
// (yt-daily --topup=N), then the FB/IG outboxes are drained so healed reels
// cross-post too. The old single-channel / 5-brand logic is gone.
// Usage: node sweeper.mjs [--dry-run]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { google } from 'googleapis';
import { applyChannelKeys, checkChannelKeys, dropChannelKeys } from './lib/channel-keys.mjs';
import { LEGACY_SLUGS } from './lib/registry.mjs';
import { healRouteFor, shouldDispatchHealToday } from './lib/registry-slugs.mjs';
import { resolveBrand } from './lib/brand-resolve.mjs';
import { sendAlert } from './lib/ntfy-alert.mjs';
import { loadEnv, envOf } from './lib/env.mjs';
import { engineReadiness } from './lib/readiness-gate.mjs';
import { ownSpeechShorts } from './lib/speech-lane.mjs';
import { isPublishDay } from './lib/publish-days.mjs';
import { makerFor } from './lib/own-code.mjs';

loadEnv();





const DRY = process.argv.includes('--dry-run');
const todayUTC = new Date().toISOString().slice(0, 10);
const log = (m) => console.log(m);
const CHANNEL_SLUGS = [...LEGACY_SLUGS]; // canonical list — lib/registry.mjs (issue #76)
const brands = JSON.parse(fs.readFileSync('lib/brands.json', 'utf8'));
// 10-05 CHANNEL FACTORY: Studio-wizard channels join the sweep — they heal
// from their registry entry (slots/handle) instead of lib/brands.json.
let REG = {};
try {
  const reg = JSON.parse(fs.readFileSync(path.join('yt-mcp', 'studio-channels.json'), 'utf8'));
  for (const c of reg.channels || []) {
    if (c.active !== false && !CHANNEL_SLUGS.includes(c.slug)) {
      CHANNEL_SLUGS.push(c.slug);
      REG[c.slug] = c;
    }
  }
  if (Object.keys(REG).length) log(`[registry] ${Object.keys(REG).length} wizard channel(s) in the sweep: ${Object.keys(REG).join(', ')}`);
} catch { }

const healed = [];
const warnings = [];

// ---- heal routing (T4b fix round 1) -----------------------------------------
// daily-sweeper.yml is ONE job and cannot construct secret names, so its env
// maps only the legacy 4's YT_TOKEN_* secrets. A registry channel without a
// mapped token would silently never heal — it is healed by dispatching
// channel-autopilot.yml (channel=<slug>, topup=1), whose per-channel matrix
// resolves the dynamic secret. One dispatch per channel per day (the dedupe
// state rides the committed logs).
const LEGACY_SET = new Set(LEGACY_SLUGS);
const HEAL_DISPATCH_FILE = path.join('yt-mcp', 'state', 'heal-dispatches.json');
async function dispatchAutopilotHeal(slug, { withTopup = true, reason = 'no env token' } = {}) {
  const inputs = withTopup ? { channel: slug, topup: '1' } : { channel: slug };
  const detail = withTopup ? `channel=${slug} topup=1` : `channel=${slug}`;
  if (DRY) {
    log(`(dry-run) would dispatch channel-autopilot.yml ${detail} (${reason})`);
    return true;
  }
  let seen = {};
  try { seen = JSON.parse(fs.readFileSync(HEAL_DISPATCH_FILE, 'utf8')); } catch { }
  if (!shouldDispatchHealToday(seen, slug, todayUTC)) {
    log(`↷ [${slug}] heal already dispatched today — skip`);
    return false;
  }
  const token = envOf('GITHUB_PAT') || envOf('SECRET_WRITER_PAT');
  const repo = process.env.GITHUB_REPOSITORY || 'muzzamilhassan/automation';
  if (!token) {
    log(`✗ [${slug}] cannot dispatch heal (${reason}) — no GITHUB_PAT`);
    return false;
  }
  log(`⚠ [${slug}] ${reason} — dispatching channel-autopilot.yml (${detail})...`);
  try {
    execFileSync('curl', ['-s', '-X', 'POST',
      '-H', `Authorization: token ${token}`,
      `https://api.github.com/repos/${repo}/actions/workflows/channel-autopilot.yml/dispatches`,
      '-d', JSON.stringify({ ref: 'main', inputs })], { timeout: 30000 });
    seen[slug] = todayUTC;
    fs.mkdirSync(path.dirname(HEAL_DISPATCH_FILE), { recursive: true });
    fs.writeFileSync(HEAL_DISPATCH_FILE, JSON.stringify(seen, null, 2));
    log(`✓ [${slug}] heal dispatched via channel-autopilot.yml (dynamic-secret path)`);
    return true;
  } catch (e) {
    log(`✗ [${slug}] heal dispatch failed: ${String(e.message).slice(0, 80)}`);
    return false;
  }
}

function oauth(refreshToken) {
  const a = new google.auth.OAuth2(envOf('YOUTUBE_CLIENT_ID'), envOf('YOUTUBE_CLIENT_SECRET'));
  a.setCredentials({ refresh_token: refreshToken });
  return a;
}

function channelAuth(slug) {
  const raw = envOf(`YT_TOKEN_${slug.toUpperCase().replace(/-/g, '_')}`)
    || (fs.existsSync(path.join('yt-mcp', 'channels', slug, 'token.json'))
      ? fs.readFileSync(path.join('yt-mcp', 'channels', slug, 'token.json'), 'utf8') : '');
  const t = JSON.parse(raw || '{}');
  if (!t.refresh_token) throw new Error('no token for ' + slug);
  return oauth(t.refresh_token);
}

// Slots are UTC in brands.json, so "goes live today" = status.publishAt
// (still scheduled) or snippet.publishedAt (already public) is today's UTC date.
function goesLiveToday(v) {
  const when = (v.status && v.status.publishAt) || v.snippet.publishedAt || '';
  return when.slice(0, 10) === todayUTC;
}

// ---- 1. Per-channel reel count + top-up ------------------------------------
// 10-05 CADENCE: Sunday is the break day — nothing is produced or healed.
const sundayBreak = new Date(todayUTC + 'T00:00:00Z').getUTCDay() === 0;
if (sundayBreak) log(`🛌 Sunday break day — shorts production and healing paused network-wide`);
for (const slug of CHANNEL_SLUGS) {
  const b = brands[slug] || (REG[slug] ? { slots: REG[slug].slots || ['22:35'], handle: REG[slug].handle || '', label: REG[slug].label || slug } : null);
  if (!b) { log(`✗ [${slug}] no brand kit found — skipped`); continue; }
  const want = (b.slots || []).length;
  if (sundayBreak) continue;
  // 10-05: respect pausedUntil (feed-collapse cooldown — Quote Quarry Oct-1
  // recovery). A paused channel must NOT be healed behind the pause.
  try {
    const stPause = JSON.parse(fs.readFileSync(path.join('yt-mcp', 'state', `${slug}.json`), 'utf8'));
    if ((stPause.pausedUntil || '') >= todayUTC) {
      log(`⏸ [${slug}] paused until ${stPause.pausedUntil} — not healing`);
      continue;
    }
  } catch { }
  // Owner 2026-11-21: a channel that is not 7/7 ready in the panel is never
  // healed — neither by dispatch nor by the in-process yt-daily top-up below.
  const readiness = engineReadiness(slug);
  if (!readiness.ready) { log(`⛔ ${readiness.line} — not healing`); continue; }
  // P7 (docs/qa/publish-days-qa.md): a day the owner did not choose for Shorts has nothing to repair
  let shortDays = null;
  try { shortDays = resolveBrand(slug)?.shortDays; } catch { }
  if (!isPublishDay(shortDays, new Date(todayUTC + 'T00:00:00Z'))) { log(`↷ [${slug}] not a Shorts day (${shortDays.join('/')}) — nothing to heal`); continue; }
  // Heal routing: legacy + token-bearing channels heal here in-process; a
  // non-legacy registry channel with no mapped token dispatches to
  // channel-autopilot.yml instead (its matrix resolves the channel's own
  // YT_TOKEN_<ENSSLUG> secret). Failed/already-done dispatches fall through
  // to the in-process path, which warns exactly as before.
  const route = healRouteFor(slug, {
    legacySlugs: [...LEGACY_SET],
    hasLocalToken: Boolean(
      envOf(`YT_TOKEN_${slug.toUpperCase().replace(/-/g, '_')}`)
      || fs.existsSync(path.join('yt-mcp', 'channels', slug, 'token.json'))),
    registryActive: true, // every CHANNEL_SLUGS member is legacy or registry-active by construction
  });
  if (route === 'dispatch' && await dispatchAutopilotHeal(slug)) {
    warnings.push(`${slug}: no env token — heal dispatched via channel-autopilot.yml (topup=1)`);
    continue;
  }
  try {
    const y = google.youtube({ version: 'v3', auth: channelAuth(slug) });
    const ch = await y.channels.list({ part: 'snippet,contentDetails', mine: true });
    const c = ch.data.items?.[0];
    if (!c) throw new Error('channel not reachable');
    // Identity guard: a stale/mislabeled token must never heal the wrong channel.
    const handle = (c.snippet.customUrl || '').toLowerCase();
    if (b.handle && handle && handle !== b.handle.toLowerCase()) {
      warnings.push(`${slug}: token points at ${handle}, expected ${b.handle} — skipped`);
      log(`✗ [${slug}] token points at ${handle} but ${b.handle} expected — NOT healing this channel`);
      continue;
    }
    const up = await y.playlistItems.list({ part: 'contentDetails', playlistId: c.contentDetails.relatedPlaylists.uploads, maxResults: 15 });
    const ids = up.data.items.map(i => i.contentDetails.videoId).filter(Boolean);
    let count = 0;
    for (let i = 0; i < ids.length; i += 50) {
      const vs = await y.videos.list({ part: 'snippet,status', id: ids.slice(i, i + 50).join(',') });
      count += (vs.data.items || []).filter(goesLiveToday).length;
    }
    const missing = Math.max(0, want - count);
    if (missing === 0) {
      log(`✓ [${slug}] ${count}/${want} reels go live today — healthy`);
      continue;
    }
    // #98 clips lane: flipped channels are healed by the clips publisher, not
    // yt-daily topups (a topup here would double-produce generated Shorts)
    let kit = null;
    try { kit = resolveBrand(slug); } catch { }
    // a speech Short (2026-12-27) is healed the same way: its own channel run has the voice, the keys and the look
    if (kit?.shortsSource === 'clips' || kit?.shortsSource === 'external-episodic' || ownSpeechShorts({ slug, shortsSource: kit?.shortsSource })) {
      if (count === 0) {
        if (await dispatchAutopilotHeal(slug, { withTopup: false, reason: `shortsSource=${kit.shortsSource}, 0/${want} live today` })) {
          warnings.push(`${slug}: ${kit.shortsSource} 0/${want} live — dispatched channel-autopilot.yml`);
        }
      } else {
        log(`↷ [${slug}] shortsSource=${kit.shortsSource} (${count}/${want} live today) — skipping yt-daily topup`);
      }
      continue;
    }
    if (DRY) {
      log(`⚠ [${slug}] ${count}/${want} reels go live today — would top-up +${missing} (dry-run)`);
      continue;
    }
    log(`⚠ [${slug}] ${count}/${want} reels go live today — re-producing ${missing}...`);
    const appliedKeys = applyChannelKeys(slug); // BYOK: this channel's own provider keys for the heal run
    // #39: heal runs must run the dead-key guard too (it only existed in the
    // pipeline) — dead keys are dropped so the SHARED key actually resumes.
    try {
      const chk = await checkChannelKeys(slug);
      if (chk.dead.length) {
        dropChannelKeys(chk.dead.map((d) => d.provider));
        const detail = chk.dead.map((d) => `${d.provider} (${d.detail})`).join('; ');
        log(`⚠ [keys] ${slug}: dead channel keys dropped — shared resuming: ${detail}`);
        warnings.push(`${slug}: dead channel keys dropped: ${chk.dead.map((d) => d.provider).join(', ')}`);
        if (envOf('NTFY_TOPIC') && !DRY) {
          await sendAlert({
            kind: 'warning',
            channel: slug,
            title: 'an API key stopped working - the shared key is covering',
            message: `A saved key for this channel failed its check during the heal run, so it was dropped and the shared key took over. The missing videos are still being made.`,
            action: 'Replace the key in Studio, then API Keys.',
            details: detail,
          });
        }
      }
    } catch { }
    const r = execFileSync('node', [makerFor(slug, 'yt-daily.mjs'), slug, '--no-episode', `--topup=${missing}`], { stdio: 'inherit', timeout: 40 * 60 * 1000 });
    // #39: restore the shared keys — without this, channel A's BYOK keys
    // leaked into channel B's heal process env
    dropChannelKeys(appliedKeys || []);
    healed.push(`${b.label} +${missing}`);
  } catch (e) {
    warnings.push(`${slug}: ${String(e.message).slice(0, 100)}`);
    log(`✗ [${slug}] sweep failed: ${String(e.message).slice(0, 100)}`);
  }
}

// ---- 2. Drain FB outbox so healed reels cross-post too ----------------------
// (IG is NOT drained here — reels are posted by ig-slot-poster.yml at fixed
// slot times; an instant IG drain at 20:15 UTC would double-post slot 3.)
// 2026-10-23 owner: platforms paused (YouTube-only) — the drain is skipped.
if (process.env.PLATFORMS_PAUSED !== '0') {
  log('FB outbox drain skipped (platforms paused — YouTube-only focus)');
} else if (healed.length && !DRY) {
  for (const s of ['fb-crosspost.mjs']) {
    try { execFileSync('node', [s], { stdio: 'inherit', timeout: 40 * 60 * 1000 }); }
    catch (e) { warnings.push(`${s}: ${String(e.message).slice(0, 80)}`); }
  }
}

// ---- 3. Daily long-form (compilation on the main channel) -------------------
let hasLong = false;
try {
  const y = google.youtube({ version: 'v3', auth: oauth(envOf('YOUTUBE_REFRESH_TOKEN')) });
  const ch = await y.channels.list({ part: 'contentDetails', mine: true });
  const pl = ch.data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  const up = await y.playlistItems.list({ part: 'contentDetails', playlistId: pl, maxResults: 15 });
  const ids = up.data.items.map(i => i.contentDetails.videoId).filter(Boolean);
  const vs = await y.videos.list({ part: 'snippet', id: ids.join(',') });
  const cutoff = Date.now() - 30 * 3600000;
  hasLong = (vs.data.items || []).some(v => /compilation/i.test(v.snippet.title || '') && new Date(v.snippet.publishedAt).getTime() >= cutoff);
  log(hasLong ? '✓ Daily long-form is live.' : '⚠ No daily long-form in the last 30h.');
} catch (e) { log(`[long-form] check failed: ${String(e.message).slice(0, 80)}`); }

const utcHour = new Date().getUTCHours();
if (!hasLong && utcHour >= 13 && utcHour < 21) {
  if (DRY) {
    log('(dry-run) would re-dispatch weekly-compilation.yml');
  } else {
    log('Re-dispatching compilation workflow...');
    try {
      const token = envOf('GITHUB_PAT') || envOf('SECRET_WRITER_PAT');
      const repo = process.env.GITHUB_REPOSITORY || 'muzzamilhassan/automation';
      execFileSync('curl', ['-s', '-X', 'POST',
        '-H', `Authorization: token ${token}`,
        `https://api.github.com/repos/${repo}/actions/workflows/weekly-compilation.yml/dispatches`,
        '-d', '{"ref":"main"}'], { timeout: 30000 });
      log('✓ Long-form re-dispatched.');
    } catch (e) { log('✗ re-dispatch failed:', e.message); }
  }
}

// ---- 4. Phone alert when healing happened ----------------------------------
if (healed.length && envOf('NTFY_TOPIC') && !DRY) {
  const r = await sendAlert({
    kind: warnings.length ? 'warning' : 'success',
    title: warnings.length
      ? `healed ${healed.length} channel${healed.length === 1 ? '' : 's'}, with ${warnings.length} warning${warnings.length === 1 ? '' : 's'}`
      : `healed the missing videos on ${healed.length} channel${healed.length === 1 ? '' : 's'}`,
    message: warnings.length
      ? `${healed.join(', ')} got the videos that were missing today, but something else went wrong along the way. Everything else is healthy.`
      : `${healed.join(', ')} got the videos that were missing today, so the schedule is full again. Nothing needs you.`,
    action: warnings.length ? 'Open the night run log to see what warned.' : null,
    details: warnings.length ? warnings.join(' | ') : null,
  });
  log(r.ok ? '✓ NTFY alert sent.' : '[ntfy] alert not delivered (non-fatal)');
}

log('\n══ SWEEP COMPLETE ══');
log(healed.length ? `  Healed: ${healed.join(', ')}` : '  All channels healthy');
// recycle flow was removed 09-18 — the dead references crashed the run after
// healing (audit F5, 2026-10-23)
warnings.forEach(w => log('  ! ' + w));
log(DRY ? '  (dry-run — nothing was changed)' : '  Sweeper done.');
