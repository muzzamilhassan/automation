# Compass Drawings: Manim films for Investor's Compass (owner approval 2026-12-29)

Owner, 29 Dec 2026: "you can use manim for some channels", then "yes make the full private test video for Investor's Compass", then "yes" to building
that look into the channel, with another private test before anything goes live. Template `compass-drawings`, style `compass`. Long videos and
Shorts (owner, 29 Dec: "build the shorts in this same look also please"). Reference film (local): "The Stock That Fell by Half Three Times (and Won)", 5:38.

## Rules
- **CD1** WHERE a template's `doc_presentation.style` is `compass`, the documentary lane SHALL use `lib/compass-render.mjs`; every other channel and template SHALL work exactly as before.
- **CD2** Every picture SHALL be drawn by Manim: navy ground, gold, red for loss, cream words, thin gold frame, drifting gold dust. No stock film, no photo, no likeness of a real person.
- **CD3** A picture SHALL be a scene over whole sentences with a cue word for each part. Every sentence SHALL have exactly one scene, in order. One function SHALL read it for the check and for the film.
- **CD4** The planner SHALL refuse: a cue that is not spoken in the scene's sentences, a number the script never says, a percent that does not follow from its two amounts (to the rounding shown), a gain that is not loss / (100% - loss), text too long for its place.
- **CD5** Each part SHALL appear when its word is spoken (at most 0.35 s late). No scene SHALL start empty for over 1 s, and no drawing SHALL stand still for over 4.5 s; the check SHALL report both.
- **CD6** A drawn price path SHALL say "a sketch, not the exact price"; an invented newspaper or letter SHALL say "a drawing". A quote SHALL be word for word from an opened source, with its source on screen.
- **CD7** The voice SHALL be Microsoft's `en-US-BrianMultilingualNeural` (rate -2%), tried twice; IF both fail THEN the channel's own voice on the machine SHALL read the whole video. Music: the channel's approved list, ducked under the voice, with its credit in the description.
- **CD8** Sound SHALL end at -16 to -14 LUFS with a true peak under -1 dBTP; picture 1920x1080 at 30 a second.
- **CD9** IF Manim cannot be installed or a part fails twice THEN the run SHALL fail with a clear message and upload nothing half made.
- **CD10** Manim SHALL be installed only in a run that needs it, at a fixed version (0.22.1, Python 3.12). Text only, no LaTeX.
- **CD11** Finished scripts SHALL be used first, each once; then the AI writes (preset `compass`) and plans the scenes; IF a planned scene is refused THEN built-in rules SHALL draw those sentences.
- **CD12** Scripts: 750 to 950 words, six chapters, very easy words, facts only from opened primary sources with their year, nothing that says what to buy, "for learning, not financial advice" at the end, one question for the comments.

- **CD13** WHERE `short_presentation.style` is `compass` and the channel makes its own Shorts, the Shorts lane SHALL draw them from scratch in this look, never cut them from a long video.
- **CD14** A Short SHALL be 1080x1920, 30 to 55 seconds, one idea: a question or paradox in the first 2 seconds, one drawing that grows or changes, one plain lesson, and an end that leads back into the start. No title card.
- **CD15** A Short's title SHALL stay on top (1 or 2 lines), the drawing in the middle, the spoken words under it with the current word in gold. Nothing that matters SHALL be in the top 200 px, the bottom 420 px or the right 130 px, where the app's own buttons are. (In the job: `tall: true`, `title`, `words:[{w,t0,t1}]`.)
- **CD16** Finished Shorts (`lib/compass-short-bank.mjs`) SHALL be used first, each once; then the AI writes from a note of lasting facts, and a rate, a year, a name or an amount without "say" that is not in the note SHALL be refused. Each Short SHALL have one scene list under CD3 to CD6, a thumbnail in this look, and the same voice; music ducked as in CD7.

## Contract (file `lib/compass-plan.mjs` writes it, `manim/compass/film.py` draws it)
Written scene: `{ s:[first,last], kind, ...fields }`; sentences are counted from 1 in their part. A cue (`on`) is one to three words copied from those
sentences; `"7:word"` means the word in sentence 7, `"7:"` its first word. The planner turns each cue into `t`, seconds from the start of the PART's film
(title card included), and passes the rest unchanged.

| kind | fields |
|---|---|
| `words` | `a`, `on`, `b`?, `onB`?, `tone`? (`gold`, `red`) for b |
| `big` | `value`, `on`, `start`? + `startOn`? (counts from start to value), `label`?, `endLabel`?, `tone`? |
| `fall` | one bar: `hi:{n,text,on}`, `lo:{n,text,on}`, `pct:{text,on}`?, `back:{text,on}`? (gain needed), `label`? |
| `falls` | `rows` (2 to 4) of `{label, hi, lo, pct}` with the fields of `fall`, side by side |
| `bars` | `label`?, `on`?, `rows` (2 to 4) of `{text, value, n, on, hl?}`; heights true to `n` |
| `recover` | the curve of loss against gain needed: `points` (1 to 4) of `{loss, on, gainOn}`, `run`? `{on, to}` |
| `path` | `shape` (`three-dips`, `climb`, `crash`, `slow-back`, `bubble`, `flat`), `marks` (0 to 4) of `{text, on, at:0..1, tone?}` |
| `list` | `label`?, `on`?, `rows` (2 to 5) of `{text, on, hl?}` |
| `quote` | `text`, `by`, `on`, `hot`? + `hotOn`? + `tone`? |
| `paper` | `look` (`letter`, `newspaper`), `title`, `on`, `rows` (0 to 5) of `{text, value?, on}` |
| `talk` | `people` (1 to 3) of `{hair?, hat?, woman?, mood:-1..1}`, `on`, `say` (1 to 3) of `{who, text, on}` |
| `years` | `from`, `to` (years, up to 30), `on`, `big`?, `bigOn`? |
| `share` | one bar cut in parts: `parts` (2 to 3) of `{text, pct, on, tone?}`, `loss`? `{pct, on, text}` |
| `many` | small bars: `count` (4 to 12), `on`, `one`? `{on, text}` (one falls by half), `all`? `{on, text}` |
| `picture` | `items` (1 to 3) of `{draw, label?, on}`; draw: `house, bank, mill, man, woman, calendar, light, coins, rain, road, umbrella, scale, clock` |

Any scene may have `note` (small source line, no cue). Job file for Python (times in seconds):
`{ id, fps, width, height, brand, fonts:{bold,text}, out, parts:[{ key, number|null, title|null, dur, scenes:[{ kind, from, to, ...fields with t }] }] }`.
`python film.py <job.json> <part key>` draws one part to `<out>/<key>.mp4`, exactly `dur` long; exit code not 0 on any error; prints `LATE` lines (CD5).
Parts are drawn as separate processes, each with its own media folder, at most `min(cores - 1, 3)` together.
