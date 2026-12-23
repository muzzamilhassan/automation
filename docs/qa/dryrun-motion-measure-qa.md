# QA — dry-run motion measure

Spec: docs/superpowers/specs/2026-12-23-dryrun-motion-measure.md

| # | Check (plain English) | How | Result |
|---|---|---|---|
| 1 | The still and black numbers are worked out correctly from ffmpeg's output, including a still that lasts to the end of the video (MM2, MM5). | `node --test tests/motion-measure.test.mjs` | PASS 23 Dec (6/6) |
| 2 | Long stills are matched to the scene they sit in (MM2). | same test file | PASS 23 Dec |
| 3 | Run locally on the archive-look video from run 51347287330, the script gives the same numbers measured by hand on 23 Dec: 8.9 min, 37% still, longest 10.3 s, 0 black (MM6). | `node scripts/motion-measure.mjs <episode.mp4> <props.json>` | PASS 23 Dec: 8.9 min · 37% still (200.2 s in 34 stills) · longest 10.3 s · 0 black — plus one 7.0 s still (tree S47) the hand count missed |
| 4 | The workflow has the measure step after the render, it never fails the run, and it uploads `motion-<slug>-<run_id>` (MM1, MM3, MM4). | `node --test tests/motion-measure.test.mjs` (workflow source check) | PASS 23 Dec |
| 5 | On a real dry run, the run page shows the `::notice::` line and the small motion artifact downloads (MM1, MM3). | dispatch the ledger dry run, read the run's annotations, download the artifact | |
