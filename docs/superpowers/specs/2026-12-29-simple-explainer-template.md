# Simple Explainer template: long videos and Shorts (owner request 2026-12-29)

Owner: "same theme, typography and design as System Sync Explained … most important is his script, totally easy wording, a non-tech
person can easily understand it", then "use the Achird voice", "arrows instead of circles", "videos are final, build that look into the
channel". The two approved samples are the reference. First channel: Behind The AI Bill. Template id `simple-explainer`, style `simple`.

- **SE1** WHERE a template's `doc_presentation.style` is `simple`, the system SHALL make the long video as light pages: pale blue moving grid, dark Inter headings with one blue or red word, white cards, thin icons, and slow arrows on every line where something moves.
- **SE2** Every picture part SHALL appear at the moment its word is spoken, taken from the word times of the voice. No picture may stay without a change for more than about four seconds.
- **SE3** Every word and number inside a picture SHALL come from the sentences spoken over it. A scene that breaks this is thrown away and the built-in rules draw that part.
- **SE3b** The system SHALL never add a year, a month's day or separate number words together, and SHALL never draw a year or a number without its thing as an amount. A number that counts up SHALL reach its value well before the picture goes away.
- **SE4** The AI SHALL only choose from fixed scene kinds and icons. IF it does not answer, THEN the built-in rules plan the whole video alone.
- **SE4b** WHERE a finished long script carries hand-written `scenes` for a part and the spoken sentences are exactly those of the script, the system SHALL use them without asking the AI. They SHALL cover every sentence once, in order, and follow SE3. IF a fault is found in them, THEN that part is planned by the AI or the rules and the log names the fault.
- **SE5** The voice SHALL be Google's Achird, several chapters in one take (the free allowance is 10 takes a day for each of the two voice models; a long video needs about 3, a Short 1), at a relaxed pace. IF the first Google voice model fails, THEN the second one reads the same words with the same voice; IF both fail, THEN one backup voice reads the whole video. Two voices never mix in one video.
- **SE6** IF a take does not say the script (more than 15% of letters differ), THEN it is made again and never used.
- **SE7** The script SHALL use very easy words: a question first, an everyday story ("Imagine…"), the same thing in AI, a count, a short rule. Every number, name and quotation still passes the facts check.
- **SE7b** The long script SHALL be written in two turns (chapters 1 to 4, then 5 to 7). IF a part has a chapter under 125 words, THEN it is asked for once more, and a chapter under 80 words is never used.
- **SE7c** The finished long scripts in `lib/simple-long-bank.mjs` SHALL be used first, each once, without any AI rewriting. After them the AI writes, and it SHALL invent no price, fee, tip or reason.
- **SE8** WHERE `short_presentation.style` is `simple` and Shorts are "Made fresh each day", each Short SHALL be its own upright video, 40 to 100 seconds, with small label, serif headline, one growing picture and the spoken words under it.
- **SE8b** IF whole sentences are spoken in a Short before its picture has anything to show, and that would leave the card empty for more than 1.6 seconds, THEN the card SHALL show those sentences word by word under the same headline until the sentence that names the first thing (owner request 30 Dec 2026).
- **SE9** The finished Shorts in `lib/simple-short-bank.mjs` SHALL be used first, each once. After them the AI writes one from a checked fact note, and the code SHALL refuse any number or name that is not in the note.
- **SE10** (owner, 31 Dec: every thumbnail of this channel from now on) The thumbnail SHALL show a big headline that says the topic, one part of it coloured, over a small diagram of icon boxes, arrows and short labels on the light page, readable at phone size. It SHALL show no people and no animals. Each finished video SHALL have its own diagram in `lib/simple-thumbs.mjs`, true to its script. For any other video the diagram SHALL be made from the pictures of that video; IF none fits, THEN a row of AI tool icons SHALL be shown.
- **SE11** No music: this channel is voice only (owner, 15 Dec).
- **SE12** All other templates SHALL work exactly as before.
