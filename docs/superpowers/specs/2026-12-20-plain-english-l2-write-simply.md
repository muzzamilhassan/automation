# L2 — Plain English: write simply, warn only (spec, EARS)

*Calibration: [2026-12-20-plain-english-l1-calibration.md](../../audits/2026-12-20-plain-english-l1-calibration.md) ·
Research: [2026-12-20-templates-niche-and-plain-english.md](../../research/2026-12-20-templates-niche-and-plain-english.md) ·
QA: [plain-english-l2-qa.md](../../qa/plain-english-l2-qa.md).*

**Owner decisions:**
- 20 Dec: target B1; plain English first.
- 20 Dec: "start L2 with Investor's Compass".

**What L2 is:**
- **For one channel (Investor's Compass):** the script writer gets plain-English (B1) rules and a short list of key
  terms to explain once.
- **For that channel:** an English report (known words, words above B1, sentence lengths, hard words) is stored
  with each script, as a **warning only**. It never stops, changes or delays a script. Every documentary also
  prints a one-line English summary in its run log; nothing else changes for the other channels.

**Why a channel switch and not a template switch:** Investor's Compass shares its template (`editorial-deck-dark`)
with Debt-Free Doctrine. A template switch would change both channels. So the switch and the key terms live in the
**channel kit**, the same way the audience does. The owner sets them in the panel (Manage → Audience) in the browser.

## Requirements (EARS)

| ID | Requirement |
|---|---|
| E1 | The channel kit SHALL accept two new owner-set fields:<br>• `plainEnglish`: `'B1'`, or empty for off;<br>• `glossary`: up to 8 items, each `{ term, plain }` — a term of 1–3 words (≤ 30 characters) and a simple explanation of 3–20 words (≤ 140 characters).<br>Anything else SHALL be refused with a clear message. |
| E2 | `registryToKit` SHALL carry both fields only when the kit declares them (declared-only, like `audience`). `resolveStyle` SHALL set `style.plain_english = { level: 'B1', glossary }` only when the kit says `plainEnglish: 'B1'`. **No template field changes.** |
| E3 | WHEN `style.plain_english` is set, `styleBlock` SHALL add the plain-English rules and the key-term list to the writer's instructions, and SHALL cap the sentence rule at about 13 words on average and never more than 20. WHEN it is not set, the writer's instructions SHALL be byte-for-byte what they are today. |
| E4 | The plain-English rules SHALL tell the writer to keep every number exactly as it is in the FACTS (at most one number per sentence) and SHALL NOT ask for rounded numbers, because `claim-check` requires numbers to match their source. |
| E5 | For every generated documentary, the lane SHALL measure the intro, chapters and outro with the L1 checker (glossary terms count as known) and print a one-line summary in the run log. **Only for a channel with the switch on**, it SHALL store `full_render_input.plain_english = { version, level, mode: 'warn', metrics, warnings, top_off_list }`. Every other channel's stored record stays byte-for-byte as before. *(Narrowed 20 Dec before shipping: existing tests pin the exact stored record, the house rule is "absent = unchanged", and the owner asked for Investor's Compass only. Other channels can be re-measured read-only with the L1 tool.)*<br>`warnings` lists each limit crossed: known words < 93%, content words above B1 > 13%, mean sentence > 18, sentences over 20 words > 31%, abbreviations > 3, glossary > 8. These are the L1 calibration limits. |
| E6 | The measurement SHALL never stop, change or delay a script. Any error inside it SHALL be stored as `{ error }` and the run SHALL continue exactly as before. |
| E7 | The Audience drawer SHALL show a "Write in plain English (B1)" switch and a "Key terms" box (one per line: `term — simple meaning`), saved with the audience through the existing one-key kit save (Neon kit + only this entry in the engine file + an audit row). Owner only; staff see it read-only. |
| E8 | Unit tests SHALL cover E1–E6, including the byte-identical prompt when the switch is off and a measurement failure that does not break the save. |
| E9 | The switch SHALL be set for Investor's Compass **only through the panel in the browser**, after a panel deploy that the owner approves. No other channel is switched on in L2. |
