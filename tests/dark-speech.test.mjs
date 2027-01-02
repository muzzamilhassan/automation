// Dark Speech (docs/superpowers/specs/2026-12-27-dark-speech-template.md DS1–DS13).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { matchWords } from '../lib/google-voice.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';
import { validateRegistryMeta } from '../studio/lib/template-registry.js';
import { SPEECH_LIMITS, PHRASE_CHARS, isSpeechTemplate, hasSpeechShorts, splitPhrases, speechTimeline, speechCaptions, speechCuts, searchesFor, assignClips, clipAllowed, speechAss } from '../lib/speech-reel.mjs';
import { clipsUsed, rememberClips, restedFirst } from '../lib/speech-clips-used.mjs';
import { SPEECH_VOICE, speechVoicePlans, googleVoiceOf, speakLines, searchClips, gatherClips } from '../lib/speech-render.mjs';
import { addHashtags } from '../lib/review-seams.mjs';
import { speechShortProblems, speechShortPrompt, speechScript, isSpeechScript, speechTitle, speechMeta, speechLongTheme, speechLongTitle, speechShortTopic, bankSpeech, SPEECH_TOPICS } from '../lib/speech-short.mjs';
import { thumbLines, pickFaces, facePlace } from '../lib/speech-thumb.mjs';
import { SPEECH_BANK, BANK_UNTIL } from '../lib/speech-bank.mjs';
import { SPEECH_FACES } from '../lib/speech-faces.mjs';
import { ownSpeechShorts, needsLocalVoice } from '../lib/speech-lane.mjs';
import { docPackagingOf, packagedTitle } from '../lib/doc-packaging.mjs';
import { findDup } from '../lib/dup-gate.mjs';
import { docBurnsCaptions } from '../lib/clipper.mjs';

const T = REGISTRY_META['dark-speech'];
const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'speech-'));

const SAYS = ['You wake up tired, and nobody asks you why.', 'Good.', 'Because the person who has to carry this day is still here, still breathing, and still able to take one more step before the night comes back.', 'What are you waiting for?', 'Get up.'];
const voiced = (says, vertical = false) => {
  const flat = Array.from({ length: 12 }, () => says).flat().map((say, i) => ({ si: Math.floor(i / 10), say }));
  const durs = flat.map((f, i) => { let t = 0.12; const words = f.say.split(/\s+/).map((w) => { const d = 0.12 + 0.06 * w.length; const o = { w, s: t, d }; t += d + 0.03; return o; }); return { i, ms: t * 1000 + 300, words }; });
  const tl = speechTimeline(flat, durs, { vertical });
  const caps = speechCaptions(tl.lines, { maxChars: vertical ? PHRASE_CHARS.short : PHRASE_CHARS.long });
  return { flat, tl, caps, cuts: speechCuts(caps, tl.totalMs / 1000) };
};
const GOOD = { title: 'Get Up Anyway', lines: ['You are tired, and nobody has noticed.', 'You sat on the edge of the bed this morning and did not move.', 'I know that edge.', 'Everybody has a morning like that.', 'Nobody talks about it.', 'But your feet still work.', 'Your hands still work.', 'The door is still there.', 'So stand up slowly if you have to.', 'Stand up angry.', 'Stand up scared.', 'Just get up anyway.'] };

test('DS1: a template of its own, valid, and the only one with the speech look; no channel name in it', () => {
  assert.deepEqual(validateRegistryMeta(T).errors || [], []);
  assert.deepEqual(Object.entries(REGISTRY_META).filter(([, m]) => isSpeechTemplate(m) || hasSpeechShorts(m)).map(([id]) => id), ['dark-speech']);
  assert.equal(docBurnsCaptions({ lane: 'diagram', style: 'speech' }), true, 'the words are in the picture already');
  const files = ['lib/speech-reel.mjs', 'lib/speech-render.mjs', 'lib/speech-short.mjs', 'lib/speech-thumb.mjs', 'lib/speech-lane.mjs', 'lib/speech-faces.mjs'];
  for (const s of [JSON.stringify(T), ...files.map(read)]) assert.doesNotMatch(s, /quotequarry|quote quarry|ben lionel|yt-bot|moneyrule|investors-?compass/i);
});

