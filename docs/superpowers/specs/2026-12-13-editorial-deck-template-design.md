# Editorial Deck — a dynamic, assignable video template (design + EARS spec)

*2026-12-13 · issue #128 · owner ask: "the template I will select from the admin panel, it could be
many other channels as well — make it a fully dynamic template which can be assigned to multiple
channels."*

## What it is

The white editorial look rebuilt in `explainer/remotion/cxb-deck.tsx` (CxbDeck) becomes a normal
registry template, `editorial-deck`, that the owner assigns to any number of channels from the
Studio admin panel. It is a fourth look inside the existing Living Diagram lane, next to
tile/glow, paper, map and images. Assigning it is data only. No code knows which channel uses it.

Reference and measured rules: `docs/handoff/2026-12-12-CXB-DECK-HANDOFF.md` (the CORRECTIONS box).

## Design

```
approved script ──► diagramSkeleton (sentences, verbatim)
                 ──► planEditorial: group sentences into short scenes (1–2 sentences, ~4–6 s)
                     + ONE brain call per chapter: pick a scene type + visual fields per scene
                     + validatePlan() per scene; a bad or missing scene becomes a safe fallback
                 ──► voice_lines.py (the channel's own voice, real word timings)   [shared]
                 ──► buildDiagramTimeline with EDITORIAL pacing (short gaps)       [shared]
                 ──► CxbDeck props: scenes + starts/durs + per-scene word timings
                     + the channel's theme (label, badge, readable accent) + music bed
                 ──► remotion render CxbDeck ──► episode.srt + chapter lines        [shared]
```

- **Words are never rewritten.** Each scene's `line` is the approved sentences, joined. The brain
  supplies only visuals (type, headline, fields). Anything it writes as narration is dropped.
- **Dynamic brand.** Paper stays white (the look). The accent comes from the channel's kit, made
  readable on white (darkened until contrast is at least 4.5:1). The mark is the channel's own
  badge. With no kit accent, the deck uses violet `#7C3AED`.
- **Fail-safe.** Any failure (plan, voice, render) throws, and the existing doc-lane catch falls
  back to the storybook look for that episode, with an ntfy alert and an Inbox row. Nothing new
  is needed for that.
- **Pacing.** Editorial uses its own timeline gaps: about 0.35 s lead and 0.3 s tail between
  scenes, against tile/glow's 1.0 s + 0.9 s. The reference changes scene every 4–5 s.

## Acceptance criteria (EARS)

**Registry**
- E1. The registry shall contain `editorial-deck` with `story_structure.doc_render: "diagram"`,
  `doc_presentation.style: "editorial"`, format `long`, and niches drawn only from
  `CANONICAL_NICHES`.
- E2. The registry entry shall contain no channel slug, channel name or channel colour.

**Planner** (`lib/editorial-plan.mjs`)
- E3. When the planner groups a chapter, it shall put every approved sentence into exactly one
  scene, in order, with the words unchanged.
- E4. When a scene would exceed 2 sentences or about 32 words, the planner shall start a new scene.
- E5. The planner shall make one brain call per chapter. It shall accept from the reply only the
  scene types and visual fields CxbDeck knows.
- E6. If a planned scene fails `validatePlan()`, or the brain gives nothing for it, then the
  planner shall use a fallback `title` scene built from the chapter title and the spoken words.
  It shall never leave a scene blank.
- E7. If the brain is unreachable for a whole chapter, then every scene of that chapter shall use
  the fallback, and the episode shall still render.
- E8. The planner shall never emit a `three` (WebGL) scene, nor the login-specific `mockup`
  scene, in an episode.
- E18. If a planned scene shows a number that the chapter's narration never says, then the planner
  shall replace that scene with the fallback. Numbers on screen must be in the narration.

**Lane** (`lib/diagram-episode.mjs`)
- E9. When `pres.style === "editorial"`, the lane shall use the editorial planner, the editorial
  pacing and the `CxbDeck` composition. All other styles shall behave exactly as before.
- E10. The lane shall pass each scene the word timings of its own lines, in ms from the scene
  start, so elements land on their spoken words.
