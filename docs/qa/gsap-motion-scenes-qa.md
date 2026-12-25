# QA: motion scenes (money spreading out, a path that bends around, a line that dips and rises)

*Spec: [2026-12-25-gsap-motion-scenes.md](../superpowers/specs/2026-12-25-gsap-motion-scenes.md). Written before the code; results filled in as each row is checked.*

**In one line:** three new animated scenes the AI planner can choose and fill in by itself. They are switched off, so no video changes until the owner says yes.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | Off by default: today's videos cannot change (G1, G2, G12) | Unit tests: same prompt fingerprints as before, no key, motion scenes refused, no template has the switch | PASS (25 Dec): prompt fingerprints unchanged with the switch off; motion scenes refused; no template has the switch |
| 2 | Existing scenes look exactly the same (G11) | Stills of a real saved plan before and after the change are identical files | PASS (25 Dec): 15 frames of the real 24 Dec episode (up to 2 of every scene type it uses) rendered before and after: identical files |
| 3 | When on, the AI is told about the three scenes and nothing else changes (G3, G4) | Unit tests on the prompt and on the planner | PASS (25 Dec): only the 3 scene lines and 1 rule are added, plus the 3 names in the opening's allowed list |
| 4 | Bad or half-filled scenes are refused (G5) | Unit tests | PASS (25 Dec): 4 tests |
| 5 | Nothing invented: numbers, places money goes, who is skipped, up or down must be said (G6) | Unit tests with true and false examples | PASS (25 Dec): 5 tests |
| 6 | The line chart always says "Illustration" (G7) | Unit test and stills | PASS (25 Dec): on both cards in every still |
| 7 | Cards appear on their spoken word; money moves in the right order (G8) | Unit tests on timings, and stills from real word timings | PASS (25 Dec): 7 timing tests; stills and a 25 s preview on the real 24 Dec word timings |
| 8 | The same frame always looks the same (G9) | One frame rendered alone and in sequence, compared | PASS (25 Dec): 6 frames rendered alone equal the same frames rendered in sequence, byte for byte |
| 9 | Readable on white, dark, ledger and archive; longest labels fit (G10) | Stills looked at by eye, plus a unit test on text width | PASS (25 Dec): checked by eye on all 4 pages, plus longest labels, 2 and 4 targets, and one line alone |
| 10 | The AI really fills them in from a real script | Plan-only run with the switch on (no voice, no video, no upload) | PARTLY (25 Dec): Groq planned 2 real chapters; it chose and filled 1 bypass correctly, but used compare and map where trend and fanout fit. A hint naming the matching scenes was added after that. NOT yet retried with a real AI: Groq's and Gemini's free daily allowances ran out |
| 11 | All tests pass | Full suite | PASS (25 Dec): 4,433 pass, 0 fail, 5 skipped on the version merged with b66435f1; the label guard added after that run is covered by its own test and the planner tests |
| 12 | Private Behind The AI Bill test video, after the weekend checks | Owner watches it | |
| 13 | Owner says which channels get it | Owner's answer | |
