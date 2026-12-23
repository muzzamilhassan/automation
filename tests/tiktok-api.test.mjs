// #132 public service S6 — the TikTok Open API client (spec D7, D8, D11;
// Phase 5 D5/D7; EARS SVC-11, SVC-15, SVC-30). Against a fake TikTok only.
// QA: docs/qa/svc-s6-qa.md rows 1, 10, 13, 16.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  TIKTOK_SCOPES, TIKTOK_REDIRECT_URI, AUTHORIZE_URL, buildAuthorizeUrl, pkcePair, exchangeCode, refreshAccessToken,
  revokeTikTokAccess, getUserInfo, queryCreatorInfo, initDirectPost, uploadChunk, fetchPostStatus, planChunks,
  classifyTikTokError, failReasonClass, UNAUDITED_TEXT,
} from '../lib/social/tiktok-api.mjs';
import { makeFakeTikTok } from './fixtures/fake-tiktok.mjs';

const MB = 1024 * 1024;

test('row 1: the authorize URL asks for exactly user.info.basic,video.publish with state, disable_auto_auth=1 and S256 PKCE', () => {
  assert.deepEqual(TIKTOK_SCOPES, ['user.info.basic', 'video.publish']);
  assert.equal(TIKTOK_REDIRECT_URI, 'https://quarry-studio.vercel.app/api/svc/tiktok/callback');
  const { verifier, challenge } = pkcePair();
  assert.match(verifier, /^[A-Za-z0-9._~-]{43,128}$/);
  assert.equal(challenge, crypto.createHash('sha256').update(verifier).digest('hex'), 'TikTok wants hex SHA-256, not base64url');
  const u = new URL(buildAuthorizeUrl({ clientKey: 'ck', state: 'a'.repeat(32), codeChallenge: challenge }));
  assert.equal(u.origin + u.pathname, AUTHORIZE_URL);
  assert.equal(AUTHORIZE_URL, 'https://www.tiktok.com/v2/auth/authorize/');
  const q = Object.fromEntries(u.searchParams);
  assert.deepEqual(q, {
    client_key: 'ck', response_type: 'code', scope: 'user.info.basic,video.publish', redirect_uri: TIKTOK_REDIRECT_URI,
    state: 'a'.repeat(32), disable_auto_auth: '1', code_challenge: challenge, code_challenge_method: 'S256',
  });
  const plain = new URL(buildAuthorizeUrl({ clientKey: 'ck', state: 'b'.repeat(32) }));
  assert.equal(plain.searchParams.has('code_challenge'), false, 'no challenge given → no PKCE params (SVC_TIKTOK_PKCE=off)');
  assert.notEqual(pkcePair().verifier, verifier, 'random each time');
});

test('code exchange + refresh: form-encoded, keys + PKCE verifier sent, tokens normalised, rotation enforced', async () => {
  const tt = makeFakeTikTok();
  const { verifier, challenge } = pkcePair();
  const code = tt.issueCode('open-1', { challenge });
  const keys = { clientKey: tt.clientKey, clientSecret: tt.clientSecret, fetchImpl: tt.fetch };
  const bad = await exchangeCode({ ...keys, code, codeVerifier: 'wrong'.repeat(10) });
  assert.equal(bad.ok, false);
  const code2 = tt.issueCode('open-1', { challenge });
  const r = await exchangeCode({ ...keys, code: code2, codeVerifier: verifier });
  assert.equal(r.ok, true);
  assert.equal(r.token.openId, 'open-1');
  assert.deepEqual(r.token.scopes, ['user.info.basic', 'video.publish']);
  assert.equal(r.token.expiresIn, 86400);
  assert.equal(r.token.refreshExpiresIn, 31536000);
  const ref = await refreshAccessToken({ ...keys, refreshToken: r.token.refreshToken });
  assert.equal(ref.ok, true);
  assert.notEqual(ref.token.refreshToken, r.token.refreshToken);
  const again = await refreshAccessToken({ ...keys, refreshToken: r.token.refreshToken });
  assert.equal(again.ok, false);
  assert.equal(again.errorClass, 'auth', 'a used refresh token is refused');
  assert.equal(again.errorCode, 'invalid_grant');
  const wrongKeys = await refreshAccessToken({ ...keys, clientSecret: 'nope', refreshToken: ref.token.refreshToken });
  assert.equal(wrongKeys.errorClass, 'config', 'our own keys wrong is never the account\'s fault');
  tt.failNext('refresh', 'network');
  assert.equal((await refreshAccessToken({ ...keys, refreshToken: ref.token.refreshToken })).errorClass, 'retryable');
  tt.failNext('refresh', { status: 503, body: { error: 'temporarily_unavailable' } });
  assert.equal((await refreshAccessToken({ ...keys, refreshToken: ref.token.refreshToken })).errorClass, 'retryable');
  const tokenCalls = tt.st.calls.filter((c) => c.path === '/v2/oauth/token/');
  for (const c of tokenCalls) assert.equal(c.headers['Content-Type'], 'application/x-www-form-urlencoded');
});

