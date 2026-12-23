# Dry-run motion measure (23 Dec 2026)

**Why:** on 23 Dec the 53 MB ledger-look dry-run artifact (run 51347266696) failed to download to the owner's laptop four times (connection reset / timeout). The still-frame numbers the owner needs to pick a look were measured locally until now. The runner already has ffmpeg and the rendered episode, so it can measure there and attach a few-KB result that downloads reliably.

**What "still" means:** the same as the M0 baseline and the T1 motion floor: ffmpeg `freezedetect=n=0.003:d=4` at 320 px wide, so a stretch of 4 s or more with no visible change. Black: `blackdetect=d=0.5:pix_th=0.10`.

## Requirements (EARS)

- **MM1** WHEN the diagram dry run renders an episode (plan_only ≠ 1), the workflow SHALL measure `episode.mp4` on the runner and upload the result as a separate artifact `motion-<slug>-<run_id>` (motion.json + motion.txt), kept 7 days.
- **MM2** The result SHALL give: duration (s), number of stills, still seconds, still % of the duration, the longest still (s), black stretches (count + seconds), and every still of 7 s or more with its start time and the scene under it (scene type, index, scene length) when props.json is there.
- **MM3** The workflow SHALL also print one `::notice::` line with duration, still %, longest still and black count, so the result shows on the run page without any download.
- **MM4** IF the measurement fails, THEN the step SHALL log a warning and NOT fail the run; the episode artifact is still uploaded.
- **MM5** A freeze that is still open at the end of the video SHALL run to the end (same rule as lib/visual-baseline.mjs parseFreezes).
- **MM6** The script SHALL run locally too: `node scripts/motion-measure.mjs <episode.mp4> [props.json] [--out <dir>]`.

Nothing else in the dry run changes; nothing here runs in the production pipeline.
