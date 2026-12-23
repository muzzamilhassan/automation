# QA — T2 distinct looks (ledger and archive)

*Spec: [2026-12-23-distinct-looks-t2.md](../superpowers/specs/2026-12-23-distinct-looks-t2.md).
Written before the code. Results are filled in as each row is checked.*

**What this is, in one line:** two new versions of the dark editorial deck — a cool "ledger" look that prefers charts
and a warm "archive" look with serif headlines that prefers timelines — so two channels that share the dark deck can
look different. Nothing changes for any channel until the owner assigns one.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | The white and dark decks keep exactly today's colours (V1) | Unit test: the shared palette module's light and dark values equal today's constants; renderer stills of the same frames before/after are identical || PASS (23 Dec) — palette unit test; the IC plan's dark frames 45/400/1000/1600 and a white frame 400 rendered before and after the change are md5-identical |
| 2 | The ledger page is cool navy; the archive page is warm sepia with serif headlines and squarer cards (V2, V3) | Unit tests on the palette module; frame grabs from the samples || PASS (23 Dec) — 3 palette tests; frame grabs: ledger = the deck on a navy page (#0B1220) with blue-grey cards and Montserrat; archive = a dark-brown sepia page (#1A130C), parchment ink, Playfair Display headlines, card titles and the mark, squarer cards |
| 3 | An empty page is still caught as "black" on both new pages; text is readable (V4) | Unit test: page luma and contrast; a headline-only frame in each look run through blackdetect is flagged || PASS (23 Dec) — luma: dark 31.0, ledger 31.0, archive 33.2 (limit 37.9); a 3-s headline-only page rendered in dark, ledger and archive is flagged by blackdetect as black for 2.97 s in all three, so the check still catches empty pages |
| 4 | The accent is made readable on the page it is drawn on; the dark deck's theme is exactly today's (V5) | Unit tests on the theme builder || PASS (23 Dec) — 3 theme tests (today's expression compared verbatim for 6 accents × 4 themes) |
| 5 | The planner leans to charts in the ledger look and to timelines in the archive look; with no bias the prompt is byte-identical (V6) | Unit tests on the 20 Dec fixture script with a stub planner: hashes of today's prompts, the scenes each bias names || PASS (23 Dec) — 6 bias tests; prompt hashes unchanged with no bias (both pacings) and with an unknown bias. On the fixture the archive rule offers ch3 a timeline of its 7 dates (1880s … 1980s); the hook rule names S1 (17th century) and never quote/news. Charts: this pre-plain-English IC script says almost no non-year numbers, so most chapters get the "no number, never invent one" line. The real effect on scene choice needs a live planner run (CI dry run) |
| 6 | No new scene type, no camera move, no animated headline (V7) | Code read + the samples || PASS (23 Dec) — no scene type added; renderer diff touches only palette, display face, card corner and font loading; samples show the same cuts, still headlines and ghost reveals |
| 7 | Two new templates at 1.0.0, valid, naming no channel, not assigned; the dark template unchanged (V8) | Registry unit tests || PASS (23 Dec) — 3 registry tests; studio-channels.json does not mention either id; editorial-deck-dark still 1.8.0 with the same doc_presentation |
| 8 | 90-second samples in each look, blackdetect clean (V9) | Renders of the saved IC plan; blackdetect || PASS (23 Dec) — C:\Users\hp\Documents\t2-looks-samples-2026-12\t2-ledger-ic-90s.mp4 and t2-archive-ic-90s.mp4 (90.0 s each, muted, IC 20 Dec plan); blackdetect: no black stretch in either |
| 9 | The owner watched the samples and chose which channel gets which look | Owner's answer | |
| 10 | All suites pass except the known local baseline failures | `node --test tests/` || PASS (23 Dec) — 3731 tests, 3710 pass, 18 fail: the same 18 known local failures as before the change (baseline 3712/3691/18) |
