// Slide posts (docs/superpowers/specs/2026-12-26-slide-posts.md SL1–SL12). QA: docs/qa/slide-posts-qa.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { LOOKS, lookFor, slideChannels, paletteFor } from '../lib/slides/looks.mjs';
import { scriptParts, checkDraft, applyJudge, toSlides, writeSlides, writerPrompt, judgePrompt, LIMITS } from '../lib/slides/writer.mjs';
import { nextPostTime, nextScript, slideTargets, enqueueSlides, slideId } from '../lib/slides/queue.mjs';
import { makeLoadSlides, uploadFiles } from '../lib/slides/assets.mjs';
import { makeFacebookAdapter } from '../lib/social/adapters/facebook.mjs';
import { makeInstagramAdapter } from '../lib/social/adapters/instagram.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { runPublisher } from '../social-publisher.mjs';
import { addPhotos, runChannel } from '../lib/slides/run.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const S = ['Small leaks empty a wallet faster than one big purchase ever does.', 'Wait 24 hours before you buy anything you did not plan.', 'Most people forget the subscriptions they signed up for last year.', 'Move your savings on payday before you can spend them.', 'Talk about money once a month with the person you live with.', 'A budget works better when fun has its own limit.'];
const INPUT = { title: 'Quiet money leaks and how to stop them', intro: 'Small money leaks are easy to miss. Here is how to stop them.', chapters: [{ title: 'Leaks', text: S.slice(0, 3).join(' ') }, { title: 'Habits', text: S.slice(3).join(' ') }], outro: 'Start today.' };
const P = (i, big, text, extra = {}) => ({ big, hl: big.split(' ')[0], text, source: S[i], search: 'kitchen table bills', ...extra });
const DRAFT = () => ({
  cover: { big: '{N} quiet money leaks', hl: 'quiet', text: 'They are easy to miss. Here is how to stop them.' },
  points: [P(0, 'Small leaks add up', 'They empty a wallet faster than one big purchase.'), P(1, 'Wait before you buy', 'Give anything you did not plan 24 hours.'), P(2, 'Forgotten subscriptions', 'Most people forget what they signed up for.'), P(3, 'Save on payday', 'Move the money before you can spend it.'), P(4, 'Talk about money', 'Do it once a month with the person you live with.')],
  end: { big: 'Which one is yours?', hl: 'yours', text: 'Save this for your next payday.' }, cover_search: 'coins on table', end_search: 'calendar desk', caption: 'Small money leaks are easy to miss.', hashtags: ['money', '#saving tips', 'money'],
});
const parts = scriptParts(INPUT);
const yes = (d) => ({ slides: [0, ...d.points.map((_, i) => i + 1)].map((n) => ({ n, supported: true })) });

test('SL1: off by default; only listed channel slugs count', () => {
  for (const v of [undefined, '', 'off', ' OFF ']) assert.deepEqual(slideChannels({ SLIDE_POSTS: v }), []);
  assert.deepEqual(slideChannels({ SLIDE_POSTS: 'money-rulebook, quotequarry,money-rulebook, ../x' }), ['money-rulebook', 'quotequarry']);
});

