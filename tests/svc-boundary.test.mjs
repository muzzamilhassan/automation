// Public service S1 — SVC-3, the import boundary (spec D1.3). Creator-zone
// code shares a runtime with the panel's secrets, so it may import only:
//   studio/lib/svc/**, studio/components/svc/**,
//   studio/lib/social/social-store.mjs, studio/lib/social/social-vault.mjs,
//   studio/lib/db.mjs, studio/lib/rate-limit.mjs, studio/lib/ntfy-alert.mjs,
//   studio/lib/provider-routing.js (ONLY { adaptPostgres }),
//   packages react, next/*, lucide-react, @vercel/blob, node:crypto.
// Zone = studio/app/app/**, studio/app/api/svc/**, studio/lib/svc/**,
// studio/components/svc/**. QA: docs/qa/svc-s1-qa.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const STUDIO = path.resolve('studio');
const ZONE_DIRS = ['app/app', 'app/api/svc', 'lib/svc', 'components/svc'].map((d) => path.join(STUDIO, d));
const ALLOWED_DIRS = ['lib/svc', 'components/svc'].map((d) => path.join(STUDIO, d) + path.sep);
const ALLOWED_FILES = new Set(['lib/social/social-store.mjs', 'lib/social/social-vault.mjs', 'lib/db.mjs',
  'lib/rate-limit.mjs', 'lib/ntfy-alert.mjs', 'lib/provider-routing.js'].map((f) => path.join(STUDIO, f)));
const PROVIDER_ROUTING = path.join(STUDIO, 'lib/provider-routing.js');
// '@vercel/blob/client' is the same allowed package's client entry (S4: upload token + browser put)
const PACKAGES = new Set(['react', 'lucide-react', '@vercel/blob', '@vercel/blob/client', 'node:crypto']);

function resolveLocal(fromFile, spec) {
  const base = spec.startsWith('@/') ? path.join(STUDIO, spec.slice(2)) : path.resolve(path.dirname(fromFile), spec);
  for (const ext of ['', '.js', '.mjs', '.jsx', '/index.js']) {
    if (fs.existsSync(base + ext) && fs.statSync(base + ext).isFile()) return base + ext;
  }
  return base; // unresolved: judged by where it points
}

// → list of { spec, problem } for one file's source
export function boundaryProblems(file, src) {
  const problems = [];
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const found = [];
  const fromRe = /\b(import|export)\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g;
  for (const m of code.matchAll(fromRe)) found.push({ spec: m[3], clause: m[2] });
  for (const m of code.matchAll(/\bimport\s+['"]([^'"]+)['"]/g)) found.push({ spec: m[1], clause: '' });
  // a lazy import counts by what it destructures (const { a } = await import of a path);
  // any other dynamic import has no named clause and is judged strictly
  const dynRe = /(?:\b(?:const|let|var)\s+(\{[^}]*\})\s*=\s*await\s+)?\b(?:import|require)\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  for (const m of code.matchAll(dynRe)) found.push({ spec: m[2], clause: m[1] ? m[1].trim() : '*dynamic*' });
  if (/\b(?:import|require)\s*\(\s*[^'"\s]/.test(code)) problems.push({ spec: '(non-literal)', problem: 'dynamic import with a computed path' });
  for (const { spec, clause } of found) {
    if (spec.startsWith('.') || spec.startsWith('@/')) {
      const target = resolveLocal(file, spec);
      if (ALLOWED_DIRS.some((d) => target.startsWith(d))) continue;
      if (!ALLOWED_FILES.has(target)) { problems.push({ spec, problem: 'outside the allowlist' }); continue; }
      if (target === PROVIDER_ROUTING && !/^\{\s*adaptPostgres\s*\}$/.test(clause.trim())) {
        problems.push({ spec, problem: 'provider-routing: only { adaptPostgres } may be imported' });
      }
      continue;
    }
    if (PACKAGES.has(spec) || spec.startsWith('next/')) continue;
    problems.push({ spec, problem: 'package not on the allowlist' });
  }
  return problems;
}

function zoneFiles() {
  const out = [];
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(m?js|jsx|ts|tsx)$/.test(e.name)) out.push(p);
    }
  };
  ZONE_DIRS.forEach(walk);
  return out;
}

test('SVC-3: every creator-zone file imports only allowlisted modules', () => {
  const files = zoneFiles();
  assert.ok(files.length >= 10, `zone files found: ${files.length}`);
  const bad = [];
  for (const f of files) {
    for (const p of boundaryProblems(f, fs.readFileSync(f, 'utf8'))) bad.push(`${path.relative(STUDIO, f)}: ${p.spec} (${p.problem})`);
  }
  assert.deepEqual(bad, []);
});

test('SVC-3: the checker really catches violations', () => {
  const f = path.join(STUDIO, 'app/api/svc/x/route.js');
  const src = [
    "import { getUser } from '@/lib/route-auth';",
    "import { ENV } from '../../../../lib/data.mjs';",
    "import { makeProviderRouting } from '@/lib/provider-routing';",
    "import fs from 'node:fs';",
    "import x from 'googleapis';",
    "const m = await import(name);",
    "const y = await import('@/lib/session');",
    "export { z } from '@/components/shell/AppShell';",
  ].join('\n');
  const specs = boundaryProblems(f, src).map((p) => p.spec);
  // a lazy import of provider-routing is judged by what it destructures
  for (const bad of [
    "const pr = await import('@/lib/provider-routing');",
    "const { getProviderRouting } = await import('@/lib/provider-routing');",
    "const { adaptPostgres, makeProviderRouting } = await import('../../../../lib/provider-routing.js');",
    "await import('@/lib/provider-routing');",
  ]) {
    assert.equal(boundaryProblems(f, bad).length, 1, bad);
  }
  for (const s of ['@/lib/route-auth', '../../../../lib/data.mjs', '@/lib/provider-routing', 'node:fs', 'googleapis', '(non-literal)', '@/lib/session', '@/components/shell/AppShell']) {
    assert.ok(specs.includes(s), `${s} must be reported (got ${specs.join(', ')})`);
  }
  const ok = [
    "import { adaptPostgres } from '@/lib/provider-routing';",
    "import { db, dbReady } from '@/lib/db.mjs';",
    "import { allow } from '../../../../lib/rate-limit.mjs';",
    "import { isSvcZone } from '@/lib/svc/svc-paths.mjs';",
    "import SvcShell from '@/components/svc/SvcShell';",
    "import { NextResponse } from 'next/server';",
    "import Link from 'next/link';",
    "import { useState } from 'react';",
    "import { LogOut } from 'lucide-react';",
    "import { randomUUID } from 'node:crypto';",
    "const { adaptPostgres } = await import('../../../../lib/provider-routing.js');",
    "const { db, dbReady } = await import('@/lib/db.mjs');",
    "// import { getUser } from '@/lib/route-auth';",
  ].join('\n');
  assert.deepEqual(boundaryProblems(f, ok), []);
});
