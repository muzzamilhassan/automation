# Slide posts (swipeable picture posts)

*Owner request, 26 Dec 2026: "these slides designs will be always images, no video… build all three styles on all platforms".*

A slide post is 6–8 pictures (1080×1350) that people swipe: a cover, 4–6 points, an end card. It is made from a long video's approved script. Never a video.

| Platform | How it gets there |
|---|---|
| Facebook | Automatic: a Page post with several photos |
| Instagram | Automatic: a carousel |
| YouTube | By hand. YouTube has no tool for programs to make picture posts, so a ready folder (square pictures + text) is sent to the owner |

## Criteria (EARS)

- **SL1** While the repo variable `SLIDE_POSTS` is unset or `off`, the system shall make, queue and post nothing. Otherwise it lists channel slugs; only those get slide posts.
- **SL2** When the daily run finds a listed channel's newest used long-video script (at most 10 days old) without a slide post, it shall make one post from it. One post per script, ever.
- **SL3** The system shall keep a point only if it names a sentence that is word for word in the script, passes the claim checks (numbers, names, quotes, advice) against that sentence, and a second AI check says the sentence supports it. The cover passes the same checks against the title, the opening and the points. With fewer than 4 points left, or a failed cover, no post is made.
- **SL4** The three styles (magazine, thread, mix) shall take turns per channel, in the channel's own colours.
- **SL5** If a photo is missing for any slide, then no post is made.
- **SL6** When a post is ready, the system shall queue it for each of Facebook and Instagram whose switch is on and whose account is connected, for the next 17:00 UTC (22:00 PKT).
- **SL7** Slide posts shall have their own limit of 1 per account per UTC day, and shall not use or block the clips' slot.
- **SL8** The Facebook post shall be made at most once per row: the photo ids are saved before the post is made, and a run that finds them looks for the post first.
- **SL9** The Instagram carousel shall follow the Reels rules for saved ids, resuming and one replacement. Its pictures are read by Instagram from unpublished copies on the channel's own Facebook Page, which Facebook deletes after 24 hours.
- **SL10** When a channel is taken off the list, its queued slide posts shall be held, not posted.
- **SL11** A dry run shall make the pictures and nothing else: no storage, no queue, no message.
- **SL12** Clips and documentaries shall CONTINUE TO behave exactly as before; slide posts are left out of the Reels numbers.

## Not included

Music (neither platform lets a program add it to picture posts), TikTok, results/statistics for slide posts.
