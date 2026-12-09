# Handoff — Living Map and the mixed documentary (issue #128)

**Written:** 2026-12-08, by the agent session of 3–8 Dec 2026.
**Why:** the work moves to a new laptop. The agent memory of the old laptop will not be there, so
this note carries the whole state of one work thread: the look of a new weekly history channel.
**Read it top to bottom before changing anything.** Section 0 is the one-minute version.

---

## 0. Start here (one minute)

- **What we are building:** the LOOK of a new long-term YouTube channel (history told with a living
  map). Working name on screen: "WHERE IT HAPPENED" — a placeholder.
- **The owner did not like a map-only video.** He approved a MIXED look: map + real old pictures +
  AI drawings in three styles + paper notes + charts + moving clips, all in one video.
- **His newest rule (6 Dec 2026):** nothing on the screen may stay the same for more than
  **2 seconds**. Every 2 seconds something visible must change.
- **State today:** the mixed look with the 2-second rule is built, tested and rendered as a
  3-minute sample. **It waits for the owner's verdict.**
- **Where:** branch `living-map-template` in `muzzamilhassan/automation`, issue #128.
  **NOT merged. Nothing uploaded to YouTube. No channel created.**
- **Do not** merge, upload, assign the template to a channel or create a channel until the owner
  says the look is OK.
- **Cost so far:** $0 (free AI tiers, free picture library, free GitHub Actions — the repo is public).

---

## 1. The goal and the plan the owner agreed to

The owner's plan is income from YouTube ads. On 2026-12-03 he asked for research on 4 new
long-term channels and 4 new templates. Four ideas were picked (research result, small-channel
data from public YouTube search):

| # | Channel idea | Language | Template name | Status |
|---|---|---|---|---|
| 1 | History told on a living map (map timelines) | English | **Living Map** (`living-map-atlas`) | **being built — this thread** |
| 2 | Prehistoric Earth | English | Deep-Time Field Guide | not started |
| 3 | Food history / where everyday things come from | English | Origin Trail | not started |
| 4 | Science in the owner's own voice (Urdu-Hindustani) | Urdu | Urdu Paper | not started; voice choice decided when it comes up |

Why map-history first: 58 % of the small channels found with it (18 of 31) had a video over 10K
views — by far the best of the ideas measured.

The five steps the owner said "go" to (2026-12-03):

| Step | What | Status |
|---|---|---|
| 1 | Build the look and render test videos on GitHub, **no upload** | done for the mixed look; owner saw the map-only version and rejected it |
| 2 | Owner watches and says OK / what to change | **NOW — waiting for the owner** |
| 3 | Owner creates the YouTube channel (~5 min) and connects it in Quarry Studio → "Add Channel" with the same Google account | after step 2 |
| 4 | 1 long video a week (script check: owner approves, or auto-approve after 2 h) | after step 3 |
| 5 | After 10 videos: no video with ≥ 1,000 views → change topic or stop; else channel 2, 3, 4 the same way | later |

Rules that shaped the plan: from 1 Feb 2027 new YouTube Partner applicants need 1,000 subs +
8,000 watch hours a year (or 20M Shorts views) — so launch one channel at a time; AI voices must
not give health/legal/finance/politics advice; videos must not read Wikipedia aloud.

---

## 2. What the owner said (his words are the requirements)

**5 Dec 2026 — he rejected the map-only video:**
> "man you jsut made vidoes from map and map lines you drwa is also not full and not well i don't
> want just maps also want drawing vox styles image and other graphich motion and paper style themes
> and other styles also in one video vidoe motion clips and things should move every 1 to 2 second
> so it attract persons so please make video not that i dont' like that vidoe man"

Meaning: one video that mixes Vox-style pictures/drawings, motion graphics, paper-style cards and
other styles WITH the map; moving clips; something visibly changes every 1–2 seconds. The map
itself is not the problem — he wants much more than a map. ("Map lines not full" was a real bug:
routes had a hole in the middle at some zoom levels — fixed in 1e025be.)

**5 Dec 2026 — the plan for the mixed look, his answer "1. go / 2. no idea go with best /
3. you all three":** go; the AI picture maker is the agent's choice (Agnes AI is used); drawing
style = all three (old engraving, flat Vox-like vector, paper cutout).

**6 Dec 2026 — the 2-second rule:**
> "keep it in mind i dont' want one scecne more then 2 second oen adn 2 second between each clip or
> scrince every that moment things should be cchange"

How it was read and built: no picture, map or card stays the same for more than 2 seconds; every
2 seconds something visible changes — a new picture, or the camera jumps closer to a detail and
back, or a new pin / line / number / light appears. It is NOT a completely new picture every 2
seconds (that would need about 60 AI drawings per 10-minute video). This reading was told to the
owner in chat; he has not answered it yet. If he wants a new picture every 2 seconds, that is a
setting and a cost question (more AI drawings), not a rebuild.

