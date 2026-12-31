// One channel's uploads straight from YouTube, kept 10 minutes so opening the
// calendar never eats the day's YouTube allowance (about 1 unit for 25 videos).
import { unstable_cache } from 'next/cache';
import { ytTokenRaw, ytAccessToken } from './data.mjs';
import { listChannelVideos } from './youtube-videos.mjs';

export const channelVideos = unstable_cache(
  async (slug) => {
    const raw = await ytTokenRaw(slug);
    if (!raw) throw new Error('no YouTube sign-in saved for this channel');
    const token = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return listChannelVideos({ accessToken: await ytAccessToken(token.refresh_token) });
  },
  ['channel-videos-v1'],
  { revalidate: 600 },
);
