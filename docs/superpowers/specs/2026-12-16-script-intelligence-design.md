# Script Intelligence — human-centric scripts, a review loop, audience research and YouTube packaging (design + EARS spec)

*2026-12-16 · issue: to open on approval · status: **PROPOSED, waiting for owner approval** (nothing built) ·
owner ask: "transform this into an intelligent content production system that understands what makes people
interested in watching, enjoying, sharing and subscribing … my first priority is script quality, human
psychology, audience research and YouTube SEO. Animations and diagrams are not the priority."*

This document is for the developer or AI agent who will build the upgrade, and for the owner who approves it.
Every claim about today's code cites `file:line` (checked on 2026-12-16 against `main` at 1803f4f). Every
proposal says which existing module it extends. Nothing here replaces a working part of the pipeline.

---

## 0. Words this spec uses

| Word | Meaning here |
|---|---|
| **lane** | One production path: the **Shorts lane** (`yt-daily.mjs` → `youtube-engine.mjs`) or the **doc lane** (`yt-deepdive.mjs`, long videos). |
| **brain** | The LLM chain behind `callScriptBrain` (`youtube-engine.mjs:851-924`) → `routeAndCall` (`lib/ai-adapter.mjs:489`). Not the Python sidecar. |
| **sidecar** | The FastAPI service in `services/ai/` (memory `/context`, variation gate `/dedupe`, `/embed`, template bot `/bot/draft`). |
| **template** | A `REGISTRY_META` entry in `studio/lib/template-registry.data.js`, validated by `studio/lib/template-registry.js`. |
| **kit** | A channel's settings: `lib/brands.json`, `yt-brands/brands.mjs`, and the Studio `channels.kit` JSON in Neon. |
| **style** | NEW. The resolved `script_style` of a template + kit: tone, audience, narration, hook styles, CTA, sentence lengths. |
| **lint** | NEW. Deterministic (no-LLM) checks on a script's words: AI phrases, sentence length, repetition, TTS hazards. |
| **critic** | NEW. One LLM call that scores a script against a fixed rubric and names its weak *sections*. |
| **refine** | NEW. One LLM call that rewrites ONLY the named weak sections; every other word stays byte-identical. |
| **brief** | NEW. A per-episode research summary with evidence: audience, intent, questions, competitor angles, gap. |
| **packaging** | Title, description, tags, hashtags, thumbnail text, chapters. The word already exists in `lib/doc-packaging.mjs`. |
| **observed / hypothesis** | Every research or performance statement carries one of these labels. Observed = read from an API response we stored. Hypothesis = an LLM or human inference. |
| **shadow mode** | A new check runs and is stored, but it decides nothing. Used to calibrate thresholds before enforcing. |

---

## 1. Project overview

### What it is
An upgrade to the **existing** script and metadata steps, not a new application. It adds five things to the
lanes that already run in `channel-autopilot.yml`:

1. **Style from templates.** Tone, audience, narration, hook styles and CTA become template data
   (`script_style`), resolved per channel. Today they are hard-coded prompt text shared by every channel.
2. **A quality loop.** Deterministic lint, an LLM critic with a fixed rubric and structured scores, and a
   section-level refine. Today a failed check rewrites the *whole* episode, and nothing judges craft at all.
3. **Research with evidence.** A per-episode brief built from official YouTube APIs and the channel's own
   analytics. Every item carries its source. Today the only research signal is word frequency in 10 trending
   titles.
4. **Packaging.** 3–5 typed title variants, a structured description, keywords with provenance, tags,
   hashtags and thumbnail text, all checked by code. Today titles, descriptions and tags are string templates.
5. **A performance loop.** Per-video reach, retention and traffic-source metrics are stored and joined to the
   script, its scores and its packaging. They feed future briefs as *observations*, never as rules.

### Why now
On 2026-12-13 the owner set all five channels to **approve scripts automatically right away**
(`docs/qa/approve-right-away-qa.md`). Only scripts whose facts fail still wait. So a craft problem in a script
now reaches YouTube with no human reading it. The automated gate is the only gate.

### Goals
- Scripts that sound like one person explaining something to one listener, and different per niche.
- Weak parts fixed in place, not by regenerating everything.
- No invented facts, statistics, quotes, search volumes, rankings or competitor numbers, anywhere.
- Metadata that matches the video, is useful to a searcher, and is never clickbait.
- Learning from real results, with sample sizes, without turning one hit into a rule.

### Non-goals
- No changes to animation, diagrams, rendering, Remotion scenes, music or voice engines.
- No new application, no new hosted service, no rewrite of the lanes in Python.
- No promise of rankings, Suggested placement or growth. The system optimises relevance and satisfaction.

---

## 2. Current architecture

```
                         GitHub Actions: channel-autopilot.yml  (cron 5,35 * * * * + external heartbeat)
                         ┌─────────────────────────────────────────────────────────────────────────┐
  discover job ─────────►│ produce job (matrix, max-parallel 3), per channel slug                  │
  (slot gate per         │                                                                         │
   studio-channels.json) │  pip install + uvicorn services/ai  ──► sidecar on 127.0.0.1:8000       │
                         │       (/context, /dedupe, /embed; MiniLM-384 + Neon pgvector)           │
                         │                                                                         │
                         │  node channel-pipeline.mjs <slug>                                       │
                         │    ├─ template preflight (enforce / legacy)  lib/template-preflight.mjs │
                         │    ├─ quota ledger gate                      studio/lib/quota-ledger.mjs│
                         │    ├─ spawn yt-daily.mjs   ── Shorts lane                               │
                         │    └─ spawn yt-deepdive.mjs ── doc lane (when docScriptDue)             │
                         └─────────────────────────────────────────────────────────────────────────┘

  Shorts lane                                         Doc lane
  ───────────                                         ────────
  topic: factory topic > Topic Desk > trend seed      topic: factory topic > trend seed > fixed fallback
     + viewer search terms                            fact pack: Wikipedia + GDELT (lib/fact-pack.mjs)
  generateYouTubeScript (youtube-engine.mjs:1009)     groundedScript loop (lib/grounded-script.mjs)
     └ callScriptBrain ─► routeAndCall('script-gen')     └ write = llmScript ─► callScriptBrain
          └ /context exemplars + /dedupe gate             └ claim-check (code), ≤3 whole rewrites
  off-niche regex retry (yt-daily.mjs:502,568)        review gate / auto-approve (Studio)
  title-dup gate (lib/dup-gate.mjs)                   title-dup gate
  buildScriptMeta: string templates                   packagedTitle / packagedDescription (templates)
  render ► upload ► comment ► /embed                  render ► chapters from real timing ► upload ► /embed

  Studio (Next.js on Vercel, deployed by hand) — Neon Postgres:
  scripts, script_sources, script_claims, usage_events, provider_routes, analytics_snapshots,
  template_registry_index, channel_template_assignments, jobs/job_steps/job_artifacts, script_memory …
```

### Stack facts that shape this design
- **Production is Node.** Every script is written by Node (`callScriptBrain` → `routeAndCall`). Provider
  routing, BYOK keys and usage logging all live in Node (`lib/ai-adapter.mjs`, `studio/lib/provider-routing.js`,
  `studio/lib/keys-vault.js`).
- **LangGraph is used once**, for the template-drafting bot (`services/ai/bot/graph.py:167-296`:
  draft → review → repair → shape, no checkpointer). Its LLM is a hard-coded Groq `ChatOpenAI`
  (`services/ai/app.py:192-194`) that bypasses the Node router and writes no `usage_events`.
- **Grok / xAI is not integrated.** It appears in no provider catalog, vault, adapter or workflow. The only
  match is a UI icon (`studio/components/untitledui/foundations/integration-icons/grok-icon.tsx`).
- **Providers for `script-gen`** (`studio/lib/provider-catalog.js:27-106`): gemini (`gemini-3.8-flash`) →
  groq (`openai/gpt-oss-120b`) → cerebras → mistral → cloudflare. openrouter is skipped (empty model list,
  `ai-adapter.mjs:324-325`). openai is opt-in only.
- **Postgres** tables are created in code with `CREATE TABLE IF NOT EXISTS`. There are no migration files.

---

## 3. Existing workflow analysis

### 3.1 Shorts lane
| Step | Where | What happens |
|---|---|---|
| Topic | `yt-daily.mjs:401-496` | The static theme banks are gone; research fails closed. Owner topic > Topic Desk queue > one trending "wave" video per slot (`trend-research.mjs`), plus viewer search terms (`viewer-terms.mjs`). |
| Prompt | `youtube-engine.mjs:1025-1060` | "viral, high-retention … EASY, CLEAR, punchy". Hook rules: a question, shocking number or stake; "here are N things" is banned. Exactly N points. The closing is a mic-drop, never "follow for more". |
| Template input | `youtube-engine.mjs:941-1007` | `hook_classes`, `title_patterns`, `beats`, `payoff_rule` from `story_structure`. |
| Memory | `youtube-engine.mjs:667-699` | `/context` returns 3 past videos under "never repeat their hooks, examples, or angle". |
| Variation gate | `youtube-engine.mjs:879-917` | `/dedupe`: BLOCK ≥ 0.85 same channel, WARN ≥ 0.90 cross-channel. BLOCK fails only for review-gated templates. |
| Output | `youtube-engine.mjs:926-927, 1100` | `{hook, thumb_headline, points[{title,line}], closing}`. Points are sliced to 5. |
| Facts | — | **None.** The Shorts lane never calls `groundedScript` or `claim-check`. |
| Metadata | `youtube-engine.mjs:1360-1377` | Title = `` `${thumbHeadline} | ${authority}`.slice(0, 95) `` (can cut a word). The description dumps the script. Tags = trend `hotKeywords` (single words) + kit tags + `'life lessons'`. |
| Comment | `yt-daily.mjs:759` | A fixed "Which one hit hardest? 👇" line, posted but never pinned (the API cannot pin). |

