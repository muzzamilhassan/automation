// The speech Short's words (docs/superpowers/specs/2026-12-27-dark-speech-template.md DS9): 10–16 short lines written
// from scratch, checked here. It says nothing that needs a source, so it may be published without the facts check:
// digits, quotations and named people are refused by the code, not left to the writer. Pure.
import { findDup } from './dup-gate.mjs';
import { SPEECH_BANK, BANK_UNTIL } from './speech-bank.mjs';

export const SPEECH_TAIL = 'Motivational Speech';
/** What the channel talks about. One a day, in turn; the writer finds the angle. */
export const SPEECH_TOPICS = Object.freeze([
  'what to do on the day everything feels heavy', 'letting people talk about you without answering', 'doing the work when nobody is watching', 'starting again after you failed',
  'your phone is stealing the life you say you want', 'staying calm when someone wants a reaction', 'keeping the promise you made to yourself', 'being alone without being lost',
  'the thought that keeps you awake at night', 'getting up when you do not feel like it', 'losing people you thought would stay', 'the quiet kind of strength',
  'why waiting to feel ready keeps you stuck', 'forgiving yourself for the wasted years', 'pain that is teaching you something', 'not quitting when it gets boring',
  'comparing your life with someone else’s', 'choosing what you give your attention to', 'when nobody believes in you', 'the hard conversation you keep avoiding',
  'fear that sounds like good sense', 'becoming someone you respect', 'the small habit that decides the day', 'carrying it without telling everyone',
  'walking away with your dignity', 'when life is not fair and you still have to act', 'the version of you that keeps making excuses', 'how you talk to yourself',
]);
export function speechShortTopic(turn) { const k = SPEECH_TOPICS.length; return SPEECH_TOPICS[((turn % k) + k) % k]; }

/** The finished speech for this subject, or (any: true) the next unused one. null = the writer writes. */
export function bankSpeech(topic, { recentTitles = [], any = false, now = Date.now() } = {}) {
  if (now >= BANK_UNTIL) return null;
  const at = Math.max(0, SPEECH_TOPICS.indexOf(topic));
  if (!any && SPEECH_TOPICS[at] !== topic) return null;
  const list = any ? [...SPEECH_BANK.slice(at), ...SPEECH_BANK.slice(0, at)] : [SPEECH_BANK[at]];
  return list.find((s) => !speechShortProblems(s, { recentTitles, bank: false }).length) || null;
}

const words = (s) => String(s || '').split(/\s+/).filter(Boolean);
const key = (s) => String(s || '').toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
const NUMBER_WORDS = /\b(hundred|thousand|million|billion|percent|per cent)\b/i;
const FACT_TALK = /\b(stud(y|ies)|research(ers)?|scientists?|according to|statistics?|experts?|proven|psychologists?|doctors?|harvard|university)\b/i;
const BOOKISH = /\b(remember:|onward|embrace|permanence|expectations? of|surrender|whispers?|resilien\w*|inner (strength|peace|fire)|unleash|limitless|potential|discard|amidst|beacon|tapestry|testament|echo(es)?|chapter of your life|your truth|path to|power within)/i;
const HARM = /\b(kill|suicide|die for|hate them|revenge|destroy them|weak people|losers?)\b/i;

