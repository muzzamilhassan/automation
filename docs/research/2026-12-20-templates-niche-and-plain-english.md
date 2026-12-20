# Templates, niche channels and plain English — research and proposed plan changes (2026-12-20)

**Status:** RESEARCH + PROPOSAL. Nothing here is built. It waits for the owner's decisions in §6.

**Asked by the owner, 20 Dec:**
- Research our templates and other channels in our niches, and say what the templates should change.
- Scripts should use A1 or B1 English "so everyone can understand my videos".
- Owner's diagnosis, given in the M0 review: the templates' animation and motion graphics are weak.

**Builds on:**
- the plan [script-to-visual-storytelling-engine.md](script-to-visual-storytelling-engine.md);
- the [M0 baseline](../audits/2026-12-19-visual-baseline-m0.md).

**Sources:**
- three research passes done for this document (niche channels, plain English, and a code audit of template motion);
- read-only measurements of our own scripts.

Web claims carry their source; anything the researchers could not confirm is marked **unverified**.

---

## 1. Summary

1. **Our templates freeze because of how they are built, not because of bad luck.** The code audit found five causes:
   - The editorial deck (yt-bot, DFD, IC) has **hard cuts, no camera movement and a flat background**.
   - In 10 of its 16 scene types nothing moves once the scene is built. Elements usually appear on words in the
     **first** sentence of a scene, so the rest of a 10–13 s scene is a still frame.
   - Money Rulebook's photo cards have **no camera move at all**.
   - The old tile diagram has no background motion.
   - These match the M0 static time: 51–61% (deck), 57–59% (MR), 89–93% (tile diagram).
2. **Successful channels in our niches change the picture far more often, and with a reason.**
   - One 5M-subscriber channel in the AI-economics niche follows the rule "no scene should last more than five
     seconds". Its other rule: a viewer with the sound off should still roughly follow the video.
   - The winners mix evidence visuals (charts, filings, maps, real places) with real-world footage.
   - In every niche the strong channels publish **slowly, with deep research**. Two channels posting 15 long videos a
     month get 6K–62K views per video despite 1M–5M subscribers.
3. **Monetization risk is real for our format.**
   - YouTube's policy names "AI-generated content made with generic or unoriginal templates giving the impression of
     mass production", and "image slideshows, templated storylines".
   - A July 2026 clarification adds "AI-generated podcast hosts offering financial guidance, investment tips, or wealth
     management advice". That rule touches our three money channels.
4. **The new script system made our English harder, not easier.** Sentences got shorter (17.9 → 14.2 words), but
   long words rose from 14.7% to 25.1%. Investor's Compass 20 Dec (published) reads at a US university level.
5. **A1 cannot carry these topics.** The CEFR puts "most documentaries" at B2, and A1 listening is "short recordings
   … very slowly and clearly". The realistic target is **B1, written mostly with A2 words, with a few key terms each
   explained once**. It can be measured offline with a word list whose licence allows commercial use (CEFR-J).
   Prompting alone does not hit a level reliably; research shows a **check-and-rewrite loop** is needed.

---

## 2. Why our templates look static (code audit, `origin/main`)

| Template (channels) | Between scenes | While a scene holds | Camera | Background | Main freeze cause |
|---|---|---|---|---|---|
| editorial-deck / -dark (yt-bot, DFD, IC) → CxbDeck | hard cut (`cxb-deck.tsx:10-11, 1500`) | only 6 of 16 scene types loop (packets 317-323, coins 992-1003, cursor 1439) | **none** | flat colour (1496) | elements appear on words in the **first** sentence; scene holds up to 32 words (`editorial-plan.mjs:21-22`) with nothing left to reveal |
| red-flags-explained (MR) → DocV2 | 5–6-frame fade to the flat page (`longscenes2.tsx:365-366`) | one spring settles in < 1 s, then nothing (219, 528-536) | **none**; photo card has no transform (445-458) | flat cream + static grain (414-421) | one still photo + static text per sentence |
| old-verses-storybook (QQ) → DocV2 | 0.75 s crossfade per shot | the footage itself moves; zoom 1.00→1.05 over 15–30 s (≈ invisible) | barely | stock clip | not static, but full-narration text cards over footage |
| money-flow-diagram (old DFD/IC look) → LivingDiagram tile | fade + glide | packets stop after 2.8 s (`LivingDiagram.tsx:197`) | moves on a cue, then holds still (133-147) | static dots/vignette (400-435) | one diagram per whole chapter, 3–7 nodes |
| map / image-doc (unassigned) | yes | **slow push, drift, roam** (`map-core.tsx:188-189`, `ImageDoc.tsx:127,141`) | yes | yes | — these already have an idle-motion layer |

