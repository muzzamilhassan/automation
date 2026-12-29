// Template registry metadata — schema v2 (validated by template-registry.js).
// KEYED BY template_id — the unique registry key and THE identity string of
// the D1/D19 invariant (one string, four homes: assignment id == registry key
// == brain-gate id == review-gate meta id — every consumer indexes THIS object
// by that one string).
//
// Schema v2 fields (Phase 5, spec D1):
// - `template_id` — the unique registry key; REQUIRED on new entries. The
//   legacy 7 entries carry it explicitly = their family id (backward
//   compatible: key == template_id == family id, so existing assignments,
//   pinned majors, and DB rows keep their identity with zero data migration —
//   the `family_id` columns in Neon keep dual meaning because for every
//   pre-Phase-5 row template_id == family_id; see template-registry-db.js).
// - `family` — the VISUAL family id in studio/lib/templates-catalog.js; the
//   gallery/aspect-ratio join. Optional on the legacy 7 (their family IS the
//   key); required together with template_id on new entries, which lets many
//   templates share one visual family (e.g. myth-vs-money on stats-counters).
// - `display_name` — the template's own human name, shown on every Studio
//   surface (templateDisplayName in template-registry.js). Unique across the
//   registry (tests/template-names.test.mjs). Missing → the family's name for
//   the family itself, else the id made readable.
//
// Brain thresholds (#105 Phase 3, spec D8 / review R-1): `variation_threshold`
// and `cross_channel_threshold` are per-template DATA consumed by the
// generator wiring (youtube-engine.mjs registryThresholds). Templates WITHOUT
// explicit values inherit the documented defaults — variation 0.85 cosine,
// cross-channel 0.90 (variation + 0.05) — identical to the brain service's
// BRAIN_DEFAULT_THRESHOLD / BRAIN_CROSS_CHANNEL_BAND. Declare the fields on a
// template only to deviate from those defaults.
//
// Seed notes (issue #102 Task 10):
// - niches are VERBATIM channel-registry strings (validateAssignment does exact
//   matching AND enforces the closed D17 vocabulary — never paraphrase; the
//   canonical strings live in studio/lib/niches.js CANONICAL_NICHES):
//     'History stories'                          — niches.js + lib/brands.json (legacy-4 history lane)
//     'Investing psychology & market wisdom'     — studio/lib/brands.json:51 (investors-compass)
//     'Personal finance rules & money habits'    — studio/lib/brands.json:99 (money-rulebook)
//     'Old money habits & quiet wealth'          — studio/lib/brands.json:147 (debt-free-doctrine)
// - formats are derived from each family's catalog aspectRatios
//   (16:9 -> long, 9:16 -> short) — never declared beyond what the family ships.
// - renderer is 'remotion' for all six: every catalog family is a Remotion
//   template family shipping in-repo at explainer/remotion/families/.
// - required_capabilities never include 'image-gen': the Phase 1 key vault has
//   no generator provider (pixabay/pexels are stock search keys), so declaring
//   it would 422 every assignment. Photo-using families draw from the
//   stock/assets lane, not generation.

// The editorial deck, shared by the white template and its dark twin (E47, 2026-12-16): every
// improvement to EDITORIAL_DECK reaches both. Entries are DATA; nothing below mutates them.
const EDITORIAL_DECK = {
  version: '1.20.0',
  template_id: 'editorial-deck',
  // Script Intelligence Phase 3 (owner-approved 2026-12-17): how the narration sounds. lib/script-styles.mjs
  script_style: { preset: 'explainer-tech' }, // the audience lives in each channel's own kit (kit.audience)
  // reviewer ENFORCED (owner 2026-12-17, v1.16.0): the refined words are used; a script scoring below min_overall is held for Review. lib/script-pipeline.mjs
  quality: { mode: 'enforce', max_refine_rounds: 1, min_overall: 2.0, min_dimension: { accuracy: 1, hook: 1, human_tone: 1 }, lint_blocks_hold: false, packaging: 'on', research: 'on', clip_titles: 'enforce' },
  display_name: 'Editorial Deck',
  family: 'documentary-frames',
  niches: [
    'AI & future tech',
    'Science & how things work',
    'Focus & productivity systems',
    'Human psychology & social dynamics',
    'Entrepreneurship & lean business',
    'Leadership & management wisdom',
    'Sales & negotiation psychology',
    'Investing psychology & market wisdom',
    'Personal finance rules & money habits',
    'Real estate wisdom & property',
    'Insurance explained simply',
    'Small-business tax & legal principles',
    'Healthspan & longevity habits',
    'Sleep & recovery science',
  ],
  formats: ['long'],
  renderer: 'remotion',
  required_capabilities: ['script-gen', 'tts', 'captions'],
  thumb_design: { layout: 'left-stack', accent_word: 'last', scrim_tint: '#0F172A', photo: 'stock' }, // photo: spec 2026-12-26-thumbnail-and-opening-match.md TH5
  // style 'editorial' is what the doc lane reads (lib/diagram-episode.mjs)
  doc_presentation: { style: 'editorial', music_mood: 'calming', scene_pacing: 'sentence' }, // motion floor T1a (owner 2026-12-23, v1.19.0)
  story_structure: {
    doc_render: 'diagram',
    // E43 (2026-12-15, owner: about 15 minutes): 12 chapters of 180–230 words ≈ 2,250 words.
    // chapter_max_words also turns on the short-chapter retry (E45) and the range line (E44).
    sections: ['hook', 'chapters:12', 'outro'],
    chapter_min_words: 180,
    chapter_max_words: 230,
    // the opening 30 seconds: the script writer gets a timed hook brief (lib/doc-template.mjs
    // docHookSpec) and the planner shows it as animated diagrams only, opening on a flow scene
    hook: { seconds: 30 },
    // E25: the hook and every chapter open on something a diagram can draw, never an imagined
    // scene or a mood (lib/doc-template.mjs docStoryPlanLines adds the rule to the script prompt)
    opening: 'concrete',
    // E40–E42 (lib/doc-packaging.mjs): no "| authority" title tail, the proven title shapes in
    // the script prompt, and a plain, honest description (real upload days, "Intro" chapter)
    packaging: { title_suffix: false, title_shapes: true, description: 'plain' },
    beats: [
      'slot 1 opens on the thing working normally — name the parts (people, companies, apps, places) and what travels between them',
      'slot 2 is the steps inside — what happens, one step per sentence, each step named with a concrete verb',
      'slot 3 is the comparison or the cost — two options side by side, or where the time, money or effort actually goes, with the numbers said aloud',
      'slot 4 is the takeaway — the one idea worth remembering, in a single short sentence',
    ],
    hook_classes: [
      'you-use-this-every-day question',
      'one shocking number',
      'the hidden step nobody sees',
    ],
    // E41: the title shapes with the highest median views in the channel audit (15 Dec 2026),
    // as shapes only (X/Y = this episode's subject; never another channel's wording or name)
    title_patterns: [
      'nobody-explained ("Nobody Has Explained X Like This Before")',
      'who-really-pays ("Who Really Pays for X?")',
      'entire-x-explained ("The Entire X Explained")',
      'x-vs-y ("X vs Y: The Most Confused Topic")',
      'finally-makes-sense ("X Will Finally Make Sense After This")',
    ],
    payoff_rule: 'every chapter ends on one clear sentence; the episode closes on one idea in a single sentence — never a summary list',
    has_chapters: true,
    narrative_format: 'chapters',
    format_label: 'Editorial Deck (white, voice-timed diagrams)',
    format_description: 'A clean white explainer: a bold headline with one coloured key word, white cards with a solid coloured shadow, and diagrams that build on the voice. Each part, row, bar and number appears on the word that names it, counters count, bars fill and status pills flip. A new scene every few seconds. Name, colour, badge and voice come from each channel\'s own kit.',
  },
  variation_rules: [
    'distinct subject per video — the system, company or idea examined differs from every one in the channel\'s last 5 videos',
    'no repeated hook across the channel\'s last 5 videos',
    'numbers are written as digits in the sentence that states them, so a bar or counter can show them on the spoken word — the planner never shows a number the narration does not say',
    'name the parts and steps concretely (real company, product, place or role names) so the diagrams have real labels',
    'every number is concrete and checkable from a cited source — prose for the author and the review desk',
  ],
  review_thumb_pick: true,
  safety: {
    required_sources: true,
    review_required: ['all'],
  },
  deprecated: false,
  changelog: [{ version: '1.20.0', date: '2026-12-26', note: 'Thumbnails use a clean photo that fits the title instead of a frame of the video (owner request 2026-12-26: "yes switch"): thumb_design.photo = stock, as the dark deck since 1.9.0. If no photo is found, the frame is used as before.' }, { version: '1.19.0', date: '2026-12-23', note: 'Motion floor ON (owner 2026-12-23: "yes switch it on for the three editorial channels"): doc_presentation.scene_pacing sentence. Each spoken sentence gets its own scene (two only when together 12 words or fewer); items the voice never names are spread across the speech instead of all landing in the first second; compare-card rows appear one per beat; slightly long labels are kept and shrunk (never below 70%) instead of folding the scene into a neighbour. Every deck: waiting cards and title words show as ghosts from the cut, so no scene opens on an empty page. Measured on one 3.7-minute script, same plan rendered twice: still time 58.1% to 35.5%, longest still 20.8 s to 8.4 s, black stretches 8 to 1. Rollback: remove scene_pacing with the next minor bump.' }, { version: '1.18.0', date: '2026-12-19', note: 'Clip titles ENFORCED (owner request 2026-12-19: "turn on enforce mode for clip titles too"): quality.clip_titles enforce. A Short cut from this template\'s videos only goes out with a title that passed the packaging checks against the clip\'s own words (no bait or caps, no unsaid numbers or number words, no advice, mostly the clip\'s words); the clip\'s original titles count only if they pass too. A clip with no passing title is skipped, never published with an unchecked title.' }, { version: '1.17.0', date: '2026-12-17', note: 'Audience moved to the channel kit (owner request 2026-12-17): script_style no longer carries the AI-specific audience line, because this template serves 14 niches. The channel that used it keeps the same line in its own kit (kit.audience), which the style reads (template ◄ kit), so its prompt is unchanged; any other channel put on this template no longer inherits an AI audience.' }, { version: '1.16.0', date: '2026-12-17', note: 'Reviewer ENFORCE with a low bar (owner request 2026-12-17: "turn on enforce mode for the reviewer"; owner chose the low safety bar). quality.mode enforce, min_overall 2.0, per-dimension floors set to 1 (none), lint_blocks_hold false. After the facts check the script gets the critic, ONE rewrite of its weakest sections (no new numbers, names or quotes; reverted if it adds a lint block or scores lower), and a second score; the rewritten words ARE used. A script still scoring below 2.0 out of 5 is held: not auto-approved, one Inbox warning (script_quality_held) and a phone alert; it waits for the owner in Review. If the critic cannot run (rate limit), the script passes. In the Phase 0 baseline (9 pre-style scripts, 1.51-3.04) this bar would have held 2 of 9.' }, { version: '1.15.0', date: '2026-12-17', note: 'Packaged titles ON (owner request 2026-12-17: "turn on packaging on mode for the titles"): quality.packaging on. The checked, chosen title from the packaging call now REPLACES the episode title before the duplicate gate, so the thumbnail and the upload use it; the original title is kept in full_render_input.packaging.original_title. Description and tags are unchanged. A title is only used if it passed every check: no bait, no number or number word the script does not say, no advice or prediction (claim-check rule), mostly words the script says, and not a near-duplicate of a recent upload; if none passes, the original title stays.' }, { version: '1.14.0', date: '2026-12-17', note: 'Audience research ON (owner request 2026-12-17: "turn on research mode too"): quality.research on. Before the script is written, the official YouTube Data API gives up to 15 related videos (2 search.list calls), their question-shaped viewer comments (text only, no names) and the channel\'s own viewer search terms; one call turns them into a brief. Code keeps it honest: \'observed\' items need real evidence ids, numbers not in the evidence are removed, gaps and the suggested angle are labelled hypotheses. The brief is appended to the writer prompt as AUDIENCE BRIEF, which says it is not a source of facts (numbers, names and quotes still come only from the FACTS). Unlike packaging and the reviewer this is NOT shadow: it steers the angle of the script. Any failure = no brief, the script is written as before. Stored as full_render_input.research.' }, { version: '1.13.0', date: '2026-12-17', note: 'Title packaging in shadow mode (owner request 2026-12-17: "turn on packaging shadow mode too"): quality.packaging shadow. After the review, one call writes 3-5 typed title variants, thumbnail texts, description parts, keywords with provenance, tags and hashtags; code drops bait, numbers the script never says, off-topic tags and unknown sources, picks a title, and saves it all with the script (full_render_input.packaging). The uploaded title, description and tags do NOT change. Cost: 1 extra LLM call (2 if the first reply is unusable), then the same 60 s per-minute token pause.' }, { version: '1.12.0', date: '2026-12-17', note: 'Reviewer in shadow mode (Script Intelligence, owner request 2026-12-17: "turn on shadow mode for the reviewer"): quality.mode shadow with max_refine_rounds 1. After the facts check every long script gets the rubric critic, one rewrite of its weakest sections, and a second score; the verdict is saved with the script (full_render_input.quality). The SAME words publish: nothing is held or rewritten in the video. Cost: at most 3 extra LLM calls per long script, then a 60 s pause so the next calls of the job get a fresh per-minute token window.' }, { version: '1.11.0', date: '2026-12-17', note: 'Script style (Script Intelligence Phase 3, owner-approved 2026-12-17): preset explainer-tech. The shared storyteller rules are replaced by an analyst voice (the parts, what moves between them, the consequence), the episode follows a mechanism shape, hooks open on a surprising fact, a contrast or the stakes, sentences average about 13 words (never over 26) with short lines mixed in, the intro and chapters never open on Imagine, Picture or a mood scene, the outro gives a takeaway and the next episode question instead of a subscribe push, and stock AI phrases are banned in the prompt. Audience: curious adults who use AI tools and want to know who pays for them. Why: all 20 recent long scripts opened sections with Imagine or Picture and had about 4% short lines (docs/audits/2026-12-17-script-quality-baseline.md).' }, { version: '1.10.0', date: '2026-12-15', note: 'Flagship length, about 15 minutes (E43–E45; owner: "add the longer flagship videos"). 12 chapters of 180–230 words (was 8 of at least 110, about 7 minutes). The script prompt states the range and that it replaces the 120-150 example; a chapter under 85% of the floor is sent back to be rewritten longer, like a short hook, and never blocks the video. Kept in major 1 because channels pin a major version. The CI job takes about 65 minutes (limit 120).' }, { version: '1.9.0', date: '2026-12-15', note: 'Titles and chapters packaging (E40–E42; owner: "add the titles and chapters packaging"). The uploaded title has no "| authority" tail; the script writer is offered the proven title shapes (Nobody Has Explained X…, Who Really Pays for X?, The Entire X Explained, X vs Y: The Most Confused Topic, X Will Finally Make Sense After This); the description is plain and honest ("<channel> explains: <title>", a Chapters block whose first chapter is Intro, and the real upload days instead of "daily"). Opt-in via story_structure.packaging; every other template keeps its title, description and prompt.' }, { version: '1.8.0', date: '2026-12-15', note: 'Usage meter (E38–E39; owner: "add the usage meter scene"). meter: usage adding up. Rows (what was used and its stated amount) land one by one in a dark terminal-style window, with a cursor waiting on the next line; a white meter card counts up to the stated total while its bar fills. Unlike the audit mock-up there are no timestamps or token counts, because the narration never says them (E18). The planner can pick meter anywhere; amounts never said are rejected.' }, { version: '1.7.0', date: '2026-12-15', note: 'Money split and news page (E35–E37; owner: "add the money split and news page scenes"). split: a total bar with ribbons growing to each part on its spoken word; ribbon widths come from the parts\' own stated amounts (equal widths when a value has no number), never from the plan. news: a reported sentence on a plain redrawn news page; the address bar only ever says "news article" (never a domain, outlet name, colours or logo); a highlighter sweeps the sentence on the voice, a cursor follows, a source line attributes it, and up to two point cards sit beside it. The planner rejects a news sentence or title with words the narration never says, a news page without a source, and any amount or date never said; news never appears in the hook.' }, { version: '1.6.0', date: '2026-12-15', note: 'Chapter badge and timeline (E32–E34; owner: "add the chapter badge and timeline scenes"). Each chapter\'s first scene gets a numbered badge before its headline, and every chapter scene shows a compact indicator beside the mark (chapter number plus one dot per chapter); the hook and the ending show neither, and headlines shrink so they never overlap either. timeline: dated events on a line, each appearing on its spoken date, labels alternating above and below, and an accent line filling to the newest event. The planner can pick timeline anywhere; dates never said are rejected (E18).' }, { version: '1.5.0', date: '2026-12-15', note: 'Number and quote scenes (E29–E31; owner: "add the dot grid and quote card scenes"). dots: a share as a big number beside a grid of dots; the number counts up as that many dots fill on the spoken word (10 dots or fewer sit in two rows of big dots). quote: a person\'s exact words appearing on the voice, with initials (no photos), name, role, year pill and source. The planner can pick dots anywhere and quote outside the hook; it rejects a count or total never said (100 is allowed for a percentage), more filled dots than dots, and any quote whose words the narration does not read (no invented quotes).' }, { version: '1.4.0', date: '2026-12-15', note: 'Two money scenes (E26–E28; owner: "add the money web and receipt scenes"). web: who pays whom, as cards placed automatically (one clear leader in the centre, or an oval), curved arrows with labels, and coins travelling along every arrow. receipt: what one thing costs, line by line on a torn paper receipt; values count up, an optional total and a "Paid by" card. The planner can pick both (also in the hook); bad ones are rejected and sent back (limits, arrows to missing boxes, amounts never said). New coin and bank icons.' }, { version: '1.3.0', date: '2026-12-15', note: 'Scripts open on what a diagram can draw (E25): the script writer is told to open the hook and every chapter on real parts, what moves between them, or a number, never an imagined scene or a mood ("Imagine...", "Before dawn, a humming aisle..."), and never to say "the tension builds" or "the payoff" aloud. On 14 Dec the hook and 7 of 8 chapters opened on scenes that became 10–15 s text screens.' }, { version: '1.2.0', date: '2026-12-15', note: 'Diagrams fill the frame (E24): every scene sizes its cards from how many it has and centres under the headline, so a 3-item recap or a 2-bar chart is as big as a full one (was 20% of the frame height, now 37–65%); card text 26–44 px. Fixes the headline-only blank title scene and title scenes swallowing rejected neighbours.' }, { version: '1.1.0', date: '2026-12-13', note: 'The 30-second hook (owner: "the hook is not added, the start shows text"): the script writer is asked for a timed 30 s hook; the hook is animated diagrams only and opens on a flow scene (a token travels card to card on the voice, a counter lands on its spoken number); a scene the AI gets wrong joins the diagram next to it instead of becoming text; cards are faint outlines from the cut; packets keep moving on the arrows; maps are centred and bigger.' }, { version: '1.0.0', date: '2026-12-13', note: 'White editorial look (issue #128): CxbDeck as a doc-lane style — voice-timed scenes, solid-shadow cards, channel brand from the kit; falls back to the storybook look on any failure. Not assigned to any channel yet — dry runs first.' }],
};

