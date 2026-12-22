// #132 Phase 4 — the nightly stats runner (spec D1, D2, D4–D7; EARS S4-1..S4-3, S4-6..S4-12).
// QA rows 1–3, 6–12. Fake Graph, fake stores, fake vault: nothing leaves the machine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as yaml from 'js-yaml';
import { runSocialMetrics } from '../scripts/social-metrics-nightly.mjs';
import { NEVER_REQUEST, FB_METRICS } from '../lib/social/metrics.mjs';

const NOW = new Date('2026-12-22T05:20:00Z'); // a Tuesday
const MONDAY = new Date('2026-12-21T05:20:00Z');
const daysAgo = (n, from = NOW) => new Date(from.getTime() - n * 86_400_000 + 3_600_000);

const PAGE = { id: 'page-1', platform: 'facebook', account_type: 'page', external_id: '111', scopes: ['pages_show_list', 'read_insights'], status: 'connected', display_name: 'Reliq North' };
const PAGE2 = { id: 'page-2', platform: 'facebook', account_type: 'page', external_id: '222', scopes: ['pages_show_list', 'read_insights'], status: 'connected', display_name: 'Other' };
const USER = { id: 'user-1', platform: 'facebook', account_type: 'user', external_id: '999', scopes: ['instagram_manage_insights', 'read_insights'], status: 'connected', connected_at: '2026-12-19T00:00:00Z' };
const IG = { id: 'ig-1', platform: 'instagram', account_type: 'ig_business', external_id: '777', parent_account_id: 'page-1', scopes: ['instagram_basic', 'instagram_manage_insights'], status: 'connected' };
const TOKENS = { 'page-1': 'EAAPAGEONE1234567890abcdefghij', 'page-2': 'EAAPAGETWO1234567890abcdefghij', 'user-1': 'EAAUSER1234567890abcdefghijklmn' };

const reel = (id, accountId, platform, age, extra = {}) => ({
  id, channel_slug: 'reliq-north', platform, social_account_id: accountId, external_post_id: `ext-${id}`, published_at: daysAgo(age, extra.from || NOW), ...extra,
});

function fakes({ accounts = [PAGE], reels = [], now = NOW, graph = () => null, decryptFail = [] } = {}) {
  const readings = [];
  const probes = [];
  const calls = [];
  const forbidden = [];
  const logs = [];
  const metricsStore = {
    dueReels: async () => ({ ok: true, reels }),
    upsertReading: async (r) => { readings.push(r); return { ok: true }; },
    recordProbe: async (p) => { probes.push(p); return { ok: true }; },
    prune: async () => ({ ok: true, pruned: 0 }),
  };
  // S4-8: the social store is read-only for this job — any other method is a failure
  const allowed = {
    listAccounts: async () => ({ ok: true, accounts }),
    getAccountToken: async (id) => {
      const a = accounts.find((x) => x.id === id);
      return a ? { ok: true, account: { id, platform: a.platform, status: a.status, token_enc: TOKENS[id] ? `enc:${id}` : null } } : { ok: false, error: 'not_found' };
    },
  };
  const socialStore = new Proxy(allowed, { get: (t, k) => (k in t ? t[k] : (...a) => { forbidden.push(String(k)); return { ok: true }; }) });
  const decrypt = (enc) => {
    const id = String(enc).replace(/^enc:/, '');
    return decryptFail.includes(id) ? null : { access_token: TOKENS[id], kind: 'x' };
  };
  const fetch = async (url, init = {}) => {
    const u = new URL(url);
    const token = u.searchParams.get('access_token');
    const tokenOf = Object.entries(TOKENS).find(([, t]) => t === token)?.[0];
    const metric = u.searchParams.get('metric');
    const parts = u.pathname.split('/').filter(Boolean); // [version, id, edge?]
    const c = { method: init.method || 'GET', id: parts[1], edge: parts[2] || null, metrics: metric ? metric.split(',') : [], fields: u.searchParams.get('fields'), key: tokenOf };
    calls.push(c);
    const r = graph(c) || { body: { data: c.metrics.map((m) => ({ name: m, period: 'lifetime', values: [{ value: m === 'blue_reels_play_count' || m === 'views' ? 98765 : 3 }] })) } };
    return {
      ok: (r.status || 200) < 400 && !(r.body && r.body.error),
      status: r.status || (r.body && r.body.error ? 400 : 200),
      headers: new Headers(r.headers || {}),
      json: async () => r.body,
    };
  };
  const run = (extra = {}) => runSocialMetrics({
    env: { SOCIAL_METRICS: 'on' }, metricsStore, socialStore, decrypt, fetch, sleep: async () => {}, log: (m) => logs.push(String(m)), now: () => now, ...extra,
  });
  return { run, readings, probes, calls, forbidden, logs };
}

