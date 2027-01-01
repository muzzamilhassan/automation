// NICHE & SUB-NICHE CATALOG: researched, proven lanes for the wizard.
// Free text still wins — the catalog provides one-tap shortcuts and smart sub-niche defaults.
//
// D17 (Phase 5 spec, 2026-11-01): the niche vocabulary is CLOSED. Assignment
// matching is exact-string, so a paraphrase can silently `niche_mismatch` in
// production — every NICHE_MAP key and every registry `niches[]` entry must be
// a member of CANONICAL_NICHES (pin-tested in tests/template-registry.test.mjs;
// the validator rejects paraphrasing registry blocks at sync time). The wizard
// keys are aligned to the channel-kit niche strings (studio/lib/brands.json):
// legacy paraphrase keys were renamed to their canonical strings
// ('Stoicism & daily motivation' -> 'Timeless wisdom, self-mastery & human
// psychology', 'Old money habits & quiet luxury' -> 'Old money habits &
// quiet wealth', 'Deep work & productivity' -> 'Focus & productivity systems',
// 'Health & fitness habits' -> the health trio, 'Tech & AI explained' ->
// 'AI & future tech', 'Entrepreneurship lessons' -> 'Entrepreneurship & lean
// business'), the three strings with no launch-niche counterpart were removed,
// and the three NEW launch niches gain their one-tap entries.

// The closed D17 vocabulary — the 10 launch niches' verbatim kit strings plus
// the three NEW canonical strings. One list, shared by the wizard catalog, the
// video template registry, and (later) the thumbnail registry.
export const CANONICAL_NICHES = [
  // history
  'History stories',
  // finance cluster (6 strings — the whole money vertical)
  'Investing psychology & market wisdom',
  'Personal finance rules & money habits',
  'Old money habits & quiet wealth',
  'Real estate wisdom & property',
  'Insurance explained simply',
  'Small-business tax & legal principles',
  // business trio
  'Entrepreneurship & lean business',
  'Sales & negotiation psychology',
  'Leadership & management wisdom',
  // wisdom / tech / productivity
  'Timeless wisdom, self-mastery & human psychology',
  'AI & future tech',
  'Focus & productivity systems',
  // health trio
  'Healthspan & longevity habits',
  'Sleep & recovery science',
  'Gym & training motivation',
  // the three NEW canonical strings (Phase 5 D17)
  'Science & how things work',
  'Travel & geography explained',
  'Human psychology & social dynamics',
];

