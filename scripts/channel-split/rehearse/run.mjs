// A whole day of a channel without uploading anything: node scripts/channel-split/rehearse/run.mjs <slug> <old|own> <outdir> [--case=normal|broken|empty] [--part=short|long|all]
// Makes a copy of the repository in <outdir>/repo, starts a small test database and runs the real daily job in the copy, with the
// stand-ins of hook.mjs. No key and no sign-in is given to it. Needs: REHEARSE_PG = a folder with @electric-sql/pglite and pglite-socket.
// normal = the long script is written, approved and made, plus the day's Short. broken = the upload breaks off, then a second run. empty = every finished script is used.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const [slug, which, outArg] = process.argv.slice(2); const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] || d;
const what = opt('case', 'normal'), part = opt('part', 'all'); if (!slug || !['old', 'own'].includes(which) || !outArg) throw new Error('see the first line of this file');
const from = process.cwd(); const out = path.resolve(outArg); const repo = path.join(out, 'repo'); fs.mkdirSync(repo, { recursive: true });
for (const f of execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8', maxBuffer: 1e8 }).split('\n')) if (f && !/^(docs|e2e|tests|product|\.claude|\.github)\//.test(f) && fs.existsSync(f)) { const o = path.join(repo, f); fs.mkdirSync(path.dirname(o), { recursive: true }); fs.copyFileSync(f, o); }
const link = (a, b) => { if (!fs.existsSync(b)) fs.symlinkSync(fs.realpathSync(a), b, 'junction'); };
link('node_modules', path.join(repo, 'node_modules')); link('explainer/node_modules', path.join(repo, 'explainer', 'node_modules')); link('explainer/node_modules', path.join(repo, 'channels', slug, 'code', 'explainer', 'node_modules'));
const setF = path.join(repo, 'channels', slug, 'own-code.json'); fs.writeFileSync(setF, JSON.stringify({ ...JSON.parse(fs.readFileSync(setF, 'utf8')), use: which }));
fs.writeFileSync(path.join(repo, 'yt-mcp', 'channel-keys.json'), '{}');

const req = createRequire(path.join(process.env.REHEARSE_PG, 'package.json')); const load = (n) => import(pathToFileURL(req.resolve(n)).href);
const { PGlite } = await load('@electric-sql/pglite'); const { PGLiteSocketServer } = await load('@electric-sql/pglite-socket');
const pg = await PGlite.create(); const port = 20000 + Math.floor(Math.random() * 20000); const server = new PGLiteSocketServer({ db: pg, port, host: '127.0.0.1', maxConnections: 20 }); await server.start();
const { makeRegistryDb } = await import(pathToFileURL(path.resolve('studio/lib/template-registry-db.js')).href);
const reg = makeRegistryDb(async (q, p = []) => (await pg.query(q, p)).rows); await reg.ensureSchema();
await pg.query('CREATE TABLE IF NOT EXISTS dedupe_verdicts (id bigserial PRIMARY KEY, channel_id text, script_kind text, job_id text, verdict text, top_match_id text, score real, threshold real, created_at timestamptz DEFAULT now())');
await (await import(pathToFileURL(path.resolve('studio/lib/provider-routing.js')).href)).makeProviderRouting(async (q, p = []) => (await pg.query(q, p)).rows).ensureSchema();
const kit = JSON.parse(fs.readFileSync('yt-mcp/studio-channels.json', 'utf8')).channels.find((c) => c.slug === slug).kit;
await pg.query('INSERT INTO channel_template_assignments (channel_id, family_id, pinned_major, pinned_version, assigned_by) VALUES ($1,$2,$3,$4,$5)', [slug, kit.templateId, kit.templateMajor || 1, kit.templateVersion || '1.0.0', 'rehearsal']);

const LOG = path.join(out, 'sent.jsonl'), USED = path.join(out, 'used.json'); fs.writeFileSync(LOG, '');
const allTitles = async () => { const b = await import(pathToFileURL(path.resolve(`channels/${slug}/scripts/long.mjs`)).href), s = await import(pathToFileURL(path.resolve(`channels/${slug}/scripts/shorts.mjs`)).href); return [...Object.values(b), ...Object.values(s)].filter(Array.isArray).flat().map((x) => x?.title).filter(Boolean); };
fs.writeFileSync(USED, JSON.stringify(what === 'empty' ? await allTitles() : []));
const keepEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => /^(SYSTEMROOT|WINDIR|COMSPEC|PATHEXT|TEMP|TMP|USERPROFILE|HOMEDRIVE|HOMEPATH|APPDATA|LOCALAPPDATA|PROGRAMFILES.*|PROGRAMDATA|NUMBER_OF_PROCESSORS|OS|HOME|LANG)$/i.test(k)));
const PATH = (process.env.PATH || process.env.Path).split(path.delimiter).filter((p) => !fs.existsSync(path.join(p, 'gh.exe')) && !fs.existsSync(path.join(p, 'gh'))).join(path.delimiter); // no GitHub program: no public issue can be opened
const env = { ...keepEnv, PATH, GH_CONFIG_DIR: path.join(out, 'no-github'), NODE_OPTIONS: `--import=${pathToFileURL(path.join(import.meta.dirname, 'hook.mjs')).href}`, REHEARSE_LOG: LOG, REHEARSE_USED: USED, REHEARSE_DB: `postgres://postgres:postgres@127.0.0.1:${port}/postgres`,
  DATABASE_URL: 'postgres://rehearsal', YOUTUBE_CLIENT_ID: 'test', YOUTUBE_CLIENT_SECRET: 'test', [`YT_TOKEN_${slug.toUpperCase().replace(/-/g, '_')}`]: '{"refresh_token":"test"}', REVIEW_QUEUE_ENABLED: '1', JOB_STORE_ENABLED: '1', SOCIAL_V2: 'shadow', CI: '', PYTHONIOENCODING: 'utf-8', QUALITY_COOLDOWN_MS: '0' };
