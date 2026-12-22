// #132 Phase 2 — a fake Meta Graph + rupload server for the Facebook adapter
// tests. It keeps per-video state (bytes received, finished, published) and
// counts every call, so a test can prove "one row → one `start`" across
// crashes. Inject faults with fake.failNext(kind, response|'network'|'kill').
import { GRAPH_BASE, GRAPH_VERSION } from '../../lib/social/graph-version.mjs';

export const RUPLOAD_BASE = `https://rupload.facebook.com/video-upload/${GRAPH_VERSION}`;
export const PAGE_TOKEN = 'EAAGpagetokenSECRETvalue1234567890abcdef';

export function makeFakeMeta({ processingPolls = 1 } = {}) {
  const videos = new Map();
  const counts = { start: 0, upload: 0, finish: 0, status: 0 };
  const faults = [];
  const seen = []; // every request: { method, url, headers, body } (for leak checks)
  let n = 0;
  const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

  function takeFault(kind) {
    const i = faults.findIndex((f) => f.kind === kind);
    if (i < 0) return null;
    return faults.splice(i, 1)[0];
  }

  async function fetch(url, init = {}) {
    const u = String(url);
    const method = (init.method || 'GET').toUpperCase();
    const headers = Object.fromEntries(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), String(v)]));
    seen.push({ method, url: u, headers, body: init.body });

    // ---------------------------------------------------- start / finish
    const reels = u.match(new RegExp(`^${GRAPH_BASE.replace(/[.]/g, '\\.')}/(\\d+)/video_reels$`));
    if (reels && method === 'POST') {
      const body = JSON.parse(init.body || '{}');
      if (body.access_token !== PAGE_TOKEN) return json(400, { error: { code: 190, message: 'Invalid OAuth access token.', type: 'OAuthException' } });
      if (body.upload_phase === 'start') {
        const f = takeFault('start');
        if (f) return respondFault(f);
        counts.start++;
        const id = String(900000 + ++n);
        videos.set(id, { id, page: reels[1], bytes: 0, size: null, finished: false, polls: 0, published: false, description: null });
        return json(200, { video_id: id, upload_url: `${RUPLOAD_BASE}/${id}` });
      }
      if (body.upload_phase === 'finish') {
        const f = takeFault('finish');
        if (f) return respondFault(f);
        counts.finish++;
        const v = videos.get(String(body.video_id));
        if (!v) return json(400, { error: { code: 100, message: 'Invalid video id' } });
        if (v.size == null || v.bytes < v.size) return json(400, { error: { code: 6000, message: 'upload not complete' } });
        v.finished = true;
        v.description = body.description;
        v.videoState = body.video_state;
        return json(200, { success: true });
      }
    }

    // ---------------------------------------------------------- rupload
    const up = u.match(new RegExp(`^${RUPLOAD_BASE.replace(/[.]/g, '\\.')}/(\\d+)$`));
    if (up && method === 'POST') {
      const v = videos.get(up[1]);
      if (!v) return json(400, { error: { code: 100, message: 'unknown video' } });
      if (headers.authorization !== `OAuth ${PAGE_TOKEN}`) return json(401, { error: { code: 190, message: 'bad token' } });
      const offset = Number(headers.offset);
      const size = Number(headers.file_size);
      const chunk = Buffer.from(init.body || []);
      if (offset !== v.bytes) return json(400, { error: { code: 6001, message: 'OffsetInvalidError', type: 'OffsetInvalidError' } });
      v.size = size;
      const f = takeFault('upload');
      if (f && f.response === 'partial') { v.bytes += Math.floor(chunk.length / 2); throw new Error('socket hang up'); }
      if (f) return respondFault(f);
      counts.upload++;
      v.bytes += chunk.length;
      return json(200, { success: true });
    }

    // ----------------------------------------------------------- status
    const st = u.match(new RegExp(`^${GRAPH_BASE.replace(/[.]/g, '\\.')}/(\\d+)\\?fields=status,permalink_url&access_token=(.+)$`));
    if (st && method === 'GET') {
      const f = takeFault('status');
      if (f) return respondFault(f);
      counts.status++;
      const v = videos.get(st[1]);
      if (!v) return json(400, { error: { code: 100, message: 'unknown video' } });
      if (v.finished && !v.published) { v.polls++; if (v.polls > processingPolls) v.published = true; }
      const uploadDone = v.size != null && v.bytes >= v.size;
      return json(200, {
        id: v.id,
        permalink_url: v.published ? `/reel/${v.id}/` : undefined,
        status: {
          video_status: v.forcedStatus || (v.published ? 'ready' : uploadDone ? 'processing' : 'uploading'),
          uploading_phase: { status: uploadDone ? 'complete' : 'in_progress', bytes_transfered: v.bytes },
          processing_phase: { status: v.published ? 'complete' : v.finished ? 'in_progress' : 'not_started' },
          publishing_phase: { status: v.published ? 'complete' : v.finished ? 'in_progress' : 'not_started', publish_status: v.published ? 'published' : 'draft' },
        },
      });
    }
    return json(404, { error: { code: 803, message: `fake meta: no route for ${method} ${u.replace(/access_token=[^&]+/, 'access_token=…')}` } });
  }

  function respondFault(f) {
    if (f.response === 'network') throw new Error('fetch failed: ECONNRESET');
    return json(f.response.status, f.response.body, f.response.headers || {});
  }

  return {
    fetch, videos, counts, seen,
    failNext(kind, response) { faults.push({ kind, response }); },
  };
}

