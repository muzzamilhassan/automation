// The quiet documentary, planning half (docs/superpowers/specs/2026-12-28-quiet-documentary-template.md): spoken lines with
// their word times → what is on the screen, every few seconds: dim film, or a charcoal card. Pure; no network, no files.
// Everything shown is copied from the sentence being spoken. The AI only suggests film searches and which two amounts to
// compare; without it the rules here plan the whole video (QD6).

const tokensOf = (s) => String(s || '').split(/\s+/).filter(Boolean);

/** The thumbnail's words: the checked short text when there is one (2–4 words), else the title itself ('' ). */
export const quietThumbText = (pkg) => (pkg?.thumbnails || []).map((t) => String(t?.text || '').trim()).find((t) => tokensOf(t).length >= 2) || '';

