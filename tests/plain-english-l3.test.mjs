// L3 plain English — everyday-word allow-list + one checked rewrite of the hard sentences
// (spec docs/superpowers/specs/2026-12-23-plain-english-l3.md, QA docs/qa/plain-english-l3-qa.md). No real model call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { levelOf, lemmaCandidates, measureEnglish, plainEnglishReport, WORDLIST, EVERYDAY_EXTRAS } from '../lib/plain-english.mjs';
import { parsePlainEnglishRewrite, kitFieldPatch, kitOnlySave, KIT_ONLY_KEYS } from '../studio/lib/channel-kit-fields.mjs';
import { registryToKit, mergeBrand } from '../lib/brand-resolve.mjs';
import { resolveStyle, styleBlock } from '../lib/script-styles.mjs';
import { saveGeneratedScript } from '../lib/review-seams.mjs';
import {
  rewritePlainEnglish, pickHardSentences, buildPlainRewritePrompt, checkRewrittenSentence, shouldRewrite,
  MAX_REWRITE_SENTENCES, PLAIN_REWRITE_VERSION,
} from '../lib/plain-english-rewrite.mjs';

const GLOSSARY = [{ term: 'stock', plain: 'a small piece of a company that you can buy' }];
const META = { script_style: { preset: 'finance-explainer', allow_imagine: false } };

// ---------------------------------------------------------------- A1/A2 allow-list
test('A1 everyday words missing from CEFR-J count as known: app(s), smartphone, subscribe(d)', () => {
  assert.equal(levelOf('app'), 'A2');
  assert.equal(levelOf('apps'), 'A2');
  assert.equal(levelOf('smartphone'), 'A2');
  assert.equal(levelOf('subscribe'), 'B1');
  assert.equal(levelOf('subscribed'), 'B1');
  assert.equal(measureEnglish('Open the app on your smartphone and subscribe.').coverage, 1);
  for (const [w, e] of Object.entries(EVERYDAY_EXTRAS)) assert.ok(e.level && e.reason && e.reason.length > 10, `${w} has a level and a reason`);
});

test('A2 the allow-list never changes the level of a word that is on CEFR-J', () => {
  const RANK = { A1: 1, A2: 2, B1: 3, B2: 4 };
  const cefrj = new Map();
  for (const [lvl, words] of Object.entries(WORDLIST.levels)) for (const w of words) cefrj.set(w, lvl);
  for (const w of Object.keys(EVERYDAY_EXTRAS)) assert.equal(cefrj.has(w), false, `${w} is already on CEFR-J`);
  // the oracle: the lowest CEFR-J level among a form's headwords — exactly the L1 rule, without the extras
  const oracle = (f) => lemmaCandidates(f).map((c) => cefrj.get(c)).filter(Boolean).sort((a, b) => RANK[a] - RANK[b])[0] || null;
  const forms = [...cefrj.keys()].flatMap((w) => [w, `${w}s`, `${w}ed`, `${w}ing`, `${w}ly`, `${w}er`, `${w}ers`]);
  for (const f of forms) {
    const want = oracle(f);
    if (want) assert.equal(levelOf(f), want, f);
  }
  assert.equal(levelOf('apply'), oracle('apply'), '"apply" does not borrow the level of "app"');
});

test('A3 an -ers word counts as known when its base word is: subscribers, savers, borrowers', () => {
  assert.equal(levelOf('subscribers'), 'B1', 'subscribers → subscriber → subscribe (allow-list)');
  assert.equal(levelOf("subscribers'"), 'B1');
  assert.equal(levelOf('smartphones'), 'A2');
  for (const w of ['savers', 'borrowers', 'earners', 'renters']) assert.ok(levelOf(w), `${w} → its base word is on CEFR-J`);
  assert.equal(levelOf('savers'), levelOf('save'));
  // a form with its own CEFR-J headword keeps that level, never its base word's ("investors" stays B2, not "invest")
  assert.equal(levelOf('investors'), levelOf('investor'));
  assert.equal(levelOf('teachers'), levelOf('teacher'));
  assert.equal(measureEnglish('Thank you to all our subscribers.').coverage, 1);
});