test('row 10 (S8 contract): revokeTikTokAccess returns {ok} or {ok:false, reason} and never throws', async () => {
  const tt = makeFakeTikTok();
  const pair = tt.seedPair('open-2');
  const keys = { clientKey: tt.clientKey, clientSecret: tt.clientSecret, fetchImpl: tt.fetch };
  assert.deepEqual(await revokeTikTokAccess({ ...keys, accessToken: pair.access_token }), { ok: true });
  assert.deepEqual(tt.st.revoked, ['open-2']);
  const again = await revokeTikTokAccess({ ...keys, accessToken: pair.access_token });
  assert.equal(again.ok, false);
  assert.equal(again.reason, 'invalid_request');
  assert.deepEqual(await revokeTikTokAccess({ ...keys, accessToken: '' }), { ok: false, reason: 'no_token' });
  assert.deepEqual(await revokeTikTokAccess({ accessToken: 'act.x', fetchImpl: tt.fetch }), { ok: false, reason: 'not_configured' });
  tt.failNext('revoke', 'network');
  assert.deepEqual(await revokeTikTokAccess({ ...keys, accessToken: 'act.' + 'q'.repeat(20) }), { ok: false, reason: 'network' });
  tt.failNext('revoke', { status: 500, body: null });
  assert.deepEqual(await revokeTikTokAccess({ ...keys, accessToken: 'act.' + 'q'.repeat(20) }), { ok: false, reason: 'http_500' });
  const garbage = async () => new Response('<html>', { status: 502 });
  assert.deepEqual(await revokeTikTokAccess({ ...keys, accessToken: 'act.' + 'q'.repeat(20), fetchImpl: garbage }), { ok: false, reason: 'http_502' });
  const thrower = () => { throw new Error('boom act.' + 'z'.repeat(30)); };
  const t = await revokeTikTokAccess({ ...keys, accessToken: 'act.' + 'q'.repeat(20), fetchImpl: thrower });
  assert.deepEqual(t, { ok: false, reason: 'network' });
});

test('user info and creator info: Bearer header, normalised fields, HTTP-200 errors read from error.code', async () => {
  const tt = makeFakeTikTok();
  tt.addUser('open-3', { displayName: 'Ana', creatorInfo: { max_video_post_duration_sec: 180 } });
  const pair = tt.seedPair('open-3');
  const u = await getUserInfo({ accessToken: pair.access_token, fetchImpl: tt.fetch });
  assert.equal(u.ok, true);
  assert.deepEqual({ openId: u.user.openId, displayName: u.user.displayName }, { openId: 'open-3', displayName: 'Ana' });
  const call = tt.st.calls.at(-1);
  assert.equal(new URL(call.url).searchParams.get('fields'), 'open_id,display_name,avatar_url');
  const ci = await queryCreatorInfo({ accessToken: pair.access_token, fetchImpl: tt.fetch });
  assert.equal(ci.ok, true);
  assert.equal(ci.info.nickname, 'Ana');
  assert.equal(ci.info.maxDurationSec, 180);
  assert.deepEqual(ci.info.privacyOptions, ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'SELF_ONLY']);
  assert.equal(ci.info.stitchDisabled, true);
  tt.failNext('creatorinfo', { status: 200, body: { data: {}, error: { code: 'spam_risk_too_many_posts', message: 'x' } } });
  const q = await queryCreatorInfo({ accessToken: pair.access_token, fetchImpl: tt.fetch });
  assert.equal(q.ok, false);
  assert.equal(q.errorClass, 'quota');
  const dead = await queryCreatorInfo({ accessToken: 'act.dead' + 'x'.repeat(20), fetchImpl: tt.fetch });
  assert.equal(dead.errorClass, 'auth');
  assert.equal(dead.errorCode, 'access_token_invalid');
});