**Older decisions that still stand:** script auto-approve stays ON (2 h); the copies of videos on
other platforms are not touched for now; generated images are never posted to Facebook without his
approval.

---

## 3. Where everything lives

**Branch:** `living-map-template` — 21 commits ahead of `main`, 0 behind. Remote tracking is set:
`git pull` on the branch gets the latest.

**Issue:** https://github.com/muzzamilhassan/automation/issues/128 (OPEN — keep it open until the
look is approved and merged).

**Draft pull request:** https://github.com/muzzamilhassan/automation/pull/129 (it exists so the
work can be found from GitHub; it must not be merged before the owner approves the look).

**Commits, oldest first** (each message explains the why):

| Commit | Day | What it did |
|---|---|---|
| 46b5d9c | 4 Dec | place list with real coordinates + the narration lookup |
| bbc7227 | 4 Dec | map cue words, the map planner, two test scripts |
| da7b5c1 | 4 Dec | Living Map renderer on the doc lane, template entry, dry-run test options |
| f294c75 | 4 Dec | the world is baked into pictures (speed), every name gets its own space |
| 5416427 | 4 Dec | more time for the test render |
| 049325d | 4 Dec | a big jump in years switches at once |
| 762c4d1, bc5e3a3 | 5 Dec | cleaner chapter headlines; a real name keeps its apostrophe ("Chang’an") |
| fe470d8 | 5 Dec | every beat chooses what fills the screen (picture, drawing, note, chart, clip) |
| f39bc9f | 5 Dec | the picture finder: free library only when a picture is about the search, Agnes drawings, stock clips |
| 52e6a75 | 5 Dec | the pipeline fetches the media of every beat and tells the renderer what each one is |
| b26207a | 5 Dec | dry run: short-sample option (`max_chapters`) + Agnes and Pixabay keys on GitHub |
| 0811dac | 5 Dec | one shared map core + the mixed documentary video (`MixedDoc`) |
| 3e61f8a | 5 Dec | a later chapter is told which scene kinds the video has shown so far |
| bd15686 | 5 Dec | a map beat never opens empty; coming places wait as rings |
| 587bc5c | 5 Dec | a note shows its number only from the word that says it; a picture is never shown twice; off-topic pictures and telegram headlines refused |
| 1e025be | 5 Dec | a zoom is a visit (camera drifts back); beats are one or two sentences; the route-hole bug fixed |
| 955a8d2 | 5 Dec | a minute without an AI answer costs the planner no attempt |
| 640d9b8 | 6 Dec | **THE 2-SECOND RULE**: nothing stays on the screen longer than two seconds; picture search keeps two-letter names (Emperor Wu of Han gets his own portrait) |
| edfbc76 | 8 Dec | a step chart's light moves from box to box; the drawings of one beat keep one style |
| 7d13bfe | 8 Dec | saved an untracked research note (`research/agentic-video-agent-hermes-2026-11-18.md`, not part of this thread) |

**Files** (all new unless marked):

| Path | What it is |
|---|---|
| `lib/geo-places.json`, `lib/geo-places.mjs`, `lib/geo-historic.mjs`, `scripts/build-geo-places.mjs` | ~6,400 places with real coordinates (Natural Earth + a hand list of historic names); `findPlaces(text)` |
| `lib/map-plan.mjs` | `planMap` — the AI planner: one call per chapter, gives scenes, map cues and a `show` block per beat |
| `lib/scene-show.mjs` | rules for "what fills the screen"; **`pictureShots`, `restlessMoves`** = the 2-second rule |
| `lib/scene-media.mjs` | the pictures: free library (Wikipedia API) → Agnes AI drawing → stock clip; never blank |
| `lib/shown-numbers.mjs` | finds the spoken word a note's number is said on ("four thousand") |
| `lib/diagram-episode.mjs` (changed), `lib/diagram-cues.mjs` (changed) | the lane: runs the steps above in order and renders |
| `explainer/remotion/map/map-core.tsx` | the shared map: camera, marks, `MapStage`, `MapChrome`, `MapAudio`; camera roams |
| `explainer/remotion/map/MixedDoc.tsx` | the mixed documentary composition (`MixedDoc`) |
| `explainer/remotion/map/LivingMap.tsx` | the old map-only composition (`LivingMap`), kept |
| `explainer/remotion/map/index.ts`, `world.tsx`, `world-sheet.tsx`, `explainer/public/map/world-*.png` | compositions and the baked world pictures |
| `scripts/build-map-world.mjs` | rebuilds the baked world pictures |
| `studio/lib/template-registry.data.js` (changed) | template `living-map-atlas` ("Living Map Atlas") — not assigned to any channel |
| `.github/workflows/diagram-dryrun.yml` (changed) | the test render: inputs `max_chapters`, `plan_only`, `label`, `accent`, `voice`; env `AGNES_API_KEY`, `PIXABAY_API_KEY`; 240-min limit |
| `longvideo/diagram-episode-dryrun.mjs` (changed) | the dry-run entry (`--max-chapters N`, `--plan-only`, …) |
| `longvideo/diagram-demo/living-map-silk-road.script.json`, `living-map-black-death.script.json` | the two approved demo scripts |
| `tests/map-plan.test.mjs`, `scene-show.test.mjs`, `scene-media.test.mjs`, `geo-places.test.mjs` (+ changed `diagram-cues`, `diagram-plan` via others, `shown-numbers`, `template-registry`, `doc-storybook`) | the tests of this thread |
| `scripts/living-map-checks/` | the checking tools (stills, contact sheets, still-measure, library checks, download helper) — see section 6 |
| `docs/handoff/` | this note |

