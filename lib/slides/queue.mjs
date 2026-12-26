// Slide posts (SL2, SL4, SL6): which script is next, and the queue rows. dbClient = (sql, params) → rows.
export const PLATFORMS = Object.freeze(['facebook', 'instagram']);
export const POST_HOUR_UTC = 17; // 22:00 in Pakistan, midday in New York
export const slideId = (scriptId) => `sl-${String(scriptId)}`;

export function nextPostTime(now) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), POST_HOUR_UTC));
  return d > now ? d : new Date(d.getTime() + 86_400_000);
}

/** The newest used long-video script (≤ 10 days old) when it has no slide post yet, and how many posts came before. */
export async function nextScript(dbClient, slug) {
  const [s] = await dbClient(
    `SELECT id, title, full_render_input FROM scripts
     WHERE channel_id = $1 AND kind = 'doc' AND status = 'consumed' AND created_at > now() - interval '10 days'
     ORDER BY created_at DESC LIMIT 1`, [slug]);
  const made = await dbClient(`SELECT DISTINCT source_video_id FROM publications WHERE channel_slug = $1 AND source_kind = 'slides'`, [slug]);
  if (!s) return { script: null, reason: 'no used long-video script in the last 10 days', nth: made.length };
  if (made.some((m) => m.source_video_id === slideId(s.id))) return { script: null, reason: 'the newest script already has its slide post', nth: made.length };
  return { script: s, nth: made.length };
}

/** Accounts that are switched on and connected. */
export async function slideTargets(store, slug) {
  const d = await store.destinationsWithAccounts(slug);
  if (!d.ok) return { ok: false, targets: [] };
  return { ok: true, targets: (d.destinations || []).filter((x) => PLATFORMS.includes(x.platform) && x.enabled === true && x.social_account_id && x.account_ref && x.account_status === 'connected') };
}

export async function enqueueSlides({ store, slug, targets, scriptId, title, caption, asset, look, alts, now = new Date() }) {
  let created = 0;
  const errors = [];
  for (const t of targets) {
    const r = await store.enqueuePublication({
      channelSlug: slug, platform: t.platform, accountRef: String(t.account_ref), socialAccountId: t.social_account_id,
      sourceKind: 'slides', sourceVideoId: slideId(scriptId), sourceAsset: asset, title, caption,
      options: { shadow: false, look, alts }, scheduledFor: nextPostTime(now),
    });
    if (!r.ok) errors.push(`${t.platform}: ${r.error}`);
    else if (r.created) created++;
  }
  return { ok: errors.length === 0, created, errors };
}