test('row 13: chunk plan follows TikTok\'s rules (5–64 MB, last ≤128 MB, floor(size/chunk), 1–1000)', () => {
  const check = (size) => {
    const p = planChunks(size);
    assert.equal(p.totalChunkCount, Math.floor(size / p.chunkSize), `count for ${size}`);
    assert.equal(p.ranges.length, p.totalChunkCount);
    assert.equal(p.ranges[0][0], 0);
    assert.equal(p.ranges.at(-1)[1], size - 1);
    for (let i = 1; i < p.ranges.length; i++) assert.equal(p.ranges[i][0], p.ranges[i - 1][1] + 1);
    if (size < 5 * MB) assert.equal(p.chunkSize, size);
    if (size >= 5 * MB) assert.ok(p.chunkSize >= 5 * MB && p.chunkSize <= 64 * MB);
    if (size > 64 * MB) assert.ok(p.totalChunkCount >= 2);
    const last = p.ranges.at(-1);
    assert.ok(last[1] - last[0] + 1 <= 128 * MB);
    assert.ok(p.totalChunkCount >= 1 && p.totalChunkCount <= 1000);
    return p;
  };
  assert.equal(check(1234).totalChunkCount, 1);
  assert.equal(check(5 * MB).totalChunkCount, 1);
  assert.equal(check(64 * MB).totalChunkCount, 1);
  const big = check(64 * MB + 1);
  assert.equal(big.chunkSize, 10 * MB);
  assert.equal(big.totalChunkCount, 6);
  check(100 * MB);
  check(50_000_123);
  check(4 * 1024 * MB - 7);
  assert.throws(() => planChunks(0));
});

test('init → chunks → status against the fake: publish_id + upload_url returned, 206 then 201, status PUBLISH_COMPLETE', async () => {
  const tt = makeFakeTikTok();
  const pair = tt.seedPair('open-4');
  const size = 64 * MB + 3 * MB;
  const plan = planChunks(size);
  const init = await initDirectPost({
    accessToken: pair.access_token, fetchImpl: tt.fetch,
    postInfo: { privacy_level: 'SELF_ONLY', title: 'hi', disable_comment: true, disable_duet: true, disable_stitch: true, brand_content_toggle: false, brand_organic_toggle: false, is_aigc: false },
    videoSize: size, chunkSize: plan.chunkSize, totalChunkCount: plan.totalChunkCount,
  });
  assert.equal(init.ok, true);
  assert.match(init.publishId, /^v_pub_file/);
  assert.match(init.uploadUrl, /^https:\/\/open-upload\.tiktokapis\.com\//);
  const bytes = Buffer.alloc(size, 7);
  const codes = [];
  for (const [a, b] of plan.ranges) {
    const r = await uploadChunk({ uploadUrl: init.uploadUrl, bytes: bytes.subarray(a, b + 1), start: a, end: b, total: size, contentType: 'video/mp4', fetchImpl: tt.fetch });
    assert.equal(r.ok, true);
    codes.push(r.httpStatus);
  }
  assert.deepEqual(codes, [...Array(plan.ranges.length - 1).fill(206), 201]);
  const s = await fetchPostStatus({ accessToken: pair.access_token, publishId: init.publishId, fetchImpl: tt.fetch });
  assert.equal(s.ok, true);
  assert.equal(s.status, 'PUBLISH_COMPLETE');
  assert.equal(s.uploadedBytes, size);
  assert.deepEqual(s.postIds, []);
  // a chunk out of order is refused (416) and classified
  const init2 = await initDirectPost({ accessToken: pair.access_token, fetchImpl: tt.fetch, postInfo: { privacy_level: 'SELF_ONLY', brand_content_toggle: false, brand_organic_toggle: false }, videoSize: 6 * MB, chunkSize: 6 * MB, totalChunkCount: 1 });
  const wrong = await uploadChunk({ uploadUrl: init2.uploadUrl, bytes: Buffer.alloc(10), start: 5, end: 14, total: 6 * MB, contentType: 'video/mp4', fetchImpl: tt.fetch });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.httpStatus, 416);
  assert.equal(wrong.errorClass, 'retryable');
  assert.doesNotMatch(JSON.stringify(wrong), /upload_token|open-upload/, 'the upload URL never appears in a result');
});

