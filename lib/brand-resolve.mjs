// 10-05 CHANNEL FACTORY — brand resolution for the engine.
// Legacy 4 channels keep their hand-made kits (yt-brands/brands.mjs). Channels
// added through the Studio wizard live in yt-mcp/studio-channels.json — this
// module turns a registry entry into the SAME shape the engine expects, so a
// wizard-added channel runs with zero code changes. Registry kits contain NO
// secrets (the token lives in the YT_TOKEN_<SLUG> GitHub secret).
import fs from 'node:fs';
import path from 'node:path';

import { bySlug } from '../yt-brands/brands.mjs';

const REG_PATH = path.resolve(process.cwd(), 'yt-mcp', 'studio-channels.json');
// #100 SCHEDULING OVERLAY — Studio writes per-channel cadence (docDays,
// shortDays, shortsSource) to yt-mcp/cadence.json; it merges LAST so it wins
// over both legacy kits and registry entries, without touching kit code.
const CAD_PATH = path.resolve(process.cwd(), 'yt-mcp', 'cadence.json');

// Pure: overlay cadence fields onto a resolved kit (unit-tested).
export function applyCadence(kit, cad) {
  if (!cad || !kit) return kit;
  const out = { ...kit };
  if (Array.isArray(cad.docDays) && cad.docDays.length) out.docDays = cad.docDays;
  if (Array.isArray(cad.shortDays) && cad.shortDays.length) out.shortDays = cad.shortDays;
  if (cad.shortsSource === 'clips' || cad.shortsSource === 'generated') out.shortsSource = cad.shortsSource;
  return out;
}

function cadenceFor(slug) {
  try {
    const cad = JSON.parse(fs.readFileSync(CAD_PATH, 'utf8'));
    return cad[slug] || null;
  } catch { return null; }
}

