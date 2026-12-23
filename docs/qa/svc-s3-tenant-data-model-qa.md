# Quarry Studio public service, slice S3: tenant data model (#132)

Spec: `docs/superpowers/specs/2026-12-23-quarry-studio-public-service-design.md` (D4, D5, D6, D9, D11, "Data model", store contract, N2 Hobby guards).

**What S3 delivers:** the database side of the multi-creator service. Every creator's accounts, videos and posts are kept apart. Creator tokens are locked to their own row. The owner's live Facebook and Instagram posting works exactly as before.

**Files:** `studio/lib/social/social-vault.mjs` (v2 tokens), `studio/lib/social/social-store.mjs` (tenancy), `studio/lib/svc/svc-store-media.mjs` (media, posts, deletion; kept apart from S1's `svc-store.mjs`).

## Checks

| # | Check (plain English) | EARS | How | Result 2026-12-23 |
|---|---|---|---|---|
| 1 | A creator token only decrypts on its own row. Copied to another row, it gives nothing. | SVC-13 | `tests/social-vault-v2.test.mjs` | pass |
| 2 | The owner's existing (v1) tokens still decrypt with the new vault. | SVC-35 | offline: main's old vault encrypts, the new vault decrypts (same throwaway key) | pass |
| 3 | Panel screens and Meta disconnect never see or change a creator's row. | SVC-6 | `tests/social-store-tenancy.test.mjs` | pass |
| 4 | A TikTok account that another creator (or the panel) already owns can't be taken over. | SVC-12 | tenancy test + Neon rehearsal 4d | pass |
| 5 | Token refresh: only one refresh wins, compare-and-set on `token_rev`. | SVC-14 | tenancy test | pass |
| 6 | A publisher run takes at most 3 posts per creator. | SVC-29 | tenancy test + rehearsal 2f (the claim query runs on live rows) | pass |
| 7 | Asking for another creator's video, post or account gives "not found" and changes nothing. | SVC-4 | `tests/svc-store-media.test.mjs` + rehearsal 4e | pass |
| 8 | A video's storage path is always `svc/<creator>/<video>.mp4`. | SVC-18 | media test | pass |
| 9 | Hobby guards: 100 MB files, 0.3 GB store (the 1 GB Hobby limit is per account), 8 GB of reads a month (counted in Neon), never-scheduled videos removed after 3 days. | SVC-17, SVC-19 | media test | pass |
| 10 | "Post now" / "Schedule" stores the creator's choices and the moment they agreed. A draft is never posted. | SVC-24 | media test + rehearsal 4e | pass |
| 11 | Deleting a creator removes their posts, attempts, videos, accounts and creator row in one step. It only runs while they are marked "deleting", and running it twice is harmless. | SVC-36 | media test + rehearsal 4e | pass |
| 12 | The schema change only adds things. Existing rows count as the owner's (`origin='pipeline'`, no creator). Nothing is dropped or renamed. | data model | rehearsal 1–1f, 5, 6 on live Neon inside a transaction that was rolled back | pass |
| 13 | Facebook and Instagram posting is unchanged. | SVC-35 | all `social-*` tests, plus the full suite against main | see the commit/report |
| 14 | A live v1 token decrypts with the production key. | SVC-35 | rehearsal step 3 | **not run**: MASTER_KEY is not on this PC. Nightly live posting is the real proof (the GitHub MASTER_KEY was confirmed on 22 Dec). |

## Migration notes

- The tenancy DDL (`social-store.mjs` `DO $svc$` block) runs by itself the first time new code calls `ensureSchema`. This is normally the next publisher run after the push. It only adds things and checks the catalog first. Its lock wait is capped at 10 s, and on a timeout that run degrades and the next run retries. In the rehearsal it took about 2 s on the live tables (9 accounts, 41 publications).
- `svc_media`, `svc_deletion_requests`, `svc_blob_reads` and the `social_accounts → svc_creators` foreign key are created only once S1's `svc_creators` exists and the svc store is first used. Until then the store answers `svc_creators_missing` and creates nothing.
