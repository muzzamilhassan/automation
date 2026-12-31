// docs/qa/urdu-psychology-qa.md. No network, no voice allowance, no rendering.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';
import { validateRegistryMeta } from '../studio/lib/template-registry.js';
import { ownShortsLook } from '../lib/speech-lane.mjs';
import { isSpeechScript } from '../lib/speech-short.mjs';
import { findDup } from '../lib/dup-gate.mjs';
import { finishedPackaging, finishedScript } from '../lib/quiet-bank.mjs';
import { guarded } from '../lib/render-guard.mjs';
import { URDU_BANK } from '../lib/urdu-bank.mjs';
import { URDU_SHORTS } from '../lib/urdu-short-bank.mjs';
import { byTitle, describe, hasUrduShorts, isUrduTemplate, key, mixedTags, nextUnused, problems, tooSimilar, urduNumber, wordCount } from '../lib/urdu-script.mjs';
import { findUrduShort, nextUrduDoc, nextUrduShort, tellBankEmpty, urduDocMeta, urduShortMeta } from '../lib/urdu-lane.mjs';
import { URDU_VOICE, matchTokens, silentNarration, tokensOf, urduNarration } from '../lib/urdu-voice.mjs';
import { planTexts } from '../scripts/urdu-texts.mjs';
import { renderUrduEpisode, renderUrduShort, urduSrt } from '../lib/urdu-render.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'urdu-test-'));
const meta = REGISTRY_META['urdu-psychology'];

test('UP12: the template is valid, and no channel but Psychology Tested uses it', () => {
  assert.deepEqual(validateRegistryMeta(meta), { ok: true });
  assert.ok(isUrduTemplate(meta) && hasUrduShorts(meta));
  for (const [id, m] of Object.entries(REGISTRY_META)) if (id !== 'urdu-psychology') assert.ok(!isUrduTemplate(m) && !hasUrduShorts(m), id);
  assert.deepEqual(JSON.parse(read('yt-mcp/studio-channels.json')).channels.filter((c) => c.kit?.templateId === 'urdu-psychology').map((c) => c.slug).filter((x) => x !== 'fajrofquran'), []);
  assert.equal(ownShortsLook({ slug: 'x', shortsSource: 'generated', templateId: 'urdu-psychology' }), 'urdu');
});

