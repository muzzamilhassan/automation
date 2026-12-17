# Script Intelligence — QA

Spec: `docs/superpowers/specs/2026-12-16-script-intelligence-design.md` · rollout: `docs/superpowers/plans/2026-12-17-script-intelligence-rollout.md` ·
branch `script-intelligence` (not merged). "PASS" only with a run quoted.

**What this feature is, in one line:** scripts judged and fixed section by section against a fixed rubric, styled
per template, packaged with honest metadata, researched from real viewer evidence, and measured against real results.

**CI parity (Linux, LF checkout):** `main` fails 16 tests before this work (run 49850820629). The branch fails the
same 16 and no other (runs 50078297640, 50078814209, after the fix in 4th commit). Locally on Windows, 6 more
source-reading tests fail on CRLF checkouts in both trees; not related to this work.

## Phase 0 — baseline and probes (read-only)

| # | What we check | How we know it works | Result |
|---|---|---|---|
| Z1 | The baseline writes nothing | Neon read inside `sql.begin('READ ONLY')`; critic calls use a no-op usage writer | PASS (code; no write path exists) |
| Z2 | Lint on the last 20 long-video scripts, with quotes | `scripts/script-quality-baseline.mjs --no-critic` | PASS — see `docs/audits/2026-12-17-script-quality-baseline.md` |
| Z3 | Critic scores the same 20; repeat spread measured on 5 | `--repeat 3 --repeat-n 5` | PARTIAL — 9 of 20 scored (overall mean 2.26, range 1.51–3.04); stability NOT measured: both free tiers rate-limited (Groq 8k tokens/min, Gemini 429) |
| Z4 | Which Analytics metrics really return | `scripts/analytics-probe.mjs` (Quote Quarry token) | PASS — 7 of 9 query shapes OK; impressions + CTR refused (HTTP 400) in 5 shapes |
| Z5 | Current LLM usage measured | `usage_events` script-gen, 14 days | PASS — 49 jobs, 360 calls, 693,404 tokens; median 2 calls/job, max 50; 21 jobs had a failed call |

## Lint (L) — `lib/script-lint.mjs`

| # | WHEN … THE SYSTEM SHALL … | Type | Evidence |
|---|---|---|---|
| L1 | a script is linted → every issue with code, severity, section, excerpt; `[F#]` never counted | automated | PASS `tests/script-lint.test.mjs` (21) |
| L1a–d | AI phrases/template bans block; tics note; hook/CTA/authority/memory/overlap/5-gram rules; Imagine block only with `allow_imagine:false`; saved text (`factMarkers:false`) → authority is a note | automated | PASS same file |
| L2 | a block remains after refine → hold (enforce) / below_bar (shadow) | automated | PASS `tests/script-critic.test.mjs` "decide" |

## Critic and refine (C) — `lib/script-critic.mjs`, `lib/script-refine.mjs`, `lib/script-pipeline.mjs`

| # | WHEN … THE SYSTEM SHALL … | Type | Evidence |
|---|---|---|---|
| C1 | judged → 10 integer scores; overall computed in code | automated | PASS `tests/script-critic.test.mjs` |
| C2 | a weak-section quote not in its section → dropped | automated | PASS same |
| C3 | below the bar → rewrite only those sections (≤4); others byte-identical | automated | PASS `tests/script-refine.test.mjs` "splice", "parse" |
| C4 | a rewrite adds a number, mid-sentence name, quote or lint block → that section reverts | automated | PASS same "C4" |
| C5 | shadow → the original words publish | automated | PASS same "C5" |
| C6 | enforce + still below the bar → hold; never auto-approved | automated | PASS same "enforce"; `tests/auto-approve.test.mjs` "C6" |
| C7 | critic unusable → one retry, then pass with `critic_unavailable` | automated | PASS both files |
| C8 | critic prefers a different provider than the writer | — | NOT BUILT (open item) |
| O1 | an LLM call hangs → aborted (default 240 s), `timeout`, next provider | automated | PASS `tests/ai-adapter-options.test.mjs` |
| O2 | ≤ 7 extra calls per doc review | automated | PASS `tests/script-refine.test.mjs` "O2" |

## Style (T, K) — `lib/script-styles.mjs`, `studio/lib/script-style-schema.mjs`

| # | WHEN … THE SYSTEM SHALL … | Type | Evidence |
|---|---|---|---|
| K1 | no `script_style` (every template today) → prompt byte-identical | automated | PASS `tests/script-styles.test.mjs` "K1"; existing pins in `doc-template`, `brain-wiring`, `storybook-flow` green on CI |
| K5 | every current registry entry still validates | automated | PASS "K5"; `tests/template-registry.test.mjs` |
| T1 | preset ◄ template ◄ kit | automated | PASS "T1" |
| T2 | language other than `en` → rejected | automated | PASS "schema" |
| T3 | `allow_imagine:false` → the writer is told; lint blocks the opening | automated | PASS "applyDocStyle", lint "imagine_open" |
| T4 | the drafts approve route refuses an invalid `script_style`/`quality` (422) before committing | automated | PASS "drafts approve route" (source pin) |

## Packaging (P) — `lib/packaging.mjs`

| # | WHEN … THE SYSTEM SHALL … | Type | Evidence |
|---|---|---|---|
| P1 | 3–5 typed titles; bait shapes and words the episode does not say are dropped | automated | PASS `tests/packaging.test.mjs` |
| P2 | no number in a title/thumbnail the script does not say | automated | PASS same |
| P3 | resources only from saved sources | automated | PASS same |
| P4 | keyword provenance from a closed list; never a volume | automated | PASS same |
| P5 | tags ≤ 500 chars and on-topic; hashtags ≤ 5 | automated | PASS same |
| P6 | `on` replaces the title before the duplicate gate; `shadow` only stores | automated | PASS "wiring" |

## Research (R) — `lib/research-brief.mjs`

| # | WHEN … THE SYSTEM SHALL … | Type | Evidence |
|---|---|---|---|
| R1 | observed ⇔ real evidence ids, else hypothesis | automated | PASS `tests/research-brief.test.mjs` |
| R2 | numbers not in the evidence are removed | automated | PASS same |
| R3 | search calls capped and counted | automated | PARTIAL — capped at 2 per brief; not yet in the quota ledger |
| R4 | any failure → no brief, lane unchanged | automated | PASS same |
| R5 | official APIs only; comments kept as text, never author names | automated | PASS same "fetchEvidence" |

## Analytics (A) — `lib/performance.mjs`

| # | WHEN … THE SYSTEM SHALL … | Type | Evidence |
|---|---|---|---|
| A1 | per-video metrics stored with `as_of`, `age_days` | automated + live dry run | PASS `tests/performance.test.mjs`; live read-only run: 50 videos, 50 aged, 10 with traffic, 5 with 100-point retention |
| A2 | a refused metric is recorded, never estimated | automated | PASS same |
| A3 | same-age comparison with n and spread; "not enough data" under 5 | automated | PASS same |
| A4 | observed type order only when every group has n ≥ 5 | automated | PASS same |

## Known limits (honest)

- The critic is an LLM judge, not an audience. Thresholds stay guesses until calibrated against the owner (rollout, Phase 7).
- Saved scripts have no fact markers, so a sourced "studies show" can't be told from an unsourced one after save.
- Refine's no-new-claims check misses a new name at the very start of a sentence.
- The scripted-Shorts lane got none of this: it has not published on the 4 live channels since 2026-10-24.
