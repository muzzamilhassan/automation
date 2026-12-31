// #126 (S-1/S-2) — the fake bell alerts + the static September roadmap page
// are replaced by LIVE data from /api/warnings + /api/review.
//
// Sentinels anchor to CODE SHAPES (import/export/usage), never prose —
// comments naming the deleted symbols must not trip them (house lesson).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (p) => fs.readFileSync(p, 'utf8');
const shellSrc = read('studio/components/shell/AppShell.js');
const homeSrc = read('studio/app/page.js');

// code-shape sentinel: an identifier counts as "used" only as a bare code
// identifier — comments AND string literals are stripped first ('ROADMAP' as
// a template chip label in the demo route is data, not the deleted symbol).
const stripComments = (src) => src
  .replace(/\/\/.*$/gm, '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/'[^'\n]*'|"[^"\n]*"|`[^`\n]*`/g, "''");
const codeUses = (src, sym) => {
  const code = stripComments(src);
  return code.includes(`import {`) && code.includes(sym) && code.includes(sym) // import or usage
    ? (code.match(new RegExp(`\\b${sym}\\b`, 'g')) || []).length
    : (code.match(new RegExp(`\\b${sym}\\b`, 'g')) || []).length;
};

// Feedback round 1 (D, 2026-11-19): real problems are LISTED only in the bell +
// Inbox. Home keeps the one-line verdict (a count, linking to /warnings), never
// a warning list; clients never see problems; an error still reads unknown.
test('#126 R5: ALERTS + ROADMAP exports are gone from site-data; zero code uses remain repo-wide', () => {
  const offenders = [];
  const walk = (dir) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) walk(p);
      else if (/\.(js|mjs|jsx)$/.test(f.name)) {
        const code = stripComments(read(p));
        if (/\b(ALERTS|ROADMAP)\b/.test(code)) offenders.push(p);
      }
    }
  };
  walk('studio/app');
  walk('studio/components');
  walk('studio/lib');
  assert.deepEqual(offenders, [], 'the static alert/roadmap symbols must stay extinct (code shapes only)');
});

