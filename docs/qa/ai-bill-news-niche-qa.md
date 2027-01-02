# QA: tech news for Behind The AI Bill

Spec: `docs/superpowers/specs/2027-01-01-ai-bill-news-niche.md`. "Open" = not checked yet.

| # | Check | How | Result |
|---|---|---|---|
| 1 | All seven sites are read; one broken site does not stop the rest (NW1) | test + real run | PASS: real run read all 7 (meta's newest is July) |
| 2 | Old stories and stories without a date are left out (NW2) | test | PASS |
| 3 | Forbidden subjects are left out (NW3) | test + read the real list | PASS: test, and the real list of 1 Jan read by hand |
| 4 | The same story on two sites is one story (NW4) | test | PASS |
| 5 | Facts come from the article itself; one publisher means "X says" (NW5) | test + compare by hand | PASS |
| 6 | A page that forbids reading is not read (NW6) | test | PASS |
| 7 | Foreign number, foreign name or copied text is refused (NW7) | test | PASS: and a real script with two unproven sentences was refused |
| 8 | No "today" or "breaking"; says what it means for you (NW8) | test | PASS |
| 9 | A told story is not told again (NW9) | test | PASS |
| 10 | No story = nothing, no weak story (NW10) | test | PASS: also seen in a real run |
| 11 | Sources are in the description (NW11) | test | PASS |
| 12 | The daily job does not use it (NW12) | test | PASS |
| 13 | One sample Short, watched and listened to, every fact compared with the article | by hand | PASS for facts, pictures, length 59 s (script written by hand from the facts; the free AI writer was dull and hit its limit). Owner has not seen it yet |
| 14 | A story about the bill behind AI ranks first (NW13) | test + real list | PASS: test, and the real list of 2 Jan (a power deal for AI data centers came first) |
| 15 | Other tech news is at most one Short in four, never the long video (NW14) | test; then the first month live | PASS in test for the count; not connected yet |

Open points: the thumbnail says "VS" between two things that are not against each other; try the writer with Gemini; many publishers cannot be read.
