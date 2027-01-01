// The quiet documentary's own Shorts (docs/superpowers/specs/2026-12-29-quiet-shorts.md): one small story or money idea,
// written as a Short, never cut from the long video. The finished ones (lib/quiet-short-bank.mjs) are checked true
// stories. What the AI writes after them may state no fact at all: numbers, names, quotations and claims are refused
// here, so it may be published without the facts check. Pure.
import { findDup } from './dup-gate.mjs';
import { cleanSearch } from './quiet-plan.mjs';
import { unsafeWords } from './speech-short.mjs';
import { QUIET_SHORTS, QUIET_SHORTS_UNTIL } from './quiet-short-bank.mjs';

/** The pace of a Short: the same look as the long video, about twice as many pictures. */
export const QUIET_SHORT_PACE = Object.freeze({ film: 3.3, minShot: 1.3, calm: 1.9, joined: 4.2, maxCards: 1, maxLines: 1, maxFilm: 2, openOnFilm: true });
export const QUIET_SHORT_WORDS = Object.freeze({ min: 75, max: 130 });

/** What the AI writes about, one a day in turn. */
export const QUIET_SHORT_TOPICS = Object.freeze([
  'the thing you bought so other people would see it', 'opening the letter you are afraid of', 'why the first payment is the hardest', 'being the friend who says let us eat at home',
  'why a quiet life costs less', 'telling your partner the real number', 'the shame of debt, and why it keeps you stuck', 'buying one good thing instead of three cheap ones',
  'why you spend more on a bad day', 'saying no to lending money without a fight', 'the freedom of an old car that is paid for', 'comparing your inside with somebody else\'s outside',
  'a boring evening at home, and what it is worth', 'why the last debt feels lighter before it is gone', 'fixing something instead of replacing it', 'the house that is big enough',
  'starting again after a bad money year', 'why nobody notices what you stop buying', 'the difference between looking rich and sleeping well', 'teaching yourself to wait',
  'the small habit that survives a hard month', 'what enough feels like', 'why you hide purchases, and how to stop', 'the quiet pride of paying something off',
]);
export function quietShortTopic(turn) { const k = QUIET_SHORT_TOPICS.length; return QUIET_SHORT_TOPICS[((turn % k) + k) % k]; }

const words = (s) => String(s || '').split(/\s+/).filter(Boolean);
const split = (l) => { const [say, film = ''] = String(l).split('|').map((x) => x.trim()); return { say, film }; };
const ADVICE = /\b(invest\w*|stocks?|shares|crypto\w*|bitcoin|index funds?|etfs?|guarantee\w*|get rich|passive income)\b/i;

/** What is wrong with a Short, in plain words; empty = usable. facts: true = a finished, source-checked one. */
export function quietShortProblems(p, { recentTitles = [], facts = false } = {}) {
  const out = [];
  const title = String(p?.title || '').trim();
  const lines = Array.isArray(p?.lines) ? p.lines.map((l) => split(l).say) : [];
  if (!title || !lines.length || lines.some((l) => !l)) return ['needs a title and lines'];
  const n = words(title).length;
  if (n < 2 || n > 7 || title.length > 42) out.push('the title needs 2 to 7 words');
  if (lines.length < 8 || lines.length > 13) out.push(`${lines.length} lines (8 to 13 needed)`);
  const total = lines.reduce((s, l) => s + words(l).length, 0);
  if (total < QUIET_SHORT_WORDS.min || total > QUIET_SHORT_WORDS.max) out.push(`${total} words (${QUIET_SHORT_WORDS.min} to ${QUIET_SHORT_WORDS.max} needed)`);
  if (lines.some((l) => words(l).length > 24)) out.push('a line is longer than 24 words');
  if (!facts) {
    out.push(...unsafeWords(title, lines));
    const adv = [title, ...lines].join(' ').match(ADVICE);
    if (adv) out.push(`money advice that needs an adviser ("${adv[0]}")`);
    if (new Set(lines.map((l) => l.toLowerCase())).size < lines.length) out.push('repeats itself');
  }
  if (!facts && !/\byou(r|rs|rself)?\b/i.test(lines.join(' '))) out.push('never speaks to "you"');
  const dup = findDup(title, recentTitles);
  if (dup) out.push(`the title is already used ("${dup.slice(0, 50)}")`);
  return out;
}

