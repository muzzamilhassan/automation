// #132 Phase 1 (spec D3, D4, D5; EARS S1-1..S1-4) — the ONE call the YouTube
// lanes make after an upload is recorded: "this video exists; note where it
// should be distributed".
//
//   SOCIAL_V2 unset / 'off' → returns immediately, zero DB calls (S1-4).
//   SOCIAL_V2 = 'shadow'    → one `publications` row per destination the
//                             registry resolves, status 'queued',
//                             options.shadow = true (S1-1). Nothing is posted:
//                             the Phase 1 publisher only has a dry-run adapter.
//
// FAIL-OPEN (S1-3): enqueueSafe() never throws and never waits longer than
// its timeout — a dead Neon, a bug here, or a hung connection cannot fail,
// delay or change a YouTube run. Errors become one warn per class.
//
// Phase 2 (spec D4, D6; EARS S2-5, S2-6):
//   SOCIAL_V2 = 'live'      → a REAL row (options.shadow = false, scheduled at
//                             the YouTube go-public time) only for a Short or
//                             clip whose destination is switched on and linked
//                             to a connected account; every other destination
//                             still gets a shadow row. A documentary for
//                             Facebook is written held / kind_not_published.
//
// Phase 3 (spec D2; EARS S3-2): the channel list has no Instagram handles,
// so in 'live' the database is the source for them — every `instagram`
// channel_destinations row (seeded by Connect Facebook) is added as a target
// with the same live/shadow rule. Facebook still comes only from the channel
// list, and shadow/off modes are unchanged (no extra DB read).
//
// Public service S9 (spec D9; EARS SVC-33, SVC-34): in 'live', a Short or
// clip for a channel whose TikTok destination the owner linked in the
// Distribution card (switched on, a connected account owned by a Quarry
// Studio creator — the operator) gets ONE real row that WAITS for the owner:
// origin 'pipeline', creator_id = the account's creator, status
// 'awaiting_confirm', no consent, the TikTok caption, scheduled at the
// go-public time — plus ONE ntfy push with the composer link. The publisher
// never claims an awaiting_confirm row; the owner's tap in the composer is
// the consent. Without such a destination (every channel today) nothing here
// runs: no extra SQL, same rows, same lines (tests/social-enqueue-s9-pin).
//
// Bytes (D3): the source of truth is the GitHub Release archive the lanes
// already write (`archive-YYYY-MM` / `<videoId>.mp4`); a row records that
// asset when the lane archived the file, else null (e.g. documentaries).
import { PLATFORMS } from './social-store.mjs';
import { buildCaption } from './caption.mjs';

export const SOCIAL_V2_MODES = ['off', 'shadow', 'live'];
// D4: only these are posted for real (documentaries stay on YouTube).
export const LIVE_KINDS = ['short', 'clip'];
export const ENQUEUE_TIMEOUT_MS = 15_000;
// Phase 3 (D2): platforms whose destinations come from the database in live mode.
export const DB_SOURCED_PLATFORMS = ['instagram'];
// Documentaries are never posted to these (Phase 2 D4, Phase 3).
const HOLD_DOC_PLATFORMS = ['facebook', 'instagram'];
// S9 (D9): the owner's composer for one pipeline TikTok row.
export const COMPOSE_BASE = 'https://quarry-studio.vercel.app/app/compose/';
export const NOTIFY_TIMEOUT_MS = 8_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v) => typeof v === 'string' && UUID_RE.test(v);
export const composeLink = (publicationId) => (isUuid(publicationId) ? COMPOSE_BASE + publicationId : null);

export function socialMode(env = process.env) {
  const v = String(env.SOCIAL_V2 || 'off').trim().toLowerCase();
  return SOCIAL_V2_MODES.includes(v) ? v : 'off';
}

/** Registry destinations → [{ platform, accountRef }] (only platforms we distribute to). */
export function destinationTargets(dest = {}) {
  const out = [];
  if (dest.fbPageId) out.push({ platform: 'facebook', accountRef: String(dest.fbPageId) });
  if (dest.igHandle) out.push({ platform: 'instagram', accountRef: String(dest.igHandle) });
  if (dest.tiktokHandle) out.push({ platform: 'tiktok', accountRef: String(dest.tiktokHandle) });
  return out.filter((t) => PLATFORMS.includes(t.platform));
}

export function archiveAssetFor(videoId, at = new Date()) {
  return { tag: 'archive-' + at.toISOString().slice(0, 7), name: `${videoId}.mp4` };
}

/**
 * Core (throws only on programmer error in deps; enqueueSafe wraps it).
 * deps: { getStore, destinationsFor, now, env }
 */
