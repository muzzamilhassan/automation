// Human tone clean-up (spec docs/superpowers/specs/2026-12-25-human-tone-edit.md). No real model call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { habitsIn, findHabits, checkToneSentence, buildTonePrompt, editHumanTone, HABITS } from '../lib/human-tone-edit.mjs';
import { registryToKit, mergeBrand } from '../lib/brand-resolve.mjs';
import { saveGeneratedScript } from '../lib/review-seams.mjs';

const SCRIPT = {
  title: 'Who Pays?', intro: 'OpenAI raised $40 billion in 2025. Here is how the money moves.',
  chapters: [
    { title: 'Calls', text: 'Microsoft pays per call, turning each question into revenue. You may never notice that bill. The hidden cost is water. The hidden bill is power.', key_line: 'The hidden bill is power.' },
    { title: 'Racks', text: 'A rack draws 60 kilowatts. It is not just a computer, it is a heater.' },
  ],
  outro: 'Someone pays for every answer.',
};
const t = (text, habits = habitsIn(text)) => ({ text, habits });
const reply = (o) => async () => JSON.stringify({ sentences: o });

test('T2 finds each habit; plain sentences, real lists and "-ing" nouns are left alone', () => {
  assert.deepEqual(habitsIn('Microsoft pays per call, turning each question into revenue.'), ['ing_tail']);
  assert.deepEqual(habitsIn('You may never notice that bill.'), ['you_aside']);
  assert.deepEqual(habitsIn('That is the real story.'), ['verdict']);
  assert.deepEqual(habitsIn("It isn't just a computer."), ['not_just']);
  for (const s of ['Banks lend it out, including to rivals.', 'It rents chips, buildings and staff.', 'The order covers power, spending and water.', 'You pay $20 a month.', 'Here in Texas, bills rose.', 'It is not a bank.']) assert.deepEqual(habitsIn(s), [], s);
});

test('T2 only safe habits are sent: "-ing" endings, "hidden" and the held on-screen line are never touched', () => {
  const f = findHabits(SCRIPT);
  assert.deepEqual(f.map((x) => x.habits.join()), ['announce', 'you_aside', 'not_just']);
  assert.equal(f[1].prev, 'Microsoft pays per call, turning each question into revenue.');
  const one = (text, key_line) => findHabits({ intro: '', chapters: [{ title: 'x', text, key_line }] });
  assert.deepEqual(one('The monitor warned that the grid is full, prompting a call for a moratorium. The hidden bill grows. The hidden bill is power.'), []);
  assert.deepEqual(one('For you, the bill rises, adding cost each month as power gets scarce, making life harder.'), [], 'a safe habit next to an "-ing" ending');
  assert.equal(one('It is not just a computer, it is a heater.').length, 1);
  assert.deepEqual(one('It is not just a computer, it is a heater.', 'It is not just a computer, it is a heater.'), [], 'held line');
});

test('T4 facts are safe: numbers, names, "not", "may/about" and quotes cannot change', () => {
  const a = t('Microsoft pays about $13 billion, turning calls into revenue.');
  assert.equal(checkToneSentence(a, 'Microsoft pays about $13 billion. Each call earns revenue.'), null);
  assert.match(checkToneSentence(a, 'Microsoft pays about $14 billion.'), /number/);
  assert.match(checkToneSentence(a, 'It pays about $13 billion. Each call earns revenue.'), /dropped name/);
  assert.match(checkToneSentence(a, 'Microsoft pays $13 billion. Each call earns revenue.'), /dropped "about"/);
  assert.match(checkToneSentence(a, 'Microsoft pays about $13 billion. Calls do not earn revenue.'), /"not"/);
  assert.match(checkToneSentence(a, 'Microsoft and Google pay about $13 billion for calls.'), /new name/);
});

test('T4 the habit must go and no new one may arrive; only an empty line with no fact may be cut', () => {
  const a = t('Microsoft pays per call, turning each question into revenue.');
  assert.match(checkToneSentence(a, 'Microsoft pays per call, making each question revenue.'), /still there/);
  assert.match(checkToneSentence(a, 'Microsoft pays per call. You may notice the revenue.'), /./);
  assert.match(checkToneSentence(a, ''), /not a removable line/);
  assert.equal(checkToneSentence(t('You may never notice that bill.'), ''), null);
  assert.match(checkToneSentence(t('You may never notice the $5 bill.'), ''), /number or a name/);
});

test('T1/T5 one call; accepted lines are spliced, the rest stays, and the input script is never changed', async () => {
  const before = structuredClone(SCRIPT); let n = 0; let prompt = '';
  const r = await editHumanTone({ script: SCRIPT, mode: 'shadow', call: async (p) => { n++; prompt = p; return JSON.stringify({ sentences: { s1: '', s2: '', s3: 'A rack is 3 heaters.' } }); } });
  assert.equal(n, 1); assert.equal(r.status, 'kept'); assert.deepEqual(SCRIPT, before);
  assert.equal(r.edited.intro, 'OpenAI raised $40 billion in 2025.');
  assert.equal(r.edited.chapters[0].text, 'Microsoft pays per call, turning each question into revenue. The hidden cost is water. The hidden bill is power.');
  assert.equal(r.edited.chapters[1].text, SCRIPT.chapters[1].text);
  assert.equal(r.record.changed, 2); assert.match(r.record.reverted[0].reason, /number/);
  assert.deepEqual([r.record.habits_before, r.record.habits_after], [3, 1]);
  assert.ok(prompt.includes(HABITS.announce.why));
});

