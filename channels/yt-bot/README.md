# Behind The AI Bill

Everything that belongs only to this channel. Its short name in the code is `yt-bot`.

| File | What it is | How it changes |
|---|---|---|
| `channel.json` | the channel's settings, to read | a copy: change settings in the admin panel, it is refreshed every morning |
| `scripts/long.mjs` | finished long videos, used in order, each once | by hand |
| `scripts/shorts.mjs` | finished Shorts, used in order, each once | by hand |
| `thumbnails.mjs` | the thumbnail of each finished video (light diagram, no people, no animals) | add one for every new finished script |
| `rivals.json` | similar channels and search words for the daily check | by hand |
| `branding/` | description text for YouTube, and the maker of the logo and banner | by hand |
| `samples/` | scripts used for test videos and tests | by hand |

Still in shared places: what was already posted (`yt-mcp/state/yt-bot.json`; moves last, see the spec) and the drawing code
of the look (`explainer/remotion/simple/`, `lib/simple-*.mjs`), because other channels may use a look too.
Look: template `simple-explainer`. Rules: very easy words, one voice, no music.