// ---------------------------------------------------------------- K1/K2 the kit switch
test('K1 plainEnglishRewrite accepts off, shadow, on or empty; refuses anything else', () => {
  for (const v of ['off', 'shadow', 'on']) assert.deepEqual(parsePlainEnglishRewrite(v), { ok: true, value: v });
  assert.deepEqual(parsePlainEnglishRewrite(null), { ok: true, value: null });
  assert.deepEqual(parsePlainEnglishRewrite(''), { ok: true, value: null });
  for (const bad of ['ON', 'enforce', true, 1, {}]) assert.match(parsePlainEnglishRewrite(bad).error, /plainEnglishRewrite/);
});

test('K1 it goes through the one-key kit save and the full save; a bad value is refused', () => {
  assert.ok(KIT_ONLY_KEYS.includes('plainEnglishRewrite'));
  assert.equal(kitOnlySave({ slug: 'investors-compass', kit: { plainEnglishRewrite: 'shadow' } }), true);
  assert.deepEqual(kitFieldPatch({ plainEnglishRewrite: 'shadow' }), { patch: { plainEnglishRewrite: 'shadow' } });
  assert.match(kitFieldPatch({ plainEnglishRewrite: 'yes' }).error, /plainEnglishRewrite/);
  assert.deepEqual(kitFieldPatch({ plainEnglish: 'B1' }).patch, { plainEnglish: 'B1' }, 'an L2 save never touches the rewrite mode');
});

test('K2 registryToKit carries the mode only when shadow or on; the merged brand keeps it', () => {
  assert.equal(registryToKit({ slug: 'x', kit: { plainEnglishRewrite: 'shadow' } }).plainEnglishRewrite, 'shadow');
  assert.equal(registryToKit({ slug: 'x', kit: { plainEnglishRewrite: 'on' } }).plainEnglishRewrite, 'on');
  assert.equal(registryToKit({ slug: 'x', kit: { plainEnglishRewrite: 'off' } }).plainEnglishRewrite, undefined);
  assert.equal(registryToKit({ slug: 'x', kit: {} }).plainEnglishRewrite, undefined);
  const merged = mergeBrand({ label: 'IC' }, registryToKit({ slug: 'x', kit: { plainEnglish: 'B1', plainEnglishRewrite: 'shadow' } }));
  assert.equal(merged.plainEnglishRewrite, 'shadow');
});

test('K2/D1 the style gets rewrite only with plain English on AND a mode; absent or off = exactly as before', () => {
  const l2 = resolveStyle(META, { plainEnglish: 'B1', glossary: GLOSSARY });
  assert.deepEqual(l2.plain_english, { level: 'B1', glossary: GLOSSARY });
  assert.deepEqual(resolveStyle(META, { plainEnglish: 'B1', glossary: GLOSSARY, plainEnglishRewrite: 'off' }), l2);
  assert.deepEqual(resolveStyle(META, { plainEnglish: 'B1', glossary: GLOSSARY, plainEnglishRewrite: null }), l2);
  const sh = resolveStyle(META, { plainEnglish: 'B1', glossary: GLOSSARY, plainEnglishRewrite: 'shadow' });
  assert.deepEqual(sh.plain_english, { level: 'B1', glossary: GLOSSARY, rewrite: 'shadow' });
  assert.equal(resolveStyle(META, { plainEnglishRewrite: 'on' }).plain_english, undefined, 'no rewrite without plain English');
  assert.equal(styleBlock(sh), styleBlock(l2), 'the writer instructions do not change');
});