Two facts worth noting:
- **The motion we need already exists in our own code** — the map and image-doc looks have a slow constant camera push
  and drift. It was never added to the deck, DocV2 or the tile diagram.
- **Small bug found:** `usePan` ignores its `maxScale` argument and always scales to 1.08 (`kits.tsx:16`). It is
  reported here, not fixed.

---

## 3. What successful channels in our niches do (web research, 20 Dec)

Channel numbers are from public vidIQ pages dated 2026-12-20. Visual descriptions are from a tool vendor's channel
teardowns (OutlierKit, secondary) or creator interviews. **No frames were analysed**, so per-channel visual details are
indicative.

| Our channel | Benchmarks found (public signals) | What they do visually | Lesson for us |
|---|---|---|---|
| Behind The AI Bill | ColdFusion 5.27M subs, median 942.7K views (last 30); How Money Works 1.77M, median 908.4K; Economics Explained 2.9M, median 622.4K; Wall Street Millennial 373K; Modern MBA 863K | Cinematic B-roll + calm narration; motion graphics + B-roll; charts, filings, screen recordings. ColdFusion: "no scene should last more than five seconds"; fades between concepts | Mix diagrams with real-world imagery and evidence (filings, charts) with highlights; AI-economics topics draw 0.3M–2.8M views there |
| Debt-Free Doctrine | Alux 5.11M subs but 12K–45K per recent video (15 videos / 28 days); Proactive Thinker 1.16M, 6K–62K; Old Money Dynasty (started Aug 2025) 103K subs, ~129K average | Alux: stock + motion-graphic listicles, flagged by the teardown as a reuse-flag risk. Old Money Dynasty: specific historical stories (visuals unverified) | Specific period stories beat generic "habits" lists; volume + template does not pay; avoid hype styling |
| Investor's Compass | Plain Bagel 1.24M, median 300.9K; Ben Felix 664K, median 244K; New Money 1.11M | Mostly presenter-led (credibility from a named human) | Calm pacing is fine; charts that draw themselves; keep narration educational and third-person, never a persona giving advice (policy, §4) |
| The Money Rulebook | Two Cents (PBS) 840K, 111K–361K per long video | Illustrated / hosted (unverified); low cadence | No clear faceless benchmark found (open question). Our photo-beside-headline look is the closest of our looks to the policy's "image slideshows" |
| Quote Quarry | Academy of Ideas 2.04M, median ~301K; Pursuit of Wonder 3.53M, median 308K; Einzelgänger 2.39M | Academy of Ideas: narrated slideshows of classical art and quotes; Pursuit of Wonder: cinematic + distinctive voice | Slow visuals are accepted here; the edge is writing, voice and well-chosen images. The "dark sky + serif quote" look is what copycats use |

