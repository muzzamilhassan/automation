# QA: Social distribution Phase 3 (Instagram Reels)

Spec: `docs/superpowers/specs/2026-12-22-social-distribution-phase3-instagram-design.md` (approved 2026-12-22, all recommended choices). Issue #132.
Rule: a row is PASS only with real evidence, such as quoted test output, a screenshot, a log line or a Neon query.

## Rows

| # | Criterion | What to check, in plain English | Type | How |
|---|---|---|---|---|
| 1 | S3-1 | After Facebook is connected, each channel whose Page has an Instagram account has one Instagram destination. It starts switched off. Connecting again never makes a second one and never switches it on. | automated + live | `tests/social-store-instagram.test.mjs`, `tests/social-meta-connect.test.mjs`; Neon read after the backfill |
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

## Results (build, 2026-12-22)

| # | Status | Actual / evidence |
|---|---|---|
| 1 | ✅ PASS | `social-store-instagram` 5/5: one disabled `instagram` destination per channel whose linked Page has an Instagram row, linked to that row; a Page without Instagram gets none; re-seeding creates 0 and keeps the owner's switch; if the Page's Instagram account changes, the destination follows it and is switched **off**. `social-meta-connect` 20/20: a connect seeds it, a reconnect neither duplicates nor switches it. Real Neon (rolled back): the seed would create exactly 4 rows — debt-free-doctrine→@debtfreedoctrine.hq, investors-compass→@silentwealth.hq, money-rulebook→@moneyrulebook.hq, quotequarry→@quotequarry8, all off; a 2nd seed creates 0 |
| 2 | ✅ PASS | `social-enqueue-instagram` 8/8: live + switch on + connected → one real row (shadow:false, go-public time, the IG account); switch off / needs relogin → shadow row; no IG destination → no row; a documentary → `held/kind_not_published`; re-enqueue keeps 1 row; shadow mode makes no account lookup and no Instagram row. Phase 1/2 `social-enqueue` 7/7 and `social-enqueue-live` 10/10 unchanged and green |
| 3 | ✅ PASS | `social-instagram-adapter` 20/20: `markUploading` runs before the first byte; if the id can't be saved, 0 bytes and 0 publishes; another run's id → skipped; a run killed mid-upload resumes at `bytes_transferred` on the same container (1 container, 1 post); a different archived file is refused (`terminal_media`), nothing spliced |
| 4 | ✅ PASS | Publish answer lost → next run reads PUBLISHED, finds the post among the newest by caption and time, records it; `media_publish` count stays **1**. A published row never publishes again. EXPIRED → one fresh container, swapped in (`replaceHandle`) before its bytes, old id kept in `options.replaced_handles`; a 2nd EXPIRED/ERROR → `terminal_media`, no third container. ERROR with 2207026 (bad format) → `terminal_media` at once. Real Neon: `replaceHandle` swaps only from the expected id, keeps `options->>'shadow' = 'false'`. **Interpretation:** `media_publish` can be sent again for the SAME container only when Meta says that container is still FINISHED (not published) and the account's newest posts don't contain it — e.g. after Meta answered "not ready" or never answered. One container can become at most one post, so this can't double-post; it is not a second post attempt for the row |
| 5 | ✅ PASS | Adapter + `social-publisher-instagram`: the row ends `published` with `https://www.instagram.com/reel/...`, the media id in `external_post_id` and `published_at`. Live: first Reel is step D |
| 6 | ✅ PASS | `checkInstagramReelSpec` boundaries: 3 s / 15 min / 2.9 s / 900.5 s, 300 MB / +1 byte, not MP4, landscape, square, unreadable. A bad clip fails `terminal_media` with **0** Meta requests. `social-media` 7/7: `makeLoadMedia({ check })` gets size + MP4 (`ftyp`) and Facebook's 90 s rule stays the default |
| 7 | ✅ PASS | `DAILY_LIMIT.instagram = 1`; the 2nd Reel the same UTC day waits until 00:00 UTC with 0 attempts and posts the next day; 3 days stale → `cancelled/stale_backlog`; Meta's publish-limit answer (9/2207042) → `quota`: queued until 00:00 UTC, 0 attempts, the same container published the next day |
| 8 | ✅ PASS | `social-caption` 10/10: Instagram caption has the title once, no web links (any domain, plus the label they leave behind), the first 30 hashtags only, at most 2,200 characters at a line break; the Facebook caption is byte-identical. `is_ai_generated` is sent only when `containsSyntheticMediaFor({ kit })` is true for the channel (cached per channel; a broken registry → false). Today all 4 channels resolve to **false** (checked with the real `resolveBrand`), so no label is sent |
| 9 | ✅ PASS | Classes: 190/10/200 → auth; 4/9/17/32/613/80002/HTTP 429 → rate_limited (≥ 5 min); 2207042 → quota; 2207026 → terminal_media; 2207027 → not ready (re-check); unknown → retryable. An IG 190 → the IG account `needs_relogin`, its rows held, **1** alert "Instagram needs reconnecting … Reconnect Facebook", the Facebook Page untouched; a reconnect releases IG auth holds. Leak tests: a Meta message containing the token and the rupload address at create/upload/status/publish → neither appears in the outcome; publisher log lines, attempt rows and publication rows contain no token. Key resolver: revoked → `account_disconnected` (no alert); needs relogin / missing / undecryptable → auth |
| 10 | ✅ PASS | `social-publications-instagram` 8/8: GET shows the Instagram destination with `@quotequarry8`; only the owner flips it (staff/client 403), audited `quotequarry instagram on`; ON needs a connected account (409 "…Instagram account is not connected — Connect Facebook first"); TikTok has no switch (400); owner/staff Cancel and Retry Instagram rows, a client gets 403; reasons say Instagram on Instagram rows, Facebook wording unchanged. The card renders the switch for `['facebook', 'instagram']` |
| 11 | ✅ PASS | `git diff origin/main...HEAD -- lib/social/adapters/facebook.mjs tests/social-facebook-adapter.test.mjs` is empty; `social-facebook-adapter` 25/25, `social-publisher-live` 21/21. In a run, Facebook rows go before Instagram rows: an older failing Instagram row and a Facebook row in one batch → Facebook processed first and published, Instagram queued for retry |
| 12 | ✅ PASS | Full `npm test` on the branch: 3,559 tests, 3,538 pass, **18 fail**; on clean `origin/main` (096bfd2b): 3,517 tests, 3,496 pass, 18 fail — the **same 18 by name, 0 new**. `npx next build` exit 0; all 5 `/api/social/*` routes compiled |

