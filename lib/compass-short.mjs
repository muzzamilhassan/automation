// The Shorts of Compass Drawings (docs/superpowers/specs/2026-12-29-compass-drawings-template.md CD13–CD16). The finished ones come first. After
// them the AI writes one from a short note of facts that do not go out of date; the code refuses every rate, year and name that is not in it.
import { findDup } from './dup-gate.mjs';
import { plain } from './word-pictures.mjs';
import { numbersIn } from './simple-plan.mjs';

/** 30 to 55 seconds at this voice's pace. */
export const COMPASS_SHORT_WORDS = Object.freeze({ min: 80, max: 130 });
/** The finished Shorts; [] while there are none. A bank that is there but broken is an error. */
export async function compassShortBank() {
  try { return (await import('./compass-short-bank.mjs')).COMPASS_SHORTS || []; } catch (e) { if (e?.code === 'ERR_MODULE_NOT_FOUND' && /compass-short-bank\.mjs/.test(String(e.message).split(' imported from ')[0])) return []; throw e; }
}
/** Subjects with everything the writer may state as a fact: arithmetic and plain truths, no names, no years, no forecast. */
export const COMPASS_NOTES = Object.freeze([
  ['why a fall of half needs a double', 'After a loss of 50%, a gain of 100% is needed to get back. $100 falls to $50. A gain of 50% on $50 is only $25, and that makes $75.'],
  ['the deeper the fall, the harder the way back', 'A loss of 10% needs a gain of about 11%. A loss of 20% needs 25%. A loss of 80% needs 400%. Small losses are much easier to win back than big ones.'],
  ['up 50% and down 50% is not zero', '$100 goes up 50% to $150. Then it falls 50% to $75. The same two percents do not cancel out, because the second one is taken from a bigger number.'],
  ['ten stocks or one', '$100 in one stock that falls by half leaves $50. $100 spread over ten stocks, and one of them falls by half, leaves $95. In a big crash most stocks fall together, so spreading does not remove every loss.'],
  ['a cheap price is not a cheap company', 'A stock that costs $5 is not cheaper than one that costs $500. The price of one share depends on how many shares there are. What counts is what the whole company costs and what it earns.'],
  ['growth on top of growth', '$100 that grows 10% makes $110. The next 10% is taken from $110 and makes $121. The extra $1 is growth on growth. It is small at first and large after many years.'],
  ['money you need soon', 'A stock can be down on the day you need the money. Then you must sell at a low price. Money for rent or a repair has no time to wait for a climb.'],
  ['a fall that already happened', 'A stock that fell by half can fall by half again: $100, $50, $25. A low price does not say that the fall is over.'],
  ['borrowed money takes the time away', 'You have $100 and borrow $100 more. You own $200 of stock. It falls by half. The stock is worth $100 and the lender wants $100 back. Nothing is left for you, even when the price climbs later.'],
  ['why red days feel bigger', 'Most people feel a loss more strongly than a gain of the same size. Looking at prices every day shows many more red days than looking once a year. A plan written on a calm day helps on a bad one.'],
  ['a small fee every year', 'A fee is taken every year, also in years with a loss. A fee of 1% on $100 is $1 in one year. It is also taken from the growth, so over many years it costs more than it looks.'],
  ['the price and the business', 'The price of a stock changes every day. The business behind it changes slowly. A falling price can mean trouble, or only a bad mood. The price alone does not say which.'],
].map(([topic, note]) => Object.freeze({ topic, note })));
export const COMPASS_SHORT_TOPICS = Object.freeze(COMPASS_NOTES.map((n) => n.topic));
export const compassShortTopic = (turn) => { const k = COMPASS_SHORT_TOPICS.length; return COMPASS_SHORT_TOPICS[((turn % k) + k) % k]; };
// a subject from the research has no note of its own; it gets the one that carries its idea
const NEAR = [[/index fund|diversif|portfolio|basket|spread/i, 'ten stocks or one'], [/\bfees?\b|low[- ]cost|expens/i, 'a small fee every year'], [/compound|long[- ]term|early|patien/i, 'growth on top of growth'], [/crash|fall|drop|loss|lose/i, 'why a fall of half needs a double'], [/cheap|price/i, 'a cheap price is not a cheap company'], [/debt|borrow|loan|margin/i, 'borrowed money takes the time away']];
export const compassNoteFor = (topic) => { const t = COMPASS_NOTES.some((n) => n.topic === topic) ? topic : NEAR.find(([re]) => re.test(topic || ''))?.[1]; return COMPASS_NOTES.find((n) => n.topic === t)?.note || ''; };

