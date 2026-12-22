// #132 Phase 2 (spec D3, D8; EARS S2-12) — the clip bytes for a publication.
//
// Source of truth = the GitHub Release archive the lanes already write
// (`archive-YYYY-MM` / `<videoId>.mp4`). The file is downloaded straight to
// the runner (no public host), checked with ffprobe against Meta's Reels rules
// and handed to the adapter as bytes. The token rides a header only.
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
 */
export function makeLoadMedia({ fetch, repo, token, probe = ffprobeReel, tmpDir = os.tmpdir(), check = checkReelSpec } = {}) {
  return async function loadMedia(pub) {
    const dl = await downloadArchiveAsset(pub && pub.source_asset, { fetch, repo, token });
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