test('SL4: styles take turns; every channel has a full palette', () => {
  assert.deepEqual([0, 1, 2, 3].map(lookFor), [...LOOKS, LOOKS[0]]);
  for (const s of ['money-rulebook', 'quotequarry', 'investors-compass', 'debt-free-doctrine', 'someone-new']) for (const v of Object.values(paletteFor(s))) assert.match(v, /^#[0-9A-F]{6}$/i);
});

test('scriptParts reads both stored shapes', () => {
  const b = scriptParts({ hook: 'H', intro: 'I', points: [{ title: 'T', line: 'L' }] });
  assert.deepEqual(b, { title: 'H', intro: 'I', chapters: [{ title: 'T', text: 'L' }], outro: '' });
  assert.ok(writerPrompt(parts, { label: 'X' }).includes(S[4]));
});

test('SL3: a grounded draft passes; the count is filled in from the final points', () => {
  const r = checkDraft(DRAFT(), parts);
  assert.equal(r.ok, true, r.error + r.dropped);
  assert.equal(r.draft.points.length, 5);
  assert.deepEqual(r.draft.tags, ['money', 'savingtips']);
  const long = DRAFT(); long.points[0].search = 'a person at a kitchen table with many bills';
  assert.equal(checkDraft(long, parts).draft.points[0].search, 'a person at a kitchen', 'a long photo search is shortened, the point stays');
  const slides = toSlides(r.draft);
  assert.equal(slides[0].big, '5 quiet money leaks');
  assert.deepEqual(slides.map((s) => s.kind), ['cover', 'rule', 'rule', 'rule', 'rule', 'rule', 'end']);
  assert.ok(slides.every((s) => !('source' in s)));
  assert.ok(judgePrompt(r.draft).includes(S[1]));
});

test('SL3: points with an invented number, source, quote or too much text are dropped', () => {
  const bad = (over) => { const d = DRAFT(); d.points[1] = { ...d.points[1], ...over }; return checkDraft(d, parts); };
  for (const over of [{ text: 'Give anything you did not plan 72 hours.' }, { source: 'Wait one full week before you buy anything new.' }, { text: 'As one saver said, "the cheapest thing is the one you leave".' }, { big: 'x'.repeat(LIMITS.big + 1) }, { source: S[0] }, { search: '' }]) {
    const r = bad(over);
    assert.equal(r.ok, true);
    assert.equal(r.draft.points.length, 4, JSON.stringify(over));
    assert.equal(r.dropped.length, 1);
  }
  const d = DRAFT(); d.points = d.points.slice(0, 3);
  assert.equal(checkDraft(d, parts).ok, false, 'fewer than 4 points = no post');
  assert.equal(checkDraft(null, parts).ok, false);
});

test('SL3: the right count typed by the AI follows the final number of points; a wrong count is refused', () => {
  for (const big of ['5 quiet money leaks', 'Five quiet money leaks', '{5} quiet money leaks', '{6} quiet money leaks', '6 quiet money leaks']) {
    const ok = DRAFT(); ok.cover.big = big; ok.points[1].source = 'not there'; ok.end.text = 'Save these 5 for payday.';
    const slides = toSlides(checkDraft(ok, parts).draft);
    assert.equal(slides[0].big, '4 quiet money leaks');
    assert.equal(slides.at(-1).text, 'Save these 4 for payday.');
  }
  const d = DRAFT(); d.cover.big = '9 quiet money leaks';
  assert.equal(checkDraft(d, parts).ok, false);
});

test('SL3: the caption counts the slides that are really there; other counts and leftover brackets are refused', async () => {
  const d = DRAFT(); d.caption = 'Use these six steps. Money leaks are easy to miss.'; d.points[1].source = 'not there';
  const call = async (p, o) => ({ ok: true, provider: 'a', content: JSON.stringify(o.purpose === 'plan' ? d : yes({ points: d.points.slice(1) })) });
  assert.equal((await writeSlides(INPUT, { call })).caption, 'Use these 4 steps. Money leaks are easy to miss.');
  for (const text of ['These 6 leaks are easy to miss, and all 6 can stop.', 'Six-part help. They are easy to miss.']) {
    const six = DRAFT(); six.cover.text = text;
    assert.doesNotMatch(toSlides(checkDraft(six, parts).draft)[0].text, /6|six/i);
  }
  for (const text of ['Stop them in 6 months.', 'They cost $6 a day.', 'They eat 6% of your pay.', 'Stop {X} of them.']) {
    const bad = DRAFT(); bad.cover.text = text;
    assert.equal(checkDraft(bad, parts).ok, false, text);
  }
});

test('SL3: the second check drops what it does not clearly approve; an unapproved cover or silence stops the post', () => {
  const { draft } = checkDraft(DRAFT(), parts);
  const v = yes(draft); v.slides[2].supported = false;
  assert.deepEqual(applyJudge(v, draft).draft.points.map((p) => p.big), ['Small leaks add up', 'Forgotten subscriptions', 'Save on payday', 'Talk about money']);
  assert.equal(toSlides(applyJudge(v, draft).draft)[0].big, '4 quiet money leaks');
  v.slides.splice(3, 1);
  assert.equal(applyJudge(v, draft).ok, false, 'a missing answer is a no');
  const c = yes(draft); c.slides[0].supported = 'yes';
  assert.equal(applyJudge(c, draft).ok, false);
  assert.equal(applyJudge(null, draft).ok, false);
});

test('SL3: writeSlides makes at most three calls and asks another AI for the second check', async () => {
  const seen = [];
  const call = async (p, o) => { seen.push(o); return o.purpose === 'plan' ? { ok: true, provider: 'a', content: seen.length === 1 ? 'sorry' : '```json\n' + JSON.stringify(DRAFT()) + '\n```' } : { ok: true, provider: 'b', content: JSON.stringify(yes(DRAFT())) }; };
  const r = await writeSlides(INPUT, { label: 'X', niche: 'money', call });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(seen.map((o) => o.purpose), ['plan', 'plan', 'judge']);
  assert.equal(seen[2].avoidProvider, 'a');
  assert.equal((await writeSlides(INPUT, { call: async () => ({ ok: false }) })).ok, false);
});

test('SL6: the next 17:00 UTC', () => {
  assert.equal(nextPostTime(new Date('2026-12-28T11:20:00Z')).toISOString(), '2026-12-28T17:00:00.000Z');
  assert.equal(nextPostTime(new Date('2026-12-28T17:00:00Z')).toISOString(), '2026-12-29T17:00:00.000Z');
});

test('SL2: the newest script once, never an older one', async () => {
  const db = (made) => async (sql) => (sql.includes('FROM scripts') ? [{ id: 'n1', title: 'T', full_render_input: INPUT }] : made.map((x) => ({ source_video_id: x })));
  assert.equal((await nextScript(db([slideId('old')]), 'x')).script.id, 'n1');
  assert.equal((await nextScript(db([slideId('old')]), 'x')).nth, 1);
  assert.equal((await nextScript(db([slideId('n1')]), 'x')).script, null);
  assert.equal((await nextScript(async () => [], 'x')).script, null);
});

test('SL5: no photo = no post; the second site is tried first', async () => {
  const slides = [{ kind: 'cover', big: 'A', text: 'B', search: 'coins' }];
  const ok = await addPhotos(slides, { dir: '.', fallback: 'money', fetchers: [async () => null, async ({ query }) => ({ file: 'x', source: { author: query, provider: 'pixabay' } })] });
  assert.deepEqual(ok.slides, [{ kind: 'cover', big: 'A', text: 'B', img: 'p1.jpg' }]);
  assert.match(ok.credits[0], /coins/);
  assert.equal((await addPhotos(slides, { dir: '.', fallback: 'money', fetchers: [async () => null] })).ok, false);
});

test('missing end marks are added: a full stop to a sentence, a question mark to a closing question', () => {
  const d = DRAFT(); d.end = { big: 'Which one is yours', text: 'Save this for payday' };
  const e = toSlides(checkDraft(d, parts).draft).at(-1);
  assert.deepEqual([e.big, e.text], ['Which one is yours?', 'Save this for payday.']);
});

// ---------------------------------------------------------------- storage
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
test('stored pictures: uploaded, replaced by name, read back by id; anything else is refused', async () => {
  const log = [];
  const fetch = async (url, init = {}) => {
    log.push(`${init.method || 'GET'} ${url.replace(/^https:\/\/[^/]+\/repos\/o\/r\//, '')}`);
    const j = (status, body) => ({ ok: status < 300, status, json: async () => body, arrayBuffer: async () => JPG });
    if (/tags\//.test(url)) return j(200, { id: 5, assets: [{ id: 9, name: 'a-1.jpg' }] });
    return init.method === 'DELETE' ? j(204) : j(201, { id: 77, name: 'a-1.jpg', browser_download_url: 'https://github.com/x' });
  };
  const env = { GITHUB_REPOSITORY: 'o/r', GH_TOKEN: 't' };
  const up = await uploadFiles([{ name: 'a-1.jpg', bytes: JPG }], { env, fetch, now: new Date('2026-12-28T00:00:00Z') });
  assert.deepEqual([up.ok, up.tag, up.assets[0].id], [true, 'slides-2026-12', 77]);
  assert.ok(log.includes('DELETE releases/assets/9'));
  const load = makeLoadSlides({ env, fetch });
  assert.equal((await load({ source_asset: { kind: 'slides', ids: [1, 2] } })).images.length, 2);
  for (const a of [null, { kind: 'slides', ids: [1] }, { kind: 'slides', ids: ['1/../x', 2] }, { tag: 'archive-2026-12' }]) assert.equal((await load({ source_asset: a })).errorClass, 'terminal_media');
});

// ---------------------------------------------------------------- pretend Meta
function pretendMeta({ loseFeed = 0, losePublish = 0, containerStatus = 'FINISHED' } = {}) {
  const m = { photos: [], posts: [], containers: new Map(), igPosts: [], feedCalls: 0, publishCalls: 0, n: 100 };
  const res = (body, status = 200) => ({ ok: status < 300, status, headers: new Headers(), json: async () => body });
  m.fetch = async (url, init = {}) => {
    const u = new URL(url), p = u.pathname.replace(/^\/v[\d.]+/, ''), post = init.method === 'POST';
    if (p === '/me/photos') { assert.equal(init.body.get('published'), 'false'); const id = String(++m.n); m.photos.push(id); return res({ id }); }
    if (/\/feed$/.test(p) && post) {
      m.feedCalls++;
      const b = JSON.parse(init.body); m.posts.push({ id: `1_${++m.n}`, message: b.message, media: b.attached_media, created_time: new Date().toISOString(), permalink_url: `https://www.facebook.com/p/${m.n}` });
      if (loseFeed-- > 0) throw new Error('socket hang up');
      return res({ id: m.posts.at(-1).id });
    }
    if (/\/feed$/.test(p)) return res({ data: m.posts });
    if (/\/media_publish$/.test(p)) {
      m.publishCalls++;
      const c = m.containers.get(JSON.parse(init.body).creation_id); c.published = true;
      m.igPosts.push({ id: String(++m.n), caption: c.caption, permalink: `https://www.instagram.com/p/${m.n}/`, timestamp: new Date().toISOString() });
      if (losePublish-- > 0) throw new Error('socket hang up');
      return res({ id: m.igPosts.at(-1).id });
    }
    if (/\/media$/.test(p) && post) { const id = String(++m.n); m.containers.set(id, JSON.parse(init.body)); return res({ id }); }
    if (/\/media$/.test(p)) return res({ data: m.igPosts });
    const id = p.slice(1), f = u.searchParams.get('fields') || '';
    if (f === 'images') return res({ images: [{ width: 320, source: 'https://cdn/s.jpg' }, { width: 1080, source: `https://cdn/${id}.jpg` }] });
    if (f === 'permalink') return res({ permalink: m.igPosts.find((x) => x.id === id).permalink });
    // the real answer to a picture post, 26 Dec 2026: video_status is only for videos
    if (m.containers.has(id) && /video_status/.test(f)) return res({ error: { code: 100, error_subcode: 2207065, message: 'Invalid parameter', error_user_msg: 'video_status is not a valid parameter for the media type, 8.' } }, 400);
    if (m.containers.has(id)) return res({ id, status_code: m.containers.get(id).published ? 'PUBLISHED' : containerStatus });
    return res({ error: { code: 100, message: 'unknown' } }, 400);
  };
  m.settle = (s) => { containerStatus = s; };
  return m;
}
const row = (platform) => ({ id: 'r1', platform, account_ref: '111', social_account_id: 'a', channel_slug: 'money-rulebook', source_kind: 'slides', source_video_id: 'sl-1', title: '5 leaks', caption: 'Stop them.\n\n#money', options: { shadow: false, alts: ['one', 'two', 'three'] }, external_handle: null, created_at: new Date(Date.now() - 60_000) });
const adapterFor = (platform, m, saved) => {
  const common = { fetch: m.fetch, loadMedia: async () => ({ ok: true, images: [JPG, JPG, JPG], sha256: 'h' }), sleep: async () => {}, pollTries: 2, pollMs: 0,
    markUploading: async (id, h) => { if (saved.handle) return { ok: false, error: 'handle_already_set' }; saved.handle = h; saved.before = { feed: m.feedCalls, publish: m.publishCalls }; return { ok: true }; },
    replaceHandle: async (id, o, n) => { saved.handle = n; saved.replaced = (saved.replaced || 0) + 1; return { ok: true }; } };
  const tok = async () => ({ ok: true, token: 'T' });
  return platform === 'facebook' ? makeFacebookAdapter({ ...common, getPageToken: tok }) : makeInstagramAdapter({ ...common, getToken: tok });
};

test('SL8: Facebook — photos in order, ids saved before the one post', async () => {
  const m = pretendMeta(), saved = {};
  const r = await adapterFor('facebook', m, saved).process(row('facebook'));
  assert.equal(r.status, 'published', r.detail);
  assert.deepEqual(m.posts[0].media.map((x) => x.media_fbid), m.photos);
  assert.equal(m.posts[0].message, '5 leaks\n\nStop them.\n\n#money');
  assert.deepEqual(saved.before, { feed: 0, publish: 0 });
  assert.match(r.permalink, /^https:\/\/www\.facebook\.com\//);
});

test('SL8: Facebook — a lost answer is looked up, never posted again; without a post it is sent once more', async () => {
  const m = pretendMeta({ loseFeed: 1 }), saved = {}, a = adapterFor('facebook', m, saved);
  const first = await a.process(row('facebook'));
  assert.equal(first.status, 'processing');
  const again = await a.process({ ...row('facebook'), external_handle: saved.handle });
  assert.equal(again.status, 'published');
  assert.deepEqual([m.posts.length, m.feedCalls, m.photos.length], [1, 1, 3]);
  m.posts.length = 0;
  assert.equal((await a.process({ ...row('facebook'), external_handle: saved.handle })).status, 'published');
  assert.equal(m.posts.length, 1);
  assert.equal(m.photos.length, 3, 'the saved photos are used, not uploaded again');
});

test('SL9: Instagram — carousel of the pictures in order, id saved first, published once', async () => {
  const m = pretendMeta(), saved = {};
  const r = await adapterFor('instagram', m, saved).process(row('instagram'));
  assert.equal(r.status, 'published', r.detail);
  const c = m.containers.get(saved.handle);
  const kids = c.children.split(',').map((id) => m.containers.get(id));
  assert.equal(c.media_type, 'CAROUSEL');
  assert.deepEqual(kids.map((k) => k.image_url), m.photos.map((id) => `https://cdn/${id}.jpg`));
  assert.deepEqual(kids.map((k) => k.alt_text), ['one', 'two', 'three']);
  assert.ok(kids.every((k) => k.is_carousel_item === true && !('caption' in k)));
  assert.equal(m.publishCalls, 1);
  assert.deepEqual(saved.before, { feed: 0, publish: 0 });
});

test('SL9: Instagram — a waiting carousel is published on the next run, from the same container', async () => {
  const m = pretendMeta({ containerStatus: 'IN_PROGRESS' }), saved = {}, a = adapterFor('instagram', m, saved);
  assert.equal((await a.process(row('instagram'))).status, 'processing');
  const later = { ...row('instagram'), external_handle: saved.handle };
  assert.equal((await a.process(later)).status, 'processing');
  m.settle('FINISHED');
  assert.equal((await a.process(later)).status, 'published');
  assert.deepEqual([m.publishCalls, saved.replaced], [1, undefined]);
});

test('SL9: Instagram — a lost publish answer is found, and an expired carousel is made again only once', async () => {
  const m = pretendMeta({ losePublish: 1 }), saved = {}, a = adapterFor('instagram', m, saved);
  assert.equal((await a.process(row('instagram'))).status, 'processing');
  assert.equal((await a.process({ ...row('instagram'), external_handle: saved.handle })).status, 'published');
  assert.equal(m.publishCalls, 1);
  const e = pretendMeta({ containerStatus: 'EXPIRED' }), s2 = {};
  const r = await adapterFor('instagram', e, s2).process(row('instagram'));
  assert.equal(r.errorClass, 'terminal_media');
  assert.deepEqual([s2.replaced, e.publishCalls], [1, 0]);
});

// ---------------------------------------------------------------- queue + publisher
async function world() {
  const db = makeSocialFakeDb();
  let clock = new Date('2026-12-28T11:20:00Z');
  const store = makeSocialStore({ dbClient: db.client, warn: () => {}, now: () => clock });
  for (const platform of ['facebook', 'instagram']) {
    await store.seedDestination({ channelSlug: 'money-rulebook', platform, accountRef: '111' });
    const acc = await store.upsertAccount({ platform, externalId: '111', tokenEnc: 'e' });
    await store.linkDestinations({ platform, accountRef: '111', accountId: acc.account.id });
  }
  await store.setDestinationEnabled({ channelSlug: 'money-rulebook', platform: 'facebook', enabled: true });
  const sent = [];
  const adapter = { process: async (p) => { sent.push(p.source_video_id); return { phase: 'finalize', status: 'published', externalPostId: '1' }; } };
  const run = (SLIDE_POSTS = 'money-rulebook') => runPublisher({ store, adapters: { facebook: adapter, instagram: adapter }, log: () => {}, now: () => clock, mode: 'live', env: { SLIDE_POSTS } });
  const queue = async (scriptId) => enqueueSlides({ store, slug: 'money-rulebook', targets: (await slideTargets(store, 'money-rulebook')).targets, scriptId, title: 'T', caption: 'C', asset: { kind: 'slides', ids: [1, 2] }, look: 'mix', alts: [], now: clock });
  const clip = (id) => store.enqueuePublication({ channelSlug: 'money-rulebook', platform: 'facebook', accountRef: '111', sourceKind: 'clip', sourceVideoId: id, options: { shadow: false }, socialAccountId: db.tables.social_accounts[0].id, scheduledFor: clock });
  return { db, store, run, queue, clip, sent, rows: db.tables.publications, at: (d) => { clock = new Date(d); } };
}

test('SL6: queued only where the switch is on, at 17:00 UTC, once per script', async () => {
  const w = await world();
  assert.equal((await w.queue('s1')).created, 1);
  assert.equal((await w.queue('s1')).created, 0);
  assert.deepEqual(w.rows.map((r) => [r.platform, r.source_kind, r.status, r.scheduled_for.toISOString()]), [['facebook', 'slides', 'queued', '2026-12-28T17:00:00.000Z']]);
  await w.run();
  assert.deepEqual(w.sent, [], 'not before its time');
});

test('SL7: a clip and a slide post both go out on one day; a second slide post waits', async () => {
  const w = await world();
  await w.queue('s1'); await w.queue('s2'); await w.clip('c1');
  await w.run();
  w.at('2026-12-28T17:05:00Z');
  await w.clip('c2');
  await w.run();
  assert.deepEqual(w.sent, ['c1', 'sl-s1']);
  assert.deepEqual(w.rows.filter((r) => r.status === 'queued').map((r) => [r.source_video_id, r.last_error_class]), [['sl-s2', 'daily_limit'], ['c2', 'daily_limit']]);
});

test('SL10: a channel taken off the list: held, not posted; clips go on', async () => {
  const w = await world();
  await w.queue('s1'); await w.clip('c1');
  w.at('2026-12-28T17:05:00Z');
  await w.run('off');
  assert.deepEqual(w.sent, ['c1']);
  assert.deepEqual([w.rows[0].status, w.rows[0].last_error_class], ['held', 'switched_off']);
});

// ---------------------------------------------------------------- the daily run
function runDeps(w, over = {}) {
  const calls = { upload: [], notify: [] };
  return { calls, deps: {
    dbClient: async (sql) => (sql.includes('FROM scripts') ? [{ id: 's9', title: 'T', full_render_input: INPUT }] : w.rows.filter((r) => r.source_kind === 'slides').map((r) => ({ source_video_id: r.source_video_id }))),
    store: w.store, log: () => {}, now: () => new Date('2026-12-28T11:20:00Z'),
    call: () => async (p, o) => ({ ok: true, provider: 'a', content: JSON.stringify(o.purpose === 'plan' ? DRAFT() : yes(DRAFT())) }),
    fetchers: [async ({ outPath }) => { fs.writeFileSync(outPath, JPG); return { file: outPath }; }],
    render: async ({ posts }) => posts.map((p) => p.slides.map((_, i) => { const f = `${p.out}-${i + 1}.jpg`; fs.writeFileSync(f, JPG); return f; })),
    upload: async (files) => { calls.upload.push(files.map((f) => f.name)); return { ok: true, tag: 'slides-2026-12', assets: files.map((f, i) => ({ id: i + 1, name: f.name, url: 'https://github.com/z' })) }; },
    zip: async () => Buffer.from('z'), notify: async (f) => { calls.notify.push(f); }, ...over } };
}
const kit = { label: 'The Money Rulebook', niche: 'money', theme: 'Money' };

test('the daily run: pictures stored, one post queued, and the queue survives a broken YouTube folder', async () => {
  const w = await world(), { calls, deps } = runDeps(w); // the fake JPEG cannot be made square, so the YouTube step fails here
  const r = await runChannel('money-rulebook', { kit, deps });
  assert.deepEqual([r.ok, r.queued], [true, 1]);
  assert.equal(calls.upload[0].length, 7);
  assert.match(w.rows[0].caption, /not financial advice/);
  assert.equal(w.rows[0].options.alts.length, 7);
  assert.match((await runChannel('money-rulebook', { kit, deps })).skipped, /already/);
});

test('SL11: a dry run writes pictures and touches nothing else', async () => {
  const w = await world();
  const { calls, deps } = runDeps(w, { store: null, upload: null, notify: null, zip: null });
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'dry-'));
  const r = await runChannel('money-rulebook', { kit, dry: true, look: 'all', out, deps });
  assert.equal(r.ok, true);
  assert.equal(fs.readdirSync(out).filter((f) => f.endsWith('.jpg')).length, 21);
  assert.deepEqual([w.rows.length, calls.upload.length], [0, 0]);
  fs.rmSync(out, { recursive: true });
});

test('SL9: a refusal keeps Meta\'s own explanation, never a key', async () => {
  const { classifyInstagramError } = await import('../lib/social/adapters/instagram.mjs');
  const say = (extra) => classifyInstagramError({ httpStatus: 400, body: { error: { code: 100, error_subcode: 2207065, message: 'Invalid parameter', ...extra } } });
  assert.equal(say({}).detail, 'Meta 400 error 100/2207065: Invalid parameter');
  const d = say({ error_user_title: 'Cannot post', error_user_msg: 'The reason. access_token=EAAB1234567890abcdefghijklmnop' });
  assert.match(d.detail, /Invalid parameter \(Cannot post: The reason\./);
  assert.doesNotMatch(d.detail, /EAAB1234567890/);
  assert.equal(d.errorClass, 'retryable');
});