Not in git on purpose: `.env` (secrets), `explainer/public/scene-media/` and
`explainer/public/lf-*.json` (render input, rebuilt every run).

---

## 4. How a video is made (one page)

```
approved script (longvideo/diagram-demo/living-map-silk-road.script.json)
  → diagramSkeleton            sentences of the script (lib/diagram-plan.mjs)
  → planMap                    ONE AI call per chapter (lib/map-plan.mjs):
                                 scenes of 1–2 sentences, map cues (place, route, region, zoom,
                                 world, year, title) and a `show` block per beat:
                                 archive | draw | paper | graphic | clip  — or nothing = a map beat
  → voice                      one mp3 per sentence with word timings
                               (explainer/voice_lines.py; Kokoro voice bm_george on the test channel)
  → buildDiagramTimeline + resolvePlan     every cue is bound to its spoken word
  → step 3b (lib/diagram-episode.mjs):
        spokenNumbers   (lib/scene-show.mjs)  the word each note's number is said on
        pictureShots    (lib/scene-show.mjs)  a change every 2 s for every picture beat
        resolveSceneMedia (lib/scene-media.mjs) fetch / make the pictures and clips
        restlessMoves   (lib/scene-show.mjs)  a `moves` time wherever the story changes nothing
  → music (the channel's approved track)
  → props JSON explainer/public/lf-<slug>-diagram.json
  → Remotion composition MixedDoc (explainer/remotion/map/index.ts)
  → episode.mp4 + episode.srt (+ `credits`: who made every picture, for the video description later)
```

On GitHub this is started by `.github/workflows/diagram-dryrun.yml` → `longvideo/diagram-episode-dryrun.mjs`
→ `renderDiagramEpisode`. Nothing is uploaded by that workflow.

**The scene kinds and what the viewer sees**

- **Map beat:** the full living map. Pins appear at real coordinates, routes draw themselves and
  keep a light running along them, countries light up, a year counter follows the spoken years.
- **Every other beat:** a big panel (left 96 → 1256 px, top 186 → 826 px) with the picture, paper
  note, chart or clip; the map stays small at the top right (the journey so far, still growing);
  the year under it; the narration word by word along the bottom.
- **archive** = a real old picture from the free library (Wikimedia Commons via the Wikipedia API).
- **draw** = an AI drawing by Agnes in one of three styles (engraving / flat / paper cutout).
- **paper** = a cream paper note: title, lines arriving one by one, one key number that counts up
  the moment the narration says it.
- **graphic** = a chart: 2–4 boxes of a process joined by arrows, or 2–3 bars of a comparison.
- **clip** = real stock footage (Pixabay), looping with a slow zoom; if no clip exists, a still
  picture stands in and is made to move.
- A beat that got no picture at all falls back to a paper note made from its own words — never a blank.

The renderer must be self-contained TypeScript: the Remotion bundle does **not** import `lib/*.mjs`.
The lane computes times (`show.shots`, `scene.moves`, `scene.numAt`), and the renderer mirrors the
same formulas (`saidAt`/`slot` in `MixedDoc.tsx` = `saidAt`/`slotOf` in `lib/scene-show.mjs`).
**Change both sides together.**

---

## 5. The 2-second rule and how it is met

Constants in `lib/scene-show.mjs`: `CHANGE_MS = 2000`, `SHOT_MS = 6000`, `TAIL_MS = 200`.

| On screen | What changes every 2 seconds |
|---|---|
| A picture (archive / drawing) | `show.shots`: about every **6 seconds the next picture** (it fades in), in between **the camera jumps closer to another detail** of the same picture (punch 1, 2, 3). All the drawings of one beat share one style; the later ones look at the subject "nearer" / "wider". |
| The map | **A roam:** the camera goes twice as close to the place named last (else the one coming next), set a little off-centre, and comes back on the next move. A zoom cue is still a "visit" (held 9 s), then the roams go back to the whole chapter. Routes also keep a light running. |
| A paper note | **A light moves** behind the next line (number → title → lines) on every move. |
| A chart | **The light moves** to the next box or bar that has arrived; a dot keeps travelling along the arrows. |
| A still standing in for a clip | **Jumps closer** to a detail and back. |
| Real footage | Moves by itself — nothing added. |

