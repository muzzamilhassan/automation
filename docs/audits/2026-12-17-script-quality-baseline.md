# Script quality baseline — before any change (Phase 0)

*2026-12-17 · read-only · tools: `scripts/script-quality-baseline.mjs`, `scripts/analytics-probe.mjs` ·
spec: `docs/superpowers/specs/2026-12-16-script-intelligence-design.md` §19.3*

**What was measured:** the 20 newest approved or published long-video scripts in Neon `scripts`
(2026-11-25 → 2026-12-17; 5 channels). All 20 got the lint (no LLM). 9 also got the rubric critic before both free
LLM tiers rate-limited the run (details at the end). Nothing was written anywhere: Neon was read in a `READ ONLY`
transaction, and critic calls used a no-op usage writer.

## 1. What the lint found in all 20 scripts (deterministic, no judgement involved)

| Finding | Scripts | Total | Examples (verbatim) |
|---|---|---|---|
| Intro or chapter opens with "Imagine" / "Picture" | **20 / 20** | 125 (≈ 6 per script) | "Imagine you're watching a trader's screen as the market ticks…", "Picture a conference room in the seventies…" |
| Chapters with almost no short lines (< 15% of sentences ≤ 6 words) | **20 / 20** | 115 chapters | average short-line share is 4%; STORYTELLER_RULES asks for short lines that "land the point" |
| 3 or more chapters open with the same word | 16 / 20 | 31 | "5 chapters open with 'imagine'" |
| Sentence over 30 words | 11 / 20 | 29 (+2 over 40) | "The tension builds as she feels small against the vastness, but the pa…" |
| Stock AI phrases (blocked) | 9 / 20 | 11 | "Stay tuned", "unlocks another layer", "navigates the world" |
| Softer AI tics | 10 / 20 | 33 | "hums with", "bustling", "mastery" |
| Mood-scene openings | 7 / 20 | 9 | "Before dawn, a modest office in a downtown building hums with the glow…" |
| "Studies show / Research shows" | 7 / 20 | 7 | "Studies show that people who practice mindful distance reduce the stress spike…" — the saved text has no fact markers, so whether a fact backed it can't be told after save |
| Narrating the structure | 1+ | 2 | "The tension builds as…", "The tension peaks as…" |

Average script: 981 words, 17.0 words per sentence (90th percentile 25), 3.2 questions, 1 CTA sentence.

**Reading:** the prompt asks for spoken rhythm and concrete openings, and the scripts don't follow it. The cause is
partly the prompt itself. `STORYTELLER_RULES` and the fact rules both say *"A made-up scene starts with 'Imagine'"*,
and the model has turned that into the default way to open every chapter.

## 2. What the critic said (9 scripts, 10 dimensions, 1–5)

| Dimension | Mean | Distribution 1/2/3/4/5 |
|---|---|---|
| hook | **1.89** | 2 / 6 / 1 / 0 / 0 |
| repetition | **1.56** | 4 / 5 / 0 / 0 / 0 |
| human_tone | 2.11 | 3 / 3 / 2 / 1 / 0 |
| voice_fit | 2.11 | 0 / 8 / 1 / 0 / 0 |
| retention | 2.22 | 0 / 7 / 2 / 0 / 0 |
| accuracy (overstatement, not truth) | 2.33 | 0 / 6 / 3 / 0 / 0 |
| transitions | 2.33 | 1 / 4 / 4 / 0 / 0 |
| storytelling | 2.67 | 1 / 3 / 3 / 2 / 0 |
| audience_value | 2.67 | 0 / 4 / 4 / 1 / 0 |
| ending | 3.11 | 0 / 1 / 6 / 2 / 0 |

Overall (weighted, computed in code): **mean 2.26, range 1.51–3.04**. Under the starting thresholds
(overall ≥ 3.6, accuracy ≥ 4, hook ≥ 3, human tone ≥ 3) all 9 would be `below_bar`. That is why enforce
must wait for calibration: the bar has to come from the owner's judgement, not from these guesses.