export async function enqueueForVideo(input = {}, deps = {}) {
  const env = deps.env || process.env;
  const mode = socialMode(env);
  if (mode === 'off') return { ok: true, skipped: 'off', created: 0, existing: 0 };
  const { slug, videoId, kind = 'short', title = null, description = null, archived = false, jobId = null, publishAt = null } = input;
  if (!slug || !videoId) return { ok: false, error: 'slug_and_video_id_required', created: 0, existing: 0 };
  const now = typeof deps.now === 'function' ? deps.now : () => new Date();

  const destinationsFor = deps.destinationsFor || (await import('../registry.mjs')).destinationsFor;
  const targets = destinationTargets(destinationsFor(slug) || {});
  if (!targets.length && mode !== 'live') return { ok: true, skipped: 'no_destinations', created: 0, existing: 0 };

  const getStore = deps.getStore || (async () => (await import('./social-store.mjs')).getSocialStore({ warn: deps.warn }));
  const store = await getStore();
  if (!store) return { ok: false, error: 'db_unavailable', created: 0, existing: 0 };

  // Phase 3 (D2): in live, the database adds Instagram (never seeded from here).
  const dbOnly = new Set();
  let tiktok = null;
  if (mode === 'live') {
    const d = await store.destinationsWithAccounts(slug);
    for (const x of (d.ok ? d.destinations || [] : [])) {
      if (!DB_SOURCED_PLATFORMS.includes(x.platform) || !x.account_ref || targets.some((t) => t.platform === x.platform)) continue;
      targets.push({ platform: x.platform, accountRef: String(x.account_ref) });
      dbOnly.add(x.platform);
    }
    // S9 (D9): the owner's TikTok, only when linked in the picker (no extra SQL otherwise)
    tiktok = LIVE_KINDS.includes(kind) ? await pipelineTikTok(store, d) : null;
    if (tiktok) {
      const i = targets.findIndex((t) => t.platform === 'tiktok');
      if (i > -1) targets.splice(i, 1);
      targets.push({ platform: 'tiktok', accountRef: tiktok.accountRef });
      dbOnly.add('tiktok');
    }
    if (!targets.length) return { ok: true, skipped: 'no_destinations', created: 0, existing: 0 };
  }

  const sourceAsset = archived ? archiveAssetFor(videoId, now()) : null;
  const caption = [title, description].filter(Boolean).join('\n\n') || null;
  let created = 0, existing = 0, live = 0;
  const errors = [];
  const waiting = [];
  for (const t of targets) {
    if (!dbOnly.has(t.platform)) await store.seedDestination({ channelSlug: slug, platform: t.platform, accountRef: t.accountRef });
    const row = tiktok && t.platform === 'tiktok'
      ? tiktokRowFor({ tiktok, title, description, publishAt, now })
      : mode === 'live'
        ? await liveRowFor({ store, slug, target: t, kind, publishAt, now })
        : { options: { shadow: true } };
    const r = await store.enqueuePublication({
      channelSlug: slug, platform: t.platform, accountRef: t.accountRef,
      sourceKind: kind, sourceVideoId: videoId, jobId, sourceAsset, title, caption, ...row,
    });
    if (!r.ok) errors.push(`${t.platform}: ${r.error}`);
    else if (r.created) created++;
    else existing++;
    if (r.ok && r.created && row.options.shadow === false && row.status !== 'held' && row.status !== 'awaiting_confirm') live++;
    if (r.ok && r.created && row.status === 'awaiting_confirm' && r.publication && r.publication.id) waiting.push(r.publication.id);
  }
  for (const id of waiting) await notifyOwner({ slug, title, id, env, deps });
  return { ok: errors.length === 0, mode, created, existing, live, errors, ...(waiting.length ? { confirm: waiting.length } : {}) };
}

/**
 * S9 (D9): the channel's TikTok destination when the owner linked it in the
 * picker — switched on, a connected TikTok account owned by a creator (the
 * operator; the picker only offers the operator's accounts). Reads the
 * account only when such a destination exists. → { accountRef, accountId, creatorId } | null
 */
async function pipelineTikTok(store, d) {
  const dest = (d && d.ok ? d.destinations || [] : []).find((x) => x.platform === 'tiktok' && x.enabled === true && x.social_account_id && x.account_ref && x.account_status === 'connected');
  if (!dest) return null;
  const a = await store.getAccount(dest.social_account_id);
  const acc = a && a.ok ? a.account : null;
  if (!acc || acc.platform !== 'tiktok' || acc.status !== 'connected' || !isUuid(acc.creator_id)) return null;
  return { accountRef: String(dest.account_ref), accountId: dest.social_account_id, creatorId: acc.creator_id };
}

