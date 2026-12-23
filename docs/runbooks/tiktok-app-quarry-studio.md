# Runbook: the "Quarry Studio" TikTok app (public creator service)

This runbook is for the owner. It covers getting the TikTok app **Quarry Studio** approved so that outside creators can post their own videos to their own TikTok accounts through https://quarry-studio.vercel.app. It follows the rollout steps T0–T6 of the spec. Tracked in issue #132.

- Spec: `docs/superpowers/specs/2026-12-23-quarry-studio-public-service-design.md` (Rollout, D7, "Honest limits and risks").
- Whole-service QA: `docs/qa/svc-public-service-qa.md`.
- Demo script: `e2e/svc-demo.spec.mjs` (config `e2e/svc-demo.config.mjs`).
- This repo is **public**. Never paste a key, a secret or a private email address into this file, an issue or a commit. Placeholders look like `<THIS>`.

## 0. Your to-do list, in order

| # | Step | Section | Time |
|---|---|---|---|
| 1 | **Choose the support email** and put it on the site (TODO below) | 1 | 10 min |
| 2 | Deploy the current `main` (manual `vercel --prod`, as always for Studio) | 2 | 10 min |
| 3 | **T0**: fill in the app, add the two products and two scopes, verify the URL prefix | 3 | 45 min |
| 4 | **T1**: create the sandbox, add your TikTok account(s), put the sandbox keys in Vercel and GitHub | 4 | 30 min + up to 1 h wait |
| 5 | **B**: sign in at `/app`, connect TikTok, upload, post one private video; turn on `SVC_PUBLISH` | 5 | 30 min |
| 6 | **T2**: record the demo video with the script | 6 | 30 min |
| 7 | **T3**: open sign-up, run the pre-submit checklist, paste the texts, upload the video, press Submit | 7 | 30 min |
| 8 | T4–T6: production keys after approval, then the Content Posting audit, then `SVC_TIKTOK_AUDITED=on` | 8 | later |

Nothing here needs a business, a paid plan or a custom domain, unless TikTok refuses the `vercel.app` address (section 3.4).

### 1. TODO (owner): the support email

> **TODO (owner):** the support address does not exist yet (decision N4: "a new dedicated support Gmail").
> 1. Create the Gmail account.
> 2. In Vercel → project `quarry-studio` → Settings → Environment Variables, add `SVC_SUPPORT_EMAIL` = `<the new support address>` (Production and Preview), then redeploy.
> 3. Check https://quarry-studio.vercel.app/privacy shows it as a mailto link and the footer no longer says "support email coming soon".
>
> Until then every public page shows "support email coming soon". TikTok's reviewers expect a working contact, so do this before T3.
> Do **not** use your private sign-in address: that one is `SVC_OPERATOR_EMAIL` and is never shown.

## 2. Before T0: the site must be live

1. Deploy `main` the usual way (clean worktree of `origin/main`, `cd studio`, delete any `studio/.env.local`, `vercel --prod --yes`).
2. Open these signed out (a private window). Each must load, with **Privacy**, **Terms** and **Data deletion** visible in the footer (no menu):
   - https://quarry-studio.vercel.app/welcome
   - https://quarry-studio.vercel.app/privacy
   - https://quarry-studio.vercel.app/terms
   - https://quarry-studio.vercel.app/data-deletion
3. Read `/privacy` and `/terms` once and check every claim is true (S2 QA row 15). TikTok shows your app description to users, and the reviewer reads these pages.

**Which address is "the website".** TikTok: "Your website URL cannot be a landing page or login page." While `SVC_OPEN` is off, a signed-out visit to `/` goes to the panel's `/login` (S1 decision). So in the portal use **`https://quarry-studio.vercel.app/welcome`** as the website URL. It is the full product page whatever `SVC_OPEN` says. After T3 (`SVC_OPEN=on`), `/` also shows `/welcome`.

## 3. T0: the app details, products, scopes and URL verification

App: **Quarry Studio**, id `7681985430409742356`, owned by you as an individual (TikTok says individual ownership is "not recommended for real app integrations", but it is allowed). The old org app **autoposts** stays unused; its keys (`TIKTOK_CLIENT_KEY/SECRET` in `.env`) are never read by the service.

