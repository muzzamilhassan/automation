// Quiet Documentary Shorts (docs/superpowers/specs/2026-12-29-quiet-shorts.md QS1–QS8)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';
import { validateRegistryMeta } from '../studio/lib/template-registry.js';
import { QUIET, cleanSearch, hasQuietShorts, namesIn, quietGap, quietShortAss, quietShortCaptions, quietShots } from '../lib/quiet-plan.mjs';
import { QUIET_SHORTS, QUIET_SHORTS_UNTIL } from '../lib/quiet-short-bank.mjs';
import { QUIET_SHORT_PACE, QUIET_SHORT_TOPICS, isQuietShort, nextQuietShort, quietShortMeta, quietShortProblems, quietShortPrompt, quietShortSays, quietShortScript, quietShortTopic, readQuietShort } from '../lib/quiet-short.mjs';
import { isSpeechScript, shortSecondsRange } from '../lib/speech-short.mjs';
import { speechCaptions, speechTimeline } from '../lib/speech-reel.mjs';
import { ownShortsLook, ownSpeechShorts } from '../lib/speech-lane.mjs';
import { QUIET_BANK } from '../lib/quiet-bank.mjs';
import { findDup } from '../lib/dup-gate.mjs';
import { generateYouTubeScript, buildScriptMeta } from '../youtube-engine.mjs';

const T = REGISTRY_META['quiet-documentary'];
const says = (s) => s.lines.map((l) => l.split('|')[0].trim());

test('QS1: only this template makes quiet Shorts, and only when they are made fresh', () => {
  assert.deepEqual(validateRegistryMeta(T).errors || [], []);
  assert.deepEqual(Object.keys(REGISTRY_META).filter((k) => hasQuietShorts(REGISTRY_META[k])), ['quiet-documentary']);
  const o = { slug: 'x', templateId: 'quiet-documentary' };
  assert.equal(ownShortsLook({ ...o, shortsSource: 'generated' }), 'quiet');
  assert.equal(ownSpeechShorts({ ...o, shortsSource: 'generated' }), true);
  assert.equal(ownShortsLook({ ...o, shortsSource: 'clips' }), null);
  assert.equal(ownShortsLook({ ...o, templateId: 'dark-speech', shortsSource: 'generated' }), 'speech');
  assert.equal(ownShortsLook({ ...o, templateId: 'editorial-deck', shortsSource: 'generated' }), null);
  for (const f of ['lib/quiet-short.mjs', 'lib/quiet-short-bank.mjs']) assert.doesNotMatch(fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), /debt-free doctrine|debt-free-doctrine/i);
});

test('QS3: 33 finished Shorts, all within the rules, with a source or no real person', () => {
  assert.equal(QUIET_SHORTS.length, 33);
  const long = QUIET_BANK.map((q) => q.title);
  QUIET_SHORTS.forEach((s) => {
    const others = QUIET_SHORTS.filter((x) => x !== s).map((x) => x.title);
    assert.deepEqual(quietShortProblems(s, { facts: true, recentTitles: [...others, ...long] }), [], s.title);
    assert.equal(Boolean(s.who), Boolean(s.source), s.title);
    const names = namesIn(says(s));
    if (!s.who) assert.equal(names.size, 0, `${s.title} names somebody without a source`);
    s.lines.forEach((l) => { const f = l.split('|')[1]?.trim(); assert.equal(cleanSearch(f, names), f, `${s.title}: film "${f}"`); });
  });
});

test('QS3: the sums are exact', () => {
  const text = (t) => says(QUIET_SHORTS.find((s) => s.title === t)).join(' ');
  const payOff = (left, apr, pay) => { let m = 0; let paid = 0; while (left > 0) { left *= 1 + apr / 1200; const p = Math.min(pay, left); left -= p; paid += p; m += 1; } return { m, paid }; };
  const slow = payOff(5000, 22, 125); const fast = payOff(5000, 22, 200);
  assert.ok(slow.m > 72 && slow.paid > 9000 && slow.paid < 9500 && fast.m < 36 && Math.abs(fast.paid - 6750) < 10);
  assert.match(text('The Minimum Payment Trap'), /\$5,000.*22 percent.*\$125.*more than six years.*more than \$9,000.*\$200.*less than three years.*\$6,750.*\$75/);
  assert.match(text('The Car Nobody Asked About'), /\$18,000/); assert.equal((600 - 300) * 60, 18000);
  assert.match(text('One Number Before You Sign'), /\$28,800/); assert.equal(400 * 72, 28800);
  assert.match(text('The First Thousand'), /\$25 a week.*40 weeks.*\$1,000/); assert.equal(25 * 40, 1000);
  assert.match(text('The Bill You Forgot You Pay'), /\$15.*\$45.*\$540/); assert.equal(15 * 3 * 12, 540);
  assert.match(text('The Raise You Never Felt'), /\$100 is \$1,200/); assert.match(text('It Is Not The Coffee'), /Five dollars a day is about \$150/);
});

test('QS3: each once, in order; none after the end date', () => {
  assert.equal(nextQuietShort({ now: 0 }), QUIET_SHORTS[0]);
  assert.equal(nextQuietShort({ now: 0, recentTitles: [QUIET_SHORTS[0].title, 'Something Else Entirely'] }), QUIET_SHORTS[1]);
  assert.equal(nextQuietShort({ now: 0, recentTitles: QUIET_SHORTS.map((s) => s.title) }), null);
  assert.equal(nextQuietShort({ now: QUIET_SHORTS_UNTIL }), null);
  assert.equal(new Set(QUIET_SHORT_TOPICS.map((_, i) => quietShortTopic(i))).size, QUIET_SHORT_TOPICS.length);
});

