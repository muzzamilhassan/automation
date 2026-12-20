# M0 baseline — how well today's long videos match pictures to words (2026-12-19)

*Milestone M0 of [the visual storytelling plan](../research/script-to-visual-storytelling-engine.md) (§18).
Spec: [2026-12-19-visual-storytelling-m0-baseline.md](../superpowers/specs/2026-12-19-visual-storytelling-m0-baseline.md) ·
QA: [visual-baseline-m0-qa.md](../qa/visual-baseline-m0-qa.md).*

**Read-only.** M0 changed nothing in production:
- no workflow on `main`, template, prompt, database row or upload was touched;
- the database was read through a read-only session;
- nothing was pushed to `main`.

---

## 0. Which code and data this report describes

| Item | Value |
|---|---|
| Production code audited | `origin/main` at **`c061e2e1`** ("ci(#132): Phase 2 step C — social publisher runs every 20 min"). M0 did not change it. |
| M0 branch | **`visual-m0`** (worktree `.claude/worktrees/visual-storytelling`), based on `c061e2e1` |
| M0 commits pushed to `origin/visual-m0` | `c1e7b8d7` measuring tools, spec, QA, plan · `a9e0d841` fade detection, sentence-sized timing test, page layout · `0ee71f64` Edge retries, separate timing artifact |
| This report | committed on `visual-m0` **locally only**, not pushed (the owner asked to approve first) |
| Measurement run used | GitHub Actions run **50516824179** (workflow `visual-baseline-m0`, commit `a9e0d841`) → artifact `visual-baseline-m0` |
| Timing-test run used | Run **50517912260** (commit `0ee71f64`) → artifact `visual-baseline-m0-alignment` |
| Superseded runs | Run 50514344867 (commit `c1e7b8d7`): missed fades and found 1–5 shots in some videos; its timing test used over-long "sentences". Not used for any number below except where stated. |
| Owner labels | `C:\Users\hp\Documents\visual-baseline-2026-12\labels.json`, last saved 2026-12-19 18:31:58 UTC. That folder also holds the stills, opening clips and `manifest.json` (outside git). |
| Local `main` checkout | 116 commits behind `origin/main`. Not used. |

Why the measuring ran on GitHub:
- On the evening of 19 Dec the laptop downloaded at about 22–38 KB/s. One 23 MB render took 10 min 13 s, and a GitHub release download ran at 22.5 KB/s.
- The 10 renders total about 1.5 GB.
- The runner fetched all 10 in 43 s, so only the 9 MB of results came back to the laptop.
- The workflow runs only on pushes to `visual-m0`, with `actions: read` and `contents: read` permissions.

---

## 1. Summary

**Verified:**
1. **Static time is high everywhere except Quote Quarry.** "Static" means 4 s or more with no visible change.
   - The 3 videos on the old `money-flow-diagram` template: 89–93% of running time.
   - Editorial decks: 51–61%.
   - Money Rulebook: 57–59%.
   - Quote Quarry: 0%.
2. **The owner's scene labels carry no shot-by-shot signal.**
   - Of 109 shots: 22 "Partly" (20%), 87 "Can't tell" (80%), 0 "Fits", 0 "Doesn't fit".
   - Answers are identical within each channel: all yt-bot shots "Partly", all shots of the other four channels "Can't tell".
   - The set cannot serve as the calibration set M0 was meant to produce.
3. **Openings — the owner said no opening tells the same story in pictures and words.**
   - 6 of 10 "No" and 4 of 10 "Partly"; none "Yes".
   - The "keep watching" score was given for 1 of 10 videos (a 2 out of 5).
4. **Narration timing** (production aligner, Edge voice as ground truth, one channel):
   - 93% of words recognised.
   - After removing a constant 113 ms reference offset, the typical error is 56 ms.
   - 1 word in 10 is off by about 149 ms or more.
