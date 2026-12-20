# L1 — Plain English: measure first (spec, EARS)

*Research and plan:
[2026-12-20-templates-niche-and-plain-english.md](../../research/2026-12-20-templates-niche-and-plain-english.md) §5, §7
Track L.
Owner decisions, 20 Dec: target **B1** (not A1); plain English goes first.
QA: [plain-english-l1-qa.md](../../qa/plain-english-l1-qa.md).*

**What L1 is:**
- An offline checker that says how easy a script's English is.
- Run on published-style easy English (VOA Learning English) and on our own published scripts, so that the L2
  thresholds come from data rather than guesses.
- A measure of how fast our narration is spoken.

**Nothing in production changes.** No prompt, lint rule, template, workflow or database row is touched. L2 (writing
rules, warn-only) is a separate step that needs the owner's OK.

## Words used
- **Known word:** a word token that is any of:
  - a CEFR-J A1–B1 headword after simple lemmatising;
  - a number;
  - a name;
  - a term in the script's approved glossary (empty in L1).
- **Coverage:** known word tokens ÷ all word tokens. Research suggests about 95% coverage for listening comprehension.
- **Off-list word:** a word token that is not known, counted with one example sentence.
- **Content word:** not on the small function-word list (articles, pronouns, prepositions, auxiliaries, conjunctions).

## Requirements (EARS)

| ID | Requirement |
|---|---|
| P1 | The checker SHALL report, for any English text:<br>• word tokens<br>• coverage<br>• A1–A2 share of content words<br>• B2-and-above share of content words<br>• mean sentence length<br>• maximum sentence length<br>• share of sentences over 20 words<br>• off-list words, ranked by count, each with one example sentence |
| P2 | The checker SHALL map inflected forms to headwords with fixed rules and a fixed irregular-forms table (plurals, -ed, -ing, -er/-est, irregular verbs and nouns, contractions, possessives), with no new dependency. |
| P3 | WHEN a capitalised word (not all capitals) appears mid-sentence, the checker SHALL count it as a name. WHEN a capitalised word starts a sentence, it SHALL count as a name only if the same word also appears capitalised mid-sentence somewhere in the text. *(Changed 20 Dec before coding: counting every unlisted sentence-start word as a name would hide hard words such as "Valuation" at the start of a sentence. A real name that only ever starts sentences is counted as a hard word — the cautious direction.)* Words in all capitals (AI, GPU) SHALL be listed as abbreviations and count as known. |
| P4 | Numbers (digits, money and percentages, and number words such as three, million, billion — "billion" is B2 in CEFR-J but is a number) SHALL count as known. `[F#]` fact markers SHALL be removed first, the same way the script lint removes them. |
| P5 | The checker SHALL be a pure function (no network, no file or database I/O). Its word data SHALL be a committed JSON file derived from the CEFR-J Wordlist v1.6, with the citation its licence requires in `NOTICE.md` and in the data file header. |
| P6 | A command-line tool SHALL measure:<br>(a) our long-video scripts read from Neon, read-only;<br>(b) a list of VOA Learning English article URLs, fetched once and measured locally. **The article text SHALL NOT be stored in git.**<br>(c) narration speed from SRT files. |
| P7 | Narration speed SHALL be reported as words per minute in two ways: over speaking time (sum of cue durations) and over elapsed time (first cue start to last cue end). |
| P8 | The calibration report SHALL compare at least 20 VOA articles with at least 10 of our most recent published scripts, and propose warn and hold thresholds for L2 from those numbers. Any threshold not taken from the data SHALL be labelled as a design choice. |
| P9 | Unit tests SHALL cover lemmatising, coverage, names, numbers, sentence statistics and the fact-marker strip. |
| P10 | The tool SHALL NOT write to Neon, upload anything, or change any production file. |
