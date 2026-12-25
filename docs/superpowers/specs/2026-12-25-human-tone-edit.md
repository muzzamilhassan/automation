# Human tone clean-up after the fact check (spec, EARS)

*QA: [human-tone-edit-qa.md](../../qa/human-tone-edit-qa.md).*

**Why:** humanizer rules in the writer's prompt were tested on 25 Dec 2026 (branch human-tone, not merged). AI habits
overall did not fall, and the new scripts passed the fact check 0 of 6 times against 3 of 6 for the old ones. So the
writer stays as it is, and one checked edit runs on the finished script instead.

**Owner decision (25 Dec 2026):** build it in test mode, try it on Behind The AI Bill's published scripts, and keep it
off for every channel until the owner has seen before-and-after scripts.

| ID | Requirement |
|---|---|
| T1 | The step SHALL make at most ONE model call per script, with no retry. |
| T2 | Code SHALL find the habits and send only the safe ones: "you may notice" and "for you" asides, announcing the next line, verdict lines, "not just X", inflated verbs. A sentence with a tacked-on "-ing" explanation or "hidden" SHALL be left alone (25 Dec trial: rewriting those changed who did what), and a reply SHALL NOT add one. A chapter's held on-screen line SHALL NOT be touched. |
| T3 | The model SHALL see only those sentences (at most 30), each with the sentence before it and what to fix. |
| T4 | A reply SHALL be used only if it adds no number, name, quote or counting word; drops no number, name, "not" or doubt word ("may", "about"); says nothing new and leaves no part out (word overlap); removes a habit and adds none. An empty reply (a cut) SHALL be used only for a line with no number or name, at most once per section. |
| T5 | Every other word, and the script passed in, SHALL stay exactly as it was. |
| T6 | IF the call fails or the reply is unusable, THEN the original script SHALL be kept. |
| T7 | The whole edit SHALL be dropped if the habits do not fall, a banned stock phrase appears, or the fact check finds more problems than before. |
| T8 | The record SHALL be stored at `full_render_input.human_tone`; the published words SHALL always be the original ones. |
| T9 | It SHALL run only for a channel whose kit says `humanToneEdit: 'shadow'`. No channel has it. There is no live mode yet. |
