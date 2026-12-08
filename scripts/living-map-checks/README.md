# Living Map — checking tools

Small tools for checking the mixed documentary video (issue #128) without guessing.
They are not part of the pipeline and no workflow runs them. The full story of the work
is in `docs/handoff/2026-12-08-living-map-mixed-documentary.md`.

Everything here finds the repository from its own place, so it works after `git clone`.
Files it creates (frames, downloads, test output) go to a scratch folder OUTSIDE the
repository: `%USERPROFILE%\Documents\zcode-scratch` (set `ZCODE_SCRATCH` to change it).
Needs: Node, and for the video tools ffmpeg on `PATH` (or `FFMPEG_PATH` / `FFPROBE_PATH`,
or a copy in `ffmpeg-bin/`).

| Tool | What it does |
|---|---|
| `wait-and-get.sh <run id> <name>` | waits for a GitHub Actions run, saves its log, downloads + unzips the artifact (the video) |
| `artifact-parts.sh …` | the parallel, resumable artifact downloader behind it (`gh run download` stalls on slow lines) |
| `frames-every.sh <video> <outDir> <seconds>` | one frame every N seconds |
| `frames-window.sh <video> <outDir> <startSec> <endSec> <stepMs>` | frames of one stretch at a fine step |
| `sheet.mjs <out.jpg> <cols> <cellWidth> <frames…>` | joins frames into one numbered contact sheet |
| `still-measure.mjs <frames.raw> 4 480 270 2` | how much the picture changed in every 2-second window; lists the stillest ones |
| `stills.mjs <composition> <props.json> <outDir> <frames> [scale]` | renders single frames of the Remotion compositions locally (needs `npm install` in `explainer/`) |
| `build-moves-test.mjs` | a hand-made timeline that runs the REAL lane steps; prints frames around every change |
| `build-steps-test.mjs` | the same for one step chart (its moving light) |
| `library-one.mjs "<query>" art\|place …` | the real picture finder, live |
| `library-why.mjs "<query>" [art\|place]` | every candidate picture of the finder's first step and why each was taken or refused |
| `library-live.mjs [outDir]` | the picture finder on the subjects of the demo videos, pictures saved |

Typical round after a change to the renderer or the lane:

```
node --test tests/scene-show.test.mjs tests/scene-media.test.mjs tests/map-plan.test.mjs
node studio/node_modules/typescript/bin/tsc -p explainer/remotion/map/tsconfig.check.json
node scripts/living-map-checks/build-moves-test.mjs
node scripts/living-map-checks/stills.mjs MixedDoc explainer/public/lf-moves-test.json ../../zcode-scratch/moves-stills <frames from the line above> 0.5
```

Typical round after a render on GitHub (`bash scripts/gh-personal workflow run diagram-dryrun.yml …`,
the command is in the handoff):

```
bash scripts/living-map-checks/wait-and-get.sh <run id> sample
bash scripts/living-map-checks/frames-every.sh ../../zcode-scratch/sample/unz/episode.mp4 ../../zcode-scratch/sample/frames 2
node scripts/living-map-checks/sheet.mjs ../../zcode-scratch/sample/sheet1.jpg 4 480 ../../zcode-scratch/sample/frames/f0002.jpg …
ffmpeg -y -i ../../zcode-scratch/sample/unz/episode.mp4 -vf "fps=4,scale=480:270,format=gray" -f rawvideo ../../zcode-scratch/sample/frames.raw
node scripts/living-map-checks/still-measure.mjs ../../zcode-scratch/sample/frames.raw 4 480 270 2
```

Then LOOK at the sheets: with one frame every 2 seconds, every two neighbouring frames
must be different. A dark map and a small moving dot look "still" to the measuring tool
even when they move — the eyes decide.
