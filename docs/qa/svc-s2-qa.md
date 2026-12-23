# QA — Public service slice S2: the public site (issue #132)

Spec: `docs/superpowers/specs/2026-12-23-quarry-studio-public-service-design.md` (D13, D11, N2 as changed to Vercel Hobby on 23 Dec, N4, N6, N7, SVC-17, SVC-19, SVC-38).
Goal: a real product website for Quarry Studio that TikTok's reviewers can read signed out: what it does, who runs it, the beta banner, and visible Privacy / Terms / Data deletion links.

## What S2 built

| Page | File | What it shows |
|---|---|---|
| `/welcome` | `studio/app/welcome/page.js` | Product home: beta banner (N7), what it does, 4 steps, the TikTok post-screen rules, who it's for, beta limits, data in short, who runs it, "Sign up with Google" → `/app/sign-in` |
| `/privacy` | `studio/app/privacy/page.js` | Privacy Policy (12 sections) |
| `/terms` | `studio/app/terms/page.js` | Terms of Service (13 sections) |
| `/data-deletion` | `studio/app/data-deletion/page.js` | How to delete: in app, disconnect TikTok, email, Facebook, what stays, check a request |
| `/data-deletion/status/<code>` | `studio/app/data-deletion/status/[code]/page.js` | The code (16 chars A-Z0-9, any case) and what happens next. No lookup, no personal data. Bad code → not-found page |

All wording lives in `studio/lib/svc/svc-legal.mjs` (one source, tested). Frame and footer: `studio/components/svc/PublicPage.js`, `studio/components/svc/PublicFooter.js`.

## What S1 / the lead must do (S2 may not touch these files)