const job = (name, args, more = {}) => new Promise((done) => { const f = fs.openSync(path.join(out, `${name}.log`), 'w'); const t = Date.now(); const c = spawn(process.execPath, ['channel-pipeline.mjs', slug, ...args], { cwd: repo, env: { ...env, ...more }, stdio: ['ignore', f, f] }); c.on('exit', (code) => { fs.closeSync(f); console.log(`${name}: ended ${code} after ${((Date.now() - t) / 60000).toFixed(1)} min`); done(code); }); });
const rows = async (q) => { try { return (await pg.query(q)).rows; } catch (e) { return [{ error: e.message }]; } };
const approve = async () => { const s = (await rows("SELECT id, job_id, title FROM scripts WHERE status = 'awaiting_review' ORDER BY created_at DESC LIMIT 1"))[0]; if (!s?.id) return null; await pg.query("UPDATE scripts SET status='approved', approval_by='rehearsal', approval_at=now() WHERE id=$1", [s.id]); return s; };
const broken = what === 'broken' ? { REHEARSE_CASE: 'broken' } : {};
const args = part === 'short' ? ['--force', '--no-episode'] : ['--force'];
await job('1-first-run', args, part === 'long' ? { FACTORY_LANE: '' } : broken);
if (what === 'broken') await job('1b-again', args);
if (part !== 'short') { const s = await approve(); console.log('approved:', s?.title || 'no script was written'); if (s) { await job('2-approved', ['--resume', s.job_id], broken); if (what === 'broken') await job('2b-again', ['--resume', s.job_id]); } }
fs.writeFileSync(path.join(out, 'rows.json'), JSON.stringify({ intents: await rows('SELECT channel_id, slot_date, kind, slot_idx, status, video_id, title_fingerprint, fail_reason FROM upload_intents ORDER BY created_at'), scripts: await rows('SELECT kind, title, status, video_id, full_render_input FROM scripts ORDER BY created_at'), steps: await rows('SELECT name, status FROM job_steps ORDER BY 1,2'), publications: await rows('SELECT * FROM publications') }, null, 1));
await server.stop(); process.exit(0);
