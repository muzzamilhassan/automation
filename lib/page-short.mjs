// The Money Page's own Shorts (docs/superpowers/specs/2026-12-29-money-page-template.md MP12, MP17). The finished ones come first. After them
// the AI writes one from a short note of facts that do not go out of date; the code refuses every number and name that is not in it. Pure.
import { findDup } from './dup-gate.mjs';
import { plain } from './word-pictures.mjs';
import { numbersIn } from './simple-plan.mjs';
import { PAGE_SHORTS } from './page-short-bank.mjs';

export const PAGE_SHORT_WORDS = Object.freeze({ min: 85, max: 165 });
/** Subjects with everything the writer may state as a fact: no rates, no limits, no dates. */
export const PAGE_NOTES = Object.freeze([
  ['paying yourself first', 'Many people pay bills first, then spend, then save what is left. Often nothing is left. A bank can move money to savings by itself on payday. A small amount is enough to start.'],
  ['the bill that comes once a year', 'Some bills come once or twice a year, like car insurance or gifts. They are known in advance. The yearly cost divided by twelve is what to put away each month.'],
  ['a second savings account', 'Many banks let you open more than one savings account and give each a name. Money with its own name is easier to leave alone. Check first that the account has no monthly fee.'],
  ['the minimum payment', 'The minimum payment on a credit card keeps the account in order. Most of a small payment can go to interest. Paying more than the minimum ends the debt sooner.'],
  ['two ways to pay off cards', 'One way is the card with the highest interest first: it costs least. The other way is the smallest balance first: the first card is gone sooner. Keep paying the minimum on all the others.'],
  ['asking for a lower bill', 'Phone and internet companies often have cheaper plans. They seldom tell old customers. A call or a chat costs nothing. Have the price of another company ready.'],
  ['subscriptions nobody uses', 'Small monthly payments are easy to forget. They stand on the bank statement. Look for the same amount every month. Cancel the ones you did not use last month.'],
  ['waiting one day before buying', 'Shops make buying fast. A wish often fades overnight. Leave the thing in the cart and look again tomorrow.'],
  ['what an emergency fund is for', 'It is money for things you did not plan: a repair, a doctor, a lost job. It is not for a sale or a holiday. Keep it where you can reach it, but not in your daily account.'],
  ['shopping with a full freezer', 'Look at what you have at home before you shop. Write a list. Buy only what is on it. Food that is thrown away was paid for.'],
  ['the raise that disappears', 'When pay goes up, spending often goes up too. Before the first bigger paycheck, send part of the raise to savings. You do not miss what you never saw.'],
  ['money talks with your partner', 'Pick a calm day, not the day of a big bill. Start with one question: what worries you most? Look at the numbers together. End with one small step.'],
  ['paying with cash for one week', 'Take out the money for one week of food and fun. When it is gone, the week is done. You can see it get smaller. That is harder to see with a card.'],
  ['the price per use', 'Divide the price by how often you will use it. A coat worn every day can be cheaper than a shirt worn once. Ask this before you buy.'],
  ['when buy now pay later adds up', 'Splitting a price makes it look small. Several plans at once are hard to follow. Write all of them down with their dates. Add them up before you start a new one.'],
].map(([topic, note]) => Object.freeze({ topic, note })));
export const PAGE_SHORT_TOPICS = Object.freeze(PAGE_NOTES.map((n) => n.topic));
export const pageShortTopic = (turn) => { const k = PAGE_SHORT_TOPICS.length; return PAGE_SHORT_TOPICS[((turn % k) + k) % k]; };
export const pageNoteFor = (topic) => PAGE_NOTES.find((n) => n.topic === topic)?.note || '';

