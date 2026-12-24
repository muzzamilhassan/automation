# Open alerts: real problems first, so the 200-row cap never hides one (2026-12-24)

Owner, 24 Dec: after clearing the "8 things need you", one more real alert surfaced — a Quote Quarry
`doc_template_foreign_format` from 15 Nov. It had been invisible: `GET /api/warnings` reads open alerts through
`listWarnings()` (`studio/lib/warnings-store.mjs`), which keeps the newest 200 by `created_at`. 180 newer
`upload_orphan` **advisories** filled the list, so the older action-required row fell off the end. The
"needs you" number, the Inbox, the Warnings page and the bell all read that list.

## Spec (EARS)

- **R1** WHEN open alerts are listed, THE store SHALL return real severities (`blocking`, `action_required`,
  `warning` — `REAL_SEVERITIES` in `studio/lib/notify-policy.mjs`) before all other severities, newest first
  within each group, and only then apply the row cap.
- **R2** The resolved-history list SHALL keep its order (newest first) and its cap.
- **R3** The channel filter, the cap (default 200, max 1000) and the result shape SHALL stay as they are.
- **R4** IF the database read fails, THEN the store SHALL still return `{ ok:false, error }` (unchanged).

## QA

| # | Check | Type | Result |
|---|---|---|---|
| 1 | R1: the open-list query orders real severities first, then newest first, then applies LIMIT | automated | PASS (tests/warnings-real-first.test.mjs, real SQL on node:sqlite) |
| 2 | R1: in a 201-row fixture (200 newer advisories + 1 older action_required), the action_required row is in the first 200 | automated | PASS: red on the old code (real alert dropped), green after |
| 3 | R2/R3: resolved-history query unchanged; channel filter and cap honoured | automated | PASS |
| 4 | R4: a failing client still yields `{ ok:false }` | automated | PASS |
| 5 | Live, read-only (SELECT over the live table plus one synthetic older action_required row via UNION ALL, no writes): the old query drops it, the new query keeps it | live | PASS: live 24 Dec, 181 open rows incl. the synthetic one, cap 180: old order drops it, new order keeps it first. Read-only, no writes |
| 6 | Full suite: no new failures vs main; `next build` passes | automated | PASS: alert tests 66/66; full npm test 4349 tests, 4341 pass, 3 fail, none in this area: T5/T6 in tests/ic-panel-controls.test.mjs fail on clean main 8373ace7 too (pre-existing); SP9-SP16 story-plan is a <50 ms timing flake under load (passes 20/20 alone, 3 runs). next build exit 0 |
| 7 | After a deploy: Warnings / Inbox / "needs you" still read correctly (live) | live | PENDING deploy |
