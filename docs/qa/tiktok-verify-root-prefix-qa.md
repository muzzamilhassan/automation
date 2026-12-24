# TikTok URL-prefix verification for the site root (2026-12-24, T0)

**What happened.** In the TikTok portal (app "Quarry Studio", 7681985430409742356 → URL properties → URL prefix) we
added the site root twice:

| Entered | Stored by TikTok (the list's `title`) | Verify result |
|---|---|---|
| `https://quarry-studio.vercel.app/` | `https://quarry-studio.vercel.app/ /` | "We couldn't find your verification signature" |
| `https://quarry-studio.vercel.app` | `https://quarry-studio.vercel.app /` | "Request error: Something went wrong" (3×) |

The earlier, verified GitHub Pages prefix has a path (`…github.io/quarrystudio/`) and no `" /"`. TikTok's portal
appends `" /"` to a host-only prefix, and its checker requests `prefix + file`:

- `https://quarry-studio.vercel.app/ /tiktok….txt` → the path `/%20/tiktok….txt`. Our proxy sent that to `/login`
  (seen with curl: 307 → /login), so TikTok found no signature.
- `https://quarry-studio.vercel.app /tiktok….txt` → a host with a space: not a valid URL, never sent (the Vercel
  firewall shows no request from TikTok), so "Something went wrong".

The same failure on another root URL: https://discuss.streamlit.io/t/trouble-verifying-url-properties-for-tiktok-auth-in-streamlit-web-app/71594
(unanswered). TikTok does not follow redirects for this check (developer reports), so the file must answer 200 at the
exact path.

## Spec (EARS)

- **V1** WHEN a request path is `/%20/<name>.txt` (or `/ /<name>.txt`) AND `/<name>.txt` is listed in
  `SVC_VERIFY_FILES`, THE proxy SHALL serve `/<name>.txt` (a rewrite, status 200, no redirect, no session needed).
- **V2** Any other `/%20/…` path, an unlisted file, a nested path, a double-encoded space (`%2520`) or a dot-segment
  SHALL get today's answer (not public).
- **V3** The existing rules stay: top-level listed files are public, unlisted ones are not, `SVC_VERIFY_FILES` accepts
  only `/<letters, digits, _ or ->.txt`.

## QA

| # | Check | Type | Result |
|---|---|---|---|
| 1 | V1: `svcVerifyAlias('/%20/tiktokA.txt')` → `/tiktokA.txt` when listed; the proxy answers a rewrite to it with no cookie | automated | PASS (tests/svc-verify-alias.test.mjs) |
| 2 | V2: unlisted, nested, `%2520`, `..`, other folder → null, and the proxy keeps sending them to /login | automated | PASS |
| 3 | V3: existing svc-proxy tests green | automated | PASS: svc tests 269/269 incl. svc-proxy |
| 4 | Full suite; `next build` | automated | PASS: full npm test 4378 tests, 4373 pass, 0 fail; next build exit 0 |
| 5 | Live after deploy: `curl https://quarry-studio.vercel.app/%20/tiktokrzwdv9c1XZV6klOf68rtQGySKWgp5drl.txt` → 200, the 68-byte file | live | PENDING deploy |
| 6 | TikTok portal: Verify the `https://quarry-studio.vercel.app/ /` property | live | PENDING |