**Real Neon:** each new store statement (`seedInstagramDestinations` ×2, `getAccount` ×2, `replaceHandle` ×3, plus `markUploading`) ran inside one transaction that was always rolled back: 11/11 OK, 0 test rows and 0 Instagram destinations left afterwards.

## Live results: rollout step B (2026-12-22, posts nothing)

| # | Status | Evidence |
|---|---|---|
| L1 | ✅ PASS | `social-publish.yml` dispatched with `probe: instagram` (run 51128163833, success). For each account it only **created** a REELS/resumable container (no bytes, never `media_publish`; unpublished containers expire after 24 h). Log: `17841467537639505` (@quotequarry8), `17841429324042303` (@silentwealth.hq), `17841438047372186` (@moneyrulebook.hq), `17841431732655592` (@debtfreedoctrine.hq) — each `page key: ok` and `user key: ok`. Meta accepted both keys, so the adapter keeps `IG_KEY_SOURCE = 'page'` (the key Studio stores per channel Page; it doesn't depend on the owner's own login). The log shows only the IG account IDs and ok/err |
| L2 | ✅ PASS | Backfill: `seedInstagramDestinations()` run once against Neon → `created: 4`. Read-only check afterwards: debt-free-doctrine → @debtfreedoctrine.hq, investors-compass → @silentwealth.hq, money-rulebook → @moneyrulebook.hq, quotequarry → @quotequarry8; each linked to its Instagram row, account `connected`, switch **off**. Real Instagram publications: 0 |

Still waiting for the owner: deploy Studio (the switch shows after the deploy), then step C (switch on @quotequarry8).