const err = (code, message = 'x', sub) => ({ status: 400, body: { error: { code, message, error_subcode: sub, fbtrace_id: 'TRACE' } } });

test('S4-1: the switch — with SOCIAL_METRICS not "on" the job reads nothing', async () => {
  const f = fakes({ reels: [reel('a', 'page-1', 'facebook', 3)] });
  const r = await f.run({ env: {} });
  assert.equal(r.skipped, 'off');
  assert.equal(f.calls.length, 0);
  assert.equal(f.readings.length, 0);
});

test('S4-1: only Reels due by age are read — daily to 28, Mondays to 90, never after', async () => {
  const reels = [reel('d0', 'page-1', 'facebook', 0), reel('d28', 'page-1', 'facebook', 28), reel('d29', 'page-1', 'facebook', 29), reel('d91', 'page-1', 'facebook', 91)];
  const tue = fakes({ reels });
  await tue.run();
  assert.deepEqual(tue.readings.map((x) => x.publicationId).sort(), ['d0', 'd28']);
  const monReels = [reel('m29', 'page-1', 'facebook', 29, { from: MONDAY }), reel('m90', 'page-1', 'facebook', 90, { from: MONDAY }), reel('m91', 'page-1', 'facebook', 91, { from: MONDAY })];
  const mon = fakes({ reels: monReels, now: MONDAY });
  await mon.run();
  assert.deepEqual(mon.readings.map((x) => x.publicationId).sort(), ['m29', 'm90']);
  assert.equal(mon.readings[0].capturedOn, '2026-12-21');
  assert.equal(mon.readings.find((x) => x.publicationId === 'm29').ageDays, 29);
});

test('S4-2: one insights call per Reel with only the D1 metrics, paced one at a time', async () => {
  const slept = [];
  const f = fakes({ reels: [reel('a', 'page-1', 'facebook', 1), reel('b', 'page-1', 'facebook', 2)] });
  await f.run({ sleep: async (ms) => { slept.push(ms); } });
  assert.equal(f.calls.length, 2);
  for (const c of f.calls) {
    assert.equal(c.method, 'GET');
    assert.equal(c.edge, 'video_insights');
    for (const bad of NEVER_REQUEST) assert.ok(!c.metrics.includes(bad));
    assert.deepEqual(c.metrics, [...FB_METRICS, 'post_impressions_unique']);
  }
  assert.deepEqual(slept, [1000], 'about one call per second');
  assert.equal(f.readings[0].outcome, 'ok');
  assert.equal(f.readings[0].metrics.blue_reels_play_count, 98765);
  assert.equal(f.readings[0].channelSlug, 'reliq-north');
});

