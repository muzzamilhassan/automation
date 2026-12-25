# M3 — Story Plan + Hook Intelligence, shadow (spec, EARS)

*Plan: [script-to-visual-storytelling-engine.md](../../research/script-to-visual-storytelling-engine.md) §1 (row "Story
Plan"), §6.1–6.8, §7.2, §10.1, §11.2, §13.1–13.2, §16, §18 row M3 · Builds on: [M1 storyboard](2026-12-23-m1-storyboard-envelope.md)
(`PURPOSES`, `VISUAL_KINDS`), [M2 visual QC](2026-12-23-m2-visual-qc-shadow.md) (the shadow pattern), Script
Intelligence phases 0–6 (`full_render_input` records) · QA: [m3-story-plan-shadow-qa.md](../../qa/m3-story-plan-shadow-qa.md).*

**What this is:** after a documentary script is written and checked, one model call designs **4 hook ideas** for the
episode. Each idea is one thought said three ways at once: the words the narrator says, the picture on screen and the
few words printed on screen — plus the promise the video makes, where the answer comes (a sourced fact in an early
chapter), a title angle and thumbnail words. The same call plans the chapters as beats (question → answer) with what
each beat should show. Code then checks every idea (facts, honesty, payoff, can the template draw it, length, title
match, freshness). A second, small call — from another model where one is available — ranks the ideas that passed.
Code picks one. **Everything is only written down** with the script for review. The words, title, thumbnail and video
are exactly what they would be without it. M4 (a later step, not this one) lets the writer use the chosen hook.

## Words used
- **Story plan:** the stored record (`scripts.full_render_input.story_plan`, §13.2): the concepts, their gate results,
  the judge's ranking, the chosen concept, the beats, the calls made and the time taken.
- **Concept (HookConcept, §13.1):** `{ id, technique, audio, visual: { kind, fallback_kind, scene_type, subject,
  must_show, motion }, onscreen_text: { text, at_word }, promise, payoff: { fact_ids, chapter }, title_angle,
  thumb_text, fact_ids }`.
- **Technique:** one of the §6.7 catalogue: `contradiction`, `mystery`, `unexpected_fact`, `relatable`,
  `transformation`, `question`, `story`, `emotion` (M1's `hook_*` purposes, without the prefix).
- **Fact id:** `F<n>`, the number of a sentence in the episode's fact pack — the same `[F<n>]` markers the writer uses.
- **Grammar:** what the template can draw for a hook — its scene types and visual kinds (§10.1). No template has a
  `visual_grammar` block yet (M6), so the code derives it from the doc look (table below).
- **Beat:** `{ chapter, purpose, question, must_show, kind_hint, fact_ids }` (§7.2 visual intent). Chapter 0 = the hook.
- **Busy / tight:** what the usage ledger (`usage_events`, written by `routeAndCall` for every attempt) says right now:
  busy = other runs are being refused (failed script calls in the last 2 minutes); tight = the day's free calls are
  running low (Groq calls today) or the ledger cannot be read.

| Doc look (`story_structure.doc_render`) | Family | Hook scene types | Visual kinds |
|---|---|---|---|
| `diagram` (editorial deck: yt-bot, DFD, IC) | `editorial-deck` | `HOOK_TYPES` of `lib/editorial-plan.mjs` | `diagram`, `data_viz`, `text_card` |
| `storybook` (MR, QQ) | `storybook` | `hero`, then the template's `doc_layouts` (default `split`) | `stock_video` (only with `background: broll`), `stock_photo`, `text_card` |
| none (older engine look) | `engine` | `title` | `stock_video`, `stock_photo`, `text_card` |

A template's own `visual_grammar.hook.scene_types` / `visual_grammar.asset_kinds` lists, when present (M6), replace
the derived ones. `authentic_capture` is never feasible on its own in M3 (no capture library exists): a concept that
asks for it passes G4 only through a `fallback_kind` the template has (`feasible: 'fallback'`). `ai_*` kinds never
pass (§7.4: generated imagery is never evidence; no template allows AI images).

## Requirements (EARS)

| ID | Requirement |
|---|---|
| SP1 | The switch SHALL be per channel: the kit key `hookConcepts` (`'off'` \| `'shadow'` \| `'on'`), carried by `registryToKit` only when it is `'shadow'` or `'on'`. WHEN the kit has no value, the template's `visual_grammar.hook.concepts` SHALL be read (no template sets it today). Anything else = `'off'`. |
| SP2 | WHILE the mode is `'off'` (every channel by default), the lane SHALL make no call, write no log line and add no key: the stored record SHALL be byte-for-byte as before (no `story_plan`). |
| SP3 | WHEN the mode is `'on'`, the step SHALL run exactly as `'shadow'` (M4 is not built), store `requested_mode: 'on'` and say "on requested — runs as shadow" in its log line. |
| SP4 | WHEN the env `STORY_PLAN=off`, the step SHALL not run for any channel and SHALL log one line `[story-plan] off (STORY_PLAN=off)`. |
| SP5 | The step SHALL run only in the documentary lane's generate-only (review) run, after the plain-English step and before the save, inside a `try` that cannot stop the run. The resume run (renders the approved script, zero generation calls) and the direct path (no review save) SHALL never call it. |
| SP6 | With the mode `'shadow'` and the model mocked, the script object (title, intro, chapters with every extra, outro), the writer prompt, the packaging record and every other stored key SHALL be byte-identical to the same run with the mode `'off'`; the only difference SHALL be the added `story_plan` key. |
| SP7 | H1 SHALL be ONE call through `routeAndCall('script-gen', …)` (so routing, keys, the usage ledger and logging apply), with no outage waits. The prompt SHALL give the topic, the channel (label, niche, audience), the audience brief's real viewer questions / angle / hook candidates when there is a brief, the fact pack as `[F<n>]` sentences, the grammar, the chapter count, the hook word limit, and the channel's last techniques; it SHALL ask for 4 concepts with 4 different techniques from the catalogue and a beat plan, JSON only. |
| SP8 | The reply SHALL be parsed in code. A reply that is not JSON, or has no usable concept, SHALL end the step with `status: 'failed'` (stored, logged) and no repair. Concepts with missing fields or an unknown technique SHALL be kept in the record as `valid: false` with the reason and SHALL never pass. At most 4 concepts and `chapters × 3` beats are kept; strings are cut to fixed lengths. |
| SP9 | G1 grounded: every sentence of the audio, the on-screen text, the thumbnail text and the title angle SHALL pass `checkSentence` against the fact pack (numbers and names; the on-screen text, thumbnail and title as titles), and every fact id the concept names SHALL exist in the pack. |
| SP10 | G2 honest: every content word of the on-screen text SHALL be in the audio or the title angle; no text of the concept SHALL match the packaging bait wording; the audio SHALL NOT open on "Imagine…"/"Picture…"/"Suppose…", a greeting, "in this video" or the channel name, nor tell a first-person anecdote ("I once…", "when I was…"); the absolute words "never", "always", "secret", "they don't want you to know" SHALL appear only when a fact of the pack says them. |
| SP11 | G3 payoff: `payoff.fact_ids` SHALL be non-empty and exist in the pack; `payoff.chapter` SHALL be a whole number from 1 to min(3, chapters); and a beat of that chapter SHALL carry every payoff fact id. |
| SP12 | G4 feasible: `visual.scene_type` SHALL be one of the grammar's hook scene types; `visual.kind` in the grammar's kinds = `true`; otherwise (including `authentic_capture`) a `fallback_kind` in the grammar's kinds = `'fallback'`; otherwise `false`. An `ai_*` kind SHALL be `false`. |
| SP13 | G5 fits: the audio SHALL have 8 to `max_words` words (the template's timed hook `maxWords`, else 75); the on-screen text at most 5 words; the thumbnail text at most 4 words; the on-screen `at_word` SHALL be a word of the audio when given. |
| SP14 | G6 coherent: one content word of the promise (light stemming) SHALL appear in both the title angle and the audio, and every content word of the thumbnail text SHALL appear in the audio or the title angle. |
| SP15 | G7 fresh: the title angle SHALL NOT share ≥ 60% of its words (Jaccard) with one of the channel's last 10 titles, nor the audio's first sentence with one of its last 10 hooks; a concept SHALL NOT repeat another concept's technique; and its technique SHALL differ from the techniques of the channel's last 2 stored plans — UNLESS no other concept passes every gate, in which case this one rule is waived (and the waiver is recorded). |
| SP16 | The gates SHALL be pure code (no model, no network) and SHALL take < 50 ms for 4 concepts. Each concept SHALL store `gates: { grounded, honest, payoff, feasible, fits, coherent, fresh }` (`true` / `false` / `'fallback'`), `pass` and `reasons` (one plain message per failure, naming the gate). |
| SP17 | Repair: WHEN no valid concept passes every gate, AND the day is not tight, AND ≥ 30 s of the budget is left, the step SHALL make ONE repair call with the gate messages and re-check the new concepts. Otherwise, or when the repair also has no passing concept, the plan SHALL be stored with `chosen: null` and the reason ("no concept passed the gates — the writer keeps today's hook"). |
| SP18 | H3 judge: WHEN ≥ 2 concepts pass, ONE call SHALL rank them, trying first a provider other than the one that answered H1 (the same provider only as the last resort). The concepts SHALL be shown in a fixed shuffled order (seeded by their text), the judge SHALL quote the line it judges and answer yes/no for clear, curious, credible, relevant to the title and "the picture shows the same question" — never a 1–10 score. WHEN fewer than 2 pass, the judge SHALL be skipped as "not needed". |
| SP19 | The judge's reply SHALL be parsed in code: unknown or failed concepts are dropped from the ranking, missing passing concepts are appended in their order; a reply that is not JSON or ranks nothing SHALL be stored as `judge: { status: 'not_run', reason }` and SHALL never count as a ranking. A quote that is not in the concept's audio SHALL be stored as `quote_ok: false`. The judge SHALL never rescue a concept that failed a gate. |
| SP20 | H4 chooser (code): the best-ranked concept that passed every gate; WHEN there is no ranking or ranks tie, the technique used least in the channel's last 5 stored plans, then the concept's order. Same input → same choice. `chosen_reason` SHALL say which rule decided. |
| SP21 | Budget: the whole step SHALL finish within `STORY_PLAN_BUDGET_MS` (default 120 000 — the 23 Dec real check saw Gemini take over 90 s on one plan prompt) AND within the time left in the generate-only child (`STORY_PLAN_CHILD_LIMIT_MS`, default 900 000 = the pipeline's 15-minute limit for this child, minus the process's uptime, minus a 120 s margin for the save). WHEN less than 20 s is left at the start, the step SHALL be skipped ("not enough time left"). Each call SHALL get the time left as its timeout, and each provider attempt inside it at most `STORY_PLAN_CALL_TIMEOUT_MS` (default 75 000), so a slow first provider still leaves the fallback a turn. WHEN the budget runs out mid-step, the step SHALL stop waiting and store what it has (`status: 'timeout'`). |
| SP22 | Pressure: WHEN the ledger says busy (≥ `STORY_PLAN_BUSY_FAILS`, default 3, failed script-gen attempts by any channel in the last 2 minutes) the step SHALL be skipped ("providers busy — left for the writers"). WHEN tight (≥ `STORY_PLAN_GROQ_SOFT_CAP`, default 70, Groq script-gen calls today; or the ledger is unreadable; or H1 itself met a 429/5xx) the repair SHALL be skipped AND no call of the step SHALL use Groq (its routes leave Groq out; Gemini and the other providers stay). The ledger read SHALL be read-only and stop after 3 s. |
| SP23 | The step SHALL never throw. WHEN it runs it SHALL log exactly ONE summary line: `[story-plan] shadow: <n> concepts, <p>/<n> pass gates (<top failure reasons>); judge <provider> <ranking> \| skipped (<why>); chosen <id> (<technique>) \| none; <calls> call(s), <s> s` or `[story-plan] skipped: <why>`. A skip after the switch said shadow (no time left, providers busy, an error) SHALL still be stored as a small `status: 'skipped'` record, so the report shows how often the step could not run. |
| SP24 | Storage: `saveGeneratedScript` SHALL accept `storyPlan` and store it as `full_render_input.story_plan` only when given (absent = no key). Approving a script changes only its status, so the key SHALL survive approval; the resume SHALL read it with the rest of the stored input and the chapters it renders SHALL be unchanged by it; the resume SHALL write it to `demos/deepdive-<slug>/story-plan.json` (beside `storyboard.json`) before the render, and a failed write changes nothing. No new table, no migration. |
| SP25 | The record SHALL be §13.2's shape: `{ version: 1, mode: 'shadow', requested_mode, status: 'ok' \| 'no_pass' \| 'failed' \| 'timeout' \| 'skipped', reason, family, concepts, judge, chosen, chosen_technique, chosen_reason, beats, calls: { plan, judge, repair }, providers, inputs: { facts, brief, recent_techniques }, ms, budget_ms, created_at }`, under 24 KB. |
| SP26 | The weekly report SHALL add a "Story plans (shadow)" section from the stored records of the last 7 days: per channel, each episode (title, day), chosen technique, concepts passing / concepts, the gate failure reasons, the judge's rank for the chosen concept (or "judge skipped"), and a total line: plans stored (all time), plans this week, gate pass rate (passing concepts / concepts), plans with a choice. Report only: read-only query, nothing else in the report changes; with no plans the section says so. |
| SP27 | A rating aid `scripts/story-plan-rate.mjs` SHALL print the stored concept sets (newest first, `--limit`, default 20) as plain text for rating, or serve them on a local page (127.0.0.1 only) that saves the owner's answers to a local JSON file the moment they are clicked: per concept "would you keep watching?" 1–5 and "honest?" yes/no, and per set the best concept. It reads Neon read-only (or a `--file` export) and writes nothing to the database. |
| SP28 | The tests SHALL cover SP1–SP27 with a stubbed model call; no test makes a real model call. |

## Cost and time (per documentary episode, with shadow on)

| | Calls | When | Time |
|---|---|---|---|
| H1 plan | 1 | always (Gemini first in the baseline chain; Groq is the fallback) | Groq ~5–15 s; Gemini 40–90+ s (23 Dec: one attempt > 90 s) — prompt ~3–6k tokens |
| H3 judge | 1 | only when ≥ 2 concepts pass; another provider first | ~3–10 s (~1.5k tokens) |
| Repair | 0–1 | only when 0 pass and the day is not tight | ~10–30 s |
| **Total** | **≤ 2 normally, 3 at most** | | **≤ 120 s hard budget** (each provider attempt ≤ 75 s) |

- The step runs in the **generate-only** child (pipeline limit 15 min; the 23 Dec IC run took 8.5 min), not in the
  render child whose 75-minute limit Quote Quarry already fills. The resume render makes zero new calls.
- It runs **after** the writer, review, packaging and plain-English calls, so it can never take a rate-limit window
  from the writer of the same run. It skips itself while other channels' calls are being refused (SP22), so it does
  not compete with them for the free tiers.
- Five channels × ~1–2 documentaries a week × ≤ 2 calls ≈ 10–20 calls a week. No paid call.

## Not in M3
- The writer opening with the chosen hook, the promise-kept check after writing, packaging coherence (G6 at
  packaging) and the planner building the hook window from `concept.visual` are **M4**.
- The brain `/dedupe` check on the hook text (G7) and the open-loop count (§6.4) are left to M4: in shadow nothing is
  published from the concepts.
- No panel change: the switch is a kit key in `yt-mcp/studio-channels.json` (the kit save merges unknown keys, so a
  panel save keeps it).

**25 Dec 2026, prompt only (SP7, SP17):** in the 24 Dec preview 3 of 4 concepts failed only SP11, because the one shared beat list was written for a single concept. The prompt now says the beats are shared, asks for 1–3 payoff facts per concept, and ends with a last check; the repair note names the missing facts and the beat. SP11 itself is unchanged and just as strict.

**25 Dec 2026, prompt only (SP14):** 5 of 8 preview concepts failed the key-word check. The prompt now asks for one key word written the same way in the audio, the title angle and the promise, and the repair note says so. SP14 itself is unchanged.