`restlessMoves(scenes, cues, lines)` adds `scene.moves` wherever two story events are more than
`CHANGE_MS` apart, and returns `{ maxGapMs, gaps }`. The lane logs the result:

```
[diagram] media: 1 library, 16 drawings, 2 clips, 0 paper cards (3.6 min); longest moment without a change in the picture 2.2s
[diagram] media: 1 moments longer than 2s without a change: 136-138s
```

Captions (the words along the bottom) do **not** count as a change. A reported gap of 2.0–2.2 s
can happen when a number is counting up or in the last 200 ms of a beat — harmless; look at the
frames before calling it a bug.

---

## 6. How to check the work (commands)

Run from the repository root. On the new laptop first: `git checkout living-map-template && git pull`.

**Lane tests (fast, no network):**
```
node --test tests/scene-show.test.mjs tests/scene-media.test.mjs tests/map-plan.test.mjs tests/diagram-plan.test.mjs tests/diagram-cues.test.mjs tests/paper-plan.test.mjs tests/shown-numbers.test.mjs
```
Expected on 2026-12-08: **102 pass, 0 fail**.

**Whole suite:** `npm test` — about 2,900 tests. On 2026-12-08 at 7d13bfe: 2899 of 2908 passed; the 9
failures are old ones in files that do not load this code (`daily-excel-report`,
`destinations-lanes`, `studio-registry-surfaces`, `thumb-registry`: thumbnail-set assignments,
Facebook destinations, Excel report rows — the count there moves between 9 and 12 from run to run).
If a failure appears in any other file, it is new.

**Type-check of the renderer:**
```
node studio/node_modules/typescript/bin/tsc -p explainer/remotion/map/tsconfig.check.json
```
(needs `npm install` in `studio/` once). No output = clean.

**Render a short sample on GitHub (no upload):**
```
bash scripts/gh-personal workflow run diagram-dryrun.yml --ref living-map-template -f slug=investors-compass -f template=living-map-atlas -f script=longvideo/diagram-demo/living-map-silk-road.script.json -f label="WHERE IT HAPPENED" -f accent="#E8B04B" -f plan_only=0 -f max_chapters=2
```
- `max_chapters=2` = the opening + the first 2 chapters (about 3 minutes, ~28 minutes to render).
  Leave it out for the whole script (about 11 minutes of video, 30–45 minutes to render).
- `plan_only=1` only runs the planner and prints every scene title (cheap; good after planner changes).
- `script=…living-map-black-death.script.json` = the second demo story.
- The run appears at https://github.com/muzzamilhassan/automation/actions/workflows/diagram-dryrun.yml .
  The artifact is called `diagram-dryrun-investors-compass-<run id>` and is kept 7 days.
- Every render plans the beats again with AI: titles and beats differ from run to run. Two runs of
  the same command are never identical.

**Get the video of a finished run** (log + artifact, works on a slow line):
```
bash scripts/living-map-checks/wait-and-get.sh <run id> <folder name>
```
saves `<folder>/run.log` and unzips the artifact to `<folder>/unz/episode.mp4` + `episode.srt`
under the scratch folder (`Documents\zcode-scratch` — see `scripts/living-map-checks/README.md`).

**Check a video by eye:** one frame every 2 seconds joined into contact sheets — every two
neighbouring frames must differ. Then look at the stillest windows at 0.5-second steps:
```
bash scripts/living-map-checks/frames-every.sh ../../zcode-scratch/sample/unz/episode.mp4 ../../zcode-scratch/sample/frames 2
node scripts/living-map-checks/sheet.mjs ../../zcode-scratch/sample/sheet1.jpg 4 480 ../../zcode-scratch/sample/frames/f0002.jpg f0004.jpg …
ffmpeg -y -i ../../zcode-scratch/sample/unz/episode.mp4 -vf "fps=4,scale=480:270,format=gray" -f rawvideo ../../zcode-scratch/sample/frames.raw
node scripts/living-map-checks/still-measure.mjs ../../zcode-scratch/sample/frames.raw 4 480 270 2
```

**Check one moment of the renderer without a full render** (local stills — needs `npm install` in
`explainer/` and Chrome for Remotion on the first run):
```
node scripts/living-map-checks/build-moves-test.mjs     # a hand-made timeline; runs the REAL lane steps; prints the frames to look at
node scripts/living-map-checks/stills.mjs MixedDoc explainer/public/lf-moves-test.json ../../zcode-scratch/moves-stills <frame,frame,…> 0.5
node scripts/living-map-checks/sheet.mjs ../../zcode-scratch/moves-stills/sheet.jpg 3 640 <the png files>
```

