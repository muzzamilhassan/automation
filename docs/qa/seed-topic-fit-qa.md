# Spec + QA — documentary seeds must fit the channel's topic (2026-12-22)

## The bug

On 20 Dec, The Money Rulebook (personal finance) built a documentary from the
trend video "How to get INFINITE Money in GTA 6 (NEW) #gta6 #moneyglitch".

How it happened: the documentary lane calls `researchTrend` (trend-research.mjs).
That runs a YouTube search for one of the channel's niche phrases (that day it
was "money tips"), sorted by views over the last 14 days. The lane then took the
first unused video as the seed (`longSeed`). The seed drives the theme, the
audience research brief and the fact-pack searches. Nothing checked whether the
video belonged in the niche, so a gaming video won because it had the most views.

The same weakness shows up in older seeds stored in `yt-mcp/state/*.json`
(`usedLongSeeds`). Investor's Compass took "What Happened to My GTA 6
Investment?", and Debt-Free Doctrine took a music video ("… | MV | OLD MONEY EP")
and "8 Attractive Habits NOBODY Teaches Girls".

## Requirements (EARS)

- **R1:** WHEN the documentary lane picks a trend seed, THE LANE SHALL skip any
  candidate whose title or tags contain an off-niche marker: video games or
  glitches, a prank, a giveaway, a music video, or a title that is mostly
  hashtags.
- **R2:** WHEN a candidate has no off-niche marker, THE LANE SHALL keep it only
  if its title or tags contain at least one meaningful word from the channel kit,
  or one complete multi-word phrase from the kit. Generic words such as "money",
  "rules" and "habits" SHALL NOT count by themselves.
- **R3:** WHEN the kit has no meaningful word and no multi-word phrase, THE LANE
  SHALL skip the R2 check. The R1 markers still apply.
- **R4:** THE LANE SHALL keep the trend order. It SHALL take the first fitting
  candidate that has not been used yet. If every fitting candidate has been
  used, it SHALL take the first fitting one, as the lane already did before this
  change.
