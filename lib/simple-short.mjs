// The simple explainer's own Shorts (docs/superpowers/specs/2026-12-29-simple-explainer-template.md SE8, SE9). The finished ones come
// first. After them the AI writes one from a short note of checked facts; the code refuses every number and name that is not in it. Pure.
import { findDup } from './dup-gate.mjs';
import { plain } from './word-pictures.mjs';
import { numbersIn } from './simple-plan.mjs';
import { SIMPLE_SHORTS, SIMPLE_SHORTS_UNTIL } from '../channels/yt-bot/scripts/shorts.mjs';

export const SIMPLE_SHORT_WORDS = Object.freeze({ min: 110, max: 210 });
/** Subjects with everything the writer may state as a fact. General knowledge that does not go out of date, no prices, no dates. */
export const SIMPLE_NOTES = Object.freeze([
  ['what a data center is', 'It is a big building full of computers. AI apps run there, not on your phone. The computers get hot, so they need cooling. They need electricity day and night.'],
  ['why AI answers appear word by word', 'The AI makes the answer one small piece at a time. The app shows each piece as soon as it is ready. Waiting for the whole answer would feel slow.'],
  ['why a free AI app has limits', 'Every question makes real computers work, and that costs the company money. Free users cost money too. So free plans have limits, and paid plans have higher ones.'],
  ['why a clear question gives a better answer', 'The AI only knows what is in the chat. It cannot see your situation. Saying who it is for, what you want and how long it should be helps.'],
  ['why AI can sound right and be wrong', 'It chooses words that fit well together. Fitting well is not the same as being true. Names, dates and links are worth checking.'],
  ['what an open AI model is', 'Some companies let everybody download their model. You can run it on your own computer. Others keep it closed, and you rent it through an app.'],
  ['how a small AI learns from a big one', 'A big model is slow and expensive. It can write many example answers. A small model practises on them. The small one becomes cheaper and faster, but knows less.'],
  ['why AI pictures get hands wrong', 'The AI learned from pictures, not from bodies. In photos, hands are often small, half hidden or in many positions. So it learned them less well than faces. Newer models do it better.'],
  ['what an API is', 'It is a door that lets one program use another one. A shop app can ask an AI company for an answer through it. The shop pays for every use. You never see it.'],
  ['why companies build their own AI chips', 'Most companies buy their chips from others. A chip made for only one job can use less power. Making one takes years and a lot of money. So mostly very big companies do it.'],
  ['what happens to what you type', 'Your words travel to the company\'s computers. Some apps may use chats to improve their AI. Many have a setting to turn that off. Passwords and private papers do not belong in a chat.'],
  ['why AI is bad at counting letters', 'The AI does not see letters. It sees pieces of words, called tokens. A word can be one piece. So it has to guess what is inside.'],
  ['why AI speaks some languages better', 'It learned from text. There is far more English text on the internet than text in small languages. Less text means less practice. So answers there can be weaker.'],
  ['how AI turns speech into text', 'Sound is cut into tiny moments. The AI guesses which word fits the sound and the words before it. Noise and strong accents make it harder.'],
  ['what a prompt is', 'It is everything you write to the AI. The app often adds hidden instructions before it. Those tell the AI how to behave. Then your words follow.'],
  ['why old AI models are switched off', 'Every model needs computers to stay ready. Few people use the old ones. The same computers can run a newer model. So companies announce an end date.'],
].map(([topic, note]) => Object.freeze({ topic, note })));
export const SIMPLE_SHORT_TOPICS = Object.freeze(SIMPLE_NOTES.map((n) => n.topic));
export function simpleShortTopic(turn) { const k = SIMPLE_SHORT_TOPICS.length; return SIMPLE_SHORT_TOPICS[((turn % k) + k) % k]; }

const words = (s) => String(s || '').split(/\s+/).filter(Boolean);
const SELL = /\b(subscribe|follow (me|us|for)|like this video|this (video|channel)|guarantee\w*|get rich|invest\w*|stocks?)\b/i;
const CLAIM = /\b(stud(y|ies)|research(ers)?|scientists?|according to|statistics?|experts? say|proven|survey)\b/i;

