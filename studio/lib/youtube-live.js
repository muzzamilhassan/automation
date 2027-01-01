// One channel's uploads straight from YouTube, kept 10 minutes so opening the
// calendar never eats the day's YouTube allowance (about 1 unit for 25 videos).
// The 10-minute window is part of the key: unstable_cache alone answers the
// first opening after a quiet time with the old copy, however old it is (CR11).
import { unstable_cache } from 'next/cache';
import { ytTokenRaw, ytAccessToken } from './data.mjs';
import { KEEP_SECONDS, listChannelVideos, windowOf } from './youtube-videos.mjs';

const read = unstable_cache(
  async (slug, _window) => {
    const raw = await ytTokenRaw(slug);
    if (!raw) throw new Error('no YouTube sign-in saved for this channel');
    const token = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return listChannelVideos({ accessToken: await ytAccessToken(token.refresh_token) });
  },
  ['channel-videos-v2'],
  { revalidate: KEEP_SECONDS },
);

export const channelVideos = (slug, now = Date.now()) => read(slug, windowOf(now));
