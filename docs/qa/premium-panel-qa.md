# QA: premium look for the admin panel

| # | Requirement | Do this | You should see | Result |
|---|---|---|---|---|
| 1 | PP1 | Open Today, Channels, a channel, Calendar, Library, Analytics, Runs, Inbox, Create, Settings in dark, then light | One consistent look, no leftover purple | PASS 31 Dec, local build with recorded real data: 12 pages dark, 4 to 6 light |
| 2 | PP2 | Compare welcome, privacy, terms, data-deletion and /app/sign-in before and after | Pictures are identical | PASS for privacy, terms, data-deletion, sign-in (16 pictures, 0 pixels differ). Welcome compared on the live site before and after the deploy, with the others: 20 pictures, 0 pixels differ |
| 3 | PP3 | Open Today on a laptop | A rail per channel, uploads at the right local time, a "now" line | PASS 31 Dec (6 rails, Karachi time) |
| 4 | PP4 | Block the calendar call and reload | A plain sentence, rows still there, no empty rail | PASS: sentence shown, no rail; next time reads "Can't check" |
| 5 | PP5 | Open Today at 375 px | Next upload as text, nothing cut off or scrolling sideways | PASS at 375 px, no sideways scroll on the pages checked |
| 6 | PP6 | Run the home and shell tests | All pass | PASS: 3,120 tests in 209 files, 0 fail |
| 7 | PP7 | Read the footer and sign-in page | Plain words only | PASS |
| 8 | PP8 | Run the contrast check; move with Tab | 4.5:1 or more; focus ring visible | PASS contrast: lowest 4.57 (dark), 4.83 (light). Tab order checked live on Today: top bar, buttons, channel rows, menu, ring visible |
| 9 | PP9, PP10 | Open every menu item and every page in search | Each opens, no dead link | PASS 31 Dec: 18 pages answer 200; menu tests pass |
| 10 | PP11 | Open the 19 old addresses | Each lands on a page that stayed | PASS: 19 of 19 answer 307; every target is a real page (nav-ia test) |
| 11 | PP12 | Compare the public pages again after the trim | Identical | PASS: 16 pictures, 15 identical, 1 differs by a single pixel (text smoothing). Sign-in and /welcome answer 200 |
| 12 | PP13 | Read AI services, Alerts, Runs, Channels | Short words; details open on a click | PASS on pictures, dark, light and phone |
| 13 | PP1 | Open Manage on every channel card, laptop and phone | Every line of the menu can be clicked | FAIL first (top row slid under the header), fixed; PASS 6 cards x 2 sizes |
| 14 | all | Live check after the deploy (`npm run e2e`) | Every page opens signed in, 6 channels 7/7 | PASS 31 Dec, 18 of 18 |