/** What is wrong with a reply, in plain words; empty = usable. style: false = the rules that may never be broken only (the last try). */
export function speechShortProblems(p, { recentTitles = [], style = true, bank = true } = {}) {
  const out = [];
  const title = String(p?.title || '').trim();
  const lines = Array.isArray(p?.lines) ? p.lines.map((l) => String(l ?? '').trim()) : [];
  if (!title || !lines.length || lines.some((l) => !l)) return ['needs a title and lines'];
  const n = words(title).length;
  if (n < 2 || n > 6 || title.length > 38) out.push('the title needs 2 to 6 words');
  if (lines.length < 10 || lines.length > 16) out.push(`${lines.length} lines (10 to 16 needed)`);
  const total = lines.reduce((s, l) => s + words(l).length, 0);
  if (total < 55 || total > 112) out.push(`${total} words (55 to 112 needed)`);
  if (lines.some((l) => words(l).length > 16)) out.push('a line is longer than 16 words');
  const all = [title, ...lines].join('\n');
  if (/\d/.test(all) || NUMBER_WORDS.test(all)) out.push('a number');
  if (/["“”«»]|(^|\s)['‘][A-Za-z]/m.test(all)) out.push('a quotation');
  if (/[#@*_<>[\]{}|\\]|https?:|www\./i.test(all)) out.push('a symbol, tag or link');
  if (FACT_TALK.test(all)) out.push('a claim that needs a source');
  const book = all.match(BOOKISH);
  if (style && book) out.push(`sounds written, not spoken ("${book[0]}")`);
  if (HARM.test(all)) out.push('harsh or unsafe wording');
  if (/\b(subscribe|follow (me|us|for)|like this|this (video|channel))\b/i.test(all)) out.push('talks about the video or the channel');
  // a capital inside a sentence = a name or a place (I and God are the only words allowed one)
  const named = lines.flatMap((l) => l.split(/[.!?…:]\s+/).flatMap((s) => words(s).slice(1))).find((w) => /^[^A-Za-z]*[A-Z]/.test(w) && !/^[^A-Za-z]*(I|I['’](m|ll|ve|d)|God)\b/.test(w));
  if (named) out.push(`a name (${named.slice(0, 20)})`);
  if (!/\byou(r|rs|rself)?\b/i.test(lines.join(' '))) out.push('never speaks to "you"');
  // a list of same-sized lines reads like a machine: some land short, some run on
  const size = lines.map((l) => words(l).length);
  if (style && size.filter((k) => k >= 8).length < 2) out.push('every line is short: at least two lines need eight words or more');
  if (style && size.filter((k) => k <= 4).length < 2) out.push('no short lines: at least two lines need four words or fewer');
  const used = bank ? new Set(SPEECH_BANK.flatMap((s) => s.lines).filter((l) => words(l).length > 3).map(key)) : new Set();
  if (lines.filter((l) => used.has(key(l))).length > 1) out.push('copies an example');
  if (new Set(lines.map(key)).size < lines.length - 2) out.push('repeats itself');
  const dup = findDup(title, recentTitles);
  if (dup) out.push(`the title is already used ("${dup.slice(0, 50)}")`);
  return out;
}

export function speechShortPrompt({ topic, audience = '', recentTitles = [] }) {
  const at = Math.max(0, SPEECH_TOPICS.indexOf(topic));
  const examples = [7, 13, 21].map((k) => SPEECH_BANK[(at + k) % SPEECH_BANK.length]);
  return `You write very short motivational speeches. A deep, calm voice reads them slowly over dark black and white film. One speech today.
What it is about: ${topic}.${audience ? `\nWho is listening: ${audience}.` : ''}
How these speeches work:
- Open on the thing that hurts, said plainly to "you". No greeting, no question about whether they are ready.
- Say what everybody goes through, so the listener feels seen. Then turn: what is still in their hands. Then tell them to do it.
- Talk like a wise friend at night, in whole natural sentences. Read every line aloud in your head: if a person would not say it, change it. Never drop small words (write "the hum of the morning", not "morning hum"). Every line follows from the one before.
- Mix the lengths: most lines have three to eight words, but at least two run nine to fourteen words, and at least two have four or fewer. Repeat a sentence start two or three times on purpose, then break the pattern.
- Say things a tired person can picture: a room, a phone, a morning, a door. No big empty words (greatness, destiny, unstoppable, hustle, grind, journey, unlock, warrior).
- One line near the middle should be worth remembering for years: simple, true, and a little surprising.
- End on a quiet command of two to five words.
Three finished speeches show the FORM and the plain way of talking. Never reuse their lines, subjects or pictures:
${examples.map((x, i) => `${i + 1}. "${x.title}": ${x.lines.join(' / ')}`).join('\n')}
Rules: 10 to 16 lines, 60 to 90 words in all, each line at most 14 words, one sentence per line. No numbers, no quotations, no names of people or places, no studies or facts, no hashtags, no talk about a video or a channel. Kind to the listener: hard on the excuse, never on the person.
The title: 2 to 5 plain words that name the pain or the command, like a thing someone would type at night ("Learn To Be Alone", "When Nobody Believes In You"). It must make sense by itself, and fit the speech. Not one of these used titles: ${recentTitles.slice(0, 30).map((t) => String(t).split(/\s[-|]\s/)[0]).join('; ') || 'none yet'}.
Before you answer, say every line to yourself: does it follow from the one before, and would a person say it out loud? Rewrite the ones that fail.
Return ONLY valid JSON: {"title":"...","lines":["...","..."]}`;
}

/** The writer's reply in the shape every Shorts step already carries. Empty point titles mark a speech. */
export function speechScript(p, source) {
  const lines = p.lines.map((l) => String(l).trim());
  return { hook: lines[0], points: lines.slice(1, -1).map((line) => ({ title: '', line })), closing: lines[lines.length - 1], thumbHeadline: String(p.title).trim().replace(/[.!]+$/, ''), source };
}
export const isSpeechScript = (s) => Array.isArray(s?.points) && s.points.length >= 6 && s.points.every((p) => p && p.title === '' && p.line);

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