/** What is wrong with a Short, in plain words; empty = usable. note: the facts it may use (null = a finished, checked one). */
export function simpleShortProblems(p, { recentTitles = [], note = null } = {}) {
  const out = []; const title = String(p?.title || '').trim(); const says = Array.isArray(p?.says) ? p.says : [];
  if (!title || !says.length || says.some((s) => !s)) return ['needs a title and sentences'];
  const n = words(title).length;
  if (n < 2 || n > 7 || title.length > 44) out.push('the title needs 2 to 7 words');
  const total = says.reduce((a, s) => a + words(s).length, 0);
  if (total < SIMPLE_SHORT_WORDS.min || total > SIMPLE_SHORT_WORDS.max) out.push(`${total} words (${SIMPLE_SHORT_WORDS.min} to ${SIMPLE_SHORT_WORDS.max} needed)`);
  if (says.some((s) => words(s).length > 20)) out.push('a sentence is longer than 20 words');
  if (total / says.length > 12) out.push('the sentences are too long on average');
  if (!/\byou(r|rs|rself)?\b/i.test(says.join(' '))) out.push('never speaks to "you"');
  const dup = findDup(title, recentTitles); if (dup) out.push(`the title is already used ("${dup.slice(0, 50)}")`);
  if (note !== null) {
    const all = [title, ...says].join(' ');
    // small counts of the story itself ("three rules", "ten messages") are fine; anything bigger must be in the note
    const known = numbersIn(words(note)).map((x) => x.n);
    const num = numbersIn(words(says.join(' '))).find((x) => (x.unit || x.n > 20) && !known.includes(x.n)); if (num) out.push(`a number that is not in the facts (${num.text})`);
    const ok = new Set([...words(note), 'AI', 'I', "I'm", 'TV', 'OK'].map(plain));
    const named = says.flatMap((l) => l.split(/[.!?…:]\s+/).flatMap((s) => words(s).slice(1))).find((w) => /^[^A-Za-z]*[A-Z]/.test(w) && !ok.has(plain(w).replace(/'s$/, ''))); if (named) out.push(`a name that is not in the facts (${named.slice(0, 20)})`);
    if (SELL.test(all)) out.push('sells something or talks about the video');
    if (CLAIM.test(all)) out.push('a claim that needs a source');
    if (/["“”#@*_<>[\]{}|\\]|https?:/i.test(says.join(' '))) out.push('a quotation, tag or link');
    if (new Set(says.map((l) => l.toLowerCase())).size < says.length) out.push('repeats itself');
  }
  return out;
}
/** The next finished Short whose title the channel has not used. null = the AI writes. */
export function nextSimpleShort({ recentTitles = [], now = Date.now() } = {}) {
  if (now >= SIMPLE_SHORTS_UNTIL) return null;
  return SIMPLE_SHORTS.find((s) => !findDup(s.title, recentTitles)) || null;
}
export const noteFor = (topic) => SIMPLE_NOTES.find((n) => n.topic === topic)?.note || '';

export function simpleShortPrompt({ topic, note = noteFor(topic), recentTitles = [] }) {
  const ex = SIMPLE_SHORTS.slice(0, 3);
  return `You explain AI to people who know nothing about computers. One upright video of about one minute, told by one friendly teacher.
Subject: ${topic}.
FACTS (the only facts you may state; add none of your own): ${note || 'none: explain the idea with a story and state no number and no name.'}
The way it goes: 1. a question everybody has had. 2. "Imagine…" or "Think of…": a story from daily life (a kitchen, a school, a taxi, a shop). 3. The same thing in AI. 4. What it means for you, with one or two easy rules. 5. One short last line that stays in the head.
The words: a ten-year-old understands every one. Sentences of 3 to 12 words. No hard words; if one is needed, say what it is in the next sentence. Speak to "you". Never say "video" or "channel". No quotations, no studies, no prices, no company names that are not in the FACTS.
Finished ones, for the way of talking only. Never use their stories again:
${ex.map((x, i) => `${i + 1}. "${x.title}": ${x.says.join(' ')}`).join('\n')}
Length: 16 to 22 sentences, 130 to 180 words.
Title: 3 to 6 plain words, best a question. Not one of these: ${recentTitles.slice(0, 40).map((t) => String(t).split(/\s[-|]\s/)[0]).join('; ') || 'none yet'}.
Return ONLY valid JSON: {"title":"...","says":["one sentence","one sentence"]}`;
}
export function readSimpleShort(p) {
  const says = (Array.isArray(p?.says) ? p.says : []).flatMap((s) => String(s || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+(?=[A-Z])/)).filter(Boolean);
  return { title: String(p?.title || '').replace(/["“”.!]+$/g, '').replace(/^["“]/, '').trim(), says, ...(Array.isArray(p?.scenes) ? { scenes: p.scenes } : {}) };
}
/** The shape every Shorts step already carries, marked with its look. */
export function simpleShortScript(p, source) {
  const l = p.says;
  return { look: 'simple', hook: l[0], points: l.slice(1, -1).map((line) => ({ title: '', line })), closing: l.at(-1), thumbHeadline: p.title, ...(p.thumb ? { thumbText: p.thumb } : {}), scenes: p.scenes || [], ...(p.source ? { sourceUrl: p.source } : {}), source };
}
export const isSimpleShort = (s) => s?.look === 'simple' && Array.isArray(s.points) && s.points.length >= 6;
export const simpleShortSays = (s) => [s.hook, ...(s.points || []).map((p) => p.line), s.closing].map((x) => String(x || '').trim()).filter(Boolean);

export function simpleShortMeta(script, brand = {}) {
  const says = simpleShortSays(script);
  const tags = (brand.tags || []).slice(0, 3).map((t) => `#${String(t).replace(/[^a-zA-Z0-9]/g, '')}`).filter((t) => t.length > 1);
  return {
    title: String(script.thumbHeadline).slice(0, 95),
    description: [says.slice(0, 3).join(' '), '', ...(script.sourceUrl ? [`Read more: ${script.sourceUrl}`] : []), `Follow ${brand.followName || brand.label || 'us'} for AI in easy words.`, tags.join(' ')].join('\n').slice(0, 4500),
    tags: ['ai explained', 'ai in simple words', ...(brand.tags || [])].filter((t, i, a) => a.indexOf(t) === i).slice(0, 12), format: 'script', keyword: brand.keyword,
  };
}
