# Runbook: the "Quarry Studio" Meta app (Facebook + Instagram)

This runbook covers the Meta developer app that posts our videos to Facebook Pages and, later, Instagram. It records why the app exists, how it was set up on 2026-12-13, how each setting must stay, and how to check or rebuild it. Tracked in issue #132.

## 1. At a glance

| Item | Value |
|---|---|
| App name | **Quarry Studio** |
| App ID | `1146131941522176` |
| Dashboard | https://developers.facebook.com/apps/1146131941522176/ |
| Owner | The owner's personal Facebook account (the one that manages the 4 Pages) |
| App type | Business, with **no business portfolio** connected |
| Status | **Published** (Live), so posts are public |
| Use cases | "Manage everything on your Page" and "Manage messaging & content on Instagram". No others. |
| Permissions | `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic`, `instagram_content_publish`, plus since 2026-12-23 (Phase 4 stats) `read_insights` (Page use case) and `instagram_manage_insights` (Instagram use case). Studio requests the last two through Vercel `META_EXTRA_SCOPES=read_insights,instagram_manage_insights` |
| App Review | Not needed: we only post to our own Pages and accounts (Standard Access) |
| App domain | `muzzamilhassan.github.io` |
| Privacy policy | https://muzzamilhassan.github.io/quarrystudio/meta-privacy.html |
| Data deletion | https://muzzamilhassan.github.io/quarrystudio/data-deletion.html |
| Terms of service | https://muzzamilhassan.github.io/quarrystudio/terms.html |
| OAuth redirect | https://muzzamilhassan.github.io/quarrystudio/callback.html |
| Category | Business and pages |
| Graph API version | `v25.0`, pinned in `studio/lib/graph-version.mjs` (expires 2028-07-29) |
| App secret | Not stored anywhere yet. Phase 2 adds it to the secrets (see section 7). |

### Pages and Instagram accounts it can post to

At connect time the owner chose **"all current and future Pages"** and **"all current and future Instagram accounts"**.

| Channel slug | Facebook Page (ID) | Instagram |
|---|---|---|
| quotequarry | Reliq North (114550268199751) | @quotequarry8 |
| investors-compass | Silent Wealth (116157974886564) | @silentwealth.hq |
| money-rulebook | Eon Ventures (1077306835630491) | @moneyrulebook.hq |
| debt-free-doctrine | The Boundaries Club (106473735839651) | @debtfreedoctrine.hq |

## 2. Why a new app (and not the old "autopost")

In 2026-09, about 60 Reels got about 2 views in total. The cause was the old app, **"autopost"**: it was in **Development mode**. In that mode, anything the app posts is visible **only to people with a role on the app**. A logged-out browser showed "Sorry, this content isn't available right now" for its Reels, while the Page itself loaded fine.

autopost **cannot be published**. Its Publish button stays disabled ("not all requirements are complete") because it carries use cases we never used: Catalog (needs a verified business portfolio), Embed and Threads. **Meta does not allow removing a use case from an app.** So a new, minimal app was the only clean fix.

Proof that the new app works: the test Reel https://www.facebook.com/reel/1016129171044827/ was posted through Quarry Studio and plays in a logged-out browser.

> The old autopost app still exists and is still unpublished. Its ID, secret and `FB_PAGE_TOKEN` are the `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` and `FB_PAGE_TOKEN` values in `.env` today. Don't confuse them with Quarry Studio.

## 3. How it was built, step by step

Follow these steps to rebuild the app from zero, for example if it is ever deleted or restricted. The owner logs in and types the password whenever Meta asks for it again.

### Step 1: put the public pages online first

Meta will not publish an app without a working privacy policy URL. The pages live in the public repo `muzzamilhassan/muzzamilhassan.github.io`, under the folder `quarrystudio/`:

| Page | What it says | Where it came from |
|---|---|---|
| `meta-privacy.html` | Quarry Studio is a private tool that posts only to the operator's own Pages and Instagram professional accounts. It uses access tokens, account IDs and names, post records and aggregate insights. Tokens are stored encrypted (AES-256-GCM). It collects nothing about viewers and reads no messages. Data goes only to Meta and is never sold | Written for this app on 2026-12-13 (commit `9d8ce42` in that repo) |
| `data-deletion.html` | To remove access: Facebook → Settings & privacy → Settings → Business integrations → remove Quarry Studio. To delete stored records: email the operator; deletion happens within 30 days, with an email confirmation | Written for this app on 2026-12-13 (commit `902d5f1`) |
| `terms.html`, `callback.html` | Terms page and login landing page | Already there from the TikTok app site (`tiktok-app-site/` in this repo) |

Check that all four return HTTP 200 before going on.

### Step 2: create the app

