// Gives one channel its own copy of the code it runs (docs/superpowers/specs/2027-01-01-channels-own-code.md, step 1):
//   node scripts/channel-split/split.mjs <slug> [--look]
// Starts at the channel's job, follows every import and every started script, cuts out what belongs to other looks, and writes
// channels/<slug>/code/. The facts of a channel are in scripts/channel-split/<slug>.mjs. Run again until the channel is switched;
// after the switch the folder itself is the source.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { imports, strings, trim } from './trim.mjs';

const [slug, flag] = process.argv.slice(2);
const conf = (await import(`./${slug}.mjs`)).default;
const OWN = `channels/${slug}/`; const OUT = `${OWN}code`;
const files = new Set(execFileSync('git', ['ls-files'], { encoding: 'utf8', maxBuffer: 1e8 }).split('\n').filter((f) => f && !f.startsWith(OUT)));
const join = path.posix;
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const isJs = (f) => /\.(mjs|js)$/.test(f); const isTs = (f) => /\.(tsx?|mts)$/.test(f);
const resolve = (from, spec) => { if (!spec.startsWith('.')) return null; let b = join.normalize(join.join(join.dirname(from), spec)); if (b.startsWith(`${OUT}/`)) b = b.slice(OUT.length + 1); const hit = [b, ...['.tsx', '.ts', '.mjs', '.js', '.json', '/index.ts', '/index.tsx', '/index.js'].map((e) => b + e)].find((f) => files.has(f)); if (!hit) throw new Error(`${from}: ${spec} not found`); return hit; };
// a script or file named in a text, as the makers do for what they start: 'yt-daily.mjs', 'explainer/voice_lines.py'
const byName = new Map(); for (const f of files) if (/\.(mjs|py)$/.test(f) && !/^(tests|studio|e2e|docs|scripts|product)\//.test(f)) { const b = join.basename(f); byName.set(b, [...(byName.get(b) || []), f]); }
const started = (from, texts) => texts.flatMap((t) => { const m = /(?:^|[\s/])([\w-]+\.(?:mjs|py))$/.exec(t.trim()); if (!m || t.length > 90 || t.startsWith('.')) return []; const c = (byName.get(m[1]) || []).filter((f) => f === t.trim() || f.endsWith(`/${join.basename(t.trim())}`) || f === m[1]); return c.length === 1 && c[0] !== from && !(conf.notStarted || []).includes(c[0]) ? c : []; });
const pyImports = (f, t) => [...t.matchAll(/^\s*(?:from|import)\s+([\w]+)/gm)].map((m) => join.join(join.dirname(f), `${m[1]}.py`)).filter((x) => files.has(x));
const tsImports = (f, t) => [...t.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)].map((m) => resolve(f, m[1]));

const patched = new Map();
const original = (f) => { if (!patched.has(f)) { let t = conf.replace?.[f] ? conf.replace[f](read(f)) : read(f); for (const [a, b] of conf.patch?.[f] || []) { const n = t.split(a).length - 1; if (n !== 1) throw new Error(`patch of ${f}: found ${n} times: ${String(a).slice(0, 80)}`); t = t.replace(a, () => b); } patched.set(f, t); } return patched.get(f); };
let text = new Map(), wanted = new Map(conf.entries.map((f) => [f, null]));
for (let round = 0; ; round++) {
  if (round > 40) throw new Error('no end');
  const next = new Map(), want = new Map(conf.entries.map((f) => [f, null])); const q = [...conf.entries]; const why = {}; const own = new Set();
  const ask = (f, names, from) => { if (f.startsWith(OWN)) { if (isJs(f) && !own.has(f)) { own.add(f); for (const i of imports(read(f))) { const r = resolve(f, i.spec); if (r) ask(r, i.names, f); } } return; } const had = want.get(f); const n = !want.has(f) ? (names ? new Set(names) : null) : had === null || !names ? null : new Set([...had, ...names]); want.set(f, n); if (!next.has(f)) { why[f] ??= from; q.push(f); } };
  while (q.length) {
    const f = q.pop(); if (next.has(f)) continue;
    let t = text.get(f) ?? original(f);
    if (isJs(f)) {
      const facts = { ...conf.facts, ...(conf.fileFacts?.[f] || {}), calls: { ...conf.facts.calls, ...(conf.fileFacts?.[f]?.calls || {}) } };
      t = trim(t, facts, { keep: round ? wanted.get(f) ?? null : null, file: f });
      next.set(f, t);
      for (const i of imports(t)) { const r = resolve(f, i.spec); if (r) ask(r, i.all ? (round ? wanted.get(f) ?? null : null) : i.names, f); }
      for (const s of started(f, strings(t))) ask(s, null, f);
    } else { next.set(f, t); if (isTs(f)) for (const r of tsImports(f, t)) ask(r, null, f); if (f.endsWith('.py')) for (const r of pyImports(f, t)) ask(r, null, f); }
  }
  const same = next.size === text.size && [...next].every(([f, t]) => text.get(f) === t); text = next; wanted = want;
  if (same && round > 1) { conf.why = why; break; }
}
const lines = (t) => t.split('\n').length; const code = [...text].filter(([f]) => !f.endsWith('.json'));
console.log(`${slug}: ${code.length} code files, ${code.reduce((n, [, t]) => n + lines(t), 0)} lines (from ${code.reduce((n, [f]) => n + lines(read(f)), 0)} in the same files)`);
if (flag === '--look') { for (const [f, t] of [...text].sort((a, b) => lines(b[1]) - lines(a[1]))) console.log(String(lines(t)).padStart(6), String(lines(read(f))).padStart(6), f, '<-', conf.why[f] || 'start'); process.exit(0); }
if (flag?.startsWith('--show=')) { console.log(text.get(flag.slice(7))); process.exit(0); }
if (flag?.startsWith('--who=')) { const re = new RegExp(flag.slice(6)); for (const [f, t] of text) if (isJs(f)) for (const i of imports(t)) { const r = resolve(f, i.spec); if (r && re.test(r) && !re.test(f)) console.log(`${f} -> ${r}: ${i.names ? [...i.names].join(', ') : 'all'}`); } process.exit(0); }

// once a channel runs on its own code, that code is edited by hand: never write over it
if (fs.existsSync(`${OWN}own-code.json`) && JSON.parse(fs.readFileSync(`${OWN}own-code.json`, 'utf8')).use === 'own') { console.error(`${slug} already runs on its own code; nothing written`); process.exit(1); }
fs.rmSync(OUT, { recursive: true, force: true });
const put = (f, d) => { const o = join.join(OUT, f); fs.mkdirSync(join.dirname(o), { recursive: true }); fs.writeFileSync(o, d); };
const moved = (f, t) => { // imports of the channel's own files: one folder closer
  let out = t; for (const i of (isJs(f) ? imports(t) : []).sort((a, b) => b.at[0] - a.at[0])) { const r = resolve(f, i.spec); if (r?.startsWith(OWN)) { let s = join.relative(join.dirname(join.join(OUT, f)), r); if (!s.startsWith('.')) s = `./${s}`; out = `${out.slice(0, i.at[0])}'${s}'${out.slice(i.at[1])}`; } } return out; };
const starts = (f, t) => (conf.starts?.[f] || []).reduce((x, [a, b]) => { if (x.split(a).length !== 2) throw new Error(`start in ${f}: ${a}`); return x.replace(a, () => b); }, t);
for (const [f, t] of text) put(f, moved(f, starts(f, t)));
for (const a of conf.assets || []) for (const f of files) if (f === a || (a.endsWith('/') && f.startsWith(a))) put(f, fs.readFileSync(f));