const words = (s) => String(s || '').split(/\s+/).filter(Boolean);
const SELL = /\b(subscribe|follow (me|us|for)|like this video|this (video|channel)|guarantee\w*|get rich|crypto|stocks?|link in)\b/i;
const CLAIM = /\b(stud(y|ies)|research(ers)?|scientists?|according to|statistics?|experts? say|proven|survey)\b/i;
/** What is wrong with a Short, in plain words; empty = usable. note: the facts it may use (null = a finished, checked one). */
export function pageShortProblems(p, { recentTitles = [], note = null } = {}) {
  const out = []; const title = String(p?.title || '').trim(); const says = Array.isArray(p?.says) ? p.says : [];
  if (!title || !says.length || says.some((s) => !s)) return ['needs a title and sentences'];
  const n = words(title).length; if (n < 2 || n > 8 || title.length > 40) out.push('the title needs 2 to 8 words, at most 40 letters');
  const total = says.reduce((a, s) => a + words(s).length, 0); if (total < PAGE_SHORT_WORDS.min || total > PAGE_SHORT_WORDS.max) out.push(`${total} words (${PAGE_SHORT_WORDS.min} to ${PAGE_SHORT_WORDS.max} needed)`);
  if (says.some((s) => words(s).length > 20)) out.push('a sentence is longer than 20 words'); if (total / says.length > 12) out.push('the sentences are too long on average');
  if (!/\byou(r|rs|rself)?\b/i.test(says.join(' '))) out.push('never speaks to "you"'); if (!/\?["”]?$/.test(says.at(-1))) out.push('the last line is not a question');
  const dup = findDup(title, recentTitles); if (dup) out.push(`the title is already used ("${dup.slice(0, 50)}")`);
  if (note !== null) {
    // an example of its own is fine when it says so ("say your car insurance is $360"), but no rate and no year
    const nums = numbersIn(words(says.join(' '))); const known = numbersIn(words(note)).map((x) => x.n); const bad = nums.find((x) => (x.unit === '%' || x.year) && !known.includes(x.n)); if (bad) out.push(`a rate or year that is not in the facts (${bad.text})`);
    if (nums.some((x) => x.unit === '$') && !/\b(say|imagine|if|maybe)\b/i.test(says.join(' '))) out.push('an amount without "say", "imagine" or "if": it must be clear that it is an example');
    const ok = new Set([...words(note), 'I', "I'm", "I'd", 'OK', 'TV', 'Monday', 'Friday', 'Sunday', 'Saturday', 'December', 'January'].map(plain));
    const named = says.flatMap((l) => l.split(/[.!?…:]\s+/).flatMap((s) => words(s).slice(1))).find((w) => /^[^A-Za-z]*[A-Z]/.test(w) && !ok.has(plain(w).replace(/'s$/, ''))); if (named) out.push(`a name that is not in the facts (${named.slice(0, 20)})`);
    const all = [title, ...says].join(' '); if (SELL.test(all)) out.push('sells something or talks about the video'); if (CLAIM.test(all)) out.push('a claim that needs a source');
    if (/["“”#@*_<>[\]{}|\\]|https?:/i.test(says.join(' '))) out.push('a quotation, tag or link'); if (new Set(says.map((l) => l.toLowerCase())).size < says.length) out.push('repeats itself');
  }
  return out;
}
/** The next finished Short whose title the channel has not used and whose facts still hold (until). null = the AI writes. */
export const nextPageShort = ({ recentTitles = [], now = Date.now(), bank = PAGE_SHORTS } = {}) => bank.find((s) => (!s.until || now < Date.parse(s.until)) && (!s.from || now >= Date.parse(s.from)) && !findDup(s.title, recentTitles)) || null;

export function pageShortPrompt({ topic, note = pageNoteFor(topic), recentTitles = [] }) {
  return `You talk about everyday money like a calm friend who is good with it. One upright video of about 45 seconds, told by one woman.
Subject: ${topic}.
FACTS (the only facts you may state): ${note || 'none: give one small habit and state no number and no name.'}
The way it goes: 1. The first line is something the listener does or feels, in one short sentence. 2. Why it goes wrong, without blame. 3. One small change, with a simple example in dollars that starts with "Say". Do the sum out loud and get it right. 4. What it gives after some time. 5. A last line that is a real question to the listener.
The words: very easy, a twelve-year-old understands every one. Sentences of 3 to 12 words. Speak to "you". Never shame. Never promise. No quotations, studies, brands, rates or years. Never say "video" or "channel".
Finished ones, for the way of talking only. Never use their stories again:
${PAGE_SHORTS.slice(0, 3).map((x, i) => `${i + 1}. "${x.title}": ${x.says.join(' ')}`).join('\n')}
Length: 11 to 16 sentences, 95 to 140 words.
Title: 3 to 6 plain words, at most 38 letters. Not one of these: ${recentTitles.slice(0, 40).map((t) => String(t).split(/\s[-|]\s/)[0]).join('; ') || 'none yet'}.
Return ONLY valid JSON: {"title":"...","says":["one sentence","one sentence"]}`;
}
export function readPageShort(p) {
  const says = (Array.isArray(p?.says) ? p.says : []).flatMap((s) => String(s || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+(?=[A-Z$])/)).filter(Boolean);
  return { title: String(p?.title || '').replace(/["“”.!]+$/g, '').replace(/^["“]/, '').trim(), says };
}
/** The shape every Shorts step already carries, marked with its look. */
export function pageShortScript(p, source) {
  const l = p.says;
  return { look: 'page', hook: l[0], points: l.slice(1, -1).map((line) => ({ title: '', line })), closing: l.at(-1), thumbHeadline: p.title, ...(p.words ? { thumbWords: p.words } : {}), scenes: p.scenes || [], ...(p.sources?.length ? { sourceUrls: p.sources } : {}), source };
}
export const isPageShort = (s) => s?.look === 'page' && Array.isArray(s.points) && s.points.length >= 5;
export const pageShortSays = (s) => [s.hook, ...(s.points || []).map((p) => p.line), s.closing].map((x) => String(x || '').trim()).filter(Boolean);
export function pageShortMeta(script, brand = {}) {
  const says = pageShortSays(script); const tags = (brand.tags || []).slice(0, 3).map((t) => `#${String(t).replace(/[^a-zA-Z0-9]/g, '')}`).filter((t) => t.length > 1);
  return {
    title: String(script.thumbHeadline).slice(0, 95),
    description: [says.slice(0, 2).join(' '), '', says.at(-1), '', ...(script.sourceUrls || []).map((u) => `Source: ${u}`), 'The amounts are examples. General education, not financial advice.', `${brand.followName || brand.label || ''}: everyday money in plain words.`, tags.join(' ')].join('\n').slice(0, 4500),
    tags: ['money habits', 'budgeting', ...(brand.tags || [])].filter((t, i, a) => a.indexOf(t) === i).slice(0, 12), format: 'script', keyword: brand.keyword,
  };
}
