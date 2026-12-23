// #132 public service S6 — the TikTok Direct Post adapter (spec D7, D8;
// Phase 5 D5/D7; EARS SVC-24, SVC-27, SVC-28, SVC-30, SVC-32). Fake TikTok
// only. S7 wires the adapter into social-publisher.mjs.
// QA: docs/qa/svc-s6-qa.md rows 13–17.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { makeTiktokAdapter, buildPostInfo, checkTikTokSpec, recheckCreatorInfo, SETTINGS_CHANGED_TEXT } from '../lib/social/adapters/tiktok.mjs';
import { makeFakeTikTok } from './fixtures/fake-tiktok.mjs';

const MB = 1024 * 1024;
const CAPTION = 'My secret caption #fyp';

function rig({ size = 2 * MB, duration = 30, tiktok = {}, audited = false, consented = true, user = {} } = {}) {
  const tt = makeFakeTikTok();
  tt.addUser('open-ad-1', user);
  let pair = tt.seedPair('open-ad-1');
  const bytes = crypto.randomBytes(size);
  const sha = crypto.createHash('sha256').update(bytes).digest('hex');
  const row = {
    id: 'p1111111-0000-4000-8000-000000000001', platform: 'tiktok', social_account_id: 'a1', account_ref: 'open-ad-1', origin: 'svc',
    caption: CAPTION, title: null, attempts: 1, external_handle: null, content_hash: null,
    consented_at: consented ? new Date().toISOString() : null,
    options: { tiktok: { privacy_level: 'SELF_ONLY', disable_comment: false, disable_duet: false, disable_stitch: false, brand_content_toggle: false, brand_organic_toggle: false, is_aigc: true, ...tiktok } },
  };
  const order = [];
  let kill = null; // (call) => boolean: the run "dies" on that call
  const fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    order.push(`${init.method || 'GET'} ${u.hostname}${u.pathname}`);
    if (kill && kill({ url: u, init })) throw new Error('runner killed');
    return tt.fetch(url, init);
  };
  const tokenCalls = [];
  const getToken = async (pub, { force = false } = {}) => {
    tokenCalls.push(force);
    if (force) pair = tt.seedPair('open-ad-1');
    return { ok: true, accessToken: pair.access_token };
  };
  const loadMedia = async () => ({ ok: true, bytes, sha256: sha, duration, contentType: 'video/mp4' });
  const markUploading = async (id, handle, h) => {
    order.push('markUploading');
    if (row.external_handle) return { ok: false, error: 'handle_already_set' };
    row.external_handle = handle; row.content_hash = h; row.status = 'uploading';
    return { ok: true };
  };
  const replaceHandle = async (id, oldH, newH, h) => {
    order.push('replaceHandle');
    if (row.external_handle !== oldH) return { ok: false, error: 'handle_changed' };
    row.options = { ...row.options, replaced_handles: [...(row.options.replaced_handles || []), oldH] };
    row.external_handle = newH; row.content_hash = h || row.content_hash;
    return { ok: true };
  };
  const adapter = makeTiktokAdapter({ fetch, getToken, loadMedia, markUploading, replaceHandle, sleep: async () => {}, pollTries: 2, pollMs: 0, audited });
  const run = async () => {
    const out = await adapter.process({ ...row, options: { ...row.options } });
    if (out.externalHandle) row.external_handle = out.externalHandle; // the publisher keeps the handle
    return out;
  };
  return { tt, row, order, run, adapter, tokenCalls, setKill: (k) => { kill = k; }, bytes, size };
}

const isPut = ({ init }) => String(init.method).toUpperCase() === 'PUT';

