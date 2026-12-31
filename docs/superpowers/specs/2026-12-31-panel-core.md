# The panel keeps four things only

Owner order, 31 Dec 2026: keep multi-Gmail login, the scheduler with a better calendar, direct links to published and private videos on each channel's calendar, and each channel's numbers from every platform. Remove everything else. Never remove anything of the TikTok app.

## What stays

- **Calendar** (first page): every channel, one month, the chosen day beside it.
- **A channel page** for each channel: platform numbers, the channel's own calendar, upload times, posts on other platforms (Facebook, Instagram, TikTok).
- **Gmail accounts**: the Gmails that hold the channels, the Gmails that may open the panel, the health of every connected account.
- **Script approval**, opened only from a waiting item on the calendar. Without it a held script could never go out.
- The whole TikTok app: /welcome, /privacy, /terms, /data-deletion, /app/*, /svc-admin, its routes, webhook and keys, and the "Post to TikTok" choice on a channel page.

## Requirements (EARS)

- **PC1** WHEN the calendar loads, THE panel SHALL read each channel's uploads from YouTube itself and show every video in the period as Published, Scheduled, Private or Unlisted.
- **PC2** WHEN a day is chosen, THE panel SHALL list its videos with picture, title, channel, state, date and time, a Watch link and a link that opens it in YouTube Studio.
- **PC3** IF YouTube does not answer for a channel, THEN the calendar SHALL show our own upload records for it and name the channel; it SHALL NOT look empty.
- **PC4** WHEN "Upload times" is pressed, THE panel SHALL open the scheduler of that channel.
- **PC5** THE channel page SHALL show YouTube, Facebook, Instagram, Threads and TikTok, each with its real numbers or "Not connected", never a made-up 0.
- **PC6** WHEN "Connect a Gmail" is pressed, THE panel SHALL start Google's account chooser, so any Gmail can be connected; a link for another browser SHALL also be offered.
- **PC7** WHEN a channel that already works is connected again, THE panel SHALL keep its settings, name in our system and automatic videos exactly as they were.
- **PC8** WHEN a Gmail is allowed into the panel, THE person SHALL be able to sign in with that Gmail; "Full access" and "View and schedule" are the two levels.
- **PC9** Gmail addresses SHALL be kept in the database only, never written to the repository (it is public).
- **PC10** WHEN an old link opens, THE panel SHALL send it to the closest page that stayed.
- **PC11** THE TikTok app and public pages SHALL look and work exactly as before.

Restore point: tag `before-panel-core-2026-12-31`.