export function registryToKit(e) {
  const kit = e.kit || {};
  const label = e.label || (e.slug || 'channel').toUpperCase();
  const niche = e.niche || kit.theme || 'everyday wisdom';
  // P5-T6 C1 (the #38BDF8 clobber): precedence is DECLARED registry accent
  // (the Studio accent editor must win) -> legacy kit accent (a bare re-saved
  // row falls back to the hand-tuned value instead of the fabricated default
  // that used to repaint all four legacy channels light blue) -> undefined.
  // registryToKit NEVER fabricates the default — it lives only in
  // resolveBrand's pure-registry branch, so it can never beat a declared or
  // legacy accent in the merge.
  const legacy = bySlug[e.slug] || null;
  return {
    slug: e.slug,
    label,
    handle: e.handle || '',
    niche,
    cpmTier: kit.cpmTier || undefined,
    accent: e.accent || legacy?.accent || undefined,
    bg: kit.bg || undefined,
    ink: kit.ink || undefined,
    // owner 2026-11-15: niche-derived wording (eyebrow/keyword/kwShort/theme/
    // authority) is DECLARED-only here — it used to beat the hand-written kits
    // ("… | Investing psychology & market wisdom Wisdom" titles). mergeBrand
    // derives it from the niche only for channels with no legacy kit.
    eyebrow: kit.eyebrow || undefined,
    tagline: kit.tagline || undefined,
    keyword: kit.keyword || undefined,
    kwShort: kit.kwShort || undefined,
    theme: kit.theme || undefined,
    niches: kit.niches?.length ? kit.niches : [niche.toLowerCase()],
    authority: kit.authority || undefined,
    tags: kit.tags?.length ? kit.tags : parseKeywords(e.ytKeywords) || [niche.toLowerCase()],
    hashtags: kit.tags?.length ? kit.tags.slice(0, 6).map((t) => '#' + String(t).replace(/[^a-z0-9]/gi, '')).join(' ') : undefined,
    musicFeels: kit.musicFeels || undefined,
    musicPool: kit.musicPool || undefined, // explicit approved titles beat mood rotation
    // audit 2026-11-13 #5: DECLARED values only — the fabricated am_michael /
    // ['22:35'] / generic script used to beat every legacy kit in the merge.
    voice: e.voice || kit.voice || undefined,
    slots: Array.isArray(e.slots) && e.slots.length ? e.slots : (Array.isArray(kit.slots) && kit.slots.length ? kit.slots : undefined),
    longSlot: kit.longSlot || null,
    docDay: e.docDay || kit.docDay || null,
    docDays: Array.isArray(e.docDays) && e.docDays.length ? e.docDays : (Array.isArray(kit.docDays) ? kit.docDays : null),
    shortsSource: e.shortsSource || kit.shortsSource || undefined,
    // Phase 5 T2d (D13): the panel-assigned thumbnail set (2–3 launch-design
    // ids). Carried ONLY when the kit declares it, so the legacy+registry
    // merge falls through to a legacy kit's own key (#101's undefined-spread
    // lesson); an absent/empty key = the lane's staggered-frames cell.
    ...(Array.isArray(kit.thumbTemplates) && kit.thumbTemplates.length ? { thumbTemplates: kit.thumbTemplates } : {}),
    // B1 (2026-11-16): channel-level AI disclosure (status.containsSyntheticMedia)
    // — declared-only; undeclared stays undefined so the default (false) applies.
    syntheticMedia: typeof kit.syntheticMedia === 'boolean' ? kit.syntheticMedia : undefined,
    // feedback r1 G: Full story (false) / Chapters (true) for documentaries —
    // declared-only; null/absent stays undefined = the template default.
    hasChapters: typeof kit.hasChapters === 'boolean' ? kit.hasChapters : undefined,
    description: kit.description || e.ytDescription || undefined,
    script: kit.script || undefined,
    // Script Intelligence (2026-12-17): channel-level style overrides read by lib/script-styles.mjs resolveStyle
    // (template ◄ kit). Declared-only, like every field above.
    audience: typeof kit.audience === 'string' && kit.audience.trim() ? kit.audience.trim() : undefined,
    ctaStyle: kit.ctaStyle || undefined,
    bannedPhrases: Array.isArray(kit.bannedPhrases) && kit.bannedPhrases.length ? kit.bannedPhrases : undefined,
    // Plain English L2 (spec 2026-12-20-plain-english-l2-write-simply.md E2): channel-level switch + key terms.
    plainEnglish: kit.plainEnglish === 'B1' ? 'B1' : undefined,
    glossary: Array.isArray(kit.glossary) && kit.glossary.length ? kit.glossary : undefined,
    // Shorts topic fit (spec 2026-12-23-shorts-topic-fit.md R8): channel-level switch, exactly true = on.
    shortsTopicFit: kit.shortsTopicFit === true ? true : undefined,
    // Plain English L3 (spec 2026-12-23-plain-english-l3.md K2): the rewrite mode, carried only when shadow or on.
    plainEnglishRewrite: kit.plainEnglishRewrite === 'shadow' || kit.plainEnglishRewrite === 'on' ? kit.plainEnglishRewrite : undefined,
    // Topic words (spec 2026-12-23-ic-panel-controls.md T4): extra on-topic words for lib/topic-fit.mjs only.
    topicWords: Array.isArray(kit.topicWords) && kit.topicWords.length ? kit.topicWords : undefined,
    // M3 story plan (spec 2026-12-23-m3-story-plan-shadow.md SP1): the hook-concepts switch, carried only when shadow or on.
    hookConcepts: kit.hookConcepts === 'shadow' || kit.hookConcepts === 'on' ? kit.hookConcepts : undefined,
    // Human tone clean-up (spec 2026-12-25-human-tone-edit.md T9): test mode only, exactly 'shadow' = on.
    humanToneEdit: kit.humanToneEdit === 'shadow' ? 'shadow' : undefined,
    active: e.active !== false,
    fromRegistry: true,
  };
}

// Engine defaults for a channel with NO legacy kit (wizard-added). They can
// only fill gaps — never beat a declared registry value or a legacy kit.
const REGISTRY_DEFAULTS = Object.freeze({
  cpmTier: 'registry channel',
  bg: '#0A0A0E',
  ink: '#F5F7FA',
  tagline: '',
  description: '',
  hashtags: '',
  musicFeels: ['inspir', 'calming'],
  musicPool: null,
  voice: 'am_michael',
  slots: ['22:35'],
  shortsSource: 'generated',
  accent: '#38BDF8',
  script: { targetSeconds: 32, points: 4, lineWords: '9-12', titleStyle: 'numbered listicle + stakes', titleExamples: '"7 Habits That Quietly Set You Apart", "The Rule Nobody Talks About"' },
});

// `{...a, ...b}` copies b's undefined values too — strip them so an
// undeclared registry field can never erase a legacy one.
const defined = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== undefined));

