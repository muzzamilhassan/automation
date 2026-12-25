# T1a — Motion floor for the editorial deck (spec, EARS)

*Plan: [templates, niche and plain English](../../research/2026-12-20-templates-niche-and-plain-english.md) §7, Track T.
QA: [motion-floor-t1a-qa.md](../../qa/motion-floor-t1a-qa.md).*

**Owner decisions:**
- 20 Dec: "keep cxb look".
- 20 Dec: "yes start T1".

**What T1a is:** the editorial deck (`editorial-deck`, `editorial-deck-dark`; Behind The AI Bill, Debt-Free Doctrine,
Investor's Compass) stops freezing inside a scene. It does this **the way the Cloud X Berry reference does**:
- one spoken sentence per scene;
- content that keeps building on the voice.

No camera movement and no animated headline, because the reference has neither (handoff CORRECTIONS box, points 3 and
6).

## Evidence (measured 20 Dec with the M0 tool)
| Video | Still for 4 s+ | Longest still | Median shot |
|---|---|---|---|
| Cloud X Berry reference, excerpt 05:00–15:00 | **28.8%** | 8.8 s | 9.1 s |
| Cloud X Berry reference, excerpt 46:00–56:00 | **19.2%** | 11.2 s | 5.6 s |
| Ours, yt-bot 17 Dec (editorial-deck 1.10) | 51.1% | 23.1 s | 7.8 s |
| Ours, DFD 18 Dec (editorial-deck-dark 1.6) | 55.5% | 17.9 s | 7.6 s |

**What the numbers show:**
- Shot lengths are similar, so the gap is what happens **inside** a scene.
- A 10-second strip of the reference changes every second: a code line, a "SAVED" card, a "CRASH", a red X.
- Our planner front-loads its scenes:
  - it lets two sentences share a scene (up to 32 words);
  - the renderer places any item whose cue word isn't heard just 0.4 s after the previous item (`cxb-deck.tsx`
    `cueTimes`), so builds finish early and the frame then holds.

## Requirements (EARS)

