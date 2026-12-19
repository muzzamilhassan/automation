import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseSrt } from '../lib/srt.mjs';
import { candidateWindows, parseSelection, pickTitles, cuesToWords, cardSvg, nextUnposted, titleProblems } from '../lib/clipper.mjs';
import { checkSentence } from '../lib/claim-check.mjs';

function srtFixture() {
  // 6 cues, ~10s total — times in seconds
  const cues = [];
  for (let i = 0; i < 6; i++) {
    cues.push({ start: i * 10 + 0.5, end: i * 10 + 9.5, text: `Sentence number ${i + 1} of the documentary.` });
  }
  return { cues, srt: null };
}

test('candidateWindows builds 20-60s candidates from cues with joined text', () => {
  const { cues } = srtFixture();
  const wins = candidateWindows(cues, { minDur: 20, maxDur: 60, stepCues: 2 });
  assert.ok(wins.length >= 2, 'a 60s timeline yields several candidates');
  for (const w of wins) {
    assert.ok(w.durSec >= 20, `window >= 20s (got ${w.durSec})`);
    assert.ok(w.durSec <= 60, `window <= 60s (got ${w.durSec})`);
    assert.ok(w.text.length > 0, 'window carries its transcript');
  }
  assert.match(wins[0].text, /^Sentence number 1/, 'first window starts at the first cue');
});

test('candidateWindows on a short timeline yields at least one window when minDur relaxed', () => {
  const cues = [{ start: 0.5, end: 9.5, text: 'Only one sentence here.' }];
  const wins = candidateWindows(cues, { minDur: 5, maxDur: 60, stepCues: 1 });
  assert.equal(wins.length, 1);
  assert.equal(wins[0].durSec, 9);
});

test('parseSelection extracts ranked picks from messy LLM output and validates indexes', () => {
  const wins = [ { i: 0 }, { i: 1 }, { i: 2 } ];
  const llm = `Here are my picks:\n\`\`\`json\n{"picks":[{"index":2,"title":"The Lie About Discipline","altTitle":"Why Discipline Feels Impossible"},{"index":0,"title":"How It Really Started","altTitle":"The Origin Nobody Tells"}]}\n\`\`\`\nHope this helps!`;
  const picks = parseSelection(llm, wins);
  assert.deepEqual(picks.map((p) => p.index), [2, 0], 'ranked order preserved');
  assert.equal(picks[0].title, 'The Lie About Discipline');
});

test('parseSelection drops invalid indexes and returns [] on garbage', () => {
  const wins = [ { i: 0 } ];
  assert.deepEqual(parseSelection('{"picks":[{"index":9,"title":"x"}]}', wins), [], 'index beyond windows is dropped');
  assert.deepEqual(parseSelection('no json at all', wins), []);
  assert.deepEqual(parseSelection('{"picks":[]}', wins), []);
});

test('pickTitles prefers title, falls back to altTitle, rejects dup titles', () => {
  const recent = ['The Lie About Discipline | Investing Psychology'];
  const picks = [
    { index: 0, title: 'The Lie About Discipline', altTitle: 'Why Discipline Feels Impossible' },
    { index: 1, title: 'Fresh Angle Title', altTitle: 'Another Fresh Angle' },
    { index: 2, title: 'Investing Psychology', altTitle: 'The Lie About Discipline' },
  ];
  const out = pickTitles(picks, recent, (a, b) => a.includes(b) || b.includes(a));
  assert.equal(out[0].title, 'Why Discipline Feels Impossible', 'dup title swapped for altTitle');
  assert.equal(out[1].title, 'Fresh Angle Title', 'clean title kept');
  assert.equal(out[2], undefined, 'clip whose both titles dup is rejected');
});