- **R5:** WHEN no candidate fits, THE LANE SHALL use no seed and SHALL fall back
  to its existing evergreen theme ("The most searched, most argued-about
  question in <niche> right now …"). The research brief topic and the script
  title hint fall back to the niche as before. There is no new failure mode.
- **R6:** WHEN at least one candidate is skipped, THE LANE SHALL log one line
  with the number skipped, the first skipped title and the reason.
- **R7:** `researchTrend` SHALL keep each video's tags (up to 15) in its result.
  It SHALL NOT make extra API calls or use extra quota, because the tags are
  already in the `videos.list` snippet that it fetches.
- **R8:** WHEN the owner gives the topic (`FACTORY_DOC_TOPIC`), THE LANE SHALL
  behave as before, with no trend pick and no fit check.

## The exact rule (lib/topic-fit.mjs, `topicFit(video, kit)`)

The rule only looks at the video's **title and tags**. It does not read the
description. `researchTrend` does not return the description, and descriptions
are mostly links, sponsor reads and "giveaway" boilerplate, which would cause
false rejects in step 1 and false keeps in step 2.

**Step 1: hard reject.** The candidate is rejected if its title or any of its
tags matches one of these patterns (case does not matter):

| Marker | Pattern (summary) | Why it can't fit any of our channels |
|---|---|---|
| game / glitch | `glitch` anywhere (this catches `#moneyglitch`), `cheat`/`cheats` (but not "cheat sheet"), `mod`/`mods`/`modded`/`modding`, `gameplay`, `gaming`, `gamer`, `speedrun`, `walkthrough`, `let's play` | Gaming content. "Infinite money" in a game is not personal finance |
| game title | `GTA` (also `gta6`, `GTA V`, `GTA 5`), `Grand Theft Auto`, `Fortnite`, `Minecraft`, `Roblox`, `PUBG`, `Call of Duty` | The games that dominate "money" searches |
| prank | `prank`, `pranks`, `pranked`, `pranking` | Entertainment, not a documentary subject |
| giveaway | `giveaway`, `give-away`, `give away` | Promotion bait |
| music video | `official music video`, `official video`, `lyric video` / `lyrics video`, a standalone `MV` | Songs. "OLD MONEY EP" was a music video |
| hashtag-only | fewer than 3 words left once `#hashtags` and `@handles` are removed from the title | Clickbait Shorts. "risk free 👍 #viral #viralreels …" leaves only 2 words |

**Step 2: positive niche signal.** The vocabulary comes from the kit's `niche`,
`niches`, `tags` and `keyword`.

- **Meaningful words:** every kit word except stopwords and the `GENERIC` list.
  Two-letter words count (for example "ai").
- **Generic words:** words like money, rules, habits, tips, life, success,
  mindset, old, quiet, silent, first, build, personal, pay, and so on.
  The full list is in the module. These words also appear in off-niche titles:
  "money" is in "infinite money glitch", and "old" is in "72-Year-Old".
- **Kit phrases:** every multi-word kit entry, split on `&`, `,` and `/`. For
  example "old money", "money habits", "quiet wealth", "pay yourself first",
  "build wealth" and "ai money". A phrase matches when all of its words appear
  next to each other in the title or a tag.
- **Word matching:** words are lowercased, and a trailing plural "s" is dropped
  ("debts" matches "debt"). Words of 5 or more letters also match when one is
  the start of the other, the same rule the fact pack already uses (`inSet`
  from lib/fact-pack.mjs). So "invest" matches "investing", "budget" matches
  "budgeting" and "financially" matches "financial". "investors" does not match
  "investing", because neither word starts with the other.
- **Stopwords** come from the fact pack's `STOP` list (now exported), plus a few
  title fillers such as "vs", "get", "make" and "yourself".

The candidate **fits** when it contains at least one meaningful word, or at
least one complete kit phrase.

**Why there is no "two generic words" rule:** it would keep "I Helped a
72-Year-Old Sweet Potato Seller with 2X Money 😱😱 #shorts" for Debt-Free
Doctrine (old + money). A false reject only costs the next candidate or the
evergreen theme. A false keep puts an off-niche documentary on the channel. So
the rule leans toward rejecting.

### Worked examples (all real seed titles from `usedLongSeeds` or the 20 Dec run)

| Channel | Title | Verdict | Why |
|---|---|---|---|
| Money Rulebook | How to get INFINITE Money in GTA 6 (NEW) #gta6 #moneyglitch | reject | game title `GTA` (it would also fail step 2, because "money" alone does not count) |
| Investor's Compass | What Happened to My GTA 6 Investment? | reject | game title `GTA` |
| Money Rulebook | How to pay off debt fast on a low income | keep | "debt" is a meaningful word |
| Behind The AI Bill | How to pay off debt fast on a low income | reject | the AI kit has no "debt", "pay" or "income" (only "pays", and "pay" is generic) |
| Behind The AI Bill | Are You Ready For The AI Financial Meltdown Coming In 2027? | keep | "ai" |
| Money Rulebook | Why the debt snowball beats every payoff hack | keep | debt, snowball |
| Money Rulebook | The 3 Japanese Money Rules That Make Life Richer | reject | money, rules and life are all generic (a false reject we accept) |
| Money Rulebook | 7 Money Rules to Build Wealth in 2027 | keep | wealth; the phrase "build wealth" |
| Money Rulebook | Telugu title with #moneytips #lifelessons | reject | no kit word; hashtags are single run-together tokens |
| Debt-Free Doctrine | POV: You adopted old money habits — And everything changed | keep | the phrases "old money" and "old money habits" |
| Debt-Free Doctrine | DOCTORX – LILY FLOWER (TUMSE PYAR HUA) \| MV \| OLD MONEY EP (2026) | reject | music video (`MV`) |
| Debt-Free Doctrine | 8 Attractive Habits NOBODY Teaches Girls | reject | "habits" alone is generic |
| Debt-Free Doctrine | I Helped a 72-Year-Old Sweet Potato Seller with 2X Money 😱😱 #shorts | reject | old and money are generic and not next to each other |
| Debt-Free Doctrine | 5 Quiet Wealth Habits That Made Me Financially Free by 40 | keep | wealth; the phrase "quiet wealth" |
| Investor's Compass | risk free 👍 #viral #viralreels #trending #Mindset #Discipline | reject | hashtag-only (2 words) |
| Investor's Compass | Can you last 150 seconds? 📱 #Shorts | reject | no kit word |
| Quote Quarry | Musashi Never Lost a Duel, Then He Wrote Down His Secret | keep | musashi |
| Money Rulebook | Why Your First $100K Is the Hardest #Shorts | keep | "100k", from the kit's own "first $100k blueprint" |
| Money Rulebook | How I saved $100k on an average salary | keep | "100k" ("saved" does not match "saving") |

### Dry run on every real past seed

Every title in `yt-mcp/state/<slug>.json` `usedLongSeeds` (72 titles) was run
against its own channel kit from `yt-mcp/studio-channels.json`:

| Channel | Kept | Rejected | Notable rejects |
|---|---|---|---|
| Money Rulebook | 16 | 13 | the GTA glitch video; Telugu, Russian, Arabic, Indonesian and Spanish titles; "Stop Wasting Vegetables! 8 Freezer Tricks…"; "11 Kitchen Rules…" |
| Investor's Compass | 5 | 7 | "What Happened to My GTA 6 Investment?"; "risk free 👍 #viral…"; "Can you last 150 seconds? 📱 #Shorts"; also the gold-price videos and "The AI Bubble Is A Massive Lie" (not in this kit's words, accepted) |
| Debt-Free Doctrine | 9 | 6 | the "OLD MONEY EP" music video; "8 Attractive Habits NOBODY Teaches Girls"; "Sweet Potato Seller with 2X Money" |
| Quote Quarry | 8 | 6 | a French title; an Indonesian romance story; "The hardships of a girl without sight emotional😭" |
| Behind The AI Bill | 2 | 0 | (none) |

