// #132 public service, slice S8 — the daily svc cleanup (spec N2 Hobby
// guards, D6 retention, D11/SVC-36 leftovers). Thin CLI over the tested
// runSvcCleanup() in studio/lib/svc/svc-deletion.mjs. It touches ONLY svc
// data:
//   1. finishes account deletions a failed request left in 'deleting'
//      (final pass: a TikTok revoke that still fails no longer blocks it);
//   2. deletes blobs that are due — deleted by the creator, 24 h after their
//      posts finished, or never scheduled after 3 days — by stored pathname
//      (no list() calls: Hobby allows 2k advanced operations a month), and
//      marks their rows deleted;
//   3. removes creator sessions that can never be used again.
//   0. (S9, SVC-34) first, with only DATABASE_URL: the OWNER's pipeline
//      TikTok posts still waiting for confirmation after 7 days are
//      cancelled (not_confirmed). Only platform='tiktok', origin='pipeline',
//      status='awaiting_confirm' rows not yet at TikTok — never a Facebook,
//      Instagram or creator row. It runs before the Blob/MASTER_KEY checks
//      because the owner's TikTok needs neither.
//
//   node --env-file=.env scripts/svc-cleanup.mjs            # DRY RUN (default)
//   node --env-file=.env scripts/svc-cleanup.mjs --apply    # really delete
//   --limit N   at most N due media per run (default 200)
//
// Env: DATABASE_URL, SVC_BLOB_READ_WRITE_TOKEN (the svc store's token, never
// the panel's), MASTER_KEY (token decryption, deletion codes),
// SVC_TIKTOK_CLIENT_KEY / SVC_TIKTOK_CLIENT_SECRET (revoke). Missing
// DATABASE_URL, Blob token or MASTER_KEY → a notice and exit 0 (the secrets may not
// exist yet). Logs are public (public repo): counts and 8-character id
// prefixes only.
//
// S7 wiring (2026-12-23): S6's revokeTikTokAccess is passed as `revoke` while
// SVC_TIKTOK_CLIENT_KEY/SECRET are set; without them a revoke is
// 'revoke_unavailable' (no TikTok call) and the final pass still finishes.
import postgres from 'postgres';
import { del } from '@vercel/blob';
import { adaptPostgres } from '../studio/lib/provider-routing.js';
import { makeSvcStore } from '../studio/lib/svc/svc-store.mjs';
import { makeSvcMediaStore } from '../studio/lib/svc/svc-store-media.mjs';
import { makeSocialStore } from '../studio/lib/social/social-store.mjs';
import { decryptToken, tokenAad } from '../studio/lib/social/social-vault.mjs';
import { makeSvcOps, makeDeletionFlow, runSvcCleanup } from '../studio/lib/svc/svc-deletion.mjs';
import { revokeTikTokAccess } from '../studio/lib/svc/tiktok-api.mjs';
import { cancelUnconfirmedTikTok } from '../studio/lib/social/tiktok-destination.mjs';

const APPLY = process.argv.includes('--apply');
const limitArg = process.argv.indexOf('--limit');
const LIMIT = limitArg > 0 ? Number(process.argv[limitArg + 1]) : 200;
const log = (m) => console.log(m);
const quietWarn = () => {}; // store warnings can quote values; the summary line reports errors

const url = process.env.DATABASE_URL || '';
if (!url.startsWith('postgres://') && !url.startsWith('postgresql://')) {
  log('::notice::svc cleanup skipped: DATABASE_URL is not set');
  process.exit(0);
}

// 0) S9 / SVC-34: the owner's TikTok posts not confirmed within 7 days (database only)
let s9Failed = false;
{
  let s9;
  try {
    s9 = postgres(url, { ssl: 'require', max: 1, prepare: false, idle_timeout: 20, connect_timeout: 15 });
    const r = await cancelUnconfirmedTikTok({ dbClient: adaptPostgres(s9), apply: APPLY, now: new Date() });
    if (r.ok) log(`[svc-cleanup] ${APPLY ? 'cancelled' : 'would cancel'} ${r.count} owner TikTok post(s) not confirmed within 7 days`);
    else { s9Failed = true; log('[svc-cleanup] not-confirmed check failed (database unavailable)'); }
  } catch {
    s9Failed = true;
    log('[svc-cleanup] not-confirmed check failed (database unavailable)');
  } finally {
    if (s9) await s9.end({ timeout: 5 }).catch(() => {});
  }
}
const blobToken = process.env.SVC_BLOB_READ_WRITE_TOKEN || '';
if (!blobToken) {
  log('::notice::svc cleanup skipped: SVC_BLOB_READ_WRITE_TOKEN is not set (add the GitHub secret first)');
  process.exit(0);
}
// Without MASTER_KEY no TikTok token can be read, so the final pass would
// delete accounts without asking TikTok to revoke them. Don't run at all.
if (!process.env.MASTER_KEY) {
  log('::notice::svc cleanup skipped: MASTER_KEY is not set (add the GitHub secret first)');
  process.exit(0);
}
if (!Number.isInteger(LIMIT) || LIMIT < 1) {
  log('invalid --limit (need a whole number >= 1)');
  process.exit(1);
}

let sql;
let code = 0;
try {
  sql = postgres(url, { ssl: 'require', max: 1, prepare: false, idle_timeout: 20 });
  const dbClient = adaptPostgres(sql);
  const ops = makeSvcOps({ dbClient, warn: quietWarn });
  const mediaStore = makeSvcMediaStore({ dbClient, warn: quietWarn });
  const socialStore = makeSocialStore({ dbClient, warn: quietWarn });
  const blobDel = (pathnames, { token }) => del(pathnames, { token });
  const flow = makeDeletionFlow({
    ops, mediaStore, socialStore, svcStore: makeSvcStore({ dbClient, warn: quietWarn }), env: process.env,
    // S6's revoke while our TikTok keys exist (S7 wiring); otherwise revoke_unavailable
    revoke: process.env.SVC_TIKTOK_CLIENT_KEY && process.env.SVC_TIKTOK_CLIENT_SECRET ? revokeTikTokAccess : undefined,
    decrypt: decryptToken, tokenAad, blobDel, blobToken, log,
  });
  const r = await runSvcCleanup({ ops, mediaStore, flow, blobDel, blobToken, apply: APPLY, limit: LIMIT, log });
  if (!r.ok || s9Failed) code = 1;
} catch {
  log('[svc-cleanup] failed (database or Blob unavailable)');
  code = 1;
} finally {
  if (sql) await sql.end({ timeout: 5 }).catch(() => {});
}
process.exit(code);
