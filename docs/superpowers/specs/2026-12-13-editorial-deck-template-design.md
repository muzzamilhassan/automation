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

## Out of scope (later)

- Running example and photos (CORRECTIONS point 7). This needs the owner's rule that images
  match the spoken words, per channel.
- The Studio gallery preview video: stored with `scripts/store-template-preview.mjs` after the
  first good dry run.
- Shorts (9:16) in this look.
