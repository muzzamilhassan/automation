// What a Google connect writes for a channel (PC7). A NEW channel starts with
// empty settings and its automatic videos off. A channel we already have keeps
// everything it has; only the sign-in itself (token, handle, counts) is fresh.
const bare = (h) => String(h || '').trim().toLowerCase().replace(/^@/, '');

/** The saved channel this YouTube channel belongs to: by id, else (an old entry with no id) by handle. */
export function findExisting(channels, { channelId, handle }) {
  const list = Array.isArray(channels) ? channels : [];
  return list.find((c) => c.channelId && c.channelId === channelId)
    || list.find((c) => !c.channelId && bare(c.handle) && bare(c.handle) === bare(handle))
    || null;
}

export function connectEntry({ existing = null, fresh }) {
  if (!existing) return { ...fresh, autopilot: false, autopilotStartedAt: null };
  const signIn = {};
  for (const k of ['channelId', 'handle', 'subs', 'tokenSecret', 'tokenSecretSaved', 'connectedAt', 'tokenEnc', 'ytDescription', 'ytKeywords']) {
    if (fresh[k] !== undefined) signIn[k] = fresh[k];
  }
  const { overlayDegraded: _degraded, tokenSecretError: _old, ...kept } = existing;
  return {
    ...kept,
    ...signIn,
    ...(fresh.tokenSecretError ? { tokenSecretError: fresh.tokenSecretError } : {}),
  };
}