1. Go to https://developers.facebook.com/apps → **Create app**.
2. **App details:** App name `Quarry Studio`, contact email = the owner's personal email → **Next**.
3. **Use cases:** in the left filter pick **Content management**, then tick exactly two boxes:
   - **Manage everything on your Page**
   - **Manage messaging & content on Instagram**

   Do **not** tick Threads, Live Video, Embed, or anything under Ads or Catalog. Every extra use case can add requirements that block publishing, and it can never be removed. → **Next**.
4. **Business:** choose **"I don't want to connect a business portfolio yet."** → **Next**.
5. **Requirements:** it must say **"No requirements identified."** If it lists anything, go back: a wrong use case was ticked.
6. **Overview:** check the name, email, the 2 use cases and "No business selected" → **Create app**. Meta asks for the Facebook password again; the owner types it.

### Step 3: Basic settings

Go to **App settings → Basic**, fill in these fields, then **Save changes**:

| Field | Value |
|---|---|
| App domains | `muzzamilhassan.github.io` |
| Privacy policy URL | `https://muzzamilhassan.github.io/quarrystudio/meta-privacy.html` |
| Terms of Service URL | `https://muzzamilhassan.github.io/quarrystudio/terms.html` |
| User data deletion | choose **Data deletion instructions URL**, then `https://muzzamilhassan.github.io/quarrystudio/data-deletion.html` |
| Category | **Business and pages** |

The app icon is optional and was left empty.

### Step 4: add the permissions inside each use case

A login that asks for a permission the use case doesn't hold fails with **"Invalid Scopes"**. So add them here first.

1. **Use cases** → "Manage everything on your Page" → **Customize** → **Permissions and features**. Click **+ Add** on:
   - `pages_show_list`
   - `pages_read_engagement` (Meta warns that this also adds it to the Instagram use case → **Add**)
   - `pages_manage_posts`
2. **Use cases** → "Manage messaging & content on Instagram" → **Customize** → **Permissions and features**. Click **+ Add** on:
   - `instagram_basic`
   - `instagram_content_publish`

Each one should then show **"Ready for testing"**. That label is normal for a published app using its own assets; no App Review is needed. The Instagram use case also lists `business_management` as ready; we leave it **out of the login request** (see Troubleshooting).

### Step 5: Facebook Login for Business settings

Go to **Facebook Login for Business → Settings**, set the following, then **Save changes**:

| Setting | Value |
|---|---|
| Client OAuth login | On |
| Web OAuth login | On |
| Enforce HTTPS | On (locked on) |
| Use Strict Mode for redirect URIs | On (locked on) |
| Valid OAuth Redirect URIs | `https://muzzamilhassan.github.io/quarrystudio/callback.html` |
| Login from devices, Login with the JavaScript SDK, Embedded browser login | Off |

Without the domain from Step 3 and this redirect, the login fails with "URL blocked / redirect URI not whitelisted". Meta's default `login_success.html` redirect is **not** allowed for this app.

### Step 6: publish

1. **Publish** (left menu). It must say **"All required app settings are complete"** and list the 2 use cases.
2. Click **Publish**, then confirm. You should see **"Your app was successfully published"**, and the left menu shows **Published**.

### Step 7: connect the owner's Pages and Instagram accounts (consent)

While logged in as the owner, open this address in the browser. It is one line; the permissions are comma-separated with no spaces:

```
https://www.facebook.com/v25.0/dialog/oauth?client_id=1146131941522176&redirect_uri=https%3A%2F%2Fmuzzamilhassan.github.io%2Fquarrystudio%2Fcallback.html&response_type=token&scope=pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish
```

Then go through Meta's screens:
1. **"Choose the Pages you want Quarry Studio to access":** pick **"Opt in to all current and future Pages"** → Continue.
2. **The Instagram accounts screen:** likewise pick **"all current and future"** Instagram accounts → Continue.
3. **"Review Quarry Studio's access request":** check that it lists 5 lines (Instagram profile and posts, Instagram upload, Page content, read Page content, list of Pages), each saying "Opted in to all current and future…" → **Save**.

Meta then sends the browser to `callback.html#access_token=…`. The token is in the part of the address after `#`, which browsers never send to any server. `callback.html` is the TikTok landing page, so it shows "No authorization code received"; **that message is expected and harmless**. The token is short-lived (about 1–2 hours), and it is a secret: never paste it into chat, issues or commits. The test token from 2026-12-13 was deleted right after the test post.

> Phase 2 replaces this manual step with a "Connect Facebook" button in Studio. It will exchange the code for a long-lived token on the server and store it encrypted.

## 4. How posting works (what the test proved)

Page Reels go through the **`/{page-id}/video_reels`** endpoint in three calls:

1. `POST /{page-id}/video_reels` with `upload_phase=start` and the **Page** token. It returns a `video_id` and an `upload_url`.
2. `POST {upload_url}` (on rupload.facebook.com) with headers `Authorization: OAuth <page token>`, `offset: 0` and `file_size: <bytes>`; the request body is the MP4 file.
3. `POST /{page-id}/video_reels` with `upload_phase=finish`, `video_id`, `video_state=PUBLISHED` (or `SCHEDULED` plus a publish time) and `description`.

Then poll `GET /{video_id}?fields=status,permalink_url` until the status is `ready` and `publishing_phase` is `complete`.

The Page token comes from the user token: `GET /{page-id}?fields=access_token`, or `GET /me/accounts`.

**Don't use `/{page-id}/videos`.** It answers "(#100) No permission to publish the video", because it needs `publish_video`, which this app does not request. `video_reels` works with `pages_manage_posts`.

The video file goes straight from our runner to Meta. No public file host (such as uguu.se) is needed.

## 5. Health check (read-only, safe to run any time)

With a valid user token in a local file (never printed), these two calls show the state:

- `GET /debug_token?input_token=<token>&access_token=<token>` should show `is_valid: true`, application "Quarry Studio", and the 5 scopes.
- `GET /me/accounts?fields=id,name,tasks,instagram_business_account{id,username}` should list the Pages. Each of our 4 Pages should have `CREATE_CONTENT` in `tasks` and show its linked Instagram username.

And the real test of visibility: open a recent Reel in a **logged-out** (private) browser window. It must play.

## 6. Troubleshooting (all of these happened during setup)

| What you see | Why | Fix |
|---|---|---|
| Posts work but nobody sees them; logged-out shows "content isn't available" | App is in Development mode (unpublished) | Publish the app (Step 6). Check the Publish badge says **Published** |
| Publish button disabled, "not all requirements are complete" | A use case with unmet requirements (that's what blocked autopost) | Use cases can't be removed. If an extra one was added by mistake, create a new app |
| Login says the redirect URL is not allowed / not whitelisted | App domain or redirect URI missing | Step 3 (App domains) and Step 5 (Valid OAuth Redirect URIs) |
| Login says "Invalid Scopes" | The permission was not added inside the use case | Step 4 |
| Login gets stuck on a "Businesses" screen and Continue stays disabled | `business_management` was in the requested scope, and we have no business portfolio | Remove `business_management` from the scope list |
| `(#100) No permission to publish the video` | Used `/videos` | Use `/video_reels` (section 4) |
| Meta asks for the password in the middle of a step | Normal for sensitive dashboard actions | The owner types it; never store it |
| Calls start failing around **2028-07** | Graph API v25.0 is expiring | Change the one constant in `studio/lib/graph-version.mjs`. `tests/graph-version.test.mjs` warns 120 days before expiry |

## 7. Rules for keeping it healthy

- **Never add use cases** to Quarry Studio "just to try". They can't be removed and can block publishing.
- **Keep the 4 public pages online** (section 1). Meta checks the privacy and data-deletion URLs, and a broken one can get the app restricted.
- **Don't connect a business portfolio** unless a future feature truly needs one; it would bring Business Verification.
- **Secrets:** the app secret (Dashboard → App settings → Basic → App secret → Show) is needed in Phase 2 to get long-lived tokens. When that time comes, the owner adds it to `.env`, GitHub secrets and Vercel. The planned names are `META_APP_ID=1146131941522176` and `META_APP_SECRET`; new names, so they don't collide with the old app's `FACEBOOK_APP_*`. Social tokens are stored encrypted in Neon (`social_accounts`), under their own key, separate from the BYOK and YouTube keys.
- **Old app:** leave autopost unpublished. Remove `FB_PAGE_TOKEN` and the old app values only after Phase 2 has replaced the old posting scripts (a separate, reviewed change).

## 8. Related

- Research and plan: `research/social-distribution-fb-ig-tiktok-2026-12-12.md`
- Spec: `docs/superpowers/specs/2026-12-12-social-distribution-phase0-1-design.md`
- Evidence for this setup: `docs/qa/social-phase0-qa.md` (rows 9–11)
- Meta docs: [App modes](https://developers.facebook.com/docs/development/build-and-test/app-modes/) · [Page Reels publishing](https://developers.facebook.com/docs/video-api/guides/reels-publishing/) · [Instagram content publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing/)

## 9. Change log

- **2026-12-23:** `read_insights` (inside "Manage everything on your Page") and `instagram_manage_insights` (inside "Manage messaging & content on Instagram") were added; both show "Ready for testing". The app is still Published with exactly 2 use cases. Vercel Production got `META_EXTRA_SCOPES`, and Facebook was reconnected from Studio (all 4 Pages, all 4 Instagram accounts). In Neon, every account now holds the 2 new scopes. The first stats run (analytics-nightly run 51223906743) read Facebook Reel numbers with the **Page key** (`social_insights_probe`: `ok key=page`). Instagram stats are probed once the first Instagram Reel is published.