1. **Open the pages signed out** (`studio/lib/public-paths.js` or S1's `isSvcPublicPath` in `studio/lib/svc/svc-paths.mjs`, used by `studio/proxy.js`):
   - `/welcome`, `/privacy`, `/terms`, `/data-deletion` (exact match)
   - `/data-deletion/status/*` (prefix `/data-deletion/status/`)
2. **Render them without the panel frame**: `studio/lib/safe-next.mjs` `isBarePath()` must return true for the same 4 paths and the `/data-deletion/status/` prefix (spec D2). Without this the panel `AppShell` mounts, calls `/api/me`, and sends signed-out visitors to `/login`.
3. **Signed-out `/`** → rewrite to `/welcome` (spec D2 step 2).
4. `/app/sign-in` (S1) is the target of every "Sign up with Google" / "Sign in" link.

## Env (Vercel, all optional)

| Name | Used for | If unset |
|---|---|---|
| `SVC_SUPPORT_EMAIL` | Public support address (N4: the new dedicated Gmail) on every page, as a mailto link | Falls back to the `SVC_SUPPORT_EMAIL_DEFAULT` constant in `svc-legal.mjs` (**empty placeholder today: the support Gmail doesn't exist yet**; set it there in one line, or set this env). Empty → "the support email address (coming soon on this page)" and footer "Contact: support email coming soon". Malformed values are ignored the same way |
| `SVC_OPERATOR_NAME` | Operator name | `Muzzamil Hassan` (N4) |
| `SVC_LEGAL_EFFECTIVE_DATE` | "In effect from" date (YYYY-MM-DD) | `SVC_LEGAL_VERSION` (`2026-12-23`) |
| `SVC_GOVERNING_LAW` | Terms → Governing law, e.g. `Pakistan` | "the laws of the place where the operator lives" |

`SVC_OPERATOR_EMAIL` (the owner's private sign-in address) is **never** shown. The pages are static: after changing any of these, redeploy.

## QA rows

| # | Req | Check (plain English) | Type | How |
|---|---|---|---|---|
| 1 | N4 | Pages name the operator as an individual developer (not a company) who also uses Quarry Studio for the developer's own channels; no gendered pronouns | automated | `node --test tests/svc-public-site.test.mjs` |
| 2 | N4 | Support email is one value: `SVC_SUPPORT_EMAIL`, else the `SVC_SUPPORT_EMAIL_DEFAULT` constant; empty or malformed shows the placeholder, never an `@` | automated | same |
| 3 | no secrets | `SVC_OPERATOR_EMAIL`, `MASTER_KEY` and other secret values never appear in page content; S2 files hard-code no personal email | automated | same |
| 4 | N7 | Banner text is exactly "TikTok posts are private until TikTok completes its review of Quarry Studio." and shows on `/welcome` | automated | same |
| 5 | D13 | Privacy covers: operator + contact; Google email/name/picture; TikTok open_id/nickname/avatar/tokens; scopes `user.info.basic`, `video.publish`; videos, captions, post records; purpose; Neon, Vercel Blob, AES-256-GCM; retention (right after posting, leftovers 24 h, 3 days unscheduled, 30 days); revoke path; no sale, no ads; processors TikTok, Google, Meta, Vercel, Neon, GitHub; the Meta callback `/api/svc/meta/data-deletion` | automated | same |
| 6 | D13/N6 | Terms cover: as-is beta, free with no paid plans/payments/ads, TikTok only, 50-creator cap, private-until-audit, video limits (100 MB), small shared storage, own accounts only, acceptable use, user owns content, every post is the user's decision, suspension, no guarantee, not affiliated, governing law | automated | same |
| 7 | D11 | Deletion page covers in-app delete (type DELETE), disconnect (app and TikTok settings), email, Facebook, what stays on TikTok, status link | automated | same |
| 8 | D11 | Status page accepts 16-char A-Z0-9 codes (any case, shown upper-case); anything else is the not-found page | automated + manual | test; `next start` check below |
| 9 | SVC-38 | Footer has plain visible links to Privacy, Terms and Data deletion on every public page, at desktop and phone width (no menu) | automated + manual | test; Playwright `isVisible()` on both widths |
| 10 | SVC-38 | Every public page returns 200 with no session | manual (needs S1) | after S1: `curl -I` each path on the deploy, signed out |
| 11 | D1.3 | S2 files in `lib/svc`, `components/svc` import only `react`, `next/*`, `lucide-react` and svc modules | automated | same test (S1's `svc-boundary` test will also cover it) |
| 12 | — | Studio builds | automated | `cd studio && npx next build` |
| 13 | SVC-40 | Full suite: no new failures against main | automated | `npm test` on branch vs clean `origin/main` |
| 14 | — | Pages pass axe WCAG 2 A/AA checks | manual | Playwright + `@axe-core/playwright` (desktop) |
| 16 | N2 (Hobby) | 100 MB files, delete right after posting, 3-day unscheduled expiry on `/welcome` and `/terms`; no "250 MB"/"14 days" anywhere; no paid tier promised | automated + manual | test; Playwright text check |
| 17 | N1/N4 | Privacy and Terms say: free public beta, TikTok only for creators, individual developer | automated + manual | test; Playwright text check |
| 15 | owner | Owner reads `/privacy` and `/terms` and confirms every claim (TikTok description rule: "owner checks every claim") | manual, owner | before T0/T3 |

## Evidence (2026-12-23, branch rebased on `0e526d53`)

Manual rows ran against a local `next dev --webpack` of this commit in a **scratch copy** whose `public-paths.js` / `isBarePath` had a temporary QA-only stand-in for S1 (never committed; S1 owns those files). Screenshots: `C:\Users\hp\AppData\Local\Temp\claude\s\969279142629\scratchpad\svc-s2\<page>-<desktop|phone>.png`.

| # | Result | Evidence |
|---|---|---|
| 1–7, 11, 16, 17 | PASS | `node --test tests/svc-public-site.test.mjs` → 32 pass, 0 fail (new tests RED first: 3 failing on the Hobby limits, 4 on pronouns / support constant / placeholder / TikTok-only) |
| 8 | PASS (note) | `ABCD1234EFGH5678` (and lower case) shows the code; `/data-deletion/status/bad-code` shows "Page not found" + `noindex`, no code echoed, but **HTTP 200** (root `app/loading.js` streams first; Next 16 keeps 200 after streaming starts) |
| 9 | PASS | Playwright 1366×900 and 390×844, signed out: footer `/privacy`, `/terms`, `/data-deletion` `isVisible()` true on all 5 pages; no panel shell; no horizontal scroll |
| 10 | PENDING S1 | needs S1's public paths + bare rendering on main, then `curl -I` on the deploy |
| 12 | PASS | `npx next build` exit 0; `/welcome`, `/privacy`, `/terms`, `/data-deletion` static (○), `/data-deletion/status/[code]` dynamic (ƒ) |
| 13 | PASS | `npm test` after rebase on `0e526d53`: branch 3838 tests, 3826 pass, 9 fail; `origin/main` 3806 tests, 3794 pass, 9 fail; the same 9 failing tests on both (none new; pre-existing: factory/storyteller prompt pins, owner-route EARS, slot time, bundled ffprobe) |
| 14 | PASS | axe wcag2a+wcag2aa: 0 violations on all 5 pages at both widths |
| 16, 17 | PASS | Playwright body text: banner on `/welcome` + `/terms`; "TikTok only" on welcome/privacy/terms; "100 MB" on welcome/terms; no "250 MB", "14 days" or `@` on any page |
| 15 | OPEN (owner) | owner reads `/privacy` and `/terms` |