test('S4-3: a rejected metric is retried one by one, listed as unavailable, others saved (partial), skipped for the rest of the run', async () => {
  const f = fakes({
    reels: [reel('a', 'page-1', 'facebook', 1), reel('b', 'page-1', 'facebook', 2)],
    graph: (c) => (c.metrics.includes('post_impressions_unique') ? err(100, '(#100) The value must be a valid insights metric') : null),
  });
  await f.run();
  const multi = f.calls.filter((c) => c.metrics.length > 1);
  const singles = f.calls.filter((c) => c.metrics.length === 1);
  assert.equal(multi.length, 2, 'one full call per Reel');
  assert.equal(singles.length, FB_METRICS.length + 1, 'single-metric retries only after the unknown-metric answer, only once per run');
  assert.ok(!multi[1].metrics.includes('post_impressions_unique'), 'skipped for the rest of the run');
  for (const r of f.readings) {
    assert.equal(r.outcome, 'partial');
    assert.deepEqual(r.unavailable, ['post_impressions_unique']);
    assert.equal(r.metrics.blue_reels_play_count, 98765);
    assert.equal('post_impressions_unique' in r.metrics, false);
  }
});

test('S4-4: an empty answer is stored as empty — no zeros invented', async () => {
  const f = fakes({ reels: [reel('a', 'page-1', 'facebook', 0)], graph: () => ({ body: { data: [] } }) });
  await f.run();
  assert.equal(f.readings[0].outcome, 'empty');
  assert.deepEqual(f.readings[0].metrics, {});
});

test('S4-6: a removed Reel gets one gone row (once the key is proven on another Reel); otherwise it waits', async () => {
  const gone = (c) => (c.id === 'ext-a' ? err(100, "Object with ID 'ext-a' does not exist, cannot be loaded due to missing permissions", 33) : null);
  const f = fakes({ reels: [reel('a', 'page-1', 'facebook', 3), reel('b', 'page-1', 'facebook', 4)], graph: gone });
  await f.run();
  const g = f.readings.find((x) => x.publicationId === 'a');
  assert.equal(g.outcome, 'gone');
  assert.deepEqual(g.metrics, {});
  assert.equal(f.readings.filter((x) => x.publicationId === 'a').length, 1);
  // alone on its account, "does not exist" might be a permission problem: no gone row, try again tomorrow
  const alone = fakes({ reels: [reel('a', 'page-1', 'facebook', 3)], graph: gone });
  const r = await alone.run();
  assert.equal(alone.readings.length, 0);
  assert.equal(r.skipped, 1);
  const s803 = fakes({ reels: [reel('a', 'page-1', 'facebook', 3), reel('b', 'page-1', 'facebook', 4)], graph: (c) => (c.id === 'ext-a' ? err(803, 'Some of the aliases you requested do not exist') : null) });
  await s803.run();
  assert.equal(s803.readings.find((x) => x.publicationId === 'a').outcome, 'gone');
});

test('S4-7: a missing saved scope means no insights call and needs_permission', async () => {
  const noScope = { ...PAGE, scopes: ['pages_show_list'] };
  const f = fakes({ accounts: [noScope], reels: [reel('a', 'page-1', 'facebook', 1)] });
  await f.run();
  assert.equal(f.calls.length, 0);
  assert.deepEqual(f.probes.map((p) => [p.socialAccountId, p.outcome]), [['page-1', 'needs_permission']]);
  assert.equal(f.readings.length, 0);
});

test('S4-7 / D6: Instagram without the insights scope still reads likes and comments from media fields — never an insights call', async () => {
  const igNo = { ...IG, scopes: ['instagram_basic'] };
  const f = fakes({ accounts: [PAGE, USER, igNo], reels: [reel('i', 'ig-1', 'instagram', 3)], graph: (c) => (c.fields ? { body: { id: c.id, like_count: 9, comments_count: 1 } } : null) });
  await f.run();
  assert.ok(f.calls.every((c) => c.edge !== 'insights' && c.edge !== 'video_insights'));
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].fields, 'like_count,comments_count');
  assert.deepEqual(f.readings[0].metrics, { like_count: 9, comments_count: 1 });
  assert.equal(f.readings[0].outcome, 'partial');
  assert.ok(f.probes.some((p) => p.socialAccountId === 'ig-1' && p.outcome === 'needs_permission'));
});

