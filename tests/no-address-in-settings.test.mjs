// Owner request 2026-12-31: the repository is public, so the settings files hold no e-mail address,
// the panel does not write one back, and the owner can still sign in when the database is away.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const files = execFileSync('git', ['ls-files', 'yt-mcp/*.json', 'yt-brands', 'channels/*.json', 'studio/lib/*.json', 'lib/*.json'], { encoding: 'utf8' }).split('\n').filter((f) => f.endsWith('.json') && fs.existsSync(f));

test('no settings file holds an e-mail address', () => {
  assert.ok(files.includes('yt-mcp/cadence.json') && files.includes('studio/lib/access.json'));
  for (const f of files) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /[\w.+-]+@(?!example\.)[\w-]+\.(com|net|org|pk)\b/, f);
});
test('the panel writes no address into the public files', () => {
  for (const r of ['channels/schedule', 'channels/keys', 'thumbs/branding', 'thumbs/faces']) assert.doesNotMatch(fs.readFileSync(`studio/app/api/${r}/route.js`, 'utf8'), /updatedBy: user/, r);
});
test('the backup list knows the owner by a fingerprint only', () => {
  const { users } = JSON.parse(fs.readFileSync('studio/lib/access.json', 'utf8'));
  assert.equal(users.length, 1); assert.equal(users[0].role, 'owner'); assert.match(users[0].emailHash, /^[0-9a-f]{64}$/); assert.equal(users[0].email, undefined);
  const src = fs.readFileSync('studio/lib/access.js', 'utf8');
  assert.match(src, /createHash\('sha256'\)\.update\(e\)/); assert.match(src, /u\.emailHash && u\.emailHash === hash/);
  assert.notEqual(crypto.createHash('sha256').update('').digest('hex'), users[0].emailHash);
});
