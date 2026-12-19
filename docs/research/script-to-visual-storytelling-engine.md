# Hook Intelligence + Script-to-Visual Storytelling Engine — research and architecture plan

**Status:** PROPOSAL, research only. Nothing here is built. Implementation waits for the owner's explicit approval.
**Date:** 2026-12-19
**Builds on:** `docs/superpowers/specs/2026-12-16-script-intelligence-design.md` (approved, phases 0–6 live) and
`docs/handoff/2026-12-19-SCRIPT-INTELLIGENCE-HANDOFF.md`.

> **Read this first: which code was audited.** The local `main` checkout at `c:\Users\hp\Desktop\personal\automation`
> is **116 commits behind `origin/main`**. It is missing every script-intelligence module (critic, packaging, research
> brief, performance). The audit was done on `origin/main` (`c061e2e1`, read through the clean worktree
> `.claude/worktrees/social-distribution`). Every `file:line` below refers to `origin/main`. Pull before reading them.

---

## Contents

1. Executive summary
2. Existing architecture audit
3. Existing template system analysis
4. Problems and opportunities
5. Research findings (summary; full references in §21)
6. Hook Intelligence architecture
7. Script-to-Visual architecture
8. Visual Relevance Engine
9. Audio/video synchronisation strategy
10. Template integration strategy
11. Rendering architecture
12. Recommended tools and providers
13. Data structures and example JSON
14. Workflow diagrams
15. Database changes
16. Cost and performance
17. Testing strategy
18. Implementation milestones
19. Risks and trade-offs
20. Acceptance criteria
21. References

Appendix A: a complete worked example (hook → script → scenes → timing → composition)
Appendix B: one paragraph becomes scenes on a footage template (Money Rulebook style)
Appendix C: small defects found during the audit (reported, not fixed)

---

## 1. Executive summary

**The pipeline already does more than most.** On `origin/main`:
- scripts are grounded in a fact pack, checked in code, reviewed by a critic and packaged;
- narration has word-level timestamps (Edge `WordBoundary`, or faster-whisper alignment for Kokoro);
- editorial and diagram scenes appear **on the spoken word** (`cue: {on: "word"}`);
- typed scene planners exist, and they never rewrite the approved words;
- a rule already stops any number from appearing on screen unless the narration says it;
- retention curves are already fetched for the top 5 videos per channel each night.

**The core problem is that the script and the visuals are designed in two separate passes.**
1. The writer writes words with no idea what can be shown. The hook is designed as **text only**:
   `research-brief.mjs` emits `hook_candidates: [{text, style}]` with no visual.
2. After approval, one of five planners invents the visuals from the finished words. There are four or more
   incompatible scene shapes.
3. Footage choice has no relevance floor: `broll-fetch.mjs` takes the best-scoring clip even when it scores 0.
   Nothing looks at an image to check that it shows what the sentence says.
4. Nothing measures whether a scene matched, repeated or lost viewers.

**The proposal: extend what exists. Replace nothing.**

| Piece | What it is | Where it lives |
|---|---|---|
| **Story Plan** (with Hook Intelligence) | The spec's `[P] PLAN` stage, which was never built. Before writing, one LLM call designs 4 hook concepts. Each concept is **audio + visual + on-screen text + promise + payoff + title angle + thumbnail text**. It also produces a chapter beat plan with a **visual intent** for each beat. A second call, from a different model where one is available, ranks the concepts. Code gates check facts, honesty, feasibility and promise-payoff. | `lib/story-plan.mjs` (new), wired into `yt-deepdive.mjs` |
| **Storyboard envelope** (`SceneSpec v1`) | One shared JSON shape that **wraps** each planner's existing scene payload. It adds purpose, visual kind, evidence needs, asset provenance, timing and QC. Renderers are unchanged. | `lib/storyboard.mjs` (new); stored in `scripts.full_render_input.storyboard` and `job_artifacts` |
| **Visual QC** | A tiered gate: code checks first (licence, grounded text, resolution, repetition by perceptual hash), then text match, then a vision-LLM yes/no judge for hook and evidence scenes only. A fallback ladder ends at a template diagram, never a blank frame. | `lib/visual-qc.mjs` (new), extends `lib/media-qc.mjs` / `lib/scene-media.mjs` |
| **`visual_grammar`** | An **optional** template block: allowed asset kinds, hook scene types, pacing, caption mode, transitions, AI-imagery policy. The defaults equal today's code constants, so behaviour without the block stays byte-identical. | `studio/lib/template-registry.data.js` + validator |
| **Scene-level retention** | The retention curve is joined to scene timings. The weekly report shows where viewers left, by scene purpose, visual kind and hook technique. Observations are fed back to the Story Plan as evidence. | `lib/performance.mjs`, `lib/performance-report.mjs` |

**What does not change:**
- Remotion stays the production renderer.
- HyperFrames stays on-demand.
- No LangGraph or LangChain is added to production.
- No new service and no new paid dependency is needed for the core.
- Every switch defaults to **off** and is turned on per template, in shadow first, the same way script intelligence
  was rolled out.

**Cost:**
- 2 extra text-LLM calls per documentary, plus up to about 40 small vision checks.
- About $0 on the current free tiers. Under about $0.10 per video if a paid vision fallback is used.
- The binding constraint is Groq's free tier (100 requests/day). Vision checks should go to Gemini, not Groq.

**Biggest risks:**
1. YouTube's **inauthentic-content** monetization policy (renamed on 15 Jul 2025) names "AI-generated content made
   with generic or unoriginal templates giving the impression of mass production" [Y8]. This plan helps against it,
   because every scene is tied to its own sentence. It cannot remove the risk on its own.
2. Vision-LLM judges are unreliable scorers. They are used here only for yes/no checks on a few scenes, never as
   proof of facts.
3. Model churn: Sora, Imagen and the Gemini Veo previews were all retired in 2026.

---

## 2. Existing architecture audit

Status key: ✅ works · 🟡 partial · ❌ missing.

### 2.1 Pipeline map (today)

```
GitHub Actions channel-autopilot.yml (cron 5,35 * * * *; job timeout 120 min)
  discover ─► auto-approve ─► produce (matrix, max-parallel 3)
                                 ├─ uvicorn services/ai  (/context /dedupe /embed — MiniLM-384 + Neon pgvector)
                                 └─ node channel-pipeline.mjs <slug>
                                      readiness → template preflight → quota gate → review gate
                                      ├─ clips lane: longvideo/shorts-clips.mjs  (all 5 live channels: shortsSource=clips)
                                      └─ doc lane:   yt-deepdive.mjs   (DOC_TIMEOUT_MS 75 min)
 doc lane:
  topic → research brief → style → groundedScript (write ⇄ claim-check, ≤3) → critic/refine → packaging
  → [approval: auto "now"] → TTS + word timings → doc_render branch:
       diagram  → planner per chapter (editorial|images|map|paper|diagram) → cues on words → Remotion
       storybook→ beats + photo/footage queries → DocV2 Remotion
  → chapters from real timing → media QC → upload (title, seoDescription, tags, SRT, thumbnail) → /embed
 nightly: analytics-nightly.yml → video_performance (+ retention curve for top-5)   Sundays: weekly report
```

### 2.2 Component audit

| # | Area | Status | What exists (evidence) | Gap |
|---|---|---|---|---|
| 1 | Video pipeline | ✅ | Doc lane `yt-deepdive.mjs:324-406` branches on `story_structure.doc_render`. Diagram failures fall back to storybook with an alert (`:368-398`). | — |
| 2 | Script generation | ✅ | `groundedScript` (`lib/grounded-script.mjs:32-90`); fact pack of ≤34 verbatim sentences (`lib/fact-pack.mjs:11,147`); `claim-check` in code (`lib/claim-check.mjs:122`); critic, refine and lint (`lib/script-{critic,refine,lint,pipeline}.mjs`); enforce on all 16 templates at a 2.0 bar. | The script shape is `{title,intro,chapters[{title,text,key_line?,footage?}],outro}`, with **no per-beat visual intent**. The spec's `[P] PLAN` stage (`lib/script-plan.mjs`) was **never built**. The scripted-Shorts lane (`youtube-engine.mjs`) is dormant and gets none of the checks. |
| 3 | Prompts / template selection | ✅ | Prompts are inline (`yt-deepdive.mjs:190-207`), with template additions from `lib/doc-template.mjs:36-113` and `lib/script-styles.mjs`. Template id comes from the Neon assignment (`youtube-engine.mjs:796-819`). | `story_structure.hook_classes` is **not read by the doc lane**; only the Shorts prompt uses it. |
| 4 | Video templates / styles | ✅ | 16 active and 7 deprecated templates in `studio/lib/template-registry.data.js`. Engine chosen by `doc_render` + `doc_presentation.style` (`lib/diagram-episode.mjs:60-70`). | Asset kinds, transitions and pacing are **code constants, not template data** (`lib/editorial-plan.mjs:11-19`, `lib/diagram-episode.mjs:23`). |
| 5 | TTS / audio | ✅ | Live channels use Kokoro (`voiceProfile.human: true`). Edge requests `boundary="WordBoundary"` (`explainer/edge_batch.py:31`, `voice_lines.py:123`). Kokoro is aligned with faster-whisper `tiny.en` + difflib against the known script (`voice_lines.py:73-87, 218-254`). Below 60% heard, it falls back to estimates (`:298-307`). Pauses are tuned word to word (E46). | No measured alignment error. Numbers are not normalised to spoken form before alignment. |
| 6 | Rendering | ✅ | Remotion `^4.0.524` (`explainer/package.json`). Props JSON in `explainer/public/` → `npx remotion render … --props` → duration from `calculateMetadata` (`Root.tsx:36-55`). Concurrency 2, retried once at 1. Shorts and clips use ffmpeg. | Four or more scene shapes (§2.3). No post-render visual checks beyond black and silence. |
| 7 | Remotion / HyperFrames | 🟡 | Remotion is production. HyperFrames runs only through `workflow_dispatch` (`hyperframes-create.yml`, `codeberry-video.yml`). | Scripts pin `hyperframes@0.8.152` while `package.json` has `^0.10.39`. |
| 8 | Asset discovery | 🟡 | Pexels + Pixabay video (`explainer/broll-fetch.mjs:107-140`); Pexels/Pixabay photos (`assets-photos.mjs`); Wikimedia with licence filter, term match, `narrationRelevance` and green-screen detection (`lib/scene-media.mjs:72-118, 292-400, 505-513`); Agnes AI images in the map and images looks (`scene-media.mjs:211-242`). Per-episode `excludeUrls`; a 400-id Shorts history. | **No relevance floor** for stock video (`broll-fetch.mjs:14-15,122-126`). `pickPremium` ignores relevance. **No vision or embedding check.** Credits are computed and then **dropped** (`diagram-episode.mjs:184` → `shipEpisode` ignores them). The anachronism check never fires (no `tags` returned). |
| 9 | AI model integrations | ✅ | `routeAndCall` (`lib/ai-adapter.mjs:509`) with catalog `studio/lib/provider-catalog.js`, usage rows and a 240 s timeout. Production reaches only Gemini and Groq. | The critic uses the same route as the writer (C8 not built). No vision capability. |
| 10 | Database / pgvector | ✅ | Neon via `postgres`. Tables are created in code (`CREATE TABLE IF NOT EXISTS`), with no migrations. `scripts.full_render_input` (jsonb) holds quality, packaging and research. pgvector `script_memory` 384-d (`services/ai/brain/store.py:101-135`), exact scan. | No asset-usage history across videos. No scene-level records. |
| 11 | Script memory / dedupe | ✅ | Five layers: title Jaccard (`lib/dup-gate.mjs`), `/dedupe`, `/context` anti-repeat, upload-intent key, embed hash. | The doc dedupe only sees about the first 256 word pieces (spec P11). There is no memory of **hooks** or **visual compositions**. |
| 12 | Publishing / analytics | ✅ | Upload with intent (`lib/upload-intents.mjs:597`), chapters from real timing, `seoDescription`, SRT `captions.insert`, `containsSyntheticMedia` from `lib/synthetic-media.mjs`. Analytics: `lib/performance.mjs` stores per-video metrics, traffic (top 10) and the **retention curve (top 5)** in `video_performance`. Weekly report on Sundays. | Retention is not joined to scenes. **Nothing is fed back** (`observedTypeOrder` is unused; `researchBrief` is called without `ownResults`). Impressions/CTR are refused by the Analytics API (they live in the Reporting API, §5.4). The synthetic-media flag ignores the assets actually used. |
| 13 | Orchestration / errors | ✅ | Node stages + `spawnSync` with timeouts; `job_steps`/`job_artifacts` for resume; ntfy alerts; fail-closed gates. LangGraph is used **once**, for the template-drafting bot (`services/ai/bot/graph.py`). | — (deliberately no framework change; see D1) |
| 14 | Testing | 🟡 | 237 `node:test` files; `tests.yml` on push; 10 Playwright specs (not in CI); `diagram-dryrun.yml` renders an MP4 artifact. Main carries **16 known failures**. | No rendered-video checks in CI beyond `media-qc` unit tests. No sync or relevance tests. |