Weak sections the critic quoted (each quote checked to exist in its section; 4 of 53 items were dropped for quotes that did not):
- yt-bot, intro, hook 2: "Imagine a single server rack in an AI‑focused data center pulling the power of a small tow…" — *opens with an overused hypothetical instead of the stakes.*
- Quote Quarry, intro, hook 1: "Imagine a night where a whispered confession shatters five years of devotion." — *a clichéd mood scene, not a concrete question.*
- yt-bot, ch2, accuracy 1: "He also highlighted that AI companies will face diminishing returns in model improvements…" — *a definite prediction with no uncertainty.*
- Debt-Free Doctrine, ch2, accuracy 2: "Research shows that visual signals convey emotions like relaxation or aggression…" — *a sweeping claim.*
- Money Rulebook, ch1, human_tone 2: "Imagine sitting down late on a Sunday evening with a plain blank ledger." — *feels scripted.*

What it said works: clear overall arcs ("follows capital from OpenAI's spending to broader economic impact"), and
endings are the strongest dimension (3.11).

Which model scored: Groq gpt-oss-120b 6, Gemini 3. Groq also wrote most of these scripts, so those 6 may be
generous (a model judging its own family). No conclusion here depends on the difference.

## 3. Not measured (honest)

- **Critic stability** (same script scored 3 times): not measured. The repeat calls hit rate limits. It is
  needed before enforce, and it is cheap to measure on a quiet day: 5 scripts × 2 calls.
- 11 of the 20 scripts got no critic score (rate limits), so the per-channel numbers above are n = 1–2 each:
  no channel comparison should be drawn from them.

## 4. Other facts measured on the way (read-only)

| Fact | Evidence |
|---|---|
| Production's script-writing chain only ever reaches **Gemini and Groq**. Cerebras and Mistral have no `usage_events` rows in 30 days (never called). With the local `.env` keys both answer HTTP 402 ("Payment required…", "You need a subscription…") | `usage_events` 30 days: gemini 44 ok / 43 failed, groq 431 ok / 87 failed |
| **Groq's free tier on this key: 100 requests/day, 8,000 tokens/minute** for gpt-oss-120b. One critic prompt is ~4,000 tokens, so two critic calls in a minute use the whole minute | Groq response headers, 2026-12-17 |
| Gemini answers 503 (overloaded) or 429 ("exceeded your current quota") often. In the first baseline run one Gemini call never returned at all: the old adapter had no timeout. The new one aborts at 120–240 s | baseline logs; `tests/ai-adapter-options.test.mjs` |
| Today's Shorts on the 4 live channels are 21–24 s clips of the long videos. The scripted-Shorts lane has not published there since 2026-10-24 | YouTube Data API, last 8 uploads per channel |
| Clip titles' numbers come from the source script (checked: "$1,300", "22 percent", "$3,200", "$150" all in the 2026-11-25 DFD script) | Neon `scripts`, read-only |
| YouTube Analytics returns per-video watch time, average view %, likes, shares, subscribers, traffic sources and 100-point retention curves. **Impressions and CTR are refused** (HTTP 400 "query not supported", 5 query shapes, Quote Quarry token) | `scripts/analytics-probe.mjs` |
| LLM usage, 14 days: 49–50 jobs, 360–404 script-gen calls, 693k–841k tokens; median 2 calls per job, max 50; 21–23 jobs had at least one failed call | `usage_events` |

## 5. What this means for the rollout

1. **The biggest, cheapest win is the prompt, not the critic.** Banning "Imagine"/mood openings and asking for
   short lines (`script_style` with `allow_imagine: false`) addresses the two findings that hit 20 of 20 scripts,
   at zero extra calls. Do Phase 3 first, channel by channel.
2. **Run the critic in shadow only where the quota allows.** With 100 Groq requests a day and ~2 critic calls a
   minute, the critic should run on long videos only (one per channel per week), with at most 7 calls each, and
   prefer Gemini when it answers. Shorts are clips and need none.
3. **Two working providers is thin.** Adding a working third provider for `script-gen` (the routing panel already
   supports it) would protect daily production more than anything in this upgrade. It is the owner's call (paid keys).
