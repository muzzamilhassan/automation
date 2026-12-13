// #132 Phase 1 (spec D8, EARS S1-9) — pure shaping + access logic for the
// read-only Distribution view. No imports, no I/O: the route injects the user,
// the access check and the store, so node --test proves every rule.

const SLUG_RE = /^[a-z0-9-]{1,60}$/i;

export const STATUS_VIEW = Object.freeze({
  queued: { label: 'Queued', tone: 'plain' },
  awaiting_confirm: { label: 'Waiting for you', tone: 'warn' },
  uploading: { label: 'Uploading', tone: 'info' },
  processing: { label: 'Processing', tone: 'info' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  published: { label: 'Published', tone: 'ok' },
  held: { label: 'Held', tone: 'plain' },
  failed: { label: 'Failed', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'plain' },
});

export const PLATFORM_LABEL = Object.freeze({ facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok' });

const iso = (v) => (v instanceof Date ? v.toISOString() : v ? String(v) : null);

/** Rows → display objects. Only whitelisted fields leave the server (no token material exists on this table anyway). */
export function shapePublications(rows = []) {
  return (Array.isArray(rows) ? rows : []).map((r) => {
    const shadow = Boolean(r?.options && r.options.shadow);
    const isShadowHold = r?.status === 'held' && r?.last_error_class === 'shadow';
    const view = STATUS_VIEW[r?.status] || { label: String(r?.status || 'Unknown'), tone: 'plain' };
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
      permalink: typeof r?.permalink === 'string' && /^https:\/\//.test(r.permalink) ? r.permalink : null,
      lastErrorClass: r?.last_error_class || null,
      attempts: Number(r?.attempts || 0),
      createdAt: iso(r?.created_at),
      updatedAt: iso(r?.updated_at),
    };
  });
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
  const store = await getStore();
  if (!store) return { status: 200, body: { ok: true, slug: s, available: false, publications: [] } };
  const r = await store.listForChannel(s, { limit: 20 });
  if (!r.ok) return { status: 200, body: { ok: false, slug: s, available: false, error: "Can't read distribution records right now", publications: [] } };
  return { status: 200, body: { ok: true, slug: s, available: true, publications: shapePublications(r.publications) } };
}