**Ask the real picture library** (live Wikipedia API, ~1 request/second):
```
node scripts/living-map-checks/library-one.mjs "Emperor Wu of Han" art "Marcus Aurelius" place
node scripts/living-map-checks/library-why.mjs "Marcus Aurelius" art            # every candidate and why it was taken or refused
```

---

## 7. Renders so far (all on GitHub, none uploaded)

| Run | Commit | Result | Where a copy is |
|---|---|---|---|
| 47300981808, 47300990154 | 049325d (4 Dec) | the two 10-minute MAP-ONLY test videos (Silk Road, Black Death) — **rejected by the owner** | old laptop: `Documents\Living Map test videos\1 Silk Road (test video).mp4`, `2 Black Death (test video).mp4` |
| 47542837993, 47546522236, 47551762890 | bd15686 / 587bc5c (5 Dec) | first MIXED samples; flaws found and fixed each time | old laptop scratch only |
| 47556884179 | 955a8d2 (5 Dec) | mixed sample, 3.2 min: the mix was there; flaws = portrait of a LATER Han emperor shown for Emperor Wu; one engraving stayed 18 s | old laptop scratch `sample5-dl` |
| **47659429975** | 640d9b8 (6 Dec) | **first sample under the 2-second rule**, 195 s, 20 scenes: success; "longest moment without a change 2.2 s"; checked by eye on 96 frames (one every 2 s) — every pair differs. Weak spot found: the step chart at the end had only a small dot moving; drawings inside one beat switched style. Both fixed in edfbc76. | old laptop: `Documents\Living Map test videos\NEW LOOK sample (Silk Road, 3 min).mp4` (+ `.srt`) |
| **47988886511** | 7d13bfe (8 Dec) | **newest sample**, 201 s, 23 scenes: success in 14 minutes; 3 library pictures, 13 drawings, 2 clips; "longest moment without a change 2.1 s"; checked by eye on 100 frames (one every 2 s) — every pair differs, charts light their boxes, a beat keeps one drawing style. Flaws found (not fixed yet, see section 10): the LAST beat is a green-screen stock clip; two beats show a subject the narration does not name; a chart opens with an empty panel for about a second; a note's lines are the planner's wording | old laptop: `Documents\Living Map test videos\NEW LOOK sample (Silk Road, 3 min).mp4` (+ `.srt`), scratch `zcode-scratch\sample7\unz` |

Run URLs look like `https://github.com/muzzamilhassan/automation/actions/runs/<run id>`.

---

## 8. What is verified, and what is not

**Verified (running evidence, not words):**
- Lane tests 102/102; whole suite with only the old failures; renderer type-check clean.
- Still frames of a hand-made timeline (made with the real lane steps) checked by eye for every
  change type: map roams, picture punch-ins and crossfades, the note's light, the bar light, the
  box light, the still's jumps.
- Run 47659429975: 96 frames one every 2 seconds, all six contact sheets checked — every pair of
  neighbouring frames is different; the paper note's light moves; the map changes its view each time.
- A measuring tool on the same video: how much the picture changed in every 2-second window
  (captions left out). Old sample: 123 of 766 windows changed almost nothing, 8 still stretches of
  3+ seconds. New sample: 42 of 773 windows, 3 stretches — and those are a dark map whose camera
  moves (small on a pixel measure) and the step chart (fixed since).