### 3.2 Doc lane
| Step | Where | What happens |
|---|---|---|
| Topic | `yt-deepdive.mjs:1366-1386` | Owner topic > first unused trend seed > `"The most searched, most argued-about question in ${niche}…"`. |
| Facts | `lib/fact-pack.mjs:11, 102, 147-193` | Up to 34 word-for-word sentences from Wikipedia + GDELT, filtered to the subject (F8, 2026-12-16). |
| Prompt | `yt-deepdive.mjs:189-202` | `STORYTELLER_RULES` (one voice for ALL channels) + `LONG_PROMPT` ("premium … top ${authority} channels for a US audience", "natural subscribe push"). Template additions come from `lib/doc-template.mjs:36-113`. |
| Loop | `lib/grounded-script.mjs:32-90` | ≤ 3 attempts. Each retry says **"Rewrite the whole episode"** (`:69-70`). Best = passed > fewer problems > fewer quality notes. |
| Facts check | `lib/claim-check.mjs:19, 54-164` | Deterministic: numbers, names, quotes, studies, advice. Repair drops ≤ 35 % of sentences. |
| Approval | `studio/lib/auto-approve.mjs:56-68` | Approves only when the facts passed with ≥ 1 source. All channels are now set to "right away". |
| Metadata | `lib/titles.mjs:7-20`, `lib/doc-packaging.mjs:22-58`, `yt-deepdive.mjs:979, 1003` | Title with an optional `| authority`. Description from a template. **Chapters from real render timing** (`yt-deepdive.mjs:514-518, 849-853`). Tags = static `b.tags.slice(0,12)`. |

### 3.3 Research, competitors, keywords
- `trend-research.mjs:43-78`: `search.list` (order=viewCount, last 14 days, US, en, 10 results) for 4 query
  variants, then `videos.list`. `hotKeywords` = the 12 most frequent title words + 10 tags. Cached 1 day.
- `competitor-scan.mjs`: 4 hard-coded handles. Writes `research/competitor-scan-data.json`. **No code reads it**
  and no workflow runs it (its results were copied into static kit tags by hand, PLAN.md:19).
- `research/kw-data/`: real Google-autocomplete and yt-dlp search dumps from 2026-10-17. **No code reads them.**
- `viewer-terms.mjs`: YouTube Analytics `insightTrafficSourceDetail` for `YT_SEARCH`, 28 days. Called **without
  `nicheWords`** (`yt-daily.mjs:418`), so its on-niche boost (`viewer-terms.mjs:44-50`) never runs.
- Quota: the repo's verified model (`studio/lib/quota-ledger.mjs:20-35`, checked 2026-10-28) gives
  `search.list` its **own bucket of 100 calls/day per GCP project**. Everything else shares 10,000 units/day,
  and an upload costs ~100 units. Search calls are **not counted** against `searchPerDay` (`:121` only stores it).

### 3.4 Analytics
- Nightly (`scripts/analytics-nightly.mjs:155-216`): channel-level `views, estimatedMinutesWatched,
  subscribersGained` per day, plus a Data API census of the 50 latest uploads → `analytics_snapshots`.
- Studio (`studio/app/api/analytics/route.js:42-81`): 28-day totals incl. `averageViewPercentage`; views by
  day, video, gender, age, country. Cached in memory only.
- **Not fetched anywhere:** impressions, click-through rate, retention curves, traffic-source breakdown, likes,
  shares per video.
- `winRates()` (`studio/lib/analytics-store.mjs:351-409`) computes views per template and topic, but only the
  Studio leaderboard reads it. **No lane reads analytics** to choose topics, hooks or titles.

### 3.5 Memory and duplicates
- `script_memory` (pgvector 384-d, `services/ai/brain/store.py:101-135`): published scripts only, in chunks.
  No ANN index (exact scan). A `performance jsonb` column exists.
- Five dedupe layers: title Jaccard (`lib/dup-gate.mjs`), the semantic `/dedupe`, `/context` anti-repeat
  prompt, upload intents (UNIQUE key), and the embedding upsert hash.
- Doc variation gate: the whole episode is sent as ONE pooled chunk (`yt-deepdive.mjs:135-139`), but MiniLM
  truncates at 256 word pieces (`research/phase3-brain-assumption-verification-2026-10-29.md`). So **only the
  opening of an episode is compared**.
- `dedupe_verdicts` rows are never linked to scripts: `scripts.dedupe_verdict_id` is effectively always null
  (`store.py:288-303` has no RETURNING; no caller passes the id).

### 3.6 Templates and script behaviour
Templates already steer structure: `story_structure.{sections, chapter_min/max_words, beats, hook_classes,
title_patterns, payoff_rule, hook.seconds, opening, packaging}`. **No template field** controls tone, audience,
narration style, CTA or language. Those are hard-coded in `yt-deepdive.mjs:189-202` and
`youtube-engine.mjs:1025-1027`. Optional fields are "default-inert": absent means today's prompt, byte for
byte. Channels pin a major version and auto-adopt minors (`studio/lib/template-registry.js:347-382`).

---

## 4. Problems identified (evidence-led)

| # | Problem | Evidence | Effect on viewers |
|---|---|---|---|
| P1 | No judge of craft. The only post-write checks are shape, length and facts. | `grounded-script.mjs:23-30`; `yt-deepdive.mjs:128-131`; `youtube-engine.mjs:927` | A flat, generic script passes if its numbers are sourced. |
| P2 | Fixes rewrite everything. One bad sentence regenerates the whole episode, which can break parts that were good. | `grounded-script.mjs:69-70` | Quality is a dice roll per attempt. |
| P3 | One voice for all channels. Every documentary gets the same `STORYTELLER_RULES`. Templates patch it with contradicting text ("the storyteller rule … does not apply here"). | `yt-deepdive.mjs:189-195`; `doc-template.mjs:113` | Finance, Stoic, AI and gym channels sound alike. |
| P4 | Contradictory rules. FACT_RULES and STORYTELLER_RULES say "a made-up scene starts with 'Imagine'". CONCRETE_OPENING bans "Imagine…" openings. | `fact-pack.mjs:189`; `yt-deepdive.mjs:190`; `doc-template.mjs:113` | The model gets mixed signals. Memory note: "Imagine" openings were still being checked on the next yt-bot video. |
| P5 | Style bans live only in prompts. There is no code check for AI-tic phrases. | Searches for delve / tapestry / "in conclusion" found no filter in code | "Let's dive in", "in today's world" and the like can ship. |
| P6 | The Shorts lane asks for "a shocking number" with no fact grounding. | `youtube-engine.mjs:1041-1043`; no `claim-check` call | Invented statistics can go public with auto-approve on. |
| P7 | Research is thin. Word frequency over 10 trending titles. Competitor and keyword data are collected but never used. | `trend-research.mjs:69-78`; §3.3 | Topics follow view counts, not audience questions or gaps. |
| P8 | Metadata is string templates. Single-word tags, a description that dumps the script, a title cut at 95 characters, one title with no alternative. | `youtube-engine.mjs:1363-1376`; `yt-deepdive.mjs:979, 1003` | Weak search matching. Titles don't state the value. |
| P9 | No learning. Impressions, CTR, retention and traffic sources are never fetched. `winRates` is display-only. | §3.4 | The same mistakes repeat. Nothing tells a good hook from a bad one. |
| P10 | The adapter has no timeouts and no system role. OpenAI-compatible providers get no JSON mode. | `ai-adapter.mjs:147-178` (0 `AbortSignal`s) | A hung provider stalls a CI job instead of falling through. Weaker instruction-following. |
| P11 | The doc variation gate only sees the opening ~256 word pieces. | §3.5 | Two episodes with the same middle and end pass as "different". |
| P12 | Research quota is not counted. `search.list` has its own 100-calls/day bucket per GCP project, shared by every channel on that project, and nothing counts it. | `quota-ledger.mjs:20-35, 121`; `trend-research.mjs:43, 53-54` | More research can silently exhaust searches. Trend research then stops on 403 and Shorts slots skip (fail-closed). |
| P13 | Kit drift. The Money Rulebook's `hashtags` is "#Stoicism #DailyWisdom #Mindset". | `lib/brands.json` money-rulebook | Off-niche hashtags. (Out of scope; reported.) |
| P14 | Likely bug. `generate-course-plan.mjs:29` checks for top-level `say`/`lines`, but `lecturePrompt` asks for `{"beats":[…]}` (`lib/course-plan.mjs:52, 104`). | — | Course plans may always fail their shape check. (Out of scope; needs its own issue.) |

---

## 5. Proposed architecture

### 5.1 Shape: stages in the existing lanes, not a swarm of agents

