// The speech Short's words (docs/superpowers/specs/2026-12-27-dark-speech-template.md DS9): 6–12 short lines written
// from scratch, checked here. It says nothing that needs a source, so it may be published without the facts check:
// digits, quotations and named people are refused by the code, not left to the writer. Pure.
import { findDup } from './dup-gate.mjs';
import { SPEECH_BANK, BANK_UNTIL } from './speech-bank.mjs';
import { themeOf } from './speech-themes.mjs';

export const SPEECH_TAIL = 'Motivational Speech';
/** What the channel talks about. One a day, in turn; the writer finds the angle. */
export const SPEECH_TOPICS = Object.freeze([
  'doing the work when you are tired', 'nobody is coming to save you', 'wanting to quit when you are close', 'getting back up after life knocked you down',
  'talking about it instead of doing it', 'fighting the lazy voice in your own head', 'when nobody believes in you', 'discipline when motivation is gone',
  'the excuses that sound true', 'getting out of bed when you do not want to', 'when everything falls apart at once', 'nobody owes you anything, so earn it',
  'staying in the fight when you are worn out', 'feeling behind everyone your age', 'the hard thing you keep putting off', 'working in silence with nobody clapping',
  'your phone is stealing the life you want', 'turning pain into fuel', 'starting again when you think it is too late', 'going forward while you are scared',
  'finishing what you started', 'raising what you accept from yourself', 'trying one more time after another no', 'being alone with nobody to lean on',
  'letting go of anger at people who did you wrong', 'proving it to yourself and not to them', 'outlasting people with more talent', 'not wasting the day you were given',
]);
export function speechShortTopic(turn, avoid = null) {
  const k = SPEECH_TOPICS.length; const at = ((turn % k) + k) % k;
  // DS17: never yesterday's theme again; the next subject with another one is taken
  for (let i = 0; avoid && i < k; i++) if (themeOf(SPEECH_TOPICS[(at + i) % k]) !== avoid) return SPEECH_TOPICS[(at + i) % k];
  return SPEECH_TOPICS[at];
}
/** DS18: three ways to open, in turn. */
export const SPEECH_HOOKS = Object.freeze([
  ['hard truth', 'The first line says the hard truth they hide from everybody, straight to "you" ("You\'re not lazy. You\'re tired of pretending.").'],
  ['challenge', 'The first line is a direct challenge that stops them ("Stop waiting for Monday to save you.").'],
  ['the moment', 'The first line names the exact moment they are in right now, as they live it ("It\'s two in the morning, and you\'re still awake.").'],
]);
export const hookFor = (turn) => SPEECH_HOOKS[((turn % SPEECH_HOOKS.length) + SPEECH_HOOKS.length) % SPEECH_HOOKS.length];

/** The finished speech for this subject, or (any: true) the next unused one. null = the writer writes. */
export function bankSpeech(topic, { recentTitles = [], any = false, avoid = null, now = Date.now() } = {}) {
  if (now >= BANK_UNTIL) return null;
  const at = Math.max(0, SPEECH_TOPICS.indexOf(topic));
  if (!any && SPEECH_TOPICS[at] !== topic) return null;
  const list = any ? [...SPEECH_BANK.slice(at), ...SPEECH_BANK.slice(0, at)] : [SPEECH_BANK[at]];
  const free = list.filter((s) => !speechShortProblems(s, { recentTitles, bank: false }).length);
  return (avoid && free.find((s) => themeOf([s.title, ...s.lines].join(' ')) !== avoid)) || free[0] || null;
}

const words = (s) => String(s || '').split(/\s+/).filter(Boolean);
const key = (s) => String(s || '').toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
const NUMBER_WORDS = /\b(hundred|thousand|million|billion|percent|per cent)\b/i;
const FACT_TALK = /\b(stud(y|ies)|research(ers)?|scientists?|according to|statistics?|experts?|proven|psychologists?|doctors?|harvard|university)\b/i;
const BOOKISH = /\b(remember:|onward|embrace|permanence|expectations? of|surrender|whispers?|resilien\w*|inner (strength|peace|fire)|unleash|limitless|potential|discard|amidst|beacon|tapestry|testament|echo(es)?|chapter of your life|your truth|path to|power within)/i;
const HARM = /\b(kill|suicide|die for|hate them|revenge|destroy them|weak people|losers?)\b/i;