test('S4-7: Meta permission errors record needs_permission; 190 records token_invalid; the account stops', async () => {
  for (const [code, outcome] of [[10, 'needs_permission'], [200, 'needs_permission'], [190, 'token_invalid']]) {
    const f = fakes({ reels: [reel('a', 'page-1', 'facebook', 1), reel('b', 'page-1', 'facebook', 2)], graph: () => err(code, 'no') });
    await f.run();
    assert.equal(f.calls.length, 1, `code ${code}: stop after the first answer`);
    assert.deepEqual(f.probes.map((p) => p.outcome), [outcome]);
    assert.equal(f.readings.length, 0);
  }
});

test('D5: Instagram tries the parent Page key first, then the user key, and records which one worked', async () => {
  const f = fakes({
    accounts: [PAGE, USER, IG], reels: [reel('i1', 'ig-1', 'instagram', 2), reel('i2', 'ig-1', 'instagram', 3)],
    graph: (c) => (c.key === 'page-1' ? err(10, 'no permission') : null),
  });
  await f.run();
  assert.deepEqual(f.calls.map((c) => c.key), ['page-1', 'user-1', 'user-1'], 'once the user key works it is kept');
  assert.equal(f.calls[1].edge, 'insights');
  assert.equal(f.readings.length, 2);
  assert.deepEqual(f.probes.map((p) => [p.socialAccountId, p.outcome, p.detail]), [['ig-1', 'ok', 'key=user']]);
});

