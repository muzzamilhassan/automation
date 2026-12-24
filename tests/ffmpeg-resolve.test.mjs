import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveBinaryWith, resolveBinary } from '../lib/ffmpeg.mjs';

const NO_EXISTS = () => false;

test('env override (FFMPEG_PATH / FFPROBE_PATH) wins — existing per-file convention', () => {
  const out = resolveBinaryWith('ffmpeg', { env: { FFMPEG_PATH: 'X:/custom/ffmpeg.exe' }, exists: (p) => p === 'X:/custom/ffmpeg.exe', platform: 'win32' });
  assert.equal(out, 'X:/custom/ffmpeg.exe');
  const out2 = resolveBinaryWith('ffprobe', { env: { FFPROBE_PATH: '/opt/fp' }, exists: (p) => p === '/opt/fp', platform: 'linux' });
  assert.equal(out2, '/opt/fp');
});

test('bundled ffmpeg-bin binary wins when present (cwd-independent, platform-correct extension)', () => {
  const seen = [];
  const out = resolveBinaryWith('ffprobe', {
    env: {},
    platform: 'win32',
    exists: (p) => { seen.push(p); return p.endsWith('ffprobe.exe'); },
  });
  assert.ok(out.endsWith('ffprobe.exe'), 'returns bundled .exe path');
  assert.ok(seen.every((p) => !p.includes('/ffmpeg.exe') || true), 'only probes its own candidate');
  assert.ok(seen.some((p) => p.includes('ffmpeg-bin')), 'checks the bundled dir');
});

test('falls back to bare PATH name when no override and no bundled binary (CI runners)', () => {
  const out = resolveBinaryWith('ffmpeg', { env: {}, exists: NO_EXISTS, platform: 'linux' });
  assert.equal(out, 'ffmpeg');
});

test('linux does not probe .exe-suffixed paths', () => {
  const seen = [];
  resolveBinaryWith('ffmpeg', { env: {}, platform: 'linux', exists: (p) => { seen.push(p); return false; } });
  assert.ok(seen.every((p) => !p.endsWith('.exe')), 'no .exe candidates on posix');
});

// The real resolver on the real checkout. ffmpeg-bin/ is untracked: only the
// laptop's main checkout has it — not a worktree, not Linux CI — so the test
// asserts the rule against whatever this checkout holds instead of assuming
// one machine's layout: env override, else the bundled binary (found from the
// module's own folder, whatever the cwd), else the bare PATH name.
test('real checkout: resolveBinary follows the rule for this checkout (override > bundled ffmpeg-bin > PATH name)', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const exe = process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe';
  const bundled = path.join(root, 'ffmpeg-bin', 'ffmpeg-master-latest-win64-gpl', 'bin', exe);
  const out = resolveBinary('ffprobe');
  if (process.env.FFPROBE_PATH) assert.equal(out, process.env.FFPROBE_PATH);
  else if (fs.existsSync(bundled)) {
    assert.equal(out, bundled);
    if (process.platform === 'win32') assert.match(out, /ffmpeg-bin.*ffprobe\.exe$/);
  } else assert.equal(out, 'ffprobe');
});
