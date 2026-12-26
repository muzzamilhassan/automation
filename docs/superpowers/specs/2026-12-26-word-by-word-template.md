# Word by Word: a new documentary template (spec, EARS)

*QA: [word-by-word-qa.md](../../qa/word-by-word-qa.md). Why: [motion audit, word check](../../research/2026-12-26-bta-motion-audit.md).*

**Owner decisions (26 Dec 2026)**
- Rejected sentence-timed samples: "the animation and motions are not matching with word by word".
- On the hand-made word-by-word sample: "yes this is fantastic, start this word by word style into the automatic system for Behind The AI Bill, and don't change the currently used template; I want a new template, a name for it, and assign it".

**How it works.** The approved words are never changed. After the voice is made, every meaningful spoken word becomes a *beat* at its own time: a picture, an action on a picture, a number, a name or a word card. Beats are grouped into *shots* of about 3 seconds. The AI only helps choose pictures from a fixed list; a built-in dictionary does the job alone when the AI does not answer.

| ID | Requirement |
|---|---|
| WW1 | A new registry template `word-by-word` ("Word by Word") SHALL select this look with `doc_presentation.style: 'words'`. No existing template, prompt, plan or picture SHALL change. |
| WW2 | WHEN an episode is made, the voiced lines SHALL be the approved sentences, word for word, in order. |
| WW3 | Every meaningful word (not a joining word such as "the" or "of") SHALL start a visible change within 0.1 s of being said. |
| WW4 | No shot SHALL stay longer than 6 s while the voice speaks, and the median shot SHALL be 4 s or shorter. |
| WW5 | FACTS. A number, amount, percentage or year on screen SHALL be a number the voice says at that moment, with its own scale and unit. The AI SHALL NOT supply any text: its answer is only a word of the sentence plus ids from the fixed list; anything else is dropped. |
| WW6 | A line chart SHALL carry the word "Illustration" and SHALL show no figures. Up or down SHALL come only from a word that says so, never from the AI. |
| WW7 | WHEN a word says "not", "never", "without" or similar, the next picture SHALL be crossed out, not shown as true. |
| WW8 | Company and person names SHALL be text only: no logos, no faces of real people. |
| WW9 | IF the AI gives no usable answer for a chapter, THEN the dictionary SHALL plan it alone and the log SHALL say so; the video is not held. The AI SHALL get a limited time (6 to 24 minutes, less for a longer video) so the run stays under its 100-minute limit; after that the dictionary finishes. |
| WW10 | Pictures and labels SHALL stay inside the frame, above the caption line, and SHALL not cover each other. |
| WW11 | The spoken words SHALL run along the bottom with the current word marked. Short clips cut from the video SHALL then not add a second caption line. |
| WW12 | A frame SHALL depend only on its own time (the same frame rendered twice is identical). |
| WW13 | Colours and name SHALL come from the channel's own kit; no channel is named in code. |
| WW14 | Icons: Tabler (MIT), only the ones used, with the licence text beside them. No new package. |

## Out of scope
- Real maps, photographs and company footage.
- Other channels: any channel can be given the template in the panel, but only Behind The AI Bill gets it now.
