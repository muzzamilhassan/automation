# Shorts topic fit — the Shorts trend pick must fit the channel's topic (spec, EARS)

*Follows: [seed-topic-fit-qa.md](../../qa/seed-topic-fit-qa.md) (the documentary lane, 22 Dec) ·
QA: [shorts-topic-fit-qa.md](../../qa/shorts-topic-fit-qa.md).*

## The gap

The documentary lane checks that its trend seed fits the channel (lib/topic-fit.mjs, 22 Dec). The
research-led Shorts lane does not. In `yt-daily.mjs` each Shorts slot takes a trend video from
`researchTrend` (the most-viewed videos of the last 14 days for a niche phrase), in a day-based
rotation, skipping seeds used recently. Nothing checks that the video belongs in the niche.

**Where this lane runs today:** only for a channel whose `shortsSource` is `generated` (the default).
On 23 Dec all five channels are set to `clips` in `yt-mcp/cadence.json` (set 13–15 Dec). Their Shorts
are cut from the documentary, and the documentary seed already passes the topic check. So this change
does nothing on any channel today, even when switched on. It is a guard for any channel that goes back
to `generated` Shorts.

## Words used

- **Waves:** the trend videos `researchTrend` returned for this run (`page.trend.videos`).
- **Fits:** `topicFit(video, kit).fit` from lib/topic-fit.mjs — the same rule the documentary lane
  uses (off-niche markers, then at least one meaningful kit word or one full kit phrase).
- **Today's pick:** the per-slot rotation in `yt-daily.mjs`: start at `dayIdx × slots + slot`, take
  the first wave not used recently and not taken by an earlier slot today; if every wave is used,
  rotate from the same start and take the first wave not on the cool-down list, else the start wave.

## The switch

- **Name:** `shortsTopicFit`, a channel kit key (in the channel's `kit` in the registry,
  `yt-mcp/studio-channels.json`, and its Neon kit row).
- **Values:** `true` turns it on for that channel. Anything else, or no key, is **off**.
- **Default:** off for every channel. This change does not switch it on anywhere.
- **Why a kit key:** the documentary check had no switch (it went live directly). The nearest
  per-channel behaviour switches are kit keys carried by `lib/brand-resolve.mjs` `registryToKit`
  (`plainEnglish`, `hasChapters`). The dry run below shows the reject rate differs a lot per channel
  (24% to 63%), so the owner can turn it on one channel at a time.

## Requirements (EARS)

| ID | Requirement |
|---|---|
| R1 | WHILE the switch is off, THE SHORTS LANE SHALL pick exactly the seed it picks today for every slot, for any waves, used list, cool-down list and earlier slots. It SHALL NOT import lib/topic-fit.mjs and SHALL NOT log a topic-fit line. |
| R2 | WHEN the switch is on and at least one wave fits, THE SHORTS LANE SHALL use today's pick over the fitting waves only, in the same rotation order: a wave that does not fit is skipped and the next candidate is tried. |
| R3 | WHEN the switch is on and every fitting wave is used, THE SHORTS LANE SHALL rotate over the fitting waves only, skipping cooled ones; if every fitting wave is cooled, it SHALL take the first fitting wave from the start position. |
| R4 | WHEN the switch is on and no wave fits, THE SHORTS LANE SHALL pick exactly as today (R1). A channel is never left without a Short because of this check. |
| R5 | WHEN the switch is on and at least one wave is off-niche, THE SHORTS LANE SHALL log one line per run through `fitLogLine`: `[shorts] topic fit: skipped N of M trend videos as off-niche — first: "<title>" (<reason>)`, with ` — none fit, keeping the usual trend pick` added when no wave fits. No line when nothing is skipped. |
| R6 | `fitLogLine` called without the new options SHALL return exactly the documentary lane's line (`[long] …`, `… using the evergreen niche angle`). |
| R7 | Owner-chosen topics (`FACTORY_TOPIC` slot, Topic Desk entries) SHALL NOT be checked. The check covers trend waves only, like the documentary lane (R8 there). |
| R8 | `registryToKit` SHALL carry `shortsTopicFit: true` only when the kit declares exactly `true`; otherwise the key SHALL be absent (undefined) so the merged brand has no switch. |
| R9 | The topic rule SHALL be the one in lib/topic-fit.mjs. The Shorts lane SHALL NOT copy it. The slot pick SHALL live in one pure function (`pickShortSlotSeed`, lib/shorts-seed.mjs) used by `yt-daily.mjs`. |
| R10 | Tests SHALL prove R1–R9 with fixtures only: no network, no YouTube API, no database, no AI call. |

## Dry run on recorded Shorts seeds (offline)

Every Shorts trend seed ever recorded in committed state — `usedTrendSeeds`, `cooldownSeeds` and
`todayTopics` across the git history of `yt-mcp/state/<slug>.json` and `yt-mcp/schedule-state.json` —
judged by each channel's kit as it resolves today (`resolveBrand`). Titles only: state stores no tags,
so a tag that names a niche word could save a few of these. The seeds date from 1–24 Oct 2026 (the
`generated` Shorts era). Behind The AI Bill has no recorded Shorts seeds.

| Channel | Seeds | Kept | Rejected | Main reject pattern |
|---|---|---|---|---|
| Money Rulebook | 22 | 14 | 8 (36%) | money words that are all generic ("Stop Wasting Money: 4 Rules…", "Why Gen Z Struggles to Save Money"), Hindi/Hinglish titles, "11 Kitchen Rules Americans Break…", "…Mother's Halloween Rules at 52…" |
| Investor's Compass | 24 | 9 | 15 (63%) | 11 trading-psychology lines with run-together hashtags ("One losing trade doesn't invalidate a tested strategy #TradingPsychology…"), Korean and Thai titles, "5 Books Every Trader Must Read", a George Soros quote |
| Debt-Free Doctrine | 29 | 15 | 14 (48%) | 7 Indian loan-app / CIBIL-score videos, 3 men's fashion Shorts ("Men, Wear These Colors Together #oldmoney…"), "7 Habits That Kill Your Charisma", "5 Habits That Make a Woman Look Rich…" |
| Quote Quarry | 21 | 16 | 5 (24%) | a Spanish Seneca title, an Epictetus quote ("Freedom Begins When You Let Go…"), a hashtag-only title |

No recorded Shorts seed hit a hard marker (game, glitch, prank, giveaway, music video): every reject
is "no niche word" except one hashtag-only title. Many rejects are fair (loan apps, fashion, kitchen
rules). Some are false rejects: "trader"/"trading" is not an Investor's Compass kit word, and
Epictetus is not a Quote Quarry kit word. A false reject costs only the next candidate; if nothing
fits, R4 keeps today's pick.

On the cached trend lists (`yt-mcp/trends-<slug>.json`, 10 videos each): Money Rulebook 5 fit,
Investor's Compass 8, Debt-Free Doctrine 1, Quote Quarry 9.

## Out of scope

- Switching it on for any channel (owner decision; it is also inert while a channel is on `clips`).
- A panel control for the key.
- Changing the topic rule or the kit vocabularies (for example adding "trading" or "Epictetus").
