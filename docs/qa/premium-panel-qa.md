# QA: premium look for the admin panel

| # | Requirement | Do this | You should see | Result |
|---|---|---|---|---|
| 1 | PP1 | Open Today, Channels, a channel, Calendar, Library, Analytics, Runs, Inbox, Create, Settings in dark, then light | One consistent look, no leftover purple | PASS 31 Dec, local build with recorded real data: 12 pages dark, 4 to 6 light |
| 2 | PP2 | Compare welcome, privacy, terms, data-deletion and /app/sign-in before and after | Pictures are identical | PASS for privacy, terms, data-deletion, sign-in (16 pictures, 0 pixels differ). Welcome has no "before" picture: compare with the live page before deploy |
| 3 | PP3 | Open Today on a laptop | A rail per channel, uploads at the right local time, a "now" line | PASS 31 Dec (6 rails, Karachi time) |
| 4 | PP4 | Block the calendar call and reload | A plain sentence, rows still there, no empty rail | PASS: sentence shown, no rail; next time reads "Can't check" |
| 5 | PP5 | Open Today at 375 px | Next upload as text, nothing cut off or scrolling sideways | PASS at 375 px, no sideways scroll on the pages checked |
| 6 | PP6 | Run the home and shell tests | All pass | PASS: 3,120 tests in 209 files, 0 fail |
| 7 | PP7 | Read the footer and sign-in page | Plain words only | PASS |
| 8 | PP8 | Run the contrast check; move with Tab | 4.5:1 or more; focus ring visible | PASS contrast: lowest 4.57 (dark), 4.83 (light). Tab order by keyboard: still to check on the live panel |
| 9 | PP9 | Check the list of pages to remove | Only a list, nothing removed | Waits for the owner |