test('row 16: every TikTok answer maps to the D7 error classes', () => {
  const c = (httpStatus, code) => classifyTikTokError({ httpStatus, code }).errorClass;
  assert.equal(classifyTikTokError({ networkError: new Error('x') }).errorClass, 'retryable');
  assert.equal(c(500, ''), 'retryable');
  assert.equal(c(503, 'internal_error'), 'retryable');
  assert.equal(c(429, 'rate_limit_exceeded'), 'rate_limited');
  assert.ok(classifyTikTokError({ httpStatus: 429, code: 'rate_limit_exceeded' }).retryInMs >= 60_000);
  assert.equal(c(403, 'spam_risk_too_many_posts'), 'quota');
  assert.equal(c(200, 'reached_active_user_cap'), 'quota');
  assert.equal(c(403, 'spam_risk_too_many_pending_share'), 'quota');
  assert.equal(c(401, 'access_token_invalid'), 'auth');
  assert.equal(c(401, 'scope_not_authorized'), 'auth');
  assert.equal(c(403, 'spam_risk_user_banned_from_posting'), 'account_blocked');
  assert.equal(c(403, 'spam_risk_something_new'), 'account_blocked');
  assert.equal(c(400, 'invalid_param'), 'terminal_media');
  assert.equal(c(403, 'privacy_level_option_mismatch'), 'settings_changed');
  assert.equal(c(403, 'url_ownership_unverified'), 'terminal_config');
  const un = classifyTikTokError({ httpStatus: 403, code: 'unaudited_client_can_only_post_to_private_accounts' });
  assert.equal(un.errorClass, 'unaudited_private_only');
  assert.equal(un.detail, "TikTok only allows private accounts until our app's audit is done");
  assert.equal(UNAUDITED_TEXT, "TikTok only allows private accounts until our app's audit is done");
  assert.equal(c(400, 'invalid_publish_id'), 'terminal_config');
  assert.equal(c(418, 'brand_new_code'), 'retryable', 'unknown 4xx stays retryable (attempts bound it)');
  // fail_reason values from status/fetch
  const f = (r) => failReasonClass(r).errorClass;
  assert.equal(f('internal'), 'retryable');
  assert.equal(f('auth_removed'), 'auth');
  for (const r of ['duration_check_failed', 'file_format_check_failed', 'frame_rate_check_failed', 'picture_size_check_failed']) assert.equal(f(r), 'terminal_media');
  assert.equal(failReasonClass('publish_cancelled').status, 'cancelled');
  assert.equal(f('spam_risk_too_many_posts'), 'quota');
  assert.equal(f('spam_risk_user_banned_from_posting'), 'account_blocked');
  assert.equal(f('spam_risk_text'), 'terminal_content');
  assert.equal(f('spam_risk'), 'terminal_content');
  assert.equal(f('who_knows'), 'terminal_media');
});

test('no detail ever carries a raw TikTok message, token or log id', () => {
  const r = classifyTikTokError({ httpStatus: 401, code: 'access_token_invalid', message: 'token act.' + 'x'.repeat(30) + ' is bad' });
  assert.doesNotMatch(r.detail, /act\.|LOG|is bad/);
});
