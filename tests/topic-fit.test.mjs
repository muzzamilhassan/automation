// 2026-12-22 — documentary seeds must fit the channel's topic. On 20 Dec The
// Money Rulebook (personal finance) built a doc from "How to get INFINITE Money
// in GTA 6 (NEW) #gta6 #moneyglitch": the doc lane took the most-viewed unused
// trend video with no topic check. Spec + QA: docs/qa/seed-topic-fit-qa.md.
//
// Kits below are copies of the real channel kits (yt-mcp/studio-channels.json)
// so the test never depends on the registry, the network or the database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { topicFit, pickFittingSeed, fitLogLine } from '../lib/topic-fit.mjs';

const MR = {
  niche: 'Personal finance rules & money habits',
  niches: ['silent money habits', 'frugal living rules', 'debt snowball stories', 'budgeting psychology', 'first $100k blueprint', 'assets vs liabilities'],
  tags: ['personal finance', 'money tips', 'saving money', 'financial freedom', 'budgeting', 'wealth habits', 'money management', 'financial literacy', 'pay yourself first', 'money mindset', 'financial planning', 'build wealth'],
};
const AI = {
  niche: 'AI & future tech',
  niches: ['ai money and business', 'who pays for ai', 'rise and fall of ai companies', 'ai jobs and layoffs', 'chips and data centers'],
  tags: ['ai money', 'ai business', 'ai bubble', 'who pays for ai', 'ai companies', 'openai business', 'nvidia explained', 'data centers', 'ai jobs', 'ai economy', 'big tech', 'tech business', 'ai documentary', 'ai industry', 'business explained'],
};
const DFD = {
  niche: 'Old money habits & quiet wealth',
  niches: ['silent wealth standards', 'stealth wealth etiquette', 'generational wealth rules', 'taste over flash', 'quiet confidence habits'],
  tags: ['old money', 'old money habits', 'quiet luxury', 'old money aesthetic', 'generational wealth', 'elegance', 'classy lifestyle', 'wealth habits', 'success habits', 'old money rules', 'style', 'self improvement'],
};
const IC = {
  niche: 'Investing psychology & market wisdom',
  niches: ['warren buffett rules', 'market crashes & history', 'compounding secrets', 'investing psychology', 'risk management', 'value investing'],
  tags: ['investing', 'stock market', 'warren buffett', 'financial education', 'money mindset', 'compounding', 'value investing', 'market psychology', 'wealth building', 'finance', 'investment strategy', 'stock market for beginners'],
};
const QQ = {
  niche: 'Timeless wisdom, self-mastery & human psychology',
  niches: ['human psychology & respect', 'power of silence & solitude', 'dark psychology defense', 'samurai mindset & musashi', 'emotional detachment', 'stoic rules for modern life', 'carl jung shadow work'],
  tags: ['personal growth quotes', 'psychology insights', 'self mastery tips', 'timeless wisdom', 'motivational quotes daily', 'human behavior explained', 'mindset transformation', 'life lessons quotes', 'psychology facts', 'self improvement quotes'],
};

const GTA = 'How to get INFINITE Money in GTA 6 (NEW) #gta6 #moneyglitch';
const DEBT = 'How to pay off debt fast on a low income';
const v = (title, tags) => (tags ? { title, tags, views: 1 } : { title, views: 1 });

test('R1: the GTA money-glitch title is rejected for a finance kit', () => {
  const r = topicFit(v(GTA), MR);
  assert.equal(r.fit, false);
  assert.match(r.reason, /GTA/i);
});

test('R1: every off-niche marker family rejects, and "cheat sheet" does not', () => {
  const rejected = [
    ['Budget glitch nobody talks about in personal finance', /glitch/],
    ['Fortnite money tips for personal finance', /game title/],
    ['Minecraft frugal living rules', /game title/],
    ['Roblox budgeting', /game title/],
    ['Grand Theft Auto personal finance', /game title/],
    ['Call of Duty debt snowball', /game title/],
    ['Personal finance cheats they hide', /game/],
    ['Budgeting mod pack showcase', /game/],
    ['I PRANKED my wife with debt', /prank/],
    ['$10,000 GIVEAWAY personal finance', /giveaway/],
    ['Debt (Official Music Video)', /music video/],
    ['DOCTORX – LILY FLOWER (TUMSE PYAR HUA) | MV | OLD MONEY EP (2026)', /music video/],
    ['debt free 👍 #viral #viralreels #trending #Mindset #Discipline', /hashtag/],
  ];
  for (const [title, why] of rejected) {
    const r = topicFit(v(title), { ...MR, ...(/OLD MONEY/.test(title) ? DFD : {}) });
    assert.equal(r.fit, false, `rejected: ${title}`);
    assert.match(r.reason, why, `reason for: ${title}`);
  }
  assert.equal(topicFit(v('The budgeting cheat sheet for a low income'), MR).fit, true, 'a "cheat sheet" is not a game cheat');
});

