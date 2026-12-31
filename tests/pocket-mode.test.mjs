// Phase 2 "pocket mode" — the phone bottom tab bar + the two phone jobs
// (approve a script, ack a warning). Source-scan pins: the page/shell files use
// @/ aliases plain node can't resolve. Regexes anchor to code shapes, not prose.
// Plan: research/ui-ux-audit-2026-11-18/09-mobile-responsive.md §4.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(p, 'utf8');
const bar = read('studio/components/shell/PocketBar.js');
const review = read('studio/app/review/page.js');

// strip comments so a pin can't be satisfied by prose
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

// the className of the first <button> element whose body contains the label
// (never spans into the next <button> or past its </button>; attributes hold
// arrow functions, so a naive [^>]* can't be used)
const buttonClassFor = (src, label) => {
  const re = new RegExp(
    String.raw`<button\b(?:(?!<button\b|<\/button>)[\s\S])*?className="([^"]*)"(?:(?!<button\b|<\/button>)[\s\S])*?` + label,
  );
  const m = code(src).match(re);
  return m ? m[1] : null;
};

test('PocketBar tap targets are >=44px in px (root font is 14px, so rem sizes would undershoot)', () => {
  const c = code(bar);
  assert.match(c, /min-h-\[56px\] min-w-\[44px\]/);
  assert.doesNotMatch(c, /\bmin-h-(?:10|11|12)\b/, 'no rem-based min-h utilities');
});

// Owner rule (feedback round 1, D): real problems show ONLY in the topbar bell
// and on the Inbox page. The phone bar keeps its Alerts tab as a plain link to
// that page, but shows no warning count and no "status unknown" dot.
test('PocketBar uses the design kit: t-NN type, CSS vars, no hex text colors', () => {
  const c = code(bar);
  assert.doesNotMatch(c, /text-\[\d/);
  assert.doesNotMatch(c, /color: '#/);
  assert.match(c, /t-11/);
});

test('review: Approve / Reject are real kit buttons, >=44px on phones', () => {
  const approve = buttonClassFor(review, 'Approve \\+ resume run');
  const reject = buttonClassFor(review, 'Reject');
  assert.ok(approve, 'Approve button found');
  assert.ok(reject, 'Reject button found');
  assert.match(approve, /\bbtn btn-primary\b/);
  assert.match(reject, /\bbtn btn-danger\b/);
  for (const cls of [approve, reject]) assert.match(cls, /min-h-\[44px\] md:min-h-0/);
  // behavior intact: disclosure gate + reject confirm unchanged
  assert.match(review, /disabled=\{busy === 'approve' \|\| !disclosureDone\}/);
  assert.match(review, /'Reject this script\? It never uploads and the slot is skipped today\.'/);
});

test('review: the script|sources pair stacks on phones (no forced 2 columns)', () => {
  const c = code(review);
  assert.doesNotMatch(c, /className="px-5 pb-5 grid grid-cols-2 gap-5"/);
  assert.match(c, /grid grid-cols-1 md:grid-cols-2 gap-5/);
});

test('review: the other phone taps (back, pick, disclosure yes/no) are 44px targets', () => {
  assert.match(buttonClassFor(review, 'Back to queue'), /btn[\s\S]*min-h-\[44px\]/);
  assert.match(buttonClassFor(review, 'pick'), /btn btn-outline btn-sm min-h-\[44px\]/);
  assert.match(code(review), /<label key=\{String\(v\)\} className="[^"]*min-h-\[44px\]/);
});

test('review: the Phase 0 error card survives', () => {
  assert.match(review, /Can&apos;t load the review queue/);
  assert.match(review, /<button className="btn btn-outline mt-3" onClick=\{load\}>Try again<\/button>/);
});