On the cached Money Rulebook trend list (`yt-mcp/trends-money-rulebook.json`,
10 videos for "frugal living rules"), 3 fit. The pick moves from "The 3 Japanese
Money Rules That Make Life Richer" (all generic words) to "The Frugal Rules You
Need in Hard Times".

### Known limits (accepted; rejecting more would hurt real seeds)

- "Market Talk - SNL" still fits Investor's Compass because "market" is a
  meaningful word. Comedy sketches are not on the reject list.
- A finance video titled with "cheat codes" or "glitch" is rejected. The lane
  takes the next candidate.
- A non-English title that contains an English kit word (for example "…
  Minimalist money rules | silent wealth") still fits.

## Log line (R6)

`[long] topic fit: skipped 3 of 10 trend videos as off-niche — first: "How to get INFINITE Money in GTA 6 (NEW) #gta6 #moneyglitch" (game title "GTA")`

When nothing fits, this is added: ` — none fit, using the evergreen niche angle`.
When nothing is skipped, no line is logged.

## QA table

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | R1: the 20 Dec GTA seed is rejected for The Money Rulebook | `node --test tests/topic-fit.test.mjs`, test "R1: the GTA money-glitch title is rejected for a finance kit" | pass |
| 2 | R1: each marker family (glitch, game title, prank, giveaway, music video, hashtag-only) rejects, and "cheat sheet" does not | same file, "R1: every off-niche marker family rejects…" | pass |
| 3 | R1: a marker in the tags alone rejects | same file, "R1: a marker in the tags alone rejects" | pass |
| 4 | R2: a real finance title is kept for a finance kit | same file, "R2: a real finance title is kept for a finance kit" | pass |
| 5 | R2: the same finance title is judged by yt-bot's AI kit (rejected), and an AI title is kept there | same file, "R2: the finance title is judged by the AI kit" | pass |
| 6 | R2: generic words alone ("money", "habits", "old … money") do not count; a kit phrase does | same file, "R2: generic words alone never count; a full kit phrase does" | pass |
| 7 | R2: tags can supply the niche word | same file, "R2: a niche word in the tags counts" | pass |
| 8 | R2: worked examples table above (real past seeds) | same file, "worked examples: real past seeds" | pass (12 titles in that test; the other table rows are checked in the R1/R2 tests) |
| 9 | R3: a kit with no meaningful words skips step 2 but still applies step 1 | same file, "R3: an empty kit vocabulary…" | pass |
| 10 | R4: trend order is kept; used seeds are skipped; all fitting used gives the first fitting one | same file, "R4: …" tests | pass |
| 11 | R5: everything rejected gives no seed, and yt-deepdive still has its evergreen `if (!theme)` fallback | same file, "R5: …" (pure + source pin) | pass |
| 12 | R6: log line text (count, first title, reason, none-fit suffix); no line when nothing is skipped | same file, "R6: …" | pass |
| 13 | R6/R8: yt-deepdive picks through `pickFittingSeed` and logs `fitLogLine`, only on the trend path, after FACTORY_DOC_TOPIC | same file, source pin "yt-deepdive picks the seed through the topic-fit gate" | pass |
| 14 | R7: `researchTrend` returns tags, with the same 1 search + 1 videos.list call | same file, "R7: researchTrend keeps the tags…" (stubbed `google.youtube`, temp cwd) | pass (1 search + 1 videos.list; tags capped at 15) |
| 15 | No regressions: related suites (trend — no separate trend-research suite exists, R7 covers it — deepdive, research-brief, doc-*, facts-first) and the full root suite; every failure also fails on untouched origin/main | `node --test "tests/**/*.test.mjs"` on both trees | pass. Related suites: topic-fit 15/15, review-seams 54/54, doc-template 25/25, research-brief 13/13, facts-first 19/19, deepdive-exit 4/4, doc-days 9/9, doc-title 6/6, doc-script-due 8/8, doc-packaging 7/7, doc-storybook 71/71, doc-visual-layer 30/30; factory-pipeline 8 pass / 5 fail, the same 5 fail on origin/main (CRLF checkout; the edited pin passes on LF-normalised source). Full suite: branch tests 3448, pass 3423, fail 22, skipped 3; origin/main tests 3433, pass 3408, fail 22, skipped 3. Same 22 failing tests on both trees, none new |
| 16 | Live: the next Money Rulebook documentary run logs the `[long] topic fit` line when a gaming/off-niche video tops the trend list, and its seed is a finance video | autopilot run log (manual, after merge) | pending (manual) |
