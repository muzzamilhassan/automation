# Admin panel audit — Quarry Studio (2026-12-13)

**Scope:** the live panel (https://quarry-studio.vercel.app), signed in as owner, used like a real user.
**Method:** Playwright plus axe-core (WCAG 2.2 AA + best practice). Every page at 1440 / 768 / 390 px in dark and
light, 204 page views. Then real clicks on every page: tabs, menus, drawers, Ctrl+K, theme switch, keyboard focus.
**Safety:** read-only by construction. Every request that could change data was blocked in the browser.
**Evidence:** 244 full-page screenshots and one JSON file per page view in `C:\Users\hp\Documents\panel-audit\`.
They are not in the repo, which is public.
**Re-run:** `npm run e2e:audit` (about 23 min).

## Scorecard

| Area | Result |
|---|---|
| Pages working | **34 / 34** open signed in; no server errors, no crashes, no failed requests |
| Clicks | All tabs, menus, 6 channel drawers, command palette, theme switch: **pass** |
| Keyboard | Visible focus ring on every element tabbed through: **pass** |
| Phone layout | No sideways scrolling on any page; bottom tab bar works: **pass** |
| Accessibility | **Fails AA**: contrast on 32–33 of 34 pages (408 dark / 663 light), plus 8 other rules |
| Speed | First paint about 1 s; data settles at **4–8 s** on every page (Today 8.2 s) |
| Design consistency | **10–12 font sizes and 13–19 text colours per page**; 3 different purples; 2 button systems |

## 1. Bugs (wrong or misleading information)

1. **"Waiting for your OK" when nothing is waiting.** Today shows "Waiting for your OK on the script" for Quote
   Quarry, Debt-Free Doctrine and Behind The AI Bill. Alerts shows Investor's Compass "waiting for your approval —
   slot 2026-12-13 held". The database has **0** scripts awaiting review: Investor's Compass was published, Behind The
   AI Bill was rejected, and the other two have none. Review is correctly empty. The approval station and the
   `review_hold` alert never clear once the script is consumed or rejected. *This trains you to ignore the panel.*
2. **"Has a problem — see Inbox"** on the Behind The AI Bill page, next to Ready 7/7, Active and Run succeeded. It
   doesn't say what the problem is. It is most likely the stale alert from bug 1.
3. **Analytics leaderboard leaves out Behind The AI Bill.** It shows 4 of 5 channels.
4. **Quote Quarry's badge is unreadable in light mode**: yellow `#F5E31C` on pale yellow, contrast 1.26:1. Channel
   accents are used as text colour without the readable-on-background darkening.
5. **The live panel was 10 days behind the code**: no deploy between 28 Nov and 13 Dec, so new templates were
   missing. Studio is not deployed on push (`vercel --prod` by hand). Already fixed today; the risk remains.

## 2. Accessibility (WCAG 2.2 AA)

**Contrast**: every failing pair, with its cause:

| Text | Where | Ratio (needs 4.5) | Cause |
|---|---|---|---|
| "Command Center" under the logo | sidebar, every page | 4.08 | hard-coded `text-[#6b7671]` |
| past times "1:20a" | Calendar | **1.68** light / 2.03 dark | faded too far |
| "+1 more / +2 more" | Calendar | **1.69** light / 2.06 dark | `text-faint` plus opacity |
| muted text in tinted chips | Calendar | about 3.8 | `text-muted` on tinted backgrounds, 10 px |
| search placeholder | top bar | 2.68 / 2.36 | placeholder colour |
| footer line | every page | 3.03 / 3.39 | footer colour |
| `chip-info` | various | 3.61 | uses `--info`, not `--info-ink` |
| channel badge text | Today, Calendar (light) | down to 1.26 | raw channel accent |
| accent link inside text | Today, Production | 1.4 against the text around it | colour-only link, no underline |

**Structure**
- *Critical*, 7 pages (Analytics, Library/Content, Upload log, Runs, Sign-ins, AI usage): 36 `role="listitem"` items
  with no list parent. Screen readers announce broken lists.
- *Critical*: dropdowns with no label on Template registry and Thumbnails (`select-name`).
- *Critical*: tabs point at panels that don't exist (`aria-controls="tabpanel-general"`) on Settings and Create.
- Too-small tap targets: **61 on Thumbnails** on phone, plus 108×20 px rows on Today.
- Heading levels skip (h1 to h3) on 6 pages; there are two unnamed "Breadcrumb" navs on the channel page.

## 3. Speed

Every page paints its frame in about 1 s, but its data settles only at **4–8 s**. The slowest are Today (8.2 s),
Thumbnails (6.8 s), Analytics (6.2 s), Video styles (6.0 s) and Template registry (5.9 s). No single API call took
over 2.5 s, so the time comes from **many calls one after another** (waterfalls) and repeated polling.
Recommendation: one batched call per page, server-side data for the first screen, and skeletons sized to the content.

## 4. UX (as a real user)

- **Internal jargon on screen.** Examples: "fills as Phase 4 S4 lands" (Analytics); `action_required`, script UUIDs
  and job IDs on every alert; "FAMILY / RENDERER remotion / NEEDS script-gen tts captions" on template cards; "ntfy
  stays the bell; this is the record". Show plain sentences and keep IDs behind a "details" toggle.
- **The status dots (○○●○○○●) have no labels** on Today. Add the step name under each dot, or one line like
  "Step 3 of 7: waiting for you".
- **The same channel has two sets of initials** ("IN" on Today, "IC" in the sidebar) and two casings ("QUOTE QUARRY"
  vs "Behind The AI Bill"). Use one helper for both, everywhere.
- **Template Registry leads with deprecated templates**; the first six cards all say *deprecated*. Default to active
  templates, best-matching niche first, with deprecated ones behind a filter.
- **The Calendar month view is overloaded**: 10 px truncated titles and "+3 more" in every cell. Default to Week or
  List, or show counts per cell with a day drawer.
- **On phones the channel page cuts the name to "Behind …"**, in the heading and the breadcrumb, because the
  Pause/Refresh buttons take the space. Move those buttons to their own row on phones.
- **Alerts is a wall of text**: 3–4 buttons per alert (Open in Review / Acknowledge / Re-check / Resolve) and long
  technical paragraphs. Lead with one primary action.
- **"12 things need you"** includes stale items (bug 1), so the most important number on the Today page isn't
  trustworthy.

## 5. Visual design and colour scheme

- **Three purples**: `#7c3aed` (the panel's accent), `#6A4DBE` (the component library's brand-600, used on its
  buttons) and `#C9B7EF` (the dark-mode accent). Pick one accent scale and point the library's `--color-brand-*`
  at it.
- **The dark sidebar stays dark in light mode.** That's a valid choice, but its grey labels fail contrast and it
  makes light mode feel half-finished. Either theme the sidebar or keep it dark with its own tested tokens.
- **Type scale sprawl**: 10–12 font sizes per page, and hundreds of 10 px (`t-10`) and 11 px texts (Template
  registry has 430 under 12 px, Calendar 307). Use a 6-step scale (12 / 13 / 14 / 16 / 20 / 28) with 12 px as the
  floor for anything you must read.
- **Colour sprawl**: 13–19 text colours per page. The tokens exist (`--ink`, `--muted`, `--faint`, status `-ink`),
  but 326 inline `style={{…}}` blocks and arbitrary `text-[#…]` values bypass them.
- **Two button systems**: about 170 legacy `.btn` buttons and the component library's `<Button>` in 8 files. Choose
  one; the different paddings and colours show.
- **Channel colours used raw**: badges and text use each channel's accent directly. Pass them through
  `readableAccent()` from `lib/editorial-plan.mjs` (darkens until 4.5:1) for light mode, and lighten them for dark.
- **Borrowed channel colours as defaults**: a channel with no accent falls back to Behind The AI Bill's
  `#38BDF8`; thumbnails default to Investor's Compass's `#E8C15A`. Use the panel accent, or a neutral, instead.

**Strengths to keep:** coherent dark theme, solid shell (sidebar, top bar, Ctrl+K, phone bottom bar), the
readiness checklist, the channel drawers, honest empty states, and working keyboard focus everywhere.

## 6. Suggested order of work

| # | Change | Size | Why first |
|---|---|---|---|
| 1 | Clear stale approval states and `review_hold` alerts once a script is consumed or rejected; say what "Has a problem" is | S | wrong information on the home screen |
| 2 | Contrast fixes from section 2 (8 colour rules, sidebar label, calendar past and "+more", chips, placeholder, footer) | S | about 1,000 AA failures from a handful of classes |
| 3 | Channel badges: one initials/casing helper + readable accent | S | Quote Quarry badge unreadable; IN/IC mismatch |
| 4 | Critical ARIA: list roles, select labels, tab panels | S | 40 critical violations |
| 5 | Plain-language pass on Alerts, Analytics and template cards (IDs behind "details") | M | the panel reads as a log, not a tool |
| 6 | One accent and one type scale (12 px floor), retire the `t-10` text | M | 3 purples, 10–12 sizes per page |
| 7 | One button system | M | visual consistency |
| 8 | Page speed: batch the first-screen data per page | M–L | 4–8 s to settle |
| 9 | Calendar default view, registry default filter, phone channel header | M | daily-use friction |
| 10 | Auto-deploy Studio from main, or a deploy check that alerts when the live panel is behind | S | the panel went 10 days stale |

Each fix should come with its own test: the audit run (`npm run e2e:audit`) and the per-page JSON give before and
after numbers.
