// Finished scripts for the quiet documentary (QD7d). None now: the channel that used this look was removed on 1 Jan 2027.
// A script put here is used first, in order; after the last one the AI writes them. The helpers below serve every finished bank.
export const QUIET_BANK = Object.freeze([]);

/** The first finished script, in order, that is not used yet (its title is not among the channel's uploads). */
export const nextFinished = (used = [], bank = QUIET_BANK) => { const seen = used.map((t) => String(t).toLowerCase()); return bank.find((b) => !seen.some((t) => t.startsWith(b.title.toLowerCase()))) || null; };
/** What groundedScript would return for it: checked when it was written, so no AI and no network. */
export const finishedScript = (b) => ({
  script: { title: b.title, intro: b.intro, chapters: b.chapters.map((c) => ({ ...c })), outro: b.outro, provider: 'quiet-bank' },
  factCheck: { status: 'passed', facts: 0, sources: b.sources.length, verified: 0, removed: 0, problems: [], finished: true, checkedAt: '2026-12-28T00:00:00.000Z' },
  sources: b.sources.map((url) => ({ url, title: decodeURIComponent(url.split('/').pop()).replace(/_/g, ' ') })), claims: [], pack: { facts: [], corpus: '' },
});
/** Its own title, thumbnail words and description parts, in the shape lib/packaging.mjs gives. */
export const finishedPackaging = (b, tags = []) => ({ ok: true, mode: 'on', original_title: b.title, titles: [{ text: b.title, type: 'finished', ok: true }], chosen: { text: b.title, type: 'finished' }, thumbnails: [{ text: b.thumb, visual: '', pairs_with_title: 0 }],
  description: { opening: b.opening || b.intro.split(/(?<=[.!?])\s+/).slice(-1)[0], overview: '', topics: b.topics, resources: b.sources }, tags, hashtags: [] });
