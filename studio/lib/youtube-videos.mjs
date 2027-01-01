// Every upload of one channel as YouTube itself sees it: public, private,
// unlisted or scheduled (PC1). Pure: the caller hands in an access token and
// (in tests) a fake fetch. Cost: 1 + 2 units for each 50 videos.
const API = 'https://www.googleapis.com/youtube/v3';
const PAGE = 50;
export const MAX_VIDEOS = 500;
const SHORT_MAX_SEC = 180;

export function durationSec(iso) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(iso || ''));
  if (!m) return null;
  return Number(m[1] || 0) * 86400 + Number(m[2] || 0) * 3600 + Number(m[3] || 0) * 60 + Number(m[4] || 0);
}

/** videos.list item → { videoId, title, privacy, at, publishAt, durationSec, views, thumb, lane } */
export function videoRow(item) {
  if (!item?.id) return null;
  const st = item.status || {};
  const sn = item.snippet || {};
  const sec = durationSec(item.contentDetails?.duration);
  const publishAt = st.privacyStatus === 'private' && st.publishAt ? st.publishAt : null;
  const views = item.statistics?.viewCount;
  return {
    videoId: item.id,
    title: sn.title || '',
    privacy: st.privacyStatus || 'unknown',
    at: publishAt || sn.publishedAt || null,
    publishAt,
    durationSec: sec,
    views: views == null ? null : Number(views),
    thumb: sn.thumbnails?.medium?.url || sn.thumbnails?.default?.url || null,
    lane: sec == null || sec === 0 ? null : sec <= SHORT_MAX_SEC ? 'short' : 'long',
  };
}

export async function listChannelVideos({ accessToken, fetchImpl = fetch, max = MAX_VIDEOS } = {}) {
  const get = async (path) => {
    const r = await fetchImpl(`${API}/${path}`, { headers: { Authorization: `Bearer ${accessToken}` } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      const e = new Error(`YouTube answered ${r.status}`);
      e.status = r.status;
      e.reason = d?.error?.errors?.[0]?.reason || '';
      throw e;
    }
    return d;
  };
  const me = await get('channels?part=contentDetails&mine=true');
  const uploads = me.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) throw new Error('no YouTube channel behind this sign-in');

  const ids = [];
  let token = '';
  do {
    let page;
    try {
      page = await get(`playlistItems?part=contentDetails&maxResults=${PAGE}&playlistId=${encodeURIComponent(uploads)}${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`);
    } catch (e) {
      // a channel with no upload yet has no uploads list
      if (e.reason === 'playlistNotFound') return [];
      throw e;
    }
    for (const it of page.items || []) if (it.contentDetails?.videoId) ids.push(it.contentDetails.videoId);
    token = page.nextPageToken || '';
  } while (token && ids.length < max);

  const pages = [];
  for (let i = 0; i < ids.length; i += PAGE) pages.push(ids.slice(i, i + PAGE));
  const got = await Promise.all(pages.map((p) => get(`videos?part=status,snippet,contentDetails,statistics&maxResults=${PAGE}&id=${p.join(',')}`)));
  return got.flatMap((d) => d.items || []).map(videoRow).filter(Boolean);
}

/** The word for a video on the calendar. */
export function videoKind(row, now = Date.now()) {
  if (!row) return null;
  if (row.privacy === 'public') return 'published';
  if (row.publishAt && Date.parse(row.publishAt) > now) return 'scheduled';
  return 'private'; // private and unlisted: only people with access or the link
}

/** Put YouTube's own facts on the calendar items that came from these rows. */
export function withYoutubeFacts(items, rows, now = Date.now()) {
  const byId = new Map((rows || []).map((r) => [r.videoId, r]));
  return (items || []).map((it) => {
    const r = it.videoId ? byId.get(it.videoId) : null;
    if (!r) return it;
    return {
      ...it,
      kind: videoKind(r, now),
      privacy: r.privacy,
      views: r.views,
      thumb: r.thumb,
      durationSec: r.durationSec,
      studioUrl: studioUrl(r.videoId),
    };
  });
}

export const studioUrl = (id) => (id ? `https://studio.youtube.com/video/${encodeURIComponent(id)}/edit` : null);

// How long one answer from YouTube is kept, and the number of the window a
// moment falls in: a new window always asks YouTube again (CR11).
export const KEEP_SECONDS = 600;
export const windowOf = (now) => Math.floor(now / (KEEP_SECONDS * 1000));