test('UP6, UP7, UP9: every finished script is usable and none is like the ones before it', () => {
  for (const bank of [URDU_BANK, URDU_SHORTS]) bank.forEach((b, i) => {
    assert.deepEqual(problems(b), [], b.slug);
    assert.deepEqual(tooSimilar(b, bank.slice(0, i)), [], b.slug);
    assert.ok(b.title.length >= 10 && b.title.length <= 95, b.slug);
    assert.ok(b.links.length && b.links.every(([n, u]) => n && (u === '' ? b.published : /^https?:\/\//.test(u))), b.slug); // '' = a book
    assert.ok(b.tags.length >= 5 && b.about.length, b.slug);
  });
  const titles = [...URDU_BANK, ...URDU_SHORTS].map((b) => key(b.title));
  assert.equal(new Set(titles).size, titles.length);
  assert.equal(URDU_BANK.filter((b) => !b.published).length, 8);
  assert.equal(URDU_SHORTS.length, 14);
});

test('UP6: a broken script is named and stops the maker before any voice request', async () => {
  const bad = { ...URDU_BANK[2], scenes: [{ type: 'nope', say: 'میں ڈاکٹر ہوں' }], sources: [] };
  const why = problems(bad).join(' | ');
  for (const w of ['unknown type', 'fewer than 5', 'no source', 'doctor']) assert.match(why, new RegExp(w));
  let asked = 0; const narrate = async () => { asked++; throw new Error('must not be asked'); };
  await assert.rejects(renderUrduEpisode({ script: { title: 'کوئی اور ویڈیو' }, workDir: temp(), log() {}, narrate }), /not one of the finished scripts/);
  await assert.rejects(renderUrduShort({ title: 'کوئی اور', workDir: temp(), log() {}, narrate }), /not one of the finished scripts/);
  assert.equal(asked, 0);
});

test('UP5: each script once, in order; the two videos already made are never used; empty = nothing', () => {
  const used = [];
  for (const b of URDU_BANK.filter((x) => !x.published)) { const n = nextUrduDoc(used); assert.equal(n.title, b.title); used.push(`${n.title} #نفسیات`); }
  assert.equal(nextUrduDoc(used), null);
  const s = []; for (const b of URDU_SHORTS) { const n = nextUrduShort(s); assert.equal(n.thumbHeadline, b.title); s.push(n.thumbHeadline); }
  assert.equal(nextUrduShort(s), null);
  assert.equal(nextUnused([], []), null);
  assert.equal(findDup(URDU_BANK[2].title, URDU_BANK.filter((b, i) => i !== 2).map((b) => b.title)), null, 'the shared duplicate gate lets the next script through');
});

test('UP5: the owner is told once per kind, and a broken store does not stop the run', async () => {
  const rows = []; await tellBankEmpty('x', 'doc', { log() {}, store: null }).catch(() => assert.fail('threw'));
  await tellBankEmpty('x', 'short', { log: (m) => rows.push(m), store: { insert() { throw new Error('down'); } } });
  assert.match(rows[0], /Shorts/);
});

test('UP10: the lanes read a finished script like the other finished ones, and Urdu goes to YouTube', () => {
  const d = nextUrduDoc([]), g = finishedScript(d), p = finishedPackaging(d, []);
  assert.equal(g.factCheck.status, 'passed'); assert.ok(g.sources.every((s) => s.url && s.title));
  assert.ok(g.script.chapters.length >= 5 && g.script.intro && g.script.outro); assert.equal(p.chosen.text, d.title);
  const m = urduDocMeta(d.title); assert.equal(m.language, 'ur');
  for (const [, url] of byTitle(URDU_BANK, d.title).links) assert.ok(m.description.includes(url));
  assert.equal(urduDocMeta('Something English'), null);
  // the review desk gives back only these fields
  const s = nextUrduShort([]), back = { hook: s.hook, points: s.points, closing: s.closing, thumbHeadline: s.thumbHeadline };
  assert.equal(findUrduShort(back)?.title, s.thumbHeadline); assert.equal(findUrduShort({ thumbHeadline: 'English title' }), null); assert.equal(findUrduShort(null), null);
  assert.ok(!isSpeechScript(s));
  const sm = urduShortMeta(findUrduShort(back)); assert.equal(sm.language, 'ur'); assert.ok(!/[a-z]{3}/.test(sm.comment)); assert.ok(sm.description.length < 4900);
  for (const b of [...URDU_BANK.filter((x) => !x.published), ...URDU_SHORTS]) assert.ok(describe(b).length < 4900);
});

test('UP10, UP11, UP12: the shared lanes keep their English defaults and never give Urdu another look', () => {
  const daily = read('yt-daily.mjs'), doc = read('yt-deepdive.mjs'), eng = read('youtube-engine.mjs');
  assert.equal(daily.split("defaultLanguage: meta.textLanguage || meta.language || 'en'").length, 3);
  assert.equal(daily.split('meta.comment || `Which one hit hardest?').length, 3);
  assert.ok(doc.includes("defaultLanguage: urdu?.textLanguage || 'en'") && doc.includes("name: urdu?.captions || 'English'"));
  assert.ok(doc.indexOf('if (isUrduTemplate(sbMeta)) throw e;') < doc.indexOf("falling back to the storybook look for this episode`"));
  assert.ok(doc.indexOf('if (isUrduTemplate(docTemplate)) { // UP5') > doc.indexOf('if (FACTORY_DOC_TOPIC) {') && doc.indexOf('if (isUrduTemplate(docTemplate)) { // UP5') < doc.indexOf('if (!theme) {'));
  assert.ok(eng.indexOf("layout === 'urdu'") > 0);
});

// ---- the voice, with a made-up Google and a made-up listener ----
const scenes = URDU_SHORTS[0].scenes;
const silentWav = () => fs.readFileSync(silentNarration({ scenes, dir: temp() }).wav);
function fakes({ wrongFirst = 0, day = false } = {}) {
  const c = { voice: 0, heard: 0 }, toks = tokensOf(scenes), wav = silentWav().toString('base64');
  let t = 0; const good = toks.map((w) => ({ word: w.w, start: (t += 0.4) - 0.4, end: t - 0.05 }));
  const fetchFn = async (url) => {
    if (url.includes('googleapis')) { c.voice++; return day ? { status: 429, json: async () => ({ error: { message: 'Quota exceeded per day' } }) } : { status: 200, json: async () => ({ steps: [{ type: 'model_output', content: [{ type: 'audio', data: wav }] }] }) }; }
    c.heard++; return { json: async () => ({ words: c.heard <= wrongFirst ? [{ word: 'بالکل', start: 0, end: 1 }] : good }) };
  };
  return { c, o: { scenes, style: 'x', dir: temp(), log() {}, keys: { gemini: 'a', groq: 'b' }, fetchFn, sleep: async () => {}, ffmpeg: async (a) => fs.writeFileSync(a.at(-1), 'x') } };
}
test('UP2, UP4: one take is one request; a wrong take is read again, three at most; the same text costs nothing twice', async () => {
  const a = fakes(); const r = await urduNarration(a.o);
  assert.equal(a.c.voice, 1); assert.ok(r.wrong < 0.01); assert.equal(r.voice, `google:${URDU_VOICE.voice}`); assert.equal(r.scenes.length, scenes.length);
  await urduNarration(a.o); assert.equal(a.c.voice, 1);
  const b = fakes({ wrongFirst: 1 }); await urduNarration(b.o); assert.equal(b.c.voice, 2);
  const w = fakes({ wrongFirst: 9 }); await assert.rejects(urduNarration(w.o), /3 times/); assert.equal(w.c.voice, 3);
});
test('UP3: allowance used up or no keys = stop, never another voice', async () => {
  const a = fakes({ day: true }); await assert.rejects(urduNarration(a.o), /used up for today/); assert.equal(a.c.voice, 1);
  await assert.rejects(urduNarration({ ...a.o, keys: {} }), /GEMINI_API_KEY/);
  assert.ok(!/edge|kokoro/i.test(read('lib/urdu-voice.mjs')));
});
test('word times: digits heard by the listener match number words', () => {
  assert.equal(urduNumber(93), 'ترانوے'); assert.equal(key('93%'), key('ترانوے فیصد')); assert.equal(key('1,011'), key('1011'));
  const toks = [{ id: 0, w: 'ترانوے' }, { id: 0, w: 'فیصد' }];
  assert.equal(matchTokens(toks, [{ word: '93%', start: 1, end: 2 }]), 0); assert.ok(toks[0].s === 1 && toks[1].e === 2);
});
test('UP8: made-up times give every mark a moment, and Shorts are 30 to 75 seconds', () => {
  for (const b of [...URDU_BANK, ...URDU_SHORTS]) {
    const r = silentNarration({ scenes: b.scenes, dir: temp() });
    for (const s of r.scenes) for (const [c, at] of Object.entries(s.cues)) assert.ok(at >= s.start - 0.01 && at <= s.end, `${b.slug} ${s.type} ${c}`);
    if (b.tall) assert.ok(r.frames / 30 > 30 && r.frames / 30 < 75 && wordCount(b) >= 90, b.slug); else assert.ok(r.frames / 30 > 70, b.slug);
    const srt = urduSrt(r.scenes); assert.match(srt, /^1\n00:00:0\d,\d{3} --> 00:00:/); assert.ok(!/[{}]/.test(srt));
  }
});
test('every scene kind of the bank is drawn', () => {
  const wide = read('explainer/remotion/urdu/scenes.tsx') + read('explainer/remotion/urdu/more.tsx'), tall = read('explainer/remotion/urdu/tall.tsx');
  for (const b of URDU_BANK) for (const s of b.scenes) assert.match(wide, new RegExp(`\\b${s.type}: [A-Z]`), s.type);
  for (const b of URDU_SHORTS) for (const s of b.scenes) assert.match(tall, new RegExp(`\\b${s.type}: [A-Z]`), s.type);
  for (const f of ['Nastaliq', 'Atkinson', 'BarlowCondensed-Bold', 'PlexMono-Medium']) assert.ok(fs.existsSync(path.join(ROOT, `explainer/public/fonts/urdu/${f}.ttf`)));
});
test('UP14: a hanging render is stopped and tried once more; a second hang fails', async () => {
  const f = path.join(temp(), 'n').replace(/\\/g, '/'), log = () => {};
  const hang = `const fs=require('fs');const n=fs.existsSync('${f}');fs.writeFileSync('${f}','1');if(!n)setInterval(()=>{},1000)`;
  await guarded(process.execPath, ['-e', hang], 1500, { log });
  await assert.rejects(guarded(process.execPath, ['-e', 'setInterval(()=>{},1000)'], 400, { log }), /no result/);
  await assert.rejects(guarded(process.execPath, ['-e', 'process.exit(3)'], 5000, { log }), /code 3/);
});
test('UP13: the test run cannot upload', () => {
  const y = read('.github/workflows/urdu-dryrun.yml'), t = read('longvideo/urdu-try.mjs');
  assert.ok(!/schedule:|push:|YT_TOKEN|YOUTUBE_|DATABASE|contents: write/.test(y)); assert.ok(!/googleapis|uploadWithIntent|videos\.insert/.test(t));
});

test('UT1 to UT4: English titles, both languages in the description, mixed tags, and the old Urdu title still finds its script', () => {
  const urdu = /[\u0600-\u06FF]/;
  for (const bank of [URDU_BANK, URDU_SHORTS]) for (const b of bank) {
    assert.ok(!urdu.test(b.title) && /\| (Psychology in )?Urdu$/.test(b.title) && b.title.length <= 95, b.slug);
    assert.ok(b.aboutEn.length && !urdu.test(b.aboutEn.join('')) && urdu.test(b.about[0]), b.slug);
    const d = describe(b), t = mixedTags(b);
    assert.ok(d.startsWith(b.aboutEn[0]) && d.includes(b.about[0]) && !/[<>]/.test(d), b.slug);
    assert.ok(t.filter((x) => urdu.test(x)).length >= 2 && t.filter((x) => !urdu.test(x)).length >= 4 && t.join(',').length < 450, b.slug);
    assert.equal(byTitle(bank, b.title), b); assert.equal(byTitle(bank, b.old), b);
    assert.ok(!findDup(b.title, bank.filter((x) => x !== b).map((x) => x.title)), b.slug);
    if (!b.published) for (const used of [b.title, b.old, b.title.toUpperCase()]) assert.notEqual(nextUnused([b], [used]), b);
  }
  assert.equal(byTitle(URDU_BANK, ''), null);
  assert.equal(urduDocMeta(URDU_BANK[2].old).title, URDU_BANK[2].title); assert.equal(urduDocMeta(URDU_BANK[2].title).textLanguage, 'en');
});
test('UT5: the text fixer touches only our finished scripts, and nothing twice', () => {
  const v = (id, title) => ({ id, snippet: { title, description: 'old', tags: [], categoryId: '27' } });
  const plan = planTexts([v('a', URDU_BANK[0].old), v('b', 'Something else'), v('c', URDU_SHORTS[0].old)]);
  assert.deepEqual(plan.map((p) => p.id), ['a', 'c']); assert.equal(plan[0].snippet.title, URDU_BANK[0].title); assert.equal(plan[0].snippet.defaultAudioLanguage, 'ur');
  assert.deepEqual(planTexts(plan.map((p) => ({ id: p.id, snippet: p.snippet }))), []);
});
