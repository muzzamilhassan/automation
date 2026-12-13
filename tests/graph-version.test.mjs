// #132 Phase 0 — one pinned Meta Graph API version (spec S0-1..S0-3).
//
// QA: docs/qa/social-phase0-qa.md rows 1, 2, 3, 5.
// The scan walks every code file in the repo (node_modules, .git, worktrees
// and build output skipped) and fails on any Facebook Graph URL that spells a
// version, or an https.request-style `path: '/vNN.0/...'` option, outside the
// version module. Threads (graph.threads.net) is a different API and is not
// matched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as rootShim from '../lib/social/graph-version.mjs';
import * as studioMod from '../studio/lib/graph-version.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CODE_EXT = new Set(['.mjs', '.js', '.cjs', '.ts', '.tsx', '.jsx']);
const SKIP_DIRS = new Set(['node_modules', '.git', '.claude', '.next', 'ffmpeg-bin', 'out', 'dist', 'build']);
// The version module itself, and this test (its fixtures spell versions on purpose).
const ALLOWED = new Set([
  path.join('studio', 'lib', 'graph-version.mjs'),
  path.join('tests', 'graph-version.test.mjs'),
]);

// Built from parts so the pattern text never matches itself.
const HOST = ['graph', '(?:-video)?', '\\.facebook\\.com'].join('');
const URL_RE = new RegExp(`${HOST}/v\\d+\\.\\d+`, 'g');
const PATH_RE = /\bpath\s*:\s*[`'"]\/v\d+\.\d+\//g;

export function findGraphVersionLiterals(text) {
  const hits = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (URL_RE.test(line) || PATH_RE.test(line)) hits.push({ line: i + 1, text: line.trim().slice(0, 160) });
    URL_RE.lastIndex = 0;
    PATH_RE.lastIndex = 0;
  });
  return hits;
}

function* walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.isDirectory()) {
      if (SKIP_DIRS.has(ent.name)) continue;
      yield* walk(path.join(dir, ent.name));
    } else if (ent.isFile() && CODE_EXT.has(path.extname(ent.name))) {
      yield path.join(dir, ent.name);
    }
  }
}

test('S0-1: no versioned Graph URL or /vNN.0/ request path outside the version module', () => {
  const violations = [];
  for (const file of walk(ROOT)) {
    const rel = path.relative(ROOT, file);
    if (ALLOWED.has(rel)) continue;
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
    for (const h of findGraphVersionLiterals(text)) violations.push(`${rel}:${h.line}  ${h.text}`);
  }
  assert.deepEqual(violations, [], `use GRAPH_BASE / GRAPH_VERSION from lib/social/graph-version.mjs:\n${violations.join('\n')}`);
});

test('S0-1: the detector catches a versioned URL, a graph-video URL and a request path — and ignores Threads', () => {
  const bad = [
    "fetch(`https://graph.facebook.com/v20.0/me/accounts`)",
    "const u = 'https://graph-video.facebook.com/v21.0/123/videos';",
    "https.request({ hostname: 'graph.facebook.com', path: `/v20.0/${pageId}/videos` })",
  ].join('\n');
  assert.equal(findGraphVersionLiterals(bad).length, 3);
  const ok = [
    "fetch(`${GRAPH_BASE}/me/accounts`)",
    "path: `/${GRAPH_VERSION}/${pageId}/videos`",
    "fetch('https://graph.threads.net/v1.0/me?fields=id')",
  ].join('\n');
  assert.deepEqual(findGraphVersionLiterals(ok), []);
});

test('S0-2: pinned version is well-formed and not expired', () => {
  assert.match(studioMod.GRAPH_VERSION, /^v\d+\.0$/);
  const expires = new Date(`${studioMod.GRAPH_VERSION_EXPIRES}T00:00:00Z`);
  assert.ok(!Number.isNaN(expires.getTime()), 'GRAPH_VERSION_EXPIRES must be an ISO date');
  const daysLeft = Math.floor((expires.getTime() - Date.now()) / 86_400_000);
  assert.ok(daysLeft > 0, `Graph ${studioMod.GRAPH_VERSION} expired on ${studioMod.GRAPH_VERSION_EXPIRES} — bump studio/lib/graph-version.mjs`);
  if (daysLeft < 120) console.warn(`[graph-version] ${studioMod.GRAPH_VERSION} expires in ${daysLeft} days — plan the bump`);
});

test('S0-3: root shim and Studio module export the same values; GRAPH_BASE is built from the version', () => {
  assert.equal(rootShim.GRAPH_VERSION, studioMod.GRAPH_VERSION);
  assert.equal(rootShim.GRAPH_VERSION_EXPIRES, studioMod.GRAPH_VERSION_EXPIRES);
  assert.equal(rootShim.GRAPH_BASE, studioMod.GRAPH_BASE);
  assert.equal(studioMod.GRAPH_BASE, `https://graph.facebook.com/${studioMod.GRAPH_VERSION}`);
});