/** S9 (D9, SVC-33): the owner's TikTok row waits for the composer (no consent yet). */
function tiktokRowFor({ tiktok, title, description, publishAt, now }) {
  const at = publishAt ? new Date(publishAt) : null;
  return {
    options: { shadow: false },
    status: 'awaiting_confirm',
    socialAccountId: tiktok.accountId,
    creatorId: tiktok.creatorId,
    caption: buildCaption({ title: title || '', description: description || '' }, { platform: 'tiktok' }) || null,
    scheduledFor: at && !Number.isNaN(at.getTime()) ? at : now(),
  };
}

/**
 * S9 (D9, D12): ONE push to the owner's ntfy topic. The push title (which
 * sendAlert logs) names only the channel; the video title is in the body.
 * Bounded and never throws: a dead ntfy can't fail or stall enqueue.
 */
async function notifyOwner({ slug, title, id, env, deps }) {
  const url = composeLink(id);
  if (!url) return;
  let timer;
  try {
    const notify = typeof deps.notify === 'function' ? deps.notify : (await import('../ntfy-alert.mjs')).sendAlert;
    await Promise.race([
      Promise.resolve().then(() => notify({
        kind: 'info',
        channel: slug,
        title: 'TikTok clip waiting for you',
        message: [
          `"${String(title || 'New clip').slice(0, 120)}" is ready for TikTok. Nothing is posted until you open it, choose who can see it and tap Post.`,
          "If you don't confirm it within 7 days, it is cancelled.",
        ],
        url,
        urlLabel: 'the TikTok composer',
        topic: env.NTFY_TOPIC,
      })).catch(() => {}),
      new Promise((resolve) => { timer = setTimeout(resolve, deps.notifyTimeoutMs ?? NOTIFY_TIMEOUT_MS); }),
    ]);
  } catch { /* a push failure never touches the rows or the YouTube run */ } finally {
    clearTimeout(timer);
  }
}

/**
 * D4: what a destination gets in live mode. A Facebook (or, Phase 3,
 * Instagram) documentary is held;
 * a Short/clip is real only when the switch is on and the linked account is
 * connected; anything else stays a shadow row (identical to Phase 1).
 */
async function liveRowFor({ store, slug, target, kind, publishAt, now }) {
  if (HOLD_DOC_PLATFORMS.includes(target.platform) && kind === 'doc') {
    return { options: { shadow: false }, status: 'held', lastErrorClass: 'kind_not_published' };
  }
  if (!LIVE_KINDS.includes(kind)) return { options: { shadow: true } };
  const d = await store.destinationsWithAccounts(slug);
  const dest = d.ok ? (d.destinations || []).find((x) => x.platform === target.platform) : null;
  if (!dest || dest.enabled !== true || !dest.social_account_id || dest.account_status !== 'connected') return { options: { shadow: true } };
  const at = publishAt ? new Date(publishAt) : null;
  return {
    options: { shadow: false },
    socialAccountId: dest.social_account_id,
    scheduledFor: at && !Number.isNaN(at.getTime()) ? at : now(),
  };
}

/**
 * Lane entry point. Never throws, never blocks longer than timeoutMs,
 * logs one line. Returns the summary (or { ok:false, error }).
 */
export async function enqueueSafe(input = {}, deps = {}) {
  const log = typeof deps.log === 'function' ? deps.log : (m) => console.log(m);
  const warn = typeof deps.warn === 'function' ? deps.warn : (m) => console.warn(m);
  const timeoutMs = deps.timeoutMs ?? ENQUEUE_TIMEOUT_MS;
  if (socialMode(deps.env || process.env) === 'off') return { ok: true, skipped: 'off', created: 0, existing: 0 };
  let timer;
  try {
    const result = await Promise.race([
      enqueueForVideo(input, { ...deps, warn }),
      new Promise((resolve) => { timer = setTimeout(() => resolve({ ok: false, error: 'timeout', created: 0, existing: 0 }), timeoutMs); }),
    ]);
    if (result.ok && !result.skipped) log(`  [social] ${result.mode === 'live' ? `live (${result.live} to post)` : 'shadow'}: ${result.created} new, ${result.existing} already queued for ${input.videoId}${result.confirm ? `, ${result.confirm} waiting for you on TikTok` : ''}`);
    else if (!result.ok) warn(`  [social] enqueue skipped (${result.error || (result.errors || []).join('; ')}) — YouTube unaffected`);
    return result;
  } catch (e) {
    warn(`  [social] enqueue skipped (${String(e && e.message ? e.message : e).slice(0, 120)}) — YouTube unaffected`);
    return { ok: false, error: 'exception', created: 0, existing: 0 };
  } finally {
    clearTimeout(timer);
  }
}
