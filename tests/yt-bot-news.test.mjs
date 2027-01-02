// docs/superpowers/specs/2027-01-01-ai-bill-news-niche.md (NW1 to NW12). No network, no AI.
import { thumbFor } from '../channels/yt-bot/thumbnails.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SITES, readSites, robotsAllow } from '../channels/yt-bot/news/sources.mjs';
import { pickStories, sameStory, duePillar, pillarOf, newsTurn, chooseStories } from '../channels/yt-bot/news/pick.mjs';
import { storyFacts, articleText, hubSources } from '../channels/yt-bot/news/facts.mjs';
import { newsShortProblems, newsShortPrompt, writeNewsShort, unsupported, copied, sourceLines, thumbScenes } from '../channels/yt-bot/news/write.mjs';

const NOW = Date.parse('2027-01-02T08:00:00Z'); const H = 3600e3;
const site = (pages) => async (url) => { const t = pages[url]; return { ok: t !== undefined, text: async () => t }; };
const item = (title, x = {}) => ({ title, url: `https://example.com/${encodeURIComponent(title)}`, date: NOW - 5 * H, summary: '', site: 'a', finder: true, own: null, ...x });

test('NW1: the seven sites of the owner, each read in its own shape; a broken one does not stop the rest', async () => {
  assert.deepEqual(SITES.map((s) => s.id), ['aiexplorershub', 'cyberstack', 'openai', 'huggingface', 'deepmind', 'anthropic', 'meta']);
  const rss = '<rss><item><title><![CDATA[A new chat app &amp; you]]></title><link>https://openai.com/index/new</link><pubDate>Fri, 01 Jan 2027 10:00:00 GMT</pubDate><description>Short text</description></item></rss>';
  const r = await readSites({ robots: new Map(), fetchImpl: site({
    'https://openai.com/news/rss.xml': rss, 'https://aiexplorershub.com/rss.xml': '',
    'https://cyberstack.org/dailystack': '<article class="ds-item" id="x"><span class="ds-tag">Scams</span><h3><a href="https://news.example/a" rel="x">Fake delivery texts steal cards</a></h3><p>Thousands got one.</p><time datetime="2026-12-31T17:17:01+00:00">1 Jan</time></article>',
    'https://www.anthropic.com/news': '<div>Dec 21, 2026</div><a class="t" href="/news/speed-limit"><h3>Piloting a speed limit</h3></a><a href="/news/speed-limit"><p>What we learned.</p></a>',
    'https://ai.meta.com/blog/': '<a href="https://ai.meta.com/blog/robots/" x="1">A robot arm that helps people eat</a></div><div>Jul 27, 2026</div>' }) });
  assert.equal(r.sites.huggingface, 'no answer'); assert.equal(r.sites.deepmind, 'no answer');
  const by = (id) => r.items.find((x) => x.site === id);
  assert.equal(by('openai').title, 'A new chat app & you'); assert.equal(by('openai').own, 'OpenAI');
  assert.equal(by('cyberstack').url, 'https://news.example/a'); assert.equal(by('cyberstack').date, Date.parse('2026-12-31T17:17:01Z'));
  assert.equal(by('anthropic').url, 'https://www.anthropic.com/news/speed-limit'); assert.equal(new Date(by('anthropic').date).getFullYear(), 2026);
  assert.equal(new Date(by('meta').date).getMonth(), 6);
});
test('NW2, NW3: old, undated, forbidden and foreign subjects are left out, each with its reason', () => {
  const { stories, out } = pickStories([item('New AI app reads your photos'), item('AI app reads old letters', { date: NOW - 80 * H }), item('AI helper learns songs', { date: null }),
    item('Hacker attack kills patient in hospital'), item('Senator wants new AI law'), item('AI chip maker shares jump after deal'), item('Phone maker reportedly plans AI glasses'), item('unslothai/unsloth'), item('Best soup of the year'), item('AI drones change the war')], { now: NOW });
  assert.deepEqual(stories.map((s) => s.title), ['New AI app reads your photos']);
  assert.deepEqual(out.map((x) => x.why), ['too old', 'no date', 'death or violence', 'politics', 'money tips', 'rumour', 'a program, not a story', 'not our subject', 'war']);
});
test('NW4, NW9: two headlines of one event are one story and rank higher; a told one is not told again', () => {
  const a = 'Dutch court bans Meta smart glasses'; const b = 'Meta smart glasses banned by Dutch court over privacy';
  assert.ok(sameStory(a, b)); assert.ok(!sameStory(a, 'Dutch court fines phone company'));
  const { stories } = pickStories([item('New AI app reads your photos'), item(a), item(b, { site: 'b' })], { now: NOW });
  const court = stories.find((s) => s.title === a);
  assert.equal(stories.length, 2); assert.equal(court.links.length, 2); assert.equal(court.pillar, 'rules');
  assert.ok(court.score > pickStories([item(a)], { now: NOW }).stories[0].score);
  assert.equal(pickStories([item(a)], { now: NOW, told: [b] }).stories.length, 0);
});
test('the subject that is behind its share comes next; the AI choice falls back to the score', async () => {
  assert.equal(duePillar([]), 'bill'); assert.equal(duePillar(['bill', 'bill', 'ai']), 'cyber');
  const s = ['a', 'b', 'c'].map((t) => ({ title: t }));
  assert.deepEqual((await chooseStories(s, async () => ({ best: [3, 1, 9, 3] }))).map((x) => x.title), ['c', 'a']);
  assert.equal((await chooseStories(s, async () => null)).length, 3); assert.equal((await chooseStories(s, async () => ({ best: [] }))).length, 0);
});

