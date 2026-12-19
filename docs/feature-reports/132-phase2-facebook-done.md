# Feature report: real Facebook posting (social distribution Phase 2, #132)

*Built 2026-12-19 · Spec: `docs/superpowers/specs/2026-12-19-social-distribution-phase2-facebook-design.md` · QA: `docs/qa/social-phase2-qa.md`*

## What it does

When a clip goes public on YouTube, Studio can post the same clip as a Reel on that channel's Facebook Page:
- at most one Reel per Page per day;
- clips and Shorts only (documentaries stay on YouTube);
- posted as they are on YouTube, with no edits.

You control it from the channel's **Distribution** card in Studio:
- **Connect Facebook** saves a locked key for each of your Pages.
- **Post to Facebook** is an on/off switch for each Page.
- Every post shows whether it is Queued, Posting, Published, Held, Failed or Cancelled, with the reason in plain words, and **Cancel** and **Retry** buttons.

**Nothing posts yet.** Posting starts only when both of these are true:
- the repository variable `SOCIAL_V2` is `live`, and
- a Page's switch is on.

The variable isn't set today, so it behaves as `shadow`: it writes notes only.

## How it works, step by step

1. YouTube upload finishes → the lane notes "this clip should go to this Page at its YouTube go-public time".
2. Every 20 minutes (once the schedule is switched on) the publisher takes the posts that are due, oldest first.
3. For each one, it checks:
   - Is posting live?
   - Is the Page's switch on?
   - Is the post less than 3 days late?
   - Has the Page had no Reel yet today?
4. It downloads the clip from our own GitHub archive and checks it fits Reels rules: 3–90 seconds, vertical, at least 540×960.
5. It asks Facebook to start an upload and **saves Facebook's video ID before sending any bytes**. Then it uploads, publishes with a cleaned caption, and checks until Facebook confirms.
6. If anything breaks halfway, the next run continues **the same video**: it resumes the upload, finishes it, or just checks. One clip can never become two Reels.
7. Problems are sorted:
   - a temporary problem is retried after 5 min, 30 min and 2 h;
   - when Facebook asks us to slow down, it waits;
   - a bad file fails with the reason;
   - a broken key → "Facebook needs reconnecting": one warning in Studio and one phone alert.

```mermaid
flowchart TD
  A[Clip uploaded to YouTube] --> B{SOCIAL_V2 live and Page switch on?}
  B -- no --> S[Shadow note only]
  B -- yes --> Q[Queued for the YouTube go-public time]
  Q --> P{Due · live · switch on · under 3 days late · Page has no Reel today?}
  P -- no Reel slot --> W[Wait until 00:00 UTC]
  P -- switch off / paused --> H[Held]
  P -- yes --> D[Download from archive + check Reels rules]
  D --> St[Facebook start → save video ID first]
  St --> U[Upload] --> F[Publish] --> C{Facebook confirms?}
  C -- yes --> OK[Published + link on the card]
  C -- still processing --> R[Check again next run]
  U -. crash .-> Res[Next run resumes the SAME video]
```

## How it was built

- New:
  - `lib/social/adapters/facebook.mjs` (Reels upload, resume, error classes)
  - `lib/social/media.mjs` (archive download + ffprobe)
  - `lib/social/caption.mjs`
  - `studio/lib/social/meta-connect.mjs` and `studio/app/api/social/meta/{start,callback,disconnect}`
  - `studio/app/api/social/destinations`
- Changed:
  - `social-publisher.mjs`
  - `lib/social/enqueue.mjs` (`live` mode)
  - `studio/lib/social/social-store.mjs`
  - `studio/lib/social/publications-view.mjs`
  - `studio/components/DistributionPanel.js`
  - `studio/lib/route-roles.js` and `public-paths.js`
  - both workflows (one `SOCIAL_V2` variable)
  - `yt-daily.mjs` and `longvideo/shorts-clips.mjs`, one field (`publishAt`) each
- 12 commits on main (`git log --grep social-phase2`), including the code-review fixes.

## QA guide in plain English

| Check | How | Expected |
|---|---|---|
| Nothing posts while off | Leave `SOCIAL_V2` unset; look at a channel's Distribution card after a run | New rows say "Shadow — queued / not posted" |
| Connect | Studio → quotequarry → Distribution → **Connect Facebook** → choose all Pages | The card says "Connected · 4 Pages", with the Page names listed |
| Switch | Turn **Post to Facebook** on for quotequarry | It shows "On · Reliq North"; the switch is in the audit log |
| First Reel | Set `SOCIAL_V2=live` and switch on the publisher schedule; wait for the next clip's go-public time | The row turns Published with a facebook.com link that plays in a logged-out browser |
| Daily limit | Two clips due the same day | The second says "already had a Reel today — waits until tomorrow" |
| Stop | Turn the switch off, or set `SOCIAL_V2` to `shadow` | New posts say Held ("switched off" / "paused"); nothing new reaches Facebook |

## Evidence

- 109 new tests plus 33 Phase 1 tests pass.
- Full suite: 3,365 tests, 18 failures, the same 18 that fail on plain main (0 new).
- `next build` passes.
- Real Neon: 38/38 store checks pass inside a transaction that was always rolled back.
- A fresh-context code review found 7 must-fix issues; all are fixed with tests.

## What's next (your call)

1. **Deploy Studio** (deploys are manual) so the new card and routes are live.
2. **Step B, your 10-minute setup:**
   - add `quarry-studio.vercel.app` to the Meta app's domains and the callback to the login redirects;
   - put `META_APP_ID` and `META_APP_SECRET` into Vercel;
   - click Connect Facebook.
3. **Step C:** set `SOCIAL_V2=live`, switch on Reliq North, and uncomment the publisher schedule. The first Reel gets checked in a logged-out browser (step D), then the 7-day pilot runs.
4. Until the old path is retired, don't run the manual `fb-now.yml` Reels job for a Page that is switched on.