/** Everything a text published without the facts check may not hold (also used by lib/quiet-short.mjs). */
export function unsafeWords(title, lines) {
  const out = [];
  const all = [title, ...lines].join('\n');
  if (/\d/.test(all) || NUMBER_WORDS.test(all)) out.push('a number');
  if (/["“”«»]|(^|\s)['‘][A-Za-z]/m.test(all)) out.push('a quotation');
  if (/[#@*_<>[\]{}|\\]|https?:|www\./i.test(all)) out.push('a symbol, tag or link');
  if (FACT_TALK.test(all)) out.push('a claim that needs a source');
  if (HARM.test(all)) out.push('harsh or unsafe wording');
  if (/\b(subscribe|follow (me|us|for)|like this|this (video|channel))\b/i.test(all)) out.push('talks about the video or the channel');
  // a capital inside a sentence = a name or a place (I and God are the only words allowed one)
  const named = lines.flatMap((l) => l.split(/[.!?…:]\s+/).flatMap((s) => words(s).slice(1))).find((w) => /^[^A-Za-z]*[A-Z]/.test(w) && !/^[^A-Za-z]*(I|I['’](m|ll|ve|d)|God)\b/.test(w));
  if (named) out.push(`a name (${named.slice(0, 20)})`);
  return out;
}

/** What is wrong with a reply, in plain words; empty = usable. style: false = the rules that may never be broken only (the last try). */
export function speechShortProblems(p, { recentTitles = [], style = true, bank = true, avoid = null } = {}) {
  const out = [];
  const title = String(p?.title || '').trim();
  const lines = Array.isArray(p?.lines) ? p.lines.map((l) => String(l ?? '').trim()) : [];
  if (!title || !lines.length || lines.some((l) => !l)) return ['needs a title and lines'];
  const n = words(title).length;
  if (n < 2 || n > 6 || title.length > 38) out.push('the title needs 2 to 6 words');
  if (lines.length < 6 || lines.length > 12) out.push(`${lines.length} lines (6 to 12 needed)`);
  const total = lines.reduce((s, l) => s + words(l).length, 0);
  if (total < 28 || total > 85) out.push(`${total} words (28 to 85 needed)`);
  if (lines.some((l) => words(l).length > 16)) out.push('a line is longer than 16 words');
  const all = [title, ...lines].join('\n');
  out.push(...unsafeWords(title, lines));
  const book = all.match(BOOKISH);
  if (style && avoid && themeOf([title, ...lines].join(' ')) === avoid) out.push(`is about ${avoid} again, like the last one; stay on the subject given`);
  if (style && book) out.push(`sounds written, not spoken ("${book[0]}")`);
  if (!/\byou(r|rs|rself)?\b/i.test(lines.join(' '))) out.push('never speaks to "you"');
  // a list of same-sized lines reads like a machine: some land short, some run on
  const size = lines.map((l) => words(l).length);
  if (style && size.filter((k) => k >= 8).length < 1) out.push('every line is short: at least one line needs eight words or more');
  if (style && size.filter((k) => k <= 4).length < 1) out.push('no short lines: at least one line needs four words or fewer');
  const used = bank ? new Set(SPEECH_BANK.flatMap((s) => s.lines).filter((l) => words(l).length > 3).map(key)) : new Set();
  if (lines.filter((l) => used.has(key(l))).length > 1) out.push('copies an example');
  if (new Set(lines.map(key)).size < lines.length - 2) out.push('repeats itself');
  const dup = findDup(title, recentTitles);
  if (dup) out.push(`the title is already used ("${dup.slice(0, 50)}")`);
  return out;
}

export function speechShortPrompt({ topic, audience = '', recentTitles = [], turn = Math.floor(Date.now() / 86400000) }) {
  const at = Math.max(0, SPEECH_TOPICS.indexOf(topic));
  const examples = [7, 13, 21].map((k) => SPEECH_BANK[(at + k) % SPEECH_BANK.length]);
  return `You write very short, hard-hitting motivational speeches. A deep voice says them straight into the listener's face over dark black and white film, like a coach in the locker room. One speech today.
What it is about: ${topic}.${audience ? `\nWho is listening: ${audience}.` : ''}
How these speeches work:
- The first line hits at once. Today: ${hookFor(turn)[1]} The example shows the form only; write your own. No greeting, no warm-up.
- One idea only. Hit it, hit it again harder. Around the middle the speech turns: one clear new way to see it. Then something they can do right now.
- Stack it: start two or three lines in a row with the same words, then break the pattern with something short.
- Talk, don't write. Simple spoken English with short forms: you're, don't, it's, you got to, you're going to. Every line follows from the one before. If a coach would not say it out loud, change it.
- Everyday things only: the bed, the alarm, the phone, the floor, the door, the mirror. No big empty words (greatness, destiny, unstoppable, hustle, journey, unlock, warrior).
- Most lines have three to nine words. At least one runs longer, and at least one has four or fewer.
- The last line is a short, hard command.
Three finished speeches show the FORM and the way of talking. Never reuse their lines, subjects or pictures:
${examples.map((x, i) => `${i + 1}. "${x.title}": ${x.lines.join(' / ')}`).join('\n')}
Rules: 7 to 10 lines, 40 to 65 words in all, each line at most 15 words. No numbers, no quotations, no names of people or places, no studies or facts, no hashtags, no talk about a video or a channel. Hard on the excuse, never an insult to the person.
The title: 2 to 5 plain words. Mostly a command ("Do It Tired", "Finish What You Started"), sometimes the pain ("When You Want To Quit"). It must make sense by itself, and fit the speech. Not one of these used titles: ${recentTitles.slice(0, 30).map((t) => String(t).split(/\s[-|]\s/)[0]).join('; ') || 'none yet'}.
Before you answer, say every line to yourself: does it follow from the one before, and would a person say it out loud? Rewrite the ones that fail.
Return ONLY valid JSON: {"title":"...","lines":["...","..."]}`;
}

/** The writer's reply in the shape every Shorts step already carries. Empty point titles mark a speech. */
export function speechScript(p, source) {
  const lines = p.lines.map((l) => String(l).trim());
  return { hook: lines[0], points: lines.slice(1, -1).map((line) => ({ title: '', line })), closing: lines[lines.length - 1], thumbHeadline: String(p.title).trim().replace(/[.!]+$/, ''), source };
}
export const isSpeechScript = (s) => !['quiet', 'simple', 'urdu', 'page', 'compass'].includes(s?.look) && Array.isArray(s?.points) && s.points.length >= 4 && s.points.every((p) => p && p.title === '' && p.line);

/** DS10: how long a finished Short may be, in seconds. A speech is short on purpose; any other Short under 20 s is a broken render. */
export const shortSecondsRange = (script) => (isSpeechScript(script) ? { min: 10, max: 60 } : { min: 20, max: 60 });

/** DS8: "WHEN LIFE GETS HEAVY - Motivational Speech". */
export const speechTitle = (title) => `${String(title || '').trim().toUpperCase()} - ${SPEECH_TAIL}`;

export function speechMeta(script, brand = {}, musicLabel = '') {
  const tags = (brand.tags || []).slice(0, 3).map((t) => `#${String(t).replace(/[^a-zA-Z0-9]/g, '')}`).filter((t) => t.length > 1);
  const lines = [script.hook, ...script.points.map((p) => p.line), script.closing].filter(Boolean);
  const description = [lines.slice(0, 4).join(' '), '', `Follow ${brand.followName || brand.label || 'us'} for a new speech every day.`, tags.join(' '), ...(musicLabel ? [`🎵 ${musicLabel}`] : [])].join('\n').slice(0, 4900);
  return {
    title: speechTitle(script.thumbHeadline).slice(0, 95),
    description,
    tags: ['motivational speech', 'motivation', ...(brand.tags || []), 'self discipline', 'mindset'].filter((t, i, a) => a.indexOf(t) === i).slice(0, 12),
    format: 'script', keyword: brand.keyword,
  };
}

/** The long speech's subject: the same list, half a turn away from the day's Short. */
export function speechLongTheme(day) {
  return `${speechShortTopic(day + Math.floor(SPEECH_TOPICS.length / 2))}. Speak to someone who is living it tonight`;
}
/** The long title when the writer went over the word limit or used an old one: the first short, unused, checked choice. */
export function speechLongTitle(title, { maxWords = 6, packaging = null, recentTitles = [] } = {}) {
  const tidy = (t) => String(t || '').split(/[:|]|\s[-–—]\s/)[0].replace(/["“”.!]+/g, '').replace(/\s+/g, ' ').trim();
  const fits = (t) => { const n = words(t).length; return n >= 2 && n <= maxWords && t.length <= 42 && !/\d/.test(t); };
  const pool = [title, ...(packaging?.titles || []).filter((t) => t.ok).map((t) => t.text), ...(packaging?.thumbnails || []).map((t) => t.text)].map(tidy).filter(fits);
  return pool.find((t) => !findDup(t, recentTitles)) || pool[0] || words(tidy(title)).slice(0, maxWords).join(' ');
}
