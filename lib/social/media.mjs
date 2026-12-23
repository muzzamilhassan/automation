// #132 Phase 2 (spec D3, D8; EARS S2-12) — the clip bytes for a publication.
//
// Source of truth = the GitHub Release archive the lanes already write
// (`archive-YYYY-MM` / `<videoId>.mp4`). The file is downloaded straight to
// the runner (no public host), checked with ffprobe against Meta's Reels rules
// and handed to the adapter as bytes. The token rides a header only.
//
// #132 public service S4 (spec D6, D8; EARS SVC-17/18): a creator's uploaded
// video has source_asset {kind:'blob', pathname:'svc/<creatorId>/<mediaId>.mp4'}.
// It comes from the PRIVATE svc Blob store with SVC_BLOB_READ_WRITE_TOKEN
// (never the panel's BLOB_READ_WRITE_TOKEN; the SDK would fall back to it if
// no token were passed), and every read is counted with recordRead (the
// Hobby transfer guard) BEFORE the bytes are taken — no counter, no read.
// The archive path below is unchanged; only kind 'blob' takes the new branch.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { redactSecrets } from './social-store.mjs';
import { checkReelSpec } from './adapters/facebook.mjs';

const TAG_RE = /^archive-\d{4}-\d{2}$/;
const NAME_RE = /^[A-Za-z0-9_-]{6,20}\.mp4$/;
const terminal = (detail) => ({ ok: false, errorClass: 'terminal_media', detail });
const retryable = (detail) => ({ ok: false, errorClass: 'retryable', detail });

export async function downloadArchiveAsset(asset, { fetch = globalThis.fetch, repo = process.env.GITHUB_REPOSITORY || 'muzzamilhassan/automation', token = process.env.GITHUB_TOKEN || '' } = {}) {
  if (!asset || !TAG_RE.test(String(asset.tag || '')) || !NAME_RE.test(String(asset.name || ''))) {
    return terminal('no archived copy of this clip (source_asset missing or malformed)');
  }
  const auth = token ? { Authorization: `Bearer ${token}` } : {};
  try {
    const rel = await fetch(`https://api.github.com/repos/${repo}/releases/tags/${asset.tag}`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'quarry-social-publisher', ...auth } });
    if (rel.status === 404) return terminal(`archive release ${asset.tag} not found`);
    if (!rel.ok) return retryable(`GitHub answered ${rel.status} for the archive release`);
    const found = ((await rel.json()).assets || []).find((a) => a.name === asset.name);
    if (!found) return terminal(`${asset.name} is not in archive release ${asset.tag}`);
    const res = await fetch(found.url, { headers: { Accept: 'application/octet-stream', 'User-Agent': 'quarry-social-publisher', ...auth } });
    if (!res.ok) return res.status >= 500 || res.status === 429 ? retryable(`GitHub answered ${res.status} for the clip`) : terminal(`GitHub answered ${res.status} for the clip`);
    const bytes = Buffer.from(await res.arrayBuffer());
    if (!bytes.length) return terminal('the archived clip is empty');
    return { ok: true, bytes, sha256: crypto.createHash('sha256').update(bytes).digest('hex') };
  } catch (e) {
    return retryable(`could not download the clip: ${redactSecrets(e, 160)}`);
  }
}

export function parseProbe(stdout) {
  try {
    const j = JSON.parse(stdout);
    const v = (j.streams || [])[0] || {};
    return { width: Number(v.width), height: Number(v.height), duration: Number(j.format && j.format.duration) };
  } catch {
    return { width: NaN, height: NaN, duration: NaN };
  }
}

