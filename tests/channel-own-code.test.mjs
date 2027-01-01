// Every channel has its own code (docs/superpowers/specs/2027-01-01-channels-own-code.md): the switch and the wall between channels.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { codeOf, makerFor } from '../lib/own-code.mjs';
import { imports, strings, trim } from '../scripts/channel-split/trim.mjs';

const write = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof t === 'string' ? t : JSON.stringify(t)); };
function place(set, { kit = { templateId: 'a' }, pace = { shortsSource: 'generated' } } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'own-code-'));
  if (set) write(path.join(root, 'channels/one/own-code.json'), set);
  write(path.join(root, 'channels/one/code/channel-pipeline.mjs'), '');
  write(path.join(root, 'yt-mcp/studio-channels.json'), { channels: [{ slug: 'one', kit }] });
  write(path.join(root, 'yt-mcp/cadence.json'), { one: pace });
  return root;
}
test('OC6: no setting, "old", a broken setting and a strange name all run the old code', () => {
  for (const s of [null, { use: 'old' }, '{broken', { use: 'yes' }]) assert.equal(codeOf('one', { root: place(s) }).dir, null);
  for (const s of ['../one', '', undefined]) assert.equal(codeOf(s, { root: place({ use: 'own' }) }).dir, null);
});
test('OC7: "own" runs the own code, and only while the look in the panel is the one it was made for', () => {
  const only = { templateId: 'a', shortsSource: 'generated' };
  assert.equal(codeOf('one', { root: place({ use: 'own', only }) }).dir, 'channels/one/code');
  assert.equal(makerFor('one', 'yt-daily.mjs', { root: place({ use: 'own', only }) }), 'channels/one/code/yt-daily.mjs');
  assert.equal(makerFor('one', 'yt-daily.mjs', { root: place({ use: 'old', only }) }), 'yt-daily.mjs');
  assert.equal(codeOf('one', { root: place({ use: 'own', only }, { kit: { templateId: 'b' } }) }).dir, null);
  assert.equal(codeOf('one', { root: place({ use: 'own', only }, { pace: { shortsSource: 'clips' } }) }).dir, null);
  const gone = place({ use: 'own', only }); fs.rmSync(path.join(gone, 'channels/one/code'), { recursive: true }); assert.equal(codeOf('one', { root: gone }).dir, null);
});

const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' ? [] : e.isDirectory() ? files(`${d}/${e.name}`) : [`${d}/${e.name}`]));
/** What a channel's file takes from outside its own folder. */
export function outside(f, text, own, { exists = fs.existsSync } = {}) {
  const bad = []; const inside = (p) => p.startsWith(`${own}/`);
  const specs = /\.(mjs|js)$/.test(f) ? imports(text).map((i) => i.spec) : /\.(tsx?|mts)$/.test(f) ? [...text.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)].map((m) => m[1]) : [];
  for (const s of specs) if (s.startsWith('.') || s.startsWith('/')) { const p = path.posix.normalize(path.posix.join(path.posix.dirname(f), s)); if (!inside(p)) bad.push(`${f} imports ${s}`); else if (!['', '.tsx', '.ts', '.mjs', '.js', '/index.tsx'].some((e) => exists(p + e))) bad.push(`${f}: ${s} is missing`); }
  if (/\.mjs$|\.js$/.test(f)) for (const line of text.split('\n')) if (/(spawn|spawnSync|execFile|execFileSync|fork)\(/.test(line) && /\[\s*['"`][\w./-]+\.(mjs|py)['"`]/.test(line)) bad.push(`${f} starts a script of the old code: ${line.trim().slice(0, 100)}`);
  return bad;
}
const withCode = fs.readdirSync('channels', { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(`channels/${e.name}/code`)).map((e) => e.name);
test('OC2: a channel with its own code takes no code from outside its folder', () => {
  assert.ok(withCode.includes('yt-bot'));
  for (const slug of withCode) { const own = `channels/${slug}`; assert.deepEqual(files(own).flatMap((f) => outside(f, fs.readFileSync(f, 'utf8'), own)), []); }
});
test('OC2: the check sees a forbidden import and a forbidden start', () => {
  const o = { exists: () => true };
  assert.equal(outside('channels/one/code/a.mjs', "import { x } from '../../../lib/state.mjs';", 'channels/one', o).length, 1);
  assert.equal(outside('channels/one/code/a.mjs', "const m = await import('../../two/code/a.mjs');", 'channels/one', o).length, 1);
  assert.equal(outside('channels/one/code/a.mjs', "spawnSync('node', ['yt-daily.mjs', slug]);", 'channels/one', o).length, 1);
  assert.equal(outside('channels/one/code/a.mjs', "import { x } from '../scripts/long.mjs'; import fs from 'node:fs';", 'channels/one', o).length, 0);
});
test('OC4: no switch inside the own code, and no other look', () => {
  for (const slug of withCode) { const t = fs.readFileSync(`channels/${slug}/code/channel-pipeline.mjs`, 'utf8'); assert.ok(!t.includes('own-code')); }
  const all = files('channels/yt-bot/code').map((f) => path.basename(f)).join(' ');
  for (const w of ['urdu-render', 'compass', 'shorts-clips', 'story-plan', 'music-engine']) assert.ok(!all.includes(w), w);
});

test('the split tool keeps the meaning: known facts are filled in, dead parts go, the rest stays as written', () => {
  const facts = { calls: { isA: true, isB: false }, equals: [[/^x\.look$/, 'a']] };
  assert.equal(trim("export function f(x) {\n  if (isB(x)) return one();\n  return isA(x) ? two(x) : three();\n}\nfunction one() {}\nfunction two() {}\nfunction three() {}\n", facts).replace(/\s+/g, ' ').trim(), 'export function f(x) { return two(x); } function two() {}');
  assert.match(trim("export const g = (x) => { let n = null; if (n) a(); n = x; if (n) b(); };", facts), /if \(n\) a\(\).*if \(n\) b\(\)/); // set later: not a constant
  assert.match(trim("export const g = (x) => { let s = null; [s] = x; return s ? 1 : 2; };", facts), /s \? 1 : 2/);
  assert.match(trim("export const g = (x) => { let s = null; ({ s } = x); return s ? 1 : 2; };", facts), /s \? 1 : 2/);
  assert.match(trim("export const g = (x) => x.look === 'a' ? 1 : 2;", facts), /=> 1/);
  assert.match(trim("export const g = (x) => x.look === q ? 1 : 2;", facts), /x\.look === q/);
  assert.equal(trim('export function f() { return 1; }\nexport function g() { return 2; }\n', facts, { keep: new Set(['f']) }).trim(), 'export function f() { return 1; }');
  assert.match(trim("export const h = (x) => { if (run(x) && isB(x)) a(); };", facts), /run\(x\)/); // a call with an effect stays
  assert.deepEqual(strings("const a = 'yt-daily.mjs';"), ['yt-daily.mjs']);
});
