# Behind The AI Bill: motion and graphics audit (26 Dec 2026)

Owner request: more graphs, motion and premium design, easy for everyone to follow. Audit and sample only; nothing live changed.

## Measured (5 frames a second; "still" = under 0.02% of pixels change; "nearly empty" = under 5% of the page used)

| | Newest video (24 Dec, zhWhgXGIHko, 467 s) | Cloud X Berry reference (240 s part) | Sample: today, 62 s | Sample: new, 62 s |
|---|---|---|---|---|
| Still time | 29.7% | 59.3% | 72.9% | 31.2% |
| Page used (middle value) | 7.2% | 12.3% | 8.2% | 19.1% |
| Nearly empty frames | 21.5% | 10.3% | 23.2% | 8.3% |

The sample moments come from the 17 Dec video, made before the 23 Dec motion floor; today's template would be less still there.

## Findings
1. **Same picture again and again.** 24 Dec: 64 scenes = 21 flow, 9 map, 8 tree, 8 title, 8 recap, 7 compare, and one each of bars, web, stack. All but a few are rows of white cards.
2. **Almost no graphs.** 1 of 64 scenes (13 s of 467).
3. **The script gives nothing to draw.** 4 of 64 scenes say a number that is not a year (Debt-Free Doctrine 25 Dec: 6 of 115). A graph may only show what the voice says, so graphics alone cannot fix this.
4. **A wrong number on screen.** `SBars` always prints a total of its bars: "total 175 %" (two survey answers, 24 Dec) and "total 1435 TWh" (2025 + 2030, 17 Dec). It also draws the largest bar full width, so 90% looks like 100%. All three deck channels share the scene.
5. **The reference is not busier, it is richer.** It is still more often than ours, but uses line and area charts, photos, phones, browser windows and tables.
6. **Every scene is a new page.** Nothing carries over, so the viewer re-reads the page each 5 to 8 s.
7. Viewer data is too thin to judge by: long videos have 2 and 7 views (average watched 19% and 9%).

## What research supports
- Picture and spoken word together (Mayer, temporal contiguity, effect about 1.3), remove what does not help (coherence, about 0.86), point at what matters (signaling, about 0.7). Figures from summaries of Mayer, not the original chapters.
- Moving from one chart to the next, instead of cutting, helps people follow the data (Heer and Robertson, 2007).
So: movement must carry meaning. Movement for decoration works against understanding.

## Plan
| Step | What | Size |
|---|---|---|
| 1 | Fix the graph scene: no total unless the voice says one; percentages drawn out of 100 | small |
| 2 | Three new scenes: `scale` (one square = an amount), `chart` (2 to 6 said points on real axes; dotted when projected), `crowd` (n of 100 shops, people or homes) | medium |
| 3 | Script rule: each chapter gets at least one sourced number or before/after pair, else says so; never invented | medium |
| 4 | Scenes that carry on: the ten shops become the base of the next picture | medium |
| 5 | Real-object scenes: data center, power line, chip, bill, payslip | large |
| 6 | The planner prefers a graph when numbers are said; no more than 2 card rows in a row | small |
Each step: switched off, private test video, owner OK, then on for this channel only.
Targets: a graph in at least 1 of 5 scenes, card rows under half, nearly empty frames under 10%, no still longer than 5 s.
Already built and switched off: fanout, bypass, trend (spec 2026-12-25-gsap-motion-scenes.md).

Sample (hand-made): Documents/bta-motion-audit-2026-12-26. The planner cannot make these scenes yet.
Conflict to settle: the 13 Dec style rule says hard cuts and no camera movement; step 4 loosens it inside a chapter.

## Word check (26 Dec, after the owner rejected samples 1 to 5)
Owner: movement does not match the words, and one screen stays while a long sentence is said. Samples 1 to 5 were timed to sentences and are superseded.
- Whole newest video (1,130 words): 49% of words have a clear picture change on them; longest run without one is 21 words; 57 runs of 4 words or more.
- Its first 44.5 s, meaningful words only: 38 of 78, longest run 24 words, 30% nearly empty frames.
- New hand-made sample, same voice, captions left out of the measure: 78 of 78, no run, 6.3% nearly empty, 15 pictures.
- Method: finished video at 5 frames a second; a clear change is more than 0.6% of the picture from 0.1 s before a word to 0.35 s after it. It cannot tell whether the change fits the word; that was checked by eye. "1990", "and", "2006" are estimated times (the voice file stores that phrase as one piece).

Rule for new scenes: each meaningful word starts its own visible change on that word, and the picture changes about every 3 s. This comes before the rest of the plan above. The planner cannot do this yet.
