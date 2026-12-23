// #132 — the channel page's "Distribution" card: pure shaping + access logic.
// No imports, no I/O: the routes inject the user, the access check, the store
// and the audit writer, so node --test proves every rule.
//
// Phase 1 (spec D8, EARS S1-9): read-only rows, shadow rows labelled honestly.
// Phase 2 (spec D3, D12; EARS S2-18, S2-19): plain-words status + reason, the
// per-Page "Post to Facebook" switch (owner only), Cancel (queued) and Retry
// (failed) for owner/staff, the Facebook connection summary (owner only).
// Every change is written to the audit log.
// Phase 3 (spec D3; EARS S3-10): the same owner-only, audited switch for
// Instagram ("Post to Instagram"); reasons on Instagram rows say Instagram.

const SLUG_RE = /^[a-z0-9-]{1,60}$/i;
const PLATFORMS = ['facebook', 'instagram', 'tiktok'];
// Platforms that can actually post — the only ones with an on/off switch.
const SWITCHABLE = ['facebook', 'instagram'];

export const STATUS_VIEW = Object.freeze({
  queued: { label: 'Queued', tone: 'plain' },
  awaiting_confirm: { label: 'Waiting for you', tone: 'warn' },
  uploading: { label: 'Posting', tone: 'info' },
  processing: { label: 'Posting', tone: 'info' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  published: { label: 'Published', tone: 'ok' },
  held: { label: 'Held', tone: 'warn' },
  failed: { label: 'Failed', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'plain' },
});

export const PLATFORM_LABEL = Object.freeze({ facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok' });

const REASONS = Object.freeze({
  shadow: 'Shadow mode — nothing is posted',
  kind_not_published: 'Documentaries stay on YouTube',
  switched_off: 'Posting to this Page was switched off',
  daily_limit: 'This Page already had a Reel today — it waits until tomorrow',
  stale_backlog: 'Skipped — not posted within 3 days of its time',
  auth: 'Facebook needs reconnecting',
  account_disconnected: 'Facebook was disconnected',
  cancelled_by_user: 'Cancelled in Studio',
  no_adapter: 'Posting to this platform is not built yet',
  retryable: 'A temporary problem — it will try again',
  rate_limited: 'Facebook asked us to slow down — it will try again',
  terminal_media: 'Facebook refused this video',
  adapter_error: 'An unexpected error — it will try again',
  quota: 'The platform\'s daily posting limit was reached — it waits until tomorrow',
});

// Phase 3: Instagram rows in Instagram words (Facebook's stay as they were).
const INSTAGRAM_REASONS = Object.freeze({
  switched_off: 'Posting to this Instagram account was switched off',
  daily_limit: 'This account already had a Reel today — it waits until tomorrow',
  auth: 'Instagram needs reconnecting — click Reconnect Facebook',
  rate_limited: 'Instagram asked us to slow down — it will try again',
  terminal_media: 'Instagram refused this video',
  quota: 'Instagram\'s daily posting limit was reached — it waits until tomorrow',
});

// Public service S9 (D9): the owner's TikTok rows in TikTok words.
const TIKTOK_REASONS = Object.freeze({
  switched_off: 'Posting to TikTok was switched off for this channel',
  auth: 'TikTok needs reconnecting — connect it again at quarry-studio.vercel.app/app/accounts',
  account_disconnected: 'The TikTok account was disconnected',
  not_confirmed: 'Not confirmed within 7 days — cancelled',
  consent_required: 'Waiting for you to confirm it in the TikTok composer',
  settings_changed: 'TikTok settings changed — open it in the composer and confirm again',
  terminal_media: 'TikTok refused this video',
  rate_limited: 'TikTok asked us to slow down — it will try again',
});

export function reasonFor(cls, platform = 'facebook') {
  if (platform === 'instagram' && INSTAGRAM_REASONS[cls]) return INSTAGRAM_REASONS[cls];
  if (platform === 'tiktok' && TIKTOK_REASONS[cls]) return TIKTOK_REASONS[cls];
  return REASONS[cls] || (cls ? `Stopped (${cls})` : '');
}

const iso = (v) => (v instanceof Date ? v.toISOString() : v ? String(v) : null);

/** Rows → display objects. Only whitelisted fields leave the server (no token material exists on this table anyway). */
export function shapePublications(rows = []) {
  return (Array.isArray(rows) ? rows : []).map((r) => {
    const shadow = Boolean(r?.options && r.options.shadow);
    const real = Boolean(r?.options && r.options.shadow === false);
    const isShadowHold = r?.status === 'held' && r?.last_error_class === 'shadow';
    const view = STATUS_VIEW[r?.status] || { label: String(r?.status || 'Unknown'), tone: 'plain' };
    const cls = r?.last_error_class || null;
    let reason = cls && r?.status !== 'published' ? reasonFor(cls, r?.platform) : '';
    if (reason && r?.status === 'failed' && r?.last_error) reason = `${reason}: ${String(r.last_error).slice(0, 200)}`;
    return {
      id: String(r?.id || ''),
      platform: r?.platform || '',
      platformLabel: PLATFORM_LABEL[r?.platform] || r?.platform || '',
      sourceKind: r?.source_kind || '',
      sourceVideoId: r?.source_video_id || '',
      title: r?.title || '',
      status: r?.status || '',
      statusLabel: isShadowHold ? 'Shadow — not posted' : shadow && r?.status === 'queued' ? 'Shadow — queued' : view.label,
      tone: isShadowHold || shadow ? 'plain' : view.tone,
      shadow,
      reason,
      permalink: typeof r?.permalink === 'string' && /^https:\/\//.test(r.permalink) ? r.permalink : null,
      lastErrorClass: cls,
      attempts: Number(r?.attempts || 0),
      scheduledFor: iso(r?.scheduled_for),
      nextAttemptAt: iso(r?.next_attempt_at),
      publishedAt: iso(r?.published_at),
      canCancel: real && r?.status === 'queued' && !r?.external_handle,
      canRetry: real && r?.status === 'failed',
      createdAt: iso(r?.created_at),
      updatedAt: iso(r?.updated_at),
      // S9 (D9): the owner's TikTok row waits for the composer at /app
      ...(r?.platform === 'tiktok' && r?.status === 'awaiting_confirm' && /^[0-9a-f-]{36}$/i.test(String(r?.id || '')) ? { composeUrl: `/app/compose/${r.id}` } : {}),
    };
  });
}

function shapeDestinations(rows = []) {
  return (Array.isArray(rows) ? rows : []).map((d) => ({
    platform: d.platform,
    platformLabel: PLATFORM_LABEL[d.platform] || d.platform,
    enabled: d.enabled === true,
    linked: Boolean(d.social_account_id),
    accountName: d.account_name || null,
    accountStatus: d.account_status || null,
  }));
}

function connectionSummary(accounts = []) {
  const pages = accounts.filter((a) => a.platform === 'facebook' && a.account_type === 'page');
  const live = pages.filter((a) => a.status !== 'revoked');
  const status = !live.length ? 'none' : live.some((a) => a.status === 'needs_relogin') ? 'needs_relogin' : 'connected';
  // D12 (review #15): each connected Page and its own status
  return { facebook: { status, pages: live.length, pageList: live.map((a) => ({ name: a.display_name || a.external_id, status: a.status })) } };
}

/**
 * GET /api/social/publications?slug= — returns { status, body }.
 * deps: { user, slug, canAccess(user, slug) -> Promise<bool>, getStore() -> Promise<store|null> }
 */
export async function handlePublicationsGet({ user, slug, canAccess, getStore }) {
  if (!user) return { status: 401, body: { error: 'not signed in' } };
  const s = String(slug || '');
  if (!SLUG_RE.test(s)) return { status: 400, body: { error: 'invalid slug' } };
  if (!(await canAccess(user, s))) return { status: 403, body: { error: 'this channel is not linked to your account' } };
  const permissions = { canAct: ['owner', 'staff'].includes(user.role), canManage: user.role === 'owner' };
  const store = await getStore();
  if (!store) return { status: 200, body: { ok: true, slug: s, available: false, publications: [], permissions } };
  const r = await store.listForChannel(s, { limit: 20 });
  if (!r.ok) return { status: 200, body: { ok: false, slug: s, available: false, error: "Can't read distribution records right now", publications: [], permissions } };
  const body = { ok: true, slug: s, available: true, publications: shapePublications(r.publications), permissions };
  if (typeof store.destinationsWithAccounts === 'function') {
    const d = await store.destinationsWithAccounts(s);
    body.destinations = d.ok ? shapeDestinations(d.destinations) : [];
  }
  if (permissions.canManage && typeof store.listAccounts === 'function') {
    const a = await store.listAccounts();
    if (a.ok) body.connection = connectionSummary(a.accounts);
  }
  return { status: 200, body };
}

/**
 * POST /api/social/publications { id, action: 'cancel' | 'retry' } — owner/staff.
 * deps: { user, body, canAccess, getStore, audit(actor, action, detail) }
 */
export async function handlePublicationAction({ user, body = {}, canAccess, getStore, audit = async () => {} }) {
  if (!user) return { status: 401, body: { error: 'not signed in' } };
  if (!['owner', 'staff'].includes(user.role)) return { status: 403, body: { error: 'your role does not allow this' } };
  const action = body && body.action;
  const id = String((body && body.id) || '');
  if (!['cancel', 'retry'].includes(action) || !/^[A-Za-z0-9-]{1,64}$/.test(id)) return { status: 400, body: { error: 'expected { id, action: "cancel" | "retry" }' } };
  const store = await getStore();
  if (!store) return { status: 503, body: { error: 'database unavailable' } };
  const g = await store.getPublication(id);
  if (!g.ok) return g.error === 'not_found' ? { status: 404, body: { error: 'no such post' } } : { status: 503, body: { error: "can't read the post right now" } };
  const p = g.publication;
  if (!(await canAccess(user, p.channel_slug))) return { status: 403, body: { error: 'this channel is not linked to your account' } };
  if (!(p.options && p.options.shadow === false)) return { status: 409, body: { error: 'shadow records cannot be changed' } };
  const r = action === 'cancel' ? await store.cancelPublication(id) : await store.retryPublication(id);
  if (!r.ok) {
    const msg = action === 'cancel' ? 'only a queued post can be cancelled' : 'only a failed post can be retried';
    return r.error === 'not_allowed' ? { status: 409, body: { error: msg } } : { status: 503, body: { error: 'could not save the change' } };
  }
  await audit(user.email || user.role, `social.${action}`, `${p.channel_slug} ${p.platform} ${p.source_video_id}`);
  return { status: 200, body: { ok: true, id, status: r.publication.status } };
}

/**
 * POST /api/social/destinations { slug, platform, enabled } — owner only.
 * Switching ON needs a linked, connected account.
 */
export async function handleDestinationToggle({ user, body = {}, getStore, audit = async () => {} }) {
  if (!user) return { status: 401, body: { error: 'not signed in' } };
  if (user.role !== 'owner') return { status: 403, body: { error: 'only the owner can switch posting on or off' } };
  const slug = String((body && body.slug) || '');
  const platform = body && body.platform;
  const enabled = body && body.enabled;
  if (!SLUG_RE.test(slug) || !SWITCHABLE.includes(platform) || typeof enabled !== 'boolean') return { status: 400, body: { error: 'expected { slug, platform: "facebook" | "instagram", enabled: true|false }' } };
  const store = await getStore();
  if (!store) return { status: 503, body: { error: 'database unavailable' } };
  if (enabled) {
    const d = await store.destinationsWithAccounts(slug);
    const dest = d.ok ? (d.destinations || []).find((x) => x.platform === platform) : null;
    if (!dest || !dest.social_account_id || dest.account_status !== 'connected') {
      return { status: 409, body: { error: platform === 'instagram'
        ? 'This channel\'s Instagram account is not connected — Connect Facebook first (Instagram posts with the same login)'
        : `Connect ${PLATFORM_LABEL[platform]} first — this channel's Page is not connected` } };
    }
  }
  const r = await store.setDestinationEnabled({ channelSlug: slug, platform, enabled, updatedBy: user.email || 'owner' });
  if (!r.ok) return r.error === 'not_found' ? { status: 404, body: { error: 'this channel has no such destination' } } : { status: 503, body: { error: 'could not save the change' } };
  // review #12: posts held while the switch was off go back in the queue
  // (the stale and daily-limit checks still apply, so nothing floods).
  let released = 0;
  if (enabled && typeof store.releaseHeld === 'function') {
    const rel = await store.releaseHeld({ classes: ['switched_off'], channelSlug: slug, platform });
    released = rel.ok ? rel.released : 0;
  }
  await audit(user.email || 'owner', 'social.switch', `${slug} ${platform} ${enabled ? 'on' : 'off'}${released ? ` (${released} held post(s) re-queued)` : ''}`);
  return { status: 200, body: { ok: true, slug, platform, enabled, released } };
}
