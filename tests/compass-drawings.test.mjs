// docs/superpowers/specs/2026-12-29-compass-drawings-template.md
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { COMPASS, COMPASS_AI_KINDS, COMPASS_KINDS, askCompass, compassFaults, compassJob, compassParts, compassPrompt, compassThumbWords, compassTimeline, compassWords, dryDurs, dryLines, eventsOf, finishedCompass, gainFor, percentFits, planCompass, readCompassScene } from '../lib/compass-plan.mjs';
import { lineWords } from '../lib/page-plan.mjs';
import { compassBank, compassOutro, compassWrite } from '../lib/compass-write.mjs';
import { COMPASS_NOTES, compassShortBank, compassShortMeta, compassShortProblems, compassShortPrompt, compassShortSays, compassShortScript, isCompassShort, nextCompassShort, readCompassShort } from '../lib/compass-short.mjs';
import { compassVoices, drawParts, renderCompassThumb, soundOk } from '../lib/compass-render.mjs';
import { finishedPackaging, finishedScript, nextFinished } from '../lib/quiet-bank.mjs';

const says = ['You have $100 in a stock.', 'It falls by half, and now you have $50.', 'You need a gain of 100% to get back.', 'In 1973 it went from $93 to $38, a fall of 59%.', 'Small falls are like rain.'];
const lines = dryLines(says); const sent = lineWords(lines); const ctx = { sent, says };
const read = (x, o = { trusted: true }) => readCompassScene(x, ctx, o); const bad = (x, o) => read(x, o).why.join(' | ');
const word = (i, k) => Math.round((sent[i][k].t - COMPASS.early) * 100) / 100;

