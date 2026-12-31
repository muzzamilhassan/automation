# Premium look for the admin panel (Quarry Studio)

Owner order, 31 Dec 2026: make the panel look premium (icons and packages are fine), remove what is not needed, show pictures first. Nothing is deployed before the owner says yes.

## Design in short

- One message on the first screen: what went out, what goes out next, does anything need me.
- Dark colours: petrol and basalt with one teal accent. Light colours: cool mineral grey, deep teal accent. Channel colours only mark channels.
- Fonts: Bricolage Grotesque for headings, Hanken Grotesk for everything else, mono only for codes.
- Icons: Phosphor duotone in the menu and page headings.
- The one bold element: the programme strip on Today, a 24-hour rail for each channel with its uploads and a line for "now". Everything else stays quiet.

## Requirements (EARS)

- **PP1** WHILE a panel page is open, THE panel SHALL use the new colours, fonts and text sizes in both dark and light.
- **PP2** WHILE a public or TikTok-service page is open (welcome, privacy, terms, data-deletion, /app/...), THE page SHALL look exactly as before.
- **PP3** WHEN Today opens, THE panel SHALL show one 24-hour rail per active channel, from 6 hours ago to 18 hours ahead in the viewer's own time, with every published, scheduled and free slot in that window.
- **PP4** IF the calendar does not answer, THEN Today SHALL say the schedule can't be shown and keep the channel rows; it SHALL NOT draw an empty rail as if nothing were planned.
- **PP5** WHILE the screen is narrower than 1024 px, THE rail SHALL be replaced by one line with the next upload's time and title.
- **PP6** THE home page SHALL keep only the verdict, the channel rows and the views chart (existing rule), and problems stay only in the bell and the Inbox.
- **PP7** THE footer and sign-in page SHALL use plain words, no template or technology names.
- **PP8** THE text SHALL meet 4.5:1 contrast on its own surface in both themes; keyboard focus SHALL be visible; motion SHALL stop when the device asks for less motion.
- **PP9** Pages are removed only on the owner's word (given 31 Dec 2026: "remove all extra functions which are not mandatory, extra words, extra pages").
- **PP10** THE panel SHALL keep only: Today, Inbox (approvals, alerts), Calendar, Channels (each channel, add channel), Runs, Library, Analytics, Thumbnails, Templates, Settings (AI services, creators console).
- **PP11** WHEN an old link or bookmark to a removed page opens, THE panel SHALL send it to the closest page that stayed (307).
- **PP12** THE public and TikTok pages (/welcome, /privacy, /terms, /data-deletion, /app/*, /svc-admin) SHALL NOT be removed or redirected.
- **PP13** THE panel SHALL keep fine print (limits, evidence, job names) one click away, hide successful half-hourly checks from Runs, and not show stored voice codes that no video uses.

Restore point for everything removed: tag `before-panel-trim-2026-12-31`. The data routes under `/api` of the removed pages were left in place.

## How it is scoped

`studio/app/panel.css` is loaded after globals.css and every rule starts with `html:has(.qs-panel)`. Only the shell and the sign-in page carry that class, so menus and dialogs drawn on `body` follow the panel, and the public pages do not change.