```
 topic (existing selection, unchanged order)
   │
   ▼
 [R] RESEARCH BRIEF ─── code: YouTube Data API + Analytics API + own past videos ──► evidence JSON
   │                    LLM ×1: synthesise brief (every item → evidence id, observed|hypothesis)
   ▼                    cached per topic; Shorts reuse a weekly channel brief
 [S] STYLE RESOLVE ──── code: preset ◄ template.script_style ◄ kit overrides  ──► style JSON
   ▼
 [P] PLAN (doc lane) ── LLM ×1: angle, hook candidates, chapter beats (question → payoff), open loops
   ▼
 [W] WRITE ──────────── existing writer, prompt composed from style + plan + facts (+ /context memory)
   ▼
 [G] GATES (code) ───── shape · claim-check (doc AND Shorts) · lint · /dedupe · title-dup
   ▼
 [C] CRITIC ─────────── LLM ×1, different provider from the writer when one is available
   │                    rubric 10 dimensions × section scores, quotes of weak lines → review JSON
   ├─ all thresholds met ──────────────────────────────────────────────────────────────┐
   ▼                                                                                   │
 [F] REFINE ─────────── LLM ×1: rewrite ONLY the weak sections (≤4); splice back       │
   │                    re-run [G] on the spliced script; keep the old section if it fails
   ▼                    re-score with [C] (round 2 at most)                            │
 decision: pass │ hold for owner (like fact failures today) │ shadow = always pass + log
   ▼                                                                                   │
 existing review gate / auto-approve ◄─────────────────────────────────────────────────┘
   ▼
 [K] PACKAGING ──────── LLM ×1 (doc) / inside the writer JSON (Shorts)
   │                    3–5 typed titles · description parts · keywords with provenance · tags ·
   │                    hashtags · thumbnail text → code validator → chooser
   ▼
 existing render ► chapters from real timing ► description assembled ► upload ► /embed
   ▼
 [A] PERFORMANCE (nightly, code) ─ per-video metrics + traffic sources + retention → video_performance
        weekly observations (n, spread, same-age comparison) ─► fed to [R] as observed evidence
```

### 5.2 Key decisions

**D1 — Build the loop as Node stages, not a LangGraph graph (for now).** Production scripts are written in
Node. Routing, BYOK keys, usage logging and the fact checker are Node. A LangGraph script graph would need a
second LLM-routing stack in Python (the template bot already shows that drift: a hard-coded Groq client with no
usage rows). Stages run in a small `lib/script-pipeline.mjs` runner with an explicit state object. Each stage
is a pure function with an injected `call`, which is the pattern `grounded-script.mjs` and
`editorial-plan.mjs` already use. Each stage's output is saved to the existing `job_steps` / `job_artifacts`
tables (`lib/job-store.mjs:118-140`). That gives resume and audit, the two things a LangGraph checkpointer
would add. *Revisit* if the owner approves the Python control-plane move in
`research/python-langgraph-agentic-platform-2026-11-15.md`; the stages port one-to-one to graph nodes.

**D2 — 13 proposed agents become 6 LLM call types + code.** See §6. A separate "storytelling and psychology
agent" that rewrites after the writer would re-open every fact and add manipulation risk. Psychology belongs
in the plan, the writer's instructions and the critic's rubric.

**D3 — The critic is a different model family when possible.** New capability `script-review` in
`provider-catalog.js`. The adapter prefers the first provider in the chain that is not the one that wrote the
script (e.g. Gemini writes, Groq gpt-oss judges). LLM judges favour their own text; this reduces that.

**D4 — Shadow mode first, then enforce.** The critic's thresholds are guesses until compared with the owner's
judgement and with real retention. It runs in `shadow` for at least 2 weeks or 20 scripts per lane, whichever
is later. Scores are stored and change nothing. Thresholds are then set from that data, and the owner
switches `quality.mode` to `enforce` per template.

**D5 — Below threshold after refine = hold, like a fact failure** (owner decision O3). This reuses the
existing path: `scripts.status = 'awaiting_review'`, one ntfy alert, never auto-approved (extends
`studio/lib/auto-approve.mjs:65-68`). Nothing is published below the bar and nothing is silently skipped.

**D6 — Facts stay deterministic and come first.** `claim-check` keeps its veto. Refined sections are
re-checked. A refined section that fails the facts check is discarded and the original section is kept.
The Shorts lane gets a fact pack and a numbers/names/quotes check (it has none today).

**D7 — Research uses official APIs; unofficial sources are opt-in and labelled.** The YouTube Data API v3
(`search.list`, `videos.list`, `channels.list`, `playlistItems.list`, `commentThreads.list`) and the YouTube
Analytics API v2. Google autocomplete (`suggestqueries.google.com`, used manually for `research/kw-data`) is
undocumented. It stays **off** unless the owner enables it (O4), and anything from it is labelled
`source: unofficial_autocomplete`. `search.list`'s `relatedToVideoId` was **removed on 2023-08-07** (YouTube
Data API revision history), so related-video research uses topic searches and competitor uploads instead.

**D8 — No search volumes or difficulty scores exist in this system.** No free official API gives YouTube search
volume, so the system never shows or stores one. Keywords carry provenance only: `viewer_search_term` (own
Analytics, real counts of *our* views), `competitor_title`, `top_video_title`, `fact_pack`, `ai_suggestion`.

**D9 — No new service, no new dependency in phases 1–5.** Schema validation uses small hand-written validators
in the style of `studio/lib/template-registry.js` (the repo has no zod/ajv; adding one is not needed). All
calls go through `routeAndCall`. Postgres tables are created with `CREATE TABLE IF NOT EXISTS`, like every
existing table.

**D10 — Grok is optional, not assumed.** Adding xAI means a provider entry (OpenAI-compatible chat API), a
vault key and paid usage. It is useful only as a third model family for the critic. Owner decision O2. Not
required for any phase.

---

## 6. Agent responsibilities → stages

| Proposed agent | Becomes | LLM? | Where (new or extended file) |
|---|---|---|---|
| 1 Audience Research | **[R] brief**: data part | no | `lib/research-brief.mjs` (new). Extends `trend-research.mjs`, `viewer-terms.mjs` |
| 2 Competitor Analysis | **[R] brief**: competitor uploads, cached weekly | no | `competitor-scan.mjs` generalised to `kit.competitors` |
| 3 Topic Intelligence | Existing topic order + brief + cluster suggestions | no new call | `yt-daily.mjs`, `yt-deepdive.mjs` (read the brief) |
| 10 SEO Research | **[R] brief**: keyword candidates with provenance | inside [R] synth | `lib/research-brief.mjs` |
| — | **[R] synthesis** | **1 call** | `lib/research-brief.mjs` |
| 4 Script Planning | **[P] plan** (doc lane only; a Short is too short to need it) | **1 call** | `lib/script-plan.mjs` (new) |
| 5 Script Writer | **[W]**: existing writers, composed prompt | existing | `lib/script-style.mjs` (new composer); `yt-deepdive.mjs`, `youtube-engine.mjs` |
| 6 Storytelling & Psychology | Rules inside [P], [W] and the [C] rubric, **not a pass** | — | `lib/script-style.mjs` presets |
| 8 Fact Checking | **[G]**: existing `claim-check`, extended to Shorts | no | `lib/claim-check.mjs`, `lib/fact-pack.mjs` |
| — | **[G] lint** | no | `lib/script-lint.mjs` (new) |
| 7 Script Critic | **[C] critic** | **1 call** (≤2) | `lib/script-critic.mjs` (new) |
| 9 Script Refinement | **[F] refine**, section-only | **1 call** (≤2) | `lib/script-refine.mjs` (new) |
| 11 Metadata Generation | **[K] packaging** | **1 call** (doc); 0 extra (Shorts) | `lib/packaging.mjs` (new), extends `lib/doc-packaging.mjs`, `lib/titles.mjs` |
| 12 Thumbnail Concept | Inside [K] | — | `lib/packaging.mjs` |
| 13 Performance Analysis | **[A]** nightly job + weekly observations | no (an optional prose summary is not needed) | `scripts/analytics-nightly.mjs` extended; `lib/performance.mjs` (new) |

**Total new LLM calls per doc episode:** brief 1 + plan 1 + critic 1–2 + refine 0–2 + packaging 1 = **4 to 7**.
**Per Short:** critic 1 + refine 0–1 = **1 to 2**. The brief is weekly and shared; packaging rides in the
writer's JSON.

---

## 7. Script-generation pipeline (per lane)

### 7.1 Doc lane (first to adopt)
1. **Topic**: unchanged order (`yt-deepdive.mjs:1366-1386`).
2. **Brief** `[R]`: `buildBrief({slug, topic, kit, style})`. On any failure it returns `null` and the lane
   continues exactly as today (fail-open: research is advisory).