test('NW13, NW14: the bill behind AI is the main subject; tech news is at most one Short in four', () => {
  for (const t of ['ChatGPT raises the price of its plan', 'AI data centers push up electricity bills', 'Who pays for the water AI drinks?']) assert.equal(pillarOf({ title: t }), 'bill', t);
  assert.equal(pillarOf({ title: 'Scam texts cost phone owners millions' }), 'cyber'); assert.equal(pillarOf({ title: 'New AI app reads your photos' }), 'ai');
  const { stories } = pickStories([item('New AI app reads your photos'), item('AI data centers push up electricity bills')], { now: NOW });
  assert.equal(stories[0].pillar, 'bill');
  const last = []; for (let i = 0; i < 12; i++) last.push(newsTurn(last) ? 'news' : 'main');
  assert.equal(last.filter((k) => k === 'news').length, 3); assert.equal(newsTurn([]), false); assert.equal(newsTurn(['main', 'news', 'main', 'main']), false);
});

const P = (i) => `<p>Sentence number ${i} says that the company changed its privacy rules for every player in the world.</p>`;
const ARTICLE = `<header><p>Menu text that is long enough to be taken for a real paragraph here.</p></header><article>${[1, 2, 3, 4, 5].map(P).join('')}<p>Subscribe to our newsletter to read more stories like this one every day.</p></article>`;
test('NW5: facts are copied from the article itself, and the hub leads to its original reports', async () => {
  assert.ok(!/Menu text/.test(articleText(ARTICLE)));
  const hub = '<p class="eh-sources">Sources <a href="https://one.example/a">One</a>, <a href="https://two.example/b">Two</a>, <a href="https://x.com/c">X</a></p>';
  assert.equal(hubSources(hub).length, 3);
  const pack = await storyFacts({ links: [{ url: 'https://aiexplorershub.com/news/x/' }] }, { robots: new Map(), fetchImpl: site({ 'https://aiexplorershub.com/news/x/': hub, 'https://one.example/a': ARTICLE, 'https://two.example/b': ARTICLE, 'https://x.com/c': ARTICLE }) });
  assert.deepEqual(pack.hosts, ['one.example', 'two.example']); assert.equal(pack.facts.length, 10);
  assert.ok(pack.facts.every((f) => ARTICLE.includes(f.text)));
});
test('NW6: a page that forbids reading is not read', async () => {
  const robots = 'User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nDisallow: /private\nAllow: /private/open\nDisallow: /*.pdf$';
  assert.ok(robotsAllow(robots, '/news')); assert.ok(!robotsAllow(robots, '/private/x')); assert.ok(robotsAllow(robots, '/private/open/1')); assert.ok(!robotsAllow(robots, '/a/b.pdf')); assert.ok(robotsAllow(null, '/x'));
  const pack = await storyFacts({ links: [{ url: 'https://no.example/a' }] }, { robots: new Map(), fetchImpl: site({ 'https://no.example/robots.txt': 'User-agent: *\nDisallow: /', 'https://no.example/a': ARTICLE }) });
  assert.equal(pack.facts.length, 0);
});

