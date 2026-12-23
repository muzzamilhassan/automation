# QA — T2 distinct looks (ledger and archive)

*Spec: [2026-12-23-distinct-looks-t2.md](../superpowers/specs/2026-12-23-distinct-looks-t2.md).
Written before the code. Results are filled in as each row is checked.*

**What this is, in one line:** two new versions of the dark editorial deck — a cool "ledger" look that prefers charts
and a warm "archive" look with serif headlines that prefers timelines — so two channels that share the dark deck can
look different. Nothing changes for any channel until the owner assigns one.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | The white and dark decks keep exactly today's colours (V1) | Unit test: the shared palette module's light and dark values equal today's constants; renderer stills of the same frames before/after are identical | |
| 2 | The ledger page is cool navy; the archive page is warm sepia with serif headlines and squarer cards (V2, V3) | Unit tests on the palette module; frame grabs from the samples | |
| 3 | An empty page is still caught as "black" on both new pages; text is readable (V4) | Unit test: page luma and contrast; a headline-only frame in each look run through blackdetect is flagged | |
| 4 | The accent is made readable on the page it is drawn on; the dark deck's theme is exactly today's (V5) | Unit tests on the theme builder | |
| 5 | The planner leans to charts in the ledger look and to timelines in the archive look; with no bias the prompt is byte-identical (V6) | Unit tests on the 20 Dec fixture script with a stub planner: hashes of today's prompts, the scenes each bias names | |
| 6 | No new scene type, no camera move, no animated headline (V7) | Code read + the samples | |
| 7 | Two new templates at 1.0.0, valid, naming no channel, not assigned; the dark template unchanged (V8) | Registry unit tests | |
| 8 | 90-second samples in each look, blackdetect clean (V9) | Renders of the saved IC plan; blackdetect | |
| 9 | The owner watched the samples and chose which channel gets which look | Owner's answer | |
| 10 | All suites pass except the known local baseline failures | `node --test tests/` | |