5. **No retention curve** is stored for any of the 10 videos.
6. **Run times:** the Quote Quarry pipeline step took 74.8 and 76.6 min. Behind The AI Bill and Money Rulebook took about 63–65 min on their latest runs.
7. **Gemini** answered 2 of 25 script-generation calls on 18 Dec. Groq carried most calls that week.

**Not established:**
- the rate at which pictures fit their words;
- the asset-level repeat rate;
- timing accuracy for Kokoro, the voice live long videos actually use;
- why so many shots were "Can't tell".

---

## 2. What was measured, and how

### 2.1 The 10 videos
These are the two most recent long-video run artifacts per live channel, kept 30 days by GitHub. Templates and YouTube
ids come from Neon `scripts` (read-only); run times from the GitHub Actions jobs API.

| Video (folder) | YouTube id | Script date | Template @ version | Length | Pipeline step time¹ |
|---|---|---|---|---|---|
| yt-bot-49984897508 — "Who Really Pays for AI Infrastructure?" | `cvp_OBTYaww` | 17 Dec | editorial-deck @ 1.10.0 | 16:06 | 63 min 12 s |
| yt-bot-49310841171 — "Who Really Pays the AI Data Center Power Bill?" | `2AFB24MD-Dk` | 14 Dec | editorial-deck @ 1.1.0 | 6:39 | 28 min 41 s |
| debt-free-doctrine-50225846661 — "How Early Arrival Secures Quiet Wealth" | `fIGc836cx3Y` | 18 Dec | editorial-deck-dark @ 1.6.0 | 17:20 | 52 min 15 s |
| debt-free-doctrine-49213404634 — "The Silent Rules That Keep Wealth Invisible" | `Wtxiw0FviQA` | 14 Dec | money-flow-diagram @ 1.0.0 | 7:23 | 20 min 50 s |
| investors-compass-49711341387 — "The Hidden Clock Behind Quality Investing" | `yowVRjfiKLc` | 16 Dec | money-flow-diagram @ 1.0.0 | 7:41 | 22 min 12 s |
| investors-compass-49072375179 — "The Hidden Rules That Made Warren Buffett a Legend" | `QY82U8H1F-s` | 13 Dec | money-flow-diagram @ 1.0.0 | 6:55 | 19 min 15 s |
| money-rulebook-49972913296 — "The First Balance Sheet: Building Real Net Worth" | `jl27_xSyko4` | 17 Dec | red-flags-explained @ 1.3.0 | 11:46 | 64 min 46 s |
| money-rulebook-49074899413 — "The Six Silent Rules That Keep Money Quiet" | `BCksCy_65FA` | 13 Dec | red-flags-explained @ 1.2.0 | 7:33 | 34 min 28 s |
| quotequarry-49707075872 — "When Love Turns to Doubt…" | `WY22VdArmjQ` | 16 Dec | old-verses-storybook @ 1.1.0 | 5:53 | 74 min 46 s |
| quotequarry-48934342682 — "The Hidden Mechanics of Unshakable Respect" | `-9kv8mOqN_Q` | 12 Dec | old-verses-storybook @ 1.1.0 | 8:37 | 76 min 38 s |

¹ This is the whole "Channel Pipeline" step, which includes the clips/Shorts phase. The documentary child process's own
time, which has the 75-min `DOC_TIMEOUT_MS` limit, was **not** separated out.

