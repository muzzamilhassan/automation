# Public pages: the "private until TikTok's review" notice follows the audit flag (2026-12-24)

S10 found (docs/qa/svc-public-service-qa.md, runbook): the notice "TikTok posts are private until TikTok completes
its review of Quarry Studio." is fixed text on `/welcome` and `/app/sign-in`, so setting `SVC_TIKTOK_AUDITED=on`
after TikTok's audit would leave a false sentence on the public pages. The creator home (`/app`) already hides it
(it reads `tiktokAudited` from `/api/svc/me`).

## Spec (EARS)

- **B1** WHILE `SVC_TIKTOK_AUDITED` is not `on` (unset, empty, `off`, anything else), `/welcome` and `/app/sign-in`
  SHALL show the notice exactly as today.
- **B2** WHEN `SVC_TIKTOK_AUDITED` is `on` (trimmed, any case), `/welcome` and `/app/sign-in` SHALL NOT show it;
  `/welcome` keeps its "Free public beta." note.
- **B3** The creator home keeps its existing rule (hidden when `tiktokAudited`).
- **B4** The Terms text is NOT changed here: it is a versioned legal document (`SVC_LEGAL_VERSION`); updating it at
  audit time needs a new version, so the runbook keeps that as an owner step.
- **B5** One helper decides (`svcTiktokAudited` / `svcBetaBanner` in `studio/lib/svc/svc-legal.mjs`), matching the
  rule already used by `svc-auth.mjs` and `svc-tiktok-connect.mjs`.

Note: `/welcome` is a static page, so after changing `SVC_TIKTOK_AUDITED` in Vercel a redeploy is needed (Vercel
applies env changes to new deployments only — the same is true for every env change).

## QA

| # | Check | Type | Result |
|---|---|---|---|
| 1 | B1/B2/B5: `svcBetaBanner()` returns the exact sentence for unset/empty/off/yes, and null for on / ON / " on " | automated | PASS (tests/svc-beta-banner.test.mjs) |
| 2 | B1/B2: `/welcome` and `/app/sign-in` render the notice only through `svcBetaBanner()` (settings read inside svc-legal, the existing public-page rule) | automated | PASS |
| 3 | B3/B4: creator home rule and Terms text unchanged; existing svc public-site tests green | automated | PASS: svc tests 266/266 incl. svc-public-site (one assertion updated to the helper) |
| 4 | Full suite no new failures; `next build` passes | automated | PASS: full npm test 4372 tests, 4367 pass, 0 fail; next build exit 0 (/welcome static, /app/sign-in dynamic) |
| 5 | After a deploy (flag unset today): `/welcome` and `/app/sign-in` still show the notice (live) | live | PENDING deploy |