- E11. The lane shall pass the channel theme: label, badge, and an accent readable on white.
- E12. The lane shall still write `episode.srt` and chapter lines from the real word timings.
- E13. `isDiagramPlanReply` shall accept the editorial reply shape `{ scenes: [...] }`.

**Renderer** (`CxbDeck`)
- E14. When `theme.accent` is given, CxbDeck shall draw every violet element in that accent.
- E15. CxbDeck shall play the episode's voice from the global line list (several lines per scene),
  and the music bed quietly under it when one is given.
- E16. The hand-written demo (`longvideo/demo/build-cxb-demo.mjs`) shall still render unchanged.

**Tooling**
- E17. The local dry run (`longvideo/diagram-episode-dryrun.mjs`) and the "Diagram dry run"
  workflow shall accept `editorial-deck`.

**The hook and the opening** (owner, 2026-12-13: "the 30 second hook is not added, and at the
start it's showing text which is not good — I want graphics and animated diagrams")
- E19. Every scene of the hook (the script's intro) shall be an animated diagram, never a text-only
  `title` scene. The first scene shall be `flow`: big step cards, a token that travels card to
  card on the spoken words, and a counter when the narration says a number.
- E20. If a planned scene is unusable, then the planner shall first join its sentences to the
  neighbouring diagram in the same chapter (at most 3 groups per diagram). It shall use a text
  scene only when the chapter has no usable diagram. Every sentence stays in one scene, in order.
- E21. A text fallback's headline shall be sentence case. Words the narration capitalises
  mid-sentence (names) keep their capitals.
- E22. When a template declares `story_structure.hook = { seconds }`, the script writer shall be
  asked for a timed hook (about 2.3–2.8 words per second) instead of a 2-sentence cold open.
  Templates without it shall get a byte-identical prompt.
- E23. No frame shall be empty while the voice speaks. Every card shows as a faint outline from
  the cut and goes solid on its word. Connectors keep carrying moving packets once drawn. Maps
  centre on the columns they use.
- E24. (v1.2.0, 2026-12-15) Every diagram scene (flow, map, tree, compare, bars, recap, stack)
  shall fill the body of the frame. Once its cards are solid, its content shall span at least
  35% of the frame height, centred in the space under the headline, and reach at least 65% of the
  way down. This applies at its smallest size too (3 recap items, 2 bars, 2 compare rows, 2 tree
  rows, a one-row map, 5 flow steps). Card titles shall be at least 26 px at 1080p, and detail
  text at least 20 px. One exception: a map label that is a single long word may shrink to 22 px
  rather than overflow its card. Measured 14 Dec: our scenes used 20% of the height, ending 54% down.
  Cloud X Berry's white videos use 45–66%, ending 77–91% down.
- E25. (v1.3.0, 2026-12-15) When a template declares `story_structure.opening = 'concrete'`, the
  script writer shall be told to open the hook and every chapter on something a diagram can draw: named parts
  (companies, people, places, machines), what moves between them, or a number. It shall not open
  on an imagined scene or a mood: no "Imagine…", no "Picture…", no time of day, weather or room
  described for atmosphere. It shall never say the story structure aloud ("the tension builds",
  "the payoff"). Templates without the key shall get a byte-identical prompt. Why: on 14 Dec,
  the hook and 7 of 8 chapters opened on a scene ("Before dawn a humming aisle of servers…"). The planner had
  nothing to draw, so those lines became 10–15 s text screens.

### Money scenes (v1.4.0, 2026-12-15; owner: "add the money web and receipt scenes")

Designs 1 and 2 from the channel audit (https://claude.ai/artifact/5UXZqaqtZCabCr5EzYzYFZ).

- E26. `web` — who pays whom. Fields: `headline`, `accent`?, `nodes` (3–6:
  `{ text ≤22, sub? ≤18, colour, icon, cue? }`) and `edges` (2–7: `{ from, to, label ≤16, cue? }`,
  where from/to are node numbers counted from 0).
  - Layout: the renderer places the nodes itself; the plan never gives positions. If one node
    touches at least 3 edges and more than half of them, it is the hub: a larger card in the
    centre, with the others around it. This needs at least 4 nodes, and that node must touch
    more edges than any other; a tie means no hub. Otherwise all nodes sit evenly on an oval.
  - Edges: each is a curved arrow from `from` to `to`, carrying a label pill. A two-way pair
    bends to opposite sides, so the two arrows never overlap.
  - Timing: each node goes solid on its spoken word. Each arrow draws once both of its nodes are
    solid, and on its own spoken word when it has one.
  - Motion: once drawn, coins keep travelling along every arrow, in its direction.
  - Space: the scene meets E23 (outlines from the cut) and E24 (at least 35% of the frame height,
    reaching 65% down).
- E27. `receipt` — what one thing costs, line by line. Fields: `headline`, `accent`?, `title`
  ≤24, `lines` (2–6: `{ label ≤22, value ≤12, cue? }`), `total`? (`{ label ≤14, value ≤14 }`)
  and `payer`? (`{ text ≤22, colour, icon }`).
  - Look: a paper receipt with a torn (zig-zag) bottom edge and the solid offset shadow.
  - Timing: each line prints (fades in) on its spoken word. The total lands after the last line,
    or on its own spoken word.
  - Numbers: a value that is a number (with an optional prefix or suffix such as `$` or `bn`)
    counts up when it appears.
  - Payer: when given, a "Paid by" card sits to the right of the receipt, with an arrow from the
    total. Without one, the receipt is centred.
  - Space: meets E23 and E24.
- E28. The planner may choose `web` and `receipt`, both in chapters and in the hook (after its
  opening `flow`). It shall reject a scene that does any of these, and send the reason back to
  the AI:
  - breaks a field limit above;
  - has an edge pointing at a missing node, or from a node to itself;
  - shows a value the narration never says (E18 applies to every edge label, line value and
    total).
  The prompt asks for `web` when 3 or more parties and what passes between them are named, and
  for `receipt` only when the amounts are said. Two new icons, `coin` and `bank`, are added for
  money.

### Number and quote scenes (v1.5.0, 2026-12-15; owner: "add the dot grid and quote card scenes")

Designs 4 and 5 from the channel audit.

- E29. `dots` — a share shown as a big number beside a grid of dots. Fields: `headline`,
  `accent`?, `count` (a whole number, at least 1), `of` (a whole number from 4 to 100, at least
  `count`), `value` ≤10 (the big number as said, e.g. "6 in 100" or "53%"), `label` ≤40 (what the
  number means), `source`? ≤40 and `colour`?.
  - Layout: the big number and its label sit on the left, the grid on the right. The grid is 10
    dots wide; 10 dots or fewer sit in two rows (4 makes a 2×2 square). Dots are as large as the
    space allows.
  - Timing: every dot is a faint outline from the cut. On the spoken number, the first `count`
    dots fill one by one in about 1.2 s while the big number counts up. The source fades in last.
  - Space: meets E23 and E24.
- E30. `quote` — a person's exact words. Fields: `headline`, `accent`?, `quote` ≤140, `who` ≤30
  (the person), `role`? ≤34, `year`? (4 digits), `source`? ≤44 and `accentWords`? (up to 3
  words of the quote, drawn in the accent colour).
  - Look: a white card with the solid offset shadow. Since there are no photos, a circle shows
    the person's initials. A year pill and the name sit above the quote.
  - Timing: the quote's words appear one by one, on the voice. The source fades in last.
  - Space: meets E23 and E24.
- E31. The planner may choose `dots` in chapters and in the hook, and `quote` in chapters only
  (the hook stays pictures). It shall reject a scene, sending the reason back to the AI, when it:
  - breaks a field limit above;
  - has `count` above `of`, or a count or total outside its range;
  - shows a `count` the narration never says, or an `of` never said (100 is allowed when the
    value is a percentage);
  - has a `quote` whose words are not all said in that scene's narration (no invented quotes);
  - shows any other number never said (E18: value, year, source).
  The prompt asks for `dots` ONLY when the narration says the number, and for `quote` ONLY when
  the narration reads a real person's words aloud.

### Chapter badge and timeline (v1.6.0, 2026-12-15; owner: "add the chapter badge and timeline scenes")

Designs 9 and 10 from the channel audit. The audit's "chip → data center → cloud" step bar
depends on each video's content, so it can't be automatic. The chapter progress below follows
Cloud X Berry's own pattern instead: a chapter number plus one dot per chapter.

- E32. Chapter badge and progress. No new fields: the planner already knows each scene's
  chapter.
  - Carrying it: every planned scene carries its skeleton key (`intro`, `ch1`…`chN`, `outro`).
    The deck props give each scene `chapterNo` (1…N for chapters, 0 for the hook and the outro)
    and `chapterStart` (true on a chapter's first scene). The props also carry `chapterCount`.
  - Badge: on a chapter's first scene, the headline gets a numbered badge (`01`, `02`…) in an
    accent-coloured rounded square before it.
  - Progress: on every chapter scene, a compact indicator sits left of the channel mark: the
    two-digit chapter number, then one dot per chapter. Finished chapters are accent dots, the
    current one is a wider accent pill, and the rest are pale.
  - Hook and outro: neither shows a badge or the indicator.
  - Space: the headline shrinks to fit beside the badge and the indicator, and never overlaps
    either.
- E33. `timeline` — dated events in order. Fields: `headline`, `accent`?, `events` (3–6:
  `{ date ≤12, text ≤24, cue? }`).
  - Look: a long horizontal line with one dot per event, spaced evenly. Labels alternate above
    and below the line, each joined to its dot by a short stem: the date in mono and the
    accent colour, the text in bold.
  - Timing: each dot and label appears on its spoken date. An accent line fills along the base
    line up to the newest dot.
  - Space: meets E23 and E24.
- E34. The planner may choose `timeline` in chapters and in the hook. It shall reject one that
  has fewer than 3 or more than 6 events, breaks a field limit, or shows a date the narration
  never says (E18). The prompt asks for it ONLY when the narration says the dates.

### Money split and news page (v1.7.0, 2026-12-15; owner: "add the money split and news page scenes")

Designs 11 and 7 from the channel audit.

- E35. `split` — where an amount goes. Fields: `headline`, `accent`?, `total`
  (`{ value ≤12, label? ≤22 }`) and `parts` (2–5: `{ label ≤22, value ≤12, colour, cue? }`).
  - Look: a tall bar on the left carries the total. Ribbons flow right to one bar per part, each
    labelled with its name and value.
  - Widths: a ribbon's width comes from the number in its own `value`. The plan never gives
    proportions, so a split can't show a breakdown the narration doesn't state. If any value
    has no number, all parts get equal widths.
  - Timing: the total bar is there from the cut. On each part's spoken word, its ribbon grows
    from left to right and its bar and label appear.
  - Space: meets E23 and E24.
- E36. `news` — a sentence from a news report, read aloud. Fields: `headline`, `accent`?,
  `sentence` ≤90 (the sentence the voice reads), `title`? ≤60 (the report's headline), `source`
  ≤44 (who reported it, and when) and `points` (0–2: `{ text ≤24, colour, icon }`).
  - Look: a redrawn browser window, with grey bars standing in for the article's body text. The
    address bar shows only a neutral "news article" label, never a domain, an outlet name or an
    outlet's colours or logo. The page must not pass for a real outlet's site.
  - Attribution: the `source` line under the page names who reported it.
  - Timing: the page is an outline from the cut, then the title appears. On the voice, a
    highlighter sweeps along `sentence`, and a cursor arrow points at it. Then `source`, then each
    `points` card appears to the right.
  - Without points, the window is centred and wider.
  - Space: meets E23 and E24.
- E37. The planner may choose `split` in chapters and in the hook, and `news` in chapters only.
  It shall reject a scene, sending the reason back to the AI, when it:
  - breaks a field limit above;
  - has a part count outside 2–5;
  - shows an amount or date the narration never says (E18);
  - is a `news` scene whose `sentence` or `title` contains a word the scene's narration never says
    (no invented headlines or quotes);
  - is a `news` scene without a `source`.
  The prompt asks for `split` ONLY when the narration says the amounts, and for `news` ONLY
  when the narration reads a reported sentence word for word and names who reported it.

### Usage meter (v1.8.0, 2026-12-15; owner: "add the usage meter scene")

Design 8 from the channel audit. The audit mock-up showed timestamps and token counts on every
log line. A video never says those, so they would break E18. Here each line is only what was
used and its stated amount.

- E38. `meter` — usage that adds up as it happens. Fields: `headline`, `accent`?, `title` ≤24
  (the window title, e.g. "API usage, one day"), `rows` (2–6: `{ label ≤26, value ≤12, cue? }`),
  `meter` (`{ label ≤22, value ≤14 }`) and `colour`? (the meter's colour; green by default).
  - Look: a dark terminal-style window on the left with traffic-light dots and the title in mono.
    Each row is a prompt mark, the label, and the value on the right. A blinking cursor sits on
    the line after the last row.
  - Meter: a white card on the right with the solid offset shadow: the meter label (small, mono,
    upper case), then the meter value large, counting up from the first row to the last row and
    landing on the stated value, then a bar filling at the same pace.
  - Timing: the window and card are outlines from the cut. Each row appears (no typewriter) on its
    spoken word.
  - Space: meets E23 and E24 (the window is at least 440 px tall).
- E39. The planner may choose `meter` in chapters and in the hook. It shall reject one that has
  fewer than 2 or more than 6 rows, lacks a `meter` value, breaks a field limit, or shows an
  amount the narration never says (E18). The prompt asks for it ONLY when the narration says the
  amounts and they add up over uses (per question, per call, per hour). For one item's cost
  broken into parts, `receipt` fits better.

### Titles and chapters packaging (v1.9.0, 2026-12-15; owner: "add the titles and chapters packaging")

From the channel audit's packaging advice.

What we found on the 14 Dec video:
- The title carried a "| AI & future tech Wisdom" tail, added by `docTitleFor` to every doc
  title from the niche.
- The description opened with "a daily ai future episode" and closed with "New episodes every
  day". Both are untrue: the channel posts on its doc days, and its topic is AI money.
- Chapters already exist and are valid YouTube chapters. Only the first one repeated the video
  title.

All of the following apply only when a template declares `story_structure.packaging`, the same
opt-in pattern as E22 and E25. Every other template's title, description and prompt shall stay
byte-identical.

- E40. Title: with `packaging.title_suffix = false`, the uploaded title is the episode title
  alone, with no "| authority" tail. It is still at most 100 characters, cut only at a word
  boundary.
- E41. Title shapes: with `packaging.title_shapes = true`, the script prompt's template line adds
  the template's `title_patterns` as the shapes to choose from, in the writer's own words, at
  most 60 characters. Editorial-deck's patterns become the shapes that win for Cloud X Berry
  (median views, 15 Dec 2026), written as shapes and never naming a channel:
  - "Nobody Has Explained X Like This Before"
  - "Who Really Pays for X?"
  - "The Entire X Explained" (no duration, so the title never promises a length the video does not have)
  - "X vs Y: The Most Confused Topic"
  - "X Will Finally Make Sense After This"
- E42. Description: with `packaging.description = 'plain'`, the description is:
  - "<channel> explains: <title>" (reads cleanly whatever punctuation the title ends with);
  - the intro;
  - "Chapters:" and the chapter lines, with the first one (at 00:00) named "Intro";
  - the outro;
  - "New episodes every <doc days in full>." from the channel's doc days, or no such line when
    it has none;
  - the hashtags;
  - the music credit when there is one.
  It never says "daily", and never uses the niche keyword line. The 4,900-character cap and the
  disclaimer append are unchanged.

### Flagship length (v1.10.0, 2026-12-15; owner: "add the longer flagship videos", about 15 minutes)

From the channel audit: Cloud X Berry's 15–30 minute videos get about 3× the median views of its
5–8 minute ones. Ours ran 6.6 minutes: 8 chapters, about 990 words at about 150 words a minute
including pauses. About 15 minutes means about 2,250 words. On the 14 Dec job, planning took
4.8 min, voice 11.2 min and render plus upload about 9 min, against a 120-minute CI limit. At 15
minutes the job should take about 65 minutes; 20 minutes (about 90) would be too close to the
limit given the voice service's retries.

Two gaps would have kept the video short even with a higher floor:
- The script prompt's JSON example says "120-150 words" per chapter, which contradicts any higher
  floor.
- Nothing enforces the chapter floor: `checkScript` only rejects chapters under 70 words, and
  only the hook has a quality retry (E22).

- E43. Template length. Editorial-deck declares `sections: ['hook', 'chapters:12', 'outro']`,
  `chapter_min_words: 180` and a new optional `chapter_max_words: 230`. It ships as minor version
  1.10.0, not 2.0.0: channels pin a MAJOR version (yt-bot pins 1), and `resolveAssignment` fails
  closed (`no_version_in_major`), so a 2.0.0 would block generation until every channel is
  re-pinned. Versions compare as numbers, so 1.10.0 > 1.9.0.
- E44. Word range in the prompt. When a template declares `chapter_max_words` (above its
  minimum), its plan line says "Every chapter text MUST be <min>–<max> words", and names that as
  replacing the 120–150 in the example above. A template without the key keeps its line
  byte-identical.
- E45. Short-chapter retry. For a template that declares `chapter_max_words`, a chapter under 85%
  of `chapter_min_words` is a quality note. It is sent back to the writer like the short-hook
  note ("chapter N is only X words — write at least Y"), and the best attempt is kept. It is never
  a reason to block a video. The fact check's record shows `chapterTarget` and `shortChapters` at
  Review. Without the key nothing changes: no note, no new fields.

### Pauses (2026-12-15; owner: "check the silence in the videos", chose "tighten to ~0.7 s / 0.45 s")

What we found on the 14 Dec yt-bot video:
- 85.6 of 398.7 s (21%) was silence below -50 dB, in gaps of 0.3 s or more.
- 27 of those gaps were almost exactly 1.5–1.6 s, one at every scene change. Each was
  `sceneTailMs` 300 + `leadMs` 350 + `padMs` 420 = 1,070 ms, plus about 0.5 s of silence built
  into every voice clip (its lead-in and tail).
- Gaps inside a scene were about 0.9 s: 420 ms plus the same clip silence.
- Cloud X Berry's pauses measure 0.45–0.88 s, with a median of 0.55.
- The storyteller pauses (`storyPauseMs`) never reach this lane, so none of this was intended.
- yt-bot has no music bed, so every gap is true silence. The owner chose to keep it voice only.

- E46. For the editorial lane, the gap between two lines shall run from the last spoken word of
  one to the first spoken word of the next, using the voice's word timings, so a clip's own
  lead-in and tail no longer add to it. That gap is 450 ms inside a scene and 700 ms at a scene
  change.
  - Clip timing: a clip starts early enough that its first word lands exactly on time. Clips may
    overlap only in their silent lead-in or tail, never in speech.
  - Scene cuts: a scene cut never comes before the previous scene's last word has ended.
  - Fallback: a line with no word timings falls back to today's timing.
  - Other lanes: they keep today's pacing, byte for byte. These are new options, used only by
    the editorial pacing.

### Dark theme (template audit step 3, 16 Dec 2026)

Debt-Free Doctrine and Investor's Compass use money-flow-diagram. Those videos are about 1% lit
pixels, with generic icons, and they drift off topic. The owner chose a dark twin of this deck
for both channels instead.

- E47. A template whose `doc_presentation.theme` is `dark` shall render this deck on a dark
  palette: page #0F1216, cards #181D24, ink #E8ECF1. It shall be the same scenes, motion and
  story rules as editorial-deck, and it is registered as its own template, `editorial-deck-dark`.
  - Accent: lightened until it reads on the dark page at 4.5:1 or more. An accent that already
    reads keeps its exact hue. The channels' #D9C7A7 and #E8C15A measure 11.3:1 and 10.9:1.
  - Text on an accent fill (chapter badge, mark, flow token, year pill, mockup button): dark
    #0F1216 when the fill is clearly light (luminance over 0.45), else white. White on those two
    accents would be 1.7:1; dark text is 11.3:1 and 10.9:1. Mid-tone fills such as the orange and
    green tiles keep their white glyphs.
  - The white deck: unchanged. Its accents are darkened to read on white first, so its fills keep
    white text. All 9 scene types render byte-identical before and after.
  - Catalogue: the 21 Nov dedupe removed colour-only storybook copies. This twin is one deliberate
    exception, because the palette is a new renderer mode, not a colour swap.

## Out of scope (later)

- Running example and photos (CORRECTIONS point 7). This needs the owner's rule that images
  match the spoken words, per channel.
- The Studio gallery preview video: stored with `scripts/store-template-preview.mjs` after the
  first good dry run.
- Shorts (9:16) in this look.
