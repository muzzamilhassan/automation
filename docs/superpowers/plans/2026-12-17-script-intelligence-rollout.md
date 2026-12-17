# Script Intelligence — what is built, and how to switch it on (rollout plan)

*2026-12-17 · branch `script-intelligence` (NOT merged) · spec `docs/superpowers/specs/2026-12-16-script-intelligence-design.md` ·
QA `docs/qa/script-intelligence-qa.md`*

Everything below is **off by default**. Merging the branch changes no prompt, no title and no upload, with one
exception: every LLM call gets a 4-minute timeout, so a hung provider now falls through to the next one.
Each piece is switched on per template, in the template's registry entry, by the owner.

## What is on the branch

| Phase | Built | Switch | Default |
|---|---|---|---|
| 0 | Lint (`lib/script-lint.mjs`), rubric critic (`lib/script-critic.mjs`), read-only baseline + analytics probe | — (tools) | — |
| 1 | LLM timeouts + opt-in system/json/temperature (`lib/ai-adapter.mjs`); `script_style` presets + validator | `script_style` on a template | absent |
| 2 | Critic → refine only the weak sections → re-check (`lib/script-pipeline.mjs`, `lib/script-refine.mjs`) in the doc lane | `quality.mode`: `off` · `shadow` · `enforce` | `off` |
| 4 | Typed title variants, thumbnail text, description parts, keywords with provenance, tags (`lib/packaging.mjs`) | `quality.packaging`: `off` · `shadow` · `on` | `off` |
| 5 | Evidence-based audience brief from the YouTube Data API (`lib/research-brief.mjs`) | `quality.research`: `off` · `on` | `off` |
| 6 | Per-video results + traffic + retention → Neon `video_performance` (`lib/performance.mjs`) | env `ANALYTICS_PER_VIDEO=1` on the nightly workflow | unset |
| 3, 7 | Not done: they change live scripts and need the owner (below) | | |

## Phase 3 — proposed styles for the 4 live templates (owner to approve or change)

Each is a **minor** version bump (channels auto-adopt minors). Do one template at a time, and only after that
channel's pending template checks are done (memory: editorial-deck fixes, QQ held line, MR photos), so two
changes are never diagnosed together. The `audience` lines are guesses: please replace them with yours.

| Template (channels) | Proposed `script_style` | Why |
|---|---|---|
| `editorial-deck` (yt-bot) | `{ preset: 'explainer-tech', audience: 'curious adults who use AI tools and want to know who pays for them' }` | Diagram template: the preset already bans "Imagine"/mood openings, which the baseline found in every script |
| `editorial-deck-dark` (DFD, IC) | `{ preset: 'finance-explainer', allow_imagine: false, audience: '<owner>' }` | Analyst voice, myth-buster shape, soft CTA; no hype |
| `red-flags-explained` (MR) | `{ preset: 'finance-explainer', allow_imagine: false, audience: 'people in the US fixing everyday money habits' }` | Same family; keeps the template's finance disclaimer |
| `old-verses-storybook` (QQ) | `{ preset: 'documentary', allow_imagine: false }` | Keeps today's storyteller rules verbatim; only bans the Imagine/mood openings and generic phrases |

Suggested first step for all four, together with the style: `quality: { mode: 'shadow', packaging: 'shadow' }`.
Shadow publishes the same words and title; it only stores scores, rewrites and title options with each script,
so they can be compared for two weeks before anything is enforced. Research (`quality.research: 'on'`) uses
2 of the 100 daily `search.list` calls per episode; switch it on per channel once shadow data looks right.

## Phase 7 — enforce (later, owner)

1. After ≥ 2 weeks or 20 shadow scripts per lane, the owner rates 15–20 of them 1–5.
2. Compare those ratings with the stored critic scores (rank correlation). If it is below 0.4, do not enforce:
   change the rubric first.
3. Set `quality.min_overall` from the score that separates the owner's "would not publish" group, then
   `quality.mode: 'enforce'` per template. An enforce-mode hold is never auto-approved (C6) and sends the
   script to Review like a fact failure.

## Budget facts measured on 2026-12-17 (read before switching anything on)

- Production writes scripts with **Gemini and Groq only**; Cerebras/Mistral are never reached (no rows in 30 days; local keys answer HTTP 402).
- Groq's free tier on this key: **100 requests/day, 8,000 tokens/minute**. A critic prompt is ~4,000 tokens.
- So: shadow on long videos only, one channel at a time; expect ≤ 7 extra calls per episode. Baseline: `docs/audits/2026-12-17-script-quality-baseline.md`.
- Phase 3 (styles) costs no extra calls and fixes the two findings that hit 20 of 20 scripts (Imagine openings, no short lines). Do it first.

## Known open items

- R3 partial: a brief uses at most 2 `search.list` calls, but those calls are not yet counted in the shared quota ledger.
- C8 not built: the critic uses the same `script-gen` route as the writer (at temperature 0.2), not a different provider.
- The scripted-Shorts lane got no critic or fact pack: it has not published on the 4 live channels since 2026-10-24; today's Shorts are clips of the long videos, whose scripts this work covers.
- Refine's no-new-claims check misses a new name placed at the very start of a sentence (it reuses claim-check's `namesIn`, which skips sentence starts by design).
- Reach metrics (impressions, CTR) were refused by the Analytics API for Quote Quarry with the current token. Possible causes, unverified: the token lacks the `yt-analytics.readonly` scope; channel eligibility; or the metric is only in the bulk Reporting API.
