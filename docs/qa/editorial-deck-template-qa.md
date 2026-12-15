# QA — Editorial Deck template (#128)

*Spec: [2026-12-13-editorial-deck-template-design.md](../superpowers/specs/2026-12-13-editorial-deck-template-design.md) · Run 2026-12-13.
Evidence: tests/editorial-plan.test.mjs (19/19), tests/editorial-deck-registry.test.mjs (6/6); full suite: no new failures (15 failing, all also failing on the clean tree), local dry run
`longvideo/diagram-episode-dryrun.mjs yt-bot longvideo/diagram-demo/editorial-chat-message.script.json editorial-deck --max-chapters 2`.*

**What this feature is, in one line:** the white editorial look becomes a template you pick for
any channel in the admin panel. Each channel keeps its own name, colour and voice, and the
narration is never rewritten.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | The template is in the registry, uses only approved niche names and says "long videos" (E1) | Registry test loads it through the real validator | PASS — `tests/editorial-deck-registry.test.mjs` E1 |
| 2 | No channel name, slug or colour is written in the template (E2) | Test scans the entry for every known channel slug and label | PASS — E2 test checks every slug, label, handle and accent in both channel lists |
| 3 | Every approved sentence lands in exactly one scene, in order, word for word (E3) | Planner test: joined scene lines equal the script's sentences | PASS — `tests/editorial-plan.test.mjs` E3 |
| 4 | Scenes stay short: at most 2 sentences / about 32 words (E4) | Planner test on a long chapter | PASS — E4 test |
| 5 | One AI call per chapter; anything the AI writes as narration is thrown away (E5) | Planner test with a fake AI that tries to rewrite the words | PASS — E5 test (the fake AI's "REWRITTEN" text never reaches a scene) |
| 6 | A bad or missing AI scene becomes a safe title scene, never a blank screen (E6) | Planner test with broken AI replies | PASS — E6 test (every fallback passes the validator) |
| 7 | With the AI completely down, the episode still plans and renders (E7) | Planner test with an AI that returns nothing | PASS — E7 test (AI throws on every call: the episode still plans) |
| 8 | The slow 3D (WebGL) scene is never used in real episodes (E8) | Planner test: an AI reply asking for it is replaced | PASS — E8 test |
| 9 | Picking this template switches the look; every other template is untouched (E9) | Lane test on the style switch + full test suite green | PASS — full suite: the only new failure was the deliberate template count (21 → 22, updated). The other 15 failures also fail on the clean tree (factory, thumbnails, reports) and are not touched here |
| 10 | Things appear on the word that names them in real episodes too (E10) | Lane test of per-scene word timings + frames from a real render | PASS — E10 test + dry-run frames: rows, nodes and pills land on their spoken words |
| 11 | The channel's colour is used, and a pale colour (yellow, beige) is darkened so it reads on white (E11, E14) | Test of the contrast helper on every live channel accent + a render with a non-violet accent | PASS — tested on every live accent (all ≥ 4.5:1). Dry run as the tech channel: `#38BDF8` → `#257BA1`, badge "BTA" top right |
| 12 | Captions and chapter times still come out (E12) | Dry-run output contains episode.srt and chapter lines | PASS — dry run wrote `episode.srt` (captions from the word timings) and chapter lines `00:00 / 00:13 / 00:40` |
| 13 | Several voice lines per scene play in order, music under them (E15) | Render of the dry run, listened to | PASS (measured, not yet heard by the owner) — AAC track, voice at −20 to −30 dB through the episode, music bed alone at −38 dB after the last line |
| 14 | The old hand-made demo still renders (E16) | `node longvideo/demo/build-cxb-demo.mjs` renders | PASS — one still of the old demo rendered with the changed deck (violet by default). The full demo was not re-rendered |
| 15 | The dry-run tools accept the new template (E17) | Local dry run renders an episode MP4 | PASS — local dry run: 1.2 min episode, 12 scenes, 1 safe fallback, rendered in 2.3 min, nothing uploaded. Plan-only run of the full script: 16 scenes, all usable |
| 16 | The first 30 seconds are a hook made of moving diagrams, opening on the travelling-token scene, never a text screen (E19) | Planner tests + frames from the hook of a real dry run | PASS — E19 tests + dry run: the 33 s hook planned as flow, map, flow, stack, tree (no text). Frame by frame: outlines + the "Packet" token at 0 s, first card at 1 s, "1 s" counter on the spoken "1 second" at 2 s, each card goes solid with a tick as it is named |
| 17 | A scene the AI gets wrong joins the diagram next to it instead of becoming a text screen (E20) | Planner tests (merge order, words kept) | PASS — E20 tests (previous diagram first, else the next; words stay in order; text only when a chapter has no diagram). Dry run: "1 joined a neighbouring diagram" |
| 18 | Fallback headlines read in sentence case, names keep their capitals (E21) | Planner test | PASS — E21 test ("What Happens When You…" → "What happens when you…", Nvidia/OpenAI/AI kept) |
| 19 | The script writer is asked for a 30-second hook; other templates' prompts are unchanged (E22) | Registry tests + doc-template tests | PASS — E22 tests: 69–84 word hook brief for editorial-deck; systems-diagram, money-flow-diagram and living-map-atlas get no hook key and an unchanged prompt |
| 20 | No empty frames: outlines from the cut, packets moving on the arrows, maps centred (E23) | Frames sampled every second from the dry run | PASS — frames every second: no empty frame in the first 33 s; packets move on every connector; "Encrypted packet" fits (font shrinks instead of cutting); a 3-node map uses big cards |
| 21 | Diagrams fill the frame: every scene type, even at its smallest, uses at least 35% of the frame height and reaches 65% of the way down, with card text at least 26 px (E24) | Stills of a 13-scene test deck (every type at its smallest and largest size), each measured for the space its content uses, plus a side-by-side look against a Cloud X Berry frame | PASS (2026-12-15) — 13 stills, each type at its smallest and largest size. Height used, before → after: recap of 3 10% → 38%, one-row map 18% → 38%, 2 bars 20% → 37%, 2-row compare 23% → 38%, 5-step flow 24% → 40%, 2-row tree 31% → 44%; every scene now reaches 76–92% down (was 41–85%). No label overflows or overlaps on the contact sheet. Side by side with a Cloud X Berry white frame at the same scale, card and type size match. Card titles 30–44 px, detail text 20–24 px (map labels may shrink to 22 px only for a single long word). Full suite: the same 17 failures as before the change |
| 22 | The script never opens a chapter on an imagined scene ("Imagine…", "Before dawn…") and never says "the tension builds" or "the payoff" aloud, because a diagram cannot draw a mood; other templates are unchanged (E25) | Doc-template tests (the instruction is present only for editorial-deck; other templates byte-identical) + the next real yt-bot script checked for scene openings | PARTIAL (2026-12-15). Tests PASS: 4 new doc-template tests; the rule reaches only editorial-deck (the other 7 doc templates render the same one-line plan as before); full suite has the same 17 failures as before the change. Still to check: the next real yt-bot script has no "Imagine", "Picture" or mood openings, and no narrated "tension" or "payoff" |
| 23 | The money web shows who pays whom: companies as cards, curved arrows with labels, and coins moving along each arrow. One company most arrows touch sits in the middle (E26) | Renderer stills (a 4-party ring, a 5-party hub, a two-way pair) measured for space used, checked for overlaps | PASS (2026-12-15): stills of a 4-party oval with a two-way pair, a 5-party hub and a 3-party oval use 60–64% of the frame height and reach 89–93% down. Labels draw on top of the cards; two-way arrows bow apart; coins move along drawn arrows. Build-up at 0.3, 1.2 and 2.4 s shows faint outlines from the cut, then nodes solid, then arrows. Found and fixed on the way: a tie for the most arrows, or 3 nodes, made a cramped hub or a flat row, so the hub now needs 4+ nodes and one clear leader |
| 24 | The receipt prints one line per spoken item, the total counts up, and an optional "Paid by" card sits beside it (E27) | Renderer stills (2 lines, 6 lines with total and payer, no payer) measured and checked | PASS (2026-12-15): stills of 2 lines (38% of the height), 6 lines with total and payer (64%, ending 90% down) and 3 lines with an | 24 | The receipt prints one line per spoken item, the total counts up, and an optional "Paid by" card sits beside it (E27) | Renderer stills (2 lines, 6 lines with total and payer, no payer) measured and checked | 1bn total (57%). Lines print one at a time with values counting up; the payer card waits as an outline. Fixed on the way: 6 lines reached 98% down (now tighter), and the shadow doubled the torn edge (it now stops above the tear) |
| 25 | The AI can pick both new scenes, and a bad one (too-long label, arrow to a missing box, a number never said) is rejected and sent back (E28) | Planner and validator tests | PASS (2026-12-15): 3 new planner tests: both types are plannable and allowed in the hook, with coin and bank icons; a good web and a good receipt pass; rejected are an arrow to a missing node, an arrow to itself, 2 nodes, 1 arrow, labels over their limits, 1 or 7 lines, a missing title, and amounts never said ($99, $0.0058). The facts check ignores the node numbers in from/to |

## What you'll see

- The video opens on a 30-second hook drawn as moving diagrams: the whole journey as cards, a token travelling
  card to card on the voice, a counter landing on its spoken number. No text screen in the hook.
- In Studio, **Editorial Deck** is in the template list. Assign it to any channel whose niche is one of its 14 niches.
  Nothing else changes for that channel: you still approve the script at Review.
- The channel's own name, badge (initials) and colour appear. A pale colour is darkened so it reads on white.
- If the AI's plan for a scene is broken, that scene shows a plain headline with spoken words. If the whole look fails,
  the episode falls back to the storybook look and you get an alert, as with the other diagram templates.

## Known limits (not in this feature)

- No photos yet. The reference uses a running example with product photos; per channel, that needs your rule that
  images match the spoken words.
- The AI sometimes needs its second try for a scene (a too-long label, a map arrow to a missing box). The checks catch
  this and send the problems back to the AI.
- Local machines need ffmpeg on PATH for the voice step (the GitHub runners have it).