- Live picture library with the fixed search: "Emperor Wu of Han" → `漢武帝.jpg` ("Traditional
  portrait of Emperor Wu of Han from an ancient Chinese book", Public domain); "Marcus Aurelius" →
  the Walters portrait; "Zhang Qian" → the Mogao mural.
- Run 7 (47988886511, the newest sample): success; 100 frames one every 2 seconds, all seven
  contact sheets checked — every pair of neighbouring frames is different; the step charts light
  their boxes; the pictures of one beat share a style. The measuring tool: 40 of 796 two-second
  windows under 2, all in three map beats whose camera moves (a dark map changes few pixels).
- The moved checking tools were each run from their new place in the repo on 2026-12-08
  (frames, sheets, stills, the live library checks, the type-check, and the download helper on
  run 7 itself).

**Not verified / do not assume:**
- The owner has NOT watched any mixed sample yet. His verdict on the look is open.
- The emperor fix is proven against the live library and by tests, but no render so far happened
  to ask for Emperor Wu — it is not yet seen inside a rendered video.
- A FULL 10-minute video has never been rendered with the mixed look and the 2-second rule (only
  the 3-minute samples). Longer videos need more AI drawings (~2× before the rule) and will take
  longer; watch the 240-minute workflow limit.
- The second demo story (Black Death) has not been rendered with the 2-second rule.
- Headline quality varies: the planner is an AI step. Rules and a checker (`mapSceneErrors`) keep
  headlines clean, but some are still clumsy ("Horses heat silk").

---

## 9. What to do next, in this order

1. **Wait for the owner's verdict** on the sample. Ask for it in plain words: "Watch the 3-minute
   sample. Is this the look you want? Tell me what to change." One thread, short sentences.
2. **If he wants changes:** change, then prove, then show:
   - look → `explainer/remotion/map/MixedDoc.tsx`, `map-core.tsx`
   - what changes when → `lib/scene-show.mjs` (+ the same formula in the renderer)
   - which pictures → `lib/scene-media.mjs` (search words, ranking, blocks)
   - what the planner asks for → `lib/map-plan.mjs` (prompt rules, `mapSceneErrors`)
   - then: lane tests → type-check → stills of a hand-made moment → push → dry run → frames by eye.
3. **If he says OK:** render the two full 10-minute test videos (same command without
   `max_chapters`, both demo scripts), check them, show them. Only then go to steps 3–5 of the plan.
4. **Production wiring (only after the look is approved):**
   - the owner creates the channel and connects it in Quarry Studio → "Add Channel";
   - assign template `living-map-atlas` to that channel;
   - add the secret `AGNES_API_KEY` to the production long-form workflow (`.github/workflows/longform-daily.yml`
     has `PIXABAY_API_KEY` but not `AGNES_API_KEY`; today only the dry run has it — without it
     picture beats fall back to paper notes);
   - merge the draft pull request to `main` (run the whole suite first; the production workflows
     on `main` must keep working);
   - put the picture `credits` into the video description (the lane already returns them).
5. After 10 videos: judge (≥ 1,000 views on any video?), then the next channel.

---

## 10. Known weak points and open decisions

- **The planner is AI and varies.** Every render splits beats and writes headlines differently.
  A plan-only run is cheap and shows every title before a long render.
- **Free AI services fail sometimes** (Gemini 429/503, Groq 429). A weekly render can fail if they
  are all busy at once. The fix so far: a minute without an answer costs no attempt. There is no
  paid fallback — the owner has not decided whether he wants one.
- **Agnes AI (drawings)** is a free tier: 10 images a minute, prompts may train their models,
  commercial use allowed. A 3-minute sample needed 16 drawings; a 10-minute video will need many
  more, so renders get longer. The key is the GitHub secret `AGNES_API_KEY` (dry run only so far).
- **The free picture library misses some subjects** (nothing found for "Black Death burial",
  "Siege of Caffa", "Antonine Plague", "Empress Leizu") — those beats get an on-topic AI drawing.
  So the planner must name things the way an encyclopedia does.
- **Stock clips can mismatch** (plants for "northern plains"). The caption is written to match the
  clip, but the clip search is only as good as its search words.
- **The step chart is the plainest scene** (dark boxes). It now has a moving light; a brighter
  design would help. And it **opens with an empty panel for about a second** (the first box waits
  for its spoken word). Fix idea: draw all boxes as faint outlines from the start and let each one
  light up on its word (a renderer-only change in `GraphicPanel`).
- **A green-screen stock clip can slip through.** Run 7's LAST beat (190–197 s) is a horse on a
  bright green chroma background (Pixabay "horse galloping"). Fix idea: in `findStockClip`
  (`lib/scene-media.mjs`) sample one frame with ffmpeg and refuse a clip where more than about
  30 % of the pixels are chroma green; the beat then takes the next clip or a still.
- **A picture can show a subject the narration does not name.** The planner decides what to look
  for, and nothing checks it against the beat's own sentences. Run 7: the Great Wall of China was
  shown for "he heard of great cities and busy markets"; a European-looking castle was drawn for
  a Han outpost (the drawing prompt was "Fortified outpost on a hill" — no culture, no era).
  Fix ideas: (1) a rule in `showOf` / `mapSceneErrors`: an archive `find` must share a real word
  with the beat's sentences, else the planner asks again; (2) drawing prompts carry the story's
  culture and era ("a Han dynasty outpost on a desert hill"), best added automatically from the
  places the chapter names.
- **Paper notes are the planner's wording.** Only DIGITS are checked against the narration
  (`showOf`); spelled-out claims are not. Run 7 showed "Travellers counted: zero / End to end:
  none" — a made-up tally. Tighten before the channel goes live (facts first): note lines should
  reuse the words of the beat, or be checked the way numbers are.
- **On-screen name "WHERE IT HAPPENED" is a placeholder.** Channel-name ideas checked against real
  YouTube search (no same-name channel found): Atlas Years, Map of Years, The Map Room, Where It
  Happened, Old Roads. Dropped: "The Shifting Map" (an active channel has exactly this name), "Maplines".
  This was not a @handle check.
- **A stranger commented on issue #128** (DanilZabolotskiy, 5 Dec: "use skink3-geo for the base
  map"). Checked then: one-person projects a few weeks old, not on npm, they prepare the same
  Natural Earth data this repo already uses. Not adopted, nothing installed, **no reply sent** —
  the owner decides whether to answer.
- Other open owner decisions from other threads (for example the policy-safety thread, issue #127)
  are not part of this handoff.

---

## 11. Rules that must not be broken

**From `AGENTS.md` (read it — it is the source of truth):**
- This repo belongs to the personal account `muzzamilhassan` only. It must never be pushed to,
  or operated under, the work account.
- **Never run `gh auth switch`.** For GitHub in this repo use `bash scripts/gh-personal <args>`
  (it reads the personal token from `.env` → `GITHUB_PAT`).
- Commits use the owner's personal name and email (already set in git config on the old laptop;
  set it again on the new one — see section 13).

**For this thread:**
- **Nothing is uploaded** to YouTube or anywhere else until the owner approves the look.
- **Do not merge** `living-map-template` into `main` before that. The `channel-*.yml` workflows on
  `main` are production.
- One issue at a time (#128); small commits that name the issue.
- Evidence before "done": quote the test output, the log line, the run id. Never say "it works"
  without them.
- Before any public upload, ever: the duration, title and duplicate gates (a spam strike once cost
  all four channels one to two weeks). Never re-upload a channel's own video.
- Secrets stay in `.env` and GitHub secrets. Never in chat, never in a commit, never on a command
  line (other programs can read command lines). A leftover `.auth` file in an artifact `.parts`
  folder holds a token — delete it.
- `PLAN.md` is add-only.

---

## 12. How the owner likes to be talked to

- Plain, simple English. Short sentences. No jargon; if a technical word is needed, explain it in
  a few words. Simple money amounts.
- One thread at a time, in story order: the problem → what was built → it worked / it failed →
  what happens now → what he will see. Several status threads at once are confusing.
- For a new feature: give a short numbered plan in chat first and **wait for a clear "go"** before
  writing code. Small fixes inside an approved feature do not need a new "go".
- Say what is true: a failure with its exact stage and reason is worth more than a hopeful claim.
  Tables and long technical detail belong in repo documents, not in chat.
- He is moving fast and typing quickly; his messages often have typos — read the meaning, do not
  comment on the spelling.

---

## 13. Moving to the new laptop — what is NOT on GitHub

GitHub has all the code, tests, tools and this note. These things are not in git:

| Thing | Why it matters | What to do |
|---|---|---|
| `.env` in the repo root | every key. This thread uses `GITHUB_PAT` (for `scripts/gh-personal`), `AGNES_API_KEY`, `PIXABAY_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `CEREBRAS_API_KEY`, `MISTRAL_API_KEY`, `HF_TOKEN`. The other automation needs the rest (Facebook, YouTube, TikTok, Threads, Pinterest, OpenAI, Studio, …). | copy the file by hand (USB or your own cloud). Never paste it into chat. |
| SSH key `~/.ssh/id_ed25519_github_personal` and the `github-personal` host in `~/.ssh/config` | `git push` / `git pull` use `git@github-personal:muzzamilhassan/automation.git` | copy both files, or create a new key on the new laptop and add it to the personal account on GitHub |
| git identity | commits must carry the personal name and email (see `AGENTS.md`) | `git config user.name …` and `git config user.email …` with the values from `AGENTS.md` |
| GitHub CLI login | the global `gh` account is the work account by the owner's rule; this repo always goes through `scripts/gh-personal` | log in as the owner decides; the script needs only `.env` |
| Node 24, npm, Git, Python 3, ffmpeg | tests and tools (old laptop: Node v24.19.0, npm 11.17.0, Git 2.53, Python 3.14, ffmpeg from the yt-dlp package). Rendering itself happens on GitHub. | install; ffmpeg on `PATH`, or set `FFMPEG_PATH` / `FFPROBE_PATH`, or put it in `ffmpeg-bin/` (`lib/ffmpeg.mjs` looks there) |
| `node_modules` | not in git | `npm install` in the root, in `explainer/` and in `studio/` (studio only for the type-check) |
| The agent memory of the old laptop | about 120 memory files of everything learned since August (owner preferences, account facts, every past project) | a zip is in `Documents\zcode-move-2026-12-08\` on the old laptop — see its README. If the memory cannot be restored, this note is enough for this thread |
| Old git stashes (4, from Sep–Nov 2026) | small old work-in-progress and state files; nothing of this thread | exported as patches in the same folder; apply only if the owner asks |
| Sample videos | the owner's test videos (folder `Documents\Living Map test videos\`) | copy the folder |
| Baked world pictures | `explainer/public/map/world-*.png` **are** in git | nothing to do |

First commands on the new laptop (after the clone):
```
git checkout living-map-template && git pull
npm install && (cd explainer && npm install) && (cd studio && npm install)
node --test tests/scene-show.test.mjs tests/scene-media.test.mjs tests/map-plan.test.mjs
```

---

## 14. Gotchas learned the hard way (each one cost time)

1. **Routes had a hole in the middle** at some zoom levels. The draw-on used a dash pattern on a
   long scaled path; the browser dropped a piece. Fixed in 1e025be (the drawn part is cut from the
   polyline's own points). It only showed at zoom ≈ 1.5–1.7, not in the world view.
2. **The wrong emperor.** The picture search dropped every word of two letters ("wu"), so any Han
   emperor matched. Two-letter words are names and stay.
3. **The first library answer is often off-topic** (camels in Ethiopia for "silkworm", a modern
   parade for "flagellants"). A picture is taken only when it is ABOUT the search: 1–3 words all
   must match, 4+ all but one, the last word always; medical/gross pictures, maps, photos of people
   at work, museum study sheets and non-free files are refused.
4. **Wikipedia API:** anonymous calls need a contact User-Agent and about 1 request per second
   (faster = HTTP 429). The old PC could not reach `commons.wikimedia.org` at all (GitHub runners
   can); the full file search also answers on `en.wikipedia.org`. File URLs carry `?utm_source=…`
   after the name — cut at `?`. Thumbs exist only at fixed widths. The lead picture's name arrives
   with underscores, file names with spaces — compare normalised.
5. **A note showed "0 years" for 10 seconds.** The renderer looked for a spoken word starting with
   the digits; the voice says "four thousand". Now `spokenNumberAt` finds the number word and the
   lane stores `scene.numAt`.
6. **A map beat froze ~20 s on a tight zoom.** A zoom is now a visit: after 9 s the camera drifts
   back; and since 6 Dec every map beat roams every 2 s.
7. **The planner's time in the log is not the video length.** `plan: 20 scenes, 22 cues (3.9 min)`
   — the 3.9 min is how long planning took. The video length is in `timeline: 3.3 min`.
8. **Reading titles from thumbnails misleads.** Crop the top-left tag instead of squinting at a
   whole frame (the tag sits at about x 40–700, y 32–96).
9. **`gh run download` stalls on a slow line.** The ranged parallel downloader in
   `scripts/living-map-checks/` resumes part by part. A `.tmp` piece from a killed download is
   valid data (rename it to `.part`); a piece starting with `50 4b` is a whole-file answer — drop it.
10. **The Windows temp cleaner wiped scratch files** when drive C: was 96 % full. Keep scratch
    under `Documents\`, never under `AppData\Local\Temp`. Background downloads die when the
    session closes.
11. **In a bash `case`, the pattern `*""` matches everything** — a poll loop never ended.
12. **A process listing prints every token that sits on a command line.** Tokens go through files.
13. **Baked map pictures** must use `stroke = 1 / ref` world px per zoom level (ref = the middle of
    the level's zoom range), or lines come out 3× too thick.
14. **The old measure `motionGaps` counts caption pops as motion**, so it cannot find a frozen
    map. `restlessMoves` (picture changes only) is the measure that counts.
15. **ffmpeg `tile` made a one-cell sheet** on the old PC; join frames with `xstack` instead
    (`sheet.mjs`).
16. **Foreground `sleep` of 25 s or more is blocked** in this agent's shell; long waits go through
    a loop of short sleeps or a background task. Foreground commands over 10 minutes are moved to
    the background automatically.
17. **A dark map changes few pixels even when the camera moves.** The still-measure tool flags map
    beats and small moving dots as "low change" — always look at the frames before believing it.

---

## 15. Suggested skills (call them with the Skill tool)

- `systematic-debugging` — for any bug (find the root cause first; most fixes above came from it).
- `writing-plans` — plan before a bigger change; the owner wants the plan in chat first.
- `test-driven-development` — lane changes in `lib/*.mjs` are easy to test first.
- `verification-before-completion` — before saying "done" or closing the issue.
- `to-spec` then `build-feature` — for the next new template (channels 2–4).
- `code-simplification` / `refactor-slice` — if the renderer grows.
- `pr` — when the pull request is prepared for review.

---

## 16. Links

- Issue: https://github.com/muzzamilhassan/automation/issues/128
- Branch: `living-map-template` · Draft PR: https://github.com/muzzamilhassan/automation/pull/129
- Test-render workflow: https://github.com/muzzamilhassan/automation/actions/workflows/diagram-dryrun.yml
- Runs named in this note: https://github.com/muzzamilhassan/automation/actions/runs/47659429975 ,
  https://github.com/muzzamilhassan/automation/actions/runs/47988886511
- First evidence comment (map-only look, 5 Dec): on issue #128
- Quarry Studio (where a channel is added): https://quarry-studio.vercel.app
- YouTube Partner Program thresholds from 1 Feb 2027: https://support.google.com/youtube/answer/12843009
