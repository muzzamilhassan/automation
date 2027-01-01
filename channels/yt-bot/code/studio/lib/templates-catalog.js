// Complete Video Templates Catalog for Quarry Studio
// 6 REAL Remotion template families (Documentary, Finance) since the 2026-11-04
// owner-approved cleanup — the 12 cloned 10–15s-pack families were removed.
// Every template is parameter-driven with live simulation props, color palettes, and variant styles.
// Count fields are the GALLERY GROUND TRUTH (kept in sync with TEMPLATES_DATA below).

export const TEMPLATES_DATA = [
  {
    id: 'documentary-frames',
    name: 'Documentary Master Frames',
    category: 'documentary',
    family: 'documentary-frames',
    aspectRatios: ['16:9', '9:16'],
    status: 'ready',
    variants: [
      'chapter-card',
      'archival-caption',
      'location-date',
      'voiceover-quote',
      'photo-caption',
      'document-title',
      'reconstruction-card',
      'documentary-open',
    ],
    desc: 'Editorial frames for historical documentaries, crime exposés, and corporate downfalls. Features film grain, archival captions, and chapter markers.',
    usedFor: 'MagnatesMedia & ColdFusion style 10-15 minute narrative deep-dives',
    previewTheme: 'paper',
    sampleProps: {
      title: 'THE FALL OF SILICON VALLEY BANK',
      subtitle: 'HOW A $200B INSTITUTION COLLAPSED IN 36 HOURS',
      chapter: 'CHAPTER 01',
      location: 'SANTA CLARA, CALIFORNIA',
      date: 'MARCH 10, 2023',
      quote: 'There was a run on the bank unlike anything seen in the digital age.',
      source: 'FEDERAL RESERVE SYSTEM REPORT',
    },
    accentColor: '#C8372D',
  },
];