### 2.3 Scene shapes in use (the fragmentation)

| Shape | Producer | Fields | Used by live channels |
|---|---|---|---|
| A. Diagram/map/image scenes | `lib/diagram-cues.mjs:211-253` `resolvePlan`; `lib/image-plan.mjs`, `scene-show.mjs` | `{n,title,startMs,endMs,layoutKind,show?,widgets,nodes,edges,…}` + global `cues[{do,t,scene}]` | No (looks available, unassigned) |
| B. Editorial deck (CxbDeck) | `lib/editorial-plan.mjs:389-418`, validated by `lib/cxb-plan.mjs` (`SCENE_TYPES`, 16 planner types) | `{t, headline, accent?, …type fields, words, chapterNo}` + `starts, durs, lines` | **yt-bot, DFD, IC** |
| C. Storybook beats (DocV2) | `lib/doc-storybook.mjs:197-234` | `{i, layout, chapterTitle, headline, text, photoQuery?, footage?, hold?}` + timing, `photo/broll/shot/pop` | **Money Rulebook, Quote Quarry** |
| D. Legacy | `longvideo/storyboard.mjs`, `make-longform.mjs` | `{type,text,ch,broll,…}` | No |

**Shared guards worth keeping:**
- `shown-numbers.mjs:176` `groundScene`: no number on screen unless it is spoken.
- The `unsaidWords` rule for quotes and news (`editorial-plan.mjs`).
- `diagramSkeleton`: the LLM adds visuals and never rewrites words.
- The "the 30-second hook is pictures only" rule (`HOOK_TYPES`, editorial-deck 1.1.0).

---

## 3. Existing template system analysis

**What a template is:**
- A versioned data entry in `REGISTRY_META` (`studio/lib/template-registry.data.js:135+`).
- It is validated by `studio/lib/template-registry.js` (`validateRegistryMeta` :119, `validateAssignment` :425).
- It is mirrored to Neon (`template_registry_index`) and assigned per channel through the panel
  (`POST /api/templates/assign`, audit row, kit mirror).
- Channels pin a major version and auto-adopt minor bumps.

| The template controls | The channel kit controls |
|---|---|
| Structure (`story_structure`: sections, chapter words, hook seconds, opening, packaging shapes) | Brand name, accent/bg/ink colours, logo |
| Script style and quality switches (`script_style`, `quality`) | Voice profile, music feels |
| Visual engine and look (`doc_render`, `doc_presentation.style/theme/doc_layouts`) | Audience line, CTA style, banned phrases |
| Thumbnail layout (`thumb_design`) | Slots, publish days, Shorts source |
| Safety (sources required, disclaimers) | Tags, hashtags, authority |

**What a template cannot express today:**
- which **asset kinds** it supports;
- the **hook's** visual rules (the editorial rule exists only as the `HOOK_TYPES` constant);
- **pacing** (`EDITORIAL_PACING`, `DIAGRAM_PACING` constants);
- **transitions** (0 occurrences in the registry);
- **caption mode**;
- **AI-imagery policy**.

The renderer is always `'remotion'` in the registry, so it is not a real dispatch key.

**Verdict: no architectural limitation justifies a new template system.** The registry already has every property this
plan needs:
- optional blocks that stay inert when absent (`script_style` and `quality` proved this);
- semantic versioning with pin and adopt;
- a validator;
- a panel assignment flow;
- channel-kit overrides.

The plan adds **one optional block** (`visual_grammar`, §10) and a few new scene types inside existing families. It
moves today's hard-coded constants into that block as defaults, so templates without it behave exactly as now.

House rules that still apply:
- no channel names in template text (test E2);
- no audience in templates;
- every version bump needs a changelog row;
- `template-registry.data.js` has mixed line endings, so edit it line by line.

---

## 4. Problems and opportunities

| # | Problem | Evidence | Effect on the viewer | Addressed in |
|---|---|---|---|---|
| V1 | The hook is designed as text only | `research-brief.mjs:77,129` `hook_candidates:[{text,style}]`; intro = "2 sentence cold-open" (`yt-deepdive.mjs:206`) | Viewers hear a mystery while the screen shows something generic | §6 |
| V2 | The words are written blind to what can be shown | Visuals are planned only after approval (`diagram-episode.mjs`, `doc-storybook.mjs`) | Abstract sentences become title cards or loosely related footage | §7 |
| V3 | No promise-and-payoff check | The critic scores `hook` (weight 0.15) but nothing checks that the opening's question is answered | Openings can over-promise, which is a misleading-metadata risk [Y7] | §6.4 |
| V4 | Title, thumbnail and hook are made separately | Packaging runs after the script; `hook_classes` is ignored by the doc lane | The click promise and the first 10 seconds can disagree | §6.5 |
| V5 | No relevance floor on stock footage | `broll-fetch.mjs:122-126` takes the top score even at 0; `pickPremium` ignores relevance | "Seductive details": unrelated footage hurts understanding (Mayer coherence, d≈0.86 [M1]) | §8 |
| V6 | No visual check at all | No CLIP, SigLIP or vision-LLM anywhere | A clip tagged "money" can show anything | §8 |
| V7 | Repetition is only caught by URL within one episode | `excludeUrls`, plus 400 ids in the Shorts lane; storybook reuses its pool on purpose (`yt-deepdive.mjs:642`) | The same footage across videos is also an inauthentic-content risk [Y8] | §8.3, §15 |
| V8 | Four or more scene shapes | §2.3 | Every cross-cutting check must be written four times | §7.3 |
| V9 | Credits and licences are lost | `diagram-episode.mjs:184` returns `credits`; `shipEpisode` ignores them | CC BY attribution duty unmet | §8.2 |
| V10 | The synthetic-media flag ignores the assets used | `containsSyntheticMediaFor({answers, kit})` | A realistic AI image could ship undisclosed | §7.5 |
| V11 | Pacing rules only log, never enforce | `restlessMoves` (`diagram-episode.mjs:126-128`) | Static stretches stay in | §9 |
| V12 | Retention is not tied to scenes | The curve is stored (top 5) but never joined | Nobody knows which scene loses viewers | §10.4 / M8 |
| V13 | Nothing learns from results | `observedTypeOrder` unused; `ownResults` not passed | The same weak hook shapes repeat | §6.6 |

**Opportunities that cost little, because the parts already exist:**
- Word timings and cue-on-word binding are done, so sync is an extension, not a rebuild.
- The fact pack plus `claim-check` lets the hook be checked for honesty in code.
- `research-brief` already proposes hook candidates and stores viewers' real questions.
- The retention curve is already collected.
- The deck validator (`cxb-plan.mjs`) is the right model for a shared storyboard validator.

---

## 5. Research findings (summary)

Full source list in §21. Anything marked **unverified** could not be confirmed on an official or primary page and must
be re-checked before money or code depends on it.

### 5.1 Narration ↔ visual design evidence
Mayer's multimedia principles (2023 summary, median effect sizes) [M1]:

| Principle | Effect size (d) | What it means here |
|---|---|---|
| **Temporal contiguity** | 1.31, the strongest | Show the thing **when the word is spoken**. Word-level timing is core, not polish. |
| **Coherence** | 0.86 | Cut interesting but unrelated footage. |
| **Signalling** | 0.70 | Highlight one key word or element, sparingly. |
| **Redundancy** | 0.10, weak and conditional | Don't burn the full transcript over rich graphics. Short keyword text is fine. Full captions belong in the CC track. |
| **Spatial contiguity** | 0.82 | Put labels next to the thing, not in a bottom bar. |
| **Personalisation / voice** | 1.00 / 0.74 | Use a conversational "you" and the most human voice available. |

These are lab **learning** outcomes, not YouTube watch time. Treat them as design rules to test, not as guaranteed
retention gains.

**Curiosity:**
- Information-gap theory (Loewenstein 1994) [M3]: curiosity comes from a perceived gap in knowledge.
- Kang et al. 2009 [M4]: higher curiosity went with better recall of surprising answers.
- YouTube's own (2014) hook tips [Y9]: start with a question; tell viewers in the first seconds what the video is;
  use a cold open.

### 5.2 Alignment
- Edge already gives exact word timings.
- For engines without timestamps, the text is known, so **forced alignment beats transcription**. Today's
  faster-whisper + difflib approach is a reasonable form of this.
- WhisperX alignment (BSD-2) is a heavier upgrade, and it leaves words such as "2014." or "£13.60" untimed unless they
  are normalised first [A4].
- stable-ts is MIT but **archived** [A5]. torchaudio `forced_align` is **deprecated** [A6]. aeneas is AGPL and stale
  [A7]. Avoid all three.
- Groq Whisper returns word timestamps (`timestamp_granularities[]=word`) at $0.04/hour of audio [A8]. It is a usable
  cloud fallback; its free-tier audio limits are unverified.
- Chatterbox has no timestamps and its repo says it is no longer maintained [A3].

### 5.3 Rendering
- **Remotion** fits a JSON storyboard best: typed props, `calculateMetadata` for duration, `Sequence` and
  `TransitionSeries`, and `@remotion/captions` [R2–R5].
- Overlapping transitions **shorten** total duration, so word-timed durations must add the overlap back [R3].
- Licence: free for individuals and companies of up to 3 people; above that, a company licence [R1].
- **HyperFrames** is Apache-2.0 and HTML-based, but pre-1.0 with near-daily releases (v0.10.50 on 2026-12-19) [R6–R8].
  Keep it for one-off agent-authored scenes.

### 5.4 YouTube data available to close the loop

| Need | Where it is available |
|---|---|
| Retention curve, 100 points per video (`elapsedVideoTimeRatio` × `audienceWatchRatio`, `relativeRetentionPerformance`, `startedWatching`, `stoppedWatching`) | Analytics API, one video per request [Y1][Y2] |
| Thumbnail impressions and impressions CTR | **Not** in the Analytics API. Reporting API `channel_reach_basic_a1` (since 2026-01-15) [Y3][Y4] — needs a reporting job created first |
| Search terms (`insightTrafficSourceDetail` for `YT_SEARCH`), traffic source types | Analytics API [Y1] |
| "Key moments" and "typical retention" | **Studio only** [Y5]. The 30-second "Intro" figure can be computed from the curve. |

**Quota:**
- Since 2026-06-01, `videos.insert` and `search.list` each have their own 100/day bucket at 1 unit per call [Y6].
- `captions.insert` costs 400 units and `thumbnails.set` 50, from the shared 10,000/day pool.

### 5.5 What YouTube officially says about discovery
- Search ranks on relevance (title, tags, description and content matching the query), engagement (including watch
  time for that query) and quality [Y10].
