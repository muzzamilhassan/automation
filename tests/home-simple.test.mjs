// Feedback round 1 (items B + D-home, 2026-11-19) — the home page keeps ONLY
// the verdict line, one row per channel, and the views chart. Topics, trend
// radar and the lifetime totals moved to Analytics. QA: docs/qa/feedback-r1-home-qa.md
//
// Pure helpers are tested by behaviour; the '@/'-importing pages by source
// scans anchored to code shapes (comments stripped, CRLF-safe).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const strip = (src) => src.replace(/\r\n/g, '\n').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
const home = strip(fs.readFileSync('studio/app/page.js', 'utf8'));
const LATE = new Date('2026-11-19T23:00:00Z');
const ch = (slug, extra = {}) => ({ slug, label: slug.toUpperCase(), slots: ['14:30'], todayVideos: 2, ...extra });

// ---- H2: where the verdict line links

// ---- H6: poster / episode marks only when made TODAY (UTC)

// ---- H1 / H5 / H11: home keeps only verdict + channel rows + chart

test('H1/H11: the extra home sections are gone (tiles, production table, topics, radar, tabs)', () => {
  for (const [re, what] of [
    [/<StatCard\b/, 'KPI tiles'],
    [/Today's production line/, 'production table'],
    [/Today's researched topics/, 'topics card'],
    [/title="Trend radar"/, 'trend radar'],
    [/<TabNav\b/, 'tabs'],
    [/import Analytics from '@\/app\/analytics\/page'/, 'embedded analytics tab'],
    [/Lifetime totals/, 'lifetime totals row'],
  ]) assert.doesNotMatch(home, re, what + ' must not be on home');
});

test('H5: THE home page renders no warning list — the Needs-attention card is gone', () => {
  assert.doesNotMatch(home, /Needs attention/);
  assert.doesNotMatch(home, /openWarningRows\.(slice|map)\(/);
  assert.doesNotMatch(home, /verdict\.items\.map\(/, 'the verdict is one line, not a list');
});

// ---- H8 / H9 / H10: moved to Analytics, honest on failure