test('R1: a marker in the tags alone rejects', () => {
  const r = topicFit(v('Infinite money method for personal finance', ['gta 6', 'money glitch']), MR);
  assert.equal(r.fit, false);
});

test('R2: a real finance title is kept for a finance kit', () => {
  assert.deepEqual(topicFit(v(DEBT), MR), { fit: true, reason: 'niche word "debt"' });
  assert.equal(topicFit(v('Why the debt snowball beats every payoff hack'), MR).fit, true);
  assert.equal(topicFit(v('7 Money Rules to Build Wealth in 2027'), MR).fit, true);
});

test('R2: the finance title is judged by the AI kit (rejected there), and an AI title is kept', () => {
  const r = topicFit(v(DEBT), AI);
  assert.equal(r.fit, false);
  assert.match(r.reason, /no niche word/);
  assert.equal(topicFit(v('Are You Ready For The AI Financial Meltdown Coming In 2027?'), AI).fit, true, '"ai" (two letters) counts');
  assert.equal(topicFit(v('Why Nvidia is worth more than every bank'), AI).fit, true);
});

test('R2: generic words alone never count; a full kit phrase does', () => {
  assert.equal(topicFit(v('How to get infinite money fast'), MR).fit, false, '"money" alone');
  assert.equal(topicFit(v('The 3 Japanese Money Rules That Make Life Richer'), MR).fit, false, 'money + rules + life are all generic');
  assert.equal(topicFit(v('8 Attractive Habits NOBODY Teaches Girls'), DFD).fit, false, '"habits" alone');
  assert.equal(topicFit(v('I Helped a 72-Year-Old Sweet Potato Seller with 2X Money 😱😱 #shorts'), DFD).fit, false, '"old" and "money" apart');
  const phrase = topicFit(v('POV: You adopted old money habits — And everything changed'), DFD);
  assert.equal(phrase.fit, true);
  assert.match(phrase.reason, /kit phrase "old money/);
});

test('R2: a niche word in the tags counts', () => {
  assert.equal(topicFit(v('What nobody tells you at 30', ['budgeting', 'money tips']), MR).fit, true);
  assert.equal(topicFit(v('What nobody tells you at 30', ['money tips']), MR).fit, true, 'a full kit phrase in a tag');
  assert.equal(topicFit(v('What nobody tells you at 30', ['money', 'tips']), MR).fit, false);
});

test('worked examples: real past seeds (docs/qa/seed-topic-fit-qa.md table)', () => {
  const cases = [
    [IC, 'What Happened to My GTA 6 Investment?', false],
    [MR, 'సింపుల్‌గా బ్రతుకు, హ్యాపీగా ఉండు!#telugushorts #motivation #moneytips #lifelessons#RamaSaai', false],
    [DFD, '5 Quiet Wealth Habits That Made Me Financially Free by 40', true],
    [IC, 'risk free 👍 #viral #viralreels #trending #Mindset #Discipline', false],
    [IC, 'Can you last 150 seconds? 📱 #Shorts', false],
    [IC, 'Stock Market is Falling: Should You Buy Stocks Now?', true],
    [IC, 'Remembering the life and legacy of billionaire investor Warren Buffett', true],
    [QQ, 'Musashi Never Lost a Duel, Then He Wrote Down His Secret', true],
    [QQ, 'Pov:- bro smartwork iQ 999+🤯 #selfimprovement #motivation #success #quotes #advice #shorts', false],
    [MR, '12 frugal rules that actually work (even if you\'re doing OK financially)', true],
    [MR, 'Why Your First $100K Is the Hardest #Shorts', true], // the kit's own "first $100k blueprint"
    [MR, 'How I saved $100k on an average salary', true],
  ];
  for (const [kit, title, fit] of cases) assert.equal(topicFit(v(title), kit).fit, fit, title);
});

test('R3: an empty kit vocabulary skips the niche check but keeps the hard reject', () => {
  for (const bare of [{ niche: '', niches: [], tags: [] }, { niche: 'Money & tips', niches: ['habits'], tags: ['success'] }]) {
    assert.equal(topicFit(v('Anything at all can be a story'), bare).fit, true, 'only generic words = no niche check');
    assert.equal(topicFit(v(GTA), bare).fit, false);
  }
  assert.equal(topicFit(v(GTA), {}).fit, false, 'no kit at all never throws');
});

test('R4: trend order is kept — the first fitting unused candidate wins', () => {
  const videos = [v(GTA), v('Roblox budgeting'), v(DEBT), v('Why the debt snowball beats every payoff hack')];
  const pick = pickFittingSeed(videos, [], MR);
  assert.equal(pick.seed.title, DEBT);
  assert.deepEqual(pick.offNiche.map((o) => o.title), [GTA, 'Roblox budgeting']);
});

test('R4: a used fitting seed is passed over; if all fitting are used, the first fitting one is reused (as before)', () => {
  const videos = [v(GTA), v(DEBT), v('Why the debt snowball beats every payoff hack')];
  assert.equal(pickFittingSeed(videos, [DEBT], MR).seed.title, 'Why the debt snowball beats every payoff hack');
  assert.equal(pickFittingSeed(videos, [DEBT, 'Why the debt snowball beats every payoff hack'], MR).seed.title, DEBT);
});

test('R5: every candidate rejected → no seed (the lane falls through to its evergreen theme)', () => {
  const pick = pickFittingSeed([v(GTA), v('Fortnite money tips')], [], MR);
  assert.equal(pick.seed, null);
  assert.equal(pick.offNiche.length, 2);
  assert.deepEqual(pickFittingSeed([], [], MR), { seed: null, offNiche: [] });
  assert.deepEqual(pickFittingSeed(undefined, undefined, MR), { seed: null, offNiche: [] });
});

test('R6: the log line names the count, the first skipped title and why; none-fit adds the fallback note', () => {
  const some = pickFittingSeed([v(GTA), v(DEBT)], [], MR);
  assert.equal(fitLogLine(some, 2), `[long] topic fit: skipped 1 of 2 trend videos as off-niche — first: "${GTA}" (game title "GTA")`);
  const none = pickFittingSeed([v(GTA)], [], MR);
  assert.equal(fitLogLine(none, 1), `[long] topic fit: skipped 1 of 1 trend videos as off-niche — first: "${GTA}" (game title "GTA") — none fit, using the evergreen niche angle`);
  assert.equal(fitLogLine(pickFittingSeed([v(DEBT)], [], MR), 1), null, 'nothing skipped = no line');
});

test('yt-deepdive picks the seed through the topic-fit gate, only on the trend path (R4–R6, R8)', () => {
  const src = fs.readFileSync('yt-deepdive.mjs', 'utf8').replace(/\r\n/g, '\n'); // CRLF checkouts on Windows
  const factory = src.indexOf('if (FACTORY_DOC_TOPIC) {');
  const trendCall = src.indexOf('const trend = await researchTrend(');
  const pickAt = src.indexOf('const pick = pickFittingSeed(trend.videos, usedLong, b);');
  const fallback = src.indexOf('if (!theme) {\n  // Last-resort evergreen angle');
  assert.ok(factory > -1 && trendCall > factory && pickAt > trendCall && fallback > pickAt, 'owner topic first, then trend → fit pick → evergreen fallback');
  assert.ok(src.includes("const { pickFittingSeed, fitLogLine } = await import('./lib/topic-fit.mjs');"));
  assert.match(src, /longSeed = pick\.seed;\n  const fitLine = fitLogLine\(pick, trend\.videos\.length\);\n  if \(fitLine\) console\.log\(fitLine\);/);
  assert.doesNotMatch(src, /longSeed = trend\.videos\.find/, 'the unchecked most-viewed pick is gone');
});

test('R7: researchTrend keeps the tags it already fetched — same 1 search + 1 videos.list call', async () => {
  const { google } = await import('googleapis');
  const { researchTrend } = await import('../trend-research.mjs');
  const calls = { search: 0, videos: 0 };
  const realYoutube = google.youtube;
  const cwd = process.cwd();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'topic-fit-'));
  fs.mkdirSync(path.join(tmp, 'yt-mcp'));
  google.youtube = () => ({
    search: { list: async () => { calls.search++; return { data: { items: ['a', 'b', 'c'].map((id) => ({ id: { videoId: id } })) } }; } },
    videos: {
      list: async () => {
        calls.videos++;
        return { data: { items: [
          { id: 'a', snippet: { title: GTA, channelTitle: 'G', tags: ['gta 6', 'money glitch'] }, statistics: { viewCount: '900' } },
          { id: 'b', snippet: { title: DEBT, channelTitle: 'D', tags: Array.from({ length: 20 }, (_, i) => `t${i}`) }, statistics: { viewCount: '500' } },
          { id: 'c', snippet: { title: 'No tags here', channelTitle: 'N' }, statistics: { viewCount: '100' } },
        ] } };
      },
    },
  });
  try {
    process.chdir(tmp);
    const trend = await researchTrend('fit-test', null, ['money tips']);
    assert.deepEqual(calls, { search: 1, videos: 1 }, 'no extra API calls or quota');
    assert.deepEqual(trend.videos[0].tags, ['gta 6', 'money glitch']);
    assert.equal(trend.videos[1].tags.length, 15, 'capped at 15 tags');
    assert.deepEqual(trend.videos[2].tags, []);
    assert.equal(pickFittingSeed(trend.videos, [], MR).seed.title, DEBT, 'the gate sees the real shape researchTrend returns');
  } finally {
    process.chdir(cwd);
    google.youtube = realYoutube;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
