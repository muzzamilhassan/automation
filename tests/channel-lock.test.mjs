// docs/superpowers/specs/2027-01-02-strong-channel-lock.md (CL1 to CL4)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lockChanges } from '../lib/channel-lock.mjs';
const dir = new URL('../yt-mcp/channel-locks/', import.meta.url);
const locks = fs.readdirSync(dir).map((f) => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')));

test('CL1, CL2: a channel the owner locked is exactly as they locked it', () => {
  assert.ok(locks.some((l) => l.slug === 'quotequarry'));
  for (const l of locks) assert.deepEqual(lockChanges(l), [], `THE OWNER LOCKED "${l.slug}" and these parts changed. Warn them and get a new yes (AGENTS.md, LOCKED channel)`);
});
test('CL3: a changed, missing or new part is found', () => {
  const l = structuredClone(locks.find((x) => x.slug === 'quotequarry')); const [a] = l.files;
  l.parts[a] = 'other'; l.files = [...l.files, 'lib/not-there.mjs'];
  assert.deepEqual(lockChanges(l), [a, 'lib/not-there.mjs']);
  assert.ok(Object.keys(l.parts).length >= 13 && !Object.values(l.parts).includes('gone'));
});
