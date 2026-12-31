// docs/superpowers/specs/2026-12-29-simple-explainer-template.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { googleNarration, groupParts, letters, matchWords } from '../lib/google-voice.mjs';
import { askScenes, chipsFor, coverAll, headOk, isSpoken, leadIn, numbersIn, planReport, readScenes, ruleScene, SIMPLE_ICONS, timeScenes, withHeads, writtenScenes } from '../lib/simple-plan.mjs';
import { SIMPLE_THUMBS, THUMB_TOOLS, headFor, thumbFor } from '../channels/yt-bot/thumbnails.mjs';
import { SIMPLE_SHORTS } from '../channels/yt-bot/scripts/shorts.mjs';
import { SIMPLE_NOTES, isSimpleShort, nextSimpleShort, readSimpleShort, simpleShortMeta, simpleShortProblems, simpleShortSays, simpleShortScript } from '../lib/simple-short.mjs';
import { measureEnglish } from '../lib/plain-english.mjs';

const speak = (says, si = 0, start = 0.5) => { let at = start; return says.map((say, i) => { const ws = say.split(/\s+/).map((w, k) => ({ w, t0: k * 380, t1: k * 380 + 340 })); const l = { si, say, i, startMs: Math.round(at * 1000), ms: ws.at(-1).t1, words: ws }; at += ws.at(-1).t1 / 1000 + 0.4; return l; }); };

const stillAt = (scenes) => scenes.filter((s) => planReport([s]).worst > 4.6).map((s) => [s.kind, s.toks.map((t) => t.w).join(' '), s.items.map((i) => i.t - s.from), s.chips.map((c) => c.label)]);