**What makes motion look good rather than templated:**
- **Eased movement:** linear keyframes look mechanical.
- **Anticipation and follow-through.**
- **Small secondary motion** that "brings a scene to life", the direct cure for 4-second freezes.
- **Show each thing as it is said** (Mayer's temporal contiguity).
- **Highlight the item being spoken about** (signalling).
- **Don't print the whole narration on screen** (redundancy/modality).
- **Camera moves on still images** that come to rest on the detail being narrated (Ken Burns).
- **Vary those moves**, and use match cuts for continuity.

Sources: Adobe's animation principles, Mayer via Dartmouth, Guo et al. 2014 (6.9M edX sessions), School of Motion,
Tubefilter's ColdFusion interview. URLs are in §8.

**A rule of thumb from the research:** a 4-second freeze does not need a cut. It needs **one deliberate small change**,
such as a slow push-in, the next bar growing, the highlight moving to the next item, or a number counting.

---

## 4. YouTube policy that bears on the template work

From the official YPP page (support.google.com/youtube/answer/1311392), not monetized:
- "Image slideshows, templated storylines, or scrolling text with minimal or no narrative".
- "AI-generated content made with generic or unoriginal templates giving the impression of mass production".
- "AI-generated podcast hosts offering financial guidance, investment tips, or wealth management advice".

Allowed: "Same intro and outro for your videos, but the bulk of your content is different". Series are fine when "each
video has a distinct storyline, focus, or concept".

**Our exposure:**
- **DFD and IC share one look** (the dark deck).
- **MR's look** is a photo beside a headline.
- **QQ** prints the full narration as text cards.
- **Three money channels** use an AI voice. Whether our narration ever reads as a persona giving personal investment
  advice was **not checked**. It should be checked before any visual work on those channels.

---

## 5. Our scripts' English level (measured 20 Dec, read-only)

45 long scripts from the last 30 days, all 5 channels. Columns:
- **FRE** (Flesch Reading Ease): higher is easier. 60–70 is "plain English"; 90+ is very easy.
- **FK grade** (Flesch-Kincaid): US school grade.

Syllables are counted with a heuristic. These formulas are **trend indicators, not CEFR levels**.

| Group | Scripts | Words / sentence | Sentences > 20 words | Words of 3+ syllables | FRE | FK grade |
|---|---|---|---|---|---|---|
| Older system | 41 | 17.9 | 32% | 14.7% | 51 | 10.5 |
| **New system** (critic + research + styles) | 4 | **14.2** | 13% | **25.1%** | **33** | **12.2** |
| — DFD 18 Dec (published `fIGc836cx3Y`) | 1 | 15.2 | 19% | 23.7% | 35 | 12.2 |
| — QQ 19 Dec (approved, not yet published) | 1 | 13.2 | 9% | 19.9% | 44 | 10.4 |
| — QQ 20 Dec (published `u7yUBHfVhZw`) | 1 | 13.7 | 17% | 22.5% | 40 | 11.1 |
| — IC 20 Dec (published `idEGSwtaY2c`) | 1 | 15.0 | 7% | **34.3%** | **12** | **15.3** |
| A plain hand-written paragraph, for scale | — | 6.6 | 0% | 6.5% | 93 | 1.9 |

Example from IC 20 Dec: "A stock market bubble happens when pricing decouples from any measurable system of stock
valuation. The ledger records transactions where participants knowingly pay premiums detached from enterprise
fundamentals."

**The owner's belief needs one correction:** videos made with the new script system **are** published. Three are
live: DFD 18 Dec, QQ 20 Dec, IC 20 Dec. And they are **harder** to understand than before.

**Likely causes (hypotheses, not proven):**
- The fact pack is word-for-word Wikipedia sentences, and the fact check rewards keeping their wording.
- The styles and critic ask for authority.
- Nothing in the prompt, lint or critic measures word difficulty.

**What plain-English research says** (full report: CEFR Companion Volume 2020, VOA Learning English, Simple English
Wikipedia, digital.gov plain language, and 2024–26 studies on LLM level control):

| Point | Finding |
|---|---|
| A1 | Listening at A1 means "short recordings on familiar everyday topics … delivered very slowly and clearly". It cannot carry dividends or data-centre economics. LLMs are also least reliable at the lowest levels. |
| B1 | "Simpler recorded material about familiar subjects delivered relatively slowly and clearly": **the realistic target**. Write with A2-leaning words and grammar so weaker listeners still follow. |
| How the pros do it | About 1,500 core words plus the terms a story needs (VOA); one idea per sentence; no idioms; keep the real term but explain it once ("Inflation means prices go up over time."); define abbreviations once, at most 3. |
| How to measure | **Known-word coverage**: research suggests about 95% of words must be known for listening. Use the **CEFR-J Wordlist v1.6** (6,868 headwords, A1–B2), whose terms allow commercial use with citation. Avoid Oxford 3000/5000, English Vocabulary Profile, EFLLex and Kelly (no open or no commercial licence). Use readability formulas only as trends. |
| LLM control | Prompting "write at B1" alone is unreliable: one study found only ~52% of outputs within one level. What works is explicit rules (word list, sentence length), then a **deterministic check → rewrite only the flagged sentences → re-check** loop, with facts re-checked after every rewrite. |
| Speed | One study found 150 wpm judged "slow" by native listeners, with best recall at 170–190. VOA's learner service reads about one-third slower than its regular service. Suggested band: **about 135–150 wpm**. Our real wpm was **not measured** yet. |
| Risks | A patronising tone; meaning lost while simplifying; choppy sentences that pass the metrics but sound robotic. |

---

## 6. Decisions needed from the owner

| # | Decision | Recommendation |
|---|---|---|
| D1 | Language target: A1 or B1? | **B1, written mostly with A2 words**, plus up to ~6–8 key terms per video, each explained once. A1 cannot express these topics. |
| D2 | **The Cloud X Berry rule.** On 12 Dec the owner asked that videos match the Cloud X Berry reference, and the editorial deck was built to it: hard cuts, **no camera movement**, a clean page. The research points to more motion. | Keep the reference's clean look and hard cuts, but end the freezes inside a scene: reveal items across the whole narration (not all in the first sentence), highlight the item being spoken, and add a slow, barely visible camera drift. Departing further from the reference needs the owner's word. |
| D3 | Give DFD and IC different looks? | **Yes.** Today they share the dark deck. Proposal: DFD gets period history and archival imagery with timelines; IC gets charts that draw themselves. |
| D4 | Quote Quarry text cards | Show only the quote or one key line, not the whole narration (redundancy principle + copycat look). |
| D5 | Order of work (§7) | Plain English first (small and quick), then the "motion floor", then M1 onwards. |

---

## 7. Proposed changes to the M-plan

Two new tracks are added beside M1–M9. Every step follows the house process:
1. EARS spec rows.
2. A plain-English QA file written before the code.
3. Build in a worktree.
4. Test renders or test scripts.
5. The owner looks at a sample.
6. Switch per template by version bump, off → shadow → on.
7. Push only with the owner's OK.

### Track L — plain English (B1)
| Step | What | Changes production? | Exit check |
|---|---|---|---|
| **L1 Measure** | Add the CEFR-J word list (with a NOTICE citation) and a known-word-coverage + sentence-length check to the script lint, **report only**. Calibrate on ~20–30 VOA Learning English articles (public domain) and our last 10 published scripts. Also measure real narration wpm from the word timings. | No (report only) | Thresholds set from data, not guessed |
| **L2 Write simply** | A `plain_english: 'B1'` option in `script_style`, on for one template first. Prompt rules: one idea per sentence (8–15 words, never > 20); everyday words; no idioms; glossary terms defined once; ≤ 3 abbreviations; numbers rounded and said simply. **Warn mode.** | Yes (prompt), warn only | Coverage ≥ 95% on most new scripts; facts unchanged |
| **L3 Rewrite loop** | Flagged sentences only go through the existing section refiner (max 2 passes); `claim-check` re-runs after every rewrite; hold below the calibrated bar, like a fact failure. | Yes | No fact regressions; tone checked by the critic |

### Track T — template motion and variety
| Step | What | Changes production? | Exit check |
|---|---|---|---|
| **T1 Motion floor** | No still frame of 4 s or more on any live look:<br>• **deck:** spread reveals across the scene's narration, highlight the spoken item, a slow drift<br>• **MR:** a varied camera move on every photo card<br>• **tile diagram:** ambient motion + slow push<br>• fix the `usePan` bug (D2 decides how far the deck moves) | Yes (template versions) | Rerun the M0 tool on test renders: static share < 20% and no still ≥ 6 s; the owner approves a 60-s sample per look |
| **T2 Distinct looks** | DFD and IC get their own visual systems (D3); QQ text cards show the quote only (D4) | Yes | Owner sample review |
| **T3 Evidence visuals** | Mix real-world imagery and evidence (maps, charts that draw themselves, redrawn documents) into the deck; per-beat images with varied moves for MR. **Needs the M2 asset checks first**, so pictures are relevant and not repeated. | Yes | M2 gates pass; owner sample review |

### Where they sit in the existing order
1. **L1 → L2** — small, independent of visuals, directly asked for.
2. **T1** — the owner's main complaint. The M0 tool already measures it.
3. **M1** — the storyboard record (scene timings + assets). It measures T1's effect per scene.
4. **M2** — asset checks, needed before T3.
5. **T2, T3, L3.**
6. **M3 onwards** (hook intelligence) as planned.
7. **The calibration labelling round (before M5) moves after T1–T3**, so the owner judges a look they accept.

---

## 8. Sources

**Code audit:**
- Read-only audit of `explainer/remotion/cxb-deck.tsx`, `longscenes2.tsx`, `diagram/LivingDiagram.tsx`,
  `map/map-core.tsx`, `image-doc/ImageDoc.tsx`, `kits.tsx`, `lib/editorial-plan.mjs`, `lib/doc-storybook.mjs`,
  `lib/diagram-plan.mjs`, at `origin/main`.
- Line numbers are given in §2.

**Script measurements:**
- Neon `scripts` (read-only session), 45 `doc` scripts created 21 Nov–20 Dec 2026.
- Heuristic syllable counter; formulas as in §5.

**Niche research** (vidIQ pages dated 2026-12-20; OutlierKit teardowns are secondary):
- Policy:
  - YPP policy https://support.google.com/youtube/answer/1311392
  - July 2026 clarification https://techcrunch.com/2026/07/20/youtube-clarifies-policies-around-ai-slop-and-upsetting-videos/ ;
    https://www.tubefilter.com/2026/07/13/youtube-inauthentic-content-monetization-policy-update/
- ColdFusion interview https://www.tubefilter.com/2017/10/19/youtube-millionaires-cold-fusion-tv/
- Kurzgesagt https://kurzgesagt.org/youtube/ ; https://rosetta.to/u/kurzgesagt/how-to-make-a-kurzgesagt-video-in-1200-hours
- Motion and learning principles:
  - Adobe animation principles https://www.adobe.com/creativecloud/animation/discover/principles-of-animation.html
  - Mayer's principles (Dartmouth) https://services.dartmouth.edu/TDClient/1806/Portal/KB/PrintArticle?ID=171655
  - Guo, Kim & Rubin 2014 https://pg.ucsd.edu/publications/edX-MOOC-video-production-and-engagement_LAS-2014.txt
  - Match cuts https://www.schoolofmotion.com/blog/match-cuts
  - Ken Burns effect https://en.wikipedia.org/wiki/Ken_Burns_effect
- Intro retention metric https://support.google.com/youtube/answer/9314415
- Channel teardowns and stats:
  - https://outlierkit.com/resources/faceless-business-documentary-channels/
  - vidIQ pages for @ColdFusion, @HowMoneyWorks, @EconomicsExplained, @Asianometry, @WallStreetMillennial,
    @ModernMBA, @alux, @ProactiveThinker, @oldmoneydynasty, @ThePlainBagel, @BenFelixCSI, @NewMoneyYouTube,
    @TwoCentsPBS, @TheFinancialDiet, @Einzelganger, @academyofideas, @PursuitofWonder, @theschooloflifetv,
    @BetterThanYesterday (https://vidiq.com/youtube-stats/channel/@<handle>/index.md)

**Plain English:**
- CEFR:
  - CEFR global scale https://www.coe.int/en/web/common-european-framework-reference-languages/table-1-cefr-3.3-common-reference-levels-global-scale
  - 2020 listening descriptors: read from a transcription, because the official PDF returned 403 (unverified wording)
- Producers and guidelines:
  - VOA terms (public domain) https://www.voanews.com/terms-use-and-privacy-notice
  - VOA Word Book https://learningenglish.voanews.com/a/voa-word-book/6607229.html
  - Simple English Wikipedia https://simple.wikipedia.org/wiki/Wikipedia:How_to_write_Simple_English_pages
  - Plain language https://digital.gov/guides/plain-language/writing/clear-short ; https://digital.gov/guides/plain-language/writing/style
- Word lists and coverage:
  - CEFR-J Wordlist https://www.cefr-j.org/download.html
  - EFLLex (NonCommercial) https://cental.uclouvain.be/cefrlex/efllex/download/
  - 95% coverage https://www.cambridge.org/core/journals/language-teaching/article/how-much-vocabulary-is-needed-to-use-english-replication-of-van-zeeland-schmitt-2012-nation-2006-and-cobb-2007/1D217A56A2E0056E67802A6A8360FDDE
- LLM level control:
  - https://arxiv.org/html/2406.03030v1
  - https://arxiv.org/html/2409.20246v2
  - https://feralvam.github.io/publication/alva-manchego-etal-2025-findings/
  - https://arxiv.org/html/2509.14545
- Speech rate https://journalistsresource.org/?p=48675

**Unverified items carried from the research:**
- per-channel visual styles (no frames analysed);
- the VOA Word Book's own licence line and word count;
- the exact official 2020 CEFR wording;
- whether YouTube treats our narrator as an "AI persona";
- whether simpler language affects retention on YouTube (no study found).