// ---------------------------------------------------------------- the rewrite pass
const SCRIPT = () => ({
  title: 'Governance and You',
  intro: 'Good governance protects your money. You can save a little every week.',
  chapters: [
    { title: 'Oversight matters', text: 'Strong oversight stops scammers. Banks pay 4 percent on savings.', footage: ['bank building'] },
    { title: 'Held', text: 'Transparency matters more than speed. Keep your plan simple.', key_line: 'Transparency matters more than speed' },
  ],
  outro: 'Diversified investors sleep well. Thanks for watching.',
});
const GOOD = {
  'Good governance protects your money.': 'Good rules protect your money.',
  'Strong oversight stops scammers.': 'Strong checks stop people who steal money.',
  'Banks pay 4 percent on savings.': 'Banks pay 4 percent on the money you save.',
  'Diversified investors sleep well.': 'People who spread their money sleep well.',
};
const idsOf = (prompt) => [...prompt.matchAll(/^\[(s\d+)\][^\n]*?:: (.*)$/gm)].map((m) => ({ id: m[1], text: m[2] }));
const stub = (map, calls) => async (prompt) => {
  calls.push(prompt);
  const out = {};
  for (const { id, text } of idsOf(prompt)) out[id] = typeof map === 'function' ? map(text) : (map[text] ?? text);
  return JSON.stringify({ sentences: out });
};
const run = (mode, call, script = SCRIPT()) => {
  const report = plainEnglishReport(script, { level: 'B1', glossary: GLOSSARY });
  return rewritePlainEnglish({ script, mode, level: 'B1', glossary: GLOSSARY, report, call });
};

test('R1 nothing is sent when the mode is off or the script already passes', async () => {
  const calls = [];
  const off = await run('off', stub(GOOD, calls));
  assert.equal(off.status, 'off');
  const easy = { title: 'T', intro: 'You can save a little every week.', chapters: [{ title: 'a', text: 'Keep your plan simple.' }], outro: 'Thanks for watching.' };
  const r = await run('shadow', stub(GOOD, calls), easy);
  assert.equal(r.status, 'skipped');
  assert.equal(r.record.reason, 'no_warnings');
  assert.equal(r.script, easy);
  assert.equal(calls.length, 0);
  assert.equal(shouldRewrite({ warnings: [{ code: 'sentences_long' }] }), false, 'long sentences alone do not start it');
  assert.equal(shouldRewrite({ error: 'x' }), false);
  assert.equal(shouldRewrite({ warnings: [{ code: 'hard_words_high' }] }), true);
});

test('R2 only sentences with hard words are sent — never titles, easy sentences or the held line', () => {
  const t = pickHardSentences(SCRIPT(), { glossary: GLOSSARY });
  const texts = t.map((x) => x.text);
  assert.deepEqual(texts, ['Good governance protects your money.', 'Strong oversight stops scammers.', 'Banks pay 4 percent on savings.', 'Diversified investors sleep well.']);
  assert.deepEqual(t.map((x) => x.at), ['intro', 'ch1', 'ch1', 'outro']);
  assert.deepEqual(t[1].hard, ['oversight', 'scammers']);
  const prompt = buildPlainRewritePrompt(t, { glossary: GLOSSARY });
  assert.doesNotMatch(prompt, /Governance and You|Oversight matters|Transparency|Keep your plan/);
  assert.match(prompt, /stock/, 'the glossary terms are listed as allowed');
  assert.match(prompt, /number/i);
  const many = { title: 'T', intro: Array.from({ length: 50 }, (_, i) => `Governance step ${i + 1} protects you.`).join(' '), chapters: [], outro: '' };
  assert.equal(pickHardSentences(many, {}).length, MAX_REWRITE_SENTENCES);
  assert.equal(MAX_REWRITE_SENTENCES, 40);
});

test('R3/M1 shadow: one call, the rewrite and the numbers are stored, the ORIGINAL words publish', async () => {
  const calls = [];
  const orig = SCRIPT();
  const r = await run('shadow', stub(GOOD, calls), orig);
  assert.equal(calls.length, 1);
  assert.equal(r.calls, 1);
  assert.equal(r.status, 'kept');
  assert.equal(r.script, orig, 'shadow publishes the original object');
  assert.deepEqual(orig, SCRIPT(), 'the original is not changed');
  assert.equal(r.rewrittenScript.intro, 'Good rules protect your money. You can save a little every week.');
  const rec = r.record;
  assert.equal(rec.version, PLAIN_REWRITE_VERSION);
  assert.equal(rec.mode, 'shadow');
  assert.equal(rec.targets, 4);
  assert.equal(rec.changed, 4);
  assert.ok(rec.after.coverage > rec.before.coverage, JSON.stringify(rec));
  assert.ok(rec.after.aboveB1Share <= rec.before.aboveB1Share);
  assert.deepEqual(Object.keys(rec.before), ['coverage', 'aboveB1Share', 'sentences', 'warnings']);
  assert.deepEqual(rec.changes[0], { at: 'intro', before: 'Good governance protects your money.', after: 'Good rules protect your money.' });
});