3. **Facts**: unchanged `buildFactPack` (F8/F9 subject filter).
4. **Plan** `[P]`: one call returns `ScriptPlan` (§16.2). The plan holds the angle, the viewer's question, 2–3
   hook candidates of different `hook_style`s, and per chapter `{purpose, question_opened, payoff,
   fact_ids[], story_device}`. Code validates it. An invalid plan is retried once, then the writer runs
   without a plan (today's behaviour).
5. **Write** `[W]`: `groundedScript` with a composed prompt (§15): style + plan + facts + memory. The JSON
   output shape is **unchanged** (`{title, intro, chapters[], outro}`), so render code is untouched.
6. **Gates** `[G]`: claim-check (unchanged), lint (new), `/dedupe` (now per-chapter chunks, see §17), title-dup.
7. **Critic** `[C]` → **Refine** `[F]` → gates on the spliced result → **Critic** once more if anything changed.
8. **Decision** under `quality.mode`: `off` (skip [C]/[F]) · `shadow` (store, always pass) · `enforce` (hold
   below threshold).
9. **Save**: the existing `saveGeneratedScript` (`lib/review-seams.mjs`) plus `script_reviews` rows and the brief id.
10. **Packaging** `[K]` after the script is final. The chosen title replaces `script.title` before the thumbnail
    step. The description is assembled after render, when real chapter times exist (existing code at
    `yt-deepdive.mjs:514-518, 849-853`).

### 7.2 Shorts lane
1. Topic: unchanged. The **weekly channel brief** adds top audience questions and the channel's best
   past hooks (observed).
2. Facts: **new**. A small fact pack (Wikipedia + GDELT, the same `buildFactPack`, capped at 12 facts) when
   the topic has a subject. Claim-check runs in numbers/names/quotes mode. With no usable facts, the writer
   is told to use no statistics at all (instead of "a shocking number").
3. Write: the composed prompt. The JSON gains optional `title_variants[]` and `description_line`. Old
   consumers ignore extra keys; `isValid` stays a superset check.
4. Gates → critic → refine (sections = `hook`, `points[i]`, `closing`) → decision.
5. Packaging: from the writer's fields, validated by code. The title is no longer
   `thumbHeadline | authority` sliced at 95; it goes through `lib/titles.mjs` word-boundary trimming.

### 7.3 Section model (what refine may touch)
| Lane | Sections | Stable ids |
|---|---|---|
| doc | `intro`, `chapters[i]`, `outro` | `intro`, `ch1`…`chN`, `outro` |
| Shorts | `hook`, `points[i]`, `closing` | `hook`, `p1`…`p5`, `closing` |

Refine returns `{sections: {<id>: <new text or object>}}` for the requested ids only. Code splices them in.
Any id not requested, or any change to chapter titles when not asked, is ignored. The spliced script must pass
shape, claim-check and lint. Otherwise each failing section reverts to its original text.

---

## 8. Human psychology framework (as checkable writing rules)

Each principle is written as rules the planner and writer follow and the critic scores. Each says where it is
enforced. Rules that need judgement go to the critic; rules code can check go to lint.

| Principle | What the writer must do | What is banned (manipulation guard) | Enforced by |
|---|---|---|---|
| **Curiosity gap** | Open a specific question in the hook that the video really answers, and say *where* it is answered ("…and the third reason is the one banks don't advertise"). | Promising something the script never delivers. Fake cliffhangers. | [P] `question_opened`/`payoff` pairs; [C] `hook`, `ending`; lint: each plan question has a payoff chapter |
| **Specificity** | Concrete nouns, real numbers from facts, named mechanisms, one vivid example per chapter. | Generic claims ("many people struggle…"). | [C] `audience_value`; lint: generic-phrase list |
| **Stakes** | Say what the viewer gains or loses, in their terms (money, time, health, a decision). | Fear-mongering. Urgency that isn't real ("before it's too late"). | [C] `hook`; lint: urgency/fear phrase list |
| **Narrative progression** | Each chapter changes what the viewer knows: setup → complication → insight → consequence. | Lists of equal-weight tips with no arc (long form). | [P] `purpose` per chapter; [C] `storytelling`, `retention` |
| **Pattern variation** | Vary chapter openings: a question, a fact, a short moment, a contrast, a direct "you" line. | The same opener type 3 times in a row. | lint: opener-type run length; [C] `repetition` |
| **Relatability** | One situation per episode the target audience recognises (from the brief's audience questions). | Invented personal anecdotes presented as true ("When I lost my job…"). | [C] `human_tone`; claim-check names; lint: first-person-memory phrases |
| **Surprise** | At least one counter-intuitive fact *from the fact pack*, set up before it is revealed. | Invented "shocking" statistics. | claim-check numbers; [C] `accuracy` |
| **Trust** | Say what is uncertain. Separate fact from opinion. Use the template's disclaimers. | Advice or predictions (existing `ADVICE_RE`). Fake authority ("experts agree"). | claim-check; lint: "experts say / studies show" without a fact id |
| **Shareable takeaway** | End with one sentence a viewer could repeat to a friend. | A summary of everything. | [C] `ending` |
| **Natural CTA** | One CTA in the style set by the template (`soft`, `question`, `next-video`, `none`), tied to the content. | "Smash that like", begging, CTAs in the hook, more than one CTA. | lint: CTA phrase count and position; [C] `ending` |
| **Voice** | One speaker, one listener, spoken rhythm, short and long lines mixed. | Essay connectives ("Furthermore", "In conclusion"). | lint; [C] `human_tone`, `voice_fit` |

**Niche presets** (`lib/script-styles.mjs`, data only) set defaults for the table above. Each preset is a small
object, not prose; the composer turns it into prompt lines.

| Preset | Narration | Hook styles (ordered) | Storytelling | CTA | Sentence target / max |
|---|---|---|---|---|---|
| `documentary` | storyteller (today's `STORYTELLER_RULES`, verbatim) | story-moment, surprising-fact, question | chronological / case-study | soft | 14 / 30 |
| `educational` | teacher: define by example, check understanding with a question | question, problem, surprising-fact | problem-solution | question | 13 / 26 |
| `explainer-tech` | analyst: parts → what moves → consequence (fits diagram templates) | surprising-fact, contrast, stakes | mechanism walk-through | next-video | 13 / 26 |
| `finance-explainer` | calm analyst, no hype, disclaimers | stakes, surprising-fact, myth | myth-buster / case-study | soft | 14 / 28 |
| `motivational` | coach: second person, short lines, earned emotion | story-moment, contrast, question | struggle → turn → practice | question | 10 / 22 |
| `storytelling` | narrator: scene, character, turn | story-moment, mystery, stakes | three-act | soft | 15 / 32 |

A template that sets nothing keeps today's prompt **byte-identical** (§12.4).

---

## 9. Script evaluation framework

### 9.1 Deterministic lint (`lib/script-lint.mjs`, no LLM, <50 ms)
Each issue: `{code, severity: 'block'|'note', section, excerpt}`. `block` issues must be fixed by refine. If
they can't be, the decision is hold (enforce) or log (shadow). `note` issues are passed to the critic.

| Code | Check | Default severity |
|---|---|---|
| `ai_phrase` | One shared list (≈60 entries, e.g. "delve", "tapestry", "in today's fast-paced world", "let's dive in", "buckle up", "game-changer", "unlock the secrets", "it's important to note", "in conclusion", "furthermore", "moreover", "a testament to", "ever-evolving", "navigating the complexities", "without further ado", "welcome back", "in this video", "smash that like") + template `banned_phrases` | block |
| `long_sentence` | Sentence > `style.sentence_words.max` words | note (block if > max + 10) |
| `sentence_rhythm` | Section average outside target ±40 %, or < 15 % short lines (≤ 6 words) in a doc chapter | note |
| `opener_run` | 3+ consecutive sentences, or 3+ chapters, starting with the same word or opener type | note |
| `ngram_repeat` | Any 5-gram (stopwords removed) in 2+ sections | note (block at 3+) |
| `chapter_overlap` | Token Jaccard ≥ 0.45 between two chapters | block |
| `question_density` | More than 1 rhetorical question per 50 words in a section | note |
| `not_x_but_y` | "It's not X, it's Y" / "not just X, but Y" more than twice per script (a known LLM tic) | note |
| `tts_hazard` | `%`, `$1.2B`, `e.g.`, `etc.`, `vs.`, URLs, emoji, brackets, ALL-CAPS words in narration, `—` runs | note (the TTS step is checked first for existing normalisation; nothing is duplicated) |
| `hook_shape` | The first sentence is a greeting, the channel name, "In this video", "Today we", or a definition ("X is a…"); or it is over the template's hook word limit | block |
| `imagine_open` | A chapter opens with Imagine / Picture when `style.allow_imagine === false` (resolves P4 per template) | block |
| `cta_count` | More than one CTA, or a CTA in the hook | block |
| `unsupported_authority` | "experts say", "studies show", "research proves" with no `[F#]` in the sentence | block |
| `fear_urgency` | "before it's too late", "you're making a huge mistake", "they don't want you to know" | note |
| `false_memory` | First-person memories ("when I lost…", "my grandmother told me") unless the kit marks the narrator as a real person | block |
| `plan_payoff` | A plan question with no chapter delivering its payoff (doc lane only) | note |

The lists are data in `lib/script-lint.mjs`. They are pinned by tests and editable without code changes to callers.

### 9.2 Critic rubric (`lib/script-critic.mjs`)
One call. The input is the script with section ids, the plan, the style, the lint notes and the brief's
audience line. The output is `ScriptReview` (§16.3). Each dimension is scored 1–5 against written anchors
(stored in the file and pinned by test). The critic must quote the exact weak line for any score ≤ 3; a
score without a verbatim quote found in the script is discarded by code.

| Dimension | 5 looks like | 1 looks like | Weight (default) |
|---|---|---|---|
| `hook` | The first 2 lines name a specific question or stake for this audience and promise a real answer | Greeting, definition, vague teaser | 0.15 |
| `human_tone` | Sounds told, not read. One voice. Natural spoken links | Essay or press-release register | 0.12 |
| `storytelling` | Clear arc. Each chapter changes understanding | List of interchangeable points | 0.12 |
| `retention` | No section a viewer would skip. Open loops are paid off | Padding, recap, throat-clearing | 0.12 |
| `repetition` | Every section adds something new | The same idea restated | 0.08 |
| `accuracy` | Claims match the facts given, with uncertainty stated | Claims beyond the facts | 0.12 (also a hard floor) |
| `transitions` | Each section starts where the last one left off | Abrupt topic jumps | 0.07 |
| `voice_fit` | Every sentence is easy to say aloud at the target speed | Tongue-twisters, nested clauses | 0.07 |
| `audience_value` | A viewer can act on, or retell, something specific | Generic advice | 0.10 |
| `ending` | One repeatable takeaway + one natural CTA | Summary dump, or no ending | 0.05 |

Per section, the critic returns `{id, scores: {dimension: 1–5}, issue, quote, fix_hint}` only for sections it
flags. The overall score is computed **by code** from the weights, never taken from the model.

### 9.3 Thresholds (configurable per template under `quality`)
```
quality: {
  mode: 'shadow',                // 'off' | 'shadow' | 'enforce'   (default when the block is absent: 'off')
  min_overall: 3.6,              // weighted mean, 1–5
  min_dimension: { accuracy: 4, hook: 3, human_tone: 3 },
  max_refine_rounds: 2,          // doc; Shorts are capped at 1 in code
  max_sections_per_round: 4,
}
```
The defaults above are **starting guesses**. They are replaced after shadow mode by the calibration in §19.4.

### 9.4 Decision table
| Gates (facts, lint blocks) | Critic | `shadow` | `enforce` |
|---|---|---|---|
| fail after refine | any | hold (today's fact behaviour, unchanged) | hold |
| pass | ≥ thresholds | pass | pass |
| pass | < thresholds after max rounds | pass, logged `below_bar` | **hold** for owner + 1 alert (O3) |
| pass | critic unavailable / invalid JSON twice | pass, logged `critic_unavailable` | pass + warning (critic failure never blocks a slot) |

---

## 10. SEO workflow (packaging)

### 10.1 Inputs
The final script, the plan's angle, the brief (keyword candidates with provenance, competitor title
patterns), the template's `packaging` block, the kit (label, niche, hashtags), the fact-pack sources and,
after render, chapter times.

### 10.2 One call returns `Packaging` (§16.4)
- `title_variants[3..5]`: `{text, type: 'search'|'curiosity'|'problem'|'educational'|'story', primary_keyword, why}`.
- `thumbnail_concepts[2..3]`: `{text (≤ 4 words), visual (one line), pairs_with_title: index}`. The thumbnail
  text complements the title and must not repeat it.
- `description`: `{opening (≤ 2 sentences; the first ~150 characters carry the value and the primary
  keyword), overview, topics[] (3–6), resources[] (ONLY fact-pack source URLs), secondary_keywords[]}`.
- `keywords`: `{primary, secondary[], long_tail[], questions[]}`, each item `{text, provenance[]}`.
- `tags[]` and `hashtags[]` (≤ 3 shown; ≤ 5 total).

### 10.3 Code validator (`lib/packaging.mjs`), then a deterministic chooser
| Rule | Why |
|---|---|
| Title ≤ 100 chars (YouTube limit); prefer ≤ 70; trim at a word boundary (`lib/titles.mjs`) | Limit and display |
| Every content word that carries the claim of the title appears in the script, or is a synonym listed in the plan | No promise the video doesn't keep |
| No number in the title or thumbnail that is not in the script | No invented numbers |
| ≤ 1 ALL-CAPS word; no "you won't believe", "shocking", "!!!", emoji runs; no "(gone wrong)"-style bait | No clickbait |
| Description ≤ 5000 chars; primary keyword ≤ 3 times; no keyword lists | No stuffing |
| Tags: ≤ 500 chars total (YouTube limit), relevant to the script, deduped, normalised (`studio/lib/tag-normalize.mjs`, now also used by the lanes) | No unrelated high-volume tags |
| Hashtags: 3 shown, ≤ 5 total (YouTube ignores all hashtags past 60); each must match the niche or script | Relevance |
| `resources[]` URLs must be in `script_sources` | No invented references |
| Keyword `provenance` must be one of the D8 sources; `ai_suggestion` is allowed but is labelled | Honest keyword data |

**Chooser:** drop invalid variants. Drop any that `isDupTitle` flags against the last 45 uploads. Rank by the
template's `packaging.title_types` order, then by the channel's observed CTR by type once the performance loop
has n ≥ 5 per type (§11.4). The rest are stored in `video_packaging` and shown in Studio Review (O7: auto-pick
vs owner-pick).

**Chapters**: never generated by the LLM. The existing code builds them from real render timing. The
description assembler inserts them at upload time. Chapter labels = the script's chapter titles, with the first
renamed `Intro` (existing `lib/doc-packaging.mjs:44-58`).

**Fallback**: if packaging fails twice, today's metadata path runs unchanged.

### 10.4 What tags are for
Tags carry little weight in YouTube discovery. The system spends no extra call on them. They come from the
same packaging call (spellings, the topic's proper nouns) and are never prioritised over the title, the
thumbnail text or the description opening.

---

## 11. Audience, competitor and recommendation research

### 11.1 Sources (all official unless marked)
| Source | Endpoint | Quota cost | What it gives |
|---|---|---|---|
| Topic search, recent | `search.list` q=topic, `publishedAfter`=30 d, order=relevance | 1 of 100 search calls/day | What is published now |
| Topic search, evergreen | `search.list` q=topic, order=viewCount, no date | 1 of 100 search calls/day | What has lasted |
| Video details | `videos.list` part=snippet,statistics,contentDetails (≤ 50 ids) | 1 | Titles, durations, views, likes, publish dates, tags |
| Competitor uploads | `channels.list` + `playlistItems.list` per `kit.competitors` handle, **weekly cache** | ~2 per channel | Their recent topics and title patterns |
| Audience questions | `commentThreads.list` order=relevance, top 3–5 videos × 50 comments | 1 each | Real questions and pain points, in viewers' words |
| Own search terms | Analytics `insightTrafficSourceDetail` (YT_SEARCH), **now with `nicheWords`** | Analytics quota | What brought *our* viewers |
| Own past results | `video_performance` + `script_memory` `/context` | — | What worked for this channel |
| *(opt-in, O4)* Autocomplete | `suggestqueries.google.com` ds=yt — **unofficial, undocumented** | — | Query phrasings. Labelled `unofficial_autocomplete` |

**Per doc episode: 2 search calls + ~8 units** (1 videos.list + ~5 comment calls + amortised competitor
calls). Shorts use the weekly brief (2 search calls + ~8 units per channel per week). All `search.list` calls,
including today's `trend-research.mjs`, are now counted in the quota ledger (fixes P12). Briefs get a budget of
**20 of the 100 daily search calls** per GCP project, so trend research keeps the rest. When the budget is spent,
research is skipped, not failed.

### 11.2 Brief synthesis (1 LLM call) → `ResearchBrief` (§16.1)
The input is the evidence JSON with ids (`v:<videoId>`, `c:<commentId>`, `t:<term>`, `p:<ownVideoId>`). The
output:
- `audience`: who is asking, in one line (hypothesis).
- `search_intent`: `learn | solve | compare | entertain | news` + evidence ids.
- `questions[]`: real viewer questions, each with ≥ 1 comment or term id (observed).
- `competitor_angles[]`: how the top videos frame the topic (observed, with video ids).
- `title_patterns[]`: observed shapes, not copied titles.
- `gaps[]`: what none of the sampled videos answers (**hypothesis**, always).
- `recommended_angle` and `hook_candidates[]` (hypotheses).
- `related_topics[]`: next videos for a series or cluster (hypothesis).
- `keyword_candidates[]` with provenance.

**Validation in code:** every `observed` item must cite ids present in the evidence, or it is relabelled
`hypothesis`. Any number in the brief must appear in the evidence, or it is removed (the claim-check number
logic, reused). View counts are context only. The prompt says so, and the brief stores views next to age and
channel size so that "popular" is never read from views alone.

### 11.3 Suggested-video and cluster strategy (no promises)
Suggested traffic is earned by the same viewers watching related videos. What the system can do:
1. **Clusters.** Each channel keeps topic clusters (`topic_clusters`, from the briefs' `related_topics` and
   embeddings of own videos). The topic step prefers a next topic that extends a cluster that is getting
   observed Suggested traffic (once [A] has data).
2. **Watch-next line.** The description gets one "Watch next" line linking 1–2 of the channel's own videos,
   picked by `/context` similarity (`script_memory` already stores `video_id`). The line is only added when
   that video is public.
3. **Playlists per cluster** (PLAN T10): `playlists.insert` / `playlistItems.insert` (50 units each). This
   is optional, phase 6+.
4. **Not possible by API:** end screens and pinning comments. Studio-only.

### 11.4 How performance feeds research
The brief receives `own_results`: for this channel, the 5 best and 5 worst videos on **day-7 views per
impression and average view percentage** (once available), with their hook style, title type and template.
These are marked observed with `n` and dates. The planner may use them as examples. The prompt states that one
video is not a rule.

---

## 12. Template integration

### 12.1 New optional blocks in `REGISTRY_META` (additive; validated only when present)
```js
script_style: {
  preset: 'finance-explainer',            // key into lib/script-styles.mjs (required if the block exists)
  audience: 'US adults 25–45 trying to get out of debt',   // kit.audience overrides
  tone: 'calm, plain-spoken, a little wry',
  narration: 'analyst',                   // storyteller | teacher | analyst | coach | narrator
  storytelling: 'myth-buster',            // chronological | case-study | problem-solution | myth-buster | three-act | mechanism
  hook_styles: ['stakes', 'surprising-fact', 'myth'],
  cta: { style: 'soft', placement: 'end' },   // soft | question | next-video | none
  sentence_words: { target: 14, max: 28 },
  allow_imagine: false,
  banned_phrases: ['financial freedom'],
  language: 'en',                         // only 'en' passes validation until another language is supported end to end
},
quality: { mode: 'shadow', min_overall: 3.6, min_dimension: { accuracy: 4 }, max_refine_rounds: 2 },
```
`story_structure.packaging` (exists for editorial-deck) gains optional `title_types` (ordered),
`hashtags_max`, `watch_next` (bool) and `description_style` (`'chapters-first' | 'overview-first'`).

### 12.2 Resolution order (`lib/script-style.mjs`)
`preset defaults` ◄ `template.script_style` ◄ `kit` (`audience`, `ctaStyle`, `bannedPhrases`) ◄ per-run owner
topic notes. Structure stays in `story_structure`. Hook *classes* (`story_structure.hook_classes`) and hook
*styles* are merged with classes first, so existing templates keep their meaning.

### 12.3 Validator changes (`studio/lib/template-registry.js`)
`validateScriptStyle` and `validateQuality`: closed vocabularies, numeric ranges, `language === 'en'`. Fail
closed like every other field. Tests extend `tests/template-registry.test.mjs`. The Studio drafts-inbox approve
path (`drafts/route.js`) currently **does not re-run the validator**; that gap is closed here because new fields
make it riskier.

### 12.4 Backward compatibility (hard requirement)
- A template with no `script_style` and no `quality` gets **byte-identical prompts** to today (golden tests),
  and [C]/[F] are off.
- The legacy 7 templates and deprecated entries are untouched.
- Adoption is one template at a time with a **minor** version bump (channels auto-adopt minors; pinned majors
  are respected). Order: one doc template in `shadow` → all doc templates in `shadow` → Shorts → `enforce` per
  template after calibration and owner approval.
- The template bot (`services/ai/bot/graph.py`) learns `script_style` only in a later phase. Until then, drafts
  simply have none, which is valid.

---

## 13. Database changes (all additive, `CREATE TABLE IF NOT EXISTS`, created on first write)

```sql
-- one row per critic round (and one 'lint' row per gate run)
CREATE TABLE IF NOT EXISTS script_reviews (
  id bigserial PRIMARY KEY,
  script_id uuid,                -- scripts.id (null for a Short that was skipped before save)
  job_id text, channel_id text, template_id text, template_version text,
  round int NOT NULL,            -- 0 = first critic, 1.. = after refine
  kind text NOT NULL,            -- 'lint' | 'critic' | 'refine'
  mode text NOT NULL,            -- 'shadow' | 'enforce'
  overall real, scores jsonb,    -- {dimension: 1..5}; overall computed by code
  sections jsonb,                -- [{id, scores, issue, quote, fix_hint, changed}]
  lint jsonb,                    -- [{code, severity, section, excerpt}]
  decision text,                 -- 'pass' | 'below_bar' | 'hold' | 'critic_unavailable'
  provider text, model text, usage_event_ids bigint[],
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS script_reviews_script ON script_reviews (script_id);

CREATE TABLE IF NOT EXISTS research_briefs (
  id bigserial PRIMARY KEY, channel_id text, topic text, scope text,   -- 'episode' | 'weekly'
  evidence jsonb, brief jsonb, quota_units int,
  created_at timestamptz DEFAULT now(), expires_at timestamptz
);

CREATE TABLE IF NOT EXISTS video_packaging (
  id bigserial PRIMARY KEY, script_id uuid, video_id text, channel_id text,
  title_variants jsonb, chosen_title_idx int, chosen_by text,   -- 'auto' | owner email
  thumbnail_concepts jsonb, description jsonb, keywords jsonb, tags text[], hashtags text[],
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS video_performance (
  video_id text, channel_id text, as_of date, age_days int,
  metrics jsonb,          -- {views, estimatedMinutesWatched, averageViewDuration, averageViewPercentage,
                          --  likes, shares, subscribersGained, videoThumbnailImpressions?, videoThumbnailImpressionsClickRate?}
  traffic jsonb,          -- {insightTrafficSourceType: views}
  retention jsonb,        -- [{elapsedVideoTimeRatio, audienceWatchRatio}] (doc videos, weekly)
  unavailable text[],     -- metrics the API refused for this channel (never filled with guesses)
  PRIMARY KEY (video_id, as_of)
);

CREATE TABLE IF NOT EXISTS topic_clusters (
  channel_id text, cluster text, video_ids text[], topics text[], updated_at timestamptz DEFAULT now(),
  PRIMARY KEY (channel_id, cluster)
);
```
Plus a fix of existing debt: `record_verdict` returns its id and `/dedupe` passes it back, so
`scripts.dedupe_verdict_id` gets filled (`services/ai/brain/store.py:288-303`).

`scripts` gains no column. Everything joins by `script_id` / `video_id`.

---

## 14. API integrations

| API | Today | Change | Limits |
|---|---|---|---|
| LLM chain (`routeAndCall`) | `script-gen` only | New capabilities `script-plan`, `script-review`, `script-refine`, `packaging`, `research-brief` in `provider-catalog.js`; each defaults to the `script-gen` order (review prefers a different provider, D3). Owner can route each in Studio. | Free-tier RPM/RPD per provider. Measured in `usage_events` |
| Adapter hardening | no timeout, no system role | `AbortSignal.timeout` (default 90 s, 180 s for long outputs) → fall through to the next provider. A `system` message for OpenAI-compatible providers. `response_format: {type: 'json_object'}` where the provider supports it (Groq, Mistral, OpenAI; others keep text + parse) | — |
| YouTube Data API v3 | search, videos, channels, playlistItems | + `commentThreads.list`; ledger counts `search.list` | Per GCP project: `search.list` 100 calls/day; other calls 10,000 units/day shared with uploads (~100 units each) — `studio/lib/quota-ledger.mjs:20-35` |
| YouTube Analytics API v2 | channel totals; search terms | Per video: `views, estimatedMinutesWatched, averageViewDuration, averageViewPercentage, likes, shares, subscribersGained`; `insightTrafficSourceType` per video; `audienceWatchRatio` × `elapsedVideoTimeRatio` (doc videos); reach `videoThumbnailImpressions`, `videoThumbnailImpressionsClickRate` (documented "Reach metrics", non-core) — **probe per channel first** (Phase 0); if refused, record `unavailable` | Separate Analytics quota |
| Sidecar `/dedupe` | 1 pooled chunk for docs | Per-chapter chunks (each < 256 word pieces); BLOCK if any chapter ≥ threshold against the same channel | Exact scan; add an HNSW index only if latency > 1 s |
| xAI (Grok) | none | **Only if O2 = yes**: provider entry + vault key, OpenAI-compatible | Paid |

Credentials stay where they are (vault / GitHub secrets / `.env`). No new secret is needed for phases 1–5,
except a YouTube OAuth scope check for `commentThreads.list` (read with `youtube.readonly`, which the OAuth
wizard already requests per PLAN.md P30-0).

---

## 15. Prompt-engineering strategy

1. **Composed, not stacked.** `lib/script-style.mjs#composePrompt(lane, style, plan, facts, memory, brief)`
   builds the prompt from labelled blocks in a fixed order: ROLE → AUDIENCE → VOICE → STRUCTURE (from
   `story_structure`) → PLAN → FACTS → MEMORY (anti-repeat) → OUTPUT JSON. Template exceptions are expressed
   as data (`allow_imagine:false`) instead of appended text that overrides an earlier line. This ends P3/P4.
2. **System vs user.** Stable rules (role, voice, banned phrases, JSON contract) go in `system`. Per-episode
   material (plan, facts, brief) goes in `user`. This allows provider-side prompt caching where available and
   makes diffs readable.
3. **Show, don't list.** Each preset carries 2 short good/bad line pairs written for this project (not copied
   from competitors). Real exemplars come from the channel's own best past videos via `/context`, as today.
4. **Plan before prose.** The doc lane writes from a plan whose questions and payoffs are explicit. The critic
   checks the script against the plan.
5. **Critic instructions.** A fixed rubric with anchors. It must quote; it never rewrites; JSON only; it is
   told the facts are already verified and must not "correct" them from memory.
6. **Refine instructions.** Only the named sections; keep `[F#]` markers; no new numbers, names or quotes;
   same length ±15 %; return JSON keyed by section id.
7. **Remove hype words from our own prompts.** "viral", "shocking number", "premium" and "insider-level"
   (`youtube-engine.mjs:1025-1043`) push the model toward clickbait. They are replaced, per preset, by what
   the viewer should get.
8. **Versioned prompts.** Each composer block has a version string, stored in `script_reviews` and job steps.
   A quality change can then be traced to a prompt change.

---

## 16. Structured schemas (validated by hand-written validators, like `template-registry.js`)

### 16.1 `ResearchBrief`
```json
{ "v": 1, "topic": "string", "audience": {"text": "string", "kind": "hypothesis"},
  "search_intent": {"value": "learn|solve|compare|entertain|news", "evidence": ["t:…","v:…"]},
  "questions": [{"text": "string", "evidence": ["c:…"], "kind": "observed"}],
  "competitor_angles": [{"text": "string", "evidence": ["v:…"], "kind": "observed"}],
  "title_patterns": [{"shape": "string", "evidence": ["v:…"]}],
  "gaps": [{"text": "string", "kind": "hypothesis"}],
  "recommended_angle": {"text": "string", "kind": "hypothesis"},
  "hook_candidates": [{"text": "string", "style": "stakes|surprising-fact|question|story-moment|contrast|myth|mystery"}],
  "related_topics": [{"text": "string", "kind": "hypothesis"}],
  "keyword_candidates": [{"text": "string", "provenance": ["viewer_search_term|competitor_title|top_video_title|fact_pack|ai_suggestion|unofficial_autocomplete"]}],
  "own_results": [{"video_id": "string", "metric": "string", "value": 0, "n_days": 7, "kind": "observed"}] }
```

### 16.2 `ScriptPlan` (doc lane)
```json
{ "v": 1, "angle": "string", "viewer_question": "string",
  "hooks": [{"style": "…", "line": "string"}],
  "chapters": [{"id": "ch1", "purpose": "setup|complication|insight|consequence|practice",
                "question_opened": "string|null", "payoff_of": "ch-id|null",
                "fact_ids": ["F3"], "story_device": "moment|contrast|example|question|number"}],
  "takeaway": "string", "cta": {"style": "soft|question|next-video|none"} }
```
Validation: chapter count = the `story_structure` plan count; every `question_opened` has a later
`payoff_of`; `fact_ids` ⊆ the fact pack.

### 16.3 `ScriptReview`
```json
{ "v": 1, "scores": {"hook": 1, "human_tone": 1, "storytelling": 1, "retention": 1, "repetition": 1,
                     "accuracy": 1, "transitions": 1, "voice_fit": 1, "audience_value": 1, "ending": 1},
  "sections": [{"id": "ch3", "dimension": "retention", "score": 2,
                "quote": "verbatim text from ch3", "issue": "string", "fix_hint": "string"}],
  "strengths": ["string"] }
```
Validation: all 10 scores are integers 1–5. Each `quote` must be a substring of its section (whitespace
normalised), or that section item is dropped. `overall` is computed by code.

### 16.4 `Packaging`
```json
{ "v": 1,
  "title_variants": [{"text": "string", "type": "search|curiosity|problem|educational|story", "primary_keyword": "string"}],
  "thumbnail_concepts": [{"text": "≤4 words", "visual": "string", "pairs_with_title": 0}],
  "description": {"opening": "string", "overview": "string", "topics": ["string"], "resources": ["url"], "secondary_keywords": ["string"]},
  "keywords": {"primary": {"text": "", "provenance": []}, "secondary": [], "long_tail": [], "questions": []},
  "tags": ["string"], "hashtags": ["#string"] }
```

### 16.5 Refine I/O
Request: `{sections: [{id, text, issues: [...]}], style, facts_subset}`. Response: `{sections: {"ch3": "new text"}}`.

---

## 17. Error handling and validation

| Failure | Behaviour |
|---|---|
| Brief fails (quota, API, LLM) | `null`. The lane runs as today. A `note` in job steps; no alert |
| Plan invalid twice | Write without a plan (today's prompt + style) |
| Writer fails | Unchanged (existing fallbacks and fail-closed rules) |
| Lint crashes | Treated as a bug: the error is logged, lint is skipped for that run, and a warning row is written (never blocks) |
| Critic invalid JSON / timeout | 1 retry on the next provider; then `critic_unavailable` → pass (both modes) + warning |
| Refine breaks facts or lint | Revert that section only; keep the rest |
| Refine makes a score worse | Keep the version with the higher overall (scores are stored for both) |
| Packaging invalid twice | Today's metadata code path |
| Analytics metric refused | Stored in `unavailable[]`; never estimated |
| Per-call timeout | `AbortSignal.timeout`; counted as a provider failure → next provider |
| Budget | Hard caps per run: ≤ 7 extra LLM calls per doc and ≤ 2 per Short, enforced in `script-pipeline.mjs` |
| Idempotency | Every stage output is keyed `(job_id, stage, round)` in `job_steps`. A resumed job reuses finished stages, like the existing resume fix |

Doc variation gate fix: chapters are sent as separate chunks (each under the 256 word-piece limit). The
verdict is the max over chapters. The thresholds are unchanged.

---

## 18. Cost and performance

All figures below are **estimates to be replaced by measured `usage_events`** in Phase 0/1.

| Item | Per doc episode | Per Short |
|---|---|---|
| Extra LLM calls | 4–7 | 1–2 |
| Extra tokens (in + out, est.) | ~25–40k (plan 4k, critic 2×6k, refine 2×4k, packaging 5k, brief 6k) | ~4–7k |
| Extra wall time (est.) | 1–3 min on a CI job that already runs ~65 min (memory note) | 10–30 s |
| YouTube Data API | 2 search calls + ~8 units (brief) | ~0 (weekly brief: 2 search calls + ~8 units per channel per week) |
| Money | 0 on free tiers; the paid `openai` lane stays opt-in | 0 |

The main risk is **free-tier daily limits**, not money. With several channels producing per day, extra calls
can exhaust a provider's daily cap and push the writer itself to a weaker fallback. Mitigations: the critic and
refine route to a different provider than the writer (spreads load); hard per-run caps; `quality.mode: 'off'`
per template as a kill switch; and a Studio usage view per capability (already exists, `studio/lib/usage-view.mjs`).
A cost column in `usage_events` is not needed while every route is free. That changes if O2 (Grok) is approved.

---

## 19. Testing strategy

Uses the existing runner (`node --test "tests/**/*.test.mjs"`) and the existing injected-`call` fakes pattern.

1. **Unit (pure, no network):** `script-lint` (each code with a pass and a fail fixture), `script-style`
   (resolution order; **golden test: no `script_style` ⇒ byte-identical prompts** for every current template
   in both lanes), validators for all §16 schemas, the splice logic (only requested ids change; `[F#]` kept),
   the decision table (§9.4, every row), packaging rules (§10.3, every row), chooser order, brief evidence
   relabelling, and number stripping.
2. **Contract tests:** the critic and refine prompts are pinned by snapshot. Fakes return malformed JSON,
   missing quotes and out-of-range scores, and the code drops or repairs as specified.
3. **Offline replay — the baseline (Phase 0):** run lint + critic over the **last 20 saved scripts per lane** from
   Neon `scripts` (read-only) and write `docs/audits/2026-12-xx-script-quality-baseline.md`. That shows where
   today's scripts are weak, with quotes, before anything is changed.
4. **Shadow in production:** `quality.mode: 'shadow'` on one doc template. Check that output is unchanged
   (same words reach render), that `script_reviews` rows appear, and the cost per run from `usage_events`.
5. **Calibration (before enforce):** the owner rates 15–20 shadow scripts 1–5 in a simple sheet. Report the
   rank correlation between critic overall and owner rating, and set thresholds at the score that separates the
   owner's "would not publish" group. If the correlation is weak (< 0.4), do not enforce; change the rubric first.
6. **Live QA:** a `docs/qa/script-intelligence-qa.md` file, one row per EARS criterion, run with `qa-run`,
   with real evidence (test output, a real job's `script_reviews` rows, a real upload's metadata).
7. **No claims without runs.** "PASS" only with quoted output, per AGENTS.md non-negotiable 1.

---

## 20. Implementation phases (each: spec rows → QA file → build in a worktree → verify → owner approval → push)

Pushing to `main` is a production change (CI runs from `main`). Every phase ends with an owner "go" before
its push. The Studio is deployed by hand (`vercel --prod`) only where a phase touches Studio.

| Phase | Content | Files (new ✚ / changed ✎) | Behaviour change in production |
|---|---|---|---|
| **0 — Baseline & probes** (½–1 day) | Offline lint + critic over the last 20 scripts per lane; probe reach and retention metrics on 1 channel; measure current per-run LLM usage | ✚ `scripts/script-quality-baseline.mjs` (read-only), ✚ `docs/audits/…-baseline.md` | **None** |
| **1 — Foundations** | Adapter timeouts/system/JSON mode; `script-lint`; `script-styles` presets; `script-style` composer with golden tests; validator for `script_style`/`quality`; validator on the drafts-approve path | ✎ `lib/ai-adapter.mjs`, ✚ `lib/script-lint.mjs`, ✚ `lib/script-styles.mjs`, ✚ `lib/script-style.mjs`, ✎ `studio/lib/template-registry.js`, ✎ `studio/app/api/templates/drafts/route.js`, ✚ tests | Timeouts only (a hung provider now falls through). Prompts byte-identical |
| **2 — Critic + refine (shadow)** | `script-pipeline` runner; critic; refine; `script_reviews`; doc lane first, then Shorts; Shorts fact pack + numbers check; per-chapter `/dedupe` | ✚ `lib/script-pipeline.mjs`, ✚ `lib/script-critic.mjs`, ✚ `lib/script-refine.mjs`, ✎ `lib/grounded-script.mjs`, ✎ `yt-deepdive.mjs`, ✎ `youtube-engine.mjs`, ✎ `yt-daily.mjs`, ✎ `studio/lib/provider-catalog.js`, ✎ `services/ai/brain/store.py` (verdict id) | Shadow: words unchanged. Shorts with unsourced numbers are now refined or held (**owner OK needed**, O6) |
| **3 — Style adoption** | Set `script_style` on one doc template (minor bump), then the others; ask the owner for each channel's audience line | ✎ `studio/lib/template-registry.data.js`, sync to Neon | Yes: new voice per niche, one template at a time |
| **4 — Packaging** | `packaging` call + validator + chooser; `video_packaging`; Review shows title variants; thumbnail text from the chosen concept | ✚ `lib/packaging.mjs`, ✎ `lib/doc-packaging.mjs`, ✎ `lib/titles.mjs`, ✎ `youtube-engine.mjs` (`buildScriptMeta`), ✎ Studio Review page | Yes: titles, descriptions, tags |
| **5 — Research brief** | Brief builder + synthesis; `kit.competitors` in the panel; `commentThreads.list`; quota ledger counts searches; `viewerTerms` gets `nicheWords`; plan stage uses the brief | ✚ `lib/research-brief.mjs`, ✚ `lib/script-plan.mjs`, ✎ `trend-research.mjs`, ✎ `viewer-terms.mjs`, ✎ `studio/lib/quota-ledger.mjs`, ✎ kit UI | Yes: plans and angles |
| **6 — Performance loop** | Per-video metrics, traffic, retention → `video_performance`; weekly observations doc; `own_results` in briefs; chooser uses observed CTR by title type (n ≥ 5) | ✎ `scripts/analytics-nightly.mjs`, ✚ `lib/performance.mjs`, ✎ `analytics-nightly.yml` | Advisory only |
| **7 — Enforce** | Calibrate with owner ratings; set thresholds; `quality.mode: 'enforce'` per template on owner approval | data | Yes: below-bar scripts held |

**Sequencing with work in flight:** several editorial-deck and template-audit changes are waiting for their
first real video (memory: editorial-deck fixes, QQ and MR template steps). Shadow mode changes no words, so
Phase 2 can run anywhere. **Phase 3 (style adoption) must not start on a channel until that channel's pending
template checks are done**, so two changes are never diagnosed together. Uncommitted work currently on `main`
(`cxb-deck.tsx`, `diagram-episode.mjs`, `editorial-plan.mjs`, `template-registry.data.js`) belongs to another
session. This work happens in its own worktree and must rebase over it.

---

## 21. Acceptance criteria (EARS)

### Keep working (SHALL CONTINUE TO)
- **K1** The system SHALL CONTINUE TO produce byte-identical writer prompts for any template without `script_style`.
- **K2** The system SHALL CONTINUE TO veto scripts with unsupported numbers, names, quotes or advice (claim-check), with the same rules as F1–F9.
- **K3** The system SHALL CONTINUE TO build chapters only from real render timing.
- **K4** The system SHALL CONTINUE TO fall back to today's metadata when packaging fails.
- **K5** The system SHALL CONTINUE TO accept every current registry entry (validator) and every pinned major.

### Style (T)
- **T1** WHEN a template has `script_style`, the system SHALL compose the prompt from preset ◄ template ◄ kit, in that order.
- **T2** IF `script_style.language` is not `en`, THEN the validator SHALL reject the entry.
- **T3** WHEN `allow_imagine` is false, the system SHALL not tell the writer to start made-up scenes with "Imagine", and lint SHALL block chapter openings with Imagine/Picture.

### Lint (L)
- **L1** WHEN a script is written, the system SHALL run lint on every section and store each issue with code, severity, section and excerpt.
- **L2** IF a `block` lint issue remains after refine, THEN the decision SHALL be hold (enforce) or `below_bar` (shadow).

### Critic & refine (C)
- **C1** WHEN `quality.mode` is `shadow` or `enforce`, the system SHALL score the script on the 10 dimensions and compute the overall score in code.
- **C2** IF a critic item's quote is not found in its section, THEN the system SHALL discard that item.
- **C3** WHEN sections are below threshold, the system SHALL rewrite only those sections (≤ 4 per round) and leave every other section byte-identical.
- **C4** IF a refined section fails claim-check or lint, THEN the system SHALL restore that section's previous text.
- **C5** WHILE mode is `shadow`, the system SHALL publish the same words it would have published without the critic.
- **C6** WHILE mode is `enforce`, IF the script is still below threshold after max rounds, THEN the system SHALL hold it for the owner with one alert and SHALL NOT auto-approve it.
- **C7** IF the critic is unavailable after one retry, THEN the system SHALL pass the script and write one warning.
- **C8** WHERE another provider than the writer's is available for `script-review`, the system SHALL use it.

### Facts in Shorts (F)
- **F10** WHEN a Short is written, the system SHALL refuse numbers, names and quotes that are not in its fact pack; with an empty fact pack the writer SHALL be told to use no statistics.

### Packaging (P)
- **P1** WHEN a doc script is final, the system SHALL produce 3–5 typed title variants and SHALL drop any that break §10.3.
- **P2** The system SHALL never put a number in a title or thumbnail text that the script does not say.
- **P3** The description SHALL list only resource URLs present in the script's saved sources.
- **P4** Every keyword SHALL carry provenance from the D8 list. The system SHALL never store or show a search volume or difficulty figure.
- **P5** Tags SHALL total ≤ 500 characters; hashtags ≤ 5, with 3 shown.

### Research (R)
- **R1** WHEN a brief is built, every `observed` item SHALL cite evidence ids present in the stored evidence, otherwise it SHALL be relabelled `hypothesis`.
- **R2** IF the brief contains a number not present in the evidence, THEN the system SHALL remove it.
- **R3** The system SHALL count every `search.list` call (trend research and briefs) in the quota ledger and SHALL skip brief research when the day's brief budget (default 20 search calls per GCP project) is spent.
- **R4** IF the brief fails, THEN the lane SHALL run exactly as today.
- **R5** The system SHALL not call unofficial endpoints unless the owner has enabled them, and SHALL label their data.

### Analytics (A)
- **A1** WHEN the nightly job runs, the system SHALL store per-video metrics for videos ≤ 90 days old, with `as_of` and `age_days`.
- **A2** IF the API refuses a metric, THEN the system SHALL record it in `unavailable` and SHALL not estimate it.
- **A3** The weekly observations SHALL show `n` and the spread for each comparison and SHALL compare videos at the same age.
- **A4** The chooser SHALL use observed title-type performance only when each compared type has n ≥ 5.

### Operations (O)
- **O1** WHEN an LLM call exceeds its timeout, the adapter SHALL abort it and try the next provider.
- **O2** The system SHALL make at most 7 extra LLM calls per doc episode and 2 per Short.
- **O3** WHEN a job resumes, finished stages SHALL be reused from `job_steps`.

---

## 22. Owner decisions needed (before Phase 1)

| # | Question | Recommendation |
|---|---|---|
| O1 | Approve the architecture: Node stages in the existing lanes, LangGraph not used for scripts now | **Yes** (D1) |
| O2 | Add Grok/xAI as a provider (paid key) for critic diversity? | **Not now.** Free providers already give 2–3 model families |
| O3 | In enforce mode, what happens to a script below the bar? | **Hold for you + 1 alert**, like fact failures |
| O4 | Allow unofficial Google autocomplete in research? | **No** to start. Official sources first |
| O5 | Competitor handles per channel: you name them, or the brief proposes and you approve in the panel? | **Brief proposes, you approve** |
| O6 | Shorts with numbers not found in a fact pack: refine-or-hold (changes Shorts output) | **Yes**, from Phase 2 |
| O7 | Title choice: automatic pick (alternatives shown in Review) or you pick each? | **Automatic**, with alternatives visible |
| O8 | Pilot template for shadow mode | One doc template whose pending checks are done (decide at Phase 2 start) |

## 23. Risks and honest limits
- **An LLM judge is not an audience.** Critic scores are a proxy. That is why there is shadow mode,
  calibration against the owner and, later, a check against real retention. If they don't correlate, the
  critic stays advisory.
- **Free-tier limits** can turn extra calls into worse writers on busy days (§18). Hard caps and a per-template kill switch.
- **Reach metrics may be unavailable** for small or non-YPP channels (`studio/lib/yt-attach.js:41-43` claims
  YPP-only; Phase 0 verifies this). The loop then runs on views, watch time, retention and traffic sources only.
- **Comments are noisy and can contain personal data.** Only question-shaped comments are kept, and only the
  text plus id. No author names are stored.
- **Small samples.** Most videos here get few views (memory: QQ median 8). Most comparisons will stay below
  n ≥ 5 for weeks; the system says so instead of guessing.
- **A false statement with no number, name or quote can still pass** (existing known limit, unchanged).

## 24. Out of scope (reported, not fixed here)
- P13: the Money Rulebook's off-niche hashtags in `lib/brands.json`.
- P14: the likely shape-check mismatch in `longvideo/generate-course-plan.mjs:29`.
- `getActiveAssignment` has no ORDER BY (`studio/lib/template-registry-db.js:335-341`).
- Template bot LLM bypasses routing and usage logging (`services/ai/app.py:192-194`).
- Any visual, animation, diagram, music or voice-engine change.