test('cuesToWords re-times cues into word timestamps relative to the clip start', () => {
  const cues = [{ start: 130, end: 134, text: 'Two words here' }];
  const words = cuesToWords(cues, 128); // clip starts at 128s -> cue lands at 2s..6s
  assert.equal(words.length, 3);
  assert.equal(words[0].w, 'Two');
  assert.ok(words[0].s >= 2 && words[0].s < 2.5, 'first word near clip-relative 2s');
  assert.ok(words[2].s > words[1].s && words[2].s < 6, 'last word starts inside the cue span');
});

test('cardSvg renders a 1080x1920 branded title card with the clip title', () => {
  const svg = cardSvg({ title: 'The Lie About Discipline', brand: 'MONEY RULEBOOK', subline: 'How money evolved', accent: '#C1272D', bg: '#120808' });
  assert.match(svg, /width="1080"/);
  assert.match(svg, /height="1920"/);
  assert.match(svg, /The Lie About/, 'title line 1 (long titles wrap by design)');
  assert.match(svg, /Discipline/, 'title line 2');
  assert.match(svg, /MONEY RULEBOOK/);
});

test('nextUnposted returns the first unposted clip whose title passes the live dup gate', () => {
  const clips = [
    { part: 1, title: 'Already Posted', postedAt: '2026-10-19T10:00:00Z' },
    { part: 2, title: 'Dup With Live Upload' },
    { part: 3, title: 'Fresh Clip' },
  ];
  const live = ['Dup With Live Upload | Investing Psychology'];
  const pick = nextUnposted(clips, live, (a, b) => a.includes(b) || b.includes(a));
  assert.ok(pick, 'a clip is found');
  assert.equal(pick.clip.title, 'Fresh Clip');
  assert.equal(pick.skipped.length, 2, 'posted + dup clips are reported as skipped');
});

test('nextUnposted returns null (with skips) when the queue is exhausted', () => {
  const clips = [
    { part: 1, title: 'A', postedAt: 'x' },
    { part: 2, title: 'B', postedAt: 'y' },
  ];
  const pick = nextUnposted(clips, [], (a, b) => false);
  assert.equal(pick, null);
});

// docs/qa/facts-first-qa.md C1 — a clip title says only what the clip says
test('C1: clip titles may only use numbers the clip speaks; an invented one falls back to altTitle or drops the clip', () => {
  const text = 'He waited forty eight hours before every purchase, and his card debt fell by 27 percent over the year.';
  assert.deepEqual(titleProblems('Wait 48 Hours, Cut Card Debt 27%', text, checkSentence), []);
  assert.ok(titleProblems('48-Hour Wait Adds $3,500 in 5 Years', text, checkSentence).length, 'money and years never said');
  assert.ok(titleProblems('Say Asset 3x Per Meeting = 15% Faster Growth', text, checkSentence).length);
  const ok = (t) => titleProblems(t, text, checkSentence).length === 0;
  const out = pickTitles([
    { index: 0, title: 'Adds $3,500 in 5 Years', altTitle: 'The 48-Hour Rule That Shrank His Card Debt' },
    { index: 1, title: 'Gains 15% Faster', altTitle: 'Saves $9,000' },
  ], [], () => false, ok);
  assert.deepEqual(out.map((p) => p.title), ['The 48-Hour Rule That Shrank His Card Debt']);
});

// 2026-11-27: clip Shorts used ~70% black bars; the frame is filled now
test('clip Shorts fill the 9:16 frame: blurred moment behind, title kept on top, captions below the moment', async () => {
  const { clipFilter, CLIP_LAYOUT } = await import('../longvideo/shorts-clips.mjs');
  const { headerSvg } = await import('../lib/clipper.mjs');
  const f = clipFilter('C:/tmp/cap.ass');
  assert.match(f, /crop=1080:1920,setsar=1,boxblur/);
  assert.doesNotMatch(f, /pad=1080:1920/, 'no black bars');
  assert.match(f, new RegExp(`overlay=0:${CLIP_LAYOUT.videoY}`));
  assert.ok(f.includes("subtitles='C"+String.fromCharCode(92)+":/tmp/cap.ass'"), 'the drive colon is escaped for ffmpeg');
  assert.ok(CLIP_LAYOUT.captionY > CLIP_LAYOUT.videoY + 608, 'captions sit below the 16:9 moment');
  const svg = headerSvg({ title: 'The 48-Hour Rule That Shrank His Card Debt And More Words Here', brand: 'MR' });
  const ys = [...svg.matchAll(/y="(\d+)"/g)].map((m) => Number(m[1]));
  assert.ok(Math.max(...ys) < CLIP_LAYOUT.videoY, 'the title ends above the moment');
});