/** The next finished Short whose title the channel has not used. null = the AI writes. */
export function nextQuietShort({ recentTitles = [], now = Date.now() } = {}) {
  if (now >= QUIET_SHORTS_UNTIL) return null;
  return QUIET_SHORTS.find((s) => !findDup(s.title, recentTitles)) || null;
}

export function quietShortPrompt({ topic, audience = '', recentTitles = [] }) {
  const ex = QUIET_SHORTS.filter((s) => !s.who).slice(0, 5).filter((_, i) => i % 2 === 0);
  return `You write 50-second videos told by one calm, older voice over slow, dim film. The subject is everyday money and debt. One video today.
What it is about: ${topic}.${audience ? `\nWho is listening: ${audience}.` : ''}
How it works:
- The first line is one concrete moment in the listener's own life. Something a camera could see. No greeting, no question about "have you ever".
- Then one idea, and only one. Say why it happens, kindly. Nobody is stupid or lazy.
- Then one small thing to do this week.
- The last line is short and quiet, and it stays in the head.
- Plain spoken English. Mostly short sentences, a few longer ones. Speak to "you".
${ex.length ? `Finished ones show the way of talking. They hold sums; yours may not. Never reuse their lines or ideas:\n${ex.map((x, i) => `${i + 1}. "${x.title}": ${x.lines.map((l) => split(l).say).join(' / ')}`).join('\n')}\n` : ''}Rules: 9 to 12 lines, 90 to 115 words in all. No numbers at all, in digits or as amounts. No names of people, places or companies, no quotations, no studies, no facts that need a source. Nothing about investing or what to buy. No hashtags, no talk about a video or a channel.
For every line also give "film": 2 to 4 plain English words to search a stock film library: a place, an object, hands, a street. No children, no screens with text.
The title: 3 to 6 plain words that make somebody curious. Not one of these used titles: ${recentTitles.slice(0, 30).map((t) => String(t).split(/\s[-|]\s/)[0]).join('; ') || 'none yet'}.
Return ONLY valid JSON: {"title":"...","lines":[{"say":"...","film":"..."}]}`;
}
/** The writer's reply → the bank's shape ('say | film'); an unusable film search is left out. */
export function readQuietShort(p) {
  const lines = (Array.isArray(p?.lines) ? p.lines : []).map((l) => { const say = String(l?.say ?? (typeof l === 'string' ? l : '')).replace(/\s+/g, ' ').trim(); const film = cleanSearch(l?.film); return say.includes('|') ? '' : film ? `${say} | ${film}` : say; });
  return { title: String(p?.title || '').trim().replace(/[.!]+$/, ''), lines };
}

/** The shape every Shorts step already carries, marked with its look. */
export function quietShortScript(p, source) {
  const l = p.lines.map(split);
  return { look: 'quiet', hook: l[0].say, points: l.slice(1, -1).map((x) => ({ title: '', line: x.say })), closing: l[l.length - 1].say, thumbHeadline: p.title, films: l.map((x) => x.film), ...(p.source ? { sourceUrl: p.source, who: p.who } : {}), source };
}
export const isQuietShort = (s) => s?.look === 'quiet' && Array.isArray(s.points) && s.points.length >= 4;
export const quietShortSays = (s) => [s.hook, ...(s.points || []).map((p) => p.line), s.closing].map((x) => String(x || '').trim()).filter(Boolean);

export function quietShortMeta(script, brand = {}, musicLabel = '') {
  const says = quietShortSays(script);
  const tags = (brand.tags || []).slice(0, 3).map((t) => `#${String(t).replace(/[^a-zA-Z0-9]/g, '')}`).filter((t) => t.length > 1);
  const description = [says.slice(0, 3).join(' '), '', ...(script.sourceUrl ? [`The story of ${script.who}: ${script.sourceUrl}`] : []), `Follow ${brand.followName || brand.label || 'us'} for one quiet money story every day.`, tags.join(' '), ...(musicLabel ? [`🎵 ${musicLabel}`] : [])].join('\n').slice(0, 4500);
  return {
    title: String(script.thumbHeadline).slice(0, 95), description,
    tags: ['money habits', 'debt free', ...(script.who ? [script.who] : []), ...(brand.tags || [])].filter((t, i, a) => a.indexOf(t) === i).slice(0, 12),
    format: 'script', keyword: brand.keyword,
  };
}