test('row 13: fresh post — creator_info, then init with post_info from options.tiktok, publish_id saved BEFORE any byte, then published', async () => {
  const r = rig();
  const out = await r.run();
  assert.equal(out.status, 'published', JSON.stringify(out));
  assert.equal(out.externalHandle, r.row.external_handle);
  assert.equal(r.tt.st.posts.length, 1);
  const i = r.order.indexOf('markUploading');
  assert.ok(i > r.order.findIndex((x) => x.endsWith('/v2/post/publish/video/init/')), 'saved after init');
  assert.ok(i < r.order.findIndex((x) => x.startsWith('PUT')), 'saved before the first byte');
  assert.ok(r.order.findIndex((x) => x.endsWith('/creator_info/query/')) < r.order.findIndex((x) => x.endsWith('/video/init/')), 'creator_info is re-checked before init');
  const up = [...r.tt.st.uploads.values()][0];
  assert.deepEqual(up.postInfo, { privacy_level: 'SELF_ONLY', title: CAPTION, disable_comment: false, disable_duet: false, disable_stitch: true, brand_content_toggle: false, brand_organic_toggle: false, is_aigc: true });
  assert.equal(out.permalink ?? null, null, 'a private post has no public link');
  assert.match(out.detail, /only me/i);
});

test('row 13: a 70 MB file goes in 10 MB chunks (floor rule, remainder in the last), 206…201', async () => {
  const r = rig({ size: 70 * MB + 12345 });
  const out = await r.run();
  assert.equal(out.status, 'published', JSON.stringify(out));
  assert.equal(r.order.filter((x) => x.startsWith('PUT')).length, 7);
  const up = [...r.tt.st.uploads.values()][0];
  assert.equal(up.total, 7);
  assert.equal(up.chunkSize, 10 * MB);
});

test('row 14 (SVC-28): killed after init → re-run re-inits once (the first upload can never post) → exactly 1 post', async () => {
  const r = rig({ size: 20 * MB });
  r.setKill(isPut);
  const first = await r.run();
  assert.equal(first.errorClass, 'retryable');
  assert.ok(r.row.external_handle, 'the handle survived the crash');
  r.setKill(null);
  const second = await r.run();
  assert.equal(second.status, 'published', JSON.stringify(second));
  assert.equal(r.tt.st.inits, 2);
  assert.equal(r.tt.st.posts.length, 1);
  assert.equal(r.row.options.replaced_handles.length, 1);
});

test('row 14: killed mid-upload, twice → second re-init is refused (at most once) → failed, still never two posts', async () => {
  const r = rig({ size: 70 * MB });
  let puts = 0;
  r.setKill((c) => isPut(c) && ++puts === 2);
  assert.equal((await r.run()).errorClass, 'retryable');
  puts = 0;
  const second = await r.run(); // re-init #1, dies again on its 2nd chunk
  assert.equal(second.errorClass, 'retryable');
  r.setKill(null);
  const third = await r.run();
  assert.equal(third.status, undefined);
  assert.equal(third.errorClass, 'terminal_media');
  assert.match(third.detail, /upload did not finish/);
  assert.equal(r.tt.st.inits, 2);
  assert.equal(r.tt.st.posts.length, 0);
});

test('row 14: killed after the upload completed → re-run only polls: no second init, 1 post', async () => {
  const r = rig({ size: 6 * MB });
  r.setKill(({ url }) => url.pathname.endsWith('/status/fetch/'));
  const first = await r.run();
  assert.equal(first.errorClass, 'retryable');
  r.setKill(null);
  const second = await r.run();
  assert.equal(second.status, 'published');
  assert.equal(r.tt.st.inits, 1);
  assert.equal(r.tt.st.posts.length, 1);
});

test('row 14: TikTok still PROCESSING_UPLOAD with every byte received → wait (processing), never re-init', async () => {
  const r = rig({ size: 6 * MB });
  r.setKill(({ url }) => url.pathname.endsWith('/status/fetch/'));
  await r.run();
  r.setKill(null);
  r.tt.failNext('status', { status: 200, body: { data: { status: 'PROCESSING_UPLOAD', uploaded_bytes: 6 * MB }, error: { code: 'ok' } } }, 2);
  const out = await r.run();
  assert.equal(out.status, 'processing');
  assert.ok(out.retryInMs > 0);
  assert.equal(r.tt.st.inits, 1);
});

test('row 14: a run that finds the handle already set by another run leaves the row alone', async () => {
  const r = rig();
  r.row.external_handle = null;
  const adapterRow = { ...r.row };
  r.row.external_handle = 'v_pub_file~other'; // another run saved its handle between claim and init
  const out = await r.adapter.process(adapterRow);
  assert.equal(out.skip, true);
  assert.equal(r.order.filter((x) => x.startsWith('PUT')).length, 0);
});