// Research for Shorts (owner 2026-12-19: "turn on research mode for all templates' Shorts too"; chose
// research-led clip titles): the source documentary's saved audience brief steers moment picks and titles.
test('clipBriefLines: only real viewer questions + the angle; says they are not facts; empty without a brief', async () => {
  const { clipBriefLines } = await import('../lib/clipper.mjs');
  assert.equal(clipBriefLines(null), '');
  assert.equal(clipBriefLines({ questions: [{ text: 'made up?', kind: 'hypothesis' }] }), '');
  const out = clipBriefLines({
    questions: [{ text: 'How do you track the expenses?', kind: 'observed' }, { text: 'Invented question', kind: 'hypothesis' }],
    recommended_angle: { text: 'a low-maintenance weekly check-in', kind: 'hypothesis' },
  });
  assert.match(out, /How do you track the expenses\?/);
  assert.doesNotMatch(out, /Invented question/);
  assert.match(out, /a low-maintenance weekly check-in/);
  assert.match(out, /not facts/i);
  assert.match(out, /only numbers and names spoken in the segment/i);
});

test('scriptForDoc: the newest saved script whose title matches the clipped documentary (title suffixes allowed)', async () => {
  const { scriptForDoc } = await import('../lib/clipper.mjs');
  const { isDupTitle } = await import('../lib/dup-gate.mjs');
  const rows = [{ title: 'Deliberate practice beats easy repetition', brief: { a: 1 } }, { title: 'How Early Arrival Secures Quiet Wealth', brief: { a: 2 } }];
  assert.deepEqual(scriptForDoc(rows, 'How Early Arrival Secures Quiet Wealth | Old Money Philosophy', isDupTitle)?.brief, { a: 2 });
  assert.equal(scriptForDoc(rows, 'A completely different episode about taxes', isDupTitle), null);
});

