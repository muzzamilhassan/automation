# Open-source building blocks for richer explainer videos (checked 26 Dec 2026)

Question: which free libraries, charts, icons, photos and objects let Behind The AI Bill look richer than the Cloud X Berry reference?
Checked: npm registry (version, licence, last release), GitHub (stars, last push), licence pages. Not legal advice.

**Rule that decides most choices:** our renderer draws each frame alone (Remotion). A library must give the same picture for the same frame. Libraries that run on their own clock (most website chart animations) flicker or freeze, so we use their maths and draw ourselves.

## Pick
| Need | Pick | Licence | State |
|---|---|---|---|
| Renderer | Remotion (already used, 4.0.524) | own: free up to 3 people, automation allowed; terms change in 5.0 | 81.6k stars, released weekly |
| Charts | d3-scale, d3-shape, d3-sankey | ISC / BSD-3 | d3 114k stars; sankey finished, last 2019 |
| Maps | d3-geo + world-atlas + us-atlas + topojson-client | ISC | maths current; world-atlas repo archived (borders from 2019) |
| Complex movement | GSAP (already pinned 3.14.2) | free, commercial use yes; not for tools that let users build animations like Webflow | 33k stars |
| Icons | Tabler (outline and filled) | MIT | 23k stars, released 24 Dec |
| Flags | flag-icons | MIT | released 25 Dec |
| Shapes, paths | @remotion/shapes, paths, noise, motion-blur | MIT | current |
| 3D objects | @remotion/three + drei; Poly Haven models | MIT; CC0 | current; bulk download from the Poly Haven site needs permission |
| Photos | Pexels, Pixabay (already used) | free, no credit; people never in a bad light, no implied endorsement | |
| People | Open Peeps | CC0 | |
| Scene ideas to adapt | Remocn (2.3k stars), Opus Motion Library (103 stars, two months old) | MIT, keep the notice | copy single scenes after reading them, never depend on them |

## Not chosen
- Recharts, ECharts, Nivo, visx: made for web pages; their own animation clock fights the renderer, or they add little over d3.
- Manim (45k and 98k stars): superb maths films, but Python and a second renderer. Motion Canvas: last npm release Dec 2024. HyperFrames (114k stars, Apache-2.0): strong, but a second engine means rebuilding every template. Its catalogue is worth reading.
- unDraw: free in videos, but no automated downloading and it looks like every other startup page.
- Company logos (simple-icons): the file is CC0, the trademark is not. Use names in text; logos only after a decision.
- OpenMoji: CC BY-SA, must share alike. Kenney: licence page could not be read.

## Proof in our own renderer
Three scenes from the 17 Dec video with its real voice: money loop, zooming US map, shop page with a real photo and a chip line. Files: Documents/bta-motion-audit-2026-12-26 (4, 5). Hand-made; the planner cannot make them yet.

## What to build (adds to 2026-12-26-bta-motion-audit.md, step 2 and 5)
`scale`, `chart`, `crowd`, `mapzoom` (country or US state + one place), `loop` (two or three parties, things travelling both ways), `product` (shop page or phone with a photo and a price), `divert` (one line splitting to two places).
Facts rules stay: only said numbers; drawn trends say "Illustration"; stock photos of a named place say "Stock photo".
Cost: about 1 MB of data files, no paid service, no new key.
