# Plan: Social distribution Phase 3 (Instagram Reels)

Spec: `docs/superpowers/specs/2026-12-22-social-distribution-phase3-instagram-design.md`. QA: `docs/qa/social-phase3-qa.md`.
Test-first, one commit per green task. Facebook adapter and its tests stay byte-identical (S3-11).

## Tasks

| # | Task | Files | Tests (QA rows) |
|---|---|---|---|
| T1 | Caption: `buildCaption(input, { platform: 'instagram' })` — no web links, at most 30 hashtags, at most 2,200 characters; Facebook output unchanged | `lib/social/caption.mjs` | `tests/social-caption.test.mjs` (8) |
| T2 | Store: `seedInstagramDestinations()` (one disabled `instagram` destination per channel whose linked Page has an Instagram row; never duplicates, never switches on); `getAccount(id)` (no token); `replaceHandle(id, old, new)` for the one fresh container (records the old one in `options.replaced_handles`) | `studio/lib/social/social-store.mjs`, `tests/fixtures/social-fake-db.mjs` | `tests/social-store-instagram.test.mjs` (1, 4) |
| T3 | Connect seeds the Instagram destinations and releases auth holds on Instagram rows after a reconnect | `studio/lib/social/meta-connect.mjs` | `tests/social-instagram-destinations.test.mjs` (1) |
| T4 | Enqueue: in `live`, DB destinations for platforms the channel list doesn't name are added; an Instagram documentary is held like Facebook's | `lib/social/enqueue.mjs` | `tests/social-enqueue-instagram.test.mjs` (2) |
| T5 | Media: `makeLoadMedia({ check })` takes a platform rule; Instagram rule 3 s–15 min, ≤ 300 MB, MP4 (`ftyp`), vertical | `lib/social/media.mjs`, `lib/social/adapters/instagram.mjs` | adapter tests (6) |
| T6 | Instagram adapter: container → `markUploading` → rupload (resume at `bytes_transferred`, hash check) → status (`FINISHED`) → `media_publish` → permalink; PUBLISHED-with-lost-answer → find the media; EXPIRED/ERROR → one fresh container; error classes incl. `quota` | `lib/social/adapters/instagram.mjs`, `tests/fixtures/fake-meta.mjs` (fake IG flow added beside the Facebook one) | `tests/social-instagram-adapter.test.mjs` (3–6, 8, 9) |
| T7 | Publisher: `DAILY_LIMIT.instagram = 1`; `quota` → next UTC day without an attempt; Instagram wording in the auth alert and stale message; Facebook rows go first in a batch; live map gets the Instagram adapter with a token resolver (Page or user key) and the AI label from the channel kit | `social-publisher.mjs` | `tests/social-publisher-instagram.test.mjs` (7, 9, 11) |
| T8 | Studio: "Post to Instagram" switch (owner only, audited); Instagram wording for reasons and the 409 | `studio/lib/social/publications-view.mjs`, `studio/components/DistributionPanel.js` | `tests/social-publications-instagram.test.mjs` (10) |
| T9 | Step-B probe: `node social-publisher.mjs --probe-instagram` (container create only, never `media_publish`), workflow input `probe: instagram` | `social-publisher.mjs`, `.github/workflows/social-publish.yml` | probe unit test |
| T10 | Self-review, real-Neon rolled-back check of the new SQL, full suite vs main, `next build`, push, step B | — | 11, 12, L1, L2 |

## Fixed interfaces

- Adapter contract as Facebook's: `process(pub) → { phase, status?, errorClass?, detail?, externalHandle?, externalPostId?, permalink?, retryInMs?, nextAttemptAt? }`, never throws.
- New error class `quota`: the publisher queues the row until 00:00 UTC next day and refunds the attempt.
- The rupload address is derived from the container ID (`https://rupload.facebook.com/ig-api-upload/<ver>/<container-id>`), never stored or logged.
- Token: `getToken(pub)` from the publisher; which key (Page or user) is a single constant settled by the step-B probe.
- `is_ai_generated` is sent only when `containsSyntheticMediaFor({ kit })` is true for the channel (today false for all 4).

## Not in this build

Deploying Studio, switching any Instagram destination on, setting variables, posting anything (steps C–F need the owner).

## Changes during the build

- The key resolver and the step-B probe live in `lib/social/instagram-keys.mjs`: the Phase 1 guard test forbids any platform endpoint inside `social-publisher.mjs`.
- `.github/workflows/social-publish.yml` gained a dispatch input `probe: none | instagram` for step B (not in the spec's touch list).
- Live enqueue reads database destinations for **Instagram only**; Facebook still comes only from the channel list, so Phase 2 behaviour is unchanged.
- The `instagram` connection reuses Facebook's `classifyMetaError` (imported, the Facebook file is untouched) and adds Instagram's codes on top.
- Facebook rows go first in each publisher run (S3-11), so Instagram's status checks can never delay a Facebook post.
