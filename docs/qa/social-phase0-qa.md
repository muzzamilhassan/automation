# QA — Social distribution Phase 0 (issue #132)

Spec: `docs/superpowers/specs/2026-12-12-social-distribution-phase0-1-design.md` (Phase 0).
Goal: one pinned Meta Graph API version everywhere, plus proof that a Reel from the "autopost" app is publicly visible.

## Requirements (EARS, from the spec)

- **S0-1**: THE SYSTEM SHALL reference the Graph API version from one module only; WHEN any other repo code file contains a `graph(-video).facebook.com/v<N>` literal or a `'/v<N>.0/'` Graph request path, THE test suite SHALL fail.
- **S0-2**: THE pinned version SHALL have a published expiry at least 12 months after the merge date (v25.0 → 2028-07-29).
- **S0-3**: WHEN the constant is introduced, every existing FB/IG/Studio Graph call SHALL keep its path and parameters; only the version segment changes.
- **S0-4**: The issue SHALL record the app mode and one logged-out-visible Reel URL before Phase 2 starts.

## QA rows

| # | Req | Check (plain English) | Type | How |
|---|---|---|---|---|
| 1 | S0-1 | Searching all code files (root scripts, `lib/`, `longvideo/`, `scripts/`, `studio/app`, `studio/lib`, `studio/components`) finds no Graph URL with a version in it except inside the version module | automated | `node --test tests/graph-version.test.mjs` |
| 2 | S0-1 | The scan test really catches a bad file: a temp file containing `graph.facebook.com/v20.0` and one containing `path: '/v20.0/123/videos'` are both reported | automated | same test, fixture case |
| 3 | S0-2 | The module exports `GRAPH_VERSION = 'v25.0'` and an expiry date at least 12 months after today | automated | same test |
| 4 | S0-3 | Each edited file differs from `origin/main` only in how the version is spelled (import + `${GRAPH_VERSION}`), nothing else | manual | `git diff origin/main --stat` + read the diff |
| 5 | S0-3 | Root code and Studio code read the same value (Studio canonical file, root re-export shim, the artifact-store pattern) | automated | same test compares both exports |
| 6 | S0-3 | Studio still builds | automated | `npm run build` in `studio/` (or `next build` type-check if a full build is not possible offline) |
| 7 | — | The full repo test suite stays green | automated | `npm test` |
| 8 | S0-3 | A real read-only Graph call with the new version works (`me/accounts` lists the 5 Pages) | manual, live | scratchpad script, token never printed |
| 9 | S0-4 | App Mode of "autopost" recorded in #132 (Development or Live) | manual, owner | developers.facebook.com → My Apps → autopost, or the Meta devtools connector |
| 10 | S0-4 | One Reel posted to Reliq North **only after the owner's go**, opened in a logged-out browser and seen; URL + screenshot in #132 | manual, owner | `node fb-crosspost.mjs <video.mp4> quotequarry` |
| 11 | S0-4 | 2-3 older reels opened logged-out; visible yes/no noted in #132 | manual, owner | browser |

## Evidence (2026-12-13, worktree `worktree-social-distribution` on base `f3eb0ca`)

| # | Result | Evidence |
|---|---|---|
| 1 | ✅ PASS | `node --test tests/graph-version.test.mjs` → 4 pass, 0 fail (scan over every code file, 144 ms) |
| 2 | ✅ PASS | Fixture case flags 3/3 bad lines (graph URL, graph-video URL, `path: '/v20.0/…'`), 0 on the good lines incl. `graph.threads.net/v1.0`. Red check: the detector run on the **unedited HEAD blobs** of the 9 files flags 23 lines (22 URLs + the `path:` option) |
| 3 | ✅ PASS (with note) | `GRAPH_VERSION='v25.0'`, `GRAPH_VERSION_EXPIRES='2028-07-29'` (≈ 19 months after merge). The test fails only when the version is **expired** and warns under 120 days; a hard "≥ 12 months" assertion would turn CI red by date alone, so S0-2's 12-month rule is checked here at merge time instead |
| 4 | ✅ PASS | `git diff --stat`: 10 files, 36 insertions / 25 deletions — every hunk is an import line, a `${GRAPH_BASE}` / `${GRAPH_VERSION}` swap, the `accounts-health` header comment, or the import-parked fixture line. No path/param changes |
| 5 | ✅ PASS | Test S0-3: root shim `lib/social/graph-version.mjs` and `studio/lib/graph-version.mjs` export identical values |
| 6 | ✅ PASS | `npx next build` in `studio/` (fresh `npm ci` in the worktree) completed; all routes listed |
| 7 | ✅ PASS (no regressions) | Full `npm test`: baseline (untouched `HEAD` in a throwaway worktree) **22 fail**; after this change **17 fail**, and every one of the 17 is also in the baseline list → **0 new failures**. The 5 fewer are source-regex tests that expect `\n`; this checkout uses `core.autocrlf=true` (CRLF), and the edited files are LF in the working copy (git stores LF either way). One real regression found and fixed: `tests/import-parked.test.mjs` copies `studio/lib/data.mjs` into a fixture tree and now also copies `graph-version.mjs` |
| 8 | ✅ PASS | Live, read-only, through the edited `checkFacebook()` with `GRAPH_BASE=https://graph.facebook.com/v25.0`: state `ok`, 5 Pages listed, 4 with linked IG (token never printed) |
| 9 | ✅ DONE (changed approach) | Owner confirmed "autopost" was in **Development** mode (dashboard: "Publish — Unpublished"). It cannot be published: its Publish button is disabled ("not all requirements are complete") because of unused use cases (Catalog needs a verified business portfolio; Embed/Threads untested) and Meta does not allow removing use cases. Owner approved a **new minimal app "Quarry Studio"** (Business type, use cases: Manage everything on your Page + Instagram only, no business portfolio). Creation wizard showed "No requirements identified"; only blocker was a privacy URL. Accurate pages published (owner go) at `muzzamilhassan.github.io/quarrystudio/meta-privacy.html` and `/data-deletion.html`; app **Published** ("Your app was successfully published"). Permissions added in the use cases: pages_show_list, pages_read_engagement, pages_manage_posts, instagram_basic, instagram_content_publish. Consent: all current and future Pages + IG accounts (owner instruction) |
| 10 | ✅ PASS | First test via autopost (Development mode): https://www.facebook.com/reel/2707851349687545/ → logged-out Playwright (mobile): **"Sorry, this content isn't available right now"**; control (Reliq North Page) loads logged-out → hidden by app mode. Second test via **Quarry Studio**, `video_reels` start→rupload→finish (PUBLISHED): https://www.facebook.com/reel/1016129171044827/ → logged-out Playwright (mobile): title "The library at dawn… \| Reliq North \| Facebook", 6 video elements, playing — **publicly visible** |
| 11 | ✅ PASS | The old autopost Reel stays hidden after the new test; `fb-dedupe.mjs` dry run: 498 reels across the 4 Pages, 0 duplicates. Finding for Phase 2: Page `/videos` upload needs `publish_video` ("(#100) No permission to publish the video"); the `video_reels` endpoint works with pages_manage_posts — the spec's choice |

Side note: PLAN T1 ("`execFileSync` not imported in `yt-daily.mjs`") is already fixed — `yt-daily.mjs:9` imports it.
