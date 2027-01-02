# Two long videos a week, one Short a day

Owner order, 2 Jan 2027: "strict rules set for each channel, 2 long videos in a week and everyday short video". Also: no extra scripts or other extras for now, and a planned second week is saved.

- **WR1** Every channel SHALL have exactly two long-video days and a Short every day (`yt-mcp/cadence.json`, checked by a test).
- **WR2** A week SHALL run from Monday to Sunday in Pakistan time, by the time a video goes public.
- **WR3** WHEN somebody asks for a long video by hand and the week already has two (public, scheduled or coming), THE session SHALL not make it and SHALL say which two there are. `node scripts/week.mjs <slug>` counts them.
- **WR4** Private and removed videos SHALL not count.
- **WR5** IF the panel does not answer, THEN the count SHALL say so and give no number.
- **WR6** The long video and the Short of one channel SHALL not go public at the same minute.

## Days from 3 Jan 2027 (the day a video is made, UTC)
| Channel | Long | Public, Pakistan time |
|---|---|---|
| Stronger By Morning | Wed, Sat | Thu, Sun 00:00 |
| Investor's Compass | Wed, Sun | Thu, Mon 02:30 |
| Money Rulebook | Thu, Sun | Fri, Mon 03:30 |
| Behind The AI Bill | Mon, Thu (was Thu) | Mon, Thu 22:00 |
| Psychology Tested | Thu, Sun (was Sun) | Thu, Sun 20:00; its Short at 21:30 (was 20:00) |

Mon/Thu and Thu/Sun were chosen so that no more long videos than needed share one day of Google's free voice (10 requests a day for each model, new at 13:00 Pakistan time).
Behind The AI Bill had Shorts on Fri, Sat, Sun; Psychology Tested on Tue, Fri.

Undo: `git revert` of the commit that added this file.