test('CD5: a part appears at its spoken word; the cue names change as the renderer wants them', () => {
  const r = read({ s: [1, 3], kind: 'fall', hi: { n: 100, text: '$100', on: '$100' }, lo: { n: 50, text: '$50', on: 'half' }, pct: { text: '−50%', on: '2:falls' }, back: { text: '+100%', on: '100%' }, label: 'One bad fall' });
  assert.deepEqual(r.why, []); assert.deepEqual(r.scene.hi, { n: 100, text: '$100', t: word(0, 2) }); assert.equal(r.scene.lo.t, word(1, 3)); assert.equal(r.scene.pct.t, word(1, 1)); assert.equal(r.scene.back.t, word(2, 5));
  const w = read({ s: [1, 2], kind: 'words', a: 'You have $100', on: '1:', b: 'Now $50', onB: 'now', tone: 'red' }).scene; assert.equal(w.t, word(0, 0)); assert.equal(w.tB, word(1, 5)); assert.equal(w.a, 'You have $100'); assert.equal(w.b, 'Now $50');
  const y = readCompassScene({ s: [1, 1], kind: 'years', from: 1929, to: 1954, on: 'high', big: '25 years', bigOn: '25' }, { says: ['From the high of 1929 to 1954 it took 25 years.'], sent: lineWords(dryLines(['From the high of 1929 to 1954 it took 25 years.'])) }, { trusted: true });
  assert.deepEqual(y.why, []); assert.equal(y.scene.fromYear, 1929); assert.equal(y.scene.toYear, 1954); assert.ok(y.scene.bigT > y.scene.t);
  assert.deepEqual(eventsOf(r.scene), [r.scene.hi.t, r.scene.pct.t, r.scene.lo.t, r.scene.back.t]);
});
test('CD4: a cue that is not spoken, a number that is not said, a wrong percent, a wrong way back and a long text are refused', () => {
  assert.match(bad({ s: [1, 1], kind: 'words', a: 'A stock', on: 'rain' }), /not spoken there/); assert.match(bad({ s: [1, 1], kind: 'words', a: 'A stock' }), /not spoken there/);
  assert.match(bad({ s: [1, 1], kind: 'big', value: '$900', on: '$100' }), /never spoken/); assert.match(bad({ s: [1, 1], kind: 'big', value: '$5.5M', on: '$100' }), /never spoken/);
  const fall = (more) => ({ s: [4, 4], kind: 'fall', hi: { n: 93, text: '$93', on: '$93' }, lo: { n: 38, text: '$38', on: '$38' }, ...more });
  assert.equal(bad(fall({ pct: { text: '−59%', on: '59%' } })), ''); assert.match(bad(fall({ pct: { text: '−50%', on: '59%' } })), /59\.14%/); assert.match(bad(fall({ back: { text: '+59%', on: '59%' } })), /way back is 144\.74%/);
  assert.match(bad({ ...fall(), hi: { n: 95, text: '$93', on: '$93' } }), /is not 95/); assert.match(bad({ ...fall(), lo: { n: 93, text: '$93', on: '$93' } }), /is no fall/);
  assert.match(bad({ s: [1, 1], kind: 'path', shape: 'crash', marks: [{ text: 'A very long mark text', on: 'stock', at: 0.5 }] }), /longer than 18/);
  assert.match(bad({ s: [2, 3], kind: 'recover', points: [{ loss: 59, on: 'falls', gainOn: '100%' }] }), /never spoken/); assert.equal(bad({ s: [2, 3], kind: 'recover', points: [{ loss: 50, on: 'half', gainOn: '100%' }] }), '');
  assert.match(bad({ s: [9, 9], kind: 'words' }), /do not exist/); assert.match(bad({ s: [1, 1], kind: 'photo' }), /unknown kind/); assert.match(bad({ s: [1, 2], kind: 'share', parts: [{ text: 'Yours', pct: 50, on: 'you' }, { text: 'Theirs', pct: 40, on: 'half' }] }), /not 100/);
});
test('CD4: percents to the rounding they are shown with', () => {
  assert.ok(percentFits('−59%', 59.14)); assert.ok(!percentFits('−60%', 59.14)); assert.ok(percentFits('59.1%', 59.14)); assert.ok(!percentFits('59.2%', 59.14)); assert.ok(percentFits('over 800%', 829)); assert.ok(percentFits('800%+', 829)); assert.ok(!percentFits('over 800%', 780)); assert.ok(percentFits('half', 50.7)); assert.ok(!percentFits('half', 60)); assert.ok(percentFits('about 145%', 144.7)); assert.ok(!percentFits('a lot', 50));
  assert.equal(gainFor(50), 100); assert.equal(gainFor(20), 25); assert.equal(Math.round(gainFor(80)), 400);
});
test('CD6: a price path and a paper say what they are; a quote is what the voice reads, and never from the AI', () => {
  const p = { s: [1, 1], kind: 'path', shape: 'climb', marks: [{ text: '$100', on: '$100', at: 0.2 }] }; assert.equal(read(p).scene.note, 'a sketch, not the exact price'); assert.equal(read({ ...p, note: 'Source: letter for 2017' }).scene.note, 'Source: letter for 2017 · a sketch, not the exact price');
  assert.equal(read({ s: [5, 5], kind: 'paper', look: 'letter', title: 'Rain', on: 'rain' }).scene.note, 'a drawing');
  const q = { s: [5, 5], kind: 'quote', text: 'Small falls are like rain', by: 'Somebody, a letter', on: 'small', hot: 'like rain', hotOn: 'like' }; assert.equal(bad(q), ''); assert.match(bad({ ...q, text: 'Small falls are rain' }), /word for word/); assert.match(bad(q, {}), /finished script/);
  assert.ok(!COMPASS_AI_KINDS.includes('quote') && COMPASS_KINDS.includes('quote')); assert.match(bad({ s: [5, 5], kind: 'words', a: 'Buy this today', on: 'small' }, {}), /not spoken/);
});

