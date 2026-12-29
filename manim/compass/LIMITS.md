# Compass renderer: fields and text limits (planner and renderer must agree)

The numbers are also in `check.py` (`KINDS`), which is what the renderer reads. Limits count characters, spaces included.
A missing or unknown thing stops the render (exit code 2, one line per problem). A text over its limit only prints `WARN`
and is made smaller, so the planner must refuse it.

## Names of the times
The planner turns every cue into a number of seconds from the start of the part film (title card included).
The cue key changes its name and stays in the same place:

| written | in the job | | written | in the job |
|---|---|---|---|---|
| `on` | `t` | | `gainOn` | `gainT` |
| `onB` | `tB` | | `hotOn` | `hotT` |
| `startOn` | `startT` | | `bigOn` | `bigT` |

A cue in a small object changes the same way: `hi:{n,text,on}` becomes `hi:{n,text,t}`, `run:{on,to}` becomes `run:{t,to}`
(`to` is a LOSS in percent, a number, not a cue), `one:{on,text}` becomes `one:{t,text}`.
Every scene also has `from` and `to` in seconds. If the part has a title, no time may be before 1.45.

## Kinds
| kind | texts (most characters) | numbers and rules |
|---|---|---|
| any | `note` 110 | `note` may be left out |
| part | `title` 40, `brand` (job) 26 | `number` 1 to 99 or null |
| `words` | `a` 80, `b` 80 | `tone` `gold` or `red` |
| `big` | `value` 14, `start` 14, `label` 46, `endLabel` 46 | `start` needs `startT`; both then need a number in them; `endLabel` takes the place of `label` when the value is reached |
| `fall` | `hi.text` 12, `lo.text` 12, `pct.text` 8, `back.text` 22, `label` 44 | `hi.n` > `lo.n` >= 0 |
| `falls` | row: `label` 16, `hi.text` 10, `lo.text` 10, `pct.text` 7, `back.text` 12; scene `label` 44 | 2 to 4 rows; as `fall` |
| `bars` | `label` 44; row: `text` 26, `value` 12 | 2 to 4 rows; `n` >= 0, at least one above 0; `hl` true or false |
| `recover` | none | 1 to 4 points; `loss` 1 to 95, at least 8 apart; `run.to` 5 to 95 |
| `path` | mark `text` 18 | 0 to 4 marks; `at` 0 to 1, at least 0.15 apart; `tone` `gold`, `red` or `ink` |
| `list` | `label` 44; row `text` 52 | 2 to 5 rows |
| `quote` | `text` 170, `by` 64, `hot` 40 | `hot` must be a piece of `text`, letter for letter; `tone` (colour of the hot words) `gold` or `red`, red if left out |
| `paper` | `title` 28; row: `text` 30, `value` 12 | `look` `letter` or `newspaper`; 0 to 5 rows |
| `talk` | `say.text` 44 | 1 to 3 people, 1 to 3 lines; `who` counts from 0; `mood` -1 to 1; `hair` `#rrggbb` or `dark`, `brown`, `fair`, `grey`, `red`; `hat` true or false; `woman` true or false (long hair, no tie; grey hair is put up in a bun) |
| `years` | `big` 14 | `from` <= `to`, `to` - `from` at most 30 |
| `share` | part `text` 24, `loss.text` 30 | 2 to 3 parts, each `pct` >= 5, together 100; `tone` `gold`, `blue`, `red` or `dim`; `loss.pct` 1 to 100 |
| `many` | `one.text` 24, `all.text` 30 | `count` 4 to 12 |
| `picture` | `label` 22 | 1 to 3 items; `draw`: `house`, `bank`, `mill`, `man`, `woman`, `calendar`, `light`, `coins`, `rain`, `road`, `umbrella`, `scale`, `clock` |

## Upright films (`tall: true`, 1080x1920): the places that take less
| place | most characters | | place | most characters |
|---|---|---|---|---|
| part `title` (must be there) | 48 | | `quote.text` | 130 |
| `words` `a`, `b` | 60 | | `paper.title` | 24 |
| `big` `value`, `start` | 12 | | `paper` row `text`, `value` | 24, 10 |
| `label` of `fall`, `falls`, `bars`, `list` | 40 | | `talk` `say.text` | 40 |
| `list` row `text` | 44 | | `years.big` | 10 |

All other limits stay the same. In `recover` the losses must be at least 15 apart (wide: 8).
The job also needs `words: [{w, t0, t1}]`; they show 1 to 4 at a time under the drawing. No title card, so times may start at 0.

## Best results
- Four `path` marks of 18 characters fit in an upright film only with long dotted lines. Two or three marks of up to 12 read best.
- Rows of one kind (names under bars, lines of a list or a paper) all get the size of the longest one: one long row makes all of them small.
- The source `note` is one line in a wide film and up to three small lines in an upright one; keep it under 70 characters there.
- `path` always shows "a sketch, not the exact price" and `paper` "a drawing"; a `note` is put after it.

## Try it
`python film.py sample-job.json sample` and `python film.py sample-job-tall.json sample` draw every kind once (into `longvideo/out/`, which git leaves alone).
