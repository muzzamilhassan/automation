// Slide posts (SL8, SL9): the finished pictures are kept as GitHub Release files (`slides-YYYY-MM`), like the clips' archive.
import crypto from 'node:crypto';
import { redactSecrets } from '../social/social-store.mjs';

const API = 'https://api.github.com';
const repoOf = (env) => env.GITHUB_REPOSITORY || env.GH_REPO || 'muzzamilhassan/automation';
const headers = (token) => ({ Accept: 'application/vnd.github+json', 'User-Agent': 'quarry-slides', ...(token ? { Authorization: `Bearer ${token}` } : {}) });
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // Instagram's limit
export const isJpeg = (b) => Boolean(b && b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff);

/** files: [{ name, bytes, type }] → { ok, tag, assets: [{ id, name, url }] }. A file of the same name is replaced. */
export async function uploadFiles(files, { env = process.env, fetch = globalThis.fetch, now = new Date() } = {}) {
  const token = env.GH_TOKEN || env.GITHUB_TOKEN || '';
  const base = `${API}/repos/${repoOf(env)}/releases`;
  const tag = `slides-${now.toISOString().slice(0, 7)}`;
  const get = () => fetch(`${base}/tags/${tag}`, { headers: headers(token) });
  let r = await get();
  if (r.status === 404) {
    const c = await fetch(base, { method: 'POST', headers: { ...headers(token), 'Content-Type': 'application/json' }, body: JSON.stringify({ tag_name: tag, name: `Slide posts ${tag.slice(7)}`, body: 'Pictures of the slide posts (made automatically).', make_latest: 'false' }) });
    r = c.ok ? c : await get();
  }
  if (!r.ok) return { ok: false, error: `GitHub answered ${r.status} for ${tag}` };
  const rel = await r.json();
  const assets = [];
  for (const f of files) {
    const old = (rel.assets || []).find((a) => a.name === f.name);
    if (old) await fetch(`${base}/assets/${old.id}`, { method: 'DELETE', headers: headers(token) });
    const up = await fetch(`https://uploads.github.com/repos/${repoOf(env)}/releases/${rel.id}/assets?name=${encodeURIComponent(f.name)}`, { method: 'POST', headers: { ...headers(token), 'Content-Type': f.type || 'image/jpeg' }, body: f.bytes });
    if (!up.ok) return { ok: false, error: `GitHub answered ${up.status} for ${f.name}` };
    const a = await up.json();
    assets.push({ id: a.id, name: a.name, url: a.browser_download_url });
  }
  return { ok: true, tag, assets };
}

/** loadMedia for a slide post: source_asset { kind:'slides', ids:[…] } → { ok, images:[Buffer], sha256 }. */
export function makeLoadSlides({ env = process.env, fetch = globalThis.fetch } = {}) {
  return async function loadSlides(pub) {
    const ids = pub && pub.source_asset && pub.source_asset.kind === 'slides' ? pub.source_asset.ids : null;
    if (!Array.isArray(ids) || ids.length < 2 || ids.length > 10 || !ids.every((n) => Number.isInteger(n) && n > 0)) return { ok: false, errorClass: 'terminal_media', detail: 'this slide post has no saved pictures' };
    const token = env.GH_TOKEN || env.GITHUB_TOKEN || '';
    try {
      const images = [];
      for (const id of ids) {
        const r = await fetch(`${API}/repos/${repoOf(env)}/releases/assets/${id}`, { headers: { ...headers(token), Accept: 'application/octet-stream' } });
        if (!r.ok) return { ok: false, errorClass: r.status >= 500 || r.status === 429 || r.status === 403 ? 'retryable' : 'terminal_media', detail: `GitHub answered ${r.status} for a slide` };
        const b = Buffer.from(await r.arrayBuffer());
        if (!isJpeg(b) || b.length > MAX_IMAGE_BYTES) return { ok: false, errorClass: 'terminal_media', detail: 'a saved slide is not a JPEG under 8 MB' };
        images.push(b);
      }
      return { ok: true, images, sha256: crypto.createHash('sha256').update(Buffer.concat(images)).digest('hex') };
    } catch (e) {
      return { ok: false, errorClass: 'retryable', detail: `could not download the slides: ${redactSecrets(e, 160)}` };
    }
  };
}
