# Repo clean-up: what was removed, and the checks

Owner's order, 29 Dec 2026: "remove all unnecessary and unwanted stuff", and "yes start deleting the old demos and unused scripts".
Everything is still in git. The tag `before-cleanup-2026-12-29` is the state before step 1. To get one file back:
`git checkout before-cleanup-2026-12-29 -- <file>`

## Step 1: old demos and unused scripts
| Removed | Why |
|---|---|
| `hf-out/`, `hf-proof/`, `colab/`, `colab-driver-v5.py`, `longvideo/demo/`, `longvideo/urdu-demo/` | finished demos and one-time tests |
| Jobs `hyperframes-proof`, `demo-video`, `codeberry-video`, `storybook-single-render-proof`, `visual-baseline-m0` | started by hand or by a test branch only, last used between Sep and 25 Dec, their work is done |
| `add-yt-channel`, `oauth-one`, `oauth-reauth-qq`, `backfill-channels` | the admin panel connects channels now |
| `competitor-scan` | the daily rival check does this now |
| `pinterest-publisher`, `yt-unfunnel`, `studio-checklist`, `register-fonts-windows`, `download-review-audio`, `build-music-menu` + its menu, `tiktok-brand-kit`, `watch-runs.sh` | nothing calls them |
| `longvideo/make-demo`, `make-teacher-demo`, `make-tech-demo`, `make-tech-video` + its fallback, `make3.sh`, `make3v2`, `stage-docv2`; `hyperframes/render-codeberry`, `render-hybrid`, `gen-pack` | makers of the old demos (and `hyperframes/briefs/`, their texts) |

Kept, because something still uses it: `hf-proof/assets/luxury-pad-01.mp3` (moved to `hyperframes/assets/`), `hyperframes-create` (a page in the admin panel starts it), `sync-template-registry.mjs` (copies templates to the database), `scripts/visual-baseline*` (the motion measuring uses it).

| # | Check | Result |
|---|---|---|
| 1 | Search the repo for the name of each removed file | PASS 29 Dec: only old notes in docs/ and two .gitignore lines |
| 2 | Full test suite, before and after | PASS 29 Dec, local: the same 5 test files fail before and after (this copy has no installed packages), nothing new |
| 3 | Every script that a remaining job starts still exists | PASS 29 Dec: none missing, no import points to a removed file |
| 4 | Test Suite job on GitHub after the push | PASS 29 Dec, run 52529328064 |
| 5 | The next Channel Autopilot run after the push ends well | PASS 29 Dec, run 52532013749 (and Social publisher 52531251016) |

## Step 2: the 12 channels that were never started (owner yes, 29 Dec)

Removed from `lib/brands.json` and `yt-brands/` (entries, avatars, banners, watermarks), with the old import script, its test and the old 15-channel guide. Restore point: tag `before-parked-channels-removed-2026-12-29`. Not touched: the YouTube channels themselves and their saved sign-ins in GitHub.

| # | Check | Result |
|---|---|---|
| 6 | The database holds nothing for these 12 | PASS 29 Dec: no row in any table |
| 7 | Full test suite | PASS 29 Dec, local: only the 5 known files fail (packages missing in this copy) |
| 8 | Test Suite job on GitHub | PASS 29 Dec, run 52538582411 |
| 9 | The next Channel Autopilot run ends well | PASS 29 Dec: every half-hour run since then ended well, for example 52603121055 and 52608462521 |
