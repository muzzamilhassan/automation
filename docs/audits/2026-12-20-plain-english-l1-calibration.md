# L1 plain-English calibration — how hard is our English, compared with VOA Learning English? (2026-12-20)

*Spec: [2026-12-20-plain-english-l1-measure.md](../superpowers/specs/2026-12-20-plain-english-l1-measure.md) ·
QA: [plain-english-l1-qa.md](../qa/plain-english-l1-qa.md) ·
Research: [2026-12-20-templates-niche-and-plain-english.md](../research/2026-12-20-templates-niche-and-plain-english.md) §5.
Owner decision, 20 Dec: target **B1**.*

**L1 is measure-only.** No prompt, lint rule, template, workflow or database row was changed. The database was read
through a read-only session.

---

## 1. Summary

| | Known words (A1–B1 + numbers, names, abbreviations) | Content words above B1 | Words per sentence | Sentences over 20 words |
|---|---|---|---|---|
| **VOA Learning English**, 30 articles (median) | **95.8%** | **9.9%** | 15.3 | 21.7% |
| **Our last 10 published scripts** (median) | **85.5%** | **25.4%** | 16.5 | 20.8% |
| Investor's Compass, 20 Dec (new system) | 74.9% | 33.0% | 15.5 | 8.8% |

1. **The gap is vocabulary, not sentence length.**
   - Our sentences are about as long as VOA's: 16.5 vs 15.3 words.
   - Our share of words above B1 is about 2.5 times VOA's.
2. **None of our 10 scripts reaches VOA's lower quartile** of 93.2% known words. Our best two (91.3%, 91.1%) sit at
   VOA's lowest article (91.3%).
3. **The 3 new-system scripts are the hardest of the 10.** Investor's Compass on 20 Dec is the lowest by far. This
   confirms the readability-formula finding in the research document, with a second, independent method.
4. **Same scale as the research.** VOA's median of 95.8% agrees with the research figure of about 95% known words for
   listening. That suggests the checker measures something real.
5. **Narration speed is already moderate:**
   - 120–149 words per minute over the whole video, pauses included;
   - 130–178 over speaking time only.

---

## 2. Method

**Word levels**
- Source: the CEFR-J Wordlist v1.6, 7,035 distinct headwords (citation in `NOTICE.md`).
- Each word is mapped to its headword with fixed rules plus a table of irregular forms. The lowest level of any
  candidate counts.
- "Known" means any of:
  - a word at A1–B1;
  - a number or number word ("billion" is B2 on the list, but it is a number);
  - a name (a capitalised word mid-sentence, or one also seen capitalised mid-sentence);
  - an abbreviation (AI, GPU);
  - a glossary term (none in L1).

**VOA Learning English sample**
- 30 articles in a fixed order, listed in `docs/audits/data/voa-calibration-urls.txt`.
- Sections: As It Is (pages 1–2), Science & Technology, Education, Health & Lifestyle.
- Each was fetched once, one at a time with a 1.5 s pause between requests.
- Measured in memory without the end-of-story vocabulary list, the sign-off and the credit line. **No article text was
  stored.**
- 325–816 words each, median 480.

**Our scripts**
- The 10 most recent published long-video scripts, read from Neon (`scripts.kind = 'doc'`, `video_id` set) in a
  read-only session.
- The title line is dropped and `[F#]` fact markers are removed before counting.

**Speed**
- From the 10 subtitle files downloaded during M0.
- Words ÷ total time inside subtitle cues ("speaking"), and words ÷ first-to-last cue ("elapsed").

**Tool and tests**
- Tool: `scripts/plain-english-measure.mjs`.
- Tests: `tests/plain-english.test.mjs` and `tests/plain-english-measure.test.mjs` (14 tests, all passing).

