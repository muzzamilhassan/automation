// #132 public service S6 — an in-memory stand-in for TikTok's Open API
// (OAuth token / refresh / revoke, user info, Content Posting API direct post,
// chunked upload, status fetch). It is a `fetch` replacement: tests inject
// `fake.fetch` and nothing ever reaches the network. It follows the shapes in
// the docs cited in docs/qa/svc-s6-qa.md, and it is strict where TikTok is:
//   - a refresh token works ONCE; refreshing returns a new pair and kills the old one;
//   - chunks must arrive in order with exact Content-Range / Content-Length;
//   - total_chunk_count must equal floor(video_size / chunk_size);
//   - a post "reaches the profile" only when the last chunk lands (counted in `posts`).
// Error injection: fake.failNext(key, { status, body } | 'network') — key is
// one of token, refresh, revoke, userinfo, creatorinfo, init, upload, status.
import crypto from 'node:crypto';

export const FAKE_UPLOAD_HOST = 'https://open-upload.tiktokapis.com';
const MB = 1024 * 1024;

export function makeFakeTikTok({ clientKey = 'sbaw-fake-client-key', clientSecret = 'fake-client-secret-' + 'z'.repeat(20), now = () => Date.now() } = {}) {
  const st = {
    codes: new Map(), // code -> { openId, scopes, challenge }
    access: new Map(), // token -> { openId, exp, revoked }
    refresh: new Map(), // token -> { openId, used }
    users: new Map(), // openId -> { displayName, avatarUrl, creatorInfo }
    uploads: new Map(), // publishId -> { size, chunkSize, total, next, received, status, failReason, postInfo, openId, uploadUrl }
    calls: [],
    inits: 0,
    posts: [], // publish ids that reached a profile
    revoked: [],
    queue: new Map(),
    statusScript: new Map(), // publishId -> [status answers in order]
    accessTtlSec: 86400,
    refreshTtlSec: 31536000,
    refreshDelayMs: 0,
  };
  let seq = 0;
  const rid = (p) => `${p}.${crypto.randomBytes(18).toString('hex')}`;

  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const apiErr = (status, code, message = '') => json(status, { data: {}, error: { code, message, log_id: 'LOG' + (++seq) } });
  const oauthErr = (status, error, desc = '') => json(status, { error, error_description: desc, log_id: 'LOG' + (++seq) });

  function addUser(openId, { displayName = 'Creator ' + openId.slice(0, 4), avatarUrl = 'https://p16.tiktokcdn.com/avatar/' + openId.slice(0, 6) + '.jpg', creatorInfo = {} } = {}) {
    st.users.set(openId, {
      displayName,
      avatarUrl,
      creatorInfo: {
        creator_avatar_url: avatarUrl,
        creator_username: 'user_' + openId.slice(0, 6),
        creator_nickname: displayName,
        privacy_level_options: ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'SELF_ONLY'],
        comment_disabled: false,
        duet_disabled: false,
        stitch_disabled: true,
        max_video_post_duration_sec: 300,
        ...creatorInfo,
      },
    });
  }

  /** The user approved on TikTok's screen: a one-time code for these scopes (and the PKCE challenge, if any). */
  function issueCode(openId, { scopes = ['user.info.basic', 'video.publish'], challenge = null } = {}) {
    if (!st.users.has(openId)) addUser(openId);
    const code = 'code_' + crypto.randomBytes(8).toString('hex');
    st.codes.set(code, { openId, scopes, challenge });
    return code;
  }

  function mintPair(openId, scopes) {
    const a = rid('act');
    const r = rid('rft');
    st.access.set(a, { openId, exp: now() + st.accessTtlSec * 1000, revoked: false, scopes });
    st.refresh.set(r, { openId, used: false, scopes });
    return { access_token: a, expires_in: st.accessTtlSec, open_id: openId, refresh_expires_in: st.refreshTtlSec, refresh_token: r, scope: scopes.join(','), token_type: 'Bearer' };
  }

  /** A pair issued directly (tests seeding an already-connected account). */
  function seedPair(openId, { scopes = ['user.info.basic', 'video.publish'] } = {}) {
    if (!st.users.has(openId)) addUser(openId);
    return mintPair(openId, scopes);
  }

  const take = (key) => {
    const q = st.queue.get(key);
    if (!q || !q.length) return null;
    return q.shift();
  };
  function failNext(key, answer, times = 1) {
    const q = st.queue.get(key) || [];
    for (let i = 0; i < times; i++) q.push(answer);
    st.queue.set(key, q);
  }
  const injected = (key) => {
    const a = take(key);
    if (!a) return null;
    if (a === 'network') throw new TypeError('fetch failed: ECONNRESET');
    if (a === 'garbage') return new Response('<html>oops</html>', { status: a.status || 502 });
    return json(a.status, a.body);
  };

  const bearer = (init) => {
    const h = init && init.headers ? init.headers : {};
    const v = typeof h.get === 'function' ? h.get('authorization') : (h.Authorization || h.authorization || '');
    return String(v || '').replace(/^Bearer\s+/i, '');
  };
  const liveAccess = (init) => {
    const t = st.access.get(bearer(init));
    if (!t || t.revoked || t.exp <= now()) return null;
    return t;
  };
  const header = (init, name) => {
    const h = (init && init.headers) || {};
    if (typeof h.get === 'function') return h.get(name);
    const k = Object.keys(h).find((x) => x.toLowerCase() === name.toLowerCase());
    return k ? h[k] : undefined;
  };

  async function fetch(input, init = {}) {
    const url = new URL(String(input));
    const method = String(init.method || 'GET').toUpperCase();
    st.calls.push({ method, path: url.pathname, url: url.href, headers: init.headers || {}, body: init.body });

    if (url.origin === 'https://open.tiktokapis.com' && url.pathname === '/v2/oauth/token/') {
      const f = new URLSearchParams(String(init.body || ''));
      const grant = f.get('grant_type');
      const inj = injected(grant === 'refresh_token' ? 'refresh' : 'token');
      if (inj) return inj;
      if (header(init, 'content-type') !== 'application/x-www-form-urlencoded') return oauthErr(400, 'invalid_request', 'content type');
      if (f.get('client_key') !== clientKey || f.get('client_secret') !== clientSecret) return oauthErr(401, 'invalid_client', 'client');
      if (grant === 'authorization_code') {
        const c = st.codes.get(f.get('code'));
        if (!c) return oauthErr(400, 'invalid_grant', 'code');
        st.codes.delete(f.get('code'));
        if (f.get('redirect_uri') !== 'https://quarry-studio.vercel.app/api/svc/tiktok/callback') return oauthErr(400, 'invalid_request', 'Redirect_uri is not matched with the uri when requesting code.');
        if (c.challenge) {
          const v = f.get('code_verifier') || '';
          if (crypto.createHash('sha256').update(v).digest('hex') !== c.challenge) return oauthErr(400, 'invalid_grant', 'pkce');
        }
        return json(200, mintPair(c.openId, c.scopes));
      }
      if (grant === 'refresh_token') {
        if (st.refreshDelayMs) await new Promise((r) => setTimeout(r, st.refreshDelayMs));
        const r = st.refresh.get(f.get('refresh_token'));
        if (!r || r.used) return oauthErr(400, 'invalid_grant', 'refresh token invalid');
        r.used = true; // rotation: the old refresh token stops working at once
        return json(200, mintPair(r.openId, r.scopes));
      }
      return oauthErr(400, 'unsupported_grant_type');
    }

    if (url.origin === 'https://open.tiktokapis.com' && url.pathname === '/v2/oauth/revoke/') {
      const inj = injected('revoke');
      if (inj) return inj;
      const f = new URLSearchParams(String(init.body || ''));
      if (f.get('client_key') !== clientKey || f.get('client_secret') !== clientSecret) return oauthErr(401, 'invalid_client');
      const t = st.access.get(f.get('token'));
      if (!t || t.revoked || t.exp <= now()) return oauthErr(400, 'invalid_request', 'token');
      // the whole authorization goes: every token of this user for this app
      for (const v of st.access.values()) if (v.openId === t.openId) v.revoked = true;
      for (const v of st.refresh.values()) if (v.openId === t.openId) v.used = true;
      st.revoked.push(t.openId);
      return json(200, {});
    }

    if (url.origin === 'https://open.tiktokapis.com' && url.pathname === '/v2/user/info/') {
      const inj = injected('userinfo');
      if (inj) return inj;
      const t = liveAccess(init);
      if (!t) return apiErr(401, 'access_token_invalid', 'The access token is invalid or not found in the request.');
      const u = st.users.get(t.openId);
      return json(200, { data: { user: { open_id: t.openId, display_name: u.displayName, avatar_url: u.avatarUrl } }, error: { code: 'ok', message: '', log_id: 'L' } });
    }

    if (url.origin === 'https://open.tiktokapis.com' && url.pathname === '/v2/post/publish/creator_info/query/') {
      const inj = injected('creatorinfo');
      if (inj) return inj;
      const t = liveAccess(init);
      if (!t) return apiErr(401, 'access_token_invalid');
      if (!t.scopes.includes('video.publish')) return apiErr(401, 'scope_not_authorized');
      return json(200, { data: { ...st.users.get(t.openId).creatorInfo }, error: { code: 'ok', message: '', log_id: 'L' } });
    }

    if (url.origin === 'https://open.tiktokapis.com' && url.pathname === '/v2/post/publish/video/init/') {
      const inj = injected('init');
      if (inj) return inj;
      const t = liveAccess(init);
      if (!t) return apiErr(401, 'access_token_invalid');
      let body;
      try { body = JSON.parse(String(init.body)); } catch { return apiErr(400, 'invalid_param', 'body'); }
      const pi = body.post_info || {};
      const si = body.source_info || {};
      const ci = st.users.get(t.openId).creatorInfo;
      if (!ci.privacy_level_options.includes(pi.privacy_level)) return apiErr(403, 'privacy_level_option_mismatch');
      if (typeof pi.brand_content_toggle !== 'boolean' || typeof pi.brand_organic_toggle !== 'boolean') return apiErr(400, 'invalid_param', 'brand toggles required');
      if (si.source !== 'FILE_UPLOAD') return apiErr(400, 'invalid_param', 'source');
      const size = Number(si.video_size), chunk = Number(si.chunk_size), total = Number(si.total_chunk_count);
      if (!(size > 0) || !(chunk > 0) || total !== Math.floor(size / chunk)) return apiErr(400, 'invalid_param', 'chunk count');
      if (size >= 5 * MB && (chunk < 5 * MB || chunk > 64 * MB)) return apiErr(400, 'invalid_param', 'chunk size');
      if (size < 5 * MB && chunk !== size) return apiErr(400, 'invalid_param', 'small file must be one chunk');
      if (size > 64 * MB && total < 2) return apiErr(400, 'invalid_param', 'large file must be chunked');
      if (total < 1 || total > 1000) return apiErr(400, 'invalid_param', 'chunk total');
      st.inits++;
      const publishId = 'v_pub_file~v2-1.' + (++seq) + crypto.randomBytes(4).toString('hex');
      const uploadUrl = `${FAKE_UPLOAD_HOST}/upload/?upload_id=${seq}&upload_token=${crypto.randomBytes(8).toString('hex')}`;
      st.uploads.set(publishId, { publishId, size, chunkSize: chunk, total, next: 0, received: 0, status: 'PROCESSING_UPLOAD', failReason: null, postInfo: pi, openId: t.openId, uploadUrl });
      return json(200, { data: { publish_id: publishId, upload_url: uploadUrl }, error: { code: 'ok', message: '', log_id: 'L' } });
    }

    if (url.origin === FAKE_UPLOAD_HOST) {
      const inj = injected('upload');
      if (inj) return inj;
      const up = [...st.uploads.values()].find((u) => u.uploadUrl === url.href);
      if (!up) return new Response(null, { status: 404 });
      if (method !== 'PUT') return new Response(null, { status: 400 });
      const bytes = Buffer.from(init.body);
      const len = Number(header(init, 'content-length'));
      const range = String(header(init, 'content-range') || '');
      const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(range);
      const type = header(init, 'content-type');
      if (!['video/mp4', 'video/quicktime', 'video/webm'].includes(type)) return new Response(null, { status: 400 });
      if (len !== bytes.length || !m) return new Response(null, { status: 400 });
      const [first, last, total] = [Number(m[1]), Number(m[2]), Number(m[3])];
      if (total !== up.size || first !== up.received || last - first + 1 !== bytes.length) return new Response(null, { status: 416 });
      const isLast = up.next === up.total - 1;
      const want = isLast ? up.size - up.received : up.chunkSize;
      if (bytes.length !== want) return new Response(null, { status: 416 });
      if (isLast && want > 128 * MB) return new Response(null, { status: 400 });
      up.received += bytes.length;
      up.next++;
      if (up.received === up.size) {
        up.status = 'PUBLISH_COMPLETE';
        st.posts.push(up.publishId);
        return new Response(null, { status: 201, headers: { 'content-range': `bytes 0-${up.received - 1}/${up.size}` } });
      }
      return new Response(null, { status: 206, headers: { 'content-range': `bytes 0-${up.received - 1}/${up.size}` } });
    }

    if (url.origin === 'https://open.tiktokapis.com' && url.pathname === '/v2/post/publish/status/fetch/') {
      const inj = injected('status');
      if (inj) return inj;
      const t = liveAccess(init);
      if (!t) return apiErr(401, 'access_token_invalid');
      let body;
      try { body = JSON.parse(String(init.body)); } catch { return apiErr(400, 'invalid_param'); }
      const up = st.uploads.get(body.publish_id);
      if (!up) return apiErr(400, 'invalid_publish_id');
      if (up.openId !== t.openId) return apiErr(400, 'token_not_authorized_for_specified_publish_id');
      const script = st.statusScript.get(body.publish_id);
      if (script && script.length) {
        const s = script.shift();
        return json(200, { data: { publicaly_available_post_id: [], uploaded_bytes: up.received, ...s }, error: { code: 'ok', message: '', log_id: 'L' } });
      }
      const data = { status: up.status, uploaded_bytes: up.received, publicaly_available_post_id: up.status === 'PUBLISH_COMPLETE' && up.postInfo.privacy_level === 'PUBLIC_TO_EVERYONE' ? [7451234567890123456] : [] };
      if (up.status === 'FAILED') data.fail_reason = up.failReason;
      return json(200, { data, error: { code: 'ok', message: '', log_id: 'L' } });
    }

    throw new Error(`fake TikTok: unexpected ${method} ${url.href}`);
  }

  return { fetch, st, clientKey, clientSecret, addUser, issueCode, seedPair, failNext, MB };
}
