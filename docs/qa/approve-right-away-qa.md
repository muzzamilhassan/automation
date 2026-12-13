# QA — Approve right away

Spec: docs/superpowers/specs/2026-12-13-approve-right-away-design.md

| # | Check (plain English) | How | Result |
|---|---|---|---|
| 1 | A fresh script with checked facts on a "right away" channel is approved at once | tests/auto-approve.test.mjs | |
| 2 | A "right away" script with an unsourced fact is NOT approved and asks for the owner | tests/auto-approve.test.mjs | |
| 3 | Paused / off / too-old / unchecked scripts are still never approved on their own | tests/auto-approve.test.mjs | |
| 4 | The saved value 'now' is read back as 'now'; junk values fall back to 2 hours; the route accepts 'now' | tests/auto-approve.test.mjs | |
| 5 | The Review page says "approved on the next check" for a right-away channel | tests/auto-approve.test.mjs | |
| 6 | In the browser, the Schedule drawer shows "Approve it right away…" and saving it sticks after a reload | Playwright (e2e) | |
| 7 | Every channel shows "right away" in its Schedule drawer after the rollout | Playwright (e2e) | |
