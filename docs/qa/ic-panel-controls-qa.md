# QA — Investor's Compass panel controls (2026-12-23)

*Spec: [2026-12-23-ic-panel-controls.md](../superpowers/specs/2026-12-23-ic-panel-controls.md).
Written before the code. Results are filled in as each row is checked.*

## What this is, in plain English

Two new controls in a channel's **Audience** drawer:

- **Rewrite hard sentences** (only shown when plain English is ticked): Off, Shadow (store only) or On. Shadow keeps a
  simpler version of the hard sentences for checking, but the original words are still published.
- **Topic words**: extra words or short phrases that count as "on topic" when the channel picks a trending video to
  build from. For Investor's Compass: gold, AI bubble, trading, trader. They do not change what the channel
  researches or the tags on its videos.

Nothing is switched on by this change. The owner sets them in the panel after the next panel deploy.

## QA table

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | The rewrite choice shows only when plain English is ticked, with Off / Shadow (store only) / On (P1) | Unit test on the choices + source test on the drawer | PASS — P1 tests: choices Off / Shadow (store only) / On; unknown/absent reads Off; the select sits inside `{draftPe ? (` and starts at the saved mode |
| 2 | Saving sends the rewrite choice only when it changed and plain English is ticked (P2) | Unit test on the save helper | PASS — P2 test: sent only with plain English ticked and a changed choice; unchanged or plain English off = not sent; the save body spreads the extras into the one-key kit save |
| 3 | Topic words: tidy text accepted; too long, too many, repeats, not text refused; empty clears (T1) | Unit tests on the validator | PASS — T1 tests: tidy list accepted; null/[] clear; not a list, not text, 1 char, 41 chars, 5 words, a repeat, a tab, 21 items refused naming topicWords |
| 4 | Topic words save through the same one-key kit save (T2) | Unit test: `kitOnlySave` + `kitFieldPatch` | PASS — T2 test: `topicWords` in KIT_ONLY_KEYS (HV-S2 updated), `kitOnlySave` true, `kitFieldPatch` tidies / clears / refuses |
| 5 | The Topic words box loads, sends only on a change, and blocks Save on a bad list (T3) | Unit test on the helpers + source test on the drawer | PASS — T1/T3 tests: lines and commas split; sent only when the list changed (null when emptied), independent of plain English; source test: box loads the saved list, Save blocked on `!wordsCheck.ok` |
| 6 | The engine carries the topic words to the topic check (T4) | Unit test on `registryToKit` / `mergeBrand` | PASS — T4 test: carried when non-empty, absent for [] / missing; mergeBrand keeps it |
| 7 | A one-word topic word counts (with word forms); a phrase counts only whole; no topic words = no change (T5) | Unit tests on `topicFit` + the existing topic-fit tests unchanged | PASS — T5 tests: "trader" matches "trade"; "AI bubble" matches only whole ("AI tool", "bubble tea" rejected); GTA marker still first; stop words ignored; IC results identical with topicWords [] / null; tests/topic-fit.test.mjs and tests/shorts-topic-fit.test.mjs pass unchanged |
| 8 | IC: gold / AI bubble / trade titles fit with the words, GTA still rejected (T6) | Unit test with IC's real kit | PASS — T6 test with IC's real kit: the three titles fit (gold → `niche word "gold"`), GTA → `game title "GTA"`; without the words the AI-bubble and trade titles are rejected |
| 9 | The browser check exists, saves only with the confirm switch, and was NOT run (E1) | Code read of `e2e/tests/ic-panel-controls.spec.mjs` | PASS (code read) — `IC_PANEL_CONFIRM=1` gates the save; otherwise Undo; headed command in the header; `retries: 0`; one-attempt sign-in via auth.setup. NOT run |
| 10 | Nothing was set on any channel (X1) | `git diff` shows no registry/state change | PASS — `git diff --stat` touches no registry, state or workflow file (yt-mcp/schedule-state.json, rewritten by the suite, restored) |
| 11 | Full test suite: no new failures beyond the known local ones | `node --test tests/` | PASS — `ℹ tests 3724 · pass 3703 · fail 18`, all 18 in the known local-baseline files |

## How the owner sets it (after a panel deploy)

Manage → Investor's Compass → Audience → "Rewrite hard sentences": Shadow (store only); "Topic words": one per line
`gold`, `AI bubble`, `trading`, `trader` → Save audience. Or run the browser check (it saves only with the confirm
switch):

```
IC_PANEL_CONFIRM=1 npx playwright test -c e2e/playwright.config.mjs --project=chromium tests/ic-panel-controls --headed
```