| ID | Requirement |
|---|---|
| F1 | A pure check (`pacingReport`) SHALL report the planned scene lengths of an episode: the number of scenes, the median, the longest, and how many run over 8 s. The doc lane SHALL log it. The rendered video's still time is measured by the M0 tool (F6). *(Narrowed 20 Dec while building: element-level timing depends on per-scene-type item lists that live in the renderer, so the planner reports scene lengths and the render is measured directly.)* |
| F2 | WHEN a template's `doc_presentation.scene_pacing` is `'sentence'`, the editorial planner SHALL give each spoken sentence its own scene, and SHALL pair two sentences only when together they are 12 words or fewer. WHEN it is absent, grouping SHALL be exactly as today (pairs up to 22 words, 32 max). |
| F3 | WHEN `scene_pacing` is `'sentence'`, an item whose cue word is not heard SHALL be placed evenly between the previous item's time and the last spoken word of the scene, instead of 0.4 s after the previous item. Items whose cue word is heard SHALL keep their spoken-word times. WHEN it is absent, cue times SHALL be byte-identical to today's. |
| F4 | The cue-time logic SHALL live in one shared pure module, used by both the renderer and the tests. Today's behaviour SHALL be pinned by tests before anything changes. |
| F5 | The headline SHALL never animate, and no camera movement SHALL be added (Cloud X Berry rule). |
| F6 | **Before any template version bump**, the same script SHALL be rendered twice in CI (`diagram-dryrun.yml`, never uploads): once with `editorial-deck-dark` as today, once with `scene_pacing: 'sentence'`. Both SHALL be measured with the M0 tool. **Target:** static time ≤ 30% and no still stretch longer than 8 s (the reference: 19–29%, 8.8–11.2 s). The owner watches both before anything goes live. |
| F7 | Turning it on for a channel's template SHALL be a minor version bump with a changelog row, so rolling back is one bump. |
| F8 | *(Added 22 Dec after QA row 7 failed: `compare` scenes froze once both cards were up.)* WHEN `scene_pacing` is `'sentence'`, the rows inside a `compare` card SHALL each appear on the spoken word that names them; rows the voice never names SHALL be spread across the rest of the speech; a row SHALL never appear before its card. WHEN it is absent, rows SHALL keep today's fixed timer (card time + 0.4 s + 0.35 s per row) exactly. |
| F9 | *(Added 22 Dec after the diagnosis, run 51119445204: 6 scenes merged + 2 text fallbacks in 3 chapters, every rejection a label a few characters over its limit.)* WHEN `scene_pacing` is `'sentence'`, labels the renderer can shrink (flow step and sub-label, map and web nodes, tree rows, compare rows and titles, bar labels, recap items, stack layers, arrow labels, title phrase) SHALL pass up to 1.4× their character limit, and the renderer SHALL shrink their font in proportion (never below 70%). Numbers, dates, values, quotes and headlines SHALL stay strict. Text within the limit SHALL render at exactly today's size. |
| F10 | *(Added 23 Dec after the owner saw black screens in the dark sample: blackdetect found 3–6 s near-empty dark pages at scene starts; frames showed only the headline, because `stack` layers, the 3D plate and the title phrase stayed invisible until their spoken word.)* From the first half-second of every scene, each element still waiting for its word SHALL show as a ghost (the reference's ≈30%), then go solid on its spoken word. On the dark theme the ghost SHALL be 30% and a waiting title word SHALL ghost in its full colour; on the white theme the ghost SHALL stay 18%. No scene SHALL show an empty page (headline only) for 0.3 s or more. |
| F11 | *(Added 23 Dec after the motion-gap diagnosis: same IC plan, M0 tool, 34.6% still, longest 8.6 s. 3 of the 13 still stretches (web, stack, compare; 15.6 s) were scenes whose items are listed in a different order from the one the voice says them in: an item whose word had already been said before the previous item's word counted as "not heard" and waited for the end of the speech, so the scene held still for 4–6 s and then filled in a rush.)* WHEN `scene_pacing` is `'sentence'`, in scene types whose items are a set, not a sequence (`stack` layers, `compare` cards, `web` nodes, `map` nodes, `tree` rows, `recap` items), an item whose word the voice said EARLIER than the previous item's word SHALL go solid on that earlier word (the first such word no other item has taken; never before the scene's first beat time). Items found in reading order SHALL keep exactly today's times. Sequences (`flow` steps, timelines, title and quote words, compare rows) SHALL keep strict reading order. WHEN it is absent, times SHALL be byte-identical. |
| F12 | *(Added 23 Dec, after F11, same plan: 27.6% still, longest 8.6 s. 6 of the 10 remaining still stretches start in the first second of a `flow` or `tree` scene. Their lead card — the flow's first step, the tree's panel — is solid from the cut, so the scene's first beat is spent before the voice says anything and the frame then waits for the next item's word. Frames also show a tree row going solid is too small a change on the dark page for the M0 detector (measured 0.12–0.15% mean change per row against its 0.3% threshold), so a tree whose panel is solid from the cut measures as still even while its rows build.)* WHEN `scene_pacing` is `'sentence'` and the scene is in a numbered chapter (not the hook or outro), the lead card SHALL show as a ghost from the cut and go solid on its own spoken word, or on its first item's time if that comes first: a `flow`'s first step on its word (not forced to the cut); a `tree`'s panel on the panel's word or its first row's time. Nothing it holds SHALL go solid before it. With no word heard it SHALL stay on today's time. In the hook and the outro, and WHEN `scene_pacing` is absent, it SHALL be exactly as today. |
| F13 | *(Added 23 Dec after CI dry run 51239915882, yt-bot, 2 chapters: chapter 2 attempt 1 lost 6 of 11 scenes and chapter 3 attempt 2 lost 7 of 9, the first reason both times an accent word that is not in the headline; the chapter ended with 8 title cards in a row.)* WHEN `scene_pacing` is `'sentence'`, the planner SHALL repair a scene's cosmetic problems before checking it, using only words already in the scene or its narration: an `accent` keeps only its words that are in the headline (none left = no accent; the renderer then accents the last word); a quote's `accentWords` keep only words of the quote (at most 3); a `title` whose `phrase` is missing or has a word the voice never says gets a phrase copied from its narration (the same rule as the safe scene); a `colour` that is not a known colour name is dropped (the renderer's default colour is drawn). Problems of fact (a number, date, amount, quote, news sentence or source the narration does not say), of shape (missing fields, wrong item counts, broken links) and of size (text over its limit) SHALL NOT be repaired: the scene is rejected as today. WHEN it is absent, nothing SHALL be repaired. |
| F14 | *(Same run: chapter 2 attempt 2 lost a scene for "shows 0.24, which the narration never says" — the voice says "zero point two four".)* WHEN `scene_pacing` is `'sentence'`, a number on screen SHALL count as said when the narration says the same value in words, using the shared facts check (`lib/shown-numbers.mjs`: "zero point two four" = 0.24, "seven hundred million" = 700M, "one and a half percent" = 1.5%; money and percentages must be said as money and percentages). A number the narration does not say SHALL still reject the scene ("700" is not "seven hundred million"). WHEN it is absent, the check SHALL be exactly as today. |
| F15 | WHEN `scene_pacing` is `'sentence'` and a chapter is planned again (the existing retry), a scene that passed in an earlier attempt SHALL be kept when the new answer gets that scene wrong, so a retry never loses a good scene. No extra brain call SHALL be made. WHEN it is absent, the best whole attempt SHALL be kept as today. |
| F16 | WHEN `scene_pacing` is `'sentence'`, the planner prompt SHALL ask for at most about 1 `title` scene in 4, never two `title` scenes in a row, and a diagram when the sentence names things, steps or numbers. After each attempt the planner SHALL count the longest run of `title` scenes (safe text scenes included); WHEN it is more than 2 and an attempt is left, the existing retry SHALL be asked to fix it (with the run named in its problem list); WHEN no attempt is left, the run SHALL be logged and the scenes kept — no diagram is ever invented. WHEN it is absent, the prompt SHALL be byte-identical to today's and no run check SHALL be made. |
| F17 | WHEN `scene_pacing` is `'sentence'`, the planner prompt SHALL ask that the first item of a scene with several items (steps, nodes, rows, layers, points) be something the voice says early in that scene's narration, so the scene starts building with the voice. |
| F18 | *(Motion finding, same run: a `web` arrow waited for BOTH its boxes even when its own words were said earlier, so the arrow — and its coins — came late.)* WHEN `scene_pacing` is `'sentence'`, a `web` arrow whose own label word (or `cue`) is heard SHALL draw on that word once its SOURCE box is solid, without waiting for the target box (which shows as a ghost until its own word). An arrow whose word is not heard SHALL wait for both boxes as today. WHEN it is absent, arrow times SHALL be byte-identical. |
| F19 | *(Same run: the last scene held about 2.6 s past the last spoken word, then 0.4 s of empty page — a still ending.)* WHEN `scene_pacing` is `'sentence'`, the editorial deck SHALL hold its last scene 0.6 s past the end of the last voice clip (was 2.2 s), so the picture holds about 1 s past the last word. WHEN it is absent, the end SHALL be exactly as today. |
| F20 | *(Added 23 Dec after CI dry run 51327186074: three `bars` scenes drew a single bar — nothing to compare.)* WHEN `scene_pacing` is `'sentence'`, a `bars` scene with fewer than 2 bars SHALL be rejected as a SHAPE problem (never repaired), so the existing retry asks again. With the option off a one-bar chart SHALL pass exactly as today. |

## E48 — no rejected picture in the opening (25 Dec 2026, owner OK)

**Why:** a rejected hook scene joined the picture before it, which then stood for 19.6 s (Debt-Free Doctrine, video 7BisuPcPhLI) and 15.2 s (Investors Compass, run 51753884726).

- WHILE sentence pacing is on, the hook prompt SHALL name the scene types the hook accepts.
- IF a hook scene is still rejected after the normal attempts, THEN the planner SHALL ask exactly once more. Good scenes from earlier answers are kept (F15).
- Chapters, and templates without sentence pacing, SHALL CONTINUE TO work as before.
