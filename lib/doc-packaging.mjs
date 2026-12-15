// Titles and chapters packaging for the doc lane — spec
// docs/superpowers/specs/2026-12-13-editorial-deck-template-design.md (E40–E42).
//
// Opt-in, like the timed hook (E22) and concrete openings (E25): only a template that declares
// `story_structure.packaging` changes. Every other channel keeps today's title, description and
// prompt byte for byte (the callers fall back to their existing code when this returns null).
// Pure helpers: yt-deepdive.mjs runs code on import, so the logic lives here for the tests.
import { docTitleFor, trimToWords } from './titles.mjs';

/** The template's packaging choices, or null when it declares none. */
export function docPackagingOf(meta) {
  const p = meta && typeof meta === 'object' && meta.story_structure && typeof meta.story_structure === 'object' ? meta.story_structure.packaging : null;
  if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
  return {
    titleSuffix: p.title_suffix !== false,
    titleShapes: p.title_shapes === true,
    description: p.description === 'plain' ? 'plain' : null,
  };
}

/** E40: the uploaded title. Without packaging (or with the tail kept) it is exactly docTitleFor. */
export function packagedTitle(title, authority, pkg) {
  if (pkg && pkg.titleSuffix === false) return trimToWords(String(title || '').trim());
  return docTitleFor(title, authority);
}

/** E42: the first chapter (00:00) is "Intro" rather than a repeat of the video title. */
export function packagedChapterLines(lines) {
  return (Array.isArray(lines) ? lines : []).map((l, i) => (i === 0 ? String(l).replace(/^(\d{1,2}:\d{2}(?::\d{2})?)\s.*$/, '$1 Intro') : l));
}

const FULL = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
/** ["Mon","Thu"] -> "Monday and Thursday". */
export function dayNames(days) {
  const names = (Array.isArray(days) ? days : []).map((d) => FULL[d] || String(d)).filter(Boolean);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * E42: the plain, honest description — no "daily", no niche keyword line; the real upload days
 * (or no promise when none are set); a "Chapters:" block whose first chapter is "Intro".
 */
export function packagedDescription({ title, label, intro, chapterLines, outro, hashtags, docDays, musicCredit }) {
  const chapters = packagedChapterLines(chapterLines);
  const days = dayNames(docDays);
  return [
    `${String(label || '').trim()} explains: ${String(title || '').trim()}`,
    '',
    String(intro || '').trim(),
    ...(chapters.length ? ['', 'Chapters:', ...chapters] : []),
    '',
    String(outro || '').trim(),
    ...(days ? ['', `New episodes every ${days}.`] : []),
    ...(String(hashtags || '').trim() ? [String(hashtags).trim()] : []),
    ...(musicCredit ? [musicCredit] : []),
  ].join('\n');
}