- Tags "play a minimal role" [Y11].
- Recommendations use satisfaction surveys, "not just watch time" [Y12][Y13].
- Misleading titles or thumbnails that don't deliver are a policy violation [Y7].
- **Folklore with no official source** (don't build on it): keyword density, tag stuffing, fixed "good CTR" or "good
  30-second retention" thresholds, magic upload times.

### 5.6 Media and AI providers
See §12 for the decision table.

**Stock media:**
- Pexels: 200 requests/hour and 20,000/month, free, commercial use allowed [P1].
- Pixabay: 100 requests per 60 s, responses must be cached for 24 h, "no systematic mass downloads" [P3].
- Unsplash requires hotlinking and attribution on every display, which fits a rendered video poorly [P5].
- Wikimedia and Openverse need a licence check per file; Openverse does not verify licences [P6][P8].
- Pexels and Pixabay terms both forbid bulk or systematic copying, so keep volume low and cache.

**AI images:**
- FLUX.1 [schnell] on fal costs $0.003/MP (Apache-2.0); FLUX.2 on fal $0.012/MP [G1].
- Imagen is shut down in the Gemini API [G3]; Gemini "Nano Banana" images cost about $0.034 each [G2].

**AI video:**
- The Sora API shut down on 24 Sep 2026 [G5].
- The Veo 3.1 previews in the Gemini API shut down on 22 Oct 2026 [G4].
- Kling 2.6 costs about $0.042/s at 720p [G6].

**Disclosure:** realistic synthetic scenes must be disclosed [Y14]. C2PA and SynthID marks may trigger YouTube labels
automatically.

### 5.7 Visual relevance tooling
- CLIP's model card puts deployed use **out of scope** [V1].
- SigLIP 2 (Apache-2.0) is the right embedding model if one is added [V2].
- Contrastive models behave like "bags of words" and fail on composition [V3][V4].
- Multimodal LLM judges agree with people on **pairwise** comparisons but diverge on **scores** [V5].
- Design consequence: ask yes/no or A-versus-B questions, randomise order, and make the judge name the visible
  evidence. Never trust a 1–10 score.
- `imagehash` pHash (BSD-2) handles near-duplicates. It is robust to resizing, not to mirroring [V6].

---

## 6. Hook Intelligence architecture

### 6.1 Principle
A hook is **one idea expressed three ways at once**: what the narrator says, what the screen shows, and the few words
printed on screen. It opens a question the video **really answers** with a sourced fact. The title and thumbnail make
the same promise.

### 6.2 Where it runs
It runs in the **doc lane**, as a new stage between the research brief and the writer. This is the `[P] PLAN` slot the
approved spec reserved and never built.

Why the doc lane only:
- All 5 live channels publish documentaries.
- Their Shorts are **clips** of those documentaries, so a Short's opening is a moment chosen from an existing video,
  not a written hook.
- The clips lane gets a lighter check instead (M7): the first sentence of a clip must work on its own.
- The scripted-Shorts lane is dormant and stays out of scope until it is revived.

### 6.3 Workflow (2 LLM calls + code)

```
inputs: topic · kit.audience · research brief (verbatim viewer questions, competitor angles, hook_candidates)
        · fact pack (sourced sentences with ids) · template.visual_grammar.hook (allowed scene types, asset kinds,
        max seconds, on-screen text rules) · title shapes · last 10 hooks of this channel (/context)
   │
   ▼
[H1] STORY PLAN — 1 LLM call (writer's provider, JSON mode)
     → 4 HookConcepts, each using a DIFFERENT technique (§6.7)
     → chapter beats: question → answer, with a visual intent per beat (§7.2)
   │
   ▼
[H2] CODE GATES per concept (no LLM, < 50 ms)
     G1 grounded   every number/name in audio, on-screen text and thumbnail text exists in the fact pack (claim-check)
     G2 honest     on-screen words ⊂ (narration of the hook ∪ title); no bait phrases (packaging BAIT regex); no "Imagine…"
     G3 payoff     `payoff.fact_ids` exist AND are assigned to a chapter beat; payoff chapter ≤ 3 for long videos
     G4 feasible   visual.scene_type ∈ template hook types; visual.kind ∈ allowed kinds; an `authentic_capture`
                   needs an asset that actually exists (library hit), otherwise the concept must name a fallback
     G5 fits       audio ≤ hook.max_words; on-screen text ≤ max_words (default 5)
     G6 coherent   title_angle, thumb_text and audio share the promise's key term (stem match)
     G7 fresh      not too similar to the channel's last 10 hooks (title-Jaccard style + /dedupe on the hook text);
                   technique differs from the last 2 episodes' techniques unless only one passes
   │  0 concepts pass → one repair call with the gate messages; still 0 → fall back to today's writer (logged)
   ▼
[H3] HOOK JUDGE — 1 LLM call, a DIFFERENT provider from H1 when one is available (the C8 idea)
     pairwise/ranking prompt, candidate order shuffled, must quote the line it judges, returns a RANK + per-criterion
     yes/no (clear? curious? credible? relevant to the title? does the picture show the same question?), never 1–10 scores
   │
   ▼
[H4] CHOOSER (code): best-ranked concept that passed all gates; ties → the technique least used in the channel's last 5
   │
   ▼
store StoryPlan {concepts, gates, judge, chosen, beats} in scripts.full_render_input.story_plan
   │
   ├─► WRITER: intro must open with the chosen audio hook (verbatim or near-verbatim; lint checks ≥ 70% content-word overlap)
   │           chapters follow the beats; the payoff beat must carry the payoff fact
   ├─► after write: G3' PROMISE KEPT — the payoff fact's key numbers/names appear in the assigned chapter, else refine that
   │           section once (existing refine), else HOLD (existing enforce path)
   ├─► PACKAGING: receives the chosen concept; title must pass G6 against it; thumb text = concept.thumb_text if it passes
   └─► VISUAL PLANNER (after approval): hook scenes are built FROM concept.visual (scene type, subject, on-screen text, cue words)
```

### 6.4 Evaluating hooks without misleading
- **Credibility is checked in code, not by the judge.** Gate G1 reuses `claim-check`. Gate G3 forces every opened
  question to have a sourced answer.
- **No false stakes.** The bait regex from `lib/packaging.mjs` applies to the audio and on-screen text as well as the
  title. Absolute words ("never", "always", "secret", "they don't want you to know") are allowed only when the fact pack
  says them.
- **The payoff comes early enough.**
  - Long documentaries: the main question is answered by chapter 3 at the latest.
  - Sub-questions may stay open as chapter-to-chapter loops.
  - "Open loop" count stays ≤ 2 at any time. More than that reads as a stall tactic.
- **The judge is advisory.** Its rank only orders concepts that already passed the gates. It cannot rescue a concept
  that failed one.

### 6.5 Title and thumbnail coherence
- Today packaging runs after the script and knows nothing about the hook.
- New order: the Story Plan proposes `title_angle` and `thumb_text` **with** the hook, and packaging still writes and
  checks the final titles.
- The added rule (G6, run again at packaging): the chosen title and the hook must share the promise's key term, and the
  thumbnail text must not promise anything the hook doesn't. Example: a "NO INTERNET?" thumbnail needs an audio hook
  about no internet.
- This is a code check (stemmed key-term overlap plus the existing `checkTitleAgainst`), not an LLM opinion.

### 6.6 Learning loop (M8)
Each video stores its hook technique, visual kind and scene type. The weekly report adds, per channel:
- the 30-second figure (`audienceWatchRatio` at 30 s, computed from the curve);
- `relativeRetentionPerformance` over the hook window, grouped by technique.

This is fed back to H1 as **observed evidence with its n** ("contradiction hooks: 3 videos, 30-s retention 41–55%").
It is never an automatic rule:
- below n = 5 per group the report says "not enough data";
- the plan never auto-bans a technique.

### 6.7 Hook technique catalogue (what H1 may choose from)

| Technique | Audio pattern | Natural visual pairing | Misuse guard |
|---|---|---|---|
| Contradiction | "It has no internet. It still works." | Show both halves: the condition, then the impossible result | Both halves must be facts in the pack |
| Curiosity gap / mystery | "So who sent that code?" | The thing, with the missing piece visibly absent (a "?" node, a crossed-out link) | Answered by chapter ≤ 3 (G3) |
| Unexpected fact | "A single prompt costs the company more than you think." | Big-number or dots scene, shown **on** the spoken number | The number is in the pack and spoken (`groundScene`) |
| Relatable situation | "You've typed that code a hundred times." | Everyday footage or a redrawn screen of the action | No invented personal anecdotes ("I once…") |
| Transformation | "From a bank vault to a six-digit code." | Before → after split or timeline | The two states are sourced |
| Strong question | "Why does your bank trust your phone's clock?" | The object the question is about, with the key element highlighted | Not a yes/no question the title already answers |
| Unexpected story | "In 2010, a…" | Timeline or archival photo with provenance | Dated facts only; archival needs licence and credit |
| Emotional connection | "Losing access to your money is a specific kind of panic." | Human footage of the situation (stock, relevance-checked) | No fear-mongering lines (lint already flags fear) |

Generic openers stay banned (existing lint): greetings, "in this video", channel-name openers, "Imagine…"/"Picture…",
and mood openers.

### 6.8 Why not multi-agent
Two calls are enough:
- one to generate diverse concepts with their visuals in the same thought;
- one to rank them, from another model family.

Everything else is code. Splitting "audio agent", "visual agent" and "story agent" into separate calls would make them
**disagree**, which is the exact problem being fixed. It would also triple Groq/Gemini usage on free tiers that already
rate-limit (100 requests/day on Groq).

---

## 7. Script-to-Visual architecture

### 7.1 Principle: meaning first, presentation second
- **The story decides what a scene must communicate**: its purpose, subject, the evidence it needs, and the cue word.
- **The template decides how it looks**: scene type, typography, colours, motion, pacing.
- **QC decides whether the chosen asset really shows it.**

### 7.2 Two-step visual design (why not have the writer output scenes)

| Step | When | Who | Output |
|---|---|---|---|
| **Visual intent** | Before writing (H1) | Story Plan call | Per beat: `{purpose, subject, kind_hint, must_show, evidence_need}`. Example: "evidence: show that both phone and server hold the same secret; kind: diagram". |
| **Exact scenes** | After approval, from the final words and TTS timings | The **existing** per-family planners (`editorial-plan`, `doc-storybook`, `image-plan`, …), now **given the beat intents** | Typed scenes in the family's own vocabulary, wrapped in `SceneSpec` |

Why two steps:
1. Approval happens on words. Scenes must bind to the **final** words and their word timings, which only exist after TTS.
2. The planners already guarantee they never rewrite words and that cues land on spoken words. That is proven code.
3. Keeping scene detail out of the writer keeps its prompt inside Groq's 8k tokens-per-minute limit.
4. The intent step still gives the "connected from the beginning" property. The writer is told what each beat will
   show, so it writes drawable sentences. The editorial "open chapters on drawable facts" rule (v1.3.0) generalises to
   every template.

### 7.3 The storyboard envelope (`SceneSpec v1`)
- It is **one JSON object per scene** that wraps the family's existing scene object in `visual.payload`.
- Renderers keep receiving exactly what they receive today. An adapter unwraps `payload` per family, which is
  byte-identical to the current props.
- The cross-cutting fields (purpose, evidence, asset provenance, timing, QC) are added once instead of four times.

**Where it is stored:**
- **Planned** storyboard (before assets): `scripts.full_render_input.storyboard`. It is small, and the panel and the
  weekly report can read it.
- **Resolved** storyboard (assets, timing, QC): `job_artifacts` (the existing table) as `storyboard.resolved.json`.
- It is kept as an Actions artifact like the SRT, and never committed.

**JSON, not database rows:**
- Scenes are always read and written as a whole video.
- No query needs a single scene, except the retention join, and that uses a small derived table (§15).
- This matches how `quality`, `packaging` and `research` are already stored.

The schema with an example is in §13.3. Field ↔ requirement mapping:

| Requested field | SceneSpec field | Filled by |
|---|---|---|
| Scene ID | `id` (`S01`…) | storyboard builder |
| Narration text | `narration`, `lines[]` (sentence indices) | from the approved script |
| Narration purpose | `purpose` (enum §13.3) | beat intent → planner |
| Visual description | `visual.intent` | beat intent + planner |
| Visual asset type | `visual.kind` (enum §7.4) + `visual.fallback_kinds` | planner, constrained by `visual_grammar` |
| Required subject/object | `visual.subject`, `visual.must_show[]` | planner |
| Camera angle / composition | `visual.composition` | planner (template layout decides defaults) |
| Motion / animation | `visual.motion` + family payload (e.g. deck `token`, image `moves`) | planner + template |
| On-screen text | `onscreen_text {text, at_word, role}` | hook concept / planner |
| Transition | `transition {in, ms}` | template `visual_grammar.transitions` |
| Estimated duration | `timing.est_ms` (words ÷ the template's measured words per second) | builder |
| Narration sync | `timing.start_ms/end_ms`, `cues[{on, nth?, do}]` → resolved `t` | existing `resolvePlan` / `cueTimes` |
| Asset source / generation ref | `asset {provider, id, url, file, licence, credit, provenance, phash, generated?: {model, prompt}}` | asset resolver |
| Factual verification needs | `evidence {fact_ids[], requires_authentic, ai_allowed}` | beat intent + rules (§7.4) |
| Visual relevance score | `qc {gates, text_match, judge, novelty, score, decision}` | Visual QC (§8) |

### 7.4 Choosing the visual kind (code rules, not model taste)

**Asset kinds:** `diagram` (template-drawn), `data_viz`, `text_card`, `map`, `authentic_capture`, `archival`,
`stock_video`, `stock_photo`, `ai_image_illustrative`, `ai_video_illustrative`.

| What the sentence does (purpose + claim type) | Allowed kinds, in preference order | Never |
|---|---|---|
| Shows a **real product feature or UI** | `authentic_capture` (owner library or allow-listed public web capture) → `diagram` (a generic **redrawn** device or screen, no real brand look) | AI image or video; a stock photo of a different app |
| Explains an **abstract mechanism** | `diagram` → `data_viz` | Stock footage "metaphors" unless the template is footage-only, and then relevance must pass the judge |
| States **numbers or data** | `data_viz` (bars, dots, split, meter), drawn from the fact pack's numbers | Any number that isn't spoken (`groundScene`) |
| Refers to a **real event, person or place** | `archival` with licence and provenance (Wikimedia PD, CC0, CC BY; NASA) → `map` / `timeline` diagram | AI imagery of real people or events |
| Sets an **emotional or everyday situation** | `stock_video` → `stock_photo` → `ai_image_illustrative` (only if the template allows it) | Footage showing brands, logos or recognisable people as "evidence" |
| Transition, recap or chapter title | Template scene (`title`, `recap`, chapter badge) | — |

**Hard rules:**
1. If `evidence.fact_ids` is non-empty, `ai_allowed` is false. Generated imagery is never presented as evidence.
2. Every non-template asset needs `asset.provenance` (source URL, licence, retrieved date). With no provenance, it is
   not used.
3. Any `ai_*` asset that looks realistic sets a `synthetic_realistic` flag. `containsSyntheticMediaFor` gets this flag
   added to its inputs (fixes V10). YouTube's rules [Y14] treat clearly animated or illustrative content as not needing
   disclosure. The flag errs toward disclosure.

### 7.5 Authentic screens: what is honestly possible
The owner's example ("show a real phone in airplane mode with the code appearing") needs a **real recording of a mobile
app**. CI cannot produce that automatically. There are three tiers, and the plan uses the highest one available:

1. **Owner capture library** (`assets/authentic/<subject>/…`, outside git if large, metadata in JSON). The owner
   records once on a phone or with `adb shell screenrecord`, which allows at most 180 s and no audio [P10]. It is
   tagged by subject. The planner looks for a matching subject before choosing a kind.
2. **Allow-listed public web capture** with Playwright (`recordVideo`/screenshot) [P11]:
   - only domains the owner approves;
   - low volume;
   - unaltered UI;
   - a "not affiliated" line in the description;
   - nominative fair use: show the real product to refer to it, never imply sponsorship [P12].
3. **Redrawn generic screen**: a new deck scene type `device` (M6), drawn in the template's style, with **no real
   brand look**. This is the same rule the deck already follows for `news` ("never a real outlet's look").

Tier 3 is the default until tier 1 exists for the subject. The scene's `visual.kind` records which tier was used, so
the weekly report can show how often the honest fallback was needed.

### 7.6 Per-family adapters (no renderer change)

| Family (live channels) | Today's planner | What changes |
|---|---|---|
| Editorial deck (yt-bot, DFD, IC) | `planEditorial` → CxbDeck props | Receives beat intents and the hook concept. Emits `SceneSpec[]`; `toDeckProps(storyboard)` = today's props. The hook window uses `concept.visual`. |
| Storybook / DocV2 (MR, QQ) | `doc-storybook` beats + photo/footage queries | `photoSearches`/`footage` queries come from beat `must_show`. Each beat becomes a `SceneSpec` with kind `stock_video`/`stock_photo`/`text_card`. QC picks among candidates. |
| Images / map / paper / diagram (unassigned) | `image-plan` etc. | Same wrap. Kept working because the owner keeps unused templates. |

---

## 8. Visual Relevance Engine

### 8.1 Tiered checks (cheapest first; later tiers run only where they matter)

| Tier | Check | How | Cost | Runs on |
|---|---|---|---|---|
| **T0 gates (code)** | Licence/provenance | Kind allow-list per template; Wikimedia PD, CC0, CC BY only (BY-SA treated as unclear until checked [P6]) | 0 | every asset |
| | Grounded text | `groundScene` numbers; on-screen words ⊂ narration ∪ title; `unsaidWords` for quotes and news | 0 | every scene |
| | Technical quality | Resolution ≥ template minimum (1080p video, 1280 px photo); aspect; duration ≥ the scene's time on screen (or loopable); not green-screen (existing); `blackdetect`/freeze on clips; ffmpeg `scdet` to cut multi-shot stock clips down to one shot [V7] | ms per asset | every asset |
| | Repetition | pHash (64-bit) per image and per sampled keyframe. Within an episode: Hamming ≤ 8 counts as a duplicate unless the scene is a declared `callback`. Across videos: check `asset_usage` for this channel's last 30 days (§15). | ms | every asset |
| | Brand/logo risk | Stock tags or captions with brand words → reject for footage kinds (Pixabay's licence restricts trademark use [P4]) | 0 | stock |
| **T1 text match (code)** | Meaning, cheap | Existing `narrationRelevance` / query-word match against the scene's spoken words and `must_show`. **New:** a floor, so a score of 0 is rejected. | 0 | stock, archival |
| **T2 judge (vision LLM)** | Meaning + context | One keyframe (or the photo). The prompt asks yes/no: "Does this image visibly show <must_show>? Name what you see that shows it. Does anything in it contradict '<narration>'? Is there a logo, readable brand or identifiable person?" With 2–3 candidates, ask **A vs B** in shuffled order. | 1 call per scene-candidate set | **hook scenes, evidence scenes, and footage scenes where T1 is borderline**; capped per episode |
| **T3 human** | Factual correctness of authentic material | A contact sheet (one frame per scene + narration line) attached to the run artifact. The owner reviews the first video of each template after switch-on, and any scene with `requires_authentic`. | owner minutes | sampled |

The future **T1.5** (SigLIP 2 embedding ranking) is deferred. It adds torch or onnx to the runner, and the judge
covers the need at this volume. Revisit if judge calls hit rate limits (§12).

### 8.2 Scoring, rejection and fallback
```
gates  : all T0 must pass                        → else reject candidate
score  = 0.35·text_match + 0.40·judge + 0.15·quality + 0.10·novelty      (judge: yes=1, partial=0.5, no=0, not run=text_match)
accept : score ≥ visual_grammar.min_score (provisional 0.60; set from the owner-labelled set in M0)
         AND (scene is hook/evidence → judge == yes)
fallback ladder per scene (first that passes):
  next candidate (≤ 3) → next query (from must_show) → next allowed kind (§7.4) → template diagram of the subject
  → typographic card with the scene's key phrase (never a blank frame, never an unrelated clip)
episode gates (shadow first, then enforce per template):
  hook window: 100% accepted at judge=yes        text-card fallback ≤ 10% of scenes
  no within-episode duplicate                     cross-video reuse ≤ 10% of assets
```

**The weights are a starting guess.** M0 builds an owner-labelled set of about 100 scenes, and the threshold is set
where the score best separates the owner's "fits / doesn't fit". The same shadow-then-enforce discipline was used for
the script critic.

### 8.3 The seven requested checks, mapped

| Check | Method | Automated? | Human needed? |
|---|---|---|---|
| **Meaning match** | T1 + T2 (yes/no on `must_show`) | Yes (probabilistic) | Calibration set; spot checks |
| **Context match** | T2 also sees the previous and next narration lines ("does it help explain *this* sentence?") | Partly | Spot checks |
| **Factual match** | Provenance rules + kind rules (§7.4); grounded on-screen text; authentic material from known sources only | Rules: yes. Truth of an image: **no** | **Yes**, for `requires_authentic` scenes. A judge saying "looks like Google Authenticator" is **not** proof. |
| **Timing match** | Cue time vs aligned word onset (±1 frame); rendered cut times vs plan (§9.4) | Yes | No |
| **Story continuity** | Code: adjacent scenes of the same chapter keep the same subject unless the beat changes; no hard cut from evidence to unrelated footage; chapter badge order. Optional T2 pair question on hook→chapter-1. | Mostly | Spot checks |
| **Repetition** | pHash within the episode + `asset_usage` across 30 days; scene-type sequence fingerprint vs the channel's last 5 videos (§10.3) | Yes | No |
| **Quality** | T0 technical checks + post-render media QC | Yes | First video per template |

### 8.4 Where an LLM score is not evidence
- A vision judge can say a frame *shows a phone with a code*. It cannot tell whether the app is really Google
  Authenticator, whether a photo is from the claimed year, or whether a chart is accurate. Claude's own docs list "cannot
  determine whether an image is AI-generated" and weak counting [V8].
- So factual correctness comes only from **provenance** (where the asset came from, under what licence, with what
  caption) and from **code** (numbers drawn from the fact pack).
- Charts are never "checked" by a model. They are **drawn** from numbers that `claim-check` already verified.

---

## 9. Audio/video synchronisation strategy

**Recommendation: keep the current approach and close four small gaps.** It is already the reliable and cheap option:
synthesizer word boundaries for Edge, and forced alignment of the known text for Kokoro.

| Item | Today | Change |
|---|---|---|
| Edge word timing | `boundary="WordBoundary"` ✅ | None. Use as **ground truth** to measure alignment error. |
| Kokoro word timing | faster-whisper `tiny.en` + difflib; estimates below 60% heard | (1) **Normalise numbers and symbols to spoken form** before matching ("$1,200" → "twelve hundred dollars"). (2) Record `heard_ratio` and median onset error per line in the storyboard. (3) If error matters on a hook line, align that line with `base.en`; it is small and CPU-feasible [A2]. |
| Cue binding | Cues land on `line.startMs + word.t0` ✅ | None. The `SceneSpec.cues` use the same `{on, nth}`. |
| Scene durations | From measured TTS + pause rules (E46) ✅ | If a template adds overlapping transitions (`TransitionSeries`), **add the overlap back** into scene durations [R3]. A unit test pins this. |
| Captions | Karaoke or word strip burnt in; SRT uploaded via `captions.insert` ✅ | `visual_grammar.captions.mode`: `keywords` (one signalled word per scene, Mayer signalling) for diagram-rich templates; `karaoke` only on footage scenes; the full text stays in the CC track (redundancy principle [M1]). |
| On-screen text | Deck `headline` + word cues | `onscreen_text.at_word` → cue. Max words per template. Never more than one text block per scene besides the headline. |
| Pacing | `pictureShots` / `restlessMoves` **log only** | Enforce `visual_grammar.pacing.max_static_ms`: a scene with no visual change for longer than that gets a planned move (punch-in or next picture), or fails QC in enforce mode. |
| Sound effects | None in production | Optional `visual_grammar.sfx: off|subtle`, default **off**. yt-bot stays voice only (owner decision, 15 Dec). |
| Music | `amix` 0.09; own library + CC-BY credits ✅ | None. |

**Why not Whisper transcription of the finished audio:**
- The text is known.
- Transcription can mishear or re-spell words and break the 1:1 mapping to storyboard words.
- Use the Groq Whisper word-timestamp API only as an emergency fallback when local alignment fails, with fuzzy mapping
  back to the script.

---

## 10. Template integration strategy

### 10.1 The new optional block
```js
// studio/lib/template-registry.data.js — inside a template entry (example: editorial-deck)
visual_grammar: {
  version: 1,
  asset_kinds: ['diagram', 'data_viz', 'text_card', 'authentic_capture'],   // allowed; order = preference
  ai_imagery: 'never',                    // 'never' | 'illustrative_only'
  hook: {
    max_seconds: 30,                      // mirrors story_structure.hook.seconds
    scene_types: ['flow', 'map', 'tree', 'compare', 'bars', 'stack', 'web', 'receipt', 'dots', 'timeline', 'split', 'meter'], // = HOOK_TYPES today
    onscreen_text: { max_words: 5, case: 'upper' },
    concepts: 'on',                       // 'off' | 'shadow' | 'on'  — Hook Intelligence switch
  },
  pacing: { word_gap_ms: 450, scene_word_gap_ms: 700, max_static_ms: 6000 },   // = EDITORIAL_PACING + new max_static
  captions: { mode: 'keywords' },         // 'keywords' | 'karaoke' | 'none'
  transitions: { default: 'cut', chapter: 'cut' },
  min_score: 0.60,                        // Visual QC accept threshold (calibrated in M0)
  qc: 'shadow',                           // 'off' | 'shadow' | 'enforce'
  sfx: 'off',
}
```

**Rules (the same discipline as `script_style`/`quality`):**
1. **Absent means today's behaviour, byte for byte.** Code defaults = today's constants. A test renders the props of a
   fixed script with and without an all-defaults block and asserts they are identical.
2. The validator lives beside `script-style-schema.mjs` and has closed enums. Unknown keys are errors. Scene types are
   checked against the family's `SCENE_TYPES`.
3. Each template gets its own values through a minor version bump, so channels auto-adopt. Rollback is one version
   bump.
4. Never a channel name and never an audience in the block.

### 10.2 Content vs presentation
- The **storyboard** says *what*: purpose, subject, must_show, evidence, cue word, on-screen phrase.
- The **template** says *how*: which scene type draws a "comparison" (deck `compare`, storybook `split` layout, paper
  note), typography and colours (kit accent over template defaults, already in `diagram-episode.mjs:139-155`),
  transitions, caption mode and pacing.
- The same beat ("phone and server hold the same secret") becomes a deck `compare` with icons in editorial-deck, and a
  `split` layout over footage in a storybook template.

### 10.3 Different niches without identical videos
- **Per-template scene preferences.** `visual_grammar.prefer: {compare: 2, web: 1, …}` weights the planner's choices
  per niche. Finance templates lean to `receipt`/`split`/`dots`; history to `timeline`/`archival`.
- **Anti-repetition across videos.** The sequence of (purpose, scene type) for each new storyboard is compared with the
  channel's last 5. If the first 6 scenes match an earlier video's first 6, the planner is asked once to vary the
  hook-window scene types.
- **Hook technique rotation** (H4 tie-break).
- **Policy reason.** "Templated storylines … with minimal narrative" and "giving the impression of mass production" are
  what the inauthentic-content policy names [Y8]. Varied, sentence-specific scenes are the defence. A shared intro and
  outro are explicitly allowed.

### 10.4 Template-side additions this plan would need (each its own approved version bump)
- Editorial deck: a `device` scene type (redrawn generic phone or laptop with a screen state; no brand look), for
  product-feature beats.
- Editorial deck: an optional `clip` scene type (a short authentic capture inside the deck frame), only after a capture
  library exists.
- Storybook: `must_show`-driven footage queries (generalising the 16 Dec "camera-friendly searches" for Quote Quarry and
  "photos that match the sentence" for Money Rulebook).

---

## 11. Rendering architecture

**Decision: keep Remotion as the production renderer.** It already renders every live channel. The storyboard maps onto
its props, and its timing primitives are stable [R2–R5]. HyperFrames stays on-demand for one-off agent-authored
pieces. It is pre-1.0 with daily releases, and the repo pins two different versions. Neither is worth a switch.

### 11.1 Who does what

| Layer | Responsibility |
|---|---|
| **Node.js (orchestrator)** | Stages and state; every LLM call through `routeAndCall`; Story Plan; storyboard build and validation; asset search and download; T0/T1 QC; judge calls; props adapters; render invocation; post-render QC; upload; analytics join. |
| **Python** | TTS (Edge/Kokoro), word alignment (`voice_lines.py`), embeddings and dedupe (`services/ai`). Optional later: pHash can stay in Node (sharp + a DCT) or use Python `imagehash`. Choose the one that adds no new dependency to the runner: Node `sharp` is already installed. |
| **AI models** | H1 story plan and hook concepts; H3 hook judge; per-chapter visual planners (existing); T2 vision judge. **Never** for numbers, licences, timing or final decisions. |
| **Remotion** | Deterministic drawing of typed props: no fetching, no randomness, no decisions. |
| **ffmpeg** | Clip trimming and scaling (existing), `scdet` keyframes, post-render checks, Shorts and clips composition (existing). |

### 11.2 Failure handling
- **Assets:** the fallback ladder (§8.2). A missing download moves to the next candidate. All failed means a template
  diagram or card. The storyboard records `fallback_used`, so it is visible, not silent.
- **Planner:** the existing diagram → storybook fallback stays. New: if storyboard validation fails, the family's
  current planner output is used without the envelope (shadow) or the episode is held (enforce).
- **Render:** the existing concurrency retry. New post-render QC **before upload**, extending `runMediaQc`:
  - scene-cut times vs plan;
  - freeze detection (`freezedetect`) longer than `max_static_ms`;
  - A/V duration delta under 100 ms;
  - loudness in range;
  - first-frame not black.
  A failure holds the upload and alerts, like a media-QC failure today.
- **Time budget:** the produce job limit is 120 min and the doc child limit 75 min. Each new stage carries its own
  timeout and **skips itself (logged) rather than failing the video** while in shadow mode.

---

## 12. Recommended tools and providers

| Need | Recommendation | Why | Cost (as researched 2026-12-19) | Status |
|---|---|---|---|---|
| Hook/plan LLM | Existing `routeAndCall` (Gemini → Groq) | Already integrated, logged and BYOK | Free tiers | **Use** |
| Hook judge | New capability `hook-review` → provider ≠ writer (Gemini ↔ Groq) | Self-preference bias of LLM judges [V9] | Free tiers | **Use** |
| Vision judge | New capability `visual-judge` → **Gemini Flash / Flash-Lite** first; Claude Haiku 5.5 as paid fallback | Gemini is already in the chain; Groq's 100/day is needed for text | Gemini 2.5 Flash-Lite $0.10/M input with a free tier (free-tier data may be used to improve products: acceptable for public stock frames, not for unreleased material) [G2]; Haiku about $0.0001–0.0002 per image [V8] | **Use** (M5); free-tier RPD **unverified** |
| Stock video | Pexels → Pixabay (existing) | Free, commercial use, API | Free; Pexels 200/h, 20k/month; Pixabay 100/min + 24 h cache | **Keep** + relevance floor |
| Factual images | Wikimedia (PD/CC0/CC BY) + NASA; Openverse only with a per-item licence check | Provenance | Free; set a descriptive User-Agent for 200 req/min [P7] | **Keep/extend** |
| Coverr | Optional extra footage | API with clear licence, but it includes AI-generated items (must be flagged) | Free tier 50/h | **Later, optional** |
| Unsplash, Mixkit | — | Hotlinking/attribution model doesn't fit video; Mixkit has no API | — | **Avoid** |
| Authentic UI | Owner capture library; Playwright for allow-listed public pages | Real evidence without ToS-violating crawling | Free | **Use (M6+)** |
| AI images | Only `illustrative_only` templates: FLUX.1 [schnell] via fal (Apache-2.0) or FLUX.2 | Cheapest with clear rights | $0.003–0.012/MP [G1] | **Optional, later**; owner OK needed (paid) |
| AI video | Not recommended now | Heavy churn (Sora, Veo previews retired), cost, disclosure, evidence risk | Kling about $0.042/s 720p [G6] | **Avoid for now** |
| Embedding relevance | SigLIP 2 base (Apache-2.0) | Only if judge limits bite | CPU, new dependency | **Deferred** |
| CLIP (OpenAI weights) | — | Model card: deployed use out of scope [V1] | — | **Avoid** |
| Near-duplicate | pHash (DCT over `sharp` grayscale 32×32 in Node, or Python `imagehash`) | Cheap, robust to resizing | 0 | **Use** |
| Alignment | Keep Edge boundaries + faster-whisper; Groq Whisper (word timestamps) as fallback | Known text → align | $0.04/audio-hour [A8] | **Keep** |
| Retention/CTR | Analytics API (curve, existing); Reporting API reach report for CTR | Only official sources | Free; needs a reporting job | **Use (M8)**; owner OK to create the job |

**Model churn rule:**
- Every new provider sits behind `routeAndCall` capabilities, so a retired model changes the catalog, not the code.
- Prices and limits here must be re-checked when a milestone that depends on them starts.

---

## 13. Data structures and example JSON

The schemas are validated by hand-written validators, in the house style (no zod/ajv), as `script-style-schema.mjs`
does.

### 13.1 `HookConcept`
```json
{
  "id": "h2",
  "technique": "contradiction",
  "audio": "Your phone has no internet. Airplane mode is on. You open Google Authenticator, and a fresh six-digit code appears anyway. Type it in, and it still works.",
  "visual": {
    "kind": "authentic_capture",
    "fallback_kind": "diagram",
    "scene_type": "device",
    "subject": "authenticator code screen with airplane mode on",
    "must_show": ["airplane mode indicator", "a six-digit code", "code refresh timer"],
    "motion": "airplane toggles on at 'Airplane'; code ring counts down; login check appears at 'works'"
  },
  "onscreen_text": { "text": "NO INTERNET. STILL WORKS?", "at_word": "works" },
  "promise": "explain how the code is made without any network",
  "payoff": { "fact_ids": ["fp:4", "fp:7"], "chapter": 1 },
  "title_angle": "How Google Authenticator works with no internet",
  "thumb_text": "NO INTERNET?",
  "fact_ids": ["fp:4"],
  "gates": { "grounded": true, "honest": true, "payoff": true, "feasible": "fallback", "fits": true, "coherent": true, "fresh": true }
}
```

### 13.2 `StoryPlan` (stored at `scripts.full_render_input.story_plan`)
```json
{
  "version": 1,
  "mode": "shadow",
  "concepts": ["…4 HookConcepts…"],
  "judge": { "provider": "groq", "ranking": ["h2", "h4", "h1", "h3"], "notes": { "h2": "both halves visible; question is concrete" } },
  "chosen": "h2",
  "chosen_reason": "rank 1 among gate-passers",
  "beats": [
    { "chapter": 0, "purpose": "hook_contradiction", "must_show": ["airplane mode", "six-digit code"], "kind_hint": "authentic_capture", "fact_ids": ["fp:4"] },
    { "chapter": 1, "purpose": "payoff", "question": "who makes the code?", "answer_fact_ids": ["fp:4", "fp:7"], "must_show": ["one secret copied to phone and server"], "kind_hint": "diagram" },
    { "chapter": 1, "purpose": "explain", "must_show": ["secret + current time → six digits"], "kind_hint": "diagram", "fact_ids": ["fp:7", "fp:9"] }
  ],
  "calls": { "plan": 1, "judge": 1, "repair": 0 }
}
```

### 13.3 `SceneSpec v1` (planned → resolved)
`purpose` enum: `hook_*` (one per technique), `setup`, `explain`, `evidence`, `example`, `data`, `payoff`, `transition`,
`recap`, `callback`, `outro`.

```json
{
  "id": "S02",
  "chapter": 0,
  "section": "hook",
  "lines": [2],
  "narration": "You open Google Authenticator, and a fresh six-digit code appears anyway.",
  "purpose": "hook_contradiction",
  "visual": {
    "intent": "A phone with airplane mode on still shows a fresh authenticator code",
    "kind": "diagram",
    "fallback_kinds": ["text_card"],
    "scene_type": "device",
    "subject": "authenticator-style code screen (generic, no brand look)",
    "must_show": ["airplane mode indicator", "six-digit code (digits masked)", "refresh ring"],
    "composition": "phone centred, 62% of frame height, status bar visible",
    "motion": "ring counts down; masked digits flip at 'appears'",
    "payload": { "t": "device", "headline": "Still makes a code", "accent": "code", "screen": "code", "status": ["airplane"], "digits": "masked" }
  },
  "onscreen_text": null,
  "cues": [{ "on": "appears", "do": "flip" }],
  "transition": { "in": "cut", "ms": 0 },
  "timing": { "est_ms": 4300, "start_ms": 3420, "end_ms": 7980 },
  "evidence": { "fact_ids": [], "requires_authentic": false, "ai_allowed": false },
  "asset": { "provider": "template", "provenance": "drawn by editorial-deck/device", "licence": "own", "credit": null, "phash": null },
  "qc": {
    "gates": { "licence": "pass", "grounded_text": "pass", "quality": "pass", "repeat": "pass" },
    "text_match": 1.0, "judge": "yes", "judge_evidence": "phone outline, plane icon in status bar, six masked digits",
    "novelty": 1.0, "score": 1.0, "decision": "accept", "fallback_used": "authentic_capture→diagram (no library clip)"
  }
}
```

Note the masked digits. A real code such as "482 913" would be an **unspoken number on screen**, and the existing
`groundScene` rule correctly rejects that. The design follows the rule rather than working around it.

### 13.4 `scene_observation` (derived, M8)
```json
{ "video_id": "abc123", "scene_id": "S02", "purpose": "hook_contradiction", "kind": "diagram", "scene_type": "device",
  "hook_technique": "contradiction", "start_s": 3.42, "end_s": 7.98,
  "watch_ratio_in": 0.93, "watch_ratio_out": 0.81, "drop": 0.12, "stopped_share": 0.04, "as_of": "2026-12-27" }
```

---

## 14. Workflow diagrams

### 14.1 End-to-end (new stages marked ★; everything else exists)
```
Topic (existing order) ──► Research brief (existing: viewer questions, competitor angles, hook_candidates)
        │                        │ + ★ observed hook/scene results (M8, with n)
        ▼                        ▼
Audience (kit.audience) ──► ★ STORY PLAN [H1] 4 hook concepts (audio+visual+text+promise+payoff+title angle+thumb)
SEO intent (brief)                         + chapter beats with visual intents
        │                  ★ CODE GATES [H2] grounded · honest · payoff · feasible · fits · coherent · fresh
        │                  ★ HOOK JUDGE [H3] other model, rank only        ★ CHOOSER [H4]
        ▼
Write (existing groundedScript; intro = chosen hook; chapters follow beats)
        ▼
Gates (existing claim-check · lint · dedupe) + ★ PROMISE KEPT
        ▼
Critic/refine (existing; hook dimension now judged against the chosen concept)
        ▼
Packaging (existing) + ★ title/thumb coherence with the chosen concept
        ▼
Approval (existing auto-approve; holds unchanged)
        ▼
TTS + word timings (existing; ★ number normalisation, alignment error recorded)
        ▼
Visual planner per family (existing) ◄── ★ beat intents + chosen hook visual
        ▼
★ STORYBOARD (SceneSpec v1) ─► asset resolve (existing providers) ─► ★ VISUAL QC T0/T1/T2 + fallback ladder
        ▼
Props adapter (= today's props) ─► Remotion render (existing)
        ▼
Media QC (existing) + ★ post-render sync/freeze/AV checks ─► chapters, ★ credits, ★ synthetic flag from assets
        ▼
Upload (existing) ─► ★ asset_usage rows
        ▼
Nightly analytics (existing curve) ─► ★ scene_observations ─► weekly report ★ "where viewers left" ─► back to Story Plan
```

### 14.2 Hook decision
```
H1 concepts (4) ─► H2 gates ─┬─ ≥1 pass ─► H3 rank ─► H4 choose ─► store, pass to writer/packaging/planner
                             └─ 0 pass ─► 1 repair call ─┬─ ≥1 pass ─► H3 …
                                                         └─ 0 pass ─► today's writer path (logged, no hold)
shadow mode: everything runs and is stored; the writer still uses today's prompt.
```

### 14.3 Per-scene visual resolution
```
SceneSpec(planned) ─► kind order from §7.4 ∩ template.asset_kinds
  └► for kind in order: candidates (≤3) ─► T0 gates ─► T1 text ─► [T2 judge if hook/evidence/borderline] ─► score
        accept? ─► resolved   else next candidate → next query → next kind
  └► nothing passes ─► template diagram of subject ─► typographic card     (fallback_used recorded)
```

---

## 15. Database changes

**Phases M1–M5 need no new tables.**
- The Story Plan and planned storyboard go in `scripts.full_render_input` (jsonb), like `quality`, `packaging` and
  `research`.
- The resolved storyboard goes in `job_artifacts`.

Two **additive** tables later, created in code with `CREATE TABLE IF NOT EXISTS` like every other table (no migration
system exists):

```sql
-- M2: cross-video repetition memory
CREATE TABLE IF NOT EXISTS asset_usage (
  id           bigserial PRIMARY KEY,
  channel_slug text        NOT NULL,
  video_id     text,                       -- null until upload
  script_id    text        NOT NULL,
  scene_id     text        NOT NULL,
  asset_key    text        NOT NULL,       -- provider:id, or sha256 for generated/own
  phash        bigint,                     -- 64-bit pHash (keyframe or photo)
  kind         text        NOT NULL,
  licence      text,
  used_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS asset_usage_channel_time ON asset_usage (channel_slug, used_at DESC);

-- M8: retention joined to scenes (derived; recomputable from video_performance + storyboard)
CREATE TABLE IF NOT EXISTS scene_observations (
  video_id      text        NOT NULL,
  scene_id      text        NOT NULL,
  as_of         date        NOT NULL,
  channel_slug  text        NOT NULL,
  purpose       text, kind text, scene_type text, hook_technique text,
  start_s       real, end_s real,
  watch_in      real, watch_out real, drop real, stopped_share real,
  PRIMARY KEY (video_id, scene_id, as_of)
);
```

Repetition lookups use a Hamming-distance scan over the channel's last 30 days. That is hundreds of rows, so no index
type for pHash is needed. pgvector is **not** needed for this plan. If SigLIP embeddings arrive later, they would go
into a separate table beside `script_memory`.

---

## 16. Cost and performance

### 16.1 Per documentary episode (12 chapters, ~14 min)

| Item | Calls | Notes |
|---|---|---|
| H1 Story Plan | 1 (+1 repair, rare) | Input about 6–9k tokens (brief + fact pack + rules). Must fit Groq's 8k tokens/min if routed there, so **route H1 to Gemini**; Groq is the fallback. |
| H3 Hook judge | 1 | Small. Goes to the provider that did not write. |
| Existing editorial planners | 12 (unchanged) | Inputs grow slightly (beat intents). |
| T2 vision judge | ≤ 40 (cap) | Hook scenes (~6), evidence scenes with authentic or archival material, borderline footage. Storybook footage channels use the most. |
| Text LLM total added | **+2** | Script intelligence already adds 4–7; the existing 60 s cooldowns apply. |

### 16.2 Money
- Free tiers: about **$0**.
- If the vision judge goes paid on Claude Haiku 5.5: about 40 × $0.0002 ≈ **$0.01 per video**.
- On Groq's vision model, about $0.06 (research estimate; prices **must be re-checked**).
- Optional AI illustrations (only templates set to `illustrative_only`, owner OK): ≤ 5 × $0.01–0.03.
- Nothing in the core plan is paid.

### 16.3 Time on the CI runner
- H1 + H3: about 1–3 min including cooldowns.
- pHash and T0: seconds.
- Vision judge: about 40 calls × 2–5 s ≈ 2–4 min, plus rate-limit waits.
- `scdet` on stock clips: about 1 s per clip.
- **Budget:** +5–8 min against a 75-minute doc child limit. The editorial lane was estimated at about 65 min for
  15-minute episodes (memory note), so **measure in M0**. If the margin is under 10 min, the judge cap drops to hook +
  evidence scenes only.

### 16.4 Rate limits (the binding constraint)
- Groq free: 100 requests/day and 8k tokens/min, shared across all channels, and it already 429s during baselines.
  The plan therefore puts H1 and the vision judge on Gemini.
- Gemini free-tier RPD for the models used is **unverified**. M0 must read it from the AI Studio console.
- If the judge hits the limit, it skips (logged) in shadow and holds in enforce. Never silently pass.

---

## 17. Testing strategy

House conventions:
- `node:test` + `node:assert/strict`, inline fixtures and `tests/fixtures/`.
- Dry runs **must** inject `keys: () => {}` and a no-op writer into `routeAndCall`, or a false "Channel keys
  unreadable" alert reaches the owner's phone.
- CI parity is compared against main's 16 known failures, not against zero.

| Area | Test | Type | Automated? |
|---|---|---|---|
| Hook consistency | Gate unit tests G1–G7 with good and bad concepts (unsourced number, on-screen word not narrated, payoff missing, scene type not in template, title not sharing the key term) | unit | ✅ |
| | Promise kept: payoff fact present in the assigned chapter after write; refine-then-hold path | unit | ✅ |
| | Chooser determinism (same input → same choice; tie-break by technique rotation) | unit | ✅ |
| Script→visual relevance | Storyboard validator: every scene has purpose, kind, lines; kinds ⊂ template; evidence scenes never `ai_*` | unit | ✅ |
| | Judge prompt contract: parses yes/partial/no + evidence; malformed → "not run", never "yes" | unit (fake call) | ✅ |
| | **Calibration:** judge vs owner labels on ≥100 scenes; agreement ≥ 80% before enforce | offline eval | ✅ run + 👤 labels |
| Factual accuracy | On-screen numbers grounded (existing `groundScene`) applied to every family through the envelope | unit | ✅ |
| | Authentic scenes carry provenance; missing → reject | unit | ✅ |
| | Truth of authentic material | contact-sheet review | 👤 |
| Asset validation | Licence allow-list, resolution and aspect, duration fit, logo or brand words, green-screen | unit | ✅ |
| Broken media | Truncated file, zero-byte file, 404 download, unreadable codec → next candidate; all fail → card | unit + fixture files | ✅ |
| Audio sync | Cue `t` = line start + word onset ±1 frame; TransitionSeries overlap compensation; number normalisation round-trip | unit | ✅ |
| | Alignment error on a fixed Kokoro clip vs a known transcript (median onset error ≤ 80 ms) | fixture test (Python) | ✅ |
| Caption alignment | SRT cue boundaries within ±100 ms of word timings; no cue over 8 words (existing) | unit | ✅ |
| Scene continuity | Adjacent-scene subject rule; no duplicate pHash in an episode; sequence fingerprint vs last 5 | unit | ✅ |
| Template compatibility | **Byte-identical props** with no `visual_grammar` vs today, for every family; validator rejects unknown keys and enums; no channel names (E2) | unit | ✅ |
| Rendering failures | Planner throws → existing storybook fallback; storyboard invalid → shadow passes through, enforce holds | unit | ✅ |
| Final video | `diagram-dryrun.yml` renders a fixed episode; post-render QC: cut times vs plan ±2 frames, freeze ≤ max_static, A/V Δ < 100 ms, loudness, no black first frame | workflow | ✅ |
| | First real video per template after switch-on: contact sheet + watch the hook | review | 👤 |

Each milestone gets the house process:
1. EARS spec rows.
2. A plain-English QA file in `docs/qa/` written **before** code.
3. Build in a worktree from `origin/main`.
4. Verify with quoted evidence.
5. Owner OK.
6. Fast-forward push to `main` (current owner rule: no PRs).

---

## 18. Implementation milestones

Every switch ships **off**, then **shadow** (computed and stored, changes nothing), then **on/enforce** per template, on
the owner's word. The live channels go one template family at a time: editorial (yt-bot first), then editorial-dark
(DFD, IC), then storybook (MR, QQ). This also respects the pending first-video checks listed in the 15–16 Dec memory
notes.

| M | What | Changes production? | Exit criteria | Owner input |
|---|---|---|---|---|
| **M0** | **Baseline + calibration** (read-only). Contact sheets of the last 2 videos per live channel. The owner labels about 100 scenes fits / doesn't fit. Measure: relevance rate, repeat rate, static seconds, alignment error (Kokoro vs Edge truth), 30-s retention per video, doc-lane run time, Gemini free-tier RPD. | No | Baseline doc in `docs/audits/` | ~30–45 min labelling |
| **M1** | **Storyboard envelope, shadow.** `lib/storyboard.mjs` + validator; editorial and storybook planners emit `SceneSpec[]` beside today's props; adapters prove byte-identical props. | No (artifact only) | Byte-identical props test green; storyboard artifact on 1 real run per family | — |
| **M2** | **Deterministic visual QC.** Relevance floor, licence and provenance, credits into the description, pHash within episode + `asset_usage` across 30 days, brand-word reject, `scdet` single-shot trims, anachronism fix. Shadow → enforce. | Shadow, then yes | Shadow report on 3 videos: fallbacks ≤ 10%, 0 duplicates | Approve enforce |
| **M3** | **Story Plan + Hook Intelligence, shadow** (doc lane, all templates). Concepts, gates, judge and choice stored; the weekly report lists them. | No | ≥ 10 episodes with stored plans; gate pass rate known | Rate 15–20 concept sets (can join the pending Phase 7 critic calibration) |
| **M4** | **Hook on.** The writer opens with the chosen hook and follows the beats; promise-kept gate; packaging coherence; the planner builds the hook window from `concept.visual`. yt-bot first. | Yes (per template) | AC1–AC4 on 3 consecutive real videos | Approve per template |
| **M5** | **Vision judge** (`visual-judge` capability, Gemini), shadow → enforce for hook and evidence scenes. | Shadow, then yes | Judge vs owner labels ≥ 80% agreement (M0 set) | Approve enforce |
| **M6** | **`visual_grammar` block** + template additions: deck `device` scene; storybook `must_show` footage queries; scene-preference weights; sequence anti-repeat. Version bumps with changelog rows. | Yes (minor bumps) | Validator + byte-identical defaults; panel deploy only with OK | Approve the bumps + panel deploy |
| **M7** | **Sync and render QA**: number normalisation before alignment; pacing enforcement; caption mode; post-render cut/freeze/AV checks; clip first-sentence check in the clips lane. | Yes | AC8 on 3 videos | — |
| **M8** | **Retention → scenes → feedback.** `scene_observations`; weekly "where viewers left" by purpose, kind and technique; observations (with n) fed to H1; optional Reporting API reach job for CTR. | Report + prompt evidence | Report on ≥ 4 weeks of data | OK to create the Reporting API job |
| **M9** (optional) | Owner capture library + deck `clip` scene; AI illustration for `illustrative_only` templates (paid). | Yes | Per-feature spec | Approve paid provider |

**Suggested order:**
- M0 → M1 → M2 is the quickest visible win: stops bad footage and repeats, and restores credits.
- M3 can start in parallel with M2.
- M4 waits for M3's ratings.

---

## 19. Risks and trade-offs

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| **Inauthentic-content policy** (channel-level demonetisation) [Y8] | Medium | High | Sentence-specific scenes; cross-video repetition limits; technique rotation; real narration and sourcing. **Not fully mitigable by code.** The owner should review channel-level variety periodically. |
| LLM judge unreliability (bias, drift, self-preference) [V5][V9] | High | Medium | Judges only rank or say yes/no after code gates; other-family model; shuffled order; quoted evidence; calibrated against the owner's labels before enforce. |
| Free-tier rate limits (Groq 100/day, Gemini RPD unknown) | High | Medium | H1 and the judge go to Gemini; per-episode caps; skip-in-shadow; paid fallback only with the owner's OK. |
| CI time budget (75/120 min) | Medium | High | Measure in M0; caps; stages time out and skip in shadow. |
| More moving parts → more failure modes | Medium | Medium | No new service; every stage has a fallback to today's path; byte-identical defaults test. |
| Model and provider churn (Sora, Imagen, Veo previews retired in 2026) | High | Low–Med | Everything behind `routeAndCall` capabilities; AI video not adopted. |
| Stock-site terms (bulk-copy bans; Pixabay "not lots of automated queries") | Low–Med | Medium | Low volume, caching, query per scene not per frame; ask Pexels for raised limits if needed. |
| Licence ambiguity (CC BY-SA in videos) | Low | Medium | Allow-list PD, CC0 and CC BY only; credits in the description. |
| Over-constraining hooks makes them bland | Medium | Medium | Gates check honesty and feasibility, not style; the judge ranks curiosity; owner ratings in M3. |
| Authentic UI unavailable in CI | Certain | Low | The redrawn `device` scene is the honest default; owner capture library optional. |
| Pending checks still open (editorial fixes 15–16 Dec, Phase 7 calibration) | Certain | Medium | Shadow-only work until those are checked on real videos; don't mix changes on a channel in the same week (as with the MR step 5 rule). |
| Remotion licence if the organisation grows past 3 people [R1] | Low | Low | Confirm team size; a company licence starts at $25/mo per seat or $0.01 per render. |

**Trade-offs chosen:**
- **Two-step visual design** over "the writer outputs scenes". This keeps approval on words and reuses proven planners,
  at the cost of a looser coupling than a single storyboard-first pass.
- **Vision judge on a subset**, not every frame. Cheaper, and it fits rate limits, but relevance on unjudged scenes
  rests on text match.
- **No embedding model now.** Simpler runner; revisit if the judge hits limits.

---

## 20. Acceptance criteria (measurable)

Written as EARS-style rows. They become the M-spec rows and QA rows.

| ID | Criterion |
|---|---|
| AC1 | WHEN `visual_grammar.hook.concepts` is `shadow` or `on`, the doc lane SHALL store ≥ 3 HookConcepts using ≥ 3 different techniques, the gate results for each, the judge ranking, and the chosen id. |
| AC2 | Every number and proper name in a chosen concept's audio, on-screen text and thumbnail text SHALL appear in the fact pack (0 exceptions across the first 10 episodes). |
| AC3 | WHEN a chosen concept's payoff facts are absent from the assigned chapter after writing and one refine, the script SHALL be held (existing enforce path), never shipped. |
| AC4 | WHEN hook mode is `on`, the intro's first sentence SHALL share ≥ 70% of its content words with the chosen audio hook, and the first `hook.max_seconds` of video SHALL use only template hook scene types built from `concept.visual`. |
| AC5 | Every rendered scene SHALL have a SceneSpec with `purpose`, `visual.kind`, `lines` and `asset.provenance`. 0 scenes may lack a visual. Fallback cards SHALL be ≤ 10% of scenes per episode (measured over 3 episodes before enforce). |
| AC6 | Before Visual QC enforce, the score SHALL agree with the owner's labels on ≥ 80% of the M0 calibration set, and the vision judge on ≥ 80% of the hook and evidence subset. |
| AC7 | No asset SHALL appear twice in one episode (pHash Hamming ≤ 8) unless the scene is a declared callback. ≤ 10% of an episode's assets SHALL have been used by the same channel in the previous 30 days. |
| AC8 | Each cue's time SHALL be within ±1 frame (33 ms at 30 fps) of its aligned word onset. Rendered scene cuts SHALL be within ±2 frames of the plan. Audio vs video duration SHALL differ by < 100 ms. Median Kokoro word-onset error vs Edge ground truth SHALL be ≤ 80 ms (measured in M0, re-measured in M7). |
| AC9 | A scene with `evidence.ai_allowed = false` SHALL never resolve to an `ai_*` asset. Any realistic `ai_*` asset SHALL set `containsSyntheticMedia: true`. |
| AC10 | 100% of non-template assets SHALL carry source + licence. Every CC BY asset SHALL be credited in the YouTube description. |
| AC11 | Added text-LLM calls SHALL be ≤ 3 per episode; vision calls ≤ 40. The doc child SHALL keep ≥ 10 min of margin under its 75-min timeout. |
| AC12 | With no `visual_grammar` block, render props SHALL be byte-identical to today's for every family (test). |
| AC13 | WHEN retention data exists for a video with a stored storyboard, `scene_observations` SHALL be written, and the weekly report SHALL list each channel's 3 largest scene drops with purpose, kind and hook technique, or "not enough data" below n = 5 per group. |

**Outcome metrics** (tracked, not gates, because n is small and noisy):
- 30-second retention;
- `relativeRetentionPerformance` over the hook window;
- average view percentage.

Each is compared before and after per channel, using the same video-age window.

---

## 21. References

Accessed 2026-12-19. Marked items could not be fully verified and must be re-checked before use.

**Learning and curiosity**
- [M1] Mayer, R. E. (2023), research-based principles for designing multimedia instruction (effect sizes) — https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf
- [M2] Mayer & Fiorella (2014), Cambridge Handbook of Multimedia Learning chapter — https://www.cambridge.org/core/services/aop-cambridge-core/content/view/CD5B7AE1279A9AB81F8EEBB53DBEC86E
- [M3] Loewenstein, G. (1994), "The psychology of curiosity: a review and reinterpretation", *Psychological Bulletin* 116, 75–98 (citation confirmed via https://www.nature.com/articles/s41562-019-0589-3)
- [M4] Kang et al. (2009), *Psychological Science* — https://neuroecon.berkeley.edu/papers/papers_files/Kang_PsychSci_2009.html

**YouTube (official)**
- [Y1] Analytics API dimensions — https://developers.google.com/youtube/analytics/dimensions
- [Y2] Analytics API channel reports (audience retention) — https://developers.google.com/youtube/analytics/channel_reports ; metrics — https://developers.google.com/youtube/analytics/metrics
- [Y3] Reporting API channel reports (reach) — https://developers.google.com/youtube/reporting/v1/reports/channel_reports
- [Y4] Reporting API revision history — https://developers.google.com/youtube/reporting/revision_history
- [Y5] Key moments for audience retention (Studio) — https://support.google.com/youtube/answer/9314415
- [Y6] Data API quota costs — https://developers.google.com/youtube/v3/determine_quota_cost ; revision history — https://developers.google.com/youtube/v3/revision_history
- [Y7] Spam, deceptive practices and scams policy — https://support.google.com/youtube/answer/2801973
- [Y8] YPP monetisation policies (inauthentic content) — https://support.google.com/youtube/answer/1311392
- [Y9] "Four tips to hook your viewers" (2014) — https://blog.youtube/creator-and-artist-stories/four-tips-to-hook-your-viewers-on/
- [Y10] How YouTube search works — https://support.google.com/youtube/answer/16090438
- [Y11] Tags — https://support.google.com/youtube/answer/146402
- [Y12] Recommendations — https://support.google.com/youtube/answer/16089387
- [Y13] On YouTube's recommendation system (2021) — https://blog.youtube/inside-youtube/on-youtubes-recommendation-system/
- [Y14] Disclosing altered or synthetic content — https://support.google.com/youtube/answer/14328491
- Chapters — https://support.google.com/youtube/answer/9884579 ; impressions — https://support.google.com/youtube/answer/7577430

**Alignment and TTS**
- [A1] edge-tts `Communicate(boundary=…)`, SubMaker — https://github.com/rany2/edge-tts
- [A2] faster-whisper — https://github.com/SYSTRAN/faster-whisper
- [A3] Chatterbox (unmaintained notice) — https://github.com/resemble-ai/chatterbox
- [A4] WhisperX — https://github.com/m-bain/whisperX
- [A5] stable-ts (archived) — https://github.com/jianfch/stable-ts
- [A6] torchaudio `forced_align` deprecation — https://docs.pytorch.org/audio/2.9.0/generated/torchaudio.functional.forced_align.html
- [A7] aeneas (AGPL) — https://github.com/readbeyond/aeneas
- [A8] Groq speech-to-text (word timestamps, pricing) — https://console.groq.com/docs/speech-to-text ; limits (free tier **unverified**) — https://console.groq.com/docs/rate-limits

**Rendering**
- [R1] Remotion licence — https://www.remotion.dev/license
- [R2] `<Sequence>` — https://www.remotion.dev/docs/sequence
- [R3] `<TransitionSeries>` — https://www.remotion.dev/docs/transitions/transitionseries
- [R4] `calculateMetadata` — https://www.remotion.dev/docs/dynamic-metadata
- [R5] `createTikTokStyleCaptions` — https://www.remotion.dev/docs/captions/create-tiktok-style-captions
- [R6] HyperFrames — https://github.com/heygen-com/hyperframes
- [R7] HyperFrames data attributes — https://hyperframes.heygen.com/concepts/data-attributes
- [R8] HyperFrames releases — https://github.com/heygen-com/hyperframes/releases

**Media providers and rights**
- [P1] Pexels API — https://www.pexels.com/api/documentation/ ; licence — https://www.pexels.com/license/
- [P2] Pexels terms — https://www.pexels.com/terms-of-service/
- [P3] Pixabay API — https://pixabay.com/api/docs/
- [P4] Pixabay licence summary — https://pixabay.com/service/license-summary/
- [P5] Unsplash API terms — https://unsplash.com/api-terms
- [P6] Commons licensing — https://commons.wikimedia.org/wiki/Commons:Licensing (BY-SA effect on a whole video: **unverified**)
- [P7] Wikimedia API rate limits — https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits
- [P8] Openverse terms — https://docs.openverse.org/terms_of_service.html
- [P9] NASA media guidelines — https://www.nasa.gov/nasa-brand-center/images-and-media/
- [P10] `adb screenrecord` — https://developer.android.com/tools/adb
- [P11] Playwright videos — https://playwright.dev/docs/videos
- [P12] Nominative fair use (9th Cir. instruction 15.26) — https://www.ce9.uscourts.gov/jury-instructions/civil/chapter-15/15-26-defenses-nominative-fair-use/ (not legal advice)
- Coverr API — https://coverr.co/developers

**Generative AI**
- [G1] fal pricing (FLUX, Kling, Veo) — https://fal.ai/pricing ; BFL pricing — https://bfl.ai/pricing
- [G2] Gemini API pricing — https://aistudio.google.com/docs/pricing ; terms — https://aistudio.google.com/docs/terms
- [G3] Imagen shut down in the Gemini API — https://aistudio.google.com/docs/imagen
- [G4] Veo 3.1 preview shutdown — https://aistudio.google.com/docs/video
- [G5] OpenAI video generation (Sora API shutdown) — https://developers.openai.com/api/docs/guides/video-generation
- [G6] Kling API pricing — https://kling.ai/document-api/pricing/base/video.md

**Visual relevance**
- [V1] CLIP model card — https://github.com/openai/CLIP/blob/main/model-card.md
- [V2] SigLIP 2 base — https://huggingface.co/google/siglip2-base-patch16-224
- [V3] Yuksekgonul et al., "When and why vision-language models behave like bags-of-words" — https://arxiv.org/abs/2210.01936
- [V4] Winoground — https://arxiv.org/abs/2204.03162
- [V5] MLLM-as-a-Judge — https://arxiv.org/abs/2402.04788
- [V6] imagehash — https://github.com/JohannesBuchner/imagehash
- [V7] ffmpeg `scdet` — https://ffmpeg.org/doxygen/8.0/vf__scdet_8c_source.html
- [V8] Claude vision (limits, token cost) — https://platform.claude.com/docs/en/build-with-claude/vision ; pricing — https://platform.claude.com/docs/en/about-claude/pricing
- [V9] Zheng et al., "Judging LLM-as-a-Judge" (position, verbosity, self-enhancement bias) — https://arxiv.org/abs/2306.05685

**Example facts (Appendix A)**
- [F1] RFC 6238, TOTP — https://datatracker.ietf.org/doc/html/rfc6238
- [F2] RFC 4226, HOTP — https://datatracker.ietf.org/doc/html/rfc4226
- [F3] Google Authenticator Key URI format (defaults: SHA1, 6 digits, 30 s) — https://github.com/google/google-authenticator/wiki/Key-Uri-Format

---

## Appendix A — complete worked example

**Topic:** "How can Google Authenticator make a valid code without internet?"
**Template:** `editorial-deck` (explainer-tech style, diagram look). The example is illustrative: no live channel
covers this niche, but the deck's rules apply as written.
**Facts the pack must contain** (or the episode cannot pass `claim-check`):
- fp:4: TOTP derives the code from a shared secret and the current time [F1].
- fp:7: the default time step is 30 seconds [F1][F3].
- fp:9: the default is 6 digits [F3].
- fp:11: the server accepts a small clock drift; RFC 6238 §5.2 recommends at most one time step backward for network
  delay [F1].
- fp:12: the setup QR code carries the secret [F3].

### A.1 Hook concepts (H1 output, abbreviated) and gates

| id | Technique | Audio (short) | Visual | Gate result |
|---|---|---|---|---|
| h1 | strong question | "Why does your bank trust a phone that's offline?" | web: phone ↔ bank, link crossed out | **G6 fail**: title angle about "no internet", hook about "bank trust" |
| h2 | contradiction | "Your phone has no internet… a fresh six-digit code appears anyway… it still works." | device: airplane mode + masked code + login check | **pass** (feasible via fallback `diagram`) |
| h3 | unexpected fact | "That code is just the time, scrambled." | flow: clock → lock → 6 digits | **pass** |
| h4 | mystery | "No message, no signal. So who sent this code?" | web with a "?" sender | **G3 fail**: payoff says "nobody sent it" but the assigned chapter lacks fp:12 → the repair call assigns fp:12 to chapter 1 → pass |

**Judge (H3, other provider) rank:** h2 > h4 > h3. Reason quoted: "both halves of the contradiction are visible; the
viewer sees the plane icon and the code at once."
**Chooser:** h2. Its technique differs from the channel's last 2 videos.

**Chosen concept:**
- **Audio hook (≈ 12.5 s, 33 words):** "Your phone has no internet. Airplane mode is on. You open Google Authenticator,
  and a fresh six-digit code appears anyway. Type it in, and it still works. So who sent that code?"
- **Visual hook:** a redrawn generic phone (deck `device` scene, no brand look). Airplane mode switches on with the
  word *airplane*. A six-digit code, digits masked, flips with *appears*. A login check ticks with *works*. A dashed
  line from the phone to a cloud is crossed out, with a "?" on *who sent*.
- **On-screen text:** "NO INTERNET. STILL WORKS?" (appears on *works*). Every word is narrated, so gate G2 passes.
- **Promise → payoff:** "who makes the code" → chapter 1 answers it with fp:4 and fp:12.
- **Title angle:** "How Google Authenticator Works With No Internet". **Thumbnail text:** "NO INTERNET?". Both share
  the key term "internet" (G6).

### A.2 Script (intro + first chapter excerpt)
> **Intro (hook):** Your phone has no internet. Airplane mode is on. You open Google Authenticator, and a fresh
> six-digit code appears anyway. Type it in, and it still works. So who sent that code?
>
> **Chapter 1 — Nobody sent it.** Nobody sent it. When you scanned the QR code during setup, the website handed your
> phone a secret key, and kept a copy for itself. Now both sides do the same small sum. Every 30 seconds — the
> standard setting — each side mixes that secret with the current time and turns the result into six digits. Same
> secret, same clock, same code. No message ever has to travel.

### A.3 Scene breakdown, assets and timing
Estimates use about 2.6 words/s, the deck's measured narration rate. `start/end` are filled from word alignment after
TTS; the values shown are what a resolved storyboard would hold for this narration.

| Scene | Narration (lines) | Purpose | Kind → scene type | Must show / payload | On-screen text | Cue words | Start–end (s) | Asset & provenance |
|---|---|---|---|---|---|---|---|---|
| S01 | "Your phone has no internet. Airplane mode is on." | hook_contradiction | diagram → `device` | phone; status bar; airplane toggles | — | *internet* (Wi-Fi bars grey), *Airplane* (toggle on) | 0.00–3.42 | template-drawn (own) |
| S02 | "You open Google Authenticator, and a fresh six-digit code appears anyway." | hook_contradiction | diagram → `device` | code screen; **masked** digits; refresh ring | — | *open* (screen), *appears* (digits flip) | 3.42–7.98 | template-drawn; masking keeps `groundScene` happy (no unspoken digits) |
| S03 | "Type it in, and it still works." | hook_contradiction | diagram → `device` (login state) | a generic login field; check mark | **NO INTERNET. STILL WORKS?** | *works* (check + text) | 7.98–10.40 | template-drawn |
| S04 | "So who sent that code?" | hook_mystery | diagram → `web` | phone node, cloud node, edge crossed out, "?" | — | *who* ("?" pops) | 10.40–12.50 | template-drawn |
| S05 | "Nobody sent it. When you scanned the QR code during setup, the website handed your phone a secret key, and kept a copy for itself." | payoff / evidence (fp:12) | diagram → `tree` | QR → key icon splits to phone + server | — | *QR*, *secret* (key appears), *copy* (second key) | 12.50–20.90 | template-drawn; facts fp:12 |
| S06 | "Now both sides do the same small sum. Every 30 seconds — the standard setting — each side mixes that secret with the current time and turns the result into six digits." | explain (fp:4, fp:7, fp:9) | diagram → `flow` | key + clock → mixer → 6 boxes; counter 30 | — | *30* (counter shows 30 — spoken ✓), *time* (clock), *six* (boxes fill) | 20.90–31.60 | template-drawn |
| S07 | "Same secret, same clock, same code." | recap | diagram → `compare` | phone column vs server column, identical rows | — | each *same* ticks one row | 31.60–34.40 | template-drawn |
| S08 | "No message ever has to travel." | payoff | diagram → `web` | the crossed-out edge from S04 returns (**callback**) | — | *travel* (edge fades) | 34.40–36.80 | template-drawn; declared `callback` → repetition check allows it |

**If an owner capture existed** (`assets/authentic/authenticator/airplane-code.mp4`, recorded on the owner's phone,
metadata `{subject, recorded_at, device}`): S01–S03 would become one `clip` scene (M9) with `requires_authentic: true`.
That routes to the T3 contact-sheet review, because no model can confirm it is really the app.

**Visual QC outcome:**
- All 8 scenes pass T0.
- T2 runs on S01–S04 (hook) and S05–S06 (evidence) = 6 calls, all "yes".
- 0 fallbacks except the recorded `authentic_capture→diagram`.
- Repetition: S08 is a declared callback.

### A.4 Final composition instructions (what the props adapter emits for CxbDeck)
```json
{
  "template": "editorial-deck", "fps": 30, "theme": "light",
  "scenes": [
    { "t": "device", "headline": "No internet", "accent": "internet", "screen": "home", "status": ["airplane"], "cue": "Airplane" },
    { "t": "device", "headline": "Still makes a code", "accent": "code", "screen": "code", "digits": "masked", "cue": "appears" },
    { "t": "device", "headline": "And it works", "accent": "works", "screen": "login-ok", "phrase": "NO INTERNET. STILL WORKS?", "cue": "works" },
    { "t": "web", "headline": "Who sent it?", "accent": "sent", "nodes": [{"label":"Phone","icon":"user"},{"label":"?","icon":"alert"}], "edges": [{"from":0,"to":1,"label":"no signal","cut":true}], "cue": "who" },
    { "t": "tree", "headline": "One secret, two copies", "accent": "secret", "root": {"label":"QR code","icon":"key"}, "kids": [{"label":"Your phone","icon":"lock"},{"label":"The website","icon":"database"}] },
    { "t": "flow", "headline": "Secret + time = code", "accent": "code", "steps": ["Secret key", "Current time", "Six digits"], "token": "key", "counter": {"to": 30, "unit": "s", "cue": "30"} },
    { "t": "compare", "headline": "Same on both sides", "accent": "Same", "left": {"title":"Phone","rows":["Same secret","Same clock","Same code"]}, "right": {"title":"Website","rows":["Same secret","Same clock","Same code"]} },
    { "t": "web", "headline": "Nothing travels", "accent": "Nothing", "nodes": [{"label":"Phone","icon":"user"},{"label":"Website","icon":"database"}], "edges": [{"from":0,"to":1,"label":"no message","cut":true}], "cue": "travel" }
  ],
  "starts": [0, 3420, 7980, 10400, 12500, 20900, 31600, 34400],
  "durs":   [3420, 4560, 2420, 2100, 8400, 10700, 2800, 2400],
  "lines": "…existing per-line {startMs, ms, audio, words[{w,t0,t1}]}…",
  "music": null
}
```
- `device`, the `phrase` on a device scene, and `edges[].cut` are **new deck fields** (M6, a version bump).
- Every other field exists in `cxb-plan.mjs` today.
- The validator's caps still apply: headline ≤ 46 characters, step ≤ 22, and so on.
- The `transition` is a plain cut, because the deck's grammar is cut-on-voice, matching the Cloud X Berry reference.

---

## Appendix B — one paragraph becomes scenes on a footage template

**Template:** `red-flags-explained` (storybook/DocV2, personal finance). **Beat purpose:** example (relatable).

> "A raise arrives, and a few weeks later it has vanished. Not into one big purchase — into a slightly nicer coffee, a
> slightly bigger phone plan, a delivery fee you no longer notice."

**Beat intent (from H1):** `must_show: ["everyday small upgrades: café coffee, phone bill, delivery"]`, `kind_hint:
stock_video`.

| Scene | Narration | Kind | Query (from must_show) | T0 | T1 text | T2 judge (yes/no) | Result |
|---|---|---|---|---|---|---|---|
| B1 | "A raise arrives, and a few weeks later it has vanished." | `text_card` → template `hero` | — | ✓ | — | — | A held line (the template's existing `key_line` behaviour) |
| B2 | "…a slightly nicer coffee," | stock_video | "barista hands customer latte cafe counter" | cand-1 ✓ | 0.67 | "yes — a cup handed over a counter" | **accept** |
| B3 | "…a slightly bigger phone plan," | stock_video | "person reading phone bill smartphone" | cand-1: brand logo in tags ✗ · cand-2 ✓ | 0.50 | cand-2 "partial — a phone, no bill visible" → cand-3 "yes — paper bill beside a phone" | accept cand-3 |
| B4 | "…a delivery fee you no longer notice." | stock_video | "food delivery bag doorstep handoff" | ✓ but pHash = a clip used by this channel 12 days ago ✗ | — | — | next candidate → accept |

What changed versus today:
- B3's first candidate (relevance would have been top by tag count) is **rejected for a brand**.
- B4's first candidate is **rejected as a cross-video repeat**.
- Every accepted clip is stored in `asset_usage` and credited when its licence requires it.

---

## Appendix C — small defects found during the audit (reported, not fixed)

Each is its own small issue, independent of this plan:
1. **Scene credits dropped.** `resolveSceneMedia` returns `credits` (`lib/diagram-episode.mjs:184`); `shipEpisode`
   (`yt-deepdive.mjs:892`) ignores them.
2. **Anachronism check never fires.** `anachronisticClip` (`lib/scene-media.mjs:412-432`) needs `r.tags`;
   `fetchBroll` returns none (`explainer/broll-pixabay.mjs:55,61`).
3. **No stock relevance floor.** `explainer/broll-fetch.mjs:122-126` takes the top-scoring candidate even at relevance 0.
4. **HyperFrames version mismatch.** Scripts run `hyperframes@0.8.152`; `package.json` has `^0.10.39`.
5. **`AGNES_API_KEY`** is wired only in `diagram-dryrun.yml`, not in `channel-autopilot.yml` (affects the unassigned
   map and images looks).
6. **Stale comments:**
   - `template-registry.data.js:55` says "shadow" while the mode is enforce;
   - `scripts/analytics-nightly.mjs:230` says the flag is not set, but the workflow sets it;
   - `yt-deepdive.mjs:1457`.
7. **Feedback hooks unused.** `observedTypeOrder` (`lib/performance.mjs:76`) is never called; `researchBrief` is
   called without `ownResults`; `packagingFor` is called without `keywordCandidates`/`recentTitles`.
8. **Local `main` checkout is 116 commits behind `origin/main`.** It has an uncommitted
   `yt-mcp/schedule-state.json` that is not ours.