// Niche-derived wording for channels with NO legacy kit (owner 2026-11-15).
// A skeleton row (no real niche) derives nothing; a niche that already ends in
// "wisdom" never becomes "… wisdom Wisdom".
function nicheWording(reg) {
  // registryToKit fills a missing niche with 'everyday wisdom' — not a real one
  const real = (s => (s.toLowerCase() === 'everyday wisdom' ? '' : s))(String(reg.niche || '').trim());
  const niche = real || 'everyday wisdom'; // skeleton rows keep the old fallback text
  const label = String(reg.label || reg.slug || 'channel').toUpperCase();
  return {
    eyebrow: `${niche.toUpperCase()} // ${label}`,
    keyword: niche.toLowerCase(),
    kwShort: niche.toLowerCase().replace(/[,;&]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 2).join(' '),
    theme: niche,
    // only a REAL niche yields an authority (#101: never "everyday wisdom Wisdom")
    authority: real ? (/wisdom$/i.test(real) ? real : `${real} Wisdom`) : undefined,
  };
}

// Hand-written eyebrow phrase + the CURRENT channel name: a legacy kit can
// predate a rename (debt-free-doctrine's kit still says OLD MONEY CODE).
function relabelEyebrow(eyebrow, label) {
  if (!eyebrow || !label) return eyebrow;
  const phrase = String(eyebrow).split(' // ')[0];
  return `${phrase} // ${String(label).toUpperCase()}`;
}

// Pure merge (unit-tested): legacy kit + registry entry (registryToKit shape).
export function mergeBrand(legacy, regEntry) {
  if (!regEntry) return legacy || null;
  if (!legacy) return { ...REGISTRY_DEFAULTS, ...nicheWording(regEntry), ...defined(regEntry) };
  const label = regEntry.label || legacy.label;
  return {
    ...legacy,
    ...defined(regEntry),
    // declared eyebrow wins as-is; otherwise the hand-written phrase + the
    // current channel name (never the pre-rename label)
    eyebrow: regEntry.eyebrow || relabelEyebrow(legacy.eyebrow, label),
    niche: regEntry.niche || legacy.niche,
    niches: (regEntry.niches?.length && regEntry.niches[0] !== regEntry.niche) ? regEntry.niches : (legacy.niches || regEntry.niches),
    tags: regEntry.tags?.length ? regEntry.tags : legacy.tags,
    voice: regEntry.voice || legacy.voice,
    slots: regEntry.slots?.length ? regEntry.slots : legacy.slots,
    // #96 cadence: registry value only when present — a registry entry lacking
    // docDays/docDay must not clobber the legacy kit's (null-spread guard)
    docDays: regEntry.docDays?.length ? regEntry.docDays : (legacy.docDays || null),
    docDay: regEntry.docDay || legacy.docDay,
    // #98 shorts source: 'generated' (default) or 'clips' — one-field flip
    shortsSource: regEntry.shortsSource || legacy.shortsSource || 'generated',
    accent: regEntry.accent || legacy.accent,
    authority: regEntry.authority || legacy.authority,
    longSlot: regEntry.longSlot || legacy.longSlot || null,
  };
}

// YouTube channel keywords come as a messy quoted/comma/space string — split
// into clean tags
function parseKeywords(raw) {
  const s = String(raw || '').trim();
  if (!s) return [];
  const parts = s.includes('"') ? s.match(/"([^"]+)"/g)?.map((x) => x.replace(/"/g, '')) || [] : [];
  const rest = s.replace(/"[^"]+"/g, ' ').split(/[,\s]+/).filter((w) => w.length > 2);
  return [...new Set([...parts, ...rest])].slice(0, 12);
}

export function resolveBrand(slug) {
  const legacy = bySlug[slug] || null;
  let regEntry = null;
  try {
    const reg = JSON.parse(fs.readFileSync(REG_PATH, 'utf8'));
    const e = (reg.channels || []).find((c) => c.slug === slug);
    if (e) regEntry = registryToKit(e);
  } catch { }

  // P5-T6 C1 / audit #5: fabricated defaults (accent #38BDF8, am_michael,
  // ['22:35'], generic script, ...) apply ONLY to genuinely new channels (no
  // legacy kit) — mergeBrand never lets them reach a legacy merge.
  if (regEntry || legacy) return applyCadence(mergeBrand(legacy, regEntry), cadenceFor(slug));
  // Unknown slugs return null — callers must fail loudly (#72: silent
  // substitution once sent typo'd slugs to the wrong channel's kit).
}
