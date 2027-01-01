// Loaded into every node process of a rehearsal (NODE_OPTIONS=--import): YouTube, the database and the whole internet are
// stand-ins, so nothing can be uploaded, posted or reported. What would have been sent is written to REHEARSE_LOG.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

const log = (o) => fs.appendFileSync(process.env.REHEARSE_LOG, `${JSON.stringify(o)}\n`);
const CASE = process.env.REHEARSE_CASE || 'normal';
const used = () => { try { return JSON.parse(fs.readFileSync(process.env.REHEARSE_USED, 'utf8')); } catch { return []; } };
const sha = (b) => createHash('sha256').update(b).digest('hex').slice(0, 16);
const pipe = async (s) => { const c = []; if (s && s[Symbol.asyncIterator]) for await (const x of s) c.push(Buffer.from(x)); else if (s) c.push(Buffer.from(s)); return Buffer.concat(c); };
const keep = async (name, b) => { const f = path.join(path.dirname(process.env.REHEARSE_LOG), name); fs.writeFileSync(f, b); return { file: name, bytes: b.length, sha: sha(b) }; };
const plain = async (v, name) => { if (v?.media?.body) { const b = await pipe(v.media.body); return { ...v, media: await keep(name, b) }; } return v; };
let n = 0;
const answers = {
  'channels.list': () => ({ items: [{ id: 'UC-test', contentDetails: { relatedPlaylists: { uploads: 'UU-test' } }, snippet: { title: 'test' } }] }),
  'playlistItems.list': () => ({ items: used().map((t, i) => ({ snippet: { title: t, publishedAt: '2026-12-01T00:00:00Z', resourceId: { videoId: `old${i}` } }, contentDetails: { videoId: `old${i}`, videoPublishedAt: '2026-12-01T00:00:00Z' } })) }),
  'videos.list': (a) => ({ items: String([a?.id].flat().join(',')).split(',').filter(Boolean).map((id) => ({ id, snippet: { title: id, publishedAt: new Date().toISOString() }, status: { uploadStatus: 'processed', privacyStatus: 'private' }, statistics: { viewCount: '1' }, contentDetails: { duration: 'PT1M' } })) }),
};
const youtube = new Proxy({}, { get: (_t, api) => new Proxy({}, { get: (_u, call) => async (args) => { const name = `${String(api)}.${String(call)}`; const id = ++n; const a = await plain(args, `${process.pid}-${id}-${name}.bin`); if (!/list$/.test(name)) log({ youtube: name, args: a }); return { data: answers[name] ? answers[name](args) : { items: [], id: 'x' } }; } }) });
globalThis.__rehearse = { google: { youtube: () => youtube, youtubeAnalytics: () => youtube, auth: { OAuth2: class { setCredentials(c) { this.credentials = c; } async getAccessToken() { return { token: 'test' }; } async getRequestHeaders() { return {}; } on() {} } } } };

globalThis.fetch = async (url, init = {}) => {
  const u = String(url?.url || url).replace(/([?&](?:key|access_token)=)[^&]+/g, '$1x'); const m = (init.method || 'GET').toUpperCase(); const json = (o, status = 200, headers = {}) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status, headers });
  if (/googleapis\.com\/upload\/youtube\/v3\/videos/.test(u) && !/session=/.test(u)) { log({ upload: 'opened', resource: JSON.parse(init.body) }); return json('', 200, { location: 'https://www.googleapis.com/upload/youtube/v3/videos?session=1' }); }
  if (/session=1/.test(u)) {
    const b = init.body && typeof init.body !== 'string' ? await pipe(Buffer.isBuffer(init.body) || init.body instanceof Uint8Array ? init.body : new Uint8Array(await new Response(init.body).arrayBuffer())) : Buffer.alloc(0);
    if (!b.length) { log({ upload: 'asked how much arrived' }); return json('', CASE === 'broken' ? 404 : 308); }
    if (CASE === 'broken') { log({ upload: 'BROKEN OFF', bytes: b.length }); process.exit(70); }
    const k = await keep(`${process.pid}-upload.mp4`, b); log({ upload: 'sent', ...k }); return json({ id: `NEW${k.sha.slice(0, 8)}`, status: { uploadStatus: 'uploaded' } }, 201);
  }
  log({ net: `${m} ${u.slice(0, 160)}` }); return json({ error: { message: 'rehearsal: no internet' } }, 503);
};
registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'googleapis') return { url: 'data:text/javascript,export const google = globalThis.__rehearse.google; export default { google };', shortCircuit: true };
  if (spec === 'postgres' && ctx.parentURL && !/package\.json$/.test(ctx.parentURL)) return { url: pathToFileURL(path.join(import.meta.dirname, 'db.mjs')).href, shortCircuit: true };
  return next(spec, ctx);
} });
