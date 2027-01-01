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

export const REGISTRY_META = {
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
};