test('M1 on: the rewritten words publish; titles, key lines and footage are untouched; the report is for the new words', async () => {
  const r = await run('on', stub(GOOD, []));
  assert.equal(r.status, 'kept');
  assert.equal(r.script, r.rewrittenScript);
  assert.equal(r.script.title, 'Governance and You');
  assert.equal(r.script.chapters[0].title, 'Oversight matters');
  assert.deepEqual(r.script.chapters[0].footage, ['bank building']);
  assert.equal(r.script.chapters[0].text, 'Strong checks stop people who steal money. Banks pay 4 percent on the money you save.');
  assert.equal(r.script.chapters[1].text, 'Transparency matters more than speed. Keep your plan simple.');
  assert.equal(r.script.chapters[1].key_line, 'Transparency matters more than speed');
  assert.equal(r.script.outro, 'People who spread their money sleep well. Thanks for watching.');
  assert.equal(r.report.metrics.coverage, r.record.after.coverage);
});

test('G1 a rewritten sentence that adds or drops a fact, or grows too much, keeps its original words', () => {
  const old = 'Banks pay 4 percent on savings.';
  assert.equal(checkRewrittenSentence(old, 'Banks pay 4 percent on the money you save.'), null);
  assert.match(checkRewrittenSentence(old, 'Banks pay 5 percent on the money you save.'), /new number/);
  assert.match(checkRewrittenSentence(old, 'Banks pay a little on the money you save.'), /dropped number 4/);
  assert.match(checkRewrittenSentence(old, 'Big banks like Chase pay 4 percent on savings.'), /new name/);
  assert.match(checkRewrittenSentence(old, 'Banks pay 4 percent, twice a year, on savings.'), /counting word "twice"/);
  assert.match(checkRewrittenSentence(old, 'Banks pay 4 percent on savings, a million people say.'), /number word/);
  assert.match(checkRewrittenSentence('Rules help.', 'Rules help. They keep you safe. They stop people who steal. They are good.'), /sentences/);
  assert.match(checkRewrittenSentence(old, 'Banks pay 4 percent on the money that you save in your account at the bank each and every month of the year.'), /length/);
  assert.match(checkRewrittenSentence(old, ''), /empty/);
  assert.match(checkRewrittenSentence('Strong oversight stops scammers.', 'Strong checks stop "people who lie to you for money".'), /quote/);
});

test('G1 bad sentences revert one by one; the good ones are kept', async () => {
  const r = await run('on', stub({ ...GOOD, 'Banks pay 4 percent on savings.': 'Banks pay 5 percent on the money you save.' }, []));
  assert.equal(r.status, 'kept');
  assert.equal(r.record.changed, 3);
  assert.deepEqual(r.record.reverted, [{ id: 's3', reason: 'new number 5' }]);
  assert.match(r.script.chapters[0].text, /Banks pay 4 percent on savings\./);
});

test('G2 no gain in known words → the whole rewrite is reverted', async () => {
  const r = await run('on', stub((t) => t.replace('Good governance', 'Good corporate governance'), []));
  assert.equal(r.status, 'reverted');
  assert.match(r.record.reason, /no_gain|no_change/);
  assert.equal(r.script.intro, SCRIPT().intro);
});

test('G2 too many new sentences → reverted', async () => {
  const split = (t) => `${GOOD[t] || t} It is true.`;
  const r = await run('on', stub(split, []));
  assert.equal(r.status, 'reverted');
  assert.equal(r.record.reason, 'sentence_count');
  assert.deepEqual(r.script, SCRIPT());
});