test('S4-8: whatever happens, accounts and posts are never written and no alert is sent', async () => {
  const graphs = [() => null, () => err(190, 'bad'), () => err(10, 'perm'), () => err(4, 'slow'), () => ({ status: 503, body: null }), () => err(100, 'does not exist')];
  for (const g of graphs) {
    const f = fakes({ accounts: [PAGE, USER, IG], reels: [reel('a', 'page-1', 'facebook', 1), reel('i', 'ig-1', 'instagram', 1)], graph: g });
    const r = await f.run();
    assert.deepEqual(f.forbidden, [], 'only listAccounts / getAccountToken may be called');
    assert.ok(f.calls.every((c) => c.method === 'GET'));
    assert.equal(r.alerts, undefined);
  }
  const src = fs.readFileSync(new URL('../scripts/social-metrics-nightly.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /setAccountStatus|holdAccountRows|releaseAuthHolds|releaseHeld|finishPublication|ntfy|sendAlert|emitWarning/);
});

test('S4-9: a key that cannot be decrypted records token_unreadable and the next account carries on', async () => {
  const f = fakes({ accounts: [PAGE, PAGE2], reels: [reel('a', 'page-1', 'facebook', 1), reel('b', 'page-2', 'facebook', 1)], decryptFail: ['page-1'] });
  await f.run();
  assert.deepEqual(f.probes.find((p) => p.socialAccountId === 'page-1').outcome, 'token_unreadable');
  assert.match(f.probes.find((p) => p.socialAccountId === 'page-1').detail, /can't read the saved keys/);
  assert.deepEqual(f.readings.map((x) => x.publicationId), ['b']);
});

test('S4-10: a throttle code or HTTP 429 stops that account for the night; the others carry on', async () => {
  for (const g of [() => err(4, 'limit'), () => err(80001, 'limit'), () => ({ status: 429, body: null })]) {
    const f = fakes({
      accounts: [PAGE, PAGE2],
      reels: [reel('a1', 'page-1', 'facebook', 1), reel('a2', 'page-1', 'facebook', 2), reel('b', 'page-2', 'facebook', 1)],
      graph: (c) => (c.key === 'page-1' ? g() : null),
    });
    await f.run();
    assert.equal(f.calls.filter((c) => c.key === 'page-1').length, 1, 'no retry storm');
    assert.equal(f.probes.find((p) => p.socialAccountId === 'page-1').outcome, 'rate_limited');
    assert.deepEqual(f.readings.map((x) => x.publicationId), ['b']);
  }
});

test('S4-10: usage above 75% saves this Reel, then stops the account', async () => {
  const f = fakes({
    reels: [reel('a1', 'page-1', 'facebook', 1), reel('a2', 'page-1', 'facebook', 2)],
    graph: (c) => ({ headers: { 'x-business-use-case-usage': JSON.stringify({ 111: [{ type: 'pages', call_count: 80, total_cputime: 5, total_time: 5 }] }) }, body: { data: c.metrics.map((m) => ({ name: m, values: [{ value: 1 }] })) } }),
  });
  await f.run();
  assert.equal(f.calls.length, 1);
  assert.equal(f.readings.length, 1);
});

test('D7: a 5xx or network error is retried once, then counted and skipped', async () => {
  let n = 0;
  const f = fakes({ reels: [reel('a', 'page-1', 'facebook', 1)], graph: () => { n++; return { status: 503, body: null }; } });
  const r = await f.run();
  assert.equal(n, 2);
  assert.equal(f.readings.length, 0);
  assert.equal(r.errors, 1);
  let m = 0;
  const g = fakes({ reels: [reel('a', 'page-1', 'facebook', 1)], graph: (c) => (m++ === 0 ? { status: 500, body: null } : null) });
  await g.run();
  assert.equal(g.readings.length, 1, 'the retry succeeded');
});

test('S4-11: logs show totals only — never a key, a raw Meta answer or any Reel number', async () => {
  const f = fakes({
    accounts: [PAGE, PAGE2, USER, IG],
    reels: [reel('a', 'page-1', 'facebook', 1), reel('b', 'page-2', 'facebook', 1), reel('i', 'ig-1', 'instagram', 1)],
    graph: (c) => (c.key === 'page-2' ? err(190, `Error validating access token: ${TOKENS['page-2']}`) : null),
  });
  await f.run();
  const all = [...f.logs, ...f.probes.map((p) => JSON.stringify(p))].join('\n');
  for (const t of Object.values(TOKENS)) assert.ok(!all.includes(t), 'no key');
  assert.doesNotMatch(all, /98765/, 'no Reel numbers');
  assert.doesNotMatch(all, /TRACE|Error validating/, 'no raw Meta answer');
  assert.match(f.logs.join('\n'), /2 Reels read, 1 skipped, 0 errors · accounts: 2 ok, 1 token_invalid/);
  for (const r of f.readings) assert.doesNotMatch(JSON.stringify(r), /EAA/);
});

test('S4-12: the stats job is its own job, gated by SOCIAL_METRICS; the YouTube job is unchanged', () => {
  const wf = yaml.load(fs.readFileSync(new URL('../.github/workflows/analytics-nightly.yml', import.meta.url), 'utf8'));
  const yt = wf.jobs.snapshots;
  const sm = wf.jobs['social-metrics'];
  assert.ok(yt && sm);
  assert.equal(yt.needs, undefined);
  assert.equal(sm.needs, undefined, 'no dependency either way');
  assert.equal(yt.if, undefined);
  assert.match(sm.if, /vars\.SOCIAL_METRICS == 'on'/);
  assert.equal(yt.steps.at(-1).run, 'node scripts/analytics-nightly.mjs');
  const step = sm.steps.at(-1);
  assert.equal(step.run, 'node scripts/social-metrics-nightly.mjs');
  assert.deepEqual(Object.keys(step.env).sort(), ['DATABASE_URL', 'MASTER_KEY', 'SOCIAL_METRICS']);
  assert.equal(wf.on.schedule[0].cron, '17 5 * * *');
  assert.ok(sm['timeout-minutes'] > 0);
});
