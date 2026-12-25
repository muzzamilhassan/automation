# Motion scenes: three GSAP scene types for the editorial deck (spec, EARS)

*QA: [gsap-motion-scenes-qa.md](../../qa/gsap-motion-scenes-qa.md). Animation library: GSAP 3.14.2 (free licence), pinned in `explainer/package.json`.*

**Owner decisions**
- 25 Dec: after the side-by-side sample (`Documents/gsap-sample-2026-12/3-side-by-side.mp4`): "yes build the three reusable GSAP scenes".
- Standing: keep the Cloud X Berry grammar (hard cuts, no camera movement, still headline, cards ghost in and go solid on the spoken word, no bounce).
- Built switched off. No template or channel turns it on without the owner's OK, after the 26–27 Dec checks and a private test.

**The three types**

| Type | What it shows | Fields |
|---|---|---|
| `fanout` | something leaves one place and reaches several | `origin` {text, tag?, colour, icon}, `targets` [2–4 × {text, colour, icon, cue?}], `carries`? (icon) |
| `bypass` | a route bends around someone who gets nothing | `origin`, `skipped` {…, note?}, `target`, `back`? {text, cue?} (the return loop), `carries`? |
| `trend` | a line that dips and rises, or only rises | `lines` [1–2 × {text, colour, icon, shape: `dip-rise` or `rise`, measures?, low?, end?}] |

## Requirements

| ID | Requirement |
|---|---|
| G1 | `docPresentation` SHALL pass `motionScenes: true` only when the template says `doc_presentation.motion_scenes: true` (the boolean); otherwise no key. |
| G2 | WHILE the switch is off, every planner prompt SHALL be byte-identical to today's (pinned hashes), and a scene of a motion type SHALL be rejected like any type that is not allowed. |
| G3 | WHILE the switch is on, each chapter prompt SHALL add the three type descriptions and one rule on when to use them (naming the scenes whose words clearly match a type), and change nothing else. The hook SHALL allow them, but still open on `flow`. |
| G4 | The doc lane AND the plan-only dry run SHALL both pass the switch to the planner. |
| G5 | A motion scene with missing or too many parts, an unknown shape, an unknown colour or an over-long label SHALL be rejected. Labels SHALL follow the same limits as other cards (and the same 1.4× in sentence mode). |
| G6 | FACTS. A number on screen SHALL be said (E18 applies to every label). Every `fanout` target and every `bypass` card SHALL share a content word with what the chapter says. A `bypass` SHALL be refused unless its narration says that something is passed over. A `trend` line SHALL go up only if its narration says a rise, and dip only if it says a fall. |
| G7 | A `trend` SHALL always show the word "Illustration" on each card; the planner cannot remove it. The line has no scale and no numbers of its own. |
| G8 | Cards SHALL go solid on their spoken word (the shared rule in `cue-times.mjs`); the money SHALL leave before the card it goes to is named, and a route SHALL never bend before it is drawn. |
| G9 | The picture at a frame SHALL depend only on that frame: a frame rendered alone equals the same frame rendered in sequence. |
| G10 | The scenes SHALL follow the page palette (white, dark, ledger, archive), and every label SHALL stay inside its card at the longest allowed length. |
| G11 | Every existing scene type SHALL render exactly as before. |
| G12 | No registry template SHALL declare the switch in this change. |

## Out of scope
- The person-turns-into-a-robot morph from the sample (one story's drawing, not a reusable scene).
- Line charts from real figures: every point would have to be said aloud.
- Turning it on for any channel.