test('SE9: every finished Short passes the rules, and every picture shows only what is said over it', () => {
  assert.ok(SIMPLE_SHORTS.length >= 12);
  const wrong = [];
  const check = (f) => { try { f(); } catch (e) { wrong.push(e.message.split('\n')[0]); } };
  for (const s of SIMPLE_SHORTS) check(() => {
    assert.deepEqual(simpleShortProblems(s), [], s.title);
    const { scenes, bad } = readScenes({ scenes: s.scenes }, s.says, { maxSay: 8, trusted: true });
    assert.equal(bad, 0, `${s.title}: a scene is refused`);
    scenes.forEach((x, i) => check(() => { const raw = s.scenes[i]; assert.ok(x.head, `${s.title}, scene ${i + 1}: headline refused "${raw.head}"`); assert.equal(x.items.length, raw.items.length, `${s.title}, scene ${i + 1}: an item is refused`); raw.items.forEach((r, k) => { for (const f of ['sub', 'via', 'icon']) if (r[f]) assert.equal(x.items[k][f], r[f], `${s.title}, scene ${i + 1}: ${f} "${r[f]}"`); }); }));
    assert.equal(scenes[0].a, 0); assert.equal(scenes.at(-1).b, s.says.length - 1);
    for (let i = 1; i < scenes.length; i++) assert.equal(scenes[i].a, scenes[i - 1].b + 1, `${s.title}: a sentence without a picture`);
    assert.match(s.source, /^https:\/\//);
    const timed = timeScenes([{ key: 'short', title: s.title, says: s.says }], speak(s.says), [scenes], speak(s.says).at(-1).startMs / 1000 + s.says.at(-1).split(' ').length * 0.38 + 1.2);
    assert.ok(planReport(timed).worst <= 4.6, `${s.title}: still for ${planReport(timed).worst}s: ${JSON.stringify(stillAt(timed))}`);
  });
  assert.deepEqual(wrong, []);
});
test('SE7: the finished Shorts are easy English', () => { const low = []; for (const s of SIMPLE_SHORTS) { const m = measureEnglish(s.says.join(' '), { glossary: ['ai', 'token', 'tokens', 'chatbot', 'gpu', 'gpt', 'app', 'apps', 'context'] }); const known = m.coverage; if (!(known >= 0.93)) low.push(`${s.title}: ${known}`); } assert.deepEqual(low, []); });
test('SE9: used once each, then none after the end date', () => {
  assert.equal(nextSimpleShort({ now: 0 }).title, SIMPLE_SHORTS[0].title);
  assert.equal(nextSimpleShort({ now: 0, recentTitles: [SIMPLE_SHORTS[0].title] }).title, SIMPLE_SHORTS[1].title);
  assert.equal(nextSimpleShort({ now: Date.UTC(2027, 5, 1) }), null);
});
test('SE9: an AI Short with a number, a name or a sales line that is not in the note is refused', () => {
  const says = ['Why is the app slow for you today?', 'Think of a shop with one door.', ...Array.from({ length: 14 }, (_, i) => `The person number ${'abcdefghijklmn'[i]} waits for a while at the door.`), 'Then you go in.'];
  const p = { title: 'Why Is It Slow?', says }; const note = 'Every question makes real computers work.';
  assert.deepEqual(simpleShortProblems(p, { note }), []);
  const bad = (line) => simpleShortProblems({ ...p, says: [...says.slice(0, -1), line] }, { note }).join(' ');
  assert.match(bad('It costs $40 for you.'), /number/); assert.match(bad('Then you ask Nvidia for help.'), /name/); assert.match(bad('Now you should invest in it.'), /sells/); assert.match(bad('A study says you wait.'), /source/);
  for (const n of SIMPLE_NOTES) assert.ok(n.note.length > 80, n.topic);
});
test('the Short keeps its scenes on the way to the maker, and its text is whole', () => {
  const s = simpleShortScript(SIMPLE_SHORTS[1], 'simple-bank'); assert.ok(isSimpleShort(s)); assert.deepEqual(simpleShortSays(s), SIMPLE_SHORTS[1].says); assert.equal(s.scenes.length, SIMPLE_SHORTS[1].scenes.length);
  assert.ok(isSimpleShort(JSON.parse(JSON.stringify(s)))); assert.match(simpleShortMeta(s, { label: 'X', tags: ['a b'] }).description, /openai\.com/);
  assert.deepEqual(readSimpleShort({ title: '"Hi there."', says: ['One. Two.', ''] }), { title: 'Hi there', says: ['One.', 'Two.'] });
});
test('SE3: words and numbers that are not spoken are thrown away', () => {
  const says = ['You sent ten messages, but the AI read fifty-five pages.'];
  assert.ok(isSpoken('55 pages', says)); assert.ok(!isSpoken('60 pages', says)); assert.ok(!isSpoken('expensive', says)); assert.ok(!isSpoken('no pages', says));
  const r = readScenes({ scenes: [{ s: [1, 1], kind: 'big', head: 'x', items: [{ on: 'fifty-five', label: 'pages', value: '55' }, { on: 'ten', label: 'messages', value: '12' }] }] }, says);
  assert.equal(r.scenes[0].items.length, 1); assert.equal(r.scenes[0].items[0].value, '55');
  assert.equal(readScenes({ scenes: [{ s: [1, 1], kind: 'flow', items: [{ label: 'Rockets' }, { label: 'AI' }] }] }, says).bad, 1);
  assert.equal(headOk('Nvidia wins 90 times', says), ''); assert.equal(headOk('Ten *messages*', says), 'Ten *messages*');
});
test('numbers in words and digits', () => {
  const f = (s) => numbersIn(s.split(' ')).map((x) => x.text);
  assert.deepEqual(f('one hundred and seventy-five billion knobs'), ['175 billion']); assert.deepEqual(f('$2.5 billion and 30%'), ['$2.5 billion', '30%']); assert.deepEqual(f('forty dollars, five times'), ['$40', '5']); assert.deepEqual(f('one of them'), []); assert.deepEqual(f('two, three'), ['2', '3']);
});
test('SE4: without the AI the rules cover every sentence', async () => {
  const parts = [{ key: 'intro', title: 'The hidden meter', says: ['You press send.', 'Seventy-five words are about one hundred tokens.', 'Nobody told you.', 'The phone asks a big computer for help and the computer answers.'] }];
  const got = await askScenes(parts, { call: async () => { throw new Error('down'); } }); assert.deepEqual(got, [[]]);
  const cover = coverAll(parts[0].says, []); assert.equal(cover.reduce((n, s) => n + s.b - s.a + 1, 0), 4);
  const scenes = withHeads(timeScenes(parts, speak(parts[0].says), got, 14), parts);
  assert.equal(scenes[0].from, 0); assert.equal(scenes.at(-1).to, 14); assert.ok(scenes.every((s) => s.head && s.f1 > s.f0));
  for (const s of scenes) for (const i of s.items) { assert.ok(i.t >= s.from && i.t <= s.to); assert.ok(!i.icon || SIMPLE_ICONS.includes(i.icon)); }
  assert.ok(planReport(scenes).worst <= 4.5);
});
test('SE2: a part appears when its word is said, and a long still moment gets a card', () => {
  const says = ['The helper writes it down for you.', 'He thinks about the kitchen, the train and the library for a very long time today.']; const lines = speak(says);
  const [s] = timeScenes([{ key: 'a', title: 'T', says }], lines, [readScenes({ scenes: [{ s: [1, 2], kind: 'flow', head: 'The *helper*', items: [{ on: 'helper', label: 'Helper' }, { on: 'writes', label: 'Down' }] }] }, says).scenes], 12);
  assert.ok(Math.abs(s.items[1].t - (0.5 + 0.76 - 0.06)) < 0.02); assert.ok(s.chips.length >= 2); assert.deepEqual(chipsFor({ ...s, kind: 'say' }), []);
});
test('SE6: the letters of script and voice', () => {
  assert.equal(letters('$2.5'), 'twopointfivedollars'); assert.equal(letters('2025'), 'twentytwentyfive'); assert.equal(letters('1,000'), 'onethousand');
  const heard = [['It', 0], ['costs', 0.4], ['$40', 0.9], ['today', 1.8]].map(([word, start]) => ({ word, start, end: start + 0.35 }));
  const m = matchWords(['It', 'costs', 'forty', 'dollars', 'today.'], heard); assert.equal(m.wrong, 0); assert.equal(m.words[4].s, 1.8); assert.ok(m.words[3].s > m.words[2].s);
  assert.ok(matchWords('a completely different sentence was spoken'.split(' '), heard).wrong > 0.5);
});
const iconsOf = (o) => [...JSON.stringify(o).matchAll(/"(?:icon|logo)":"([^"]+)"/g)].map((m) => m[1]);
const haveIcon = (n) => THUMB_TOOLS.includes(n) ? fs.existsSync(`explainer/public/tools/${n}.svg`) : ['explainer/remotion/word-icons.json', 'explainer/remotion/simple/thumb-icons.json'].some((f) => JSON.parse(fs.readFileSync(f, 'utf8'))[n]);
test('SE10: every finished video has its own thumbnail diagram, with icons that exist and one coloured part in the headline', async () => {
  const { SIMPLE_LONG_BANK } = await import('../channels/yt-bot/scripts/long.mjs');
  for (const { title } of [...SIMPLE_LONG_BANK, ...SIMPLE_SHORTS]) { const x = SIMPLE_THUMBS[title]; assert.ok(x, title); assert.equal((x.head.match(/\*[^*]+\*|![^!]+!/g) || []).length, 1, title); assert.ok(x.head.length <= 34, x.head); for (const n of iconsOf(x)) assert.ok(haveIcon(n), `${title}: ${n}`); }
  assert.equal(new Set(Object.values(SIMPLE_THUMBS).map((x) => JSON.stringify(x))).size, SIMPLE_LONG_BANK.length + SIMPLE_SHORTS.length);
});
test('SE10: a new video gets a diagram from its own pictures, without people or animals; else the AI tools', () => {
  const flow = { kind: 'flow', items: [{ label: 'You', icon: 'user' }, { label: 'Big computers', icon: 'server' }, { label: 'Somebody paid', icon: 'cash', tone: 'red' }] };
  const x = thumbFor('Who Paid For This Price', [{ kind: 'say', items: [] }, flow]); assert.equal(x.kind, 'path'); assert.deepEqual(x.items.map((i) => i.icon), ['message-2', 'server', 'cash']); assert.equal(x.items[1].label, 'BIG\nCOMPUTERS'); assert.match(x.head, /!.*PRICE!/);
  assert.equal(thumbFor('The Hidden Price', [{ ...flow, items: ['Baker', 'Bread', 'Knife'].map((label, i) => ({ label, icon: ['bread', 'apple', 'coffee'][i] })) }]).plain, true, 'a story picture is not the topic');
  assert.equal(thumbFor('Which Chip Is Fast', [{ kind: 'versus', items: [{ label: 'Chip', icon: 'cpu', sub: 'fast' }, { label: 'Cook', icon: 'book', sub: 'slow' }] }]).kind, 'versus');
  assert.equal(thumbFor('Why Claude Is Slow Today').items[0].icon, 'claude'); assert.equal(thumbFor('Any Title', [{ kind: 'flow', items: [{ label: 'A very long label that never fits', icon: 'cpu' }] }]).items.length, 4);
  assert.equal(headFor('Tokens'), '*TOKENS*');
});

test('SE5: a long video is read in a few takes, never cutting a chapter', () => {
  const parts = [60, 190, 190, 185, 200, 190, 190, 60].map((n) => ({ says: [Array(n).fill('word').join(' ')] }));
  const g = groupParts(parts); assert.deepEqual(g.flat(), [0, 1, 2, 3, 4, 5, 6, 7]); assert.equal(g.length, 3); assert.equal(groupParts([parts[0]]).length, 1);
});

test('SE1/SE8/SE12: the template picks the maker, the Shorts look and the easy-words style; the others keep theirs', async () => {
  const { REGISTRY_META } = await import('../studio/lib/template-registry.data.js');
  const { ownShortsLook } = await import('../lib/speech-lane.mjs');
  const { resolveStyle, applyDocStyle } = await import('../lib/script-styles.mjs');
  const { isSpeechScript } = await import('../lib/speech-short.mjs');
  const { isQuietShort } = await import('../lib/quiet-short.mjs');
  assert.equal(ownShortsLook({ slug: 'x', shortsSource: 'generated', templateId: 'simple-explainer' }), 'simple');
  assert.equal(ownShortsLook({ slug: 'x', shortsSource: 'clips', templateId: 'simple-explainer' }), null);
  assert.equal(ownShortsLook({ slug: 'x', shortsSource: 'generated', templateId: 'quiet-documentary' }), 'quiet');
  const s = simpleShortScript(SIMPLE_SHORTS[0], 'simple-bank'); assert.ok(!isSpeechScript(s) && !isQuietShort(s));
  const style = resolveStyle(REGISTRY_META['simple-explainer'], { audience: 'curious adults' });
  assert.equal(style.plain_english.level, 'B1');
  const out = applyDocStyle('You write episodes for a US audience. episode title <=60 chars, curiosity gap. 2 sentence cold-open that sets stakes', style);
  assert.match(out, /ten-year-old/); assert.match(out, /What Happens When You Press Send/); assert.match(out, /50 to 80 words/); assert.doesNotMatch(out, /Never open the intro or a chapter with "Imagine"/);
});

test('SE7b: the script is written in two turns, a short part is asked for again', async () => {
  const { simpleWrite } = await import('../lib/simple-write.mjs'); const ch = (n) => ({ title: 'T', text: Array(n).fill('word').join(' ') }); const asked = [];
  const s = await simpleWrite('BASE', async (p, ok) => { asked.push(p); const second = p.includes('chapters 5, 6 and 7'); const short = asked.length === 2; const x = second ? { chapters: [ch(150), ch(150), ch(short ? 35 : 90)], outro: 'o' } : { title: 'A', intro: 'i', chapters: [1, 2, 3, 4].map(() => ch(160)) }; if (!ok(x)) throw new Error('refused'); return x; });
  assert.equal(asked.length, 3); assert.equal(s.chapters.length, 7); assert.equal(s.outro, 'o'); assert.equal(s.title, 'A');
});
test('SE7: hard sentences are made simple even without a warning', async () => {
  const { rewritePlainEnglish } = await import('../lib/plain-english-rewrite.mjs'); const { plainEnglishReport } = await import('../lib/plain-english.mjs'); let calls = 0;
  const script = { title: 'T', intro: 'You ask a question. It is a good day.', chapters: [{ title: 'A', text: 'The oven is hot. The bakery avoids infrastructure bottlenecks today. '.concat('You eat the bread and you are happy. '.repeat(30)) }], outro: 'Go home now.' };
  const report = plainEnglishReport(script, { level: 'B1' }); const run = (always) => rewritePlainEnglish({ script, mode: 'on', report, always, call: async () => { calls++; return '{}'; } });
  assert.deepEqual(report.warnings, []); await run(false); assert.equal(calls, 0); await run(true); assert.equal(calls, 1);
});
test('SE7c: the finished long videos are whole, easy and used once', async () => {
  const { SIMPLE_LONG_BANK } = await import('../channels/yt-bot/scripts/long.mjs'); const { finishedPackaging, finishedScript, nextFinished } = await import('../lib/quiet-bank.mjs');
  for (const b of SIMPLE_LONG_BANK) {
    const s = finishedScript(b).script; assert.equal(s.chapters.length, 7, b.title); assert.ok(b.title.length <= 60 && b.sources.length >= 3 && b.sources.every((u) => u.startsWith('https://')));
    for (const c of s.chapters) { const n = c.text.split(/\s+/).length; assert.ok(n >= 155 && n <= 195, `${b.title}, ${c.title}: ${n} words`); assert.ok(c.title.length <= 40); }
    const m = measureEnglish([s.intro, ...s.chapters.map((c) => c.text), s.outro].join(' '), { glossary: ['ai', 'token', 'tokens', 'data center'] }); assert.ok(m.coverage >= 0.97, `${b.title}: ${m.coverage}`); assert.ok(finishedPackaging(b).ok);
  }
  assert.equal(nextFinished([], SIMPLE_LONG_BANK).title, SIMPLE_LONG_BANK[0].title); assert.equal(nextFinished(SIMPLE_LONG_BANK.map((b) => `${b.title} | X`), SIMPLE_LONG_BANK), null);
});

test('SE3: a year, a month and separate number words are never added together', () => {
  const f = (s) => numbersIn(s.split(' ')).map((x) => x.text);
  assert.deepEqual(f('in December 2026 three models cost five times more'), ['2026', '3', '5']);
  assert.deepEqual(f('OpenAI, in December 2026. For three of its models, one slice out costs five times as much'), ['2026', '3', '5']);
  assert.deepEqual(f('between one hundred and two hundred pages'), ['100', '200']); assert.deepEqual(f('in nineteen ninety-five and twenty twenty-six'), ['1995', '2026']);
  assert.deepEqual(f('one million three models'), ['1 million', '3']); assert.deepEqual(f('one thousand two hundred'), ['1,200']); assert.deepEqual(f('two hundred and five pages, 2,026 pages'), ['205', '2,026']);
});
test('SE3: the rules draw no year, no day of a month and no number without its thing', async () => {
  const big = (...says) => { const s = ruleScene(says, 0, says.length - 1); return s.kind === 'big' ? s.items.map((x) => `${x.value} ${x.label}`.trim()) : []; };
  assert.deepEqual(big('So the price list is different here.', 'We looked at the prices of OpenAI, in December 2026.'), []);
  assert.deepEqual(big('It opened on December 15 in the city.'), []); assert.deepEqual(big('You sent only ten.'), []);
  assert.deepEqual(big('Add them all up, and he has read fifty-five pages.', 'You sent only ten.'), ['55 pages']);
});
test('SE4b: written scenes are used without the AI, and a fault in them is found', async () => {
  const says = ['You send ten messages.', 'The AI reads fifty-five pages.', 'That is a lot.'];
  const good = [{ s: [1, 2], kind: 'big', head: 'It *reads* more', items: [{ on: 'ten', label: 'messages', icon: 'message-2', value: '10' }, { on: 'fifty-five', label: 'pages', icon: 'file-text', value: '55' }] }, { s: [3, 3], kind: 'say', head: '', icon: 'eye', items: [] }];
  assert.deepEqual(writtenScenes(good, says).problems, []); assert.equal(writtenScenes(good, says).scenes.length, 2);
  const bad = (f) => { const c = JSON.parse(JSON.stringify(good)); f(c); return writtenScenes(c, says).problems.join('; '); };
  assert.match(bad((c) => c.pop()), /sentence 3/); assert.match(bad((c) => { c[0].s = [1, 1]; }), /./); assert.match(bad((c) => { c[1].s = [2, 3]; }), /sentence/);
  assert.match(bad((c) => { c[0].items[1].value = '56'; }), /56/); assert.match(bad((c) => { c[0].head = 'It reads 90 pages'; }), /90/); assert.match(bad((c) => { c[0].items[0].sub = 'very expensive'; }), /expensive/); assert.match(bad((c) => { c[1].icon = 'egg'; }), /egg/);
  let asked = 0; const parts = [{ key: 'a', title: 'A', says }, { key: 'b', title: 'B', says: ['You go home.'] }];
  const got = await askScenes(parts, { ready: [writtenScenes(good, says).scenes, null], call: async () => { asked++; return { scenes: [{ s: [1, 1], kind: 'say', icon: 'home' }] }; } });
  assert.equal(asked, 1); assert.equal(got[0].length, 2); assert.equal(got[1].length, 1);
});
test('SE4b: every finished long video brings its own pictures, each sentence covered, nothing still for long', async () => {
  const { SIMPLE_LONG_BANK, finishedScenes } = await import('../channels/yt-bot/scripts/long.mjs'); const { diagramSkeleton } = await import('../lib/diagram-plan.mjs'); const { finishedScript } = await import('../lib/quiet-bank.mjs');
  for (const b of SIMPLE_LONG_BANK) {
    const parts = diagramSkeleton(JSON.parse(JSON.stringify(finishedScript(b).script))).map((p) => ({ key: p.key, title: p.title, says: p.sentences }));
    const log = []; const ready = finishedScenes(parts, (m) => log.push(m)); assert.deepEqual(log, []); assert.equal(ready.length, 9); assert.ok(ready.every(Boolean), b.title);
    let at = 0.5; const lines = parts.flatMap((p, si) => { const l = speak(p.says, si, at); at = (l.at(-1).startMs + l.at(-1).ms) / 1000 + 1.3; return l; });
    const scenes = timeScenes(parts, lines, ready, at);
    assert.ok(planReport(scenes).worst <= 4.2, `${b.title}: ${planReport(scenes).worst}s: ${JSON.stringify(scenes.filter((s) => planReport([s]).worst > 4.2).map((s) => s.toks.map((t) => t.w).join(' ')))}`);
    for (const s of scenes) if (s.kind === 'flow') s.items.forEach((x, i) => assert.ok(!i || x.t >= s.items[i - 1].t, `${s.head}: ${x.label} comes too early`));
    for (let i = 2; i < scenes.length; i++) assert.ok(new Set(scenes.slice(i - 2, i + 1).map((s) => s.kind)).size > 1, `three times ${scenes[i].kind}: ${scenes[i].head}`);
    const other = parts.map((p, i) => (i === 3 ? { ...p, says: [...p.says.slice(0, -1), 'A new sentence.'] } : p)); assert.equal(finishedScenes(other)[3], null); assert.ok(finishedScenes(other)[2]);
  }
});
test('SE8b: no finished Short shows an empty card while whole sentences are spoken', () => {
  for (const s of SIMPLE_SHORTS) {
    const says = simpleShortSays(simpleShortScript(s, 'simple-bank')); const lines = speak(says, 0, 0.3); const at = (lines.at(-1).startMs + lines.at(-1).ms) / 1000;
    const part = { key: 'short', title: s.title, says }; const chosen = readScenes({ scenes: s.scenes }, says, { maxSay: 8, trusted: true }).scenes;
    const list = leadIn(part, lines, chosen, at + 1.5); const scenes = timeScenes([part], lines, [list], at + 1.5);
    assert.deepEqual(list.flatMap((c) => Array.from({ length: c.b - c.a + 1 }, (_, k) => c.a + k)), says.map((_, k) => k), `${s.title}: every sentence once, in order`);
    assert.equal(list.reduce((n, c) => n + c.items.length, 0), chosen.reduce((n, c) => n + c.items.length, 0), `${s.title}: nothing lost`);
    for (const x of scenes) {
      if (!x.items.length || ['meter', 'chat'].includes(x.kind)) continue;
      const first = Math.min(...x.items.map((i) => i.t)); if (first - x.from <= 1.6) continue;
      const named = lines.find((l) => first + 0.1 <= (l.startMs + l.ms) / 1000); // only the sentence that names it may still wait
      assert.ok(named.startMs / 1000 <= x.toks[0].t + 0.05, `${s.title}: "${x.head}" is empty for ${(first - x.from).toFixed(1)} s`);
    }
  }
});
