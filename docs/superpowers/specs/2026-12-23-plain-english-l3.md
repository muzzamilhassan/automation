# L3 — Plain English: rewrite the hard sentences (spec, EARS)

*Before: [L1 measure](2026-12-20-plain-english-l1-measure.md) · [L2 write simply](2026-12-20-plain-english-l2-write-simply.md) ·
QA: [plain-english-l3-qa.md](../../qa/plain-english-l3-qa.md).*

**Why:** the first real L2 script for Investor's Compass (23 Dec) still warned: known words 88.4% (limit 93%),
words above B1 18.4% (limit 13%). The writer rules alone are not enough. The hard words left were governance,
oversight, transparency, speculation, scammers, reinvest, diversified, disclose, exposure — and "app"/"apps", which
is not a hard word at all: it is missing from the CEFR-J list.

**What L3 is (two parts):**
1. A short, documented list of everyday words that CEFR-J does not have (it was made before smartphones were
   everywhere). They count as known. Words that are already on CEFR-J are never changed.
2. ONE rewrite pass, after the script is written and checked: only the sentences that hold a hard word go to the
   model, which swaps the hard words for simple ones or adds a short explanation. Code checks every rewritten
   sentence (no new numbers, names or quotes) and keeps the rewrite only if the English really got easier. Any
   failure keeps the original script. It is **off by default** and no channel is switched on by L3.

## Requirements (EARS)

| ID | Requirement |
|---|---|
| A1 | The checker SHALL treat a short, fixed list of everyday words that CEFR-J v1.6 lacks as known, each with a level and a written reason: `app` (A2), `smartphone` (A2), `subscribe` (B1). Word forms follow the normal rules ("apps", "subscribers"). |
| A2 | An allow-list word SHALL be added only when it is NOT on CEFR-J: the level of every CEFR-J word SHALL be exactly what it was before (pinned by a test). |
| A3 | WHEN a word ends in "-ers" AND no CEFR-J headword or allow-list word matches it, the checker SHALL try its "-er" form's base word ("subscribers" → "subscriber" → "subscribe"). Tried last, so A2 still holds for every CEFR-J word and its -s/-ed/-ing/-ly/-er/-ers forms (follow-up 23 Dec). |
| K1 | The channel kit SHALL accept `plainEnglishRewrite`: `'off'`, `'shadow'` or `'on'`, or empty to clear. Anything else SHALL be refused with a clear message. It SHALL be saveable through the existing one-key kit save (it joins `KIT_ONLY_KEYS`); the panel UI is not changed. |
| K2 | `registryToKit` SHALL carry `plainEnglishRewrite` only when the kit declares `'shadow'` or `'on'`. `resolveStyle` SHALL set `style.plain_english.rewrite` only when the kit has `plainEnglish: 'B1'` AND `plainEnglishRewrite` is `'shadow'` or `'on'`. Absent, empty or `'off'` = the style is exactly as before (deep-equal). |
| R1 | WHEN `style.plain_english.rewrite` is set AND the L2 report has no error AND it warns `known_words_low` or `hard_words_high`, the lane SHALL run one rewrite pass. Otherwise it SHALL make no model call. (Sentence-length warnings alone do not start it: swapping words does not fix them.) |
| R2 | The pass SHALL pick only sentences of the intro, chapter texts and outro that hold at least one word the checker calls hard (not known, not a glossary word). It SHALL never send titles, and SHALL skip a chapter's held line (the sentence holding its `key_line`, matched like `pickHeldLine`) so the on-screen line still matches. At most 40 sentences go in one pass (most hard words first). |
| R3 | The pass SHALL make exactly ONE call through `routeAndCall('script-gen', …)`, with no retry. The prompt SHALL list each sentence with its hard words and ask for everyday words or a short simple explanation, keep the glossary terms, keep every number, name and quote exactly, add no fact, and turn one sentence into at most two. |
| G1 | Each rewritten sentence SHALL be checked in code and SHALL keep its original words when: it is missing or empty; it is more than two sentences; it has fewer than half or more than twice-plus-six the original words; it adds a number, a big number word, a name or a quote (`noNewClaims`, the script reviewer's guard); it adds a counting word (two … ninety, half, twice, double, triple, quarter) the sentence did not have; or it drops a number the sentence had. |
| G2 | The whole rewrite SHALL be reverted (original words kept) WHEN no sentence passed G1, OR the known-word share does not go up, OR the above-B1 share goes up, OR the sentence count grows by more than max(2, 15%), OR the new report has a warning the original did not have. |
| G3 | ANY failure — no provider answered (e.g. Groq 429, Gemini 503), a reply that is not JSON, an error inside the pass — SHALL keep the original script and SHALL never stop, hold or fail the run. |
| M1 | `'shadow'`: the pass runs and its result is stored, but the ORIGINAL words publish. `'on'`: WHEN the rewrite is kept, the rewritten words are used for the intro, chapters and outro (titles and every other field unchanged), and the stored English report describes the published words. |
| M2 | For a channel with the rewrite mode set, `full_render_input.plain_english.rewrite` SHALL be stored: `{ version, mode, status: 'kept' \| 'reverted' \| 'failed' \| 'skipped', reason, calls, targets, changed, reverted: [{ id, reason }], before, after, changes: [{ at, before, after }] }`, where `before`/`after` = `{ coverage, aboveB1Share, sentences, warnings }`. |
| M3 | WHEN the pass made a call, the lane SHALL pause `QUALITY_COOLDOWN_MS` (default 60 s) like the review and packaging steps, so Groq's per-minute token window resets before the next call. |
| D1 | With `plainEnglishRewrite` absent (every channel today), the lane SHALL make no extra call and no pause, and the stored record SHALL be byte-for-byte as before (no `rewrite` key). No channel is switched on in L3. |
| T1 | Unit tests SHALL cover A1–A3, K1–K2, R1–R3, G1–G3, M1–M2 and D1 with a stubbed model call — no real model call in tests. |

## Cost of switching a channel to shadow

One extra `script-gen` call per documentary, only when the script warns (Investor's Compass warns today), plus one
60-second pause. The prompt holds only the hard sentences (≤ 40, typically ~1.5k tokens in, ~1.5k out) — under
Groq's 8,000-tokens-a-minute free tier. Nothing extra when the script already passes.

## Out of scope

Titles, thumbnails, descriptions and Shorts. Switching any channel on (an owner decision). Panel UI for the mode.
