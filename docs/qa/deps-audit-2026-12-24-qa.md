# Dependency security warnings — 24 Dec 2026

GitHub listed 45 open Dependabot alerts (3 critical, 19 high, 21 moderate, 2 low) across three lock files:
`package-lock.json` (root: pipeline + publisher), `studio/package-lock.json` (panel), `explainer/package-lock.json`
(the Remotion video renderer). All are indirect packages with a fixed version available.

## Done (root `package-lock.json`, patch/minor only, nothing added, removed or downgraded)

`npm update cross-spawn brace-expansion qs semver ws glob minimatch --package-lock-only`:

| Package | From → to | Alerts |
|---|---|---|
| cross-spawn | 7.0.6 → 7.1.2 | 1 critical, 2 high |
| brace-expansion | 1.1.18 → 1.1.22, 2.1.4 → 2.1.8 | 4 high, 2 medium |
| qs | 6.15.3 → 6.17.2 | 3 medium |
| semver | 7.8.5 → 7.8.6 | 1 medium |
| ws | 8.22.0 → 8.23.4 | 1 high |

Evidence: full `npm test` with the new lock file installed (`npm ci`): 4353 tests, 4348 pass, 0 fail, 5 skipped.

## Deliberately NOT done (and why)

| Where | Why not now | What it needs |
|---|---|---|
| root: `@vercel/blob` chain (zod via @vercel/cli-config / @vercel/oidc) | the fix is @vercel/blob **3.0** (major) — the creator uploads and the publisher's blob download use it | a tested upgrade with the S4 upload/preview tests and a real upload check |
| root: `exceljs` (unzipper, uuid) | npm's only "fix" is a *downgrade* to exceljs 1.7.0 | a newer exceljs release, or replace it |
| root: `npm audit fix` (broad) | it also *downgraded* gcp-metadata 8.1.4→8.1.2 and googleapis-common 8.0.3→8.0.1 (YouTube uploads) | not wanted |
| explainer (all its alerts) | the "safe" fix moves Remotion 4.0.524 → 4.0.551 and rspack **1 → 2** (major) — the long-video renderer, during a week of daily real-video checks | a renderer upgrade on its own, with a dry-run render compared to today's |
| studio (panel, 16 alerts incl. 1 critical cross-spawn) | this PC's npm refuses "remote" tarballs (`EALLOWREMOTE`, @tailwindcss/oxide-wasm32-wasi), so the panel lock file cannot be re-resolved here; the setting was not overridden | re-resolve on a machine/runner that allows it, then `next build` + panel e2e |

## QA

| # | Check | Result |
|---|---|---|
| 1 | Root lock file changes only the 5 packages above, all patch/minor, no add/remove/downgrade | PASS (lock diff compared package by package) |
| 2 | Full suite with the new root lock installed | PASS: 4348/4353, 0 fail |
| 3 | Studio and explainer lock files unchanged | PASS |
| 4 | After the push: next publisher / pipeline runs on main succeed | PENDING |