Claude can drive the browser while you type the password (see the browser how-to in memory: plain `chrome.exe` with a debug port; Google and TikTok refuse Playwright's own browser). Claude must not log in for you.

### 3.1 App details

1. Go to https://developers.tiktok.com → **Manage apps** → **Quarry Studio**. Make sure the toggle next to the name says **Production**.
2. **App icon**: 1024 × 1024 px, PNG or JPG, at most 5 MB. Clear, not like any well-known brand's icon, and it must match the name.
3. **App name**: `Quarry Studio` (no social network names in it).
4. **Category**: the closest to "video / creator tools" the list offers.
5. **Description** (shown to users on TikTok's consent screen). Check every claim, then paste:

   > Quarry Studio (https://quarry-studio.vercel.app) is a web app for video creators, in a free public beta. Anyone can sign up with Google, connect their own TikTok account, upload a short video they made, and publish it to their TikTok account now or at a time they choose. Every post is created and confirmed by the creator in our composer, which shows their TikTok nickname, a preview, TikTok's privacy options with no default, comment/duet/stitch settings, commercial-content disclosure, an AI-generated label and TikTok's Music Usage Confirmation. Creators can disconnect and delete their data at any time. The app is run by an individual developer, who also uses it for the developer's own channels.

6. **Terms of Service URL**: `https://quarry-studio.vercel.app/terms`
7. **Privacy Policy URL**: `https://quarry-studio.vercel.app/privacy`
8. **Platforms** → tick **Web** → **Website URL**: `https://quarry-studio.vercel.app/welcome` (section 2).
9. Press **Save**.

### 3.2 Products and scopes

1. **Add products** → add **Login Kit** and **Content Posting API**. Remove every other product (unused products delay the review).
2. **Login Kit** → Web → **Redirect URI**: `https://quarry-studio.vercel.app/api/svc/tiktok/callback` (exactly this; the code sends only this one).
3. **Content Posting API** → turn **Direct Post** on. We do not use drafts (`video.upload`).
4. **Scopes**: exactly **`user.info.basic`** and **`video.publish`**. Remove any other scope.
5. **Webhooks** tab → **Callback URL**: `https://quarry-studio.vercel.app/api/svc/tiktok/webhook` → **Test URL** → **Send**. Our endpoint answers 200 to anything (it ignores events until the keys are set) → **Save changes**. The event we act on is `authorization.removed`.
6. **Save**.

### 3.3 URL properties: verify the URL prefix

TikTok asks for URL verification on apps created after 2024-09-09, and before the Content Posting API can be used.

1. App page → **URL properties** (or Development configuration → **Verify properties**). Make sure you are in **Production** mode.
2. Choose **URL prefix**, enter `https://quarry-studio.vercel.app/` → **Verify**. TikTok shows a **signature file** to download (a `.txt` file).
3. Give the file to Claude (or do it yourself):
   1. Copy it to `studio/public/<the file name>` and commit it to `main`. It is a public check file, not a secret.
   2. In Vercel add `SVC_VERIFY_FILES` = `/<the file name>` (leading slash, comma-separated if there are several). Only names like `/tiktokAbC123_x.txt` are allowed: letters, digits, `_`, `-`, ending `.txt`, at the top level. If TikTok's file name has other characters (for example a dot in the middle), stop and ask Claude: the rule in `studio/lib/svc/svc-paths.mjs` would need a one-line change.
   3. Deploy. Check in a private window that `https://quarry-studio.vercel.app/<the file name>` shows the file's text.
4. Back in the portal press **Verify**.

### 3.4 If TikTok refuses the `vercel.app` address

This is the spec's biggest unknown ("Honest limits and risks"). If the URL prefix verification is refused for `quarry-studio.vercel.app`:

1. Stop. Don't submit. This reopens owner decision 1 ("web address stays quarry-studio.vercel.app").
2. The fix is your own domain, about **$10–15 a year** (any registrar). Then:
   1. Vercel → project → Settings → **Domains** → add the domain and follow its DNS steps.
   2. Verify the domain in the TikTok portal (method **Domain**).
   3. Ask Claude to change the two places the address is written in code: `SVC_SITE_URL` in `studio/lib/svc/svc-legal.mjs` and `TIKTOK_REDIRECT_URI` in `studio/lib/svc/tiktok-api.mjs` (tests pin both), and redeploy.
   4. Google Cloud: add `https://<domain>/api/svc/auth/google/callback` as a redirect URI (Google sign-in builds its redirect from the address the visitor used).
   5. Redo 3.1 (Terms, Privacy, website), 3.2 (redirect, webhook) with the new domain.

## 4. T1: the sandbox

TikTok: apps that were never approved must show the integration **in a sandbox** in the demo video.

1. App page → switch the toggle next to the app name to **Sandbox** → **Create Sandbox** → name `quarry-studio-review`, clone the Production draft → **Confirm**.
2. Check the sandbox has the same products, scopes, redirect URI and webhook as 3.2 → **Apply changes**.
3. **Sandbox settings** → **Target users** → **Add account** → log in with **your own** TikTok account and agree to the Developer Terms. Up to 10 accounts you own; it can take up to an hour to show. Use only accounts you own (never a client's).
4. In the TikTok app, set that account to **Private account** (Settings and privacy → Privacy). Until the audit TikTok only lets unaudited apps post to private accounts ("unaudited_client_can_only_post_to_private_accounts").
5. Copy the **sandbox** Client key and Client secret, and put them in (see the table in section 9):
   - Vercel: `SVC_TIKTOK_CLIENT_KEY`, `SVC_TIKTOK_CLIENT_SECRET` (Sensitive), `SVC_TIKTOK_ENV` = `sandbox`.
   - GitHub → repo → Settings → Secrets and variables → Actions → **Secrets**: `SVC_TIKTOK_CLIENT_KEY`, `SVC_TIKTOK_CLIENT_SECRET` (same values).
   - Leave `SVC_TIKTOK_AUDITED` **unset** in both places.
6. Redeploy Vercel (env changes need a deploy).
7. Only if connecting fails at the very end with an exchange error: set `SVC_TIKTOK_PKCE` = `off` in Vercel, redeploy, connect again. (TikTok's web Login Kit page doesn't mention PKCE; S6 sends it and keeps this switch as a fallback.)

## 5. Step B: your first private post

1. Open https://quarry-studio.vercel.app/app/sign-in, tick the box, **Continue with Google** with the address in `SVC_OPERATOR_EMAIL` (you become the operator and are active even while sign-up is closed).
2. **Accounts** → **Connect TikTok** → log in as the sandbox target user → **Authorize**. You come back to Accounts with your TikTok name.
3. **Home** → **Choose a video** → a short MP4 you made (≤ 100 MB, ≤ 10 min).
4. **New post** → **Continue to the post settings** → choose "Only me", press **Post now**.
5. GitHub → repo → Settings → Secrets and variables → Actions → **Variables**: `SVC_PUBLISH` = `on`. (Until then creator posts wait as "On hold".)
6. Within about 20 minutes (or at once, if `SVC_DISPATCH_TOKEN` is set) My posts shows **Posted**, and the video is on your TikTok profile as private.
7. Then disconnect and connect again once, and remove the app in TikTok (Settings and privacy → Security → Manage app permissions) to see the webhook work: Accounts shows the account gone (S6 QA row 22).

## 6. T2: record the demo video

TikTok wants 1–5 videos, each at most 50 MB, showing the **complete end-to-end flow** on the **same domain as the website URL**, with every product and scope used, in the sandbox.

**Use a separate Google account for the recording** (not your operator address): the last step deletes the account. While `SVC_OPEN` is off that account is waitlisted, so after its first sign-in open `/svc-admin` in the panel and press **Approve** for it. It connects the same sandbox TikTok account (disconnect it from your operator account first, because one TikTok account belongs to one Quarry Studio account).

1. Start a plain Chrome with a debug port and a fresh profile (Google refuses Playwright's browser):

   ```
   "C:\Program Files\Google\Chrome\Application\chrome.exe" --user-data-dir="%TEMP%\svc-demo-profile" --remote-debugging-port=9337 --remote-debugging-address=127.0.0.1 --no-first-run --no-default-browser-check --start-maximized about:blank
   ```

2. From the repo root (Git Bash), with the test video at hand:

   ```
   SVC_DEMO=1 SVC_DEMO_CDP=http://127.0.0.1:9337 SVC_DEMO_VIDEO="C:/path/to/demo.mp4" \
   SVC_DEMO_DELETE=1 SVC_DEMO_WAIT_POSTED_MIN=25 \
   npx playwright test -c e2e/svc-demo.config.mjs
   ```

   Without `SVC_DEMO=1` the test is skipped. It is never part of `npm test` or `npm run e2e`.
3. A new window opens in that Chrome and the script walks the flow with captions at the bottom. **You** do two things when it says so in the terminal:
   - the Google sign-in (it waits up to 10 minutes; `SVC_DEMO_LOGIN_MIN` changes that);
   - the TikTok login and **Authorize**. Pause on TikTok's consent screen for 2–3 seconds so the two permissions are readable.
   The script never types a password.
4. What the video shows, in order:
   1. `/welcome` signed out, the beta banner, and the Privacy / Terms / Data deletion pages opened from the footer;
   2. sign-in: agree to Terms and Privacy → Google;
   3. Accounts → Connect TikTok → TikTok's login and consent (exactly `user.info.basic` and `video.publish`) → back with the TikTok name;
   4. upload a video;
   5. New post → the composer: TikTok nickname, preview, privacy with no default (only "Only me" before the audit), comment/Duet/Stitch unchecked, commercial disclosure with "Your brand" and "Branded content" labels and the private block, the AI label, an editable caption, Schedule shown, TikTok's consent sentence;
   6. **Post now** → "Processing can take a few minutes…";
   7. My posts with the status (with `SVC_DEMO_WAIT_POSTED_MIN=25` it waits for **Posted**);
   8. Disconnect (revokes at TikTok);
   9. Settings → type DELETE → Delete my account → the confirmation code.
5. The video lands in `e2e/.demo/quarry-studio-demo-<time>.webm` (git-ignored; never commit it: it shows your test account's email). The terminal prints the path and size.
6. If the portal refuses `.webm`, or the file is over 50 MB, convert it:

   ```
   ffmpeg -i e2e/.demo/quarry-studio-demo-<time>.webm -c:v libx264 -pix_fmt yuv420p -crf 30 -an e2e/.demo/demo.mp4
   ```

7. Add a **second short video** filmed on your phone: the private post on the TikTok profile, then TikTok → Settings and privacy → Security → Manage app permissions → Quarry Studio → Remove. This shows the post really arrived and how a user revokes access.
8. Close the Chrome window when done.

`SVC_DEMO_REHEARSAL=1` is a local dry run (localhost only, fake data, a red "REHEARSAL" banner). Never upload a rehearsal video.

## 7. T3: submit for review

### 7.1 Pre-submit checklist

- [ ] Support email set and shown on `/privacy` (section 1).
- [ ] `/welcome`, `/privacy`, `/terms`, `/data-deletion` load signed out; the three legal links are visible in the footer without a menu.
- [ ] You read Privacy and Terms; every claim is true.
- [ ] Vercel `SVC_OPEN` = `on` (sign-up open; the website and the demo show a working product, not a closed door). `SVC_MAX_CREATORS` = `50`.
- [ ] Google sign-in works for a stranger: Google Cloud OAuth consent screen **In production**, redirect URI `https://quarry-studio.vercel.app/api/svc/auth/google/callback` added (G1).
- [ ] App icon (1024 × 1024), name, category, description saved (3.1).
- [ ] Only Login Kit and Content Posting API (Direct Post on); only `user.info.basic` and `video.publish` (3.2).
- [ ] Redirect URI and webhook URL saved; webhook **Test URL** passed (3.2).
- [ ] URL prefix verified (3.3).
- [ ] Demo video(s): 1–5 files, each ≤ 50 MB, recorded on quarry-studio.vercel.app in the sandbox (6).
- [ ] Meta housekeeping (optional, no submission): Meta app → Settings → Basic → Data Deletion Request URL = `https://quarry-studio.vercel.app/api/svc/meta/data-deletion` (S8 owner step). Don't add a business portfolio or use cases.

### 7.2 App review texts (paste into "App review" → explain each product and scope)

**Login Kit — `user.info.basic`**
> Creators press "Connect TikTok" on the Accounts page of https://quarry-studio.vercel.app/app/accounts. We use user.info.basic only to show the connected account's display name and avatar on the account card and at the top of the post composer ("Posting to TikTok as …"), so the creator always sees which TikTok account a video will go to. We store the open_id to link the account to the creator's Quarry Studio account, and nothing else from the profile.

**Content Posting API (Direct Post) — `video.publish`**
> We use video.publish to publish a video the creator uploaded and then confirmed in our composer, to that creator's own TikTok account. Before anything is sent, the composer calls Query Creator Info on every open and shows the creator's nickname, a preview of the video, a privacy dropdown built only from the returned privacy_level_options with no default, Allow comment / Duet / Stitch unchecked (and disabled when the creator turned them off in TikTok), the commercial content disclosure with TikTok's labels, an AI-generated label checkbox, an editable caption and TikTok's Music Usage Confirmation (or Branded Content Policy) consent sentence. Nothing is sent to TikTok until the creator presses Post now or Schedule. A creator can schedule a post: they make every choice and consent at that time, and at post time we query creator info again; if their privacy choice is no longer offered or the video is now too long, nothing is posted and the creator is asked to confirm again. After posting we show that processing can take a few minutes, and we poll the post status and show it on the creator's "My posts" page. We add no watermark or branding. Creators can disconnect (we revoke the token) and delete their account and data at any time. The demo video shows the whole flow in the sandbox.

### 7.3 Reviewer test instructions (paste into the notes field, if the portal has one)

> 1. Open https://quarry-studio.vercel.app/welcome (signed out). The Privacy, Terms and Data deletion links are in the footer.
> 2. Press "Sign up with Google", tick the box and continue with any Google account. Sign-up is open in the beta (up to 50 creators).
> 3. Accounts → Connect TikTok. Note: until the app is approved, TikTok only lets the sandbox target users connect, so the demo video shows this step with our own sandbox account.
> 4. Home → Choose a video (MP4/MOV up to 100 MB) → New post → the composer. Every item of the Content Sharing Guidelines is on this screen.
> 5. Post now, or Schedule. My posts shows the status.
> 6. Accounts → Disconnect. Settings → type DELETE → Delete my account.
> Support: `<the support email from section 1>`.

### 7.4 How the product follows the Content Sharing Guidelines

Guidelines page "Last updated November 30, 2026", read 2026-12-23. Selectors are the stable ids the demo and the tests use.

| Guideline | What the creator sees | Where it is enforced | Test |
|---|---|---|---|
| W1 no watermark or branding | The video goes to TikTok as uploaded; nothing is drawn on it | publisher sends the stored bytes (`lib/social/adapters/tiktok.mjs`) | `tests/tiktok-adapter.test.mjs` |
| 1a show the creator's nickname | "Posting to TikTok as `<nickname>`" + avatar | `studio/components/svc/Composer.js` (creator-info fetched with `cache: 'no-store'` on every open) | `tests/svc-compose.test.mjs` row 19 |
| 1b creator can't post now → stop, "try again later" | Post disabled + "TikTok says this account can't post right now. Try again later." | `TEXT.cantPost` in `studio/lib/svc/svc-compose.mjs`; server refuses `cannot_post` | `tests/svc-compose.test.mjs` rows 22, 23 |
| 1c duration ≤ `max_video_post_duration_sec` | Post disabled with the length sentence; checked again at post time | `composeState` / `validateCompose` (`too_long`); adapter re-check | `tests/svc-compose.test.mjs`, `tests/tiktok-adapter.test.mjs` row 15 |
| 2 title editable | Caption box, ≤ 2,200 characters | `#tt-caption` | `tests/svc-compose.test.mjs` |
| 2b privacy dropdown, no default, only TikTok's options | "Who can see this video" starts at "Choose…" | `#tt-privacy` built from `privacyOptions` | `tests/svc-compose.test.mjs` rows 19–21 |
| 2c comment / Duet / Stitch unchecked; greyed out if disabled in TikTok | Three unchecked boxes | `#tt-comment`, `#tt-duet`, `#tt-stitch` | `tests/svc-compose.test.mjs`; adapter forces them off if TikTok disabled them |
| 3a commercial toggle off; on + nothing ticked → publish disabled | "Disclose commercial content"; Post disabled with "You need to indicate if your content promotes yourself, a third party, or both." | `#tt-commercial`, `#tt-yourbrand`, `#tt-branded`; `TEXT.noneSelected`; server `commercial_none` | `tests/svc-compose.test.mjs` row 21 |
| 3a labels | "Your photo/video will be labeled as 'Promotional content'" / "…'Paid partnership'" | `TEXT.labelPromotional`, `TEXT.labelPaidPartnership` | `tests/svc-compose.test.mjs` |
| 3b branded content can't be private | "Only me" disabled + "Branded content visibility cannot be set to private." | `TEXT.brandedPrivate`; server `brand_private`; adapter refuses | `tests/svc-compose.test.mjs`, `tests/tiktok-adapter.test.mjs` |
| 2 / 4 consent sentence above the button | "By posting, you agree to TikTok's Music Usage Confirmation" (with Branded content: "…Branded Content Policy and Music Usage Confirmation.") with links | `[data-testid=consent]`, `consentFor()`, `LINKS` | `tests/svc-compose.test.mjs` "consent sentence renders" |
| 5a preview | "Show the video" plays the upload | Composer preview (`/api/svc/media/<id>/preview`, owner only) | `tests/svc-media.test.mjs` SVC-18 |
| 5b preset text editable | The caption is never locked (pipeline captions too) | `#tt-caption` | `tests/svc-compose.test.mjs` |
| 5c upload only after express consent | Nothing goes to TikTok until **Post now** / **Schedule**; `consented_at` is set then; publisher refuses rows without it | `PATCH /api/svc/posts/[id]` with `consent:true`; publisher preflight | `tests/svc-posts-routes.test.mjs`, `tests/svc-publisher.test.mjs` row 8 |
| 5d "it may take a few minutes" | "Processing can take a few minutes, and the post may take a while to appear on your profile." | `TEXT.processing` | `tests/svc-compose.test.mjs` |
| 5e poll status | My posts shows Waiting / Posted / Failed in plain words | publisher polls `status/fetch` | `tests/svc-publisher.test.mjs` row 13 |
| AI-generated content | "This video is AI-generated" checkbox, off by default (`is_aigc`) | `#tt-aigc` | `tests/svc-compose.test.mjs` |

## 8. After approval (T4) and after the audit (T5, T6)

**T4 — app approved.** TikTok gives production access but posts stay private until the Content Posting audit.
1. Portal → toggle **Production** → copy the production Client key and secret.
2. Replace `SVC_TIKTOK_CLIENT_KEY` / `SVC_TIKTOK_CLIENT_SECRET` in Vercel **and** in GitHub secrets; set Vercel `SVC_TIKTOK_ENV` = `production`; redeploy.
3. Every creator (you too) presses **Connect TikTok again**: sandbox tokens don't work with production keys.

**T5 — request the audit.** TikTok: "Until your app passes the Content Posting API audit, every direct post is restricted to private viewing." The request form is https://developers.tiktok.com/application/content-posting-api (from the Content Posting API "Get started" page, updated 2026-12-16). How long it takes is not documented.

**T6 — audited.** Set `SVC_TIKTOK_AUDITED` = `on` in **both** places, then redeploy Vercel:
- Vercel env (the composer and `/api/svc/me` read it);
- GitHub → Actions → **Variables** (the publisher reads it).

What changes:
- creator-info offers every privacy level TikTok returns, not only "Only me" (`studio/lib/svc/svc-tiktok-connect.mjs`);
- the publisher and the TikTok adapter allow public posts (`lib/social/svc-publish.mjs`, `lib/social/adapters/tiktok.mjs`);
- `/api/svc/me` reports `tiktokAudited: true`; the Accounts page drops its "posts can only be private" note;
- **not automatic:** the beta banner "TikTok posts are private until TikTok completes its review of Quarry Studio." on `/welcome`, `/app` and `/app/sign-in`, and the private-until-audit lines in Terms, are fixed text in `studio/lib/svc/svc-legal.mjs`. Ask Claude for that small change (and a new legal version) at T6, then redeploy;
- your own channels' TikTok confirms (S9) can go public.

If both places don't agree: Vercel `on` with GitHub `off` → the composer offers "Everyone" but the publisher refuses anything but "Only me" (the post waits for a new confirmation); the other way round → only "Only me" is offered. Neither posts something the creator didn't choose.

## 9. Every setting the service needs

"Vercel" = project `quarry-studio` → Settings → Environment Variables (Production, and Preview where useful); redeploy after any change. "GH secret" / "GH var" = GitHub repo → Settings → Secrets and variables → Actions → Secrets / Variables.

| Name | Where | If unset | What it does | Set at |
|---|---|---|---|---|
| `SVC_OPEN` | Vercel | closed (anything but `on`) | `on` opens sign-up and sends a signed-out `/` to `/welcome`; otherwise new creators are waitlisted (the operator is always active) | T3 |
| `SVC_MAX_CREATORS` | Vercel | `50` | Active-creator cap; above it new sign-ups are waitlisted | G2 |
| `SVC_OPERATOR_EMAIL` | Vercel | no operator | The Google address that becomes the operator (you). Private, never shown | G2 |
| `SVC_IP_SALT` | Vercel | empty (unsalted hash) | Salt for the sign-up throttle's IP hash. Set any long random string | G2 |
| `SVC_SUPPORT_EMAIL` | Vercel | "support email coming soon" | Public support address on every public page | **TODO** (section 1) |
| `SVC_OPERATOR_NAME` | Vercel | the owner's name (N4) | Operator name on the legal pages | optional |
| `SVC_LEGAL_EFFECTIVE_DATE` | Vercel | the legal version date | "In effect from" on the legal pages | optional |
| `SVC_GOVERNING_LAW` | Vercel | neutral wording | Terms → Governing law (e.g. a country) | optional |
| `SVC_VERIFY_FILES` | Vercel | none | Comma list of TikTok signature file paths served signed out (`/name.txt`) | T0 |
| `SVC_TIKTOK_CLIENT_KEY` | Vercel + GH secret | TikTok off ("TikTok isn't set up yet") | TikTok app key (sandbox at T1, production at T4) | T1, T4 |
| `SVC_TIKTOK_CLIENT_SECRET` | Vercel (Sensitive) + GH secret | TikTok off | TikTok app secret; also checks webhook signatures | T1, T4 |
| `SVC_TIKTOK_ENV` | Vercel | `sandbox` | `sandbox` or `production`; a typo = "not configured", never silently production | T1, T4 |
| `SVC_TIKTOK_PKCE` | Vercel | PKCE on | `off` drops PKCE from the connect (fallback only) | only if T1 connect fails |
| `SVC_TIKTOK_AUDITED` | Vercel + GH var | not audited (only "Only me") | `on` after the Content Posting audit (section 8) | T6 |
| `SVC_PUBLISH` | GH var | `off` | `on` lets the publisher post creator rows; off = held "On hold" and released when on again | step B |
| `SVC_DAILY_LIMIT_TIKTOK` | GH var | `5` | Posts per TikTok account per UTC day (1–50) | optional |
| `SVC_BLOB_READ_WRITE_TOKEN` | Vercel (added by connecting store `quarry-svc-media` with prefix `SVC_BLOB`) + GH secret (same value) | uploads refused; publisher holds creator rows | The private video store's token; the only Blob token creator code uses | G2 (Vercel done 23 Dec; GH secret: check) |
| `SVC_BLOB_STORE_ID`, `SVC_BLOB_WEBHOOK_PUBLIC_KEY` | Vercel (added by the store connection) | — | Added by Vercel with the store; not read by the code | done |
| `SVC_STORE_BUDGET_GB` | Vercel | `0.3` | Total stored video bytes allowed (Hobby: the 1 GB is shared with the panel) | optional |
| `SVC_TRANSFER_BUDGET_GB` | Vercel | `8` | Blob bytes read per month before uploads and previews stop | optional |
| `SVC_UPLOAD_OPS_BUDGET` | Vercel | `500` | Uploads per calendar month across all creators (Hobby's 2,000 advanced operations) | optional |
| `SVC_DISPATCH_TOKEN` | Vercel (Sensitive) | no dispatch; posts go out with the next 20-min run | A GitHub fine-grained token with **Actions: write** on this repo only; "Post now" starts `social-publish.yml` at once (at most once per 2 min) | optional, before T2 is nicer |
| `SVC_DISPATCH_REPO` | Vercel | this repo | `owner/name` of the repo to dispatch | never (only if the repo moves) |
| `MASTER_KEY` | Vercel + GH secret | creator auth fails closed; tokens unreadable | Session signing and the token vault (already set for the panel) | exists |
| `DATABASE_URL` | Vercel + GH secret | creator APIs 503 | Neon (already set) | exists |
| `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` | Vercel | Google sign-in "not configured" | The existing Google OAuth client, reused for creator sign-in (`openid email profile` only) | exists (G1 adds the redirect URI) |
| `META_APP_SECRET` | Vercel | Meta data-deletion endpoint 503 | Checks Meta's `signed_request` (already used by the panel's Meta connect) | exists |

GitHub workflows that read these: `.github/workflows/social-publish.yml` (publisher, every 20 min) and `.github/workflows/svc-cleanup.yml` (cleanup; manual until you uncomment its 03:00 UTC schedule, S8 owner step 3).

**Ways to stop, fastest first:** GH var `SVC_PUBLISH=off` (creator posts held) · Vercel `SVC_OPEN=off` (no new sign-ups) · Suspend a creator in `/svc-admin` · remove the redirect URI in the TikTok portal.

## 10. Sources (read 2026-12-23, without logging in to the portal)

| Page | URL | Last updated |
|---|---|---|
| App review guidelines (website not a landing/login page, legal links visible without a menu, 1–5 demo videos ≤ 50 MB, same domain, sandbox for never-approved apps, only needed scopes) | https://developers.tiktok.com/doc/app-review-guidelines | 2026-11-30 |
| Content Sharing Guidelines (W1, 1a–1c, 2, 2b, 2c, 3a, 3b, 4, 5a–5e) | https://developers.tiktok.com/doc/content-sharing-guidelines | 2026-11-30 |
| Register an app (icon 1024 px ≤ 5 MB, individual "not recommended", URL verification after 2024-09-09, submit steps) | https://developers.tiktok.com/doc/getting-started-create-an-app | 2026-11-30 |
| Development configuration (URL properties: domain or URL prefix + signature file; webhook Test URL) | https://developers.tiktok.com/docs/en/set-up-development-configuration | 2026-11-30 |
| Add a sandbox (up to 5 sandboxes, 10 owned target users, up to an hour to show, no public Content Posting in sandbox) | https://developers.tiktok.com/doc/add-a-sandbox | 2026-11-30 |
| Content Posting API get started (Direct Post toggle, private until the audit, audit form) | https://developers.tiktok.com/doc/content-posting-api-get-started | 2026-12-16 |
| Direct Post reference (`unaudited_client_can_only_post_to_private_accounts`, `reached_active_user_cap`, `spam_risk_too_many_posts`, 6 requests/min per token) | https://developers.tiktok.com/doc/content-posting-api-reference-direct-post | 2026-12-22 |
| Login Kit for Web, token management, webhooks, creator info, post status | see the table in `docs/qa/svc-s6-qa.md` | 2026-11 / 2026-12 |

Not found on the pages read: whether TikTok accepts a `vercel.app` URL prefix (section 3.4), the demo video format (we use WebM, MP4 as fallback), and how long the review or the audit takes (the spec quotes the FAQ: "several days to two weeks" for the review).
