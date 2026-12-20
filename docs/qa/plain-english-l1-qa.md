# QA — Plain English L1 (measure first)

*Spec: [2026-12-20-plain-english-l1-measure.md](../superpowers/specs/2026-12-20-plain-english-l1-measure.md).
Written before the code. Results are filled in as each row is checked.*

**What this is, in one line:** a checker that says how easy a script's English is, tried on easy news English and on
our own published scripts, so the next step's limits come from real numbers.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | Coverage, A1–A2 share, harder-word share, sentence lengths and off-list words are reported (P1) | Unit test on a short known text; numbers worked out by hand || PASS — unit tests "a plain text" (coverage 1, A1–A2 4/5, mean 3.5, max 5) and "a hard text" (coverage 2/6, above B1 4/6, off-list words with examples), worked out by hand from real CEFR-J levels |
| 2 | "prices", "went", "bigger", "doesn't" and "company's" are found as "price", "go", "big", "do", "company" (P2) | Unit test || PASS — unit test: prices→price, companies→company, went→go, bigger→big, stopped→stop, using→use, running→run, children→child, paid→pay, doesn't→do, company's→company, investors→investor, easiest→easy; plus born, ordinals, cannot |
| 3 | "Seattle" mid-sentence counts as a name; "Imagine" at a sentence start does not (P3) | Unit test || PASS — unit tests: Seattle/Amazon mid-sentence = names; sentence-start "Imagine" is not; "Nvidia" at a start counts once also seen mid-sentence; title-capitalised "The" never becomes a name. Rule refined before coding (spec P3 note) |
| 4 | "1,200" and "three" count as known; `[F3]` markers disappear before counting (P4) | Unit test || PASS — unit tests: $1,200, 4.5%, three, million, billion (B2 on the list) and 1990s count as known; [F3] removed; single letters ignored |
| 5 | The word data comes from CEFR-J v1.6, and the citation is in `NOTICE.md` and the data file (P5) | Read both files; a test loads the data and checks known A1/B1/B2 words || PASS — `lib/data/cefrj-wordlist-1.6.json` (7,035 headwords) carries the source citation; `NOTICE.md` cites it as the licence requires; a test checks price A1, fee A2, debt B1, inflation B2, valuation not listed |
| 6 | The tool measures our scripts (Neon, read-only), VOA articles (not stored in git) and SRT speed (P6, P7) | Run it; `git status` shows no article text || PASS — run on 20 Dec: 30/30 VOA articles, 10 published scripts (read-only Neon session), 10 SRTs; only URLs and numbers kept (`docs/audits/data/voa-calibration-urls.txt`); no article text in git |
| 7 | The calibration report compares ≥ 20 VOA articles with ≥ 10 of our published scripts and proposes thresholds (P8) | Read the report || PASS — `docs/audits/2026-12-20-plain-english-l1-calibration.md`: VOA median 95.8% known words vs ours 85.5%; warn limits proposed, each marked as data or design choice; hold deferred to L3 |
| 8 | Nothing in production changed (P10) | `git diff origin/main --stat`: only new files plus the NOTICE; the DB session is read-only || PASS — `git diff origin/main`: new files only (lib, scripts, tests, docs, data, NOTICE); no existing file changed; script-lint and claim-check suites 30/30 |