**Limits on what the sample represents:**
- 3 of the 10 videos (Debt-Free Doctrine 14 Dec, Investor's Compass 13 and 16 Dec) used the old `money-flow-diagram`
  template. That template is no longer assigned to those channels.
- Investor's Compass has **no** video on its current template (`editorial-deck-dark`) in this sample.
- Debt-Free Doctrine has one (18 Dec, version 1.6.0).
- The yt-bot 14 Dec video predates the 15–16 Dec editorial-deck fixes.

### 2.2 Shots and static time (tool `scripts/visual-baseline.mjs`)
One ffmpeg decode per video:
- Money Rulebook and Quote Quarry were measured on the caption-free render (`lf-clean-*`); the others on `lf-*`.
- Scene score per frame at 10 fps, 320 px wide.
- `freezedetect` at n=0.003, d=4 s.
- 32×32 grayscale frames at 2 fps for perceptual hashes.

**Cuts** come from two detectors:
- **Score peaks.** A local peak (±0.3 s) of at least 0.03 and at least 4× the median of the surrounding ±1 s.
  - A fixed threshold of 0.30 found **0** cuts on the white deck.
  - Deck cuts scored 0.04–0.11; the 99th percentile of all frames there is 0.016.
- **Fades.** The perceptual hash moves more than 26 bits from the shot's first frame and stays there 1.5 s. This
  counts only where no score cut lies within 2 s.
  - Added because the first run found 1–5 shots in the `money-flow-diagram` videos.
  - Calibration on the yt-bot 14 Dec deck: hash distance across known cuts was 14–22+ (median 22); within shots,
    p99 22 and max 24.

Other settings: shots shorter than 0.8 s are merged. Narration per shot is every SRT cue at least half inside the shot,
or covering half of it. **The detectors were checked by eye only on the yt-bot 14 Dec video.**

### 2.3 Labelling sample and page
**Sample per video:** every shot starting in the first 30 s (cap 8), plus 8 later shots of at least 1 s, drawn with a
fixed seed (the folder name). Result: 109 shots — 34 opening, 75 later.

**Page:** each shot showed 3 stills (start, middle large, end) and the narration text. **It had no audio or motion.**
Each video also had its first 30 s as a playable clip (with captions where the captioned render exists) and two
questions.

Unit tests: `tests/visual-baseline.test.mjs`, 21/21.

### 2.4 Repeats
- 64-bit DCT perceptual hash of each shot's middle frame.
- Two non-adjacent shots within 8 bits count as a "repeat".
- Frames with almost no detail (pixel std < 6) are ignored.
- Compared within each video and across the channel's two videos.

### 2.5 Narration timing test (tool `scripts/alignment-error.py`)
**What it runs:**
- The **production** path in `explainer/voice_lines.py`: `human_tts()` with `whisper_aligner()` (faster-whisper
  `tiny.en`, int8, CPU), followed by `map_to_script`.
- The voice is **Edge** (`en-US-AndrewNeural`, mood "warm"). Edge reports each word's start (WordBoundary), and those
  times are the ground truth.
- Text: the first 40 sentence-sized chunks (~20 words each, 918 words) of the yt-bot 17 Dec narration, rebuilt from
  SRT cues. The SRTs carry no punctuation.
- Each aligned word start is compared with Edge's start for the same word: 877 words matched.

**The offset correction:**
- The median signed error is +113 ms: aligned starts land 113 ms after Edge's reported starts.
- An independent check found the cause in the reference:
  - In the decoded Edge MP3, sound starts **153.5 ms** (median, CI run) after Edge's reported first-word time.
  - A local check on 5 other sentences gave 149.5–164.9 ms.
  - This comes from the MP3 padding plus the soft start of the first sound.
- So most of the 113 ms is the reference, not the aligner. The **spread** is the error around that constant:
  |error − 113 ms|.
- **Assumption, not verified:** that the offset is constant. The method cannot separate a constant bias of the aligner
  itself from the reference offset. The two numbers (113 vs 153.5 ms) suggest aligned starts sit somewhat before
  audible onset, but the onset threshold (|amplitude| > 0.02) is approximate.

---

## 3. Results — verified measurements

### 3.1 Shots and static time (all shots, not only the sample)

| Video | Template | Shots | Median shot | Static time (share) | Longest static stretch | Score-peak cuts / fade boundaries found |
|---|---|---|---|---|---|---|
| yt-bot 17 Dec | editorial-deck 1.10.0 | 115 | 7.8 s | 494 s (51.1%) | 23.1 s | 110 / 17 |
| yt-bot 14 Dec | editorial-deck 1.1.0 | 40 | 8.5 s | 241 s (60.5%) | 19.7 s | 38 / 4 |
| DFD 18 Dec | editorial-deck-dark 1.6.0 | 119 | 7.6 s | 577.9 s (55.5%) | 17.9 s | 114 / 24 |
| DFD 14 Dec | money-flow-diagram 1.0.0 | 9 | 49.5 s | 405 s (91.3%) | 37.5 s | 4 / 5 |
| IC 16 Dec | money-flow-diagram 1.0.0 | 7 | 60.5 s | 411.4 s (89.2%) | 37.3 s | 0 / 6 |
| IC 13 Dec | money-flow-diagram 1.0.0 | 8 | 50 s | 386.9 s (93.2%) | 36.1 s | 1 / 7 |
| MR 17 Dec | red-flags-explained 1.3.0 | 127 | 5.2 s | 400 s (56.6%) | 13.0 s | 136 / 122 |
| MR 13 Dec | red-flags-explained 1.2.0 | 77 | 5.7 s | 265.9 s (58.8%) | 12.9 s | 78 / 73 |
| QQ 16 Dec | old-verses-storybook 1.1.0 | 37 | 5.8 s | 0 s (0%) | 0 | 31 / 16 |
| QQ 12 Dec | old-verses-storybook 1.1.0 | 53 | 6.6 s | 0 s (0%) | 0 | 41 / 23 |

Fade boundaries count only where no score cut lies within 2 s. Shots shorter than 0.8 s are then merged, so
shots can be fewer than cuts + 1 (Money Rulebook). The tool's `detect.fadeOnly` field is computed as
shots − 1 − score cuts; it goes negative in that case, is **not** a true fade-only count, and is not used here.
Score spread per video (p99 of all frames): editorial 0.016–0.065; old diagram look 0.005–0.006;
Money Rulebook 0.089–0.093; Quote Quarry 0.043–0.045.

**Caveats:**
- "Static" is `freezedetect` at n=0.003 on a 320-px copy. Very small motion, such as a word appearing in a corner,
  may fall under the noise floor and count as static.
- The threshold was **not** checked against the owner's perception.
- Quote Quarry's 0% means its footage always moves. It says nothing about whether the footage fits.

### 3.2 Owner's scene labels (109 shots)

| Answer | Count | Share |
|---|---|---|
| Fits | 0 | 0% |
| Partly | 22 | 20.2% |
| Doesn't fit | 0 | 0% |
| Can't tell | 87 | 79.8% |
| Notes written | 0 | — |

| Breakdown | Partly | Can't tell |
|---|---|---|
| By channel: yt-bot (22 shots) | 22 (100%) | 0 |
| debt-free-doctrine (21) | 0 | 21 (100%) |
| investors-compass (15) | 0 | 15 (100%) |
| money-rulebook (28) | 0 | 28 (100%) |
| quotequarry (23) | 0 | 23 (100%) |
| By template: editorial-deck (22) | 22 (100%) | 0 |
| editorial-deck-dark (12) / money-flow-diagram (24) / red-flags-explained (28) / old-verses-storybook (23) | 0 | all (100%) |
| Opening shots (34) | 6 (18%) | 28 (82%) |
| Later shots (75) | 16 (21%) | 59 (79%) |

**What can and cannot be read from this:**
- Each channel received one answer for all its shots. The opening vs later difference (18% vs 21%) and the
  shot-length differences come entirely from how many yt-bot shots fall in each group, **not** from per-shot judgement.
- So the labels record a per-channel view: yt-bot's editorial pictures relate to the words only partly; for the other
  four channels the owner could not judge from this page.
- The labels do **not** give a "fits" rate, a "doesn't fit" rate, or recurring per-shot problems.
- **The owner's stated reason (20 Dec, in conversation):** "can't tell because the templates are not good animation
  and motion graphics are not showing good". The owner could not judge picture-to-word fit because the animation and
  motion graphics themselves are weak. This was given for the channels as a whole, not shot by shot. It is recorded as
  the owner's explanation, not as a measured fact.
- **Consequence:** the planned calibration set (plan AC6, ≥ 80% agreement before Visual QC enforce) does **not**
  exist yet.

The 22 "Partly" shots, all yt-bot (narration abridged; timestamps are into the video):
- **14 Dec:**
  - 0:00 "Imagine a single server rack in an AI-focused data center pulling the power of a small town…"
  - 0:10 "You'll see Amazon's $11 billion Project Rainier rise…"
  - 0:28 "Before dawn a humming aisle of servers lights up…"
  - 0:50 "…The extra demand forces utilities to upgrade transformers…"
  - 2:36 "You might think the debt is a distant financial instrument…"
  - 2:46 "The result A cascade of hidden liabilities…"
  - 3:20 "The answer is the sheer compute density…"
  - 5:07 "Picture a town council chamber in Santa Clara…"
  - 5:26 "The permit would have allowed the developer to tap into existing transmission lines…"
  - 5:45 "The payoff Communities can leverage zoning…"
  - 5:53 "Imagine a lawmaker holding a pen over a stack of bills…"
- **17 Dec:**
  - 0:00 "OpenAI committed US$1.4 trillion over 8 years…"
  - 0:09 "Watch how capital cycles between Silicon Valley and Wall Street…"
  - 0:24 "Hardware brands face collapsing margins…"
  - 1:33 "Every dollar paid out flows right back into the hardware supply chain…"
  - 2:18 "A single pivot in chip technology…"
  - 4:48 "Why would enterprise data center deals destroy a cheap personal computer…"
  - 5:38 "One equipment maker warns of double-digit profit declines…"
  - 8:49 "The U.S."
  - 11:31 "Today institutional funds use complex financial structures…"
  - 11:55 "…per the tax laws of the state and country where it is located"
  - 13:17 "A performance chart plots algorithmic capability against total dollars spent"

### 3.3 Owner's opening answers (first 30 s)

| Video | Same story in pictures and words? | Would a new viewer keep watching? (1–5) |
|---|---|---|
| yt-bot 17 Dec | Partly | **2** |
| yt-bot 14 Dec | Partly | not answered |
| DFD 18 Dec | No | not answered |
| DFD 14 Dec | Partly | not answered |
| IC 16 Dec | No | not answered |
| IC 13 Dec | No | not answered |
| MR 17 Dec | No | not answered |
| MR 13 Dec | No | not answered |
| QQ 16 Dec | No | not answered |
| QQ 12 Dec | Partly | not answered |

Totals for "same story": **0 Yes, 4 Partly, 6 No** (n = 10). The "keep watching" score was answered once, so no
average is given.

### 3.4 Examples seen while checking the tools
These are the **auditor's observations**, not owner labels:
- **yt-bot 14 Dec, 3:41–4:01.** The narration "In January 2025 President Joe Biden signed an executive order…" plays
  over an empty page showing only the headline "Why government gets involved".
- **yt-bot 14 Dec.** The opening narration starts "Imagine…", an opener the templates have banned since 15 Dec.
  - 3 of the 22 yt-bot "Partly" shots start with "Imagine" or "Picture" (0:00, 5:07, 5:53 on 14 Dec).
- **Money Rulebook 13 Dec.** The same photo (hands in snow) appears in Part 03 and Part 05, next to unrelated text
  ("the habit of physical cash tracking…").
- **Quote Quarry 12 Dec (caption-free render).** Several sampled shots are text cards with the narration printed on a
  dark background, e.g. "Mastery learning is an instructional strategy…".

### 3.5 Repeats (whole-frame hash)

| Channel | Pairs within videos | Pairs across its two videos |
|---|---|---|
| yt-bot | 132 | 42 |
| debt-free-doctrine | 174 | 0 |
| investors-compass | 0 | 0 |
| money-rulebook | 161 | 145 |
| quotequarry | 2 | 7 |

**These counts are not a repeat rate.** Two Money Rulebook pairs with stills on both sides were inspected:
- one is a **real** repeat: the same snow photo in Part 03 and Part 05;
- one is **false**: two chapter-title cards share the template layout.

On templated pages, a whole-frame hash mixes the template with the content. MR's distance histogram: 0 bits ×3, 2 ×5,
4 ×30, 6 ×71, 8 ×197. The asset-level repeat rate is **not measured**.

### 3.6 Narration timing (run 50517912260, yt-bot 17 Dec narration, Edge voice)

| Measure | Value |
|---|---|
| Script words / aligner heard | 918 / 854 → **93.0%** recognised |
| Words compared with Edge truth | 877 |
| Raw error vs Edge, median / p90 | 118 ms / 224 ms |
| Raw share of words > 100 ms off | 59.1% (mostly the constant offset) |
| Median signed error (the constant offset) | **+113 ms** |
| First audible sound minus Edge first-word time (median) | 153.5 ms |
| **Spread around the offset, median** | **55.5 ms** (≈ 1.7 frames at 30 fps) |
| **Spread around the offset, p90** | **148.5 ms** (≈ 4.5 frames): 1 word in 10 is this far off or worse |
| Audio aligned / wall time on the CI runner | 373 s of audio in 247 s |

**Larger errors:**
- Only the median and p90 of the spread were recorded. p95, p99, the maximum, and **which** words are the outliers
  (numbers, names, sentence starts) were **not** saved.
- Run 50514344867 used over-long "sentences", but its numbers were consistent: heard 94.1%, raw median 115 ms, p90
  226 ms, signed +112 ms.

**The failed Money Rulebook run:**
- In run 50517912260, Edge refused the connection from the GitHub runner several times ("closed the connection before
  sending any audio", close code 1006) and the test retried.
- The script then stopped with `IndexError: list index out of range`. The cause was **not investigated**.
- No Money Rulebook timing result exists.
- An earlier run (50516824179) failed on the yt-bot narration with the same Edge refusal, before retries were added.

### 3.7 Other verified facts (Neon read-only, GitHub API)
- **Retention.** `video_performance` holds no retention curve for any of the 10 videos.
  - Only `BCksCy_65FA` (3 rows) and `2AFB24MD-Dk` (2 rows) have rows at all, with `retention` empty.
  - The nightly job fetches curves only for each channel's top 5 videos by views.
  - Per-channel YouTube tokens are not on the laptop (only the main channel's), so curves were **not** fetched for
    this report.
- **LLM calls**, `usage_events`, `script-gen`, 12–19 Dec:

  | Provider | Calls | Succeeded | Error classes |
  |---|---|---|---|
  | Gemini | 57 | 28 | http_error, timeout |
  | Groq | 252 | 195 | http_error, parse_error |

  Gemini on 18 Dec: 2 of 25 succeeded. `error_class` does not separate rate limits (429) from other HTTP errors.

---

## 4. Assumptions (stated, not verified)
1. The Edge reference offset is constant across words. The spread figures depend on it.
2. Timing accuracy measured on Edge audio approximates the accuracy on **Kokoro** audio. Live long videos use Kokoro;
   Kokoro was **not** tested.
3. The caption-free render has the same timeline as the captioned one, so SRT times apply to it. This was not checked
   frame by frame.
4. `freezedetect` at n=0.003 marks "no visible change" the way a viewer would perceive it.
5. The shot detectors split the eight videos not checked by eye sensibly. Only yt-bot 14 Dec was checked.

## 5. Unresolved issues
| # | Issue | Why it matters |
|---|---|---|
| U1 | ~~Why 87 of 109 shots were "Can't tell"~~ — **answered 20 Dec by the owner:** the templates' animation and motion graphics are not good enough to judge. Still open: whether a later calibration should use clips with sound, and whether it should wait until the templates improve | Calibration (plan M5) should follow template work, otherwise it measures a look the owner already rejects |
| U2 | No calibration set yet (0 Fits / 0 Doesn't fit) | Plan AC6 and the M5 judge calibration cannot start from M0's labels |
| U3 | The "keep watching" score was answered for 1 of 10 openings | No baseline opening score to compare Hook Intelligence against |
| U4 | Money Rulebook timing run: Edge refusals, then `IndexError` | Only one channel's narration was measured |
| U5 | Kokoro timing accuracy not measured | Live long videos use Kokoro |
| U6 | Timing outliers not characterised (which words, p95/p99) | Plan M7 targets numbers and symbols, but that is unproven as the cause |
| U7 | Asset-level repeat rate unknown | The frame-hash method over-counts on templates |
| U8 | No retention curves for these videos | No link between pictures and viewer drop-off yet |
| U9 | The documentary child's own run time is not separated from the whole pipeline step | Quote Quarry's step is 75–77 min against a 75-min child limit; real headroom is unknown |
| U10 | Gemini's free-tier limits and its 18 Dec failure cause are unknown | Plan routes new calls to Gemini |
| U11 | No video on Investor's Compass's current template in the sample | That channel's current look has no baseline |

## 6. What M0 established
- The measuring tools work end to end on all 10 videos: shots, static time, stills, opening clips and a local labelling
  page that saves every click (QA rows 1–8 PASS).
- Shot detection needs two detectors on these templates:
  - white-on-white deck cuts score 0.04–0.11;
  - the old diagram look fades.
- Static time per template (§3.1), including the 89–93% static share of the old `money-flow-diagram` look.
- Whole-frame hashing cannot measure repeats on templated pages; one real photo repeat and one false match were shown.
- Narration timing on Edge audio: 93% of words recognised, typical error 56 ms after removing a 113 ms reference
  offset, p90 149 ms.
- The owner's opening verdict: no opening of the 10 was judged to tell the same story in pictures and words (6 No,
  4 Partly).
- External constraints: Edge refuses connections from CI runners at times; Gemini was unreliable that week; no
  retention curves exist for recent low-view videos.

## 7. Findings that should influence M1
M1 is the storyboard envelope, shadow only. These are inputs to its spec; **nothing here was implemented**.

1. **The storyboard must carry scene timing.** Shots recovered from finished video are a poor stand-in for scenes:
   deck cuts are faint, the old diagram look fades, footage cuts within a beat. The resolved storyboard, with real
   start and end ms per scene, should be saved as a run artifact next to `lf-<slug>`. Then future baselines, static
   time and retention can be measured per scene, not per guessed shot.
2. **Record asset identity per scene** (provider + id, or a hash of the source file before the template draws
   around it). M0 showed whole-frame hashes cannot measure repeats, so M2 needs this field from M1.
3. **Mark the opening window** (`section: hook`) in the storyboard. The owner judged no opening as "same story", and
   later hook work needs those scenes identifiable.
4. **Optionally record per-line timing quality** (`heard_ratio`, whether estimated timings were used) as plan §9
   already proposes. Do not change the aligner in M1: the outliers (U6) are not characterised yet.
5. **Add no run time.** Quote Quarry's step already takes 75–77 min (U9). M1 should write only a JSON artifact and make
   no extra calls.
6. **Template motion comes before calibration (U1, U2).** The owner's reason for "Can't tell" is weak animation and motion
   graphics. A research pass on templates and niche channels was started on 20 Dec at the owner's request. Its outcome
   should decide template changes before any new labelling round, and before M5.

---

## 8. Reproducing
```bash
# measuring (CI): push to the visual-m0 branch → workflow visual-baseline-m0 → artifacts visual-baseline-m0, visual-baseline-m0-alignment
node --test tests/visual-baseline.test.mjs                                        # 21/21
node scripts/visual-baseline.mjs --in <artifacts dir> --out <dir>                  # FFMPEG_PATH/FFPROBE_PATH on Windows
node scripts/visual-baseline-label.mjs --dir C:/Users/hp/Documents/visual-baseline-2026-12   # http://localhost:4785
node scripts/visual-baseline-report.mjs --dir C:/Users/hp/Documents/visual-baseline-2026-12  # tables in §3
python scripts/alignment-error.py --srt <lf-srt-*.srt> --sentences 40 --out result.json      # needs faster-whisper, edge-tts, numpy
```