test('DS2: cuts cover the whole time, about every 2 s, never over 4 s', () => {
  for (const vertical of [false, true]) {
    const { cuts, tl } = voiced(SAYS, vertical);
    assert.equal(cuts[0].from, 0);
    assert.ok(Math.abs(cuts.at(-1).to - tl.totalMs / 1000) < 1e-6);
    cuts.forEach((c, i) => { if (i) assert.ok(Math.abs(c.from - cuts[i - 1].to) < 1e-6); assert.ok(c.to - c.from <= SPEECH_LIMITS.maxCut + 1e-6, `${c.to - c.from}`); });
    const mean = tl.totalMs / 1000 / cuts.length;
    assert.ok(mean > 1.2 && mean < 3, `mean ${mean}`);
  }
});

test('DS2: no clip returns within 12 cuts, even from a small library; a bad clip is never used', () => {
  const searches = Array.from({ length: 150 }, (_, i) => `s${i % 5}`);
  const pools = new Map(Array.from({ length: 5 }, (_, i) => [`s${i}`, Array.from({ length: 6 }, (_, k) => ({ id: `${i}-${k}` }))]));
  const got = assignClips(searches, pools, { bad: new Set(['0-0']) });
  assert.ok(got.every(Boolean));
  got.forEach((c, i) => { assert.notEqual(c.id, '0-0'); for (let k = 1; k < SPEECH_LIMITS.reuseGap && i - k >= 0; k++) assert.notEqual(got[i - k].id, c.id, `cut ${i}`); });
});

test('DS3: every spoken word is on the screen once, in order, never over the next phrase', () => {
  for (const vertical of [false, true]) {
    const { flat, caps } = voiced(SAYS, vertical);
    assert.equal(caps.map((c) => c.text).join(' '), flat.map((f) => f.say).join(' '));
    caps.forEach((c, i) => { assert.ok(c.end > c.start); if (i) assert.ok(caps[i - 1].end <= c.start + 1e-9); });
  }
  for (const p of splitPhrases(SAYS[2], 34).slice(0, -1)) assert.doesNotMatch(p, /\b(and|the|to|who|is)$/i, p);
  assert.match(speechAss([{ start: 0, end: 1, text: 'a {\\b1}b' }], { total: 1, label: 'Any Channel' }), /ANY CHANNEL/);
  assert.doesNotMatch(speechAss([{ start: 0, end: 1, text: 'a {\\b1}b' }], { total: 1 }), /\{\\b1\}/, 'script text cannot carry styling codes');
});