// 2026-12-16 (owner, template audit step 3: "Dark editorial-deck"): the same editorial deck on
// dark surfaces, for channels with a dark identity and light accents (e.g. #D9C7A7,
// #E8C15A). Only the look differs: theme 'dark' -> CxbDeck applyPalette('dark')
// and the accent is made readable on the dark page. Spec: editorial-deck spec E47.
const EDITORIAL_DECK_DARK = {
  ...EDITORIAL_DECK,
  version: '1.9.0',
  template_id: 'editorial-deck-dark',
  thumb_design: { ...EDITORIAL_DECK.thumb_design, photo: 'stock' }, // spec 2026-12-26-thumbnail-and-opening-match.md TH5
  // its own style, never the light deck's AI audience (Script Intelligence Phase 3, 2026-12-17)
  script_style: { preset: 'finance-explainer', allow_imagine: false },
  display_name: 'Editorial Deck — Dark',
  niches: [...EDITORIAL_DECK.niches, 'Old money habits & quiet wealth'],
  doc_presentation: { ...EDITORIAL_DECK.doc_presentation, theme: 'dark' },
  changelog: [{ version: '1.9.0', date: '2026-12-26', note: 'Thumbnails use a clean photo that fits the title instead of a frame of the video (owner request 2026-12-26): thumb_design.photo = stock. Every frame of a deck carries its own words, which showed through the title. If no photo is found, the frame is used as before.' }, { version: '1.8.0', date: '2026-12-23', note: 'Inherits doc_presentation.scene_pacing sentence from editorial-deck 1.19.0. Motion floor ON (owner 2026-12-23: "yes switch it on for the three editorial channels"): doc_presentation.scene_pacing sentence. Each spoken sentence gets its own scene (two only when together 12 words or fewer); items the voice never names are spread across the speech instead of all landing in the first second; compare-card rows appear one per beat; slightly long labels are kept and shrunk (never below 70%) instead of folding the scene into a neighbour. Every deck: waiting cards and title words show as ghosts from the cut, so no scene opens on an empty page. Measured on one 3.7-minute script, same plan rendered twice: still time 58.1% to 35.5%, longest still 20.8 s to 8.4 s, black stretches 8 to 1. Rollback: remove scene_pacing with the next minor bump. On the dark page the ghost is 30% and a waiting title word ghosts in its full colour.' }, { version: '1.7.0', date: '2026-12-19', note: 'Inherits quality.clip_titles enforce from editorial-deck. Clip titles ENFORCED (owner request 2026-12-19: "turn on enforce mode for clip titles too"): quality.clip_titles enforce. A Short cut from this template\'s videos only goes out with a title that passed the packaging checks against the clip\'s own words (no bait or caps, no unsaid numbers or number words, no advice, mostly the clip\'s words); the clip\'s original titles count only if they pass too. A clip with no passing title is skipped, never published with an unchecked title.' }, { version: '1.6.0', date: '2026-12-17', note: 'Inherits the enforce quality block from editorial-deck 1.16.0. Reviewer ENFORCE with a low bar (owner request 2026-12-17: "turn on enforce mode for the reviewer"; owner chose the low safety bar). quality.mode enforce, min_overall 2.0, per-dimension floors set to 1 (none), lint_blocks_hold false. After the facts check the script gets the critic, ONE rewrite of its weakest sections (no new numbers, names or quotes; reverted if it adds a lint block or scores lower), and a second score; the rewritten words ARE used. A script still scoring below 2.0 out of 5 is held: not auto-approved, one Inbox warning (script_quality_held) and a phone alert; it waits for the owner in Review. If the critic cannot run (rate limit), the script passes. In the Phase 0 baseline (9 pre-style scripts, 1.51-3.04) this bar would have held 2 of 9.' }, { version: '1.5.0', date: '2026-12-17', note: 'Inherits quality.packaging on from editorial-deck 1.15.0. Packaged titles ON (owner request 2026-12-17: "turn on packaging on mode for the titles"): quality.packaging on. The checked, chosen title from the packaging call now REPLACES the episode title before the duplicate gate, so the thumbnail and the upload use it; the original title is kept in full_render_input.packaging.original_title. Description and tags are unchanged. A title is only used if it passed every check: no bait, no number or number word the script does not say, no advice or prediction (claim-check rule), mostly words the script says, and not a near-duplicate of a recent upload; if none passes, the original title stays.' }, { version: '1.4.0', date: '2026-12-17', note: 'Inherits quality.research on from editorial-deck 1.14.0. Audience research ON (owner request 2026-12-17: "turn on research mode too"): quality.research on. Before the script is written, the official YouTube Data API gives up to 15 related videos (2 search.list calls), their question-shaped viewer comments (text only, no names) and the channel\'s own viewer search terms; one call turns them into a brief. Code keeps it honest: \'observed\' items need real evidence ids, numbers not in the evidence are removed, gaps and the suggested angle are labelled hypotheses. The brief is appended to the writer prompt as AUDIENCE BRIEF, which says it is not a source of facts (numbers, names and quotes still come only from the FACTS). Unlike packaging and the reviewer this is NOT shadow: it steers the angle of the script. Any failure = no brief, the script is written as before. Stored as full_render_input.research.' }, { version: '1.3.0', date: '2026-12-17', note: 'Inherits quality.packaging shadow from editorial-deck 1.13.0. Title packaging in shadow mode (owner request 2026-12-17: "turn on packaging shadow mode too"): quality.packaging shadow. After the review, one call writes 3-5 typed title variants, thumbnail texts, description parts, keywords with provenance, tags and hashtags; code drops bait, numbers the script never says, off-topic tags and unknown sources, picks a title, and saves it all with the script (full_render_input.packaging). The uploaded title, description and tags do NOT change. Cost: 1 extra LLM call (2 if the first reply is unusable), then the same 60 s per-minute token pause.' }, { version: '1.2.0', date: '2026-12-17', note: 'Inherits quality.mode shadow from editorial-deck 1.12.0. Reviewer in shadow mode (Script Intelligence, owner request 2026-12-17: "turn on shadow mode for the reviewer"): quality.mode shadow with max_refine_rounds 1. After the facts check every long script gets the rubric critic, one rewrite of its weakest sections, and a second score; the verdict is saved with the script (full_render_input.quality). The SAME words publish: nothing is held or rewritten in the video. Cost: at most 3 extra LLM calls per long script, then a 60 s pause so the next calls of the job get a fresh per-minute token window.' }, { version: '1.1.0', date: '2026-12-17', note: 'Script style (Script Intelligence Phase 3, owner-approved 2026-12-17): preset finance-explainer with no Imagine, Picture or mood openings. Calm analyst voice, a myth-buster shape (a belief, what the facts show, what it changes), hooks from the stakes, a surprising fact or a common myth, sentences about 14 words (never over 28) with short lines, a takeaway then a short natural subscribe invitation, stock AI phrases banned. No template audience line: the two channels with a dark identity serve different audiences; a channel kit audience can set one. It does not inherit the light deck AI audience.' }, { version: '1.0.0', date: '2026-12-16', note: 'The editorial deck (everything in editorial-deck 1.10.0: 16 scene types, full-frame diagrams, word-to-word pauses, concrete openings, honest packaging, ~15-minute length) on dark surfaces. For channels with a dark identity; their light accents stay readable on the dark page.' }],
};

