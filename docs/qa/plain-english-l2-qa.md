# QA — Plain English L2 (write simply, warn only)

*Spec: [2026-12-20-plain-english-l2-write-simply.md](../superpowers/specs/2026-12-20-plain-english-l2-write-simply.md).
Written before the code. Results are filled in as each row is checked.*

**What this is, in one line:** Investor's Compass's script writer is told to use simple B1 English and to explain a
few key terms once; its scripts get an English report saved with them, and nothing is ever stopped because of it.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | The kit accepts "B1" and up to 8 key terms; bad values are refused with a clear message (E1) | Unit tests on the kit validator | PASS — `tests/plain-english-l2.test.mjs` E1 tests: B1/empty accepted; A1, b2, numbers refused; 9 terms, 4-word terms, 2-word meanings, extra keys and duplicates refused with messages |
| 2 | Only a channel that has the switch on gets the rules; the template is untouched (E2) | Unit test: same template, kit with and without the switch | PASS — E2 tests: same template META, kit with/without the switch; the merged brand (legacy + registry) still carries it; template object untouched |
| 3 | With the switch off, the writer's instructions are exactly as before (E3) | Unit test compares the text byte for byte | PASS — E3 test: switch off (even with a glossary present) gives exactly the same text as an empty kit |
| 4 | With the switch on, the rules and the key terms appear, and the sentence rule says ~13 words, never over 20 (E3) | Unit test reads the instructions | PASS — E3 test: "Plain English (CEFR B1)", both key terms, "about 13 words on average and never more than 20"; the preset's 28-word cap is replaced |
| 5 | The rules never ask for rounded numbers and say to keep numbers exactly as in the FACTS (E4) | Unit test | PASS — E4 test: "exactly as it is in the FACTS" present; no "round" anywhere in the instructions |
| 6 | A switched-on channel stores an English report with warnings from the L1 limits; other channels' stored records are unchanged (E5) | Unit test on the report builder; the existing exact-record tests still pass | PASS — E5 tests: intro + chapters + outro measured, glossary words known, `known_words_low` warning at the L1 limit; stored only when the switch is on. The existing exact-record tests (review-seams) pass unchanged |
| 7 | A failure inside the measurement never stops the script (E6) | Unit test with a broken input: report holds `{ error }`, save goes ahead | PASS — E6 tests: a throwing input returns `{ error }`; the save stores `{ error }` and still succeeds |
| 8 | The panel shows the switch and the key-terms box and saves them with the audience (E7) | Browser check on a test render of the drawer; e2e after deploy | PASS — panel deployed 20 Dec (dpl_EiEoLfY3VysoxJ6j9t53b3UCXhhy, quarry-studio.vercel.app) after the before-check (panel-health 17/17); after: panel-health + audience-drawer + plain-english-drawer 19/19; the drawer shows the switch and the Key terms box (screenshot checked) |
| 9 | Only Investor's Compass is switched on, through the panel (E9) | Panel shows it; Neon kit and engine file both have it; audit row exists | PASS — set in a headed browser (`set-plain-english`, PE_CONFIRM=1): save answered OK; read back: drawer ON + 8 terms; Neon kit investors-compass plainEnglish=B1, 8 terms, audience unchanged; debt-free-doctrine untouched; audit_log profile-save by the owner's account 14:54 UTC; engine file on main commit cb9312e2; resolveBrand + styleBlock from that file: IC gets the rules (13/20 sentences), DFD unchanged (14/28). The spec's own post-save check had an ambiguous locator (fixed after; the save was not repeated) |