test('T6 a refused call, a bad reply, no change or no habits keeps the original', async () => {
  const run = (call, script = SCRIPT) => editHumanTone({ script, mode: 'shadow', call });
  for (const [r, status] of [[await run(async () => { throw new Error('HTTP 429'); }), 'failed'], [await run(async () => 'sorry'), 'failed'], [await run(reply({})), 'reverted'], [await run(reply({}), { intro: 'Banks pay.', chapters: [] }), 'skipped']]) {
    assert.equal(r.status, status); assert.equal(r.record.changed, 0);
  }
  assert.equal((await run(reply({}))).edited, SCRIPT);
});

test('T7 the facts are checked again on the edited words', async () => {
  const pack = { facts: [{ n: 1, text: 'OpenAI raised $40 billion in 2025.', source: 0 }], corpus: 'OpenAI raised $40 billion in 2025.' };
  const r = await editHumanTone({ script: SCRIPT, mode: 'shadow', pack, call: reply({ s1: '', s2: '' }) });
  assert.equal(r.status, 'kept');
});

test('T9 off for every channel; only exactly "shadow" switches it on, and there is no live mode', async () => {
  for (const v of [undefined, 'on', true, 'off']) assert.equal(registryToKit({ slug: 'x', kit: { humanToneEdit: v } }).humanToneEdit, undefined);
  assert.equal(mergeBrand({}, registryToKit({ slug: 'x', kit: { humanToneEdit: 'shadow' } })).humanToneEdit, 'shadow');
  for (const mode of ['off', 'on', undefined]) assert.equal((await editHumanTone({ script: SCRIPT, mode, call: () => assert.fail('called') })).record, null);
  assert.ok(!fs.readFileSync(new URL('../yt-mcp/studio-channels.json', import.meta.url), 'utf8').includes('humanToneEdit'));
});

test('T8 the lane stores the record and never assigns the edited words to the script', async () => {
  const src = fs.readFileSync(new URL('../yt-deepdive.mjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const block = src.slice(src.indexOf('let humanToneRecord'), src.indexOf('// M3 Story Plan + Hook Intelligence, SHADOW'));
  assert.match(block, /GENERATE_ONLY && b\.humanToneEdit === 'shadow'/);
  assert.ok(!/script\.(intro|chapters|outro)\s*=/.test(block) && !block.includes('.edited'));
  assert.match(src, /humanTone: humanToneRecord,/);
  const rows = []; const store = { saveScript: async (x) => { rows.push(x); return { ok: true, id: '1' }; } };
  const base = { scriptStore: store, channelId: 'x', kind: 'doc', title: 'T', script: { hook: 'T', points: [{ title: 'a', line: 'b' }], closing: 'c' } };
  await saveGeneratedScript({ ...base, humanTone: { version: 1 } }); await saveGeneratedScript(base);
  const json = rows.map((x) => JSON.stringify(x));
  assert.equal(rows.length, 2, 'both saved');
  assert.ok(json[0].includes('human_tone')); assert.ok(!json[1].includes('human_tone'));
});

test('T4: replies from the 25 Dec trial that changed the meaning are refused', () => {
  const t = (text, habits) => ({ text, habits });
  assert.match(checkToneSentence(t('Here is the balance sheet behind the computing rush.', ['announce']), 'Hardware brands face collapsing margins on consumer laptops.'), /something new/);
  assert.match(checkToneSentence(t('You may notice higher dividend yields on your brokerage statements, but the underlying workforce has shrunk.', ['you_aside']), 'Higher dividend yields appear on brokerage statements, while the underlying workforce has shrunk.'), /dropped "may"/);
  assert.ok(checkToneSentence(t('Your monthly budget feels tighter not just because of a job loss, but because the economy-wide demand has shrunk.', ['not_just']), 'Monthly budgets are tighter as economy-wide demand has shrunk.'));
  assert.equal(checkToneSentence(t('The state pays a portion of wages, keeping employees attached to their firms while demand recovers.', ['ing_tail']), 'The state pays a portion of wages. That keeps employees attached to their firms while demand recovers.'), null);
});

test('T2/T4: naming a source is not a habit, and both halves of "not just A but B" must stay', () => {
  assert.deepEqual(habitsIn('Google reported that emissions rose 48%, citing electricity use at its data centers.'), []);
  const a = t('Your monthly budget feels tighter not just because of a job loss, but because the economy-wide demand has shrunk.');
  assert.match(checkToneSentence(a, 'Your monthly budget feels tighter because the economy-wide demand has shrunk.'), /leaves out/);
  assert.equal(checkToneSentence(a, 'Your monthly budget feels tighter because of a job loss, and because the economy-wide demand has shrunk.'), null);
});