const script = { title: 'The fall', intro: 'You have $100 in a stock. It falls by half.', chapters: [{ title: 'The number that fools almost everybody we know here', text: 'You need a gain of 100% to get back. Most people do not know this, because the fall and the climb look the same on a chart, and nobody told them about it at school. Why?' }], outro: 'This is for learning. What would you do?' };
test('CD3: parts are films of their own: whole pictures long, every sentence once, times from the start of the part', () => {
  const parts = compassParts(script); assert.deepEqual(parts.map((p) => [p.key, p.number, p.card]), [['intro', null, null], ['ch1', 1, 'The number that fools almost everybody'], ['outro', null, null]]);
  const time = compassTimeline(parts); assert.equal(time.lines.length, parts.flatMap((p) => p.says).length); assert.deepEqual(time.lines.map((l) => l.i), time.lines.map((_, i) => i));
  const plan = planCompass(parts, [], time.lines); assert.deepEqual(plan.problems, []); plan.parts.forEach((p, i) => { assert.ok(Math.abs(p.dur - time.parts[i].dur) < 0.001, `part ${i}`); assert.ok(Math.abs(p.dur * 30 - Math.round(p.dur * 30)) < 1e-6); });
  assert.ok(Math.abs(time.lines[2].startMs / 1000 - time.parts[1].at - COMPASS.leadTitle) < 0.002, 'the title card first'); assert.ok(Math.abs(time.parts.reduce((n, p) => n + p.dur, 0) - time.total) < 1e-6);
  parts.forEach((p, i) => { const own = plan.scenes.filter((s) => s.part === i); let next = 0; for (const s of own) { assert.equal(s.first, next); next = s.last + 1; } assert.equal(next, p.says.length); assert.equal(own[0].from, p.number ? COMPASS.card : 0); for (let k = 1; k < own.length; k++) assert.equal(own[k - 1].to, own[k].from); assert.ok(own.at(-1).to <= plan.parts[i].dur); for (const s of own) for (const t of eventsOf(s)) assert.ok(t >= (p.number ? 1.45 : 0) && t <= s.to); });
  const job = compassJob({ id: 'x', brand: "INVESTOR'S COMPASS", fonts: { bold: 'b', text: 't' }, out: 'o', parts, plan }); assert.equal(job.parts[1].number, 1); assert.equal(job.parts[0].title, null); assert.deepEqual([job.fps, job.width, job.height], [30, 1920, 1080]);
  for (const s of job.parts.flatMap((p) => p.scenes)) for (const k of ['first', 'last', 'part', 'wait']) assert.ok(!(k in s), k);
});
test('CD11: a refused or missing scene is drawn by the rules, out of the words themselves', () => {
  const parts = compassParts(script); const time = compassTimeline(parts); const r = planCompass(parts, [[{ s: [1, 1], kind: 'big', value: '$900', on: 'you' }, { s: [2, 2], kind: 'words', a: 'It falls by half', on: 'falls' }], [{ s: [5, 9], kind: 'words' }, null], null], time.lines);
  assert.ok(r.problems.length >= 2); assert.ok(r.scenes.every((s) => ['words', 'big', 'list'].includes(s.kind))); assert.ok(r.scenes.some((s) => s.kind === 'list')); assert.ok(!compassFaults(r.scenes).some((x) => /empty/.test(x)));
  assert.ok(planCompass(parts, [], time.lines, { trusted: true }).problems.every((x) => /no scene/.test(x)), 'a finished script must have all its scenes');
});
test('CD5: a scene that starts empty waits, a late start and a still drawing are reported', () => {
  const p = [{ key: 'intro', title: 'x', says: ['Here is a stock.', 'Every single year the long letter from the company said the price was $720.', 'Fine.'] }]; const l = compassTimeline(p).lines;
  const r = planCompass(p, [[{ s: [1, 1], kind: 'words', a: 'A stock', on: 'here' }, { s: [2, 3], kind: 'big', value: '$720', on: '$720' }]], l, { trusted: true }); assert.deepEqual(r.problems, []); assert.equal(r.scenes[0].to, r.scenes[1].from); assert.ok(Math.abs(eventsOf(r.scenes[1])[0] - r.scenes[1].from - 0.15) < 0.02);
  assert.match(compassFaults(r.scenes).join('|'), /starts empty for/); assert.match(compassFaults(r.scenes).join('|'), /nothing changes for/);
});
test('CD11: a silent AI holds nobody up, and the prompt asks for the fields the reader knows', async () => {
  const parts = compassParts(script); assert.deepEqual(await askCompass(parts, { call: async () => { throw new Error('down'); } }), [[], [], []]); let n = 0; const got = await askCompass(parts, { call: async () => { n++; return { scenes: [{ s: [1, 1], kind: 'words' }, null] }; } }); assert.equal(n, 3); assert.equal(got[0].length, 1);
  const p = compassPrompt(parts[1], { index: 1, total: 3 }); for (const k of COMPASS_AI_KINDS.filter((x) => x !== 'falls')) assert.match(p, new RegExp(`"${k}"`)); for (const k of ['quote', 'paper', 'talk']) assert.ok(!p.includes(`"${k}"`));
});
test('CD11: a finished script is known by its sentences', () => {
  const parts = compassParts(script); const bank = [{ title: 'other', intro: 'No.', chapters: [], outro: '' }, { ...script, scenes: { intro: [{ s: [1, 2], kind: 'words' }] } }]; assert.equal(finishedCompass(parts, bank)[0].length, 1); assert.deepEqual(finishedCompass(parts, bank)[1], []); assert.equal(finishedCompass(parts, [bank[0]]), null); assert.equal(finishedCompass(parts, [script]), null);
});
test('CD11, CD12: every finished long script, as far as they are written', async (t) => {
  const wrong = []; for (const b of await compassBank()) {
    const parts = compassParts(b); const ready = finishedCompass(parts, [b]); if (!ready) { t.diagnostic(`no scenes yet: ${b.title}`); continue; } const r = planCompass(parts, ready, compassTimeline(parts).lines, { trusted: true }); wrong.push(...r.problems.map((x) => `${b.title}: ${x}`));
    assert.equal(b.chapters.length, 6, b.title); assert.match(b.outro + ready.at(-1).map((x) => x.note || '').join(' '), /not financial advice/i); /* said, or on screen as in the film the owner approved */ assert.equal(finishedScript(b).factCheck.status, 'passed'); assert.ok(finishedPackaging(b)); assert.ok(nextFinished([], [b]));
  }
  assert.deepEqual(wrong, []);
});
test('CD12: the AI writes in two turns, a short part is asked for again, and the end says what it is', async () => {
  const asked = []; const c = (n, k) => Array.from({ length: n }, (_, i) => ({ title: `T${i}`, text: Array(k).fill('word').join(' ') }));
  const s = await compassWrite('P', async (p, ok) => { asked.push(p); const first = /ONLY the title/.test(p); const r = first ? { title: 'T', intro: 'I', chapters: c(3, asked.length === 1 ? 40 : 120) } : { chapters: c(3, 120), outro: 'It had time. How far could you fall?' }; if (!ok(r)) throw new Error('short'); return r; });
  assert.equal(asked.length, 3); assert.equal(s.chapters.length, 6); assert.equal(s.outro, 'It had time. This is for learning, not financial advice. How far could you fall?'); assert.match(compassOutro('The end.'), /not financial advice\. What would you do\?$/); assert.equal(compassOutro('Not financial advice. Why?'), 'Not financial advice. Why?');
});
test('CD7: Brian twice, then the voice of the channel itself; CD8: the sound limits', () => {
  const v = compassVoices({ voice: 'bm_george' }); assert.deepEqual(v[0], v[1]); assert.equal(v[0][3], 'en-US-BrianMultilingualNeural'); assert.equal(v[0][5], '0.98'); assert.equal(v[2][3], 'bm_george'); assert.equal(compassVoices({ voiceProfile: { engine: 'kokoro', voice: 'am_onyx', speed: 1.1 } })[2][3], 'am_onyx');
  assert.ok(soundOk({ lufs: -15, peak: -1.5 })); assert.ok(!soundOk({ lufs: -13, peak: -2 })); assert.ok(!soundOk({ lufs: -15, peak: -0.9 })); assert.ok(!soundOk({ lufs: NaN, peak: -3 }));
});
test('CD9: a part that fails once is drawn again, one that fails twice stops the run', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'compass-test-')); const stub = path.join(dir, 'stub.mjs'); const log = [];
  // stands in for film.py: "bad" always fails, "shaky" fails the first time; none leaves a film
  fs.writeFileSync(stub, "import fs from 'node:fs'; const [,, job, key] = process.argv; const j = JSON.parse(fs.readFileSync(job)); fs.appendFileSync(j.out + '/calls.txt', key + ' ' + process.cwd() + '\\n'); console.log('LATE ' + key); if (key === 'bad') { console.error('no such drawing'); process.exit(2); }");
  try {
    const job = (keys) => ({ out: path.join(dir, 'out'), parts: keys.map((key) => ({ key, dur: 1, scenes: [] })) }); const o = { python: process.execPath, script: stub, atOnce: 1, log: (m) => log.push(m) };
    await assert.rejects(drawParts(job(['bad', 'never']), dir, o), /part bad could not be drawn, nothing is made: exit 2: .*no such drawing/); const calls = fs.readFileSync(path.join(dir, 'out', 'calls.txt'), 'utf8').trim().split('\n'); assert.equal(calls.length, 2); assert.match(calls[0], /compass-media.bad/); assert.ok(log.some((x) => /once more/.test(x)) && log.some((x) => /LATE bad/.test(x)));
    await assert.rejects(drawParts(job(['empty']), dir, o), /left no film/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

const short = { title: 'Half Down Is Not Half Up', thumb: 'Down half', words: ['Down', 'half'], sources: ['https://example.org/a'], scenes: [], says: ['Down 50%, then up 50%.', 'Are you back where you started?', 'Say you have $100.', 'It falls by half, and now you have $50.', 'Now it climbs 50% again.', 'But 50% of $50 is only $25.', 'So you stand at $75, and not at $100.', 'To get back, you have to double your money.', 'That is a gain of 100%.', 'The fall takes a part of a big number.', 'The climb adds a part of a small one.', 'So a small loss is easy to win back, and a big loss is very hard.', 'Remember that the next time it goes down 50%.'] };
const note = COMPASS_NOTES[0].note;
test('CD16: an AI Short with a rate, a year, a name, an unmarked amount or advice is refused', () => {
  assert.deepEqual(compassShortProblems(short, { note }), []); const bads = (l, o = {}) => compassShortProblems({ ...short, says: [short.says[0], l, ...short.says.slice(2)], ...o }, { note }).join(' ');
  assert.match(bads('It grows 7% every year.'), /rate or year/); assert.match(bads('It was like that in 1987.'), /rate or year/); assert.match(bads('Then you call Berkshire about it.'), /name/); assert.match(bads('You should buy it.'), /sells/); assert.match(bads('A study says so.'), /source/);
  assert.match(compassShortProblems({ ...short, says: short.says.map((s) => s.replace('Say you have $100', 'You put in $7,000')) }, { note }).join(' '), /\$7,000/); assert.match(compassShortProblems(short, { note, recentTitles: [short.title] }).join(' '), /already used/); assert.deepEqual(compassShortProblems({}), ['needs a title and sentences']);
  for (const n of COMPASS_NOTES) assert.ok(!/\b(19|20)\d\d\b/.test(n.note), n.topic); assert.match(compassShortPrompt({ topic: COMPASS_NOTES[0].topic, bank: [short] }), /Half Down Is Not Half Up/);
  assert.deepEqual(readCompassShort({ title: '"Hi there."', says: ['One. Two.', ''] }), { title: 'Hi there', says: ['One.', 'Two.'] });
});
test('CD16: a finished Short is used once; its script keeps look, scenes and thumbnail; its text says what it is', () => {
  assert.equal(nextCompassShort({ bank: [short], recentTitles: [] }), short); assert.equal(nextCompassShort({ bank: [short], recentTitles: [short.title] }), null); assert.equal(nextCompassShort(), null);
  const s = JSON.parse(JSON.stringify(compassShortScript(short, 'compass-bank'))); assert.ok(isCompassShort(s)); assert.deepEqual(compassShortSays(s), short.says); assert.equal(s.thumbText, 'Down half');
  const m = compassShortMeta(s, { label: 'X', tags: ['a b'] }, 'Song — credit'); assert.equal(m.title, short.title); assert.match(m.description, /example\.org[\s\S]*not financial advice[\s\S]*Song — credit/);
});
test('CD14, CD15: the job of a Short is upright, has its title and every spoken word with its time, and no title card', () => {
  const parts = [{ key: 'short', title: short.title, says: short.says, number: null, card: null }]; const time = compassTimeline(parts, dryDurs(short.says), { tall: true }); assert.ok(time.total >= COMPASS.shortMin && time.total <= COMPASS.shortMax, `${time.total} s`); const plan = planCompass(parts, [], time.lines, { tall: true }); const words = compassWords(time.lines);
  const job = compassJob({ id: 's', brand: 'X', fonts: {}, out: 'o', parts, plan, tall: true, title: short.title, words }); assert.deepEqual([job.tall, job.width, job.height, job.title], [true, 1080, 1920, short.title]); assert.equal(job.parts[0].title, null); assert.equal(job.words.length, short.says.join(' ').split(' ').length); assert.ok(job.words.every((w, i) => w.t1 > w.t0 && (!i || w.t0 >= job.words[i - 1].t0) && w.t1 <= time.total)); assert.ok(job.words[0].t0 <= 0.5);
});
test('CD13, CD16: every finished Short, as far as they are written', async () => {
  const wrong = []; for (const b of await compassShortBank()) { const parts = [{ key: 'short', title: b.title, says: b.says }]; const time = compassTimeline(parts, dryDurs(b.says), { tall: true }); const r = planCompass(parts, [b.scenes], time.lines, { trusted: true, tall: true }); if (time.total < COMPASS.shortMin - 2 || time.total > COMPASS.shortMax + 2) wrong.push(`${b.title}: about ${time.total.toFixed(1)} s`); wrong.push(...r.problems.map((x) => `${b.title}: ${x}`), ...compassShortProblems(b).map((x) => `${b.title}: ${x}`)); }
  assert.deepEqual(wrong, []);
});
test('CD1, CD10, CD13: the template picks the maker, the Shorts look, the style and Manim; the others keep theirs', async () => {
  const { REGISTRY_META } = await import('../studio/lib/template-registry.data.js'); const { ownShortsLook, needsLocalVoice, needsManim } = await import('../lib/speech-lane.mjs'); const { docPresentation } = await import('../lib/doc-storybook.mjs'); const { resolveStyle, applyDocStyle } = await import('../lib/script-styles.mjs'); const { isSpeechScript } = await import('../lib/speech-short.mjs'); const { isPageShort } = await import('../lib/page-short.mjs');
  const look = (templateId, shortsSource = 'generated') => ownShortsLook({ slug: 'x', shortsSource, templateId }); assert.equal(look('compass-drawings'), 'compass'); assert.equal(look('compass-drawings', 'clips'), null); assert.equal(look('money-page'), 'page'); assert.equal(docPresentation(REGISTRY_META['compass-drawings'], { label: 'X' }).style, 'compass');
  for (const id of Object.keys(REGISTRY_META)) assert.equal(needsManim({ template: id }), id === 'compass-drawings', id); const f = path.join(os.tmpdir(), `compass-reg-${process.pid}.json`); fs.writeFileSync(f, JSON.stringify({ channels: [{ slug: 'a', kit: { templateId: 'compass-drawings' } }, { slug: 'b', kit: { templateId: 'money-page' } }] }));
  try { assert.equal(needsManim({ slug: 'a', file: f }), true); assert.equal(needsManim({ slug: 'b', file: f }), false); assert.equal(needsManim({ slug: 'c', file: f }), false); assert.equal(needsLocalVoice('a', f), true); } finally { fs.rmSync(f, { force: true }); }
  const s = compassShortScript(short, 'compass-bank'); assert.ok(!isSpeechScript(s) && !isPageShort(s)); const out = applyDocStyle('You write episodes for a US audience. episode title <=60 chars, curiosity gap. 2 sentence cold-open that sets stakes. 120-150 words of spoken-style narration', resolveStyle(REGISTRY_META['compass-drawings'], { audience: 'people in the US' }));
  assert.match(out, /draws it on paper/); assert.match(out, /110 to 135 words/); assert.match(out, /Fell by Half/); for (const w of ['channel-autopilot.yml', 'diagram-dryrun.yml']) assert.match(fs.readFileSync(new URL(`../.github/workflows/${w}`, import.meta.url), 'utf8'), /uses: \.\/\.github\/actions\/setup-manim/);
});
test('CD9: a failed drawing never falls back to another look', () => {
  const src = fs.readFileSync(new URL('../yt-deepdive.mjs', import.meta.url), 'utf8'); const stop = src.indexOf('if (isCompassTemplate(sbMeta))'); assert.ok(stop > 0 && stop < src.indexOf('falling back to the storybook look for this episode')); assert.match(src.slice(stop, stop + 700), /throw e;/);
});
test('CD2, CD16: the thumbnail: 2 to 5 big words and one line that falls or climbs', async () => {
  assert.deepEqual(compassThumbWords('The Stock That Fell by Half Three Times (and Won)', 'Down half, 3 times'), { rows: ['Down', 'half', '3 times'], falls: true }); const w = compassThumbWords('What Happens When Your Money Has Forty Quiet Years to Grow'); assert.equal(w.falls, false); assert.ok(w.rows.join(' ').split(' ').length <= 5); assert.equal(compassThumbWords('Patience').rows.length, 2); assert.equal(compassThumbWords('x', '$5.5 million').rows.join(' '), '$5.5 million');
  const up = []; for (const b of await compassBank()) { const t = compassThumbWords(b.title, b.thumb); assert.equal(t.rows.join(' '), b.thumb, `thumbnail words of "${b.title}" are cut`); up.push(!t.falls); }
  assert.deepEqual(up, [false, true, true, false, false, true, true, true]); // half gone, the lazy bet won, sold too early, 10 years for nothing, the losers, 4 in 100 win, live on $300,000, open the box
});
test('CD2: the thumbnail is a 1280x720 jpeg', { skip: spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-version']).status !== 0 && 'no ffmpeg here' }, async () => {
  const jpg = await renderCompassThumb('Half Down Is Not Half Up', { text: 'Down half' }); const { default: sharp } = await import('sharp'); const m = await sharp(jpg).metadata(); assert.deepEqual([m.format, m.width, m.height], ['jpeg', 1280, 720]);
});
test('CD16: a Short with nothing to draw, or one that says a loss cannot happen, is refused (31 Dec 2026)', async () => {
  const { compassNoteFor } = await import('../lib/compass-short.mjs'); const { drawnScenes, SHORT_DRAWN } = await import('../lib/compass-render.mjs');
  const note = compassNoteFor('Why a diversified index fund is the steady compass for long-term investors'); assert.match(note, /ten stocks/); assert.equal(compassNoteFor('something else'), '');
  const bad = { title: 'Steady Basket Compass', says: ['Can a single basket guide your future?', 'Say you start with one pile of ten coins.', 'Then you add another pile of ten coins next to it.', 'Over many seasons the two piles stay side by side, each growing a little.', 'You watch the lines rise slowly, never jumping wildly.', 'The calm rise shows how sharing risk keeps you steady.', 'Patience lets the small steps add up to a solid hill.', 'If one pile shrinks, the other still holds you upright.', 'That steady compass never promises a win, but it avoids big loss.', 'So, can a single basket guide your future?'] };
  const why = compassShortProblems(bad, { note }).join(' | '); assert.match(why, /loss cannot happen/); assert.match(why, /at least 4 spoken amounts/);
  assert.equal(drawnScenes([{ kind: 'words' }, { kind: 'big' }, { kind: 'bars' }]), 1);
  for (const x of await compassShortBank()) assert.ok(drawnScenes(x.scenes) >= SHORT_DRAWN, x.title);
  const engine = (await import('node:fs')).readFileSync('youtube-engine.mjs', 'utf8'); assert.match(engine, /NO_DRAWINGS/); assert.match(engine, /spareTitle/);
});