const AI = { title: 'The Letter On The Table', lines: ['There is a letter on your kitchen table, and you know who sent it.', 'You moved it twice today.', 'First under the keys, and then under the fruit bowl.', 'It is still there, and it is louder every evening.', 'You are not lazy. You are afraid of one line on one page.', 'But you already know the worst of it, because you have been carrying it all week.', 'So make some tea, sit down, and open it slowly.', 'Read it once, and write the amount on the back.', 'Then put the kettle on again.', 'It is only paper now.'].map((say) => ({ say, film: 'envelope on table' })) };
test('QS4: the AI may state no fact and give no advice; the code refuses it', () => {
  assert.deepEqual(quietShortProblems(readQuietShort(AI)), []);
  const swap = (say) => readQuietShort({ ...AI, lines: [AI.lines[0], { say, film: 'nightclub party' }, ...AI.lines.slice(2)] });
  for (const [say, why] of [['You owe 300 dollars.', /number/], ['Your friend Warren opened it.', /name/], ['Studies show you will feel better.', /source/], ['You should buy shares with it.', /adviser/], ['Subscribe before you open it.', /channel/]]) assert.match(quietShortProblems(swap(say)).join('; '), why, say);
  assert.equal(swap('You moved it.').lines[1], 'You moved it.', 'a bad film search is left out');
  assert.match(quietShortProblems(readQuietShort({})).join(), /title/);
  assert.match(quietShortProblems(readQuietShort(AI), { recentTitles: ['The Letter On The Table'] }).join(), /already used/);
  assert.match(quietShortPrompt({ topic: 'x' }), /No numbers at all/);
});

test('QS1/QS5: the engine takes a finished one, and its shape, length rule and description are right', async () => {
  const page = { id: 'yt-debt-free-doctrine', ytSlug: 'debt-free-doctrine', ytBrand: { slug: 'debt-free-doctrine', label: 'Any Channel', tags: ['money'] } };
  const s = await generateYouTubeScript(page, quietShortTopic(3), { templateId: 'quiet-documentary', recentTitles: [] });
  assert.equal(s.source, 'quiet-bank'); assert.ok(isQuietShort(s)); assert.equal(isSpeechScript(s), false);
  assert.equal(quietShortSays(s).length, s.films.length);
  assert.deepEqual(shortSecondsRange(s), { min: 20, max: 60 });
  const m = buildScriptMeta(page, s, 'Song — Somebody');
  assert.equal(m.title, 'The Man In The Old Jacket');
  assert.match(m.description, /The story of Ronald Read: https:\/\/en\.wikipedia\.org/); assert.match(m.description, /Song/);
  assert.doesNotMatch(quietShortMeta(quietShortScript(QUIET_SHORTS[2], 'x'), {}).description, /story of/);
  assert.equal(findDup(m.title, ['The Janitor Nobody Noticed']), null);
});

test('QS2: every Short has film and cards in turn, no gap, a change every few seconds; captions only over film', () => {
  for (const b of QUIET_SHORTS) {
    const list = says(b);
    const durs = list.map((f, i) => { let s = 0.1; return { i, words: f.split(' ').map((w) => { const x = { w: w.replace(/[.,?]/g, ''), s, d: 0.28 }; s += 0.36; return x; }) }; });
    const { lines, totalMs } = speechTimeline(list.map((say) => ({ si: 0, say })), durs, { vertical: true, gap: (say, o) => (o.last ? 0 : quietGap(say, { next: o.next }) * 0.8) });
    const total = Math.round(totalMs / 1000 * 30) / 30;
    const names = namesIn(list);
    const shots = quietShots(lines, [{ key: 'short', title: b.title, says: list, no: 0 }], total, { choices: b.lines.map((l) => ({ film: l.split('|')[1].trim() })), pace: QUIET_SHORT_PACE });
    assert.equal(shots[0].f0, 0); assert.equal(shots.at(-1).f1, Math.round(total * 30));
    shots.forEach((s, i) => { if (i) assert.equal(s.f0, shots[i - 1].f1); assert.ok(s.to - s.from <= 8.5, `${b.title}: ${s.kind} stays ${(s.to - s.from).toFixed(1)}s`); if (s.search) for (const n of names) assert.ok(!s.search.split(' ').includes(n.split(' ').at(-1).toLowerCase()), 'QS6'); });
    assert.ok(total / shots.length < 4.6, `${b.title}: one picture every ${(total / shots.length).toFixed(1)}s`);
    assert.ok(shots.some((s) => s.search) && shots.some((s) => !s.search), b.title);
    const caps = quietShortCaptions(speechCaptions(lines, { maxChars: 24 }), shots);
    for (const c of caps) assert.ok(shots.some((s) => s.search && c.start < s.to && c.end > s.from), b.title);
    assert.ok(!caps.some((c) => { const s = shots.find((x) => x.from <= (c.start + c.end) / 2 && x.to > (c.start + c.end) / 2); return s && !s.search; }), `${b.title}: a caption on a card`);
  }
  assert.doesNotMatch(quietShortAss([{ text: 'a {\\b1}b', start: 0, end: 1 }], { total: 1, label: 'X' }), /\{\\b1\}/);
  assert.equal(QUIET.film, 6.4, 'QS8: the long video keeps its own pace');
});