const words = (s) => String(s || '').split(/\s+/).filter(Boolean);
const SELL = /\b(subscribe|follow (me|us|for)|like this video|this (video|channel)|link in|guarantee\w*|get rich|risk[- ]free|can'?t lose|crypto\w*|bitcoin|(buy|sell|hold|own) (it )?(now|today|this stock|these stocks)|you (should|must|need to) (buy|sell|hold|invest)|will (soon )?(double|triple|soar|crash|go up|come back))\b/i;
// spreading or waiting never takes a loss away
const SAFE = /\b(avoids?|prevents?|stops?|removes?|protects? (you )?(from|against)|without|no|never) (any |a |all |every |the |big |large |real )*(loss(es)?|risk|crash(es)?)\b|\bnever (jump\w*|fall\w*|drop\w*|lose|loses|shrink\w*)\b|\b(always|only) (grows?|rises?|goes up|climbs?|wins?)\b|\b(keeps?|holds?) you (safe|steady|upright)\b/i;
const CLAIM = /\b(stud(y|ies)|research(ers)?|scientists?|according to|statistics?|experts? say|proven|survey|history shows|on average)\b/i;
/** What is wrong with a Short, in plain words; empty = usable. note: the facts it may use (null = a finished one, checked when it was written). */
export function compassShortProblems(p, { recentTitles = [], note = null } = {}) {
  const out = []; const title = String(p?.title || '').trim(); const says = Array.isArray(p?.says) ? p.says : []; if (!title || !says.length || says.some((s) => !s)) return ['needs a title and sentences'];
  if (title.length > 48) out.push('the title is longer than 48 letters'); // two lines on top (manim/compass/LIMITS.md)
  const dup = findDup(title, recentTitles); if (dup) out.push(`the title is already used ("${dup.slice(0, 50)}")`);
  if (note !== null) {
    const n = words(title).length; if (n < 2 || n > 9 || title.length > 44) out.push('the title needs 2 to 9 words, at most 44 letters');
    const total = says.reduce((a, s) => a + words(s).length, 0); if (total < COMPASS_SHORT_WORDS.min || total > COMPASS_SHORT_WORDS.max) out.push(`${total} words (${COMPASS_SHORT_WORDS.min} to ${COMPASS_SHORT_WORDS.max} needed)`);
    if (says.length < 7) out.push('needs at least 7 sentences'); if (says.some((s) => words(s).length > 20)) out.push('a sentence is longer than 20 words'); if (total / says.length > 12) out.push('the sentences are too long on average');
    if (words(says[0]).length > 12) out.push('the first sentence is longer than 12 words'); if (!/\byou(r|rs|rself)?\b/i.test(says.join(' '))) out.push('never speaks to "you"');
    const all = [title, ...says].join(' '); const nums = numbersIn(words(all)); const known = numbersIn(words(note)).map((x) => x.n);
    const bad = nums.find((x) => (x.unit === '%' || x.year) && !known.includes(x.n)); if (bad) out.push(`a rate or year that is not in the facts (${bad.text})`);
    const sum = nums.find((x) => x.unit === '$' && !known.includes(x.n)); if (sum && !/\b(say|imagine|if|maybe)\b/i.test(says.join(' '))) out.push(`an amount without "say", "imagine" or "if" (${sum.text}): it must be clear that it is an example`);
    const ok = new Set([...words(note), 'I', "I'm", "I'd", 'OK', 'Monday', 'Friday', 'Sunday'].map(plain));
    const named = says.flatMap((l) => l.split(/[.!?…:]\s+/).flatMap((s) => words(s).slice(1))).find((w) => /^[^A-Za-z]*[A-Z]/.test(w) && !ok.has(plain(w).replace(/'s$/, ''))); if (named) out.push(`a name that is not in the facts (${named.slice(0, 20)})`);
    if (SELL.test(all)) out.push('sells something, tells people what to do with a stock, or talks about the video'); if (CLAIM.test(all)) out.push('a claim that needs a source');
    if (SAFE.test(all)) out.push('says that a loss cannot happen');
    if (nums.filter((x) => x.unit === '$' || x.unit === '%').length < 4) out.push('needs one example with at least 4 spoken amounts ($100, then $50): without them there is nothing to draw');
    if (/["“”#@*_<>[\]{}|\\]|https?:/i.test(says.join(' '))) out.push('a quotation, tag or link'); if (new Set(says.map((l) => l.toLowerCase())).size < says.length) out.push('repeats itself');
  }
  return out;
}
/** The next finished Short whose title the channel has not used. null = the AI writes. */
export const nextCompassShort = ({ recentTitles = [], now = Date.now(), bank = [] } = {}) => bank.find((s) => (!s.until || now < Date.parse(s.until)) && (!s.from || now >= Date.parse(s.from)) && !findDup(s.title, recentTitles)) || null;

export function compassShortPrompt({ topic, note = compassNoteFor(topic), recentTitles = [], bank = [] }) {
  return `You explain one idea about investing like a calm friend who draws while he talks. One upright video of about 40 seconds, told by one man.
Subject: ${topic}.
FACTS (the only facts you may state): ${note || 'none: explain one simple idea about risk or patience and state no number and no name.'}
The way it goes: 1. The first line is a question or something that sounds impossible, at most 10 words. 2. One example with round amounts, done aloud in small steps that somebody can draw: one bar, one line or one pile that grows or shrinks. Take the numbers of the FACTS, or start with "Say". At least 4 amounts with $ or % are spoken, because they are what we draw. Every sum is right. 3. One plain lesson in one or two sentences. 4. A last line that leads back to the first one in other words, so the video can start again. No sentence comes twice.
The words: very easy, a twelve-year-old understands every one. Sentences of 3 to 12 words. Speak to "you". Never say what to buy, sell or hold. No forecast, no promise, never that something is safe or avoids a loss: a whole market can fall too. No quotations, studies, company names, people or years. Never say "video" or "channel".
${bank.length ? `Finished ones, for the way of talking only. Never use their stories again:\n${bank.slice(0, 3).map((x, i) => `${i + 1}. "${x.title}": ${x.says.join(' ')}`).join('\n')}\n` : ''}Length: 9 to 15 sentences, 85 to 120 words.
Title: 3 to 7 plain words, at most 40 letters. Not one of these: ${recentTitles.slice(0, 40).map((t) => String(t).split(/\s[-|]\s/)[0]).join('; ') || 'none yet'}.
Return ONLY valid JSON: {"title":"...","says":["one sentence","one sentence"]}`;
}
export function readCompassShort(p) {
  const says = (Array.isArray(p?.says) ? p.says : []).flatMap((s) => String(s || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+(?=[A-Z$])/)).filter(Boolean);
  return { title: String(p?.title || '').replace(/["“”.!]+$/g, '').replace(/^["“]/, '').trim(), says };
}
/** The shape every Shorts step already carries, marked with its look. */
export function compassShortScript(p, source) {
  const l = p.says; const thumb = p.thumb || (Array.isArray(p.words) ? p.words.join(' ') : p.words) || '';
  return { look: 'compass', hook: l[0], points: l.slice(1, -1).map((line) => ({ title: '', line })), closing: l.at(-1), thumbHeadline: p.title, ...(thumb ? { thumbText: thumb } : {}), scenes: p.scenes || [], ...(p.sources?.length ? { sourceUrls: p.sources } : {}), source };
}
export const isCompassShort = (s) => s?.look === 'compass' && Array.isArray(s.points) && s.points.length >= 4;
export const compassShortSays = (s) => [s.hook, ...(s.points || []).map((p) => p.line), s.closing].map((x) => String(x || '').trim()).filter(Boolean);
export function compassShortMeta(script, brand = {}, musicLabel = '') {
  const says = compassShortSays(script); const tags = (brand.tags || []).slice(0, 3).map((t) => `#${String(t).replace(/[^a-zA-Z0-9]/g, '')}`).filter((t) => t.length > 1);
  return {
    title: String(script.thumbHeadline).slice(0, 95),
    description: [says.slice(0, 2).join(' '), '', ...(script.sourceUrls || []).map((u) => `Source: ${typeof u === 'string' ? u : u?.url}`), 'Price lines are sketches. For learning, not financial advice.', `${brand.followName || brand.label || ''}: how investing really works, drawn step by step.`, ...(musicLabel ? [`🎵 ${musicLabel}`] : []), tags.join(' ')].join('\n').slice(0, 4500),
    tags: ['investing', 'stock market', ...(brand.tags || [])].filter((t, i, a) => a.indexOf(t) === i).slice(0, 12), format: 'script', keyword: brand.keyword,
  };
}
