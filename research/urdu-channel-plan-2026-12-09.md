# Urdu channel in the Cloud X Berry format — what it needs (2026-12-09)

**Goal.** A channel that makes the Cloud X Berry kind of video — one concrete story, 12–16
chapters, every concept tied to an everyday analogy — but **in Urdu**, for people who do not
follow English. The English format is documented in
`research/cloud-x-berry-style-2026-12-09.md`.

**Why it can work.** The format is not the English language; it is the structure. The topics
(OOP, IAM, networking, JSON) are the same everywhere, and there is far less competition in
Urdu for this specific style. The Urdu channels found so far mostly do long tutorial series
("Python course, part 12"), not the one-video-explains-the-whole-thing format.

---

## What is already proven (2026-12-09)

Rendered all three scripts in Chrome from files now in the repo
(`explainer/public/fonts/`) and screenshotted the result:

- **Urdu in Noto Nastaliq Urdu** — correct right-to-left, joined letters, the authentic
  Pakistani book look. Accent-coloured words work.
- **Urdu in Noto Naskh Arabic** — same words, more legible, less literary.
- **Hindi in Noto Sans Devanagari** — correct, bold weight works.

This mattered because the render runs on Ubuntu CI with no Urdu font — without these files
Urdu text would have shown as empty boxes.

## The four things still needed

| # | What | Why it is missing | Effort |
|---|---|---|---|
| 1 | **Urdu voice** | `voice_lines.py` supports edge + kokoro engines; Edge has Urdu voices (`ur-PK-AsadNeural` male, `ur-PK-UzmaNeural` female) and the voice-id check accepts them already. Nothing is configured. | small — one template field |
| 2 | **Right-to-left layout** | The renderer draws left-to-right. Urdu needs `direction: rtl` and right-aligned text in the heading, captions, labels and the paper cards. Devanagari stays LTR. | medium — renderer change |
| 3 | **Urdu script writing** | The planner prompt is English and writes English narration. It must write the narration *in Urdu* while keeping the chapter structure. | medium — prompt + validation |
| 4 | **Font wiring** | The fonts are in the repo but not yet loaded by `useFonts` in `explainer/remotion/image-doc/look.tsx`, and not referenced by any template. | small |

## Decisions needed before building

1. **Nastaliq or Naskh?** Nastaliq is the beautiful, expected style for Urdu — but it is tall
   and slower to read at caption size. Naskh is plainer and easier on a phone. Many modern Urdu
   channels use Nastaliq for titles and Naskh for captions. My recommendation: **Nastaliq for
   headings, Naskh for captions.**
2. **Which Urdu?** Formal written Urdu (understood across Pakistan and by Urdu speakers in
   India) or casual spoken Urdu mixed with common English technical words (how people actually
   talk — "object", "class", "server" often stay in English). My recommendation: **casual
   spoken Urdu, keeping technical nouns in English**, because that is how the audience speaks
   and it avoids inventing translations nobody uses.
3. **Male or female voice?** Edge gives one of each for Urdu.
4. **One channel or a test first?** My recommendation: **render one 3-minute Urdu sample of a
   known topic (OOP or "what is an API") and judge it before committing to a channel.**

## The risk to be honest about

The script is written by a free-tier model (Gemini Flash / Groq). **Urdu technical writing is
much weaker than English** in those models — expect awkward phrasing, wrong gender agreement,
and English words transliterated badly. This is the single biggest quality risk, bigger than
the rendering. Mitigation: write the script as a human-editable draft, review the first few,
and only automate once the voice and phrasing hold up.

## Order of work, if approved

1. Wire the fonts + `direction` into `ImageDoc` (proves Urdu text on screen with real timing).
2. Add an Urdu voice profile and render a 3-minute sample with an English script translated by
   hand — this isolates *rendering + voice* from *script quality*.
3. Only then let the planner write Urdu, and compare against the hand-translated sample.
