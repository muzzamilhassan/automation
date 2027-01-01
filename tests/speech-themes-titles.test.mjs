import test from 'node:test';
import assert from 'node:assert/strict';
import { dropCopied, lastTheme, SPEECH_FACTS, speechPack, speechPages, themeOf } from '../lib/speech-themes.mjs';
import { bankSpeech, hookFor, speechShortProblems, speechShortPrompt, speechShortTopic, SPEECH_HOOKS, SPEECH_TOPICS } from '../lib/speech-short.mjs';
import { patternTitle, realMinutes, titlePattern, titleProblems } from '../lib/speech-titles.mjs';
import { packagedTitle } from '../lib/doc-packaging.mjs';
import { moodOf, MOODS, searchesFor } from '../lib/speech-reel.mjs';
import { pickTopic, titlesInTurn } from '../lib/topic-pick.mjs';

test('DS17: the two real Shorts of 31 Dec and 1 Jan share a theme, and it is not taken again the next day', () => {
  assert.equal(lastTheme({ title: 'DISCIPLINE BEATS TALENT - Motivational Speech' }), 'discipline');
  assert.equal(lastTheme({ title: 'CHOOSE CONSISTENT GRIND - Motivational Speech' }), 'discipline');
  assert.equal(lastTheme(undefined), null);
  for (const t of SPEECH_TOPICS) assert.ok(themeOf(t), t);
  for (let d = 0; d < 60; d++) for (const a of ['discipline', 'quitting', 'restart']) assert.notEqual(themeOf(speechShortTopic(d, a)), a);
  assert.equal(speechShortTopic(4), SPEECH_TOPICS[4], 'nothing to avoid = as before');
  const spare = bankSpeech('x y z', { any: true, avoid: 'discipline', now: 0 });
  assert.notEqual(themeOf([spare.title, ...spare.lines].join(' ')), 'discipline');
});
test('DS17: research skips finds of that theme and refuses a topic that goes back to it', async () => {
  const hit = (id, title) => ({ id, title, rival: id, kind: 'short', views: 90000, usual: 1000, times: 90 });
  const wide = [hit('a', 'Motivation vs Discipline'), hit('b', 'Feeling behind in life speech'), hit('c', 'Starting over after failure speech'), hit('d', 'When you are lonely at night')];
  const asked = []; const answers = ['{"n":1,"topic":"You feel behind because your discipline and habits and excuses win","why":"x"}', '{"n":1,"topic":"You feel behind, but your own road is still open","why":"x"}'];
  const r = await pickTopic({ row: { label: 'X' }, kind: 'short', look: 'speech', wide, avoid: 'discipline', log: () => {}, ask: async (p) => { asked.push(p); return answers.shift(); } });
  assert.ok(!asked[0].includes('Motivation vs Discipline')); assert.match(asked[1], /about discipline too/); assert.equal(r.from.id, 'b');
});
test('DS18: three openings in turn, each in the writer\'s rules', () => {
  assert.equal(new Set([0, 1, 2].map((d) => hookFor(d)[0])).size, 3);
  for (const d of [0, 1, 2]) assert.ok(speechShortPrompt({ topic: SPEECH_TOPICS[0], turn: d }).includes(SPEECH_HOOKS[d][1]));
  const p = { title: 'Get Up Anyway', lines: ['Your alarm rings and you hide.', 'Your excuses sound so good at night in bed.', 'Your habits know you.', 'Your phone wins.', 'You put it off again.', 'Get up now.', 'Do the work.'] };
  assert.match(speechShortProblems(p, { avoid: 'discipline' }).join(), /again/); assert.ok(!speechShortProblems(p, { avoid: 'discipline', style: false }).join().includes('again'));
});
test('DS16: the facts come from fixed pages about the mind', async () => {
  for (const t of SPEECH_TOPICS) assert.equal(speechPages(t).length, 5);
  const asked = []; const text = 'Self-control is a part of motivation and resilience that people can train over 12 weeks. '.repeat(8);
  const fetchImpl = async (u) => { asked.push(u); const title = decodeURIComponent(u.split('titles=')[1]); return { ok: true, text: async () => JSON.stringify({ query: { pages: { 1: { title, extract: text } } } }) }; };
  const p = await speechPack()({ theme: 'wanting to quit. Speak to someone who is living it tonight', queries: ['vampire'], niches: [], fetchImpl, sleep: async () => {} });
  assert.equal(asked.length, 5); assert.ok(asked.every((u) => u.includes('titles=') && !u.includes('vampire'))); assert.ok(p.facts.length && p.facts.length <= SPEECH_FACTS);
});
test('DS16: a sentence read out of an encyclopedia is taken out, the coach\'s own words stay', () => {
  const facts = [{ text: 'Psychological resilience is the ability to cope mentally and emotionally with a crisis, or to return to pre-crisis status quickly.' }];
  const r = dropCopied({ title: 'T', intro: 'Get up.', chapters: [{ title: 'A', text: 'You hide. Psychological resilience is the ability to cope mentally and emotionally with a crisis. People who bend come back. Stand up.' }], outro: 'Go.' }, facts);
  assert.equal(r.chapters, undefined); assert.equal(r.script.chapters[0].text, 'You hide. People who bend come back. Stand up.'); assert.equal(r.dropped.length, 1); assert.equal(r.script.intro, 'Get up.');
  assert.deepEqual(dropCopied({ intro: 'a', chapters: [], outro: 'b' }).dropped, []);
});
test('DS19: title forms in turn, no names, no promises, the real number of minutes', async () => {
  const sat = Date.UTC(2027, 0, 2), wed = Date.UTC(2027, 0, 6), D = 864e5;
  assert.equal(new Set([sat, wed, sat + 7 * D, wed + 7 * D].map(titlePattern)).size, 4); assert.equal(titlePattern(sat), titlePattern(sat + 14 * D));
  assert.deepEqual(titleProblems('When You Are Ready To Start Again, This Will Find You', 'find'), []);
  assert.deepEqual(titleProblems('The 10 Minutes You Need Before You Quit', 'minutes'), []);
  for (const [t, p] of [['These 15 Minutes Will Put You Ahead Of 97% Of People', 'minutes'], ['Rewire Your Brain By Doing Hard Things Huberman', 'shift'], ['Get Rich By Doing Hard Things', 'shift'], ['Stop Waiting', 'find']]) assert.ok(titleProblems(t, p).length, t);
  assert.match(titleProblems('The 10 Minutes You Need Before You Quit', 'minutes', { recentTitles: ['THE 11 MINUTES YOU NEED BEFORE YOU QUIT - Motivational Speech'] }).join(), /used/);
  assert.equal(realMinutes('The 10 Minutes You Need Before You Quit', 520), 'The 9 Minutes You Need Before You Quit'); assert.equal(realMinutes('Get Up Anyway', 520), 'Get Up Anyway');
  const script = { intro: 'a', chapters: [], outro: 'b' };
  const t = await patternTitle({ script, pattern: 'find', ask: async () => '{"options":[{"title":"Bad","thumb":"x"},{"title":"When You Feel Left Behind, This Will Find You","thumb":"You Are Not Late"}]}' });
  assert.equal(t.thumb, 'You Are Not Late'); assert.equal(packagedTitle(t.title, null, { titleTail: 'Motivational Speech' }), 'WHEN YOU FEEL LEFT BEHIND, THIS WILL FIND YOU - Motivational Speech');
  assert.equal(await patternTitle({ script, pattern: 'find', ask: async () => { throw new Error('busy'); } }), null); assert.equal(await patternTitle({ script, pattern: 'command', ask: async () => 'x' }), null);
});
test('DS19: the switch is off unless the channel\'s row says so', () => {
  assert.equal(titlesInTurn('money-rulebook', { env: {} }), false); assert.equal(titlesInTurn('x', { env: { LONG_TITLES: 'patterns' } }), true);
});
test('DS20: a line without its own picture follows the mood; a line with one keeps it', () => {
  assert.equal(moodOf('and it hurts'), 'pain'); assert.equal(moodOf('so get up'), 'work'); assert.equal(moodOf('that is it'), null);
  const q = searchesFor(['you feel stuck', 'that is all', 'finish it', 'like this', 'the phone'].map((text) => ({ text, part: 0 })));
  assert.ok(MOODS.pain[1].includes(q[0]) && MOODS.pain[1].includes(q[1]), q.join('|')); assert.ok(MOODS.work[1].includes(q[2]) && MOODS.work[1].includes(q[3]), q.join('|')); assert.match(q[4], /phone/);
});