const STORY = { title: 'Dutch court bans Meta smart glasses', own: null, pillar: 'rules', links: [] };
const PACK = { hosts: ['one.example'], sources: [{ host: 'one.example', url: 'https://one.example/a' }], facts: [{ host: 'one.example', text: 'A Dutch court ruled that Meta must stop selling its smart glasses in the Netherlands until people nearby can see when they are filmed.' }, { host: 'one.example', text: 'The company has 30 days to appeal.' }] };
const GOOD = ['Would you notice if a pair of glasses filmed you?', 'A court thinks you would not.', 'Think of a friend who holds up a phone.', 'You see the phone, so you know.', 'You can smile, or you can walk away.', 'Now the camera sits in normal glasses.', 'You see nothing at all.', 'That is what a Dutch court looked at.', 'It said Meta must stop selling these glasses there.', 'The stop stays until you can see that you are filmed.',
  'Meta can still fight this.', 'It has thirty days to do that.', 'So what does this mean for you?', 'In other countries nothing changes for now.', 'But look at the glasses of the person in front of you.', 'A small light can mean the camera is on.', 'If you are not sure, just ask.', 'And if you own such glasses, tell people first.', 'A camera should never be a secret.'];
const ok = { title: 'Are Those Glasses Filming You?', says: GOOD };
test('NW7, NW8: a good Short passes; copied text, a foreign number or name, and "today" are refused', () => {
  assert.deepEqual(newsShortProblems(ok, STORY, PACK), []);
  const bad = (line) => newsShortProblems({ ...ok, says: [...GOOD.slice(0, -1), line] }, STORY, PACK).join(' | ');
  assert.match(bad('Meta must stop selling its smart glasses in the Netherlands until people see.'), /copied/);
  assert.match(bad('It sold ninety million glasses.'), /number that is not/); assert.match(bad('Even Samsung is worried.'), /name that is not/); assert.match(bad('It happened today.'), /says when/);
  assert.match(newsShortProblems({ ...ok, says: GOOD.map((s) => s.replace('It said Meta must', 'Meta must')) }, { ...STORY, own: 'Meta' }, PACK).join(), /only one source/);
  assert.equal(copied('one two three', PACK.facts), null);
  assert.match(newsShortPrompt(STORY, PACK), /only one source/); assert.match(newsShortPrompt(STORY, PACK), /tech news/);
});
test('NW7, NW10, NW11: the second check can refuse; no usable script means nothing; the sources are listed', async () => {
  const yes = async () => ({ wrong: [] });
  const s = await writeNewsShort(STORY, PACK, async () => ok, { check: yes });
  assert.equal(s.look, 'simple'); assert.match(sourceLines(s), /https:\/\/one\.example\/a/);
  assert.equal(await writeNewsShort(STORY, PACK, async () => ok, { check: async () => ({ wrong: [{ n: 2, why: 'x' }] }) }), null);
  assert.equal(await writeNewsShort(STORY, PACK, async () => ok, { check: async () => null }), null);
  assert.equal(await writeNewsShort(STORY, { ...PACK, facts: [] }, async () => ok, { check: yes }), null);
  assert.equal(await writeNewsShort(STORY, PACK, async () => null, { check: yes }), null);
  assert.equal((await unsupported(ok, PACK, async () => { throw new Error('x'); })).length, 1);
});
test('a news thumbnail shows the news, never the row of AI logos', () => {
  const title = 'PlayStation May Train AI On You'; const two = [{ label: 'Your data', icon: 'database' }, { label: 'An AI', icon: 'robot' }];
  for (const items of [two, [...two, { label: 'Sony', icon: 'user' }]]) { const t = thumbFor(title, thumbScenes(title, [{ kind: 'flow', items }])); assert.ok(!/CHATGPT|CLAUDE|GEMINI/.test(JSON.stringify(t))); assert.match(JSON.stringify(t), /YOUR\W+(n)?DATA/i); }
  assert.equal(thumbScenes(title, [{ kind: 'say', items: [] }]), null); assert.equal(thumbScenes(title, []), null);
});
test('NW12: nothing outside the news folder knows it', () => {
  const hits = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (['node_modules', '.git', '.claude', '.next', 'news', 'tests', 'docs', 'out'].includes(e.name)) continue; const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(mjs|js|yml|json)$/.test(e.name) && fs.statSync(p).size < 2e6 && /yt-bot\/news\/|\.\/news\/(pick|write|facts|sources)/.test(fs.readFileSync(p, 'utf8'))) hits.push(p); } };
  for (const d of ['channels', 'lib', 'scripts', '.github']) walk(d);
  for (const f of ['channel-pipeline.mjs', 'sweeper.mjs', 'youtube-engine.mjs']) assert.ok(!/yt-bot\/news/.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(hits, []);
});