// ---------------------------------------------------------------------------
// #132 Phase 3 — a fake Instagram Graph + rupload (ig-api-upload) for the
// Instagram adapter tests, alongside the Facebook one above. Per-container
// state (bytes, status_code, published) and per-media state; every call is
// counted so a test can prove "one row → at most one media_publish success".
// Faults: fake.failNext(kind, response|'network'|'partial'|'lost') where kind
// is create | upload | status | publish | permalink | list. 'lost' on publish
// = Meta publishes, the answer never arrives.
// ---------------------------------------------------------------------------
export const IG_RUPLOAD_BASE = `https://rupload.facebook.com/ig-api-upload/${GRAPH_VERSION}`;

export function makeFakeInstagram({ processingPolls = 1, token = PAGE_TOKEN } = {}) {
  const containers = new Map();
  const media = new Map();
  const counts = { create: 0, upload: 0, status: 0, publish: 0, published: 0, permalink: 0, list: 0 };
  const faults = [];
  const seen = [];
  let n = 0;
  const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
  const esc = (s) => s.replace(/[.]/g, '\\.');
  const take = (kind) => { const i = faults.findIndex((f) => f.kind === kind); return i < 0 ? null : faults.splice(i, 1)[0]; };
  const respondFault = (f) => { if (f.response === 'network') throw new Error('fetch failed: ECONNRESET'); return json(f.response.status, f.response.body, f.response.headers || {}); };
  const badToken = () => json(400, { error: { code: 190, message: 'Invalid OAuth access token.', type: 'OAuthException' } });

  async function fetch(url, init = {}) {
    const u = String(url);
    const method = (init.method || 'GET').toUpperCase();
    const headers = Object.fromEntries(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), String(v)]));
    seen.push({ method, url: u, headers, body: init.body });

    // ------------------------------------------- create container / publish
    const post = u.match(new RegExp(`^${esc(GRAPH_BASE)}/(\\d+)/(media|media_publish)$`));
    if (post && method === 'POST') {
      const body = JSON.parse(init.body || '{}');
      if (body.access_token !== token) return badToken();
      if (post[2] === 'media') {
        const f = take('create');
        if (f) return respondFault(f);
        counts.create++;
        if (body.media_type !== 'REELS' || body.upload_type !== 'resumable') return json(400, { error: { code: 100, message: 'bad container params' } });
        const id = String(17900000 + ++n);
        containers.set(id, { id, ig: post[1], bytes: 0, size: null, polls: 0, code: 'IN_PROGRESS', forced: null, caption: body.caption, isAi: body.is_ai_generated, params: body, published: false });
        return json(200, { id, uri: `${IG_RUPLOAD_BASE}/${id}` });
      }
      const f = take('publish');
      if (f && f.response !== 'lost') return respondFault(f);
      counts.publish++;
      const c = containers.get(String(body.creation_id));
      if (!c) return json(400, { error: { code: 100, message: 'unknown container' } });
      if (c.published) return json(400, { error: { code: 9007, error_subcode: 2207008, message: 'container already published' } });
      if (statusOf(c) !== 'FINISHED') return json(400, { error: { code: 9007, error_subcode: 2207027, message: 'Media ID is not available' } });
      c.published = true;
      counts.published++;
      const mid = String(18000000 + ++n);
      media.set(mid, { id: mid, ig: c.ig, caption: c.caption, permalink: `https://www.instagram.com/reel/C${mid}/`, timestamp: new Date().toISOString() });
      if (f && f.response === 'lost') throw new Error('fetch failed: socket hang up');
      return json(200, { id: mid });
    }

    // ----------------------------------------------------------- rupload
    const up = u.match(new RegExp(`^${esc(IG_RUPLOAD_BASE)}/(\\d+)$`));
    if (up && method === 'POST') {
      const c = containers.get(up[1]);
      if (!c) return json(400, { error: { code: 100, message: 'unknown container' } });
      if (headers.authorization !== `OAuth ${token}`) return json(401, { error: { code: 190, message: 'bad token' } });
      const offset = Number(headers.offset);
      const chunk = Buffer.from(init.body || []);
      if (offset !== c.bytes) return json(400, { error: { code: 6001, message: 'OffsetInvalidError' } });
      c.size = Number(headers.file_size);
      const f = take('upload');
      if (f && f.response === 'partial') { c.bytes += Math.floor(chunk.length / 2); throw new Error('socket hang up'); }
      if (f) return respondFault(f);
      counts.upload++;
      c.bytes += chunk.length;
      return json(200, { success: true, message: 'Upload successful.' });
    }

    // ------------------------------------------------- GET container / media
    const get = u.match(new RegExp(`^${esc(GRAPH_BASE)}/(\\d+)(/media)?\\?(.+)$`));
    if (get && method === 'GET') {
      const q = new URLSearchParams(get[3]);
      if (q.get('access_token') !== token) return badToken();
      if (get[2]) {
        const f = take('list');
        if (f) return respondFault(f);
        counts.list++;
        const data = [...media.values()].filter((m) => m.ig === get[1]).reverse().slice(0, Number(q.get('limit') || 25)).map((m) => ({ id: m.id, caption: m.caption, permalink: m.permalink, timestamp: m.timestamp }));
        return json(200, { data });
      }
      const c = containers.get(get[1]);
      if (c) {
        const f = take('status');
        if (f) return respondFault(f);
        counts.status++;
        const uploaded = c.size != null && c.bytes >= c.size;
        if (uploaded && !c.published && !c.forced && c.code === 'IN_PROGRESS') { c.polls++; if (c.polls > processingPolls) c.code = 'FINISHED'; }
        const code = statusOf(c);
        return json(200, {
          id: c.id,
          status_code: code,
          status: code === 'ERROR' ? (c.errorText || 'Error: Media upload has failed with error code 2207001') : code === 'FINISHED' ? 'Finished: Media has been uploaded and it is ready to be published.' : code,
          video_status: { uploading_phase: { status: uploaded ? 'complete' : c.bytes ? 'in_progress' : 'not_started', bytes_transferred: c.bytes }, processing_phase: { status: code === 'IN_PROGRESS' ? 'in_progress' : 'complete' } },
        });
      }
      const m = media.get(get[1]);
      if (m) {
        const f = take('permalink');
        if (f) return respondFault(f);
        counts.permalink++;
        return json(200, { id: m.id, permalink: m.permalink });
      }
      return json(400, { error: { code: 100, error_subcode: 33, message: 'Unsupported get request.' } });
    }
    return json(404, { error: { code: 803, message: `fake instagram: no route for ${method} ${u.replace(/access_token=[^&]+/, 'access_token=…')}` } });
  }

  function statusOf(c) {
    if (c.published) return 'PUBLISHED';
    return c.forced || c.code;
  }

  return {
    fetch, containers, media, counts, seen,
    failNext(kind, response) { faults.push({ kind, response }); },
    /** Force a container's status_code (EXPIRED / ERROR), optionally with Meta's status text. */
    force(id, code, errorText) { const c = containers.get(String(id)); c.forced = code; if (errorText) c.errorText = errorText; },
  };
}