test('row 15 (SVC-27): privacy no longer offered → awaiting_confirm, init never called', async () => {
  const r = rig({ audited: true, tiktok: { privacy_level: 'PUBLIC_TO_EVERYONE' }, user: { creatorInfo: { privacy_level_options: ['SELF_ONLY'] } } });
  const out = await r.run();
  assert.equal(out.status, 'awaiting_confirm');
  assert.equal(out.detail, SETTINGS_CHANGED_TEXT);
  assert.equal(SETTINGS_CHANGED_TEXT, 'TikTok settings changed — open and confirm again');
  assert.equal(r.tt.st.inits, 0);
});

test('row 15: before the audit only SELF_ONLY is posted; anything else waits for confirmation', async () => {
  const r = rig({ audited: false, tiktok: { privacy_level: 'PUBLIC_TO_EVERYONE' } });
  const out = await r.run();
  assert.equal(out.status, 'awaiting_confirm');
  assert.equal(r.tt.st.inits, 0);
  const ok = rig({ audited: true, tiktok: { privacy_level: 'PUBLIC_TO_EVERYONE' } });
  const pub = await ok.run();
  assert.equal(pub.status, 'published');
  assert.match(pub.permalink, /^https:\/\/www\.tiktok\.com\/@user_open-a\/video\/\d+$/);
});

test('row 15: video longer than max_video_post_duration_sec, no consent, branded+private → nothing sent', async () => {
  const long = rig({ duration: 400 });
  const a = await long.run();
  assert.equal(a.status, 'awaiting_confirm');
  assert.match(a.detail, /too long/);
  assert.equal(long.tt.st.inits, 0);
  const noConsent = rig({ consented: false });
  const b = await noConsent.run();
  assert.equal(b.status, 'awaiting_confirm');
  assert.equal(noConsent.tt.st.calls.length, 0, 'not even creator_info');
  const branded = rig({ tiktok: { brand_content_toggle: true } });
  const c = await branded.run();
  assert.equal(c.status, 'awaiting_confirm');
  assert.equal(branded.tt.st.inits, 0);
});

test('row 15: creator says comments/duet/stitch off → those are disabled in post_info whatever was stored', () => {
  const pi = buildPostInfo({ caption: 'x', options: { tiktok: { privacy_level: 'SELF_ONLY', disable_comment: false, disable_duet: false, disable_stitch: false } } }, { commentDisabled: true, duetDisabled: true, stitchDisabled: true });
  assert.equal(pi.disable_comment, true);
  assert.equal(pi.disable_duet, true);
  assert.equal(pi.disable_stitch, true);
  assert.equal(pi.brand_content_toggle, false);
  assert.equal(pi.brand_organic_toggle, false);
  const long = buildPostInfo({ caption: 'é'.repeat(3000), options: { tiktok: { privacy_level: 'SELF_ONLY' } } }, {});
  assert.equal(long.title.length, 2200);
  assert.equal('title' in buildPostInfo({ caption: '', options: { tiktok: { privacy_level: 'SELF_ONLY' } } }, {}), false);
  assert.equal(recheckCreatorInfo({ privacy_level: 'SELF_ONLY' }, { privacyOptions: ['SELF_ONLY'], maxDurationSec: 60 }, { durationSec: 61, audited: true }).reason, 'too_long');
});

test('row 16: init errors → classes (rate limit, quota, banned, unaudited text, invalid_param)', async () => {
  const cases = [
    [{ status: 429, body: { error: { code: 'rate_limit_exceeded' } } }, 'rate_limited'],
    [{ status: 403, body: { error: { code: 'spam_risk_too_many_posts' } } }, 'quota'],
    [{ status: 403, body: { error: { code: 'reached_active_user_cap' } } }, 'quota'],
    [{ status: 403, body: { error: { code: 'spam_risk_user_banned_from_posting' } } }, 'account_blocked'],
    [{ status: 400, body: { error: { code: 'invalid_param', message: CAPTION } } }, 'terminal_media'],
    [{ status: 502, body: null }, 'retryable'],
  ];
  for (const [answer, cls] of cases) {
    const r = rig();
    r.tt.failNext('init', answer);
    const out = await r.run();
    assert.equal(out.errorClass, cls, JSON.stringify(answer));
    assert.equal(r.row.external_handle, null, 'nothing saved when init failed');
    assert.ok(!JSON.stringify(out).includes(CAPTION));
  }
  const u = rig();
  u.tt.failNext('init', { status: 403, body: { error: { code: 'unaudited_client_can_only_post_to_private_accounts' } } });
  const out = await u.run();
  assert.equal(out.status, 'failed');
  assert.equal(out.errorClass, 'unaudited_private_only');
  assert.equal(out.detail, "TikTok only allows private accounts until our app's audit is done");
});

