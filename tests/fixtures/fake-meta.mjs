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
