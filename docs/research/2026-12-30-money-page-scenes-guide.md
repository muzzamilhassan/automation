# How to write the pictures of a finished Money Page script

The voice is fixed. You write which picture stands over which sentences, and at which spoken word each part appears. `lib/page-plan.mjs`
reads it, `lib/page-scenes/s01.mjs` is the worked example (it was drawn and looked at). One file per script: `export default { intro: [...], ch1: [...], ..., outro: [...] }`.

Helpers (`k.mjs`): `F(a, b, 'search words', pexelsId, {...})` a film; `R('cue', 'Text', 'icon', {...})` a row; `K('kind', a, b, {...})` any other scene.
`a, b` = first and last sentence of that part, counted from 1. Every sentence belongs to exactly one scene, in order.

**Cues** (`on`, `cross`, `nowOn`, `fill`, `move`, `run`, `end`, `tour`): one to three words copied exactly from those sentences; the thing appears when they are said. They must come in spoken order. When a word is said twice, name the sentence: `'3:rent'`; `'3:'` = the start of sentence 3. Cue the word that MEANS the thing.

| kind | fields | use |
|---|---|---|
| film | `say` (sentence number whose words stand big over the film, at most 18 words), `skip` (leave out its first n words), `hot` (its yellow word), or `tags: [R(...)]` 1 to 3, max 26 letters | about 4 of 10 scenes; at most 9 s |
| words | `say`, `skip`, `hot`, `label`+`on` | opens a chapter (label "Line 2" / "Step 2" / ...), or one short strong sentence |
| split | `q`, `pin`, `label`, `on`, `rows` 1–4 | film beside a list |
| list | `label`, `on`, `rows` 2–5 (max 30 letters; `hl: true` = orange) | steps, reasons |
| ask | `label`, `on`, `rows` 1–4 | questions to the viewer |
| swap | `old`, `on`, `cross`, `now`, `nowOn` (max 34) | a wrong idea crossed out, the better one |
| big | `rows: [R('cue','what it counts','',{value:'$500'})]` 1–2, `stamp` | one or two important numbers |
| sum | `rows` with `n` (minus = taken away), the last row is the result; `unit: ''`/`'%'`; `stamp` | adding up, taking away. The checker does the sum |
| calc | `rows` with `value`, `ops: ['×']` (× ÷ + −), last = result; `about: true` allows 3% | $1,200 ÷ 12 = $100 |
| bars | `label`, `on`, `unit: '$'` or `'%'`, `rows` with `n` 2–4 | comparing amounts of one kind |
| grow | `each`, `times` (2–60), `unit` ('weeks'), `on`, `run`, `end` | small amounts that pile up; each × times must be spoken |
| piles | `heads` two, `rows` with `n: 0` or `1`, max 18 letters | two groups |
| order | `label`, `on`, `rows` 2–4 (max 14 letters; `fill: {on, text}`), `move` (the last row jumps to the top) | who comes first |
| dates | `label`, `on`, `rows` with `month: 'APR'`, `day: 15` (day may be left out) | dates that are spoken |
| page | the script's own page. `write: 'cue'` (its lines appear one by one, once, in the intro); `line: 3, on: 'cue', fill: 'cue'` (that line lights up, then gets filled by hand; ONE for every page line, at the end of its chapter); `tour: [one cue per line]` (the closing walk through all lines); `stamp: {on, text}` (max 16) | the thread of the video |

Rules
1. Only numbers the script says may be shown (the checker refuses others). Texts are the script's own words or a very short plain form of them. Never add a fact, a promise or a year.
2. The picture must make sense with the sound off, and match what is being said at that very moment.
3. Something changes at least every 4 seconds. Never the same kind twice in a row (film may follow film). At least 8 kinds per script. No film twice, also not one that another script uses.
4. Film: real, ordinary people and things; bright enough; no brand, no readable foreign text, no euro notes, no stock-photo posing with fans of money, no alcohol, nobody famous. Look at the contact sheet before you choose a number. The film must show the thing that is said, not a vague mood.
5. Red "x" icon = wrong or missing, "check" = right. Do not put a tag where the words say the same.
6. The last scene of the outro is `words` with the closing question (skip "So tell me:").
Icons: see `PAGE_ICONS` in `lib/page-plan.mjs`.