test('G2 a rewrite that adds a new warning is reverted', async () => {
  const near = { title: 'T', chapters: [], outro: '', intro: 'Good corporate governance means the people who run a company must tell you the truth about money. Strong oversight means someone checks the work of the people who run a company every single year. Clear transparency means you can see what a company does with the money you give to it.' };
  const long = (t) => (t.startsWith('Good corporate') ? 'Good rules for a company mean the people who run it must tell you the truth about money and about every risk they take with it.' : t);
  const r = await run('on', stub(long, []), near);
  assert.equal(r.status, 'reverted');
  assert.match(r.record.reason, /^new_warning sentences_long/);
  assert.ok(r.record.after.coverage > r.record.before.coverage, 'reverted even though more words are known');
  assert.equal(r.script, near);
});

test('G3 a provider outage, a non-JSON reply or a throw keeps the original script; no retry', async () => {
  let n = 0;
  const outage = async () => { n += 1; throw new Error('groq 429 / gemini 503'); };
  const orig = SCRIPT();
  const r = await run('on', outage, orig);
  assert.equal(n, 1, 'one call, no retry');
  assert.equal(r.status, 'failed');
  assert.match(r.record.reason, /429/);
  assert.equal(r.script, orig);
  const bad = await run('on', async () => 'sorry, I cannot help');
  assert.equal(bad.status, 'failed');
  assert.equal(bad.record.reason, 'reply_not_json');
  const weird = await rewritePlainEnglish({ script: { get intro() { throw new Error('boom'); } }, mode: 'on', report: { warnings: [{ code: 'hard_words_high' }] }, call: async () => '{}' });
  assert.equal(weird.status, 'failed');
  assert.match(weird.record.reason, /boom/);
});

// ---------------------------------------------------------------- M2/D1 storage and wiring
test('M2/D1 the rewrite is stored under plain_english.rewrite; without it the record is as before', async () => {
  const saved = [];
  const store = { async saveScript(f) { saved.push(f); return { ok: true, id: 's1' }; } };
  const base = { scriptStore: store, channelId: 'investors-compass', kind: 'doc', script: { hook: 'T', points: [{ title: 'a', line: 'b' }], closing: 'c' } };
  const pe = { version: 1, mode: 'warn', level: 'B1', warnings: [] };
  await saveGeneratedScript({ ...base, plainEnglish: pe });
  assert.deepEqual(saved[0].fullRenderInput.plain_english, pe);
  await saveGeneratedScript({ ...base, plainEnglish: { ...pe, rewrite: { version: 1, mode: 'shadow', status: 'kept' } } });
  assert.equal(saved[1].fullRenderInput.plain_english.rewrite.status, 'kept');
});

test('M3/D1 the lane: gated on the style, shared router, cooldown after a call, original kept unless on + kept', () => {
  const dd = fs.readFileSync(new URL('../yt-deepdive.mjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(dd, /plainEnglishRewrite: b\.plainEnglishRewrite/);
  const gate = dd.indexOf('if (DOC_STYLE?.plain_english?.rewrite');
  const report = dd.indexOf('const plainEnglishRecord = plainEnglishReport(');
  const call = dd.indexOf("routeAndCall('script-gen', { slug, jobId: `plain-english:${slug}:${today()}`");
  const cool = dd.indexOf('if (plainRewrite.calls > 0) await new Promise((r) => setTimeout(r, Number(process.env.QUALITY_COOLDOWN_MS ?? 60000)));');
  const apply = dd.indexOf("if (plainRewrite.mode === 'on' && plainRewrite.status === 'kept')");
  const save = dd.indexOf('const docDupGen = findDup(script.title');
  assert.ok(report > 0 && gate > report && call > gate && cool > call && apply > cool && save > apply, `${report} ${gate} ${call} ${cool} ${apply} ${save}`);
  assert.match(dd, /plainEnglish: DOC_STYLE\?\.plain_english \? plainEnglishStored : null,/);
});