test('wiring: the clips lane adds the brief to the ranking prompt only when the template turns research on', () => {
  const src = fs.readFileSync(new URL('../longvideo/shorts-clips.mjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const gate = src.indexOf("resolveQuality(REGISTRY_META[clipTemplateId]).research === 'on'");
  const prompt = src.indexOf('const rankingPrompt = ');
  assert.ok(gate > 0 && gate < prompt, 'the brief is looked up before the prompt is built');
  assert.match(src, /\$\{clipBrief \? `\\n\$\{clipBrief\}` : ''\}/);
});

test('clipBriefLines: an angle without questions never prints an empty "what viewers ask" heading', async () => {
  const { clipBriefLines } = await import('../lib/clipper.mjs');
  const out = clipBriefLines({ questions: [], recommended_angle: { text: 'status signalling, not manners' } });
  assert.doesNotMatch(out, /WHAT VIEWERS ASK/);
  assert.match(out, /status signalling, not manners/);
  assert.doesNotMatch(out, /answer one of these questions/);
});

// Packaged clip titles (owner 2026-12-19: "turn on packaging on mode for clip titles too"): typed variants per clip,
// each held to the long-video title checks against the clip's own words; the best two lead the existing dup/grounded pick.
test('parseSelection keeps typed title variants only when the model sends them', () => {
  const wins = [{ i: 0, text: 'a' }];
  const [p] = parseSelection('{"picks":[{"index":0,"title":"T","altTitle":"A","titles":[{"text":" One ","type":"search"},{"text":3},{"text":"Two","type":"story"}]}]}', wins);
  assert.deepEqual(p.titles, [{ text: 'One', type: 'search' }, { text: 'Two', type: 'story' }]);
  const [q] = parseSelection('{"picks":[{"index":0,"title":"T","altTitle":"A"}]}', wins);
  assert.equal(Object.hasOwn(q, 'titles'), false, 'no titles key when none were sent');
});

test('packClipPick: the first two variants that pass lead; none passing keeps the original titles', async () => {
  const { packClipPick } = await import('../lib/clipper.mjs');
  const { checkTitleAgainst } = await import('../lib/packaging.mjs');
  const clip = 'Wealthy families arrive early because the first minutes decide who controls the room. Being early is quiet power.';
  const pick = { index: 0, title: 'Orig', altTitle: 'Orig Alt', titles: [
    { text: 'You Won\'t Believe Why The Rich Arrive Early!!!', type: 'curiosity' },
    { text: 'Why Wealthy Families Arrive Early', type: 'search' },
    { text: 'Arrive 30 Minutes Early To Control The Room', type: 'problem' },
    { text: 'Quiet Power: Who Controls The Room', type: 'story' },
  ] };
  const out = packClipPick(pick, clip, checkTitleAgainst);
  assert.equal(out.title, 'Why Wealthy Families Arrive Early');
  assert.equal(out.altTitle, 'Quiet Power: Who Controls The Room');
  assert.equal(out.titleType, 'search');
  assert.equal(out.packaged, true);
  const none = packClipPick({ ...pick, titles: [pick.titles[0], pick.titles[2]] }, clip, checkTitleAgainst);
  assert.equal(none.title, 'Orig');
  assert.equal(none.packaged, false);
  assert.equal(packClipPick({ index: 0, title: 'Orig', altTitle: 'B' }, clip, checkTitleAgainst).title, 'Orig');
});

test('wiring: typed clip titles only when the template has packaging on', () => {
  const src = fs.readFileSync(new URL('../longvideo/shorts-clips.mjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(src, /clipPackaging = resolveQuality\(REGISTRY_META\[clipTemplateId\]\)\.packaging === 'on'/);
  assert.match(src, /\$\{clipPackaging \? CLIP_TITLES_ASK : ''\}/);
  assert.match(src, /clipPackaging \? picked\.map\(\(p\) => packClipPick\(p, windows\[p\.index\]\?\.text, checkTitleAgainst, \{ enforce: clipEnforce \}\)\) : picked/);
});

// Enforced clip titles (owner 2026-12-19: "turn on enforce mode for clip titles too"): only titles that pass the
// packaging checks may go out; a clip whose candidates all fail is skipped.
test('packClipPick enforce: originals must pass too; nothing passing → the clip is dropped', async () => {
  const { packClipPick, pickTitles } = await import('../lib/clipper.mjs');
  const { checkTitleAgainst } = await import('../lib/packaging.mjs');
  const { isDupTitle } = await import('../lib/dup-gate.mjs');
  const clip = 'Wealthy families arrive early because the first minutes decide who controls the room. Being early is quiet power.';
  const failing = { index: 0, title: 'You Won\'t Believe This!!!', altTitle: 'Arrive 30 Minutes Early', titles: [{ text: 'SHOCKING Secret Of The Rich', type: 'curiosity' }] };
  const dropped = packClipPick(failing, clip, checkTitleAgainst, { enforce: true });
  assert.equal(dropped.rejected, true);
  assert.equal(pickTitles([dropped], [], isDupTitle).length, 0, 'a dropped clip never reaches the queue');
  const prefer = packClipPick(failing, clip, checkTitleAgainst);
  assert.equal(prefer.title, failing.title, 'prefer mode keeps the original as before');
  const originalOk = packClipPick({ index: 0, title: 'Why Wealthy Families Arrive Early', altTitle: 'Bad!!!' }, clip, checkTitleAgainst, { enforce: true });
  assert.equal(originalOk.title, 'Why Wealthy Families Arrive Early');
  assert.equal(originalOk.altTitle, '', 'a failing original is never a fallback under enforce');
  assert.equal(originalOk.rejected, undefined);
});

test('owner 2026-12-19: clip titles enforced on every assignable template; schema knows the field', async () => {
  const { REGISTRY_META } = await import('../studio/lib/template-registry.data.js');
  const { resolveQuality } = await import('../lib/script-styles.mjs');
  const { validateQuality } = await import('../studio/lib/script-style-schema.mjs');
  for (const [id, m] of Object.entries(REGISTRY_META)) if (m) assert.equal(resolveQuality(m).clip_titles, m.deprecated ? 'prefer' : 'enforce', id);
  assert.deepEqual(validateQuality({ mode: 'off', clip_titles: 'enforce' }), []);
  assert.ok(validateQuality({ mode: 'off', clip_titles: 'strict' }).length);
  const src = fs.readFileSync(new URL('../longvideo/shorts-clips.mjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(src, /clipEnforce = clipPackaging && resolveQuality\(REGISTRY_META\[clipTemplateId\]\)\.clip_titles === 'enforce'/);
  assert.match(src, /packClipPick\(p, windows\[p\.index\]\?\.text, checkTitleAgainst, \{ enforce: clipEnforce \}\)/);
});

// Clip descriptions and tags (owner 2026-12-19: "turn on descriptions and tags for clips too").
test('clipSeo: the clip\'s own first sentence, the doc\'s checked tags (clip-related first), ≤3 hashtags', async () => {
  const { clipSeo } = await import('../lib/clipper.mjs');
  const doc = { tags: ['quiet wealth', 'vienna mansions', 'early arrival', 'unbranded fashion'], hashtags: ['#QuietWealth', '#OldMoney', '#Wealth', '#Extra'] };
  const s = clipSeo({ clipText: '  Wealthy families arrive early.   Being early is quiet power. ', docPackaging: doc });
  assert.equal(s.lead, 'Wealthy families arrive early.');
  assert.deepEqual(s.tags.slice(0, 2), ['quiet wealth', 'early arrival'], 'tags the clip talks about come first');
  assert.equal(s.tags.length, 4, 'the rest of the doc tags follow');
  assert.deepEqual(s.hashtags, ['#QuietWealth', '#OldMoney', '#Wealth']);
  assert.equal(clipSeo({ clipText: 'x', docPackaging: null }), null);
});

test('clipDescription: title, the clip\'s own line, the documentary link, subscribe, hashtags — no "daily" promise', async () => {
  const { clipDescription } = await import('../lib/clipper.mjs');
  const d = clipDescription({ title: 'Why Wealthy Families Arrive Early', seo: { lead: 'Wealthy families arrive early.', tags: [], hashtags: ['#QuietWealth'] }, docTitle: 'How Early Arrival Secures Quiet Wealth', label: 'Debt-Free Doctrine' });
  assert.deepEqual(d.split('\n'), ['Why Wealthy Families Arrive Early', '', 'Wealthy families arrive early.', '', 'From our documentary "How Early Arrival Secures Quiet Wealth". Watch the full episode on the channel.', 'Subscribe to Debt-Free Doctrine for more.', '#QuietWealth']);
  assert.doesNotMatch(d, /daily/i);
});

test('wiring: clips get seo at cut time when packaging is on, and the upload uses it (older queue entries unchanged)', () => {
  const src = fs.readFileSync(new URL('../longvideo/shorts-clips.mjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(src, /\.\.\.\(clipPackaging && docPackagingRec \? \{ seo: clipSeo\(\{ clipText: w\.text, docPackaging: docPackagingRec \}\) \} : \{\}\)/);
  assert.match(src, /const clipDescText = clip\.seo \? clipDescription\(/);
  assert.match(src, /const clipTags = clip\.seo\?\.tags\?\.length >= 3 \? clip\.seo\.tags : \(b\.tags \|\| \[\]\)\.slice\(0, 12\);/);
  assert.match(src, /tags: clipTags, categoryId: '27'/);
});
