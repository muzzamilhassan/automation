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
    // DS8 (2026-12-27): "TITLE IN CAPITALS - tail", at most N words. Present ONLY when declared.
    ...(typeof p.title_tail === 'string' && p.title_tail.trim() ? { titleTail: p.title_tail.trim() } : {}),
    ...(Number.isInteger(p.title_max_words) && p.title_max_words > 0 ? { titleMaxWords: p.title_max_words } : {}),
  };
}

/** E40: the uploaded title. Without packaging (or with the tail kept) it is exactly docTitleFor. */
export function packagedTitle(title, authority, pkg) {
  if (pkg && pkg.titleTail) return `${trimToWords(String(title || '').trim(), 99 - pkg.titleTail.length - 3).toUpperCase()} - ${pkg.titleTail}`;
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

// Script Intelligence (owner 2026-12-19: "turn on descriptions and tags too"): the checked packaging parts as the
// upload description (lib/packaging.mjs validatePackaging already dropped unsaid numbers and unknown sources).
// Chapters still come from real render timing; null when there is no checked opening (= keep today's text).
// sourceText (the script's own words) re-checks numbers at upload, so records saved before a check existed are safe too.
const NUM_WORDS = /\b(?:hundred|thousand|million|billion|trillion|dozen|percent)s?\b/gi;
const digitsIn = (t) => (String(t || '').match(/\d[\d,]*(?:\.\d+)?/g) || []).map((n) => n.replace(/,/g, '').replace(/\.0+$/, ''));
const numWordsIn = (t) => (String(t || '').match(NUM_WORDS) || []).map((w) => w.toLowerCase().replace(/s$/, ''));
export function seoDescription({ pkg, label, chapterLines, hashtags, docDays, musicCredit, sourceText = null }) {
  const saidD = new Set(digitsIn(sourceText)); const saidW = new Set(numWordsIn(sourceText));
  const unsaid = (t) => sourceText != null && (digitsIn(t).some((n) => !saidD.has(n)) || numWordsIn(t).some((w) => !saidW.has(w)));
  const d = pkg?.description || {};
  const opening = String(d.opening || '').trim();
  if (!opening || unsaid(opening)) return null;
  const overview = unsaid(d.overview) ? '' : String(d.overview || '').trim();
  const chapters = packagedChapterLines(chapterLines);
  const days = dayNames(docDays);
  const topics = (Array.isArray(d.topics) ? d.topics : []).map((t) => String(t).trim()).filter((t) => t && !unsaid(t)).slice(0, 6);
  const sources = (Array.isArray(d.resources) ? d.resources : []).map((u) => String(u).trim()).filter(Boolean).slice(0, 8);
  const tags = Array.isArray(pkg?.hashtags) && pkg.hashtags.length ? pkg.hashtags.slice(0, 3).join(' ') : String(hashtags || '').trim();
  const name = String(label || '').trim();
  return [
    opening,
    ...(overview ? ['', overview] : []),
    ...(topics.length ? ['', 'In this episode:', ...topics.map((t) => `• ${t}`)] : []),
    ...(chapters.length ? ['', 'Chapters:', ...chapters] : []),
    ...(sources.length ? ['', 'Sources:', ...sources] : []),
    '',
    days ? `New episodes every ${days}. Subscribe to ${name} so you don't miss the next one.` : `Subscribe to ${name} for the next episode.`,
    ...(tags ? [tags] : []),
    ...(musicCredit ? [musicCredit] : []),
  ].join('\n');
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