export const REGISTRY_META = {
  // ---- history lane ----
  'documentary-frames': {
    version: '1.0.0',
    template_id: 'documentary-frames',
    display_name: 'Documentary Master Frames',
    niches: ['History stories'],
    formats: ['long', 'short'],
    renderer: 'remotion',
    required_capabilities: ['script-gen', 'tts', 'captions'],
    variation_rules: [
      'distinct storyline/focus per video — no two videos cover the same subject or arc',
      'no repeated hook across the channel\'s last 5 videos',
      'rotate opening variants (documentary-open / chapter-card / reconstruction-card) so consecutive videos do not open with the same frame style',
    ],
    safety: { required_sources: true, review_required: [] },
    deprecated: true,
    deprecated_on: '2026-11-23',
    changelog: [{ version: '1.0.0', date: '2026-10-26', note: 'initial registry entry' }],
  },
  'timeline-history': {
    version: '1.0.0',
    template_id: 'timeline-history',
    display_name: 'Chronological Timeline Rail',
    niches: ['History stories'],
    formats: ['long'],
    renderer: 'remotion',
    required_capabilities: ['script-gen', 'tts', 'captions'],
    variation_rules: [
      'distinct storyline/focus per video — each video\'s timeline spine covers a different era or conflict',
      'no repeated hook across the channel\'s last 5 videos',
      'no repeated timeline span: the start/end years and milestone events differ from every prior video on the channel',
    ],
    safety: { required_sources: true, review_required: [] },
    deprecated: true,
    deprecated_on: '2026-11-23',
    changelog: [{ version: '1.0.0', date: '2026-10-26', note: 'initial registry entry' }],
  },
  'photo-stories': {
    version: '1.0.0',
    template_id: 'photo-stories',
    display_name: '2.5D Parallax Photo Story',
    niches: ['History stories'],
    formats: ['long', 'short'],
    renderer: 'remotion',
    required_capabilities: ['script-gen', 'tts', 'captions'],
    variation_rules: [
      'distinct storyline/focus per video — each video portraits a different subject from stock/archival photo sets (no image generation)',
      'no repeated hook across the channel\'s last 5 videos',
      'no reused photo set: each video draws a different subject, year, and caption context',
    ],
    safety: { required_sources: true, review_required: [] },
    deprecated: true,
    deprecated_on: '2026-11-23',
    changelog: [{ version: '1.0.0', date: '2026-10-26', note: 'initial registry entry' }],
  },

  // ---- finance lane (YMYL: every seed requires sources + finance review) ----
  'finance-explainers': {
    version: '1.0.0',
    template_id: 'finance-explainers',
    display_name: 'Macroeconomics & Ledger Story',
    niches: [
      'Investing psychology & market wisdom',
      'Personal finance rules & money habits',
      'Old money habits & quiet wealth',
    ],
    formats: ['long'],
    renderer: 'remotion',
    required_capabilities: ['script-gen', 'tts', 'captions'],
    variation_rules: [
      'distinct storyline/focus per video — each video models a different economic concept (compound growth, debt paydown, market cycle, unit economics — no repeats)',
      'no repeated hook across the channel\'s last 5 videos',
      'each video\'s numbers come from cited sources; no recycled figures from prior videos',
    ],
    // #105 Phase 3 (D8/R-1): finance is the YMYL lane — the brain's variation
    // gate thresholds are pinned explicitly here rather than inherited.
    variation_threshold: 0.85,
    cross_channel_threshold: 0.90,
    // #106 T5b (D18/OQ-4): thumbnail picking is template DATA — review-gated
    // templates launch ON (3 candidates per render; candidate 1 ships; the
    // owner swaps at Studio > Review). The T5 gate reads THIS key.
    review_thumb_pick: true,
    safety: { required_sources: true, review_required: ['finance'] },
    deprecated: true,
    deprecated_on: '2026-11-23',
    changelog: [{ version: '1.0.0', date: '2026-10-26', note: 'initial registry entry' }],
  },
  'editorial-headlines': {
    // T1 formats gate (D1: the family is the format-truth source): this family
    // ships aspectRatios ['16:9'] only, so 'short' was declared beyond what it
    // ships — entry #7 was added before the loader enforced the rule. Corrected
    // to ['long'] (the entry is unassigned, zero live drift). If the lane is
    // meant to run shorts (D7 marks it S+L), the catalog family must gain a
    // 9:16 variant FIRST; then this declaration may add 'short' again.
    version: '1.0.1',
    template_id: 'editorial-headlines',
    display_name: 'Investigative Paper Headlines',
    niches: ['History stories'],
    formats: ['long'],
    renderer: 'remotion',
    required_capabilities: ['script-gen', 'tts', 'captions'],
    variation_rules: [
      'distinct storyline/focus per video — each video investigates a different event, era, or document set (no repeats)',
      'no repeated hook across the channel\'s last 5 videos',
    ],
    safety: { required_sources: true, review_required: [] },
    deprecated: true,
    deprecated_on: '2026-11-23',
    changelog: [
      { version: '1.0.0', date: '2026-10-27', note: 'registry entry #7 — exit-gate proof: data-only addition' },
      { version: '1.0.1', date: '2026-11-01', note: 'formats corrected to [long]: the family ships only 16:9 — short was declared beyond what the family ships (T1 formats gate)' },
    ],
  },

  // ---- Phase 5 PILOT (QA Row P-1 · spec D7 row 8 · review A-H6): myth-vs-money —
  // the STRUCTURE-FAITHFUL money-rulebook retrofit. Zero content risk: the beat
  // slots mirror MR's proven 4-point × 9–12-word numbered money listicle (the
  // kit's script block, yt-brands/brands.mjs), so the P-2 swap changes the
  // GOVERNANCE (review class, disclaimers, beat-plan prompt, thumb picking),
  // never the story the brain writes. Pilot-scope decisions (controller
  // dispatch a9a9f454, ledgered 2026-11-02):
  // - niches carry MR's EXACT kit niche string (money-rulebook, brands.mjs:71)
  //   — the pilot is assignable only where the MR-pilot directive allows; D7
  //   row 8's full 6-string finance cluster widens at γ integration (DATA
  //   edit, zero code).
  // - family: documentary-frames since the 2026-11-04 catalog cleanup (owner
  //   call) — beat-synced-type was removed with the cloned 10–15s pack and
  //   documentary-frames is the interim 9:16-capable kept family; the spec/
  //   QA/plan text says stats-counters — controller reconciles the docs.
  // - NO explicit variation_threshold/cross_channel_threshold: MR's proven
  //   0.85/0.90 ARE the documented defaults, and the brain-wiring pin holds
  //   "only finance-explainers declares the fields" — declare only to deviate
  //   (header note above). Resolves identically to a declared 0.85/0.90.
  'myth-vs-money': {
    version: '1.0.1',
    template_id: 'myth-vs-money',
    display_name: 'Myth vs Money',
    family: 'documentary-frames',
    niches: ['Personal finance rules & money habits'],
    formats: ['short', 'long'],
    renderer: 'remotion',
    required_capabilities: ['script-gen', 'tts', 'captions'],
    // D2: point-slot constraints over the IMMUTABLE shorts skeleton — beats[4]
    // == the MR kit's 4-point numbered money listicle (points: 4, lineWords
    // '9-12', kit-owned). Each beat names what numbered point i must BE.
    // P-3 (D2 long/doc form): sections[] drive the DOC lane — 6 chapters,
    // min 90 words (the shorts beats drive the SHORTS lane).
    story_structure: {
      sections: ['cold_open', 'chapters:6', 'exhibits', 'outro'],
      chapter_min_words: 90,
      beats: [
        'slot 1 states the popular money myth and the $ figure that belief promises or costs — the listicle\'s opening point',
        'slot 2 reverses the myth with the counter-$ evidence — what the real number is, per the cited source',
        'slot 3 explains the mechanism — why the myth fails and the money rule the real number obeys (the reversal\'s second proof)',
        'slot 4 is the what-to-do payoff — one actionable money rule with its actionable $ step',
      ],
      // MR's proven hook shapes: the kit hookRule's trio (question / shocking
      // number / you-stake) spoken in money, plus the myth call-out the story
      // turns on.
      hook_classes: ['shocking $ number', 'money myth call-out', 'you-stake money question'],
      // REPLACE the kit title line (T2a Ruling): the $-figure numbered money
      // listicle — MR's proven titleStyle + its literal titleExamples.
      title_patterns: [
        'numbered money-habit listicle ("7 Money Habits That Quietly Make You Rich")',
        'numbered rules-to-a-$-milestone listicle ("6 Rules for Your First $10,000")',
        'numbered myth-buster listicle with the $-cost figure ("5 Money Myths That Cost You $10,000")',
      ],
      payoff_rule: 'the closing lands the what-to-do payoff — ONE money rule with its $ step, a mic-drop challenge never a summary',
    },
    // D3 bar: every rule names the no-repeat OBJECT, the lookback window, and
    // the enforcement site. Rule 4 is the story-shape prose — labeled
    // unenforceable per the spec's Honest Limits convention.
    variation_rules: [
      'distinct money myth per video — the belief reversed in slot 1 differs from every myth used in the channel\'s last 5 videos (enforced: the variation gate similarity + seed rotation)',
      'no recycled dollar figures — every $ amount in the script and title is new against the channel\'s last 5 videos (enforced: the variation gate similarity + the review desk\'s source check)',
      'no repeated hook across the channel\'s last 5 videos (enforced: the variation gate similarity)',
      'the story is always myth-vs-money — slot 1 states a belief the video then reverses (prose for the author and the review desk, NOT machine-enforced — spec Honest Limits)',
    ],
    // #106 T5b (D18/OQ-4): review-gated template — picking ON from launch so
    // Drill C runs on MR (the QA's binding note: the pilot MUST carry it).
    review_thumb_pick: true,
    // D4: the fixed finance text machine-appended to the upload DESCRIPTION at
    // publish (the tax-shield kit's "Education, not advice" pattern); the
    // contains() save gate refuses a finance record without it.
    safety: { required_sources: true, review_required: ['finance'], disclaimers: ['Education, not financial advice.'] },
    deprecated: true,
    deprecated_on: '2026-11-23',
    changelog: [
      { version: '1.0.0', date: '2026-11-02', note: 'Phase 5 pilot — structure-faithful to the money-rulebook kit format' },
      { version: '1.0.1', date: '2026-11-04', note: 'family re-bound beat-synced-type -> documentary-frames: beat-synced-type removed with the cloned 10–15s pack (owner-approved catalog cleanup); documentary-frames is the interim kept 9:16-capable family' },
    ],
  },

  // ---- Phase 5 MR-2 (owner directive 2026-11-03): red-flags-explained —
  // the STRUCTURE-FAITHFUL retrofit of MR's proven reference video "7 Red
  // Flags That Led to Bernie Madoff Ponzi Explained" (BFCa-bRy-3M, 12:30,
  // 10 chapters): cold-open question hook, numbered red-flag enumeration
  // with $ evidence, collapse + aftermath, closing lesson checklist. Same
  // zero-content-risk rule as the pilot: beats mirror MR's numbered-listicle
  // shorts skeleton with red-flag slot semantics; sections[] drive the DOC
  // lane (10 chapters x >=170 words ≈ the reference's 12:30 runtime).
  // thumb_design carries the reference video's THUMBNAIL (the left-stack
  // look): full-bleed episode frame + red-tinted scrim, top-left chip
  // (dot + SCANDALS), salmon eyebrow, left-anchored Anton headline with the
  // LAST word accented, bottom-right brand mark. The doc lane's frame
  // renderer switches on THIS DATA (spec R4); entries without the block
  // render byte-identical to today (R5, default-inert). Template values win
  // over the kit accent per the T6 precedence.
  'red-flags-explained': {
    version: '1.13.0',
    template_id: 'red-flags-explained',
    // Script Intelligence Phase 3 (owner-approved 2026-12-17). lib/script-styles.mjs
    script_style: { preset: 'finance-explainer', allow_imagine: false }, // the audience lives in each channel's own kit (kit.audience)
    quality: { mode: 'enforce', max_refine_rounds: 1, min_overall: 2.0, min_dimension: { accuracy: 1, hook: 1, human_tone: 1 }, lint_blocks_hold: false, packaging: 'on', research: 'on', clip_titles: 'enforce' }, // owner 2026-12-17: scored and stored, the same words publish
    display_name: 'Red Flags Explained',
    family: 'documentary-frames',
    niches: ['Personal finance rules & money habits'],
    formats: ['long', 'short'],
    renderer: 'remotion',
    required_capabilities: ['script-gen', 'tts', 'captions'],
    thumb_design: {
      layout: 'left-stack',
      // chip + eyebrow removed (owner directive 2026-11-05): the number/name
      // chips carry the identity now; the eyebrow row cluttered the top band.
      brandmark: 'MONEYRULEBOOK',
      accent_word: 'last',
      scrim_tint: '#7A1E1E',
      accent: '#F0776E',
    },
    // STORYBOOK DOC LANE (spec docs/superpowers/specs/2026-11-04-storybook-doc-lane-spec.md,
    // owner research storybook-doc-template-2026-11-04.md): story_structure.doc_render
    // flips the doc lane's VISUAL layer to the DocV2 vox engine — the reference
    // video's editorial storybook look (cream paper, red kicker, ghost-numeral
    // chapter dividers, alternating photo cards, salmon karaoke captions).
    // Structure, review flow, disclaimers, SRT: all unchanged — only the pixels.
    // doc_presentation carries the reference's brand strings (DATA, never code —
    // any channel's template can declare its own and opt in with zero changes).
    doc_presentation: {
      brand: 'MONEY RULEBOOK',
      eyebrow: 'BUSINESS STORIES // MR',
      badge: 'MR',
      // the opening in the video's own look (spec 2026-12-26-thumbnail-and-opening-match.md)
      opening: 'match',
      caption_style: 'ink', // CA1: dark word captions on the cream page
      // P9 (doc-layouts-qa, template audit step 5): the writer's per-chapter photo searches, matched to
      // each sentence; the closest-described unused photo wins, never one described with these words
      photo_searches: true,
      photo_avoid: ['bitcoin', 'crypto', 'cryptocurrency', 'blockchain', 'nft', 'sign', 'signage', 'signboard', 'logo', 'emoji', 'icon', 'illustration', 'cartoon', 'vector', 'render'],
    },
    story_structure: {
      doc_render: 'storybook',
      sections: ['cold_open', 'chapters:10', 'exhibits', 'outro'],
      chapter_min_words: 170,
      beats: [
        'slot 1 opens the red-flag listicle — the scheme or habit and the $ figure it promises, stated as the hook',
        'slot 2 names the first red flag with its $ evidence — the number insiders ignored',
        'slot 3 names the middle red flag — the mechanism that kept the scheme alive and who it drained',
        'slot 4 is the payoff — the red-flag checklist the viewer can run on any opportunity, one rule to keep',
      ],
      // The reference video's hook shapes: the google-search call-out it
      // literally opens with ("people still type ... into Google"), plus the
      // kit's proven money hooks.
      hook_classes: ['google-search question call-out', 'shocking $ number', 'you-stake money question'],
      title_patterns: [
        'numbered red-flags-to-a-collapse explainer ("7 Red Flags That Led to Bernie Madoff Ponzi Explained")',
        'numbered warning-signs listicle with the $-stake ("6 Warning Signs Your Fund Is a Scam")',
        'anatomy-of-a-collapse explainer ("The Fraud That Fooled Wall Street — Explained")',
      ],
      payoff_rule: 'the closing lands the red-flag checklist — the flags recapped as ONE auditable list plus the single rule to keep, a mic-drop never a summary',
    },
    variation_rules: [
      "distinct collapse/case per video — the scheme examined differs from every case in the channel's last 5 videos (enforced: the variation gate similarity + seed rotation)",
      'no recycled red-flag set — each video enumerates different flags against the last 5 videos (enforced: the variation gate similarity)',
      'no repeated hook across the channel\'s last 5 videos (enforced: the variation gate similarity)',
      'every figure is a cited case number sourced to the named collapse (prose for the author and the review desk — spec Honest Limits)',
    ],
    review_thumb_pick: true,
    safety: { required_sources: true, review_required: ['finance'], disclaimers: ['Education, not financial advice.'] },
    deprecated: false,
    changelog: [
      { version: '1.0.0', date: '2026-11-03', note: 'owner-directed structure-faithful retrofit of the MR reference video (BFCa-bRy-3M) + the left-stack doc-thumb design' },
      { version: '1.1.0', date: '2026-11-04', note: 'the doc lane renders this template\'s episodes in the reference\'s STORYBOOK look (story_structure.doc_render = storybook -> DocV2 vox engine; doc_presentation carries the reference brand strings). Structure/review/disclaimers/SRT unchanged.' },
      { version: '1.2.0', date: '2026-11-04', note: 'family re-bound beat-synced-type -> documentary-frames: beat-synced-type removed with the cloned 10–15s pack (owner-approved catalog cleanup); the storybook doc look rides story_structure.doc_render DATA (D19 — family-independent)' },
      { version: '1.3.0', date: '2026-12-16', note: 'template audit step 5: sentence photos match the sentence. The writer gives 3-4 photo searches per chapter; each slide uses the one sharing most words with its sentence; the photo whose description best matches wins, with no repeats in an episode and no crypto/sign/logo/illustration photos (doc_presentation.photo_searches, photo_avoid; doc-layouts-qa P9, R20-R23)' },
      { version: '1.4.0', date: '2026-12-17', note: 'Script style (Script Intelligence Phase 3, owner-approved 2026-12-17): preset finance-explainer with no Imagine, Picture or mood openings; audience: people in the US fixing everyday money habits. Calm analyst voice, myth-buster shape, hooks from the stakes, a surprising fact or a common myth, sentences about 14 words (never over 28) with short lines, a takeaway then a short natural subscribe invitation, stock AI phrases banned. The finance disclaimer and the photo matching of 1.3.0 are unchanged.' },
      { version: '1.5.0', date: '2026-12-17', note: 'Reviewer in shadow mode (Script Intelligence, owner request 2026-12-17: "turn on shadow mode for the reviewer"): quality.mode shadow with max_refine_rounds 1. After the facts check every long script gets the rubric critic, one rewrite of its weakest sections, and a second score; the verdict is saved with the script (full_render_input.quality). The SAME words publish: nothing is held or rewritten in the video. Cost: at most 3 extra LLM calls per long script, then a 60 s pause so the next calls of the job get a fresh per-minute token window.' },
      { version: '1.6.0', date: '2026-12-17', note: 'Title packaging in shadow mode (owner request 2026-12-17: "turn on packaging shadow mode too"): quality.packaging shadow. After the review, one call writes 3-5 typed title variants, thumbnail texts, description parts, keywords with provenance, tags and hashtags; code drops bait, numbers the script never says, off-topic tags and unknown sources, picks a title, and saves it all with the script (full_render_input.packaging). The uploaded title, description and tags do NOT change. Cost: 1 extra LLM call (2 if the first reply is unusable), then the same 60 s per-minute token pause.' },
      { version: '1.7.0', date: '2026-12-17', note: 'Audience research ON (owner request 2026-12-17: "turn on research mode too"): quality.research on. Before the script is written, the official YouTube Data API gives up to 15 related videos (2 search.list calls), their question-shaped viewer comments (text only, no names) and the channel\'s own viewer search terms; one call turns them into a brief. Code keeps it honest: \'observed\' items need real evidence ids, numbers not in the evidence are removed, gaps and the suggested angle are labelled hypotheses. The brief is appended to the writer prompt as AUDIENCE BRIEF, which says it is not a source of facts (numbers, names and quotes still come only from the FACTS). Unlike packaging and the reviewer this is NOT shadow: it steers the angle of the script. Any failure = no brief, the script is written as before. Stored as full_render_input.research.' },
      { version: '1.8.0', date: '2026-12-17', note: 'Packaged titles ON (owner request 2026-12-17: "turn on packaging on mode for the titles"): quality.packaging on. The checked, chosen title from the packaging call now REPLACES the episode title before the duplicate gate, so the thumbnail and the upload use it; the original title is kept in full_render_input.packaging.original_title. Description and tags are unchanged. A title is only used if it passed every check: no bait, no number or number word the script does not say, no advice or prediction (claim-check rule), mostly words the script says, and not a near-duplicate of a recent upload; if none passes, the original title stays.' },
      { version: '1.9.0', date: '2026-12-17', note: 'Reviewer ENFORCE with a low bar (owner request 2026-12-17: "turn on enforce mode for the reviewer"; owner chose the low safety bar). quality.mode enforce, min_overall 2.0, per-dimension floors set to 1 (none), lint_blocks_hold false. After the facts check the script gets the critic, ONE rewrite of its weakest sections (no new numbers, names or quotes; reverted if it adds a lint block or scores lower), and a second score; the rewritten words ARE used. A script still scoring below 2.0 out of 5 is held: not auto-approved, one Inbox warning (script_quality_held) and a phone alert; it waits for the owner in Review. If the critic cannot run (rate limit), the script passes. In the Phase 0 baseline (9 pre-style scripts, 1.51-3.04) this bar would have held 2 of 9.' },
      { version: '1.10.0', date: '2026-12-19', note: 'Audience moved to the channel kit (owner request 2026-12-19): script_style no longer carries an audience line, so a channel later put on this template never inherits another channel\'s audience. The channel that used it keeps the same line in its own kit (kit.audience), which the style reads (template ◄ kit), so its prompt is unchanged.' },
      { version: '1.11.0', date: '2026-12-19', note: 'Clip titles ENFORCED (owner request 2026-12-19: "turn on enforce mode for clip titles too"): quality.clip_titles enforce. A Short cut from this template\'s videos only goes out with a title that passed the packaging checks against the clip\'s own words (no bait or caps, no unsaid numbers or number words, no advice, mostly the clip\'s words); the clip\'s original titles count only if they pass too. A clip with no passing title is skipped, never published with an unchecked title.' },
      { version: '1.12.0', date: '2026-12-26', note: 'The opening matches the video (owner request 2026-12-26): doc_presentation.opening = match. The first page is this template\'s own paper page with the title beside a photo card, and each intro sentence gets its own slide, instead of dark film clips with a dark title.' },
      { version: '1.13.0', date: '2026-12-26', note: 'Word captions in dark ink (owner request 2026-12-26): doc_presentation.caption_style = ink. Pale words with a shadow were hard to read on the cream page; the spoken word keeps its salmon box.' },
    ],
  },

  // ---- Template factory batch 1 (owner "build step 2", 2026-11-05): the
  // storybook look as PICKABLE templates. Same proven engine DATA shape as
  // red-flags-explained (story_structure.doc_render = storybook -> DocV2 vox
  // engine; doc_presentation brand strings with kit fallback) — no new
  // renderer code. Each variant serves ONE canonical niche with niche-shaped
  // beats/hooks/titles. Palette stays the engine's vox (cream/red/Playfair);
  // per-theme palettes are a later engine follow-up. doc_presentation values
  // are DEFAULTS — the channel kit's brand strings win at render time
  // (doc-storybook.mjs docPresentation(meta, kit)).
// ---- Template factory batch 2 (owner 2026-11-05): the 15-niche matrix —
// 10 storybook entries completing coverage (batch 1: history/wisdom/science;
// red-flags-explained: personal finance). Brand strings are KIT-driven (no
// brand/badge here — whichever channel assigns it keeps its own identity);
// palette + voice + music mood + layout cycle are template DATA.

  'cashflow-challenge-storybook': {
    "version": "1.5.0",
    "template_id": "cashflow-challenge-storybook",
    "quality": { "mode": "enforce", "max_refine_rounds": 1, "min_overall": 2.0, "min_dimension": { "accuracy": 1, "hook": 1, "human_tone": 1 }, "lint_blocks_hold": false, "research": "on", "packaging": "on", "clip_titles": "enforce" },
    "script_style": { "preset": "finance-explainer", "allow_imagine": false },
    "display_name": "Cashflow Challenge Storybook",
    "family": "documentary-frames",
    "niches": [
      "Personal finance rules & money habits"
    ],
    "formats": [
      "long",
      "short"
    ],
    "renderer": "remotion",
    "required_capabilities": [
      "script-gen",
      "tts",
      "captions"
    ],
    "doc_presentation": {
      "theme": "brief",
      "voice": "en-US-AndrewNeural",
      "music_mood": "bright",
      "doc_layouts": [
        "split",
        "quote",
        "process",
        "timeline",
        "map",
        "split"
      ],
      "brand": "IRON SAVER",
      "badge": "IS",
      "eyebrow": "FINANCE HABITS // IS"
    },
    "story_structure": {
      "doc_render": "storybook",
      "sections": [
        "cold_open",
        "hook_escalation",
        "deep_investigation",
        "verdict_payoff",
        "outro"
      ],
      "chapter_min_words": 170,
      "beats": [
        "Show a screenshot of the budgeting app (e.g., YNAB) with a $2,000 emergency-fund category highlighted.",
        "Walk through the payroll-split automation that routes 15% of each paycheck into a high-yield savings account.",
        "Demonstrate the envelope-style budgeting sheet with color-coded categories for needs, wants, and savings.",
        "Reveal a before-and-after net-worth chart illustrating a $5,000 boost after one year of the habit stack."
      ],
      "hook_classes": [
        "shocking stat",
        "personal story",
        "what-if scenario"
      ],
      "title_patterns": [
        "\"The $2,000 Emergency Fund Hack That Turned Into $8,000 in 90 Days\"",
        "\"How I Automated a $500 Monthly Surplus Using Envelope Apps\"",
        "\"From $2K to $8K: The 3-Month Cash-Flow Stack That Works\""
      ],
      "payoff_rule": "Never spend more than you earn; automate the surplus and watch it compound.",
      "has_chapters": false,
      "narrative_format": "full_story",
      "format_label": "Full Story (Continuous Narrative)",
      "format_description": "Full continuous narrative documentary arc — seamless story progression with zero chapter dividers."
    },
    "variation_rules": [
      "distinct subject/arc per video — differs from every one in the channel's last 5 videos (enforced: the variation gate similarity + seed rotation)",
      "no recycled example set against the last 5 videos (enforced: the variation gate similarity)",
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      "every figure and fact is a cited source (prose for the author and the review desk — spec Honest Limits)"
    ],
    "review_thumb_pick": true,
    "safety": {
      "required_sources": true,
      "review_required": ["all"],
      "disclaimers": [
        "The strategies shown focus on personal finance habits and are not a substitute for professional financial advice."
      ]
    },
    "deprecated": false,
    "changelog": [
      {
        "version": "1.0.0",
        "date": "2026-11-05",
        "note": "template bot draft — staged, awaiting owner approval (--approve)"
      },
      {
        "version": "1.0.0",
        "date": "2026-11-17",
        "note": "approved by the owner in the Studio drafts inbox (no content change; the line above is the draft's own note)"
      },
      {
        "version": "1.1.0",
        "date": "2026-12-17",
        "note": "Audience research ON (owner request 2026-12-17: \"turn on research mode for all templates\"): quality { mode: off, research: on }. On a long video, the official YouTube Data API gives up to 15 related videos (2 search.list calls), their question-shaped viewer comments (verbatim, no names) and the channel's own viewer search terms; one LLM call turns them into an AUDIENCE BRIEF appended to the writer prompt. It steers the angle only and says it is not a source of facts. The reviewer stays off (mode off) and titles are unchanged. Any failure = no brief, the script is written as before."
      },
      {
        "version": "1.2.0",
        "date": "2026-12-17",
        "note": "Packaged titles ON (owner request 2026-12-17: \"turn on packaging on mode for all templates\"): quality.packaging on. On a long video, one LLM call writes 3-5 typed title variants, thumbnail texts, description parts, keywords and tags; code drops bait, numbers or number words the script does not say, advice or predictions, unsaid words, unknown sources and recent near-duplicates, and the chosen title REPLACES the episode title before the duplicate gate (thumbnail and upload follow; the original is kept in full_render_input.packaging.original_title). Description and tags unchanged. No passing title = the original stays. The reviewer stays off (mode off)."
      },
      {
        "version": "1.3.0",
        "date": "2026-12-17",
        "note": "Script style ON (owner request 2026-12-17: \"turn on styles for all templates\"): script_style preset finance-explainer, allow_imagine false. The writer prompt swaps the shared storyteller rules for this preset's voice, its story shape and hook styles, sentence lengths with short lines, no Imagine, Picture or mood openings, a takeaway-led outro and a list of banned stock phrases. No template audience line (the template serves several channels; a channel kit audience can set one). Why: all 20 recent long scripts opened sections with Imagine or Picture and had about 4% short lines (docs/audits/2026-12-17-script-quality-baseline.md)."
      },
      {
        "version": "1.4.0",
        "date": "2026-12-17",
        "note": "Reviewer ENFORCE with the owner's low bar (owner request 2026-12-17: \"turn on enforce mode for all templates\"; same bar the owner chose for the 4 live templates): quality.mode enforce, min_overall 2.0, per-dimension floors 1 (none), lint_blocks_hold false, max_refine_rounds 1. After the facts check: rubric critic; a script under 2.0 gets ONE rewrite of its weakest sections (no new numbers, names or quotes; reverted if it adds a lint block or scores lower) and is scored again; still under 2.0 = held for the owner (not auto-approved, warning script_quality_held). If the critic cannot run, the script passes."
      },
      {
        "version": "1.5.0",
        "date": "2026-12-19",
        "note": "Clip titles ENFORCED (owner request 2026-12-19: \"turn on enforce mode for clip titles too\"): quality.clip_titles enforce. A Short cut from this template's videos only goes out with a title that passed the packaging checks against the clip's own words (no bait or caps, no unsaid numbers or number words, no advice, mostly the clip's words); the clip's original titles count only if they pass too. A clip with no passing title is skipped, never published with an unchecked title."
      }
    ]
  },

  'money-flow-diagram': {
    "version": "1.5.0",
    "template_id": "money-flow-diagram",
    "quality": { "mode": "enforce", "max_refine_rounds": 1, "min_overall": 2.0, "min_dimension": { "accuracy": 1, "hook": 1, "human_tone": 1 }, "lint_blocks_hold": false, "research": "on", "packaging": "on", "clip_titles": "enforce" },
    "script_style": { "preset": "finance-explainer", "allow_imagine": false },
    "display_name": "Money Flow Diagram",
    "family": "documentary-frames",
    "niches": [
      "Personal finance rules & money habits",
      "Investing psychology & market wisdom",
      "Old money habits & quiet wealth",
      "Real estate wisdom & property",
      "Insurance explained simply",
      "Small-business tax & legal principles",
      "Entrepreneurship & lean business"
    ],
    "formats": [
      "long",
      "short"
    ],
    "renderer": "remotion",
    "required_capabilities": [
      "script-gen",
      "tts",
      "captions"
    ],
    "thumb_design": {
      "layout": "left-stack",
      "accent_word": "last",
      "scrim_tint": "#0F2A22"
    },
    "doc_presentation": {
      "style": "tile",
      "music_mood": "bright"
    },
    "story_structure": {
      "doc_render": "diagram",
      "sections": [
        "cold_open",
        "chapters:10",
        "exhibits",
        "outro"
      ],
      "chapter_min_words": 120,
      "beats": [
        "slot 1 shows where the money goes today — the income, the accounts and the bills it flows through, with real dollar amounts",
        "slot 2 names the leak — the one flow that quietly drains the account, its monthly $ cost and why nobody notices it",
        "slot 3 flips the order — the rule that reroutes the money, step by step, each step a flow the viewer could draw",
        "slot 4 is the payoff — the same money after 1, 5 and 10 years, compared side by side in plain numbers"
      ],
      "hook_classes": [
        "where-did-my-money-go question",
        "shocking $ leak number",
        "same money, two outcomes"
      ],
      "title_patterns": [
        "money-flow explainer (\"Where Your Paycheck Actually Goes — Explained\")",
        "one-rule rewire (\"Pay Yourself First: The Order That Builds Wealth\")",
        "side-by-side outcome (\"Same $4,000 Salary, Two Very Different Lives\")"
      ],
      "payoff_rule": "the closing lands one before/after comparison in plain numbers plus the single rule to keep — a mic-drop, never a summary",
      "has_chapters": true,
      "narrative_format": "chapters",
      "format_label": "Money Flow (animated diagram)",
      "format_description": "Money as a living diagram on dark tiles: paycheck, bills, savings and debt are boxes joined by arrows, and money flows between them as the narrator says each word — leaks drain, savings grow, the numbers count up on screen. Name, colours and voice come from each channel's own kit."
    },
    "variation_rules": [
      "distinct money flow per video — the habit or account mechanism differs from every case in the channel's last 5 videos (enforced: the variation gate similarity + seed rotation)",
      "no recycled example set — different dollar scenarios against the last 5 videos (enforced: the variation gate similarity)",
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      "every figure is concrete and checkable (a stated salary, rate or period) — prose for the author and the review desk"
    ],
    "review_thumb_pick": true,
    "safety": {
      "required_sources": true,
      "review_required": [
        "finance"
      ],
      "disclaimers": [
        "Education, not financial advice."
      ]
    },
    "deprecated": false,
    "changelog": [
      {
        "version": "1.0.0",
        "date": "2026-11-17",
        "note": "step 1 (owner-approved): the Living Diagram doc look for ANY money channel — story_structure.doc_render = diagram renders the approved words as one diagram per chapter, cues fired on the spoken word; brand name/colours/voice come from each channel's kit; falls back to the storybook look on any failure (docs/qa/step1-mr-voice-moneyflow-qa.md, docs/templates/living-diagram.md)"
      },
      {
        "version": "1.1.0",
        "date": "2026-12-17",
        "note": "Audience research ON (owner request 2026-12-17: \"turn on research mode for all templates\"): quality { mode: off, research: on }. On a long video, the official YouTube Data API gives up to 15 related videos (2 search.list calls), their question-shaped viewer comments (verbatim, no names) and the channel's own viewer search terms; one LLM call turns them into an AUDIENCE BRIEF appended to the writer prompt. It steers the angle only and says it is not a source of facts. The reviewer stays off (mode off) and titles are unchanged. Any failure = no brief, the script is written as before."
      },
      {
        "version": "1.2.0",
        "date": "2026-12-17",
        "note": "Packaged titles ON (owner request 2026-12-17: \"turn on packaging on mode for all templates\"): quality.packaging on. On a long video, one LLM call writes 3-5 typed title variants, thumbnail texts, description parts, keywords and tags; code drops bait, numbers or number words the script does not say, advice or predictions, unsaid words, unknown sources and recent near-duplicates, and the chosen title REPLACES the episode title before the duplicate gate (thumbnail and upload follow; the original is kept in full_render_input.packaging.original_title). Description and tags unchanged. No passing title = the original stays. The reviewer stays off (mode off)."
      },
      {
        "version": "1.3.0",
        "date": "2026-12-17",
        "note": "Script style ON (owner request 2026-12-17: \"turn on styles for all templates\"): script_style preset finance-explainer, allow_imagine false. The writer prompt swaps the shared storyteller rules for this preset's voice, its story shape and hook styles, sentence lengths with short lines, no Imagine, Picture or mood openings, a takeaway-led outro and a list of banned stock phrases. No template audience line (the template serves several channels; a channel kit audience can set one). Why: all 20 recent long scripts opened sections with Imagine or Picture and had about 4% short lines (docs/audits/2026-12-17-script-quality-baseline.md)."
      },
      {
        "version": "1.4.0",
        "date": "2026-12-17",
        "note": "Reviewer ENFORCE with the owner's low bar (owner request 2026-12-17: \"turn on enforce mode for all templates\"; same bar the owner chose for the 4 live templates): quality.mode enforce, min_overall 2.0, per-dimension floors 1 (none), lint_blocks_hold false, max_refine_rounds 1. After the facts check: rubric critic; a script under 2.0 gets ONE rewrite of its weakest sections (no new numbers, names or quotes; reverted if it adds a lint block or scores lower) and is scored again; still under 2.0 = held for the owner (not auto-approved, warning script_quality_held). If the critic cannot run, the script passes."
      },
      {
        "version": "1.5.0",
        "date": "2026-12-19",
        "note": "Clip titles ENFORCED (owner request 2026-12-19: \"turn on enforce mode for clip titles too\"): quality.clip_titles enforce. A Short cut from this template's videos only goes out with a title that passed the packaging checks against the clip's own words (no bait or caps, no unsaid numbers or number words, no advice, mostly the clip's words); the clip's original titles count only if they pass too. A clip with no passing title is skipped, never published with an unchecked title."
      }
    ]
  },

  'mr-case-files-storybook': {
    "version": "1.5.0",
    "template_id": "mr-case-files-storybook",
    "quality": { "mode": "enforce", "max_refine_rounds": 1, "min_overall": 2.0, "min_dimension": { "accuracy": 1, "hook": 1, "human_tone": 1 }, "lint_blocks_hold": false, "research": "on", "packaging": "on", "clip_titles": "enforce" },
    "script_style": { "preset": "finance-explainer", "allow_imagine": false, "storytelling": "case-study" },
    "display_name": "Case Files Storybook",
    "family": "documentary-frames",
    "niches": [
      "Personal finance rules & money habits"
    ],
    "formats": [
      "long",
      "short"
    ],
    "renderer": "remotion",
    "required_capabilities": [
      "script-gen",
      "tts",
      "captions"
    ],
    "doc_presentation": {
      "style": "statement-receipt",
      "theme": "signal",
      "voice": "en-US-BrianNeural",
      "music_mood": "driving",
      "doc_layouts": [
        "quote",
        "stat",
        "quote",
        "versus",
        "quote",
        "split"
      ],
      "brand": "LEDGER PROOF",
      "badge": "LP",
      "eyebrow": "CASE FILES // LP"
    },
    "story_structure": {
      "doc_render": "storybook",
      "sections": [
        "cold_open",
        "hook_escalation",
        "deep_investigation",
        "verdict_payoff",
        "outro"
      ],
      "chapter_min_words": 170,
      "beats": [
        "Opening: A family's grocery receipt shows $412 in a normal week — the audit finds $186 of it was pure friction, not food.",
        "Evidence: The bank statement line nobody reads — the $11.99 subscription that renewed 34 times, circled in red on the exhibit.",
        "Mechanism: The receipt audit ritual: every purchase gets a category, a verdict stamp, and a rule that stops the leak.",
        "Payoff: The closed case — $2,910 redirected to savings in one year, stamped VERIFIED."
      ],
      "hook_classes": [
        "the-exhibit reveal",
        "the-leaked line",
        "the-verdict close"
      ],
      "title_patterns": [
        "The $186 Grocery Lie: What a 30-Day Receipt Audit Really Finds",
        "Exhibit A: The $11.99 Charge That Renewed 34 Times",
        "Case Closed: $2,910 Redirected to Savings in One Year"
      ],
      "payoff_rule": "the closing stamps the verdict and hands the viewer the audit rule",
      "has_chapters": false,
      "narrative_format": "full_story",
      "format_label": "Full Story (Continuous Narrative)",
      "format_description": "Full continuous narrative documentary arc — seamless story progression with zero chapter dividers."
    },
    "variation_rules": [
      "distinct subject/arc per video — differs from every one in the channel's last 5 videos (enforced: the variation gate similarity + seed rotation)",
      "no recycled example set against the last 5 videos (enforced: the variation gate similarity)",
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      "every figure and fact is a cited source (prose for the author and the review desk — spec Honest Limits)"
    ],
    "review_thumb_pick": true,
    "safety": {
      "required_sources": true,
      "review_required": ["all"],
      "disclaimers": [
        "Educational money audits with cited sources — not financial advice."
      ]
    },
    "deprecated": false,
    "changelog": [
      {
        "version": "1.0.0",
        "date": "2026-11-09",
        "note": "family F1 statement-receipt draft (MR pilot) — staged, awaiting owner approval (--approve)"
      },
      {
        "version": "1.0.0",
        "date": "2026-11-17",
        "note": "approved by the owner in the Studio drafts inbox (no content change; the line above is the draft's own note)"
      },
      {
        "version": "1.1.0",
        "date": "2026-12-17",
        "note": "Audience research ON (owner request 2026-12-17: \"turn on research mode for all templates\"): quality { mode: off, research: on }. On a long video, the official YouTube Data API gives up to 15 related videos (2 search.list calls), their question-shaped viewer comments (verbatim, no names) and the channel's own viewer search terms; one LLM call turns them into an AUDIENCE BRIEF appended to the writer prompt. It steers the angle only and says it is not a source of facts. The reviewer stays off (mode off) and titles are unchanged. Any failure = no brief, the script is written as before."
      },
      {
        "version": "1.2.0",
        "date": "2026-12-17",
        "note": "Packaged titles ON (owner request 2026-12-17: \"turn on packaging on mode for all templates\"): quality.packaging on. On a long video, one LLM call writes 3-5 typed title variants, thumbnail texts, description parts, keywords and tags; code drops bait, numbers or number words the script does not say, advice or predictions, unsaid words, unknown sources and recent near-duplicates, and the chosen title REPLACES the episode title before the duplicate gate (thumbnail and upload follow; the original is kept in full_render_input.packaging.original_title). Description and tags unchanged. No passing title = the original stays. The reviewer stays off (mode off)."
      },
      {
        "version": "1.3.0",
        "date": "2026-12-17",
        "note": "Script style ON (owner request 2026-12-17: \"turn on styles for all templates\"): script_style preset finance-explainer with a case-study shape, allow_imagine false. The writer prompt swaps the shared storyteller rules for this preset's voice, its story shape and hook styles, sentence lengths with short lines, no Imagine, Picture or mood openings, a takeaway-led outro and a list of banned stock phrases. No template audience line (the template serves several channels; a channel kit audience can set one). Why: all 20 recent long scripts opened sections with Imagine or Picture and had about 4% short lines (docs/audits/2026-12-17-script-quality-baseline.md)."
      },
      {
        "version": "1.4.0",
        "date": "2026-12-17",
        "note": "Reviewer ENFORCE with the owner's low bar (owner request 2026-12-17: \"turn on enforce mode for all templates\"; same bar the owner chose for the 4 live templates): quality.mode enforce, min_overall 2.0, per-dimension floors 1 (none), lint_blocks_hold false, max_refine_rounds 1. After the facts check: rubric critic; a script under 2.0 gets ONE rewrite of its weakest sections (no new numbers, names or quotes; reverted if it adds a lint block or scores lower) and is scored again; still under 2.0 = held for the owner (not auto-approved, warning script_quality_held). If the critic cannot run, the script passes."
      },
      {
        "version": "1.5.0",
        "date": "2026-12-19",
        "note": "Clip titles ENFORCED (owner request 2026-12-19: \"turn on enforce mode for clip titles too\"): quality.clip_titles enforce. A Short cut from this template's videos only goes out with a title that passed the packaging checks against the clip's own words (no bait or caps, no unsaid numbers or number words, no advice, mostly the clip's words); the clip's original titles count only if they pass too. A clip with no passing title is skipped, never published with an unchecked title."
      }
    ]
  },

  'old-verses-storybook': {
    "version": "1.11.0",
    "template_id": "old-verses-storybook",
    // Script Intelligence Phase 3 (owner-approved 2026-12-17): keeps the storyteller voice, bans Imagine/mood openings
    "script_style": { "preset": "documentary", "allow_imagine": false },
    "quality": { "mode": "enforce", "max_refine_rounds": 1, "min_overall": 2.0, "min_dimension": { "accuracy": 1, "hook": 1, "human_tone": 1 }, "lint_blocks_hold": false, "packaging": "on", "research": "on", "clip_titles": "enforce" },
    "display_name": "Old Verses Storybook",
    "family": "documentary-frames",
    "niches": [
      "Timeless wisdom, self-mastery & human psychology"
    ],
    "formats": [
      "long",
      "short"
    ],
    "renderer": "remotion",
    "required_capabilities": [
      "script-gen",
      "tts",
      "captions"
    ],
    // the thumbnail design the other channels use (owner 2026-12-26, spec 2026-12-26-thumbnail-and-opening-match.md TH1)
    "thumb_design": {
      "layout": "left-stack",
      "brandmark": "QUOTEQUARRY",
      "accent_word": "last",
      "scrim_tint": "#0A0A0A",
      "accent": "#F5E31C"
    },
    "doc_presentation": {
      "style": "landscape-quote",
      "theme": "letterpress",
      "opening": "match",
      "voice": "en-US-EmmaNeural",
      "music_mood": "mystical",
      "doc_layouts": [
        "quote",
        "split",
        "quote",
        "stat",
        "quote",
        "split"
      ],
      "brand": "OLD VERSES",
      "badge": "OV",
      "eyebrow": "TIMELESS VERSES // OV",
      "background": "broll",
      "on_screen": "held-line",
      "text_cards": "quote_only",
      "footage_avoid": ["laptop", "computer", "phone", "smartphone", "iphone", "tablet", "screen", "monitor", "keyboard", "router", "wifi", "internet", "technology", "office", "sneakers", "sneaker", "shoes", "logo", "brand", "neon", "selfie", "headphones", "gaming", "coding", "data"]
    },
    "story_structure": {
      "doc_render": "storybook",
      "sections": [
        "cold_open",
        "hook_escalation",
        "deep_investigation",
        "verdict_payoff",
        "outro"
      ],
      "chapter_min_words": 170,
      "beats": [
        "Opening: Marcus Aurelius wrote to himself at dawn, never for an audience — the Meditations were private notes that survived an empire.",
        "Evidence: The letter Seneca sent at 3AM — 'every night, examine your day' — and the psychology that proves the habit works.",
        "Mechanism: Why the verses endure: they compress a rule into rhythm, and rhythm survives translation after translation.",
        "Payoff: The evening verse practice — one line, read slowly, before the lamp goes out."
      ],
      "hook_classes": [
        "the-private note",
        "the-letter",
        "the-evening practice"
      ],
      "title_patterns": [
        "Marcus Aurelius Never Meant for You to Read This",
        "The 3AM Letter That Taught Rome to Examine a Day",
        "One Verse a Night: The Oldest Evening Practice on Record"
      ],
      "payoff_rule": "the closing leaves one verse held in silence — the viewer reads it nightly",
      "has_chapters": false,
      "narrative_format": "full_story",
      "format_label": "Full Story (Continuous Narrative)",
      "format_description": "Full continuous narrative documentary arc — seamless story progression with zero chapter dividers."
    },
    "variation_rules": [
      "distinct subject/arc per video — differs from every one in the channel's last 5 videos (enforced: the variation gate similarity + seed rotation)",
      "no recycled example set against the last 5 videos (enforced: the variation gate similarity)",
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      "every figure and fact is a cited source (prose for the author and the review desk — spec Honest Limits)"
    ],
    "review_thumb_pick": true,
    "safety": {
      "required_sources": true,
      "review_required": ["all"],
      "disclaimers": [
        "Philosophy and history retold from cited sources — not psychological or medical advice."
      ]
    },
    "deprecated": false,
    "changelog": [
      {
        "version": "1.0.0",
        "date": "2026-11-09",
        "note": "family F4 landscape-quote draft — staged, awaiting owner approval (--approve)"
      },
      {
        "version": "1.0.0",
        "date": "2026-11-17",
        "note": "approved by the owner in the Studio drafts inbox (no content change; the line above is the draft's own note)"
      },
      {
        "version": "1.1.0",
        "date": "2026-11-27",
        "note": "owner request (QQ): continuous flow — doc_presentation.background = broll puts one stock video clip per shot (~15-30 s) behind the whole runtime; the background and letterbox no longer restart each sentence"
      },
      {
        "version": "1.2.0",
        "date": "2026-12-16",
        "note": "template audit step 4 (owner choice): one held line per chapter instead of every sentence as a quote (doc_presentation.on_screen = held-line); the other slides show footage and captions only. Stock footage is searched from each chapter's own camera-friendly searches, and clips tagged with gadget or brand words are skipped (footage_avoid). doc-layouts-qa P8, R13-R19"
      },
      {
        "version": "1.3.0",
        "date": "2026-12-17",
        "note": "Script style (Script Intelligence Phase 3, owner-approved 2026-12-17): preset documentary, so the storyteller rules stay word for word, plus: the intro and chapters never open on Imagine, Picture or a mood scene, sentences about 14 words (never over 30) with short lines, the outro gives a takeaway then a short natural subscribe invitation, stock AI phrases banned. The held line and footage of 1.2.0 are unchanged."
      },
      {
        "version": "1.4.0",
        "date": "2026-12-17",
        "note": "Reviewer in shadow mode (Script Intelligence, owner request 2026-12-17: \"turn on shadow mode for the reviewer\"): quality.mode shadow with max_refine_rounds 1. After the facts check every long script gets the rubric critic, one rewrite of its weakest sections, and a second score; the verdict is saved with the script (full_render_input.quality). The SAME words publish: nothing is held or rewritten in the video. Cost: at most 3 extra LLM calls per long script, then a 60 s pause so the next calls of the job get a fresh per-minute token window."
      },
      {
        "version": "1.5.0",
        "date": "2026-12-17",
        "note": "Title packaging in shadow mode (owner request 2026-12-17: \"turn on packaging shadow mode too\"): quality.packaging shadow. After the review, one call writes 3-5 typed title variants, thumbnail texts, description parts, keywords with provenance, tags and hashtags; code drops bait, numbers the script never says, off-topic tags and unknown sources, picks a title, and saves it all with the script (full_render_input.packaging). The uploaded title, description and tags do NOT change. Cost: 1 extra LLM call (2 if the first reply is unusable), then the same 60 s per-minute token pause."
      },
      {
        "version": "1.6.0",
        "date": "2026-12-17",
        "note": "Audience research ON (owner request 2026-12-17: \"turn on research mode too\"): quality.research on. Before the script is written, the official YouTube Data API gives up to 15 related videos (2 search.list calls), their question-shaped viewer comments (text only, no names) and the channel's own viewer search terms; one call turns them into a brief. Code keeps it honest: 'observed' items need real evidence ids, numbers not in the evidence are removed, gaps and the suggested angle are labelled hypotheses. The brief is appended to the writer prompt as AUDIENCE BRIEF, which says it is not a source of facts (numbers, names and quotes still come only from the FACTS). Unlike packaging and the reviewer this is NOT shadow: it steers the angle of the script. Any failure = no brief, the script is written as before. Stored as full_render_input.research."
      },
      {
        "version": "1.7.0",
        "date": "2026-12-17",
        "note": "Packaged titles ON (owner request 2026-12-17: \"turn on packaging on mode for the titles\"): quality.packaging on. The checked, chosen title from the packaging call now REPLACES the episode title before the duplicate gate, so the thumbnail and the upload use it; the original title is kept in full_render_input.packaging.original_title. Description and tags are unchanged. A title is only used if it passed every check: no bait, no number or number word the script does not say, no advice or prediction (claim-check rule), mostly words the script says, and not a near-duplicate of a recent upload; if none passes, the original title stays."
      },
      {
        "version": "1.8.0",
        "date": "2026-12-17",
        "note": "Reviewer ENFORCE with a low bar (owner request 2026-12-17: \"turn on enforce mode for the reviewer\"; owner chose the low safety bar). quality.mode enforce, min_overall 2.0, per-dimension floors set to 1 (none), lint_blocks_hold false. After the facts check the script gets the critic, ONE rewrite of its weakest sections (no new numbers, names or quotes; reverted if it adds a lint block or scores lower), and a second score; the rewritten words ARE used. A script still scoring below 2.0 out of 5 is held: not auto-approved, one Inbox warning (script_quality_held) and a phone alert; it waits for the owner in Review. If the critic cannot run (rate limit), the script passes. In the Phase 0 baseline (9 pre-style scripts, 1.51-3.04) this bar would have held 2 of 9."
      },
      {
        "version": "1.9.0",
        "date": "2026-12-19",
        "note": "Clip titles ENFORCED (owner request 2026-12-19: \"turn on enforce mode for clip titles too\"): quality.clip_titles enforce. A Short cut from this template's videos only goes out with a title that passed the packaging checks against the clip's own words (no bait or caps, no unsaid numbers or number words, no advice, mostly the clip's words); the clip's original titles count only if they pass too. A clip with no passing title is skipped, never published with an unchecked title."
      },
      {
        "version": "1.10.0",
        "date": "2026-12-23",
        "note": "Only the quote or one key line on screen (owner decision D4, 2026-12-23): doc_presentation.text_cards = quote_only. The word-by-word captions are no longer burned into the video, so the picture is the footage, the title at the start, one held line per chapter and the follow line at the end. When a chapter quotes a person, the writer is asked to use the quoted words as the held line, and the card shows who said it (only when the sentence names the speaker). The YouTube subtitle track is unchanged. Shorts cut from these videos get the clip lane's own captions; the caption-free second render is skipped."
      },
      {
        "version": "1.11.0",
        "date": "2026-12-26",
        "note": "Better thumbnail and opening (owner request 2026-12-26). thumb_design left-stack: the photo in its own colours, the title on the left with its last word in the accent, no glow, and a long title is never cut. doc_presentation.opening = match: the title shows for the first sentence only, then the opening goes on in this template's own look, with a new clip about every 8 s from the writer's footage searches."
      }
    ]
  },

  'paper-trail-storybook': {
    "version": "1.5.0",
    "template_id": "paper-trail-storybook",
    "quality": { "mode": "enforce", "max_refine_rounds": 1, "min_overall": 2.0, "min_dimension": { "accuracy": 1, "hook": 1, "human_tone": 1 }, "lint_blocks_hold": false, "research": "on", "packaging": "on", "clip_titles": "enforce" },
    "script_style": { "preset": "finance-explainer", "allow_imagine": false },
    "display_name": "Paper Trail Storybook",
    "family": "documentary-frames",
    "niches": [
      "Personal finance rules & money habits"
    ],
    "formats": [
      "long",
      "short"
    ],
    "renderer": "remotion",
    "required_capabilities": [
      "script-gen",
      "tts",
      "captions"
    ],
    "doc_presentation": {
      "style": "collage-archive",
      "theme": "vox",
      "voice": "en-US-AndrewNeural",
      "music_mood": "bright",
      "doc_layouts": [
        "split",
        "quote",
        "split",
        "process",
        "quote",
        "split"
      ],
      "brand": "PAPER TRAIL",
      "badge": "PT",
      "eyebrow": "THE MONEY ARCHIVE // PT"
    },
    "story_structure": {
      "doc_render": "storybook",
      "sections": [
        "cold_open",
        "hook_escalation",
        "deep_investigation",
        "verdict_payoff",
        "outro"
      ],
      "chapter_min_words": 170,
      "beats": [
        "Opening: A shoebox of receipts from 1974 — and the price tags that explain every money argument your family still has.",
        "Evidence: The clipping from the folder: 'A dollar saved is a dollar earned' — printed in a paper that cost five cents.",
        "Mechanism: Inflation as a storyteller — how each decade rewrote the same rule in new numbers.",
        "Payoff: The archive habit — one folder, one page a month, and your own paper trail becomes the lesson."
      ],
      "hook_classes": [
        "the-shoebox reveal",
        "the-clipping",
        "the-archive habit"
      ],
      "title_patterns": [
        "The 1974 Shoebox of Receipts That Explains Every Money Argument",
        "A Dollar Saved: The Clipping That Outlived Its Newspaper",
        "Start a Paper Trail: One Folder, One Page a Month"
      ],
      "payoff_rule": "the closing files the lesson — one habit the viewer starts this month",
      "narrative_format": "full_story",
      "has_chapters": false,
      "format_label": "Full Story (Continuous Narrative)",
      "format_description": "Full continuous narrative documentary arc — seamless story progression with zero chapter dividers."
    },
    "variation_rules": [
      "distinct subject/arc per video — differs from every one in the channel's last 5 videos (enforced: the variation gate similarity + seed rotation)",
      "no recycled example set against the last 5 videos (enforced: the variation gate similarity)",
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      "every figure and fact is a cited source (prose for the author and the review desk — spec Honest Limits)"
    ],
    "review_thumb_pick": true,
    "safety": {
      "required_sources": true,
      "review_required": ["all"],
      "disclaimers": [
        "Money-history storytelling with cited sources — not financial advice."
      ]
    },
    "deprecated": false,
    "changelog": [
      {
        "version": "1.0.0",
        "date": "2026-11-09",
        "note": "family F7 collage-archive draft (MR pilot #2) — staged, awaiting owner approval (--approve)"
      },
      {
        "version": "1.0.0",
        "date": "2026-11-17",
        "note": "approved by the owner in the Studio drafts inbox (no content change; the line above is the draft's own note)"
      },
      {
        "version": "1.1.0",
        "date": "2026-12-17",
        "note": "Audience research ON (owner request 2026-12-17: \"turn on research mode for all templates\"): quality { mode: off, research: on }. On a long video, the official YouTube Data API gives up to 15 related videos (2 search.list calls), their question-shaped viewer comments (verbatim, no names) and the channel's own viewer search terms; one LLM call turns them into an AUDIENCE BRIEF appended to the writer prompt. It steers the angle only and says it is not a source of facts. The reviewer stays off (mode off) and titles are unchanged. Any failure = no brief, the script is written as before."
      },
      {
        "version": "1.2.0",
        "date": "2026-12-17",
        "note": "Packaged titles ON (owner request 2026-12-17: \"turn on packaging on mode for all templates\"): quality.packaging on. On a long video, one LLM call writes 3-5 typed title variants, thumbnail texts, description parts, keywords and tags; code drops bait, numbers or number words the script does not say, advice or predictions, unsaid words, unknown sources and recent near-duplicates, and the chosen title REPLACES the episode title before the duplicate gate (thumbnail and upload follow; the original is kept in full_render_input.packaging.original_title). Description and tags unchanged. No passing title = the original stays. The reviewer stays off (mode off)."
      },
      {
        "version": "1.3.0",
        "date": "2026-12-17",
        "note": "Script style ON (owner request 2026-12-17: \"turn on styles for all templates\"): script_style preset finance-explainer, allow_imagine false. The writer prompt swaps the shared storyteller rules for this preset's voice, its story shape and hook styles, sentence lengths with short lines, no Imagine, Picture or mood openings, a takeaway-led outro and a list of banned stock phrases. No template audience line (the template serves several channels; a channel kit audience can set one). Why: all 20 recent long scripts opened sections with Imagine or Picture and had about 4% short lines (docs/audits/2026-12-17-script-quality-baseline.md)."
      },
      {
        "version": "1.4.0",
        "date": "2026-12-17",
        "note": "Reviewer ENFORCE with the owner's low bar (owner request 2026-12-17: \"turn on enforce mode for all templates\"; same bar the owner chose for the 4 live templates): quality.mode enforce, min_overall 2.0, per-dimension floors 1 (none), lint_blocks_hold false, max_refine_rounds 1. After the facts check: rubric critic; a script under 2.0 gets ONE rewrite of its weakest sections (no new numbers, names or quotes; reverted if it adds a lint block or scores lower) and is scored again; still under 2.0 = held for the owner (not auto-approved, warning script_quality_held). If the critic cannot run, the script passes."
      },
      {
        "version": "1.5.0",
        "date": "2026-12-19",
        "note": "Clip titles ENFORCED (owner request 2026-12-19: \"turn on enforce mode for clip titles too\"): quality.clip_titles enforce. A Short cut from this template's videos only goes out with a title that passed the packaging checks against the clip's own words (no bait or caps, no unsaid numbers or number words, no advice, mostly the clip's words); the clip's original titles count only if they pass too. A clip with no passing title is skipped, never published with an unchecked title."
      }
    ]
  },

  'silicon-pulse-storybook': {
    "version": "1.5.0",
    "template_id": "silicon-pulse-storybook",
    "quality": { "mode": "enforce", "max_refine_rounds": 1, "min_overall": 2.0, "min_dimension": { "accuracy": 1, "hook": 1, "human_tone": 1 }, "lint_blocks_hold": false, "research": "on", "packaging": "on", "clip_titles": "enforce" },
    "script_style": { "preset": "explainer-tech", "allow_imagine": false },
    "display_name": "Silicon Pulse Storybook",
    "family": "documentary-frames",
    "niches": [
      "AI & future tech"
    ],
    "formats": [
      "long",
      "short"
    ],
    "renderer": "remotion",
    "required_capabilities": [
      "script-gen",
      "tts",
      "captions"
    ],
    "doc_presentation": {
      "style": "glass-number",
      "theme": "volt",
      "voice": "en-US-AndrewNeural",
      "music_mood": "grooving",
      "doc_layouts": [
        "split",
        "stat",
        "split",
        "terminal",
        "quote",
        "split"
      ],
      "brand": "SILICON PULSE",
      "badge": "SP",
      "eyebrow": "TECH DECODED // SP"
    },
    "story_structure": {
      "doc_render": "storybook",
      "sections": [
        "cold_open",
        "hook_escalation",
        "deep_investigation",
        "verdict_payoff",
        "outro"
      ],
      "chapter_min_words": 170,
      "beats": [
        "Opening: The counter nobody watches — a modern data center passes 10 quadrillion operations while you read this title.",
        "Evidence: The benchmark sheet: same model, same prompt, 3 different chips — the spread is wider than three generations of phones.",
        "Mechanism: What a TOPS actually measures, and why marketing floors and lab ceilings tell different stories.",
        "Payoff: The decoder ring — three numbers on any AI datasheet that predict real-world feel."
      ],
      "hook_classes": [
        "the-running counter",
        "the-benchmark spread",
        "the-decoder ring"
      ],
      "title_patterns": [
        "10 Quadrillion Operations: Watching a Data Center Breathe",
        "Same Model, 3 Chips — A Benchmark Spread Bigger Than 3 Phone Generations",
        "The 3 Numbers on an AI Datasheet That Actually Matter"
      ],
      "payoff_rule": "the closing hands the viewer the decoder ring for the next datasheet they see",
      "has_chapters": false,
      "narrative_format": "full_story",
      "format_label": "Full Story (Continuous Narrative)",
      "format_description": "Full continuous narrative documentary arc — seamless story progression with zero chapter dividers."
    },
    "variation_rules": [
      "distinct subject/arc per video — differs from every one in the channel's last 5 videos (enforced: the variation gate similarity + seed rotation)",
      "no recycled example set against the last 5 videos (enforced: the variation gate similarity)",
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      "every figure and fact is a cited source (prose for the author and the review desk — spec Honest Limits)"
    ],
    "review_thumb_pick": true,
    "safety": {
      "required_sources": true,
      "review_required": ["all"],
      "disclaimers": [
        "Technology analysis with cited sources — not investment or security advice."
      ]
    },
    "deprecated": false,
    "changelog": [
      {
        "version": "1.0.0",
        "date": "2026-11-09",
        "note": "family F5 glass-number draft — staged, awaiting owner approval (--approve)"
      },
      {
        "version": "1.0.0",
        "date": "2026-11-17",
        "note": "approved by the owner in the Studio drafts inbox (no content change; the line above is the draft's own note)"
      },
      {
        "version": "1.1.0",
        "date": "2026-12-17",
        "note": "Audience research ON (owner request 2026-12-17: \"turn on research mode for all templates\"): quality { mode: off, research: on }. On a long video, the official YouTube Data API gives up to 15 related videos (2 search.list calls), their question-shaped viewer comments (verbatim, no names) and the channel's own viewer search terms; one LLM call turns them into an AUDIENCE BRIEF appended to the writer prompt. It steers the angle only and says it is not a source of facts. The reviewer stays off (mode off) and titles are unchanged. Any failure = no brief, the script is written as before."
      },
      {
        "version": "1.2.0",
        "date": "2026-12-17",
        "note": "Packaged titles ON (owner request 2026-12-17: \"turn on packaging on mode for all templates\"): quality.packaging on. On a long video, one LLM call writes 3-5 typed title variants, thumbnail texts, description parts, keywords and tags; code drops bait, numbers or number words the script does not say, advice or predictions, unsaid words, unknown sources and recent near-duplicates, and the chosen title REPLACES the episode title before the duplicate gate (thumbnail and upload follow; the original is kept in full_render_input.packaging.original_title). Description and tags unchanged. No passing title = the original stays. The reviewer stays off (mode off)."
      },
      {
        "version": "1.3.0",
        "date": "2026-12-17",
        "note": "Script style ON (owner request 2026-12-17: \"turn on styles for all templates\"): script_style preset explainer-tech, allow_imagine false. The writer prompt swaps the shared storyteller rules for this preset's voice, its story shape and hook styles, sentence lengths with short lines, no Imagine, Picture or mood openings, a takeaway-led outro and a list of banned stock phrases. No template audience line (the template serves several channels; a channel kit audience can set one). Why: all 20 recent long scripts opened sections with Imagine or Picture and had about 4% short lines (docs/audits/2026-12-17-script-quality-baseline.md)."
      },
      {
        "version": "1.4.0",
        "date": "2026-12-17",
        "note": "Reviewer ENFORCE with the owner's low bar (owner request 2026-12-17: \"turn on enforce mode for all templates\"; same bar the owner chose for the 4 live templates): quality.mode enforce, min_overall 2.0, per-dimension floors 1 (none), lint_blocks_hold false, max_refine_rounds 1. After the facts check: rubric critic; a script under 2.0 gets ONE rewrite of its weakest sections (no new numbers, names or quotes; reverted if it adds a lint block or scores lower) and is scored again; still under 2.0 = held for the owner (not auto-approved, warning script_quality_held). If the critic cannot run, the script passes."
      },
      {
        "version": "1.5.0",
        "date": "2026-12-19",
        "note": "Clip titles ENFORCED (owner request 2026-12-19: \"turn on enforce mode for clip titles too\"): quality.clip_titles enforce. A Short cut from this template's videos only goes out with a title that passed the packaging checks against the clip's own words (no bait or caps, no unsaid numbers or number words, no advice, mostly the clip's words); the clip's original titles count only if they pass too. A clip with no passing title is skipped, never published with an unchecked title."
      }
    ]
  },

  'switchboard-storybook': {
    "version": "1.5.0",
    "template_id": "switchboard-storybook",
    "quality": { "mode": "enforce", "max_refine_rounds": 1, "min_overall": 2.0, "min_dimension": { "accuracy": 1, "hook": 1, "human_tone": 1 }, "lint_blocks_hold": false, "research": "on", "packaging": "on", "clip_titles": "enforce" },
    "script_style": { "preset": "educational", "allow_imagine": false },
    "display_name": "Switchboard Storybook",
    "family": "documentary-frames",
    "niches": [
      "Focus & productivity systems"
    ],
    "formats": [
      "long",
      "short"
    ],
    "renderer": "remotion",
    "required_capabilities": [
      "script-gen",
      "tts",
      "captions"
    ],
    "doc_presentation": {
      "style": "board-system",
      "theme": "volt",
      "voice": "en-US-AndrewNeural",
      "music_mood": "driving",
      "doc_layouts": [
        "process",
        "split",
        "quote",
        "stat",
        "split",
        "terminal"
      ],
      "brand": "THE SWITCHBOARD",
      "badge": "SW",
      "eyebrow": "SYSTEMS BOARD // SW"
    },
    "story_structure": {
      "doc_render": "storybook",
      "sections": [
        "cold_open",
        "hook_escalation",
        "deep_investigation",
        "verdict_payoff",
        "outro"
      ],
      "chapter_min_words": 170,
      "beats": [
        "Opening: The board flips: 4 lines in, 4 lines out — the operator connecting every call was the original single-tasker.",
        "Evidence: The logbook: operators handling 300 calls a day made fewer errors than the experiment with parallel lines.",
        "Mechanism: Context switching costs — the 23-minute refocus tax, measured, and why the board never paid it.",
        "Payoff: Your switchboard rule — one line at a time, and the checklist that keeps it that way."
      ],
      "hook_classes": [
        "the-board flips",
        "the-logbook record",
        "the-operator rule"
      ],
      "title_patterns": [
        "The 1920s Operators Who Beat Multitasking 100 Years Early",
        "300 Calls a Day, Fewer Errors: The Single-Line Logbook",
        "The 23-Minute Tax Your Brain Pays Every Time You Switch"
      ],
      "payoff_rule": "the closing sets the switchboard rule — one line, one task, one day",
      "has_chapters": false,
      "narrative_format": "full_story",
      "format_label": "Full Story (Continuous Narrative)",
      "format_description": "Full continuous narrative documentary arc — seamless story progression with zero chapter dividers."
    },
    "variation_rules": [
      "distinct subject/arc per video — differs from every one in the channel's last 5 videos (enforced: the variation gate similarity + seed rotation)",
      "no recycled example set against the last 5 videos (enforced: the variation gate similarity)",
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      "every figure and fact is a cited source (prose for the author and the review desk — spec Honest Limits)"
    ],
    "review_thumb_pick": true,
    "safety": {
      "required_sources": true,
      "review_required": ["all"],
      "disclaimers": [
        "Productivity history and research summaries from cited sources — not psychological or medical advice."
      ]
    },
    "deprecated": false,
    "changelog": [
      {
        "version": "1.0.0",
        "date": "2026-11-09",
        "note": "family F8 board-system draft — staged, awaiting owner approval (--approve)"
      },
      {
        "version": "1.0.0",
        "date": "2026-11-17",
        "note": "approved by the owner in the Studio drafts inbox (no content change; the line above is the draft's own note)"
      },
      {
        "version": "1.1.0",
        "date": "2026-12-17",
        "note": "Audience research ON (owner request 2026-12-17: \"turn on research mode for all templates\"): quality { mode: off, research: on }. On a long video, the official YouTube Data API gives up to 15 related videos (2 search.list calls), their question-shaped viewer comments (verbatim, no names) and the channel's own viewer search terms; one LLM call turns them into an AUDIENCE BRIEF appended to the writer prompt. It steers the angle only and says it is not a source of facts. The reviewer stays off (mode off) and titles are unchanged. Any failure = no brief, the script is written as before."
      },
      {
        "version": "1.2.0",
        "date": "2026-12-17",
        "note": "Packaged titles ON (owner request 2026-12-17: \"turn on packaging on mode for all templates\"): quality.packaging on. On a long video, one LLM call writes 3-5 typed title variants, thumbnail texts, description parts, keywords and tags; code drops bait, numbers or number words the script does not say, advice or predictions, unsaid words, unknown sources and recent near-duplicates, and the chosen title REPLACES the episode title before the duplicate gate (thumbnail and upload follow; the original is kept in full_render_input.packaging.original_title). Description and tags unchanged. No passing title = the original stays. The reviewer stays off (mode off)."
      },
      {
        "version": "1.3.0",
        "date": "2026-12-17",
        "note": "Script style ON (owner request 2026-12-17: \"turn on styles for all templates\"): script_style preset educational, allow_imagine false. The writer prompt swaps the shared storyteller rules for this preset's voice, its story shape and hook styles, sentence lengths with short lines, no Imagine, Picture or mood openings, a takeaway-led outro and a list of banned stock phrases. No template audience line (the template serves several channels; a channel kit audience can set one). Why: all 20 recent long scripts opened sections with Imagine or Picture and had about 4% short lines (docs/audits/2026-12-17-script-quality-baseline.md)."
      },
      {
        "version": "1.4.0",
        "date": "2026-12-17",
        "note": "Reviewer ENFORCE with the owner's low bar (owner request 2026-12-17: \"turn on enforce mode for all templates\"; same bar the owner chose for the 4 live templates): quality.mode enforce, min_overall 2.0, per-dimension floors 1 (none), lint_blocks_hold false, max_refine_rounds 1. After the facts check: rubric critic; a script under 2.0 gets ONE rewrite of its weakest sections (no new numbers, names or quotes; reverted if it adds a lint block or scores lower) and is scored again; still under 2.0 = held for the owner (not auto-approved, warning script_quality_held). If the critic cannot run, the script passes."
      },
      {
        "version": "1.5.0",
        "date": "2026-12-19",
        "note": "Clip titles ENFORCED (owner request 2026-12-19: \"turn on enforce mode for clip titles too\"): quality.clip_titles enforce. A Short cut from this template's videos only goes out with a title that passed the packaging checks against the clip's own words (no bait or caps, no unsaid numbers or number words, no advice, mostly the clip's words); the clip's original titles count only if they pass too. A clip with no passing title is skipped, never published with an unchecked title."
      }
    ]
  },

  'systems-diagram': {
    "version": "1.5.0",
    "template_id": "systems-diagram",
    "quality": { "mode": "enforce", "max_refine_rounds": 1, "min_overall": 2.0, "min_dimension": { "accuracy": 1, "hook": 1, "human_tone": 1 }, "lint_blocks_hold": false, "research": "on", "packaging": "on", "clip_titles": "enforce" },
    "script_style": { "preset": "explainer-tech", "allow_imagine": false },
    "display_name": "Systems Diagram",
    "family": "documentary-frames",
    "niches": [
      "AI & future tech",
      "Science & how things work",
      "Focus & productivity systems",
      "Human psychology & social dynamics",
      "Leadership & management wisdom",
      "Sales & negotiation psychology",
      "Travel & geography explained"
    ],
    "formats": [
      "long",
      "short"
    ],
    "renderer": "remotion",
    "required_capabilities": [
      "script-gen",
      "tts",
      "captions"
    ],
    "thumb_design": {
      "layout": "left-stack",
      "accent_word": "last",
      "scrim_tint": "#05131F"
    },
    "doc_presentation": {
      "style": "glow",
      "music_mood": "calming"
    },
    "story_structure": {
      "doc_render": "diagram",
      "sections": [
        "cold_open",
        "chapters:10",
        "exhibits",
        "outro"
      ],
      "chapter_min_words": 120,
      "beats": [
        "slot 1 opens on the system working normally — the parts (people, apps, servers, places) and how one request or decision travels between them",
        "slot 2 is the breaking point — the moment the flow overloads, leaks or fails, with the number that shows how bad it gets",
        "slot 3 is the mechanism that fixes it — one part added or one rule changed, explained step by step as flows between the parts",
        "slot 4 is the payoff — the same system under the same load, now holding, with the one idea worth remembering"
      ],
      "hook_classes": [
        "everything-breaks-at-3am cold open",
        "one shocking number",
        "you-use-this-every-day question"
      ],
      "title_patterns": [
        "how-it-works explainer (\"How Apps Survive a Million Requests\")",
        "numbered concepts (\"5 Ideas Behind Every App You Use\")",
        "breaking-point story (\"Why One Slow Server Can Crash Everything\")"
      ],
      "payoff_rule": "the closing replays the system once more, now working, and lands one idea in a single sentence — never a summary list",
      "has_chapters": true,
      "narrative_format": "chapters",
      "format_label": "Systems Diagram (animated, neon)",
      "format_description": "How a system works, drawn live in neon on a dark grid: parts appear as glowing nodes, arrows carry requests and data between them, and each step lights up exactly when the narrator says it. Name, colours and voice come from each channel's own kit."
    },
    "variation_rules": [
      "distinct system per video — the mechanism examined differs from every one in the channel's last 5 videos (enforced: the variation gate similarity + seed rotation)",
      "no recycled example set against the last 5 videos (enforced: the variation gate similarity)",
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      "every number is concrete and attributable (a measured rate, a count, a date) — prose for the author and the review desk"
    ],
    "review_thumb_pick": true,
    "safety": {
      "required_sources": true,
      "review_required": ["all"]
    },
    "deprecated": false,
    "changelog": [
      {
        "version": "1.0.0",
        "date": "2026-11-17",
        "note": "the Living Diagram doc look in the glow style (owner: reusable for future channels) — same engine as money-flow-diagram (story_structure.doc_render = diagram, doc_presentation.style = glow); brand name/colours/voice come from each channel's kit; falls back to the storybook look on any failure (docs/templates/living-diagram.md)"
      },
      {
        "version": "1.1.0",
        "date": "2026-12-17",
        "note": "Audience research ON (owner request 2026-12-17: \"turn on research mode for all templates\"): quality { mode: off, research: on }. On a long video, the official YouTube Data API gives up to 15 related videos (2 search.list calls), their question-shaped viewer comments (verbatim, no names) and the channel's own viewer search terms; one LLM call turns them into an AUDIENCE BRIEF appended to the writer prompt. It steers the angle only and says it is not a source of facts. The reviewer stays off (mode off) and titles are unchanged. Any failure = no brief, the script is written as before."
      },
      {
        "version": "1.2.0",
        "date": "2026-12-17",
        "note": "Packaged titles ON (owner request 2026-12-17: \"turn on packaging on mode for all templates\"): quality.packaging on. On a long video, one LLM call writes 3-5 typed title variants, thumbnail texts, description parts, keywords and tags; code drops bait, numbers or number words the script does not say, advice or predictions, unsaid words, unknown sources and recent near-duplicates, and the chosen title REPLACES the episode title before the duplicate gate (thumbnail and upload follow; the original is kept in full_render_input.packaging.original_title). Description and tags unchanged. No passing title = the original stays. The reviewer stays off (mode off)."
      },
      {
        "version": "1.3.0",
        "date": "2026-12-17",
        "note": "Script style ON (owner request 2026-12-17: \"turn on styles for all templates\"): script_style preset explainer-tech, allow_imagine false. The writer prompt swaps the shared storyteller rules for this preset's voice, its story shape and hook styles, sentence lengths with short lines, no Imagine, Picture or mood openings, a takeaway-led outro and a list of banned stock phrases. No template audience line (the template serves several channels; a channel kit audience can set one). Why: all 20 recent long scripts opened sections with Imagine or Picture and had about 4% short lines (docs/audits/2026-12-17-script-quality-baseline.md)."
      },
      {
        "version": "1.4.0",
        "date": "2026-12-17",
        "note": "Reviewer ENFORCE with the owner's low bar (owner request 2026-12-17: \"turn on enforce mode for all templates\"; same bar the owner chose for the 4 live templates): quality.mode enforce, min_overall 2.0, per-dimension floors 1 (none), lint_blocks_hold false, max_refine_rounds 1. After the facts check: rubric critic; a script under 2.0 gets ONE rewrite of its weakest sections (no new numbers, names or quotes; reverted if it adds a lint block or scores lower) and is scored again; still under 2.0 = held for the owner (not auto-approved, warning script_quality_held). If the critic cannot run, the script passes."
      },
      {
        "version": "1.5.0",
        "date": "2026-12-19",
        "note": "Clip titles ENFORCED (owner request 2026-12-19: \"turn on enforce mode for clip titles too\"): quality.clip_titles enforce. A Short cut from this template's videos only goes out with a title that passed the packaging checks against the clip's own words (no bait or caps, no unsaid numbers or number words, no advice, mostly the clip's words); the clip's original titles count only if they pass too. A clip with no passing title is skipped, never published with an unchecked title."
      }
    ]
  },

  'iron-five-storybook': {
    "version": "1.5.0",
    "template_id": "iron-five-storybook",
    "quality": { "mode": "enforce", "max_refine_rounds": 1, "min_overall": 2.0, "min_dimension": { "accuracy": 1, "hook": 1, "human_tone": 1 }, "lint_blocks_hold": false, "research": "on", "packaging": "on", "clip_titles": "enforce" },
    "script_style": { "preset": "motivational", "allow_imagine": false },
    "display_name": "Iron Five Storybook",
    "family": "documentary-frames",
    "niches": [
      "Gym & training motivation"
    ],
    "formats": [
      "long",
      "short"
    ],
    "renderer": "remotion",
    "required_capabilities": [
      "script-gen",
      "tts",
      "captions"
    ],
    "doc_presentation": {
      "style": "rank-countdown",
      "theme": "stoic",
      "voice": "en-US-ChristopherNeural",
      "music_mood": "heroic",
      "doc_layouts": [
        "split",
        "stat",
        "split",
        "quote",
        "versus",
        "split"
      ],
      "brand": "IRON FIVE",
      "badge": "IF",
      "eyebrow": "THE RANKINGS // IF"
    },
    "story_structure": {
      "doc_render": "storybook",
      "sections": [
        "cold_open",
        "hook_escalation",
        "deep_investigation",
        "verdict_payoff",
        "outro"
      ],
      "chapter_min_words": 170,
      "beats": [
        "Opening: The criteria up front — evidence, carry-over to real strength, and staying power. Five rules made the list.",
        "Evidence at #5: progressive overload — the oldest rule in the book and still the one that decides everything.",
        "Evidence at #3: the 48-hour protein rhythm — timing beats totals in the studies that controlled for both.",
        "Payoff at #1: showing up on the days you don't want to — the only rule every champion in the record shares."
      ],
      "hook_classes": [
        "the-criteria reveal",
        "the-countdown",
        "the-number one"
      ],
      "title_patterns": [
        "Top 5 Training Rules, Ranked by Evidence — #1 Isn't a Lift",
        "The 5 Rules That Decide Whether the Gym Works",
        "Ranked: What Actually Builds Strength (5-1)"
      ],
      "payoff_rule": "the closing reveals #1 and sends the viewer to run it today",
      "has_chapters": false,
      "narrative_format": "full_story",
      "format_label": "Full Story (Continuous Narrative)",
      "format_description": "Full continuous narrative documentary arc — seamless story progression with zero chapter dividers."
    },
    "variation_rules": [
      "distinct subject/arc per video — differs from every one in the channel's last 5 videos (enforced: the variation gate similarity + seed rotation)",
      "no recycled example set against the last 5 videos (enforced: the variation gate similarity)",
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      "every figure and fact is a cited source (prose for the author and the review desk — spec Honest Limits)"
    ],
    "review_thumb_pick": true,
    "safety": {
      "required_sources": true,
      "review_required": ["all"],
      "disclaimers": [
        "Fitness education from cited sources — not medical or training advice; consult a professional before changing your program."
      ]
    },
    "deprecated": false,
    "changelog": [
      {
        "version": "1.0.0",
        "date": "2026-11-09",
        "note": "family F3 rank-countdown draft — staged, awaiting owner approval (--approve)"
      },
      {
        "version": "1.0.0",
        "date": "2026-11-17",
        "note": "approved by the owner in the Studio drafts inbox (no content change; the line above is the draft's own note)"
      },
      {
        "version": "1.1.0",
        "date": "2026-12-17",
        "note": "Audience research ON (owner request 2026-12-17: \"turn on research mode for all templates\"): quality { mode: off, research: on }. On a long video, the official YouTube Data API gives up to 15 related videos (2 search.list calls), their question-shaped viewer comments (verbatim, no names) and the channel's own viewer search terms; one LLM call turns them into an AUDIENCE BRIEF appended to the writer prompt. It steers the angle only and says it is not a source of facts. The reviewer stays off (mode off) and titles are unchanged. Any failure = no brief, the script is written as before."
      },
      {
        "version": "1.2.0",
        "date": "2026-12-17",
        "note": "Packaged titles ON (owner request 2026-12-17: \"turn on packaging on mode for all templates\"): quality.packaging on. On a long video, one LLM call writes 3-5 typed title variants, thumbnail texts, description parts, keywords and tags; code drops bait, numbers or number words the script does not say, advice or predictions, unsaid words, unknown sources and recent near-duplicates, and the chosen title REPLACES the episode title before the duplicate gate (thumbnail and upload follow; the original is kept in full_render_input.packaging.original_title). Description and tags unchanged. No passing title = the original stays. The reviewer stays off (mode off)."
      },
      {
        "version": "1.3.0",
        "date": "2026-12-17",
        "note": "Script style ON (owner request 2026-12-17: \"turn on styles for all templates\"): script_style preset motivational, allow_imagine false. The writer prompt swaps the shared storyteller rules for this preset's voice, its story shape and hook styles, sentence lengths with short lines, no Imagine, Picture or mood openings, a takeaway-led outro and a list of banned stock phrases. No template audience line (the template serves several channels; a channel kit audience can set one). Why: all 20 recent long scripts opened sections with Imagine or Picture and had about 4% short lines (docs/audits/2026-12-17-script-quality-baseline.md)."
      },
      {
        "version": "1.4.0",
        "date": "2026-12-17",
        "note": "Reviewer ENFORCE with the owner's low bar (owner request 2026-12-17: \"turn on enforce mode for all templates\"; same bar the owner chose for the 4 live templates): quality.mode enforce, min_overall 2.0, per-dimension floors 1 (none), lint_blocks_hold false, max_refine_rounds 1. After the facts check: rubric critic; a script under 2.0 gets ONE rewrite of its weakest sections (no new numbers, names or quotes; reverted if it adds a lint block or scores lower) and is scored again; still under 2.0 = held for the owner (not auto-approved, warning script_quality_held). If the critic cannot run, the script passes."
      },
      {
        "version": "1.5.0",
        "date": "2026-12-19",
        "note": "Clip titles ENFORCED (owner request 2026-12-19: \"turn on enforce mode for clip titles too\"): quality.clip_titles enforce. A Short cut from this template's videos only goes out with a title that passed the packaging checks against the clip's own words (no bait or caps, no unsaid numbers or number words, no advice, mostly the clip's words); the clip's original titles count only if they pass too. A clip with no passing title is skipped, never published with an unchecked title."
      }
    ]
  },

  'night-signal-storybook': {
    "version": "1.5.0",
    "template_id": "night-signal-storybook",
    "quality": { "mode": "enforce", "max_refine_rounds": 1, "min_overall": 2.0, "min_dimension": { "accuracy": 1, "hook": 1, "human_tone": 1 }, "lint_blocks_hold": false, "research": "on", "packaging": "on", "clip_titles": "enforce" },
    "script_style": { "preset": "educational", "allow_imagine": false },
    "display_name": "Night Signal Storybook",
    "family": "documentary-frames",
    "niches": [
      "Sleep & recovery science"
    ],
    "formats": [
      "long",
      "short"
    ],
    "renderer": "remotion",
    "required_capabilities": [
      "script-gen",
      "tts",
      "captions"
    ],
    "doc_presentation": {
      "style": "dark-doc",
      "theme": "midnight",
      "voice": "en-US-AriaNeural",
      "music_mood": "calming",
      "doc_layouts": [
        "split",
        "quote",
        "split",
        "stat",
        "split",
        "quote"
      ],
      "brand": "NIGHT SIGNAL",
      "badge": "NS",
      "eyebrow": "NIGHT SCIENCE // NS"
    },
    "story_structure": {
      "doc_render": "storybook",
      "sections": [
        "cold_open",
        "hook_escalation",
        "deep_investigation",
        "verdict_payoff",
        "outro"
      ],
      "chapter_min_words": 170,
      "beats": [
        "Opening: One glowing fact — a single night of 5-hour sleep cuts memory consolidation by 40 percent.",
        "Evidence: The lab record: two groups, one task, eight hours versus five — the gap shows by morning.",
        "Mechanism: Adenosine wash and the glymphatic rinse — the brain's cleanup crew only runs at depth.",
        "Payoff: The one change that survives every study — a fixed wake time, held for 21 nights."
      ],
      "hook_classes": [
        "the-single fact",
        "the-lab record",
        "the-one change"
      ],
      "title_patterns": [
        "5 Hours of Sleep Erases 40% of Your Memory — The Overnight Evidence",
        "The Brain's Cleanup Crew Only Runs at Depth",
        "The One Sleep Change That Survives Every Study"
      ],
      "payoff_rule": "the closing leaves ONE fact glowing — the viewer keeps a single change",
      "has_chapters": false,
      "narrative_format": "full_story",
      "format_label": "Full Story (Continuous Narrative)",
      "format_description": "Full continuous narrative documentary arc — seamless story progression with zero chapter dividers."
    },
    "variation_rules": [
      "distinct subject/arc per video — differs from every one in the channel's last 5 videos (enforced: the variation gate similarity + seed rotation)",
      "no recycled example set against the last 5 videos (enforced: the variation gate similarity)",
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      "every figure and fact is a cited source (prose for the author and the review desk — spec Honest Limits)"
    ],
    "review_thumb_pick": true,
    "safety": {
      "required_sources": true,
      "review_required": ["all"],
      "disclaimers": [
        "Sleep science education from cited sources — not medical advice; see a clinician for persistent sleep disorders."
      ]
    },
    "deprecated": false,
    "changelog": [
      {
        "version": "1.0.0",
        "date": "2026-11-09",
        "note": "family F2 dark-doc draft — staged, awaiting owner approval (--approve)"
      },
      {
        "version": "1.0.0",
        "date": "2026-11-17",
        "note": "approved by the owner in the Studio drafts inbox (no content change; the line above is the draft's own note)"
      },
      {
        "version": "1.1.0",
        "date": "2026-12-17",
        "note": "Audience research ON (owner request 2026-12-17: \"turn on research mode for all templates\"): quality { mode: off, research: on }. On a long video, the official YouTube Data API gives up to 15 related videos (2 search.list calls), their question-shaped viewer comments (verbatim, no names) and the channel's own viewer search terms; one LLM call turns them into an AUDIENCE BRIEF appended to the writer prompt. It steers the angle only and says it is not a source of facts. The reviewer stays off (mode off) and titles are unchanged. Any failure = no brief, the script is written as before."
      },
      {
        "version": "1.2.0",
        "date": "2026-12-17",
        "note": "Packaged titles ON (owner request 2026-12-17: \"turn on packaging on mode for all templates\"): quality.packaging on. On a long video, one LLM call writes 3-5 typed title variants, thumbnail texts, description parts, keywords and tags; code drops bait, numbers or number words the script does not say, advice or predictions, unsaid words, unknown sources and recent near-duplicates, and the chosen title REPLACES the episode title before the duplicate gate (thumbnail and upload follow; the original is kept in full_render_input.packaging.original_title). Description and tags unchanged. No passing title = the original stays. The reviewer stays off (mode off)."
      },
      {
        "version": "1.3.0",
        "date": "2026-12-17",
        "note": "Script style ON (owner request 2026-12-17: \"turn on styles for all templates\"): script_style preset educational, allow_imagine false. The writer prompt swaps the shared storyteller rules for this preset's voice, its story shape and hook styles, sentence lengths with short lines, no Imagine, Picture or mood openings, a takeaway-led outro and a list of banned stock phrases. No template audience line (the template serves several channels; a channel kit audience can set one). Why: all 20 recent long scripts opened sections with Imagine or Picture and had about 4% short lines (docs/audits/2026-12-17-script-quality-baseline.md)."
      },
      {
        "version": "1.4.0",
        "date": "2026-12-17",
        "note": "Reviewer ENFORCE with the owner's low bar (owner request 2026-12-17: \"turn on enforce mode for all templates\"; same bar the owner chose for the 4 live templates): quality.mode enforce, min_overall 2.0, per-dimension floors 1 (none), lint_blocks_hold false, max_refine_rounds 1. After the facts check: rubric critic; a script under 2.0 gets ONE rewrite of its weakest sections (no new numbers, names or quotes; reverted if it adds a lint block or scores lower) and is scored again; still under 2.0 = held for the owner (not auto-approved, warning script_quality_held). If the critic cannot run, the script passes."
      },
      {
        "version": "1.5.0",
        "date": "2026-12-19",
        "note": "Clip titles ENFORCED (owner request 2026-12-19: \"turn on enforce mode for clip titles too\"): quality.clip_titles enforce. A Short cut from this template's videos only goes out with a title that passed the packaging checks against the clip's own words (no bait or caps, no unsaid numbers or number words, no advice, mostly the clip's words); the clip's original titles count only if they pass too. A clip with no passing title is skipped, never published with an unchecked title."
      }
    ]
  },

  'old-banners-storybook': {
    "version": "1.0.0",
    "template_id": "old-banners-storybook",
    "display_name": "Old Banners Storybook",
    "family": "documentary-frames",
    "niches": [
      "History stories"
    ],
    "formats": [
      "long",
      "short"
    ],
    "renderer": "remotion",
    "required_capabilities": [
      "script-gen",
      "tts",
      "captions"
    ],
    "doc_presentation": {
      "style": "map-atlas",
      "theme": "frontier",
      "voice": "en-US-ChristopherNeural",
      "music_mood": "epic",
      "doc_layouts": [
        "split",
        "map",
        "split",
        "stat",
        "quote",
        "split"
      ],
      "brand": "OLD BANNERS",
      "badge": "OB",
      "eyebrow": "THE ATLAS // OB"
    },
    "story_structure": {
      "doc_render": "storybook",
      "sections": [
        "cold_open",
        "hook_escalation",
        "deep_investigation",
        "verdict_payoff",
        "outro"
      ],
      "chapter_min_words": 170,
      "beats": [
        "Opening: Three routes crossed one mountain pass — whoever held the pass held three empires' trade, and everyone knew it.",
        "Evidence: The survey maps and the garrison logs: supply wagons that never arrived, dated and counted.",
        "Mechanism: The pass economics — why a single ridge could tax three kingdoms and starve a fourth.",
        "Payoff: The atlas lesson — border lines on old maps are supply lines wearing costumes."
      ],
      "hook_classes": [
        "the-pass reveal",
        "the-missing wagons",
        "the-atlas lesson"
      ],
      "title_patterns": [
        "The Mountain Pass That Taxed Three Empires at Once",
        "The Supply Wagons That Never Arrived — A Logistics Mystery, Solved",
        "Border Lines Are Supply Lines Wearing Costumes"
      ],
      "payoff_rule": "the closing zooms the atlas out — geography explains what chroniclers dramatize",
      "narrative_format": "full_story",
      "has_chapters": false,
      "format_label": "Full Story (Continuous Narrative)",
      "format_description": "Full continuous narrative documentary arc — seamless story progression with zero chapter dividers."
    },
    "variation_rules": [
      "distinct subject/arc per video — differs from every one in the channel's last 5 videos (enforced: the variation gate similarity + seed rotation)",
      "no recycled example set against the last 5 videos (enforced: the variation gate similarity)",
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      "every figure and fact is a cited source (prose for the author and the review desk — spec Honest Limits)"
    ],
    "review_thumb_pick": true,
    "safety": {
      "required_sources": true,
      "review_required": ["all"],
      "disclaimers": [
        "History retold from cited sources — interpretations vary and historians debate the details."
      ]
    },
    "deprecated": true,
    "deprecated_on": "2026-12-16",
    "changelog": [
      {
        "version": "1.0.0",
        "date": "2026-11-09",
        "note": "family F6 map-atlas draft — staged, awaiting owner approval (--approve)"
      },
      {
        "version": "1.0.0",
        "date": "2026-11-17",
        "note": "approved by the owner in the Studio drafts inbox (no content change; the line above is the draft's own note)"
      },
      {
        "version": "1.0.0",
        "date": "2026-12-16",
        "note": "retired (owner, template audit step 6): one history look is kept, living-images, the one the owner chose on 8 Dec. Hidden in the panel and refused on assignment; the entry stays and can be restored"
      }
    ]
  },

  'lecture-notes-paper': {
    "version": "1.5.0",
    "template_id": "lecture-notes-paper",
    "quality": { "mode": "enforce", "max_refine_rounds": 1, "min_overall": 2.0, "min_dimension": { "accuracy": 1, "hook": 1, "human_tone": 1 }, "lint_blocks_hold": false, "research": "on", "packaging": "on", "clip_titles": "enforce" },
    "script_style": { "preset": "educational", "allow_imagine": false },
    "display_name": "Lecture Notes Paper",
    "family": "documentary-frames",
    "niches": [
      "AI & future tech",
      "Science & how things work",
      "Focus & productivity systems",
      "Human psychology & social dynamics",
      "Entrepreneurship & lean business",
      "Leadership & management wisdom",
      "Travel & geography explained"
    ],
    "formats": [
      "long",
      "short"
    ],
    "renderer": "remotion",
    "required_capabilities": [
      "script-gen",
      "tts",
      "captions"
    ],
    "thumb_design": {
      "layout": "left-stack",
      "accent_word": "last",
      "scrim_tint": "#14112B"
    },
    "doc_presentation": {
      "style": "paper",
      "music_mood": "calming"
    },
    "story_structure": {
      "doc_render": "diagram",
      "sections": [
        "cold_open",
        "chapters:6",
        "outro"
      ],
      "chapter_min_words": 110,
      "beats": [
        "slot 1 is the problem as a concrete moment — a real app, a real person, a real number that breaks — never an abstract definition",
        "slot 2 gives an everyday analogy for the idea (\"think of it as ...\"), one sentence, then names the real term",
        "slot 3 is the worked example step by step — one short sentence per step, each step something the viewer could draw (a box filling, a counter, a line of code)",
        "slot 4 is the takeaway — \"here's what to take away\" plus two or three plain sentences, one idea each"
      ],
      "hook_classes": [
        "it-works-on-my-laptop-then-breaks cold open",
        "one shocking number",
        "you-use-this-every-day question"
      ],
      "title_patterns": [
        "lesson explainer (\"How a Hash Map Finds Anything in One Step\")",
        "full-course promise (\"Computer Science Basics in 1 Hour - Full Course\")",
        "concept clarity (\"Big O Finally Makes Sense After This Video\")"
      ],
      "payoff_rule": "every chapter ends on its takeaway sentences; the episode closes on one idea in a single sentence plus one small homework step — never a summary list",
      "has_chapters": true,
      "narrative_format": "chapters",
      "format_label": "Lecture Notes (paper lesson look)",
      "format_description": "A course-style lesson on a clean white page: every chapter is a numbered lecture split into short beats, each with its own headline and one large teaching visual — boxes that fill, a counter with a check card, code with the current line lit, growth curves, takeaway cards — all moving on the spoken word. Name, colours and voice come from each channel's own kit."
    },
    "variation_rules": [
      "distinct concept per video — the idea taught differs from every one in the channel's last 5 videos (enforced: the variation gate similarity + seed rotation)",
      "no recycled worked example against the last 5 videos (enforced: the variation gate similarity)",
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      "every number in the narration is concrete and checkable (a count, a size, a time) — prose for the author and the review desk"
    ],
    "review_thumb_pick": true,
    "safety": {
      "required_sources": true,
      "review_required": ["all"]
    },
    "deprecated": false,
    "changelog": [
      {
        "version": "1.0.0",
        "date": "2026-11-20",
        "note": "Course template C1b (owner: 'refine it and add it to the template section'): the paper lesson look — white page, beat headlines with an accent word, lecture badge, naked centred teaching widgets (boxes, stepper + check card, code, growth chart, takeaway cards, roadmap) moving on the spoken word; the doc lane plans each approved chapter into lesson beats with the words verbatim; falls back to the storybook look on any failure (docs/qa/course-template-c1b-refine-qa.md)"
      },
      {
        "version": "1.1.0",
        "date": "2026-12-17",
        "note": "Audience research ON (owner request 2026-12-17: \"turn on research mode for all templates\"): quality { mode: off, research: on }. On a long video, the official YouTube Data API gives up to 15 related videos (2 search.list calls), their question-shaped viewer comments (verbatim, no names) and the channel's own viewer search terms; one LLM call turns them into an AUDIENCE BRIEF appended to the writer prompt. It steers the angle only and says it is not a source of facts. The reviewer stays off (mode off) and titles are unchanged. Any failure = no brief, the script is written as before."
      },
      {
        "version": "1.2.0",
        "date": "2026-12-17",
        "note": "Packaged titles ON (owner request 2026-12-17: \"turn on packaging on mode for all templates\"): quality.packaging on. On a long video, one LLM call writes 3-5 typed title variants, thumbnail texts, description parts, keywords and tags; code drops bait, numbers or number words the script does not say, advice or predictions, unsaid words, unknown sources and recent near-duplicates, and the chosen title REPLACES the episode title before the duplicate gate (thumbnail and upload follow; the original is kept in full_render_input.packaging.original_title). Description and tags unchanged. No passing title = the original stays. The reviewer stays off (mode off)."
      },
      {
        "version": "1.3.0",
        "date": "2026-12-17",
        "note": "Script style ON (owner request 2026-12-17: \"turn on styles for all templates\"): script_style preset educational, allow_imagine false. The writer prompt swaps the shared storyteller rules for this preset's voice, its story shape and hook styles, sentence lengths with short lines, no Imagine, Picture or mood openings, a takeaway-led outro and a list of banned stock phrases. No template audience line (the template serves several channels; a channel kit audience can set one). Why: all 20 recent long scripts opened sections with Imagine or Picture and had about 4% short lines (docs/audits/2026-12-17-script-quality-baseline.md)."
      },
      {
        "version": "1.4.0",
        "date": "2026-12-17",
        "note": "Reviewer ENFORCE with the owner's low bar (owner request 2026-12-17: \"turn on enforce mode for all templates\"; same bar the owner chose for the 4 live templates): quality.mode enforce, min_overall 2.0, per-dimension floors 1 (none), lint_blocks_hold false, max_refine_rounds 1. After the facts check: rubric critic; a script under 2.0 gets ONE rewrite of its weakest sections (no new numbers, names or quotes; reverted if it adds a lint block or scores lower) and is scored again; still under 2.0 = held for the owner (not auto-approved, warning script_quality_held). If the critic cannot run, the script passes."
      },
      {
        "version": "1.5.0",
        "date": "2026-12-19",
        "note": "Clip titles ENFORCED (owner request 2026-12-19: \"turn on enforce mode for clip titles too\"): quality.clip_titles enforce. A Short cut from this template's videos only goes out with a title that passed the packaging checks against the clip's own words (no bait or caps, no unsaid numbers or number words, no advice, mostly the clip's words); the clip's original titles count only if they pass too. A clip with no passing title is skipped, never published with an unchecked title."
      }
    ]
  },

  'living-map-atlas': {
    "version": "1.5.0",
    "template_id": "living-map-atlas",
    "quality": { "mode": "enforce", "max_refine_rounds": 1, "min_overall": 2.0, "min_dimension": { "accuracy": 1, "hook": 1, "human_tone": 1 }, "lint_blocks_hold": false, "research": "on", "packaging": "on", "clip_titles": "enforce" },
    "script_style": { "preset": "documentary", "allow_imagine": false },
    "display_name": "Living Map Atlas",
    "family": "map-journeys",
    "niches": [
      "History stories",
      "Travel & geography explained"
    ],
    "formats": [
      "long"
    ],
    "renderer": "remotion",
    "required_capabilities": [
      "script-gen",
      "tts",
      "captions"
    ],
    "thumb_design": {
      "layout": "left-stack",
      "accent_word": "last",
      "scrim_tint": "#0A1622"
    },
    "doc_presentation": {
      "style": "map",
      "music_mood": "epic"
    },
    "story_structure": {
      "doc_render": "diagram",
      "sections": [
        "cold_open",
        "chapters:6",
        "outro"
      ],
      "chapter_min_words": 110,
      "beats": [
        "slot 1 opens on ONE place and one moment — a port, a pass, a city — as if the viewer were standing on the map there; never an abstract definition",
        "slot 2 follows the movement — who or what travelled, from where to where, and why; every leg names the place it starts and the place it ends",
        "slot 3 is the turn — the route or the place changes: it spreads, breaks, changes hands or is forgotten",
        "slot 4 is the takeaway — what this place or route still changes today, two or three plain sentences, one idea each"
      ],
      "hook_classes": [
        "one-arrival cold open (a ship, a caravan, an army reaches a place and everything changes)",
        "one shocking number with its place",
        "the-thing-you-use-every-day came from here"
      ],
      "title_patterns": [
        "journey explainer (\"The Silk Road: How the Ancient World Got Connected\")",
        "place promise (\"How the Black Death Crossed a Continent in Six Years\")",
        "route reversal (\"The Road Nobody Walked End to End\")"
      ],
      "payoff_rule": "every chapter ends on its takeaway sentences; the episode closes on one idea in a single sentence plus a follow line — never a summary list",
      "has_chapters": true,
      "narrative_format": "chapters",
      "format_label": "Living Map (history atlas look)",
      "format_description": "A documentary told on one real world map that stays on screen the whole video: cities appear at their true coordinates as the narration names them, routes draw themselves, modern countries light up, the camera travels and a year counter follows the spoken years. The narration is never rewritten — the map only reacts to its words. Name, colours and voice come from each channel's own kit."
    },
    "variation_rules": [
      "distinct journey per video — the route, place or event differs from every one in the channel's last 5 videos (enforced: the variation gate similarity + seed rotation)",
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      "every chapter names real places with capital letters (cities, countries, regions) — the map can only mark a place the narration names",
      "years are written as digits in the sentence that states them (1347, 138 BC, 635 AD) so the year counter can follow the voice; a legend or a disputed date is said to be one",
      "no place name inside a person's name (write the person's role instead) — the map would pin the wrong spot",
      "every date, distance and number is concrete and checkable from a cited source — prose for the author and the review desk"
    ],
    "review_thumb_pick": true,
    "safety": {
      "required_sources": true,
      "review_required": ["all"],
      "disclaimers": [
        "Maps show today's borders. Historical borders and coastlines were different."
      ]
    },
    "deprecated": false,
    "changelog": [
      {
        "version": "1.0.0",
        "date": "2026-12-03",
        "note": "Map-history template (issue #128, channel research 2026-12-03: map + timeline history): the Living Map look — one real world map for the whole video, places pinned at true coordinates from a 6,000-place gazetteer (Natural Earth + a hand-written historic list; coordinates never come from the LLM), great-circle routes, lit countries, a travelling camera and a year counter on the spoken years; the doc lane plans each approved chapter into map beats with the words verbatim (lib/map-plan.mjs, explainer/remotion/map); falls back to the storybook look on any failure. Not assigned to any channel yet — test videos only."
      },
      {
        "version": "1.1.0",
        "date": "2026-12-17",
        "note": "Audience research ON (owner request 2026-12-17: \"turn on research mode for all templates\"): quality { mode: off, research: on }. On a long video, the official YouTube Data API gives up to 15 related videos (2 search.list calls), their question-shaped viewer comments (verbatim, no names) and the channel's own viewer search terms; one LLM call turns them into an AUDIENCE BRIEF appended to the writer prompt. It steers the angle only and says it is not a source of facts. The reviewer stays off (mode off) and titles are unchanged. Any failure = no brief, the script is written as before."
      },
      {
        "version": "1.2.0",
        "date": "2026-12-17",
        "note": "Packaged titles ON (owner request 2026-12-17: \"turn on packaging on mode for all templates\"): quality.packaging on. On a long video, one LLM call writes 3-5 typed title variants, thumbnail texts, description parts, keywords and tags; code drops bait, numbers or number words the script does not say, advice or predictions, unsaid words, unknown sources and recent near-duplicates, and the chosen title REPLACES the episode title before the duplicate gate (thumbnail and upload follow; the original is kept in full_render_input.packaging.original_title). Description and tags unchanged. No passing title = the original stays. The reviewer stays off (mode off)."
      },
      {
        "version": "1.3.0",
        "date": "2026-12-17",
        "note": "Script style ON (owner request 2026-12-17: \"turn on styles for all templates\"): script_style preset documentary, allow_imagine false. The writer prompt swaps the shared storyteller rules for this preset's voice (the documentary preset keeps the storyteller rules, minus the line that asks for scene and Imagine openings), its story shape and hook styles, sentence lengths with short lines, no Imagine, Picture or mood openings, a takeaway-led outro and a list of banned stock phrases. No template audience line (the template serves several channels; a channel kit audience can set one). Why: all 20 recent long scripts opened sections with Imagine or Picture and had about 4% short lines (docs/audits/2026-12-17-script-quality-baseline.md)."
      },
      {
        "version": "1.4.0",
        "date": "2026-12-17",
        "note": "Reviewer ENFORCE with the owner's low bar (owner request 2026-12-17: \"turn on enforce mode for all templates\"; same bar the owner chose for the 4 live templates): quality.mode enforce, min_overall 2.0, per-dimension floors 1 (none), lint_blocks_hold false, max_refine_rounds 1. After the facts check: rubric critic; a script under 2.0 gets ONE rewrite of its weakest sections (no new numbers, names or quotes; reverted if it adds a lint block or scores lower) and is scored again; still under 2.0 = held for the owner (not auto-approved, warning script_quality_held). If the critic cannot run, the script passes."
      },
      {
        "version": "1.5.0",
        "date": "2026-12-19",
        "note": "Clip titles ENFORCED (owner request 2026-12-19: \"turn on enforce mode for clip titles too\"): quality.clip_titles enforce. A Short cut from this template's videos only goes out with a title that passed the packaging checks against the clip's own words (no bait or caps, no unsaid numbers or number words, no advice, mostly the clip's words); the clip's original titles count only if they pass too. A clip with no passing title is skipped, never published with an unchecked title."
      }
    ]
  },

  // ---- IMAGE-LED DOCUMENTARY (2026-12-08) ----------------------------------
  // The owner rejected the map look on the 3-minute Living Map sample: "dont' add
  // map or impove map things ... the images you added timestemp 2:38 to 2:45 are
  // too much goo if that time of images so will be better to and full temple most
  // all thta type of images". So this template has NO MAP ANYWHERE: the whole film
  // is carried by full-frame pictures (sepia engravings, old paintings, archive
  // photographs, AI drawings in three styles) with cream paper notes for figures
  // and turns. Renders through explainer/remotion/image-doc (ImageDoc) and plans
  // through lib/image-plan.mjs, which refuses a beat that has no picture.
  'living-images': {
    version: '1.5.0',
    template_id: 'living-images',
    quality: { mode: 'enforce', max_refine_rounds: 1, min_overall: 2.0, min_dimension: { accuracy: 1, hook: 1, human_tone: 1 }, lint_blocks_hold: false, research: 'on', packaging: 'on', clip_titles: 'enforce' }, // owner 2026-12-17: research for all templates
    script_style: { preset: 'documentary', allow_imagine: false }, // owner 2026-12-17: styles for all templates
    display_name: 'Living Archive',
    family: 'archival-documentary',
    niches: ['History stories'],
    formats: ['long'],
    renderer: 'remotion',
    required_capabilities: ['script-gen', 'tts', 'captions'],
    thumb_design: { layout: 'left-stack', accent_word: 'last', scrim_tint: '#0A1622' },
    // style 'images' is what the doc lane reads (lib/diagram-episode.mjs)
    doc_presentation: { style: 'images', music_mood: 'epic' },
    story_structure: {
      doc_render: 'diagram',
      sections: ['cold_open', 'chapters:6', 'outro'],
      chapter_min_words: 110,
      beats: [
        'slot 1 opens on ONE concrete picture of a moment — people, a place, an object — never an abstract definition',
        'slot 2 follows the movement or the change: who or what moved, from where to where, and why',
        'slot 3 is the turn — the thing spreads, breaks, changes hands or is forgotten',
        'slot 4 is the takeaway — what this still changes today, two or three plain sentences, one idea each',
      ],
      hook_classes: [
        'one-arrival cold open (a ship, a caravan, an army reaches a place and everything changes)',
        'one shocking number shown on a paper note',
        'the-thing-you-use-every-day came from here',
      ],
      title_patterns: [
        'journey explainer ("The Silk Road: How the Ancient World Got Connected")',
        'object origin ("How Paper Changed the World")',
        'route reversal ("The Road Nobody Walked End to End")',
      ],
      payoff_rule: 'every chapter ends on its takeaway sentences; the episode closes on one idea in a single sentence plus a follow line — never a summary list',
      has_chapters: true,
      narrative_format: 'chapters',
      format_label: 'Living Archive (image-led documentary look)',
      format_description: 'A documentary carried entirely by pictures: sepia engravings, old paintings and archive photographs fill the frame edge to edge, with cream paper notes for the figures and the turns. There is no map and no chart — every beat shows an image, and something visible changes every two seconds.',
    },
    variation_rules: [
      'distinct subject per video — the event, object or person differs from every one in the channel\'s last 5 videos',
      'no repeated hook across the channel\'s last 5 videos',
      'every chapter must name at least one artwork, event or object that a real picture exists of, so the image lane never falls back to a note',
      'years and numbers are written as digits in the sentence that states them, so a note can count them on the spoken word',
      'every date, distance and number is concrete and checkable from a cited source',
    ],
    review_thumb_pick: true,
    safety: {
      required_sources: true,
      review_required: ['all'],
      disclaimers: [
        'Illustrations marked as made with AI are reconstructions, not photographs of the events.',
        'Historical borders and appearances differed from today.',
      ],
    },
    deprecated: false,
    changelog: [{ version: '1.0.0', date: '2026-12-08', note: 'Image-led documentary look (owner verdict on the Living Map sample): no map, full-frame pictures and paper notes only.' }, { version: '1.1.0', date: '2026-12-17', note: 'Audience research ON (owner request 2026-12-17: "turn on research mode for all templates"): quality { mode: off, research: on }. On a long video, the official YouTube Data API gives up to 15 related videos (2 search.list calls), their question-shaped viewer comments (verbatim, no names) and the channel\'s own viewer search terms; one LLM call turns them into an AUDIENCE BRIEF appended to the writer prompt. It steers the angle only and says it is not a source of facts. The reviewer stays off (mode off) and titles are unchanged. Any failure = no brief, the script is written as before.' }, { version: '1.2.0', date: '2026-12-17', note: 'Packaged titles ON (owner request 2026-12-17: "turn on packaging on mode for all templates"): quality.packaging on. On a long video, one LLM call writes 3-5 typed title variants, thumbnail texts, description parts, keywords and tags; code drops bait, numbers or number words the script does not say, advice or predictions, unsaid words, unknown sources and recent near-duplicates, and the chosen title REPLACES the episode title before the duplicate gate (thumbnail and upload follow; the original is kept in full_render_input.packaging.original_title). Description and tags unchanged. No passing title = the original stays. The reviewer stays off (mode off).' }, { version: '1.3.0', date: '2026-12-17', note: 'Script style ON (owner request 2026-12-17: "turn on styles for all templates"): script_style preset documentary, allow_imagine false. The writer prompt swaps the shared storyteller rules for this preset\'s voice (the documentary preset keeps the storyteller rules, minus the line that asks for scene and Imagine openings), its story shape and hook styles, sentence lengths with short lines, no Imagine, Picture or mood openings, a takeaway-led outro and a list of banned stock phrases. No template audience line (the template serves several channels; a channel kit audience can set one). Why: all 20 recent long scripts opened sections with Imagine or Picture and had about 4% short lines (docs/audits/2026-12-17-script-quality-baseline.md).' }, { version: '1.4.0', date: '2026-12-17', note: 'Reviewer ENFORCE with the owner\'s low bar (owner request 2026-12-17: "turn on enforce mode for all templates"; same bar the owner chose for the 4 live templates): quality.mode enforce, min_overall 2.0, per-dimension floors 1 (none), lint_blocks_hold false, max_refine_rounds 1. After the facts check: rubric critic; a script under 2.0 gets ONE rewrite of its weakest sections (no new numbers, names or quotes; reverted if it adds a lint block or scores lower) and is scored again; still under 2.0 = held for the owner (not auto-approved, warning script_quality_held). If the critic cannot run, the script passes.' }, { version: '1.5.0', date: '2026-12-19', note: 'Clip titles ENFORCED (owner request 2026-12-19: "turn on enforce mode for clip titles too"): quality.clip_titles enforce. A Short cut from this template\'s videos only goes out with a title that passed the packaging checks against the clip\'s own words (no bait or caps, no unsaid numbers or number words, no advice, mostly the clip\'s words); the clip\'s original titles count only if they pass too. A clip with no passing title is skipped, never published with an unchecked title.' }],
  },

  // 2026-12-13 (owner, #128): the white editorial look — CxbDeck as an assignable doc-lane style.
  // Any channel whose niche is listed can be put on it from the admin panel: the brand name, badge,
  // accent (made readable on white) and voice come from each channel's own kit; nothing here names
  // a channel. Plans through lib/editorial-plan.mjs, renders explainer/remotion/cxb-deck.tsx.
  // Spec: docs/superpowers/specs/2026-12-13-editorial-deck-template-design.md
  'editorial-deck': EDITORIAL_DECK,

  // 2026-12-16 (owner, template audit step 3: "Dark editorial-deck"): the same editorial deck on
  // dark surfaces, for channels with a dark identity and light accents (e.g. #D9C7A7,
  // #E8C15A). Only the look differs: theme 'dark' -> CxbDeck applyPalette('dark')
  // and the accent is made readable on the dark page. Spec: editorial-deck spec E47.
  'editorial-deck-dark': EDITORIAL_DECK_DARK,

  // 2026-12-23 (owner D3 "yes", T2): two looks of the dark editorial deck, so channels that share it can look
  // different. Same script style, quality, structure and niches; only the page palette (doc_presentation.theme ->
  // explainer/remotion/deck-palettes.mjs) and the planner's scene bias (doc_presentation.scene_bias ->
  // lib/editorial-plan.mjs sceneBiasRule) differ. Not assigned to any channel: the owner picks after the samples.
  // Spec: docs/superpowers/specs/2026-12-23-distinct-looks-t2.md
  'editorial-deck-ledger': {
    ...EDITORIAL_DECK_DARK,
    version: '1.1.0',
    template_id: 'editorial-deck-ledger',
    display_name: 'Editorial Deck — Ledger',
    doc_presentation: { ...EDITORIAL_DECK_DARK.doc_presentation, theme: 'ledger', scene_bias: 'charts' },
    story_structure: {
      ...EDITORIAL_DECK_DARK.story_structure,
      format_label: 'Editorial Deck — Ledger (cool navy, chart-first)',
      format_description: 'The dark editorial deck on a cool deep-navy page with blue-grey cards. Chart-first: wherever the narration says a number, the planner prefers a chart, so bars and dot grids fill, a split ribbons out, and a receipt or meter counts up on the spoken number. The same voice-timed cards, hard cuts and still headline as the editorial deck. Name, colour, badge and voice come from each channel\'s own kit.',
    },
    changelog: [{ version: '1.1.0', date: '2026-12-26', note: 'Thumbnails use a clean photo that fits the title instead of a frame of the video (owner request 2026-12-26): thumb_design.photo = stock. Every frame of a deck carries its own words, which showed through the title. If no photo is found, the frame is used as before. (inherited from editorial-deck-dark)' }, { version: '1.0.0', date: '2026-12-23', note: 'The ledger look (T2, owner decision D3): editorial-deck-dark 1.8.0 (script style, reviewer, packaging, research, clip titles, sentence pacing, ghost reveals) on a cool deep-navy page (doc_presentation.theme ledger) with a chart-first planner (doc_presentation.scene_bias charts): each chapter prompt names the scenes whose narration says a number that is not a year and asks for bars, dots, split, receipt or meter there instead of a title, recap or stack. Numbers on screen must still be said. Headline, cuts and card reveals unchanged; no new scene types or pictures. Not assigned to any channel yet: samples first.' }],
  },

  'editorial-deck-archive': {
    ...EDITORIAL_DECK_DARK,
    version: '1.1.0',
    template_id: 'editorial-deck-archive',
    display_name: 'Editorial Deck — Archive',
    doc_presentation: { ...EDITORIAL_DECK_DARK.doc_presentation, theme: 'archive', scene_bias: 'history' },
    story_structure: {
      ...EDITORIAL_DECK_DARK.story_structure,
      format_label: 'Editorial Deck — Archive (warm sepia, serif, history-first)',
      format_description: 'The dark editorial deck on a warm sepia page with parchment text, serif headlines and squarer printed cards. History-first: dated events go on a timeline that fills on each spoken date, events and causes in order become a flow, and words read aloud become a quote card or a news page. The same voice-timed cards, hard cuts and still headline as the editorial deck; no photographs yet. Name, colour, badge and voice come from each channel\'s own kit.',
    },
    changelog: [{ version: '1.1.0', date: '2026-12-26', note: 'Thumbnails use a clean photo that fits the title instead of a frame of the video (owner request 2026-12-26): thumb_design.photo = stock. Every frame of a deck carries its own words, which showed through the title. If no photo is found, the frame is used as before. (inherited from editorial-deck-dark)' }, { version: '1.0.0', date: '2026-12-23', note: 'The archive look (T2, owner decision D3): editorial-deck-dark 1.8.0 (script style, reviewer, packaging, research, clip titles, sentence pacing, ghost reveals) on a warm sepia page with Playfair Display headlines and 6 px card corners (doc_presentation.theme archive; the serif was already bundled) and a history-first planner (doc_presentation.scene_bias history): each chapter prompt names the scenes that say a date, offers a timeline when the chapter says 3 or more dates, and prefers flow, quote and news over recap, stack and title (never quote or news in the hook). Dates on screen must still be said. Headline, cuts and card reveals unchanged; no new scene types; archival pictures wait for the asset checks (T3). Not assigned to any channel yet: samples first.' }],
  },

  // 2026-12-26 (owner: "start this word by word style ... new template and name for this"): a picture appears or moves
  // on every meaningful spoken word. Its own look and renderer (doc_presentation.style 'words' -> lib/word-motion.mjs,
  // explainer/remotion/word-motion.tsx); the script side is the editorial deck's, which is not changed by this entry.
  // Spec: docs/superpowers/specs/2026-12-26-word-by-word-template.md
  'word-by-word': {
    ...EDITORIAL_DECK,
    version: '1.0.0',
    template_id: 'word-by-word',
    display_name: 'Word by Word',
    doc_presentation: { style: 'words', music_mood: 'calming' },
    story_structure: {
      ...EDITORIAL_DECK.story_structure,
      format_label: 'Word by Word (a picture on every spoken word)',
      format_description: 'A lively flat-illustration explainer. Every meaningful word starts its own change at the moment it is said: people, buildings, coins, charts, bills and more than 200 icons pop in, grow, shrink, get cut or crossed out, and arrows carry money from one to the next. Numbers count up to exactly what the voice says, and the whole picture changes about every three seconds. The spoken words run along the bottom with the current one marked. Name, colour, badge and voice come from each channel\'s own kit.',
    },
    changelog: [{ version: '1.0.0', date: '2026-12-26', note: 'First version (owner request 2026-12-26, after the word-by-word sample). Script style, reviewer, packaging, research, clip titles and thumbnails as editorial-deck 1.20.0. The AI only picks pictures from a fixed list; the built-in dictionary plans alone when it does not answer.' }],
  },

  // Owner request 2026-12-27: dark motivational speeches, long and Short (docs/superpowers/specs/2026-12-27-dark-speech-template.md)
  'dark-speech': {
    template_id: 'dark-speech',
    version: '1.0.0',
    script_style: { preset: 'speech' },
    quality: { mode: 'enforce', max_refine_rounds: 1, min_overall: 2.0, min_dimension: { accuracy: 1, hook: 1, human_tone: 1 }, lint_blocks_hold: false, packaging: 'on', research: 'on', clip_titles: 'enforce' },
    display_name: 'Dark Speech',
    family: 'documentary-frames',
    niches: ['Timeless wisdom, self-mastery & human psychology'],
    formats: ['long', 'short'],
    renderer: 'remotion',
    required_capabilities: ['script-gen', 'tts', 'captions'],
    thumb_design: { layout: 'speech' },
    doc_presentation: { style: 'speech', voice: 'en-US-ChristopherNeural', music_mood: 'mystical' },
    short_presentation: { style: 'speech' },
    story_structure: {
      doc_render: 'diagram',
      sections: ['hook', 'chapters:8', 'outro'],
      chapter_min_words: 175,
      chapter_max_words: 210,
      beats: [
        'Opening: name the pain the listener is in right now, straight to them, in short plain lines.',
        'Build: say why it hurts and what it has cost them, one honest picture at a time.',
        'Turn: the one idea that changes how they see it, carried by a true story of a person who lived it.',
        'Work: what to do today, small and hard, repeated until it lands.',
        'Close: the strongest line of the speech, then silence.',
      ],
      hook_classes: ['the-pain', 'the-hard-question', 'the-truth-nobody-says'],
      title_patterns: ['Stop Waiting For Them', 'Learn To Be Alone', 'You Are Not Behind', 'Get Up Anyway'],
      payoff_rule: 'the last chapter returns to the pain of the first line and answers it with one thing the listener can do today',
      has_chapters: false,
      narrative_format: 'full_story',
      format_label: 'Dark Speech (one voice, dark film, big words)',
      format_description: 'A motivational speech in one deep voice over slow, dark film and music. The spoken words sit in the middle of the picture, a few at a time, and the film changes every few seconds. Shorts are written from scratch as their own small speech, never cut from the long video. Thumbnails are one dark black-and-white face with two to four big words.',
      packaging: { title_shapes: true, title_tail: 'Motivational Speech', title_max_words: 6, description: 'plain' },
    },
    variation_rules: [
      'distinct subject per video: the subjects turn through a list, and a used title is refused (enforced: the speech subject rotation and the duplicate-title gate)',
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      'no film clip twice in one video while fresh ones are left (enforced: the clip picker)',
      'every fact, name and quote in a long speech is a cited source; Shorts state no facts (enforced: the claim check and the Short writer checks)',
    ],
    review_thumb_pick: true,
    safety: {
      required_sources: true,
      review_required: ['all'],
      disclaimers: ['Motivation and general life lessons, not medical or psychological advice.'],
    },
    deprecated: false,
    changelog: [{ version: '1.0.0', date: '2026-12-27', note: 'First version (owner request 2026-12-27: a dark motivational speech style for long videos, Shorts, thumbnails and scripts). Shorts are written from scratch. Reviewer, packaging, research and clip titles as old-verses-storybook 1.8.0.' }],
  },

  // Owner request 2026-12-29: the Urdu channel "Psychology Tested" (docs/superpowers/specs/2026-12-29-urdu-psychology-template.md)
  'urdu-psychology': {
    template_id: 'urdu-psychology',
    version: '1.0.0',
    script_style: { preset: 'educational' },
    quality: { mode: 'enforce', max_refine_rounds: 1, min_overall: 2.0, min_dimension: { accuracy: 1, hook: 1, human_tone: 1 }, lint_blocks_hold: false, packaging: 'on', research: 'on', clip_titles: 'enforce' },
    display_name: 'Urdu Psychology',
    family: 'documentary-frames',
    niches: ['Science & how things work'],
    formats: ['long', 'short'],
    renderer: 'remotion',
    required_capabilities: ['script-gen', 'tts', 'captions'],
    thumb_design: { layout: 'urdu' },
    doc_presentation: { style: 'urdu' },
    short_presentation: { style: 'urdu' },
    story_structure: {
      doc_render: 'diagram',
      sections: ['question', 'scenes:8', 'closing line'],
      beats: [
        'Opening: something people do or say every day, and the question.',
        'Who tested it, when, with how many people, and the source on the screen.',
        'What they found, as one picture.',
        'Our verdict: true, half true or a misunderstanding.',
        'What to do instead, and one closing line.',
      ],
      hook_classes: ['the-everyday-belief', 'the-honest-test'],
      title_patterns: ['کیا ہم صرف 10 فیصد دماغ استعمال کرتے ہیں؟', 'کیا بھڑاس نکالنے سے غصہ اترتا ہے؟'],
      payoff_rule: 'the verdict stamp answers the question of the first line',
      has_chapters: false,
      narrative_format: 'full_story',
      format_label: 'Urdu Psychology (popular beliefs, tested)',
      format_description: 'Popular beliefs about the mind, checked against real studies, in easy Urdu. Drawn people and simple pictures in three colour styles, the source card on the screen, and a verdict stamp. One warm Urdu voice with captions. Only finished scripts that were checked against their sources are used, each once; when none is left nothing is made. Shorts have their own upright scenes and are never cut from the long video.',
      packaging: { title_suffix: false, title_shapes: true, description: 'plain' },
    },
    variation_rules: [
      'at least five different kinds of scene per video (enforced: the script check)',
      'a video never opens like the one before it, never has its colour style, and its scene order is at most 60% like any of the last five (enforced: the tests)',
      'every finished script is used once (enforced: the title check)',
      'every fact, name and number is from a source page that was opened (checked when the script is written)',
    ],
    safety: {
      required_sources: true,
      review_required: ['all'],
    },
    deprecated: false,
    changelog: [{ version: '1.0.0', date: '2026-12-29', note: 'First version (owner request 2026-12-29, after the two approved videos: same drawings, same Lahore voice, same Urdu letters).' }],
  },

  // Owner request 2026-12-29: AI explained in very easy words, light pages (docs/superpowers/specs/2026-12-29-simple-explainer-template.md)
  'simple-explainer': {
    template_id: 'simple-explainer',
    version: '1.0.0',
    script_style: { preset: 'easy-words' },
    quality: { mode: 'enforce', max_refine_rounds: 1, min_overall: 2.0, min_dimension: { accuracy: 1, hook: 1, human_tone: 1 }, lint_blocks_hold: false, packaging: 'on', research: 'on', clip_titles: 'enforce' },
    display_name: 'Simple Explainer',
    family: 'documentary-frames',
    niches: ['AI & future tech', 'Science & how things work'],
    formats: ['long', 'short'],
    renderer: 'remotion',
    required_capabilities: ['script-gen', 'tts', 'captions'],
    thumb_design: { layout: 'simple', accent: '#3A7CDC' },
    doc_presentation: { style: 'simple', accent: '#3A7CDC' },
    short_presentation: { style: 'simple' },
    story_structure: {
      doc_render: 'diagram',
      sections: ['hook', 'chapters:7', 'outro'], // 7 x 160–190 words + the opening = about 8 to 9 minutes at this voice's pace
      chapter_min_words: 160,
      chapter_max_words: 190,
      beats: [
        'Opening: something the listener did today, and the question nobody answers.',
        'One everyday story that explains the whole idea.',
        'The steps inside, one per chapter, in the order they happen.',
        'Where the money goes, and who pays.',
        'Two or three easy rules for the listener.',
      ],
      hook_classes: ['the-everyday-question', 'the-hidden-step'],
      title_patterns: ['What Happens When You Press Send', 'Why Long Chats Eat Your Limit', 'Chatbot Or AI Agent?'],
      payoff_rule: 'the last chapter answers the question of the first line in one sentence',
      has_chapters: true,
      narrative_format: 'chapters',
      format_label: 'Simple Explainer (very easy words, light pages)',
      format_description: 'AI explained to somebody who knows nothing about computers. Pale blue pages, white cards, thin icons and slow arrows; dark headings with one coloured word. Each part of a picture appears when its word is spoken, and every word and number in it is one the voice says. One warm, friendly voice, no music. Shorts are written from scratch as their own small explanation, never cut from the long video. Thumbnails are two to five big words and one icon.',
      packaging: { title_suffix: false, title_shapes: true, description: 'plain' },
    },
    variation_rules: [
      'a different everyday comparison per chapter, and at least four different kinds of picture per part (asked of the planner)',
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      'every finished Short is used once (enforced: the title check)',
      'every fact, name and number is from a fetched source, and a picture shows only what is spoken over it (enforced: the claim check and the planner)',
    ],
    safety: {
      required_sources: true,
      review_required: ['all'],
      disclaimers: ['General education, not financial advice.'],
    },
    deprecated: false,
    changelog: [{ version: '1.0.0', date: '2026-12-29', note: 'First version (owner request 2026-12-29, after the two approved samples: light pages, very easy words, the Achird voice, arrows on the lines).' }],
  },

  // Owner request 2026-12-29: everyday money on one page that fills up (docs/superpowers/specs/2026-12-29-money-page-template.md)
  'money-page': {
    template_id: 'money-page',
    version: '1.0.0',
    script_style: { preset: 'money-page' },
    quality: { mode: 'enforce', max_refine_rounds: 1, min_overall: 2.0, min_dimension: { accuracy: 1, hook: 1, human_tone: 1 }, lint_blocks_hold: false, packaging: 'on', research: 'on', clip_titles: 'enforce' },
    display_name: 'Money Page',
    family: 'documentary-frames',
    niches: ['Personal finance rules & money habits'],
    formats: ['long', 'short'],
    renderer: 'remotion',
    required_capabilities: ['script-gen', 'tts', 'captions'],
    thumb_design: { layout: 'page', accent: '#FFD84D' },
    doc_presentation: { style: 'page', accent: '#1F7A4D' },
    short_presentation: { style: 'page' },
    story_structure: {
      doc_render: 'diagram',
      sections: ['hook', 'chapters:6', 'outro'],
      chapter_min_words: 170,
      chapter_max_words: 210,
      beats: [
        'Opening: a question about their own money that the viewer cannot answer yet, no blame, the promise of one page.',
        'One line of the page per chapter: a plain truth, an example with round amounts, a small sum, one thing to do today.',
        'Every line builds on the amount of the line before.',
        'The end: the full page read back, then one question for the comments.',
      ],
      hook_classes: ['the-question-you-cannot-answer', 'the-line-everybody-forgets'],
      title_patterns: ['Your 2027 Money Plan Fits on One Page', 'How to Save Your First $1,000 When Money Is Tight', 'Which Credit Card Should You Pay Off First in 2027?', 'Over 50, Behind on Savings? What 2027 Still Lets You Do'],
      payoff_rule: 'the last part reads the finished page back, line by line',
      has_chapters: true,
      narrative_format: 'chapters',
      format_label: 'Money Page (one page that fills up line by line)',
      format_description: 'Everyday money for people who never got a plan. Cream pages, real film in full or framed, dark green label boxes with yellow words, orange marker on the line that counts, and one sheet of paper that comes back after every chapter with one more line filled in by hand. Every word, row and amount appears when the voice says it. One warm woman\'s voice, no music. Shorts are written from scratch, never cut from the long video. Thumbnails are a few plain words, a dark box with yellow words, and one real photo.',
      packaging: { title_suffix: false, title_shapes: true, description: 'plain' },
    },
    variation_rules: [
      'at least eight different kinds of picture per finished script, and no film twice in it (enforced: tests/money-page.test.mjs)',
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      'every finished script and Short is used once (enforced: the title check)',
      'a picture shows only numbers the voice says, and every sum on it is worked out again (enforced: the planner)',
    ],
    safety: {
      required_sources: true,
      review_required: ['all'],
      disclaimers: ['General education, not financial advice. The amounts in the examples are invented.'],
    },
    deprecated: false,
    changelog: [{ version: '1.0.0', date: '2026-12-29', note: 'First version (owner request and approval 2026-12-29, after a sample Short and a long opening: this look and the Ava voice).' }],
  },

  // Owner request 2026-12-29: investing, drawn by Manim (docs/superpowers/specs/2026-12-29-compass-drawings-template.md)
  'compass-drawings': {
    template_id: 'compass-drawings',
    version: '1.0.0',
    script_style: { preset: 'compass' },
    quality: { mode: 'enforce', max_refine_rounds: 1, min_overall: 2.0, min_dimension: { accuracy: 1, hook: 1, human_tone: 1 }, lint_blocks_hold: false, packaging: 'on', research: 'on', clip_titles: 'enforce' },
    display_name: 'Compass Drawings',
    family: 'documentary-frames',
    niches: ['Investing psychology & market wisdom'],
    formats: ['long', 'short'],
    renderer: 'remotion',
    required_capabilities: ['script-gen', 'tts', 'captions'],
    thumb_design: { layout: 'compass', accent: '#E8C15A' },
    doc_presentation: { style: 'compass', music_mood: 'calming', accent: '#E8C15A' },
    short_presentation: { style: 'compass' },
    story_structure: {
      doc_render: 'diagram',
      sections: ['hook', 'chapters:6', 'outro'],
      chapter_min_words: 110,
      chapter_max_words: 135,
      beats: [
        'Opening: something true that sounds impossible, and the question it raises.',
        'The simple number behind it, worked out aloud with $100, then one step further.',
        'A real case from an opened source, with its year; then a case that went worse.',
        'Why people do not get through it, and two or three simple ways to stay in the game.',
        'The end: the answer, "for learning, not financial advice", then one question for the comments.',
      ],
      hook_classes: ['the-thing-that-sounds-impossible', 'the-number-that-fools-us'],
      title_patterns: ['The Stock That Fell by Half Three Times (and Won)', 'Why a 50% Loss Needs a 100% Gain', 'The Crash That Took 25 Years to Forget', 'What Happens When You Invest Borrowed Money'],
      payoff_rule: 'the last part answers the question of the opening',
      has_chapters: true,
      narrative_format: 'chapters',
      format_label: 'Compass Drawings (animated drawings of money and risk)',
      format_description: 'Investing for people who want to stay calm. Every picture is drawn by Manim on a navy ground: gold bars that fall and climb, red for a loss, cream words, a thin gold frame and drifting gold dust. Every bar, number and word appears when the voice says it. One calm man\'s voice, quiet music under it. Shorts are drawn from scratch in the same look, never cut from the long video. Thumbnails are a few big words and one drawn line. No stock film and no photo.',
      packaging: { title_suffix: false, title_shapes: true, description: 'plain' },
    },
    variation_rules: [
      'every sentence has exactly one drawing, and nothing stands still for over 4.5 seconds (reported: the planner)',
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      'every finished script and Short is used once (enforced: the title check)',
      'a picture shows only numbers the voice says; every percent on it is worked out again (enforced: the planner)',
    ],
    safety: {
      required_sources: true,
      review_required: ['all'],
      disclaimers: ['For learning, not financial advice. Price lines are sketches, not exact prices.'],
    },
    deprecated: false,
    changelog: [{ version: '1.0.0', date: '2026-12-29', note: 'First version (owner approval 2026-12-29, after a private five-minute test video drawn with Manim).' }],
  },

  // Owner request 2026-12-28: a calm documentary, film and charcoal cards (docs/superpowers/specs/2026-12-28-quiet-documentary-template.md)
  'quiet-documentary': {
    template_id: 'quiet-documentary',
    version: '1.0.0',
    script_style: { preset: 'quiet-story' },
    quality: { mode: 'enforce', max_refine_rounds: 1, min_overall: 2.0, min_dimension: { accuracy: 1, hook: 1, human_tone: 1 }, lint_blocks_hold: false, packaging: 'on', research: 'on', clip_titles: 'enforce' },
    display_name: 'Quiet Documentary',
    family: 'documentary-frames',
    niches: ['Old money habits & quiet wealth', 'Personal finance rules & money habits', 'Investing psychology & market wisdom'],
    formats: ['long', 'short'],
    renderer: 'remotion',
    required_capabilities: ['script-gen', 'tts', 'captions'],
    thumb_design: { layout: 'quiet', photo: 'stock', accent: '#D8F92F' },
    doc_presentation: { style: 'quiet', voice: 'en-GB-RyanNeural', music_mood: 'calming', accent: '#D8F92F' },
    short_presentation: { style: 'quiet' },
    story_structure: {
      doc_render: 'diagram',
      sections: ['cold open', 'chapters:8', 'outro'], // 8 x 185–215 words + the opening = about 12 minutes at this voice's pace
      chapter_min_words: 185,
      chapter_max_words: 215,
      beats: [
        'Opening: one real person, by name, in one concrete moment, and the contrast nobody saw.',
        'Four plain ideas, one at a time: first in that person\'s life, then in the listener\'s own week.',
        'The honest part: what luck, time and other people did, and what the story does not promise.',
        'Three small things to do, none of them about buying or selling anything.',
        'Back to that person, and a calm last line.',
      ],
      hook_classes: ['a-real-person', 'the-quiet-contrast'],
      title_patterns: ['The Janitor Nobody Noticed', 'What Paying It Back Gave Him', 'She Never Told Anyone'],
      payoff_rule: 'the last chapter returns to the person of the first line',
      has_chapters: true,
      narrative_format: 'chapters',
      format_label: 'Quiet Documentary (one true story, dim film, charcoal cards)',
      format_description: 'A calm documentary told by one low British voice. About half of the picture is slow, dimmed film; the other half is plain charcoal cards with one short line, one big number, a name, a list, two bars or a hundred dots, in white with one lime accent. Every word on the screen is the one being spoken. Each video tells one true story of a real person. Shorts are written from scratch as their own small story in the same look, never cut from the long video. Thumbnails are one photo and two to five big words.',
      packaging: { title_suffix: false, description: 'plain' },
    },
    variation_rules: [
      'a different true story per video: the people turn through a list of twenty-four (enforced: the story rotation and the duplicate-title gate)',
      "no repeated hook across the channel's last 5 videos (enforced: the variation gate similarity)",
      'no film clip twice in one video while fresh ones are left (enforced: the clip picker)',
      'every fact, name and number is from a fetched source, and a number is shown only while it is spoken (enforced: the claim check and the planner)',
    ],
    review_thumb_pick: true,
    safety: {
      required_sources: true,
      review_required: ['all'],
      disclaimers: ['General education, not financial advice.', 'The film is stock footage (Pexels, Pixabay). It goes with the story; it does not show the real people or places.'],
    },
    deprecated: false,
    changelog: [{ version: '1.0.0', date: '2026-12-28', note: 'First version (owner request 2026-12-28: a calm documentary look with true stories, a British voice and a lime accent). Reviewer, packaging, research and clip titles as dark-speech 1.0.0.' }],
  },

  // ---- REMOVED 2026-11-04 (owner-approved catalog cleanup): 'quote-cards-premium'
  // retired WITH its family — the entry WAS the QQ shorts recipe bound to its own
  // family (owner call: retire the recipe with the family). QQ reverts to its
  // proven kit-less lane (the live weekly doc is kit-driven and unaffected).
};

