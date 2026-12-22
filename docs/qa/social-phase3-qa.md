# QA: Social distribution Phase 3 (Instagram Reels)

Spec: `docs/superpowers/specs/2026-12-22-social-distribution-phase3-instagram-design.md` (approved 2026-12-22, all recommended choices). Issue #132.
Rule: a row is PASS only with real evidence, such as quoted test output, a screenshot, a log line or a Neon query.

## Rows

| # | Criterion | What to check, in plain English | Type | How |
|---|---|---|---|---|
| 1 | S3-1 | After Facebook is connected, each channel whose Page has an Instagram account has one Instagram destination. It starts switched off. Connecting again never makes a second one and never switches it on. | automated + live | `tests/social-instagram-destinations.test.mjs`, connect tests; Neon read after the backfill |
| 2 | S3-2 | In `live` mode, a clip or Short for a channel whose Instagram switch is on and whose account is connected gets one real Instagram row, timed at the YouTube go-public time. With the switch off it gets a shadow row. Shadow and off modes behave exactly as before. | automated | `tests/social-enqueue-instagram.test.mjs` + the Phase 1/2 enqueue tests unchanged |
| 3 | S3-3 | The Instagram container ID is saved before any byte is sent. A run that dies mid-upload resumes at `bytes_transferred` on the same container. A different file is never spliced onto a half-sent one. | automated | `tests/social-instagram-adapter.test.mjs` |
| 4 | S3-4 | One row never leads to two Instagram posts. If the publish answer was lost and the container already says PUBLISHED, the existing post is found and recorded, without publishing again. An EXPIRED or ERROR container (never published) may be replaced by one fresh container, once. | automated | same file + `tests/social-store-instagram.test.mjs` |
| 5 | S3-5 | A published Reel's row becomes Published with an `https://www.instagram.com/...` link. | automated + live | adapter + publisher tests; first live Reel (step D) |
| 6 | S3-6 | A clip under 3 s or over 15 min, over 300 MB, not an MP4, or not vertical fails as bad media without contacting Meta. | automated | adapter tests |
| 7 | S3-7 | At most 1 Instagram Reel per account per UTC day; the backlog goes oldest first; rows 3 days late are cancelled. Instagram's own "posting limit reached" answer waits until the next UTC day without using a try. | automated | `tests/social-publisher-instagram.test.mjs` |
| 8 | S3-8 | The Instagram caption has the title once, no web links, at most 30 hashtags and at most 2,200 characters. The "Made with AI" label is sent only when the channel's YouTube setting says synthetic media. | automated | `tests/social-caption.test.mjs` (Instagram cases), adapter tests |
| 9 | S3-9 | Auth, rate-limit and retry rules match Facebook's. No token, upload address or raw Meta answer appears in any log, row or response. A broken Instagram key gives one warning per account. | automated | adapter + publisher leak tests |
| 10 | S3-10 | Only the owner can flip "Post to Instagram"; it is audited and needs a connected account. Owner and staff can Cancel and Retry Instagram rows. A client sees only their own channels. | automated | `tests/social-publications-instagram.test.mjs` |
| 11 | S3-11 | The Facebook adapter and its tests are unchanged and green. A failing Instagram post never delays or blocks a Facebook post in the same run. | automated + manual | `git diff origin/main -- lib/social/adapters/facebook.mjs tests/social-facebook-adapter.test.mjs` is empty; publisher test |
| 12 | S3-12 | Full `npm test` has no new failures compared with main (by test name), and `next build` succeeds. | automated | `npm test`, `npx next build` |

## Live rows (rollout steps B–F)

| # | What | Evidence |
|---|---|---|
| L1 | Step B: which key creates an Instagram container (Page key or user key), for each of the 4 accounts. Nothing published | `social-publish.yml` run with `probe: instagram`, log lines |
| L2 | Step B: the 4 Instagram destinations exist, switched off, linked to their Instagram rows | Neon read-only query |
| L3 | Step D: the first @quotequarry8 Reel plays logged-out (desktop + mobile); its row shows Published with the link | Screenshots + Neon row (needs the owner's go, step C) |
| L4 | Step F: 7-day check, like Facebook's | Neon query + account check |

## Regression

- Every Phase 1 and Phase 2 `social-*` test still passes unchanged (`social-facebook-adapter` byte-identical).
- `SOCIAL_V2` unset or `shadow`: no real Instagram rows and no Meta calls.

## Results

*(filled in after the build)*
