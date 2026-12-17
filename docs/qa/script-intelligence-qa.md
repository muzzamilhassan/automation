# Script Intelligence — QA

Spec: `docs/superpowers/specs/2026-12-16-script-intelligence-design.md` · branch `script-intelligence` (worktree) ·
evidence = test output, real job rows, or read-only probes, quoted below. "PASS" only with a run.

**What this feature is, in one line:** scripts judged and fixed section by section against a fixed rubric, styled
per template, packaged with honest metadata, and measured against real results.

## Phase 0 — baseline and probes (read-only; nothing in production changes)

| # | What we check | How we know it works | Result |
|---|---|---|---|
| Z1 | The baseline reads saved scripts without writing anything | `scripts/script-quality-baseline.mjs` reads Neon inside `sql.begin('READ ONLY', …)`; critic calls use an injected no-op usage writer (no `usage_events` rows) | see baseline report |
| Z2 | Lint runs on the last 20 long-video scripts and lists issues with quotes | baseline JSON `docs[].lint.issues` | see baseline report |
| Z3 | The critic scores the same 20 scripts; scores are reproducible enough to gate on | 5 scripts scored 3 times; per-dimension spread reported | see baseline report |
| Z4 | Which analytics metrics the API really returns | `scripts/analytics-probe.mjs <slug>`, 9 query shapes, raw HTTP status recorded | see baseline report |
| Z5 | Current LLM usage per job is measured, not guessed | `usage_events` script-gen rows over 14 days (read-only) | see baseline report |

## Lint (L) — `lib/script-lint.mjs`

| # | WHEN … THE SYSTEM SHALL … | Type | Evidence |
|---|---|---|---|
| L1 | a script is linted → list every issue with code, severity, section and excerpt; never count `[F#]` markers as text | automated | `tests/script-lint.test.mjs` (21 tests) |
| L1a | stock AI phrases (≈45) and a template's own banned phrases → block; softer tics → note | automated | "ai_phrase", "ai_tic" |
| L1b | greeting / "in this video" / definition opening, CTA in the hook, 2+ CTAs, "studies show" with no fact marker, invented first-person memories, two near-identical chapters, a 5-gram in 3 sections → block | automated | named tests |
| L1c | Imagine/Picture openings → block only when the style sets `allow_imagine:false`, else note | automated | "imagine_open" |
| L1d | saved text without fact markers (`factMarkers:false`) → "studies show" is a note, not a block | automated | "factMarkers:false" |
| L2 | a block issue remains after refine → hold (enforce) / below_bar (shadow) | automated | `tests/script-critic.test.mjs` "decide" |

## Critic (C) — `lib/script-critic.mjs`

| # | WHEN … THE SYSTEM SHALL … | Type | Evidence |
|---|---|---|---|
| C1 | a script is judged → 10 integer scores 1–5; the overall is computed in code from fixed weights, never taken from the model | automated | "parse: a valid reply…", "weights…" |
| C2 | a weak-section item quotes text that is not in that section, names an unknown section or dimension → drop it | automated | "C2: …" |
| C7 | the reply is unusable → one retry, then `ok:false`; a thrown provider error never escapes | automated | "C7: …" |
| C-dec | §9.4 decision table: pass / below_bar (shadow) / hold (enforce) / critic_unavailable | automated | "decide (§9.4)…" |

## Known limits (honest)

- The critic is an LLM judge, not an audience. Its thresholds are guesses until calibrated (spec §19.5).
- Saved scripts have no fact markers, so the baseline can't tell a sourced "studies show" from an unsourced one.
- The baseline covers the long-video lane only: the scripted-Shorts lane has not published on the 4 live channels
  since 2026-10-24; today's Shorts are clips cut from the long videos.