export async function ffprobeReel(file, { ffprobe } = {}) {
  const bin = ffprobe || (await import('../ffmpeg.mjs')).resolveBinary('ffprobe');
  const { stdout } = await promisify(execFile)(bin, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', file], { timeout: 60_000 });
  return parseProbe(stdout);
}

/** MP4/MOV family: an ISO base-media file starts with a box whose type is 'ftyp'. */
export const isMp4Bytes = (bytes) => Boolean(bytes && bytes.length >= 12 && bytes.toString('latin1', 4, 8) === 'ftyp');

/**
 * loadMedia(pub) for an adapter: download → probe → the platform's rule.
 * `check` defaults to Facebook's Reels rule; Phase 3 passes Instagram's
 * (it also gets the file size and whether it is an MP4).
 * `svcBlob` ({ token?, get?, recordRead }) is for creator uploads (kind 'blob'):
 * the publisher (S7) passes recordRead = the svc store's recordBlobRead.
 */
export function makeLoadMedia({ fetch, repo, token, probe = ffprobeReel, tmpDir = os.tmpdir(), check = checkReelSpec, svcBlob = null } = {}) {
  return async function loadMedia(pub) {
    const asset = pub && pub.source_asset;
    const dl = asset && asset.kind === 'blob'
      ? await downloadSvcBlob(asset, svcBlob || {})
      : await downloadArchiveAsset(asset, { fetch, repo, token });
    if (!dl.ok) return dl;
    const file = path.join(tmpDir, `social-${crypto.randomUUID()}.mp4`);
    try {
      fs.writeFileSync(file, dl.bytes);
      let meta;
      try {
        meta = await probe(file);
      } catch (e) {
        return retryable(`could not inspect the clip (ffprobe): ${redactSecrets(e, 120)}`);
      }
      const spec = check({ ...meta, size: dl.bytes.length, isMp4: isMp4Bytes(dl.bytes) });
      if (!spec.ok) return terminal(spec.detail);
      return { ok: true, bytes: dl.bytes, sha256: dl.sha256 };
    } finally {
      try { fs.unlinkSync(file); } catch { /* already gone */ }
    }
  };
}

// ---------------------------------------------------------------------------
// #132 S4 — creator uploads in the private svc Blob store
// ---------------------------------------------------------------------------
const SVC_BLOB_PATH_RE = /^svc\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp4$/i;
// The svc store's per-file cap (studio/lib/svc/svc-store-media.mjs MEDIA_MAX_BYTES, Hobby guard).
export const SVC_BLOB_MAX_BYTES = 104_857_600;

const svcToken = (t) => {
  const v = String(t ?? '').trim();
  return /^vercel_blob_rw_[A-Za-z0-9]+_\S+$/.test(v) ? v : null;
};

/**
 * One private read of an uploaded video. → { ok, bytes, sha256 } or
 * { ok:false, errorClass:'terminal_media'|'retryable', detail }. Never puts a
 * Blob URL or token in `detail`.
 */
export async function downloadSvcBlob(asset, { token = process.env.SVC_BLOB_READ_WRITE_TOKEN, get = null, recordRead = null, maxBytes = SVC_BLOB_MAX_BYTES } = {}) {
  const pathname = asset && typeof asset.pathname === 'string' ? asset.pathname : '';
  if (!SVC_BLOB_PATH_RE.test(pathname)) return terminal('no uploaded video for this post (source_asset missing or malformed)');
  const tok = svcToken(token);
  if (!tok) return retryable('SVC_BLOB_READ_WRITE_TOKEN is not configured for the publisher');
  if (typeof recordRead !== 'function') return retryable('the Blob read counter is not wired (Hobby guard): not reading');
  let res;
  try {
    const getFn = get || (await import('@vercel/blob')).get;
    res = await getFn(pathname, { access: 'private', token: tok });
  } catch (e) {
    return retryable(`could not download the uploaded video: ${redactSecrets(e, 160).replace(/https?:\/\/[^\s"'<>]*blob\.vercel-storage\.com[^\s"'<>]*/gi, '[blob]')}`);
  }
  if (!res || res.statusCode !== 200 || !res.stream) return terminal('the uploaded video is no longer in storage');
  const cancel = async () => { try { await res.stream.cancel(); } catch { /* already closed */ } };
  const size = Number(res.headers && res.headers.get && res.headers.get('content-length')) || Number(res.blob && res.blob.size) || 0;
  if (!size) { await cancel(); return retryable('the uploaded video size is unknown'); }
  if (size > maxBytes) { await cancel(); return terminal('the uploaded video is larger than 100 MB'); }
  let counted = false;
  try {
    const r = await recordRead(size);
    counted = Boolean(r && r.ok);
  } catch {
    counted = false;
  }
  if (!counted) { await cancel(); return retryable('could not count the Blob read (Hobby guard): not reading'); }
  try {
    const chunks = [];
    for await (const c of res.stream) chunks.push(Buffer.from(c));
    const bytes = Buffer.concat(chunks);
    if (!bytes.length) return terminal('the uploaded video is empty');
    return { ok: true, bytes, sha256: crypto.createHash('sha256').update(bytes).digest('hex') };
  } catch (e) {
    return retryable(`the uploaded video download broke off: ${redactSecrets(e, 120).replace(/https?:\/\/[^\s"'<>]*blob\.vercel-storage\.com[^\s"'<>]*/gi, '[blob]')}`);
  }
}

/**
 * For the publisher (S7) and cleanup (S8): delete an uploaded video by its
 * stored pathname with the svc token (Blob deletes are free). → { ok, error? }
 */
export async function deleteSvcBlob(pathname, { token = process.env.SVC_BLOB_READ_WRITE_TOKEN, del = null } = {}) {
  if (!SVC_BLOB_PATH_RE.test(String(pathname || ''))) return { ok: false, error: 'bad_pathname' };
  const tok = svcToken(token);
  if (!tok) return { ok: false, error: 'svc_blob_token_missing' };
  try {
    const delFn = del || (await import('@vercel/blob')).del;
    await delFn(pathname, { token: tok });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: redactSecrets(e, 120).replace(/https?:\/\/[^\s"'<>]*blob\.vercel-storage\.com[^\s"'<>]*/gi, '[blob]') };
  }
}