test('row 16: access_token_invalid → one forced refresh, then the call is retried; twice → auth', async () => {
  const r = rig();
  r.tt.failNext('init', { status: 401, body: { error: { code: 'access_token_invalid' } } });
  const out = await r.run();
  assert.equal(out.status, 'published');
  assert.deepEqual(r.tokenCalls, [false, true]);
  const r2 = rig();
  r2.tt.failNext('creatorinfo', { status: 401, body: { error: { code: 'access_token_invalid' } } }, 2);
  const out2 = await r2.run();
  assert.equal(out2.errorClass, 'auth');
  assert.equal(r2.tt.st.inits, 0);
});

test('row 16: creator_info says the creator can\'t post now → quota (try later), no init', async () => {
  const r = rig();
  r.tt.failNext('creatorinfo', { status: 200, body: { data: {}, error: { code: 'spam_risk_too_many_posts' } } });
  const out = await r.run();
  assert.equal(out.errorClass, 'quota');
  assert.equal(r.tt.st.inits, 0);
});

test('row 13/16: status FAILED reasons — publish_cancelled → cancelled, duration_check_failed → terminal_media, internal → one re-init', async () => {
  const fin = async (reason) => {
    const r = rig({ size: 6 * MB });
    r.setKill(({ url }) => url.pathname.endsWith('/status/fetch/'));
    await r.run();
    r.setKill(null);
    r.tt.failNext('status', { status: 200, body: { data: { status: 'FAILED', fail_reason: reason }, error: { code: 'ok' } } });
    return [await r.run(), r];
  };
  const [c] = await fin('publish_cancelled');
  assert.equal(c.status, 'cancelled');
  const [d] = await fin('duration_check_failed');
  assert.equal(d.errorClass, 'terminal_media');
  const [i, ri] = await fin('internal');
  assert.equal(i.status, 'published');
  assert.equal(ri.tt.st.inits, 2);
});

test('TikTok media spec (checked before contacting TikTok)', () => {
  assert.equal(checkTikTokSpec({ duration: 30, width: 1080, height: 1920, size: 5 * MB, isMp4: true }).ok, true);
  assert.equal(checkTikTokSpec({ duration: 30, width: 1080, height: 1920, size: 5 * MB, isMp4: false }).ok, false);
  assert.equal(checkTikTokSpec({ duration: 601, width: 1080, height: 1920, size: 5 * MB, isMp4: true }).ok, false);
  assert.equal(checkTikTokSpec({ duration: 30, width: 200, height: 1920, size: 5 * MB, isMp4: true }).ok, false);
  assert.equal(checkTikTokSpec({ duration: 30, width: 1080, height: 5000, size: 5 * MB, isMp4: true }).ok, false);
  assert.equal(checkTikTokSpec({ duration: NaN, width: 1080, height: 1920, size: 5 * MB, isMp4: true }).ok, false);
});

test('row 17 (SVC-32): no outcome carries a token, upload_url, open_id or caption', async () => {
  const outs = [];
  const r = rig({ size: 70 * MB });
  let puts = 0;
  r.setKill((c) => isPut(c) && ++puts === 3);
  outs.push(await r.run());
  r.setKill(null);
  outs.push(await r.run());
  const s = JSON.stringify(outs);
  for (const up of r.tt.st.uploads.values()) assert.ok(!s.includes(up.uploadUrl));
  assert.doesNotMatch(s, /act\.|rft\.|open-ad-1|upload_token|My secret caption/);
});