**Two corrections made before trusting the numbers** (both found by reading the first run's output):
1. The VOA vocabulary list was being counted. It sits under an `<h2>` that the text extractor skips, so the cut now
   happens on the raw HTML.
2. These were counted as hard words, and are now fixed:
   - decades split from their "s" ("1990s");
   - hyphenated prefixes ("non-");
   - sentence-start "The" taken as a name;
   - single letters;
   - "born", ordinals, "cannot", and "NASA's".

---

## 3. Results

### 3.1 Distribution (p10 / p25 / median / p75 / p90)

| Measure | VOA (30) | Ours (10) |
|---|---|---|
| Known words | 91.9 / 93.2 / **95.8** / 96.8 / 97.3% (min 91.3, max 99.5) | 83.0 / 83.9 / **85.5** / 89.8 / 91.1% |
| Content words above B1 | 6.1 / 7.5 / **9.9** / 13.3 / 17.5% | 16.8 / 18.3 / **25.4** / 26.5 / 27.8% |
| Content words at A1–A2 | 69.4 / 70.9 / **75.5** / 80.2 / 80.9% | 50.0 / 51.3 / **55.3** / 64.3 / 64.5% |
| Mean sentence length (words) | 13 / 13.5 / **15.3** / 17.1 / 18.5 | 13.8 / 15.4 / **16.5** / 17.6 / 18 |
| Sentences over 20 words | 7.9 / 8.7 / **21.7** / 30.8 / 45.5% | 10.5 / 16.7 / **20.8** / 29.4 / 32.7% |

### 3.2 Our scripts one by one

| Date | Channel | Template | System | Known words | Above B1 | A1–A2 | Mean sentence | Over 20 words |
|---|---|---|---|---|---|---|---|---|
| 20 Dec | Investor's Compass | editorial-deck-dark 1.7.0 | **new** | **74.9%** | 33.0% | 41.9% | 15.5 | 8.8% |
| 20 Dec | Quote Quarry | old-verses-storybook 1.9.0 | **new** | 84.6% | 25.7% | 52.0% | 13.7 | 16.7% |
| 18 Dec | Debt-Free Doctrine | editorial-deck-dark 1.6.0 | **new** | 84.6% | 25.4% | 51.3% | 15.4 | 19.4% |
| 17 Dec | Behind The AI Bill | editorial-deck 1.10.0 | old | 83.0% | 27.8% | 50.0% | 17.6 | 29.4% |
| 17 Dec | The Money Rulebook | red-flags-explained 1.3.0 | old | 91.1% | 15.4% | 64.5% | 13.8 | 10.5% |
| 16 Dec | Investor's Compass | money-flow-diagram 1.0.0 | old | 83.9% | 26.5% | 54.7% | 15.8 | 22.0% |
| 16 Dec | Quote Quarry | old-verses-storybook 1.1.0 | old | 88.9% | 18.4% | 59.7% | 16.5 | 20.8% |
| 14 Dec | Behind The AI Bill | editorial-deck 1.1.0 | old | 85.5% | 25.1% | 55.3% | 18.0 | 32.7% |
| 14 Dec | Debt-Free Doctrine | money-flow-diagram 1.0.0 | old | 91.3% | 16.8% | 68.0% | 20.2 | 49.1% |
| 13 Dec | The Money Rulebook | red-flags-explained 1.2.0 | old | 89.8% | 18.3% | 64.3% | 16.5 | 19.7% |

### 3.3 The hard words we use most
Counted from each script's 15 most frequent off-list words. "—" means the word is not on the CEFR-J list.

- **Finance and investing:**
  - asset(s) (—), portfolio (—), investor(s) (B2), investment(s) (B2), stock (B2), equity (B2)
  - dividend (—), valuation (—), leverage (—), liquidity (—), revenue (B2), earnings (B2), hedge (B2), margin (B2)
  - speculative (—), sentiment (—), underlying (—), fundamental (B2), corporate (B2), enterprise (B2), ledger (—)
- **AI / technology:** data (B2), computing (B2), hardware (B2), infrastructure (—), grid (—), energy (B2)
- **Style words that need no special term:** payoff (—, 3 scripts), decades (B2), behavioral (—), unnoticed (—),
  discipline (B2), fatigue (—), technical (B2)

"Payoff" appears in 3 of 10 scripts. The 15 Dec editorial-deck fix told the writer never to narrate "the payoff",
and it is still being said.

VOA's most frequent hard words, for comparison: data, environment, spacecraft, lunar, rocket, planetary, identify,
energy, protein, hydrogen. These are **topic terms**, which VOA keeps and explains.

### 3.4 Narration speed (the 10 M0 videos)

| Video | Words | wpm (speaking) | wpm (elapsed, with pauses) |
|---|---|---|---|
| yt-bot 17 Dec | 2,263 | 157.4 | 141.0 |
| yt-bot 14 Dec | 956 | 177.7 | 145.3 |
| DFD 18 Dec | 2,255 | 144.6 | 130.5 |
| DFD 14 Dec | 1,089 | 168.1 | 148.6 |
| IC 16 Dec | 953 | 140.7 | 125.1 |
| IC 13 Dec | 899 | 149.0 | 131.3 |
| MR 17 Dec | 1,595 | 160.6 | 134.7 |
| MR 13 Dec | 1,116 | 178.1 | 147.1 |
| QQ 16 Dec | 815 | 153.0 | 137.7 |
| QQ 12 Dec | 1,052 | 130.2 | 119.8 |

The research suggested about 135–150 wpm for mixed native and learner audiences:
- **elapsed:** 8 of 10 videos fall in 130–150; QQ 12 Dec is slower (119.8) and IC 16 Dec slightly slower (125.1);
- **speaking time only:** 4 videos are above 160 (MR 13 Dec and yt-bot 14 Dec are the fastest, at about 178).

Speed is **not** the main problem. **No change is proposed for it in L2.**

---

## 4. Proposed limits for L2 (warn only)

The basis column says whether each number comes from the data above or is a design choice.

| Measure | Target | Warn when | Basis |
|---|---|---|---|
| Known words | ≥ 95% | **< 93%** | Data: VOA median 95.8%, VOA p25 93.2%. Matches the ~95% listening figure in the research |
| Content words above B1 | ≤ 10% | **> 13%** | Data: VOA median 9.9%, VOA p75 13.3% |
| Content words at A1–A2 | — | report only | Data: VOA median 75.5% |
| Mean sentence length | ≤ 16 | > 18 | Data: VOA median 15.3, p90 18.5. Lenient, because sentence length is not our gap |
| Sentences over 20 words | — | > 31% | Data: VOA p75 30.8% |
| Glossary terms (defined once) | ≤ 8 per video | > 8 | **Design choice** (research §6) |
| Abbreviations | ≤ 3, each spelled out once | > 3 | **Design choice** (plain-language guidance) |
| Hold (stop the script) | — | **not in L2** | A hold belongs to L3, after L2 shows real numbers. A likely starting point is below VOA's lowest article (91%), but that is **not decided**. |

**How a glossary helps:**
- The terms each channel cannot avoid (e.g. asset, portfolio, stock, investor, dividend for Investor's Compass; data,
  energy, grid for Behind The AI Bill) would be declared per template or per channel.
- Each one is explained once in simple words, then counts as known.
- The list would be proposed per channel from §3.3 and approved by the owner. Nothing is assumed in L1.

---

## 5. Limits of this calibration

1. **CEFR-J dates from 2020 and comes from school-textbook corpora.** Some everyday modern words are missing ("app",
   "paycheck", "latte" in one Money Rulebook script). They count as hard here. A small owner-approved allow-list may be
   needed in L2.
2. **Name detection is deliberately cautious.** A real name that only ever starts sentences counts as a hard word. This
   slightly understates coverage for both groups; it affects ours and VOA's alike.
3. **The texts are different kinds.** VOA articles are 325–816 words of written-for-listening news; ours are
   900–2,300-word documentaries. Topic words weigh more in a long single-topic script.
4. **Sample size.** 10 of our scripts, 3 of them from the new system. Per-channel conclusions are not safe; the
   group-level gap (85.5% vs 95.8%) is large and consistent.
5. **Speed comes from subtitle cue times.** These approximate the start and end of speech; they are not measured from
   the audio.
6. **The intro was not measured.** `scripts.text` holds the title, the chapters and the outro, but not the intro (found
   20 Dec while building L2). L2's stored report measures intro + chapters + outro.
7. **The checker counts words, not meaning.** A sentence made of easy words can still be hard to follow. Short, choppy
   sentences can pass the numbers and sound robotic. The critic must keep judging flow (research §5).

## 6. What L2 would do (needs the owner's OK)
1. Show these numbers for every new script, **warn only**, stored with the script's quality record.
2. Add plain-English writing rules to the script prompt for **one template first**:
   - one idea per sentence;
   - everyday words;
   - no idioms;
   - each glossary term explained once;
   - at most 3 abbreviations;
   - numbers said simply.
3. Propose a glossary per channel from §3.3 for the owner to approve.
4. Re-measure after a week of new scripts against the same VOA numbers before going further (L3: rewrite only the
   flagged sentences, then possibly hold).
