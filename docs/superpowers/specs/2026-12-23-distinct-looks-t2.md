# T2 — Two distinct looks for the dark editorial deck (spec, EARS)

*Plan: [templates, niche and plain English](../../research/2026-12-20-templates-niche-and-plain-english.md) §6 D3, §7 T2.
QA: [distinct-looks-t2-qa.md](../../qa/distinct-looks-t2-qa.md).*

**Owner decisions:**
- 20 Dec, D3: "yes" — the two channels that share the dark deck get different looks. The proposal: one gets period
  history with timelines (archival imagery later), the other gets charts that draw themselves.
- 20 Dec, D2: keep the Cloud X Berry look — hard cuts, no camera movement, the headline never animates, cards ghost in
  and go solid on the spoken word, rows one per beat. Both new looks stay inside that grammar.
- 23 Dec: "start item 9, don't ask" — design decisions made by the builder, reported for the owner's sample review.

**What T2 is (the smallest slice):** two NEW templates that are the dark editorial deck with
1. their own page palette (and, for one, a serif display face that is already bundled), and
2. a planner bias toward the scene types that suit the look.

No new imagery (archival pictures wait for the M2 asset checks, T3), no new scene types, no new fonts downloaded.
`editorial-deck-dark` and `editorial-deck` render exactly as today. Neither new template is put on a channel: the owner
assigns them after seeing the samples.

| Look | Template | Palette (`doc_presentation.theme`) | Planner bias (`doc_presentation.scene_bias`) |
|---|---|---|---|
| Ledger — markets, numbers | `editorial-deck-ledger` | `ledger`: a cool deep-navy page, blue-grey cards, Montserrat as today | `charts`: where the narration says numbers, show a chart (bars, dots, split, receipt, meter) |
| Archive — history, doctrine | `editorial-deck-archive` | `archive`: a warm sepia-ink page, parchment text, Playfair Display headlines and card titles, squarer printed cards | `history`: dates on a timeline, events in order as a flow, read words as quote/news |

## Requirements (EARS)

| ID | Requirement |
|---|---|
| V1 | The deck's page palettes SHALL live in one shared pure module (`explainer/remotion/deck-palettes.mjs`), used by the renderer, the doc lane and the tests. The `light` and `dark` palettes SHALL keep today's values exactly. |
| V2 | WHEN `theme.mode` is `ledger`, the deck SHALL paint the ledger palette (cool navy page) with today's Montserrat display face and card shape, and dark-page ghosts (30%, a waiting title word ghosts in its full colour). |
| V3 | WHEN `theme.mode` is `archive`, the deck SHALL paint the archive palette (warm sepia page, parchment ink), use Playfair Display (already in `explainer/public/fonts`) for the display face — headlines, spoken phrases, card titles, big numbers — keep Montserrat for body labels and JetBrains Mono for data, give cards 6 px corners instead of 16 px, and use dark-page ghosts. The serif file SHALL be loaded only for a palette that asks for it. |
| V4 | Every palette's page SHALL stay dark enough that an empty page (headline only) is still caught by the black-screen check used since F10 (ffmpeg blackdetect, `pix_th=0.10`, `pic_th=0.98`): page luma ≤ 36 on the limited range (blackdetect's limit is 37.9). Body ink SHALL read at ≥ 7:1 on the page and muted text at ≥ 4.5:1. |
| V5 | WHEN the template's `doc_presentation.theme` names a dark-family palette (`dark`, `ledger`, `archive`), the doc lane SHALL make the channel's accent readable on THAT palette's page and pass the palette name as `theme.mode`. For `dark` the theme object SHALL be exactly today's; any other or no theme SHALL stay the white deck, as today. |
| V6 | `docPresentation` SHALL pass `scene_bias` (as `sceneBias`) only when it is `charts` or `history`; otherwise no key. WHEN it is `charts`, each chapter's planner prompt SHALL add one chart-first rule that names the scenes whose narration says a number that is not a year. WHEN it is `history`, the prompt SHALL add one history-first rule that names the scenes that say a date, lists the chapter's dates when it says 3 or more (enough for a timeline), and never offers quote or news in the hook. WHEN it is absent, every prompt SHALL be byte-identical to today's (pinned by a hash over the 20 Dec fixture script, with and without sentence pacing). |
| V7 | The looks SHALL stay inside the Cloud X Berry grammar: no new scene type, no camera movement, no animated headline, no imagery; cue timings and scene timings SHALL be the same as the dark deck's for the same props. |
| V8 | `editorial-deck-ledger` and `editorial-deck-archive` SHALL be registry templates at 1.0.0, each with one changelog row, spreading `editorial-deck-dark` (same script style, quality, structure and niches). Their text SHALL name no channel and no audience. No channel SHALL be assigned to them by this change. `editorial-deck-dark` SHALL be unchanged. |
| V9 | Before any channel uses them, a 90-second sample of the same saved plan SHALL be rendered in each look and checked with blackdetect; the owner watches them and assigns. |
| V10 | *(Follow-up 23 Dec: an `ink` tile was navy #0F172A on every dark page — invisible — because the named colours were fixed at load.)* The named entity colours `ink` and `muted` SHALL follow the active palette (`applyPalette` sets them with `INK`/`MUTED`), so an ink entity is light on a dark page and gets the page's slate shadow. The white deck SHALL render byte-identically. |

## Out of scope (later steps)
- Archival imagery and period photographs (T3, after the M2 asset checks).
- A line chart that draws itself: the deck's `bars` already fill on their spoken number. A new `line` scene type needs
  a data rule (every point said aloud) and its own validator; it is a T3 candidate.
- Per-palette entity colours (the blue/green/orange tiles stay the same on every deck, as today).

**25 Dec 2026 — assigned by the owner** in the panel after the samples and the full-length runs: Investors Compass uses `editorial-deck-ledger`, Debt-Free Doctrine uses `editorial-deck-archive`. The "no channel assigned" part of V8 applied only until then. Undo: assign `editorial-deck-dark` in the panel.