test('DS4: the channel Edge voice wins, a Kokoro name falls to the template; the deep local voice is the backup', async () => {
  const voice = (k) => speechVoicePlans(k, T.doc_presentation)[0][3];
  assert.equal(voice({ voice: 'en-US-GuyNeural' }), 'en-US-GuyNeural');
  assert.equal(googleVoiceOf(T.doc_presentation), 'Algenib'); assert.equal(googleVoiceOf({ voice: 'en-US-GuyNeural' }), null); assert.equal(googleVoiceOf({}), null);
  assert.equal(voice({ voice: 'am_michael' }), 'en-US-ChristopherNeural');
  assert.equal(voice({}), 'en-US-ChristopherNeural');
  const dir = tmp(); const calls = [];
  const spawn = (_p, a) => { calls.push(a.slice(3)); const ok = a.includes('kokoro'); if (ok) fs.writeFileSync(path.join(dir, 'voice-durations.json'), '[]'); return { status: ok ? 0 : 1 }; };
  const r = await speakLines({ says: SAYS, dir, kit: {}, pres: {}, spawn, sleep: async () => {}, log: () => {} });
  assert.equal(calls.length, 3); assert.equal(r.voice, SPEECH_VOICE.kokoro);
  await assert.rejects(speakLines({ says: SAYS, dir, kit: {}, pres: {}, spawn: () => ({ status: 1 }), sleep: async () => {}, log: () => {} }), /every voice failed/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('DS5: a search for every cut, never the same twice running, within the limit; banned clips are skipped', () => {
  const { cuts } = voiced(SAYS);
  const q = searchesFor(cuts, { seed: 3 });
  assert.equal(q.length, cuts.length); assert.ok(q.every(Boolean)); assert.ok(new Set(q).size <= SPEECH_LIMITS.maxSearches);
  assert.ok(clipAllowed('https://www.pexels.com/video/man-walking-alone-123/'));
  for (const bad of ['woman-in-bikini', 'illuminated-hotel-building-at-night', 'man-holding-gun', 'person-with-green-screen']) assert.equal(clipAllowed(`https://www.pexels.com/video/${bad}-9/`), false, bad);
});

test('DS21: a clip of the last videos comes only after all the others, and a broken memory changes nothing', async () => {
  const root = tmp(); const o = { root, log: () => {} };
  assert.equal(clipsUsed('a-channel', o).size, 0); assert.equal(rememberClips('../x', ['px1'], o), false); assert.equal(clipsUsed(null, o).size, 0);
  rememberClips('a-channel', ['px1', 'px2', 'px1'], o); rememberClips('a-channel', ['px2', 'px3'], o);
  const used = clipsUsed('a-channel', o);
  assert.deepEqual([...used].sort(), [['px1', 2], ['px2', 1], ['px3', 1]]); assert.equal(clipsUsed('other', o).size, 0);
  assert.deepEqual(restedFirst(['px1', 'px2', 'px8', 'px9'].map((id) => ({ id })), used).map((c) => c.id), ['px8', 'px9', 'px1', 'px2']);
  for (let i = 0; i < 20; i++) rememberClips('a-channel', [`n${i}`], o);
  assert.equal(clipsUsed('a-channel', o).size, 14);
  fs.writeFileSync(path.join(root, 'yt-mcp/state/asset-usage/speech-clips/a-channel.json'), '{broken'); assert.equal(clipsUsed('a-channel', o).size, 0);
  const cuts = voiced(SAYS).cuts.slice(0, 17); const go = (u) => gatherClips(cuts, { dir: path.join(root, 'c'), vertical: true, minSide: 720, keys: { pixabay: 'b' }, used: u, fetchFn: async () => reply(pb(200)), get: async () => ({ path: 'x', mean: 60 }), log: () => {} });
  const day1 = await go(new Map()); const ids = new Set(day1.map((c) => c.id)); const day2 = await go(new Map([...ids].map((id) => [id, 1])));
  assert.deepEqual(day2.filter((c) => ids.has(c.id)).map((c) => c.id), [], `no clip two videos in a row (${ids.size} then ${new Set(day2.map((c) => c.id)).size})`);
  assert.match(searchesFor([{ text: 'on your floor.' }])[0], /messy|clothes/);
  fs.rmSync(root, { recursive: true, force: true });
});

const reply = (body) => ({ ok: true, status: 200, json: async () => body });
const pb = (n) => ({ hits: Array.from({ length: n }, (_, i) => ({ id: i + 1, tags: 'man, night, walk', duration: 12, videos: { medium: { width: 1280, height: 720, url: `https://x/${i}` } } })) });
test('DS6: Pixabay when Pexels has nothing; under half the pictures = the render fails', async () => {
  const seen = [];
  const fetchFn = async (u) => { seen.push(new URL(u).host); return reply(u.includes('pexels') ? { videos: [] } : pb(3)); };
  assert.equal((await searchClips('man night', { vertical: false, minSide: 720, keys: { pexels: 'a', pixabay: 'b' }, fetchFn })).length, 3);
  assert.deepEqual(seen, ['api.pexels.com', 'pixabay.com']);
  const cuts = voiced(SAYS).cuts; const dir = tmp();
  await assert.rejects(gatherClips(cuts, { dir, vertical: false, minSide: 720, keys: { pexels: 'a' }, fetchFn: async () => reply({ videos: [] }), log: () => {} }), /only 0 of/);
  const ok = await gatherClips(cuts, { dir, vertical: false, minSide: 720, keys: { pixabay: 'b' }, fetchFn: async () => reply(pb(40)), get: async () => ({ path: 'x', mean: 60 }), log: () => {} });
  assert.equal(ok.length, cuts.length); assert.ok(ok.every((c) => c.path));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('DS7: the long script plan and subjects', () => {
  assert.equal(T.script_style.preset, 'speech');
  assert.equal(T.story_structure.doc_render, 'diagram');
  assert.ok(T.safety.review_required.includes('all') && T.safety.required_sources, 'facts stay under the check');
  assert.notEqual(speechLongTheme(5).split('.')[0], speechShortTopic(5), 'not the same subject as the day\'s Short');
  assert.equal(new Set(SPEECH_TOPICS.map((_, i) => speechShortTopic(i))).size, SPEECH_TOPICS.length);
});

test('DS8: the upload title in capitals with the tail; duplicates are found on the plain title', () => {
  assert.equal(packagedTitle('When Life Gets Heavy', null, docPackagingOf(T)), 'WHEN LIFE GETS HEAVY - Motivational Speech');
  assert.equal(speechTitle('Get up anyway'), 'GET UP ANYWAY - Motivational Speech');
  assert.ok(findDup('Get Up Anyway', ['GET UP ANYWAY - Motivational Speech']));
  assert.equal(findDup('Learn To Be Alone', ['GET UP ANYWAY - Motivational Speech']), null);
  const pk = { titles: [{ text: 'Rejected By The Checks', ok: false }, { text: 'Stop Waiting For Them', ok: true }] };
  assert.equal(speechLongTitle('Why the ancient Stoics never waited for anybody else', { packaging: pk }), 'Stop Waiting For Them');
  assert.equal(speechLongTitle('Get Up Anyway', { packaging: pk, recentTitles: ['GET UP ANYWAY - Motivational Speech'] }), 'Stop Waiting For Them');
  assert.ok(speechLongTitle('Why the ancient Stoics never waited for anybody else').split(' ').length <= 6);
});

test('DS9: the Shorts writer is checked by code', () => {
  assert.deepEqual(speechShortProblems(GOOD), []);
  const swap = (line) => ({ ...GOOD, lines: [GOOD.lines[0], line, ...GOOD.lines.slice(2)] });
  for (const [line, why] of [['You have 3 more hours to live today.', /number/], ['He said “keep going” and you did.', /quotation/], ['You read what Marcus wrote at night.', /name/], ['Your #life is waiting outside for you.', /symbol/], ['Studies say you will be fine soon.', /source/], ['Subscribe if you feel this way too.', /channel/], ['You embrace the quiet power within.', /spoken/]]) {
    assert.match(speechShortProblems(swap(line)).join('; '), why, line);
  }
  assert.match(speechShortProblems(GOOD, { recentTitles: ['GET UP ANYWAY - Motivational Speech'] }).join(), /already used/);
  assert.match(speechShortProblems({ ...GOOD, lines: GOOD.lines.slice(0, 5) }).join(), /lines/);
  assert.match(speechShortProblems({}).join(), /title/);
  assert.match(speechShortProblems({ ...GOOD, lines: Array.from({ length: 12 }, (_, i) => `You stand by the ${'abcdefghijkl'[i]} door now.`) }).join(), /every line is short/);
  assert.match(speechShortPrompt({ topic: 'x', recentTitles: ['GET UP ANYWAY - Motivational Speech'] }), /GET UP ANYWAY/);
  const s = speechScript(GOOD, 'test');
  assert.ok(isSpeechScript(s)); assert.equal([s.hook, ...s.points.map((p) => p.line), s.closing].join('|'), GOOD.lines.join('|'));
  assert.equal(isSpeechScript({ points: Array(7).fill({ title: 'A', line: 'b' }) }), false);
  assert.equal(speechMeta(s, { label: 'X', tags: [] }).title, 'GET UP ANYWAY - Motivational Speech');
});

test('DS9: one finished speech per subject, all within the rules, each used once, none after the end date', () => {
  assert.equal(SPEECH_BANK.length, SPEECH_TOPICS.length);
  SPEECH_BANK.forEach((s, i) => {
    assert.deepEqual(speechShortProblems(s, { bank: false, recentTitles: SPEECH_BANK.filter((_, k) => k !== i).map((x) => x.title) }), [], s.title);
    assert.equal(bankSpeech(SPEECH_TOPICS[i], { now: 0 }), s);
  });
  const t = SPEECH_TOPICS[3]; const first = bankSpeech(t, { now: 0 });
  const recentTitles = [speechTitle(first.title)];
  assert.equal(bankSpeech(t, { now: 0, recentTitles }), null, 'used once = the writer writes');
  assert.equal(bankSpeech(t, { now: 0, recentTitles, any: true }), SPEECH_BANK[4], 'the writer failed = the next unused one');
  assert.equal(bankSpeech(t, { now: BANK_UNTIL }), null); assert.equal(bankSpeech(t, { now: BANK_UNTIL, any: true }), null);
  assert.equal(bankSpeech('an owner topic', { now: 0 }), null, 'a chosen topic is written, not swapped');
  assert.match(speechShortProblems({ title: 'New Title Here', lines: SPEECH_BANK[0].lines }).join(), /copies/);
});

test('DS9/DS11: only made-from-scratch Shorts of a speech template; clips and every other template as before', () => {
  assert.equal(ownSpeechShorts({ slug: 'x', shortsSource: 'generated', templateId: 'dark-speech' }), true);
  assert.equal(ownSpeechShorts({ slug: 'x', templateId: 'dark-speech' }), true);
  assert.equal(ownSpeechShorts({ slug: 'x', shortsSource: 'clips', templateId: 'dark-speech' }), false);
  for (const id of Object.keys(REGISTRY_META)) if (!['dark-speech', 'quiet-documentary', 'simple-explainer', 'urdu-psychology', 'money-page', 'compass-drawings'].includes(id)) assert.equal(ownSpeechShorts({ slug: 'x', shortsSource: 'generated', templateId: id }), false, id);
  const f = path.join(tmp(), 'c.json');
  fs.writeFileSync(f, JSON.stringify({ channels: [{ slug: 'a', kit: { templateId: 'dark-speech' } }, { slug: 'b', kit: { templateId: 'editorial-deck' } }] }));
  assert.equal(ownSpeechShorts({ slug: 'a', shortsSource: 'generated', file: f }), true);
  assert.equal(needsLocalVoice('a', f), true); assert.equal(needsLocalVoice('b', f), false); assert.equal(needsLocalVoice('nobody', f), false);
});

test('DS8: hashtags appear once in the upload description', () => {
  const brand = { label: 'X', tags: ['deep life', 'mindset'] };
  const own = speechMeta(speechScript(GOOD, 'test'), brand).description;
  const sent = addHashtags(own, '#deeplife #mindset #quotes');
  assert.equal((sent.match(/#deeplife/g) || []).length, 1);
  assert.equal(sent, own.trim());
  assert.equal(addHashtags('Tip #1.', '#a'), 'Tip #1.\n\n#a', 'a number is not a hashtag');
  assert.equal(addHashtags('Plain words.', '#a #b'), 'Plain words.\n\n#a #b', 'a description without its own still gets them');
  assert.equal(addHashtags('Plain words.', undefined), 'Plain words.');
  assert.equal((read('yt-daily.mjs').match(/appendDisclaimers\(addHashtags\(meta\.description, b\.hashtags\)/g) || []).length, 2);
});

test('DS11: the pipeline makes the Short beside the long script', () => {
  const p = read('channel-pipeline.mjs');
  const hold = p.indexOf("if (!DOC_ONLY_RUN && OWN_SHORTS && ['no_approved_script', 'awaiting_review', 'rejected'].includes(gate.reason)) {");
  assert.ok(hold > 0 && p.indexOf('await runOwnShort({ verify: true });', hold) - hold < 200, 'a hold does not stop it');
  assert.match(p, /shortsSource !== 'clips' && !OWN_SHORTS\) \{\n\s+DOC_ONLY_RUN = true;/, 'an approved long script does not cancel the Short');
  assert.match(p, /if \(generateOnly && shortsSource !== 'clips' && !OWN_SHORTS && !DOC_ONLY_RUN\)/, 'the long script is written, not a Short script');
  assert.match(p, /\} else if \(OWN_SHORTS\) \{\n\s+await runOwnShort\(\);/);
  const fn = p.slice(p.indexOf('async function runOwnShort'), p.indexOf('async function whyNoDocScript'));
  assert.match(fn, /'PIPELINE_RESUME_JOB_ID', 'REVIEW_GENERATE_ONLY'/, 'the approved long script is never handed to the Short');
  assert.match(fn, /finally \{ Object\.assign\(process\.env, held\); \}/);
  assert.match(fn, /yt-daily\.mjs', \[slug, '--no-episode'/);
  assert.match(read('sweeper.mjs'), /ownSpeechShorts\(\{ slug, shortsSource: kit\?\.shortsSource \}\)/);
  assert.match(read('.github/actions/setup-render/action.yml'), /needsLocalVoice/);
});

test('DS12: the thumbnail', () => {
  assert.ok(SPEECH_FACES.length >= 30); assert.ok(SPEECH_FACES.every((f) => !f.animal), "people only (owner, 30 Dec 2026)"); assert.equal(new Set(SPEECH_FACES.map((f) => f.id)).size, SPEECH_FACES.length);
  assert.equal(new Set(Array.from({ length: SPEECH_FACES.length }, (_, i) => pickFaces(i, 1)[0].id)).size, SPEECH_FACES.length, 'no repeat until all were used');
  for (const f of SPEECH_FACES) { assert.ok(f.by && /^https:\/\/www\.pexels\.com\/photo\//.test(f.url), String(f.id)); assert.ok(facePlace(f)); }
  const l = thumbLines('Stop waiting for them');
  assert.ok(l.length >= 1 && l.length <= 4); assert.match(JSON.stringify(l), /STOP/);
});

// 28 Dec 2026: "Go And Earn It" (51 words, 18.3 s) was made and then refused by a 20 s floor, twice, so the day had no Short.
test('DS10: a speech Short may be 12-30 s; every other Short keeps the 20 s floor', async () => {
  const { shortSecondsRange } = await import('../lib/speech-short.mjs');
  const speech = speechScript({ title: 'Go And Earn It', lines: SPEECH_BANK[0].lines }, 'speech-bank');
  assert.deepEqual(shortSecondsRange(speech), { min: 10, max: 60 });
  assert.equal(shortSecondsRange({ hook: 'x', points: [{ title: 'One', line: 'y' }], closing: 'z' }).min, 20);
  assert.equal(shortSecondsRange(null).min, 20);
  // the quickest pace heard so far is 0.36 s a word (18.3 s for 51 words): no finished speech may fall under the floor
  for (const s of SPEECH_BANK) {
    const secs = s.lines.join(' ').split(/\s+/).length * 0.3;
    assert.ok(secs >= shortSecondsRange(speechScript(s, 'speech-bank')).min, `${s.title}: ${secs.toFixed(1)} s`);
  }
});
test('DS10: the maker and both upload checks use that one length rule', () => {
  const daily = fs.readFileSync(new URL('../yt-daily.mjs', import.meta.url), 'utf8');
  const render = fs.readFileSync(new URL('../lib/speech-render.mjs', import.meta.url), 'utf8');
  assert.equal((daily.match(/validateUploadOrSkip\(mp4Path, meta\.title, [^\n]*shortSecondsRange\(script\)\.min\)/g) || []).length, 2);
  assert.match(render, /shortSecondsRange\(script\)/);
  assert.doesNotMatch(render, /r\.total < 20/);
});
test('a Short that fails is recorded, not lost to a second crash (publishAt lives inside the try)', () => {
  const daily = fs.readFileSync(new URL('../yt-daily.mjs', import.meta.url), 'utf8');
  const line = daily.split(/\r?\n/).find((l) => l.includes('title: null, slotError: true'));
  assert.match(line, /publishAt: slotAt,/);
  assert.ok(daily.indexOf('let slotAt = null') < daily.indexOf('for (let i = 0; i < slotLimit; i++)'));
});

test('DS4c: a line Edge read only in part is asked for again', () => {
  const py = `import sys\nsys.path.insert(0,'explainer')\nimport voice_lines as v\nW=lambda s:[{'w':x.strip('.,')} for x in s.split()]\ns='Eat something, sleep, and get back in there.'\nprint(v.edge_whole(W(s),s), v.edge_whole(W('Eat something, sleep, and'),s), v.edge_whole(W(s)[:-1],s), v.edge_whole([],s))`;
  const r = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', py], { encoding: 'utf8' });
  assert.equal(String(r.stdout).trim(), 'True False False False', String(r.stderr).slice(-300));
});
test('DS4c: a Google reading with a hole is seen even when few letters are missing', () => {
  const script = Array.from({ length: 200 }, (_, i) => ['stand', 'up', 'and', 'move', 'your', 'feet', 'tonight'][i % 7]);
  const heard = (list) => list.map((word, i) => ({ word, start: i * 0.3, end: i * 0.3 + 0.25 }));
  assert.equal(matchWords(script, heard(script)).hole, 0);
  const cut = matchWords(['do', 'not', 'quit', 'eat', 'something', 'sleep', 'and', 'get', 'back', 'in', 'there', 'you', 'got', 'more', 'left', 'than', 'you', 'think', 'you', 'always', 'did'], heard(['do', 'not', 'quit', 'eat', 'something', 'sleep', 'and', 'you', 'always', 'did']));
  assert.ok(cut.hole > 5, String(cut.hole));
});
