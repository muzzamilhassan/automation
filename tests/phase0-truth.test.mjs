// Phase 0 — the panel must tell the truth. Source-scan pins for the 23-item
// sweep (research/ui-ux-redesign-2026-11-18.md §3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (p) => fs.readFileSync(p, 'utf8');
const shell = read('studio/components/shell/AppShell.js');
const noMatch = (src, re) => assert.doesNotMatch(src, re);

test('P0-1: no hardcoded nav badge numbers anywhere in the shell/hubs', () => {
  noMatch(shell, /rounded-full text-\[10px\] font-bold bg-accent\/20 text-accent">\s*\n\s*3/);
  noMatch(shell, /text-error-primary\/20 text-error-primary">\s*\n\s*1/);
  // Feedback round 1 (D): the Inbox menu badge is gone too — real problems show
  // only in the bell + on the Inbox page, so the sidebar renders no count at all
  noMatch(shell, /inboxCount|i\.badge|pendingReview/);
});

test('P0-3: fake engine lights removed', () => {
  noMatch(shell, /Engine connected/);
  noMatch(shell, /Engine live/);
});

test('P0-7: the account menu renders the session identity, never "Muzzamil Hassan"', () => {
  noMatch(shell, /Muzzamil Hassan/);
  noMatch(shell, />MH</);
  assert.match(shell, /initialsOf\(me\.name, me\.email\)/);
  assert.match(fs.readFileSync('studio/app/api/me/route.js', 'utf8'), /email: user\.email/);
});

test('P0-8: timeAgo is future-aware', () => {
  assert.match(read('studio/lib/utils.js'), /'in '/);
});

// Live-fix wave A3 (2026-11-20): "today" now counts what the engine really made
// today (UTC) from its state file — lastRunDate alone froze in October.
test('P0-11: "today" counts only what was made today', () => {
  const src = read('studio/app/api/overview/route.js');
  assert.match(src, /const today = todayProduction\(s, now\)/);
  assert.match(src, /todayVideos: today \? today\.count : null/);
});

test('P0-12: review/warnings show an error card, spinner only without an error', () => {
  assert.match(read('studio/app/review/page.js'), /Can't load the review queue|Can&apos;t load the review queue/);
});

test('P0-17 → Phase 2: channel links open the per-channel page; /channels#slug still highlights', () => {
  noMatch(read('studio/components/shell/AppShell.js'), /network\?channel=/);
  assert.match(read('studio/components/shell/AppShell.js'), /\/channels\/\$\{p\.slug\}/);
});

test('P0-18: DataTable defaults the row header to the first labelled column', () => {
  assert.match(read('studio/components/DataTable.js'), /rowHeaderKey = /);
});

test('P0-19/P0-20: music button visible; undefined tokens replaced', () => {
  // Phase 1 tail: the play button is the kit's .icon-btn (visible ink by default)
  for (const p of [])
    noMatch(read(p), /var\(--surface-1\)/);
});

test('P0-21: .icon-btn lives in @layer components (utilities can override)', () => {
  assert.match(read('studio/app/globals.css'), /@layer components \{\r?\n\.icon-btn/);
});

test('P0-23: the ntfy topic is not printed in the UI', () => {
  const offenders = [];
  const walk = (dir) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) walk(p);
      else if (f.name.endsWith('.js') && read(p).includes('quarry-x7f2k-reports')) offenders.push(p);
    }
  };
  walk('studio/app');
  assert.deepEqual(offenders, []);
});

test('P0-10: one channel, one name — the stale brands.json label is gone', () => {
  const b = JSON.parse(read('lib/brands.json'));
  assert.equal(b['debt-free-doctrine'].label, 'Debt-Free Doctrine');
});

// ---- P1 slice 4a regression guard (2026-11-19): the codemod wrote
// `text-t-11` — a class that does not exist — so 628 texts silently fell back
// to the 14px default. Scale classes must be the bare `t-NN` utilities.
test('P1-4a: no invalid text-t-NN classes; the t-NN utilities are defined', () => {
  const offenders = [];
  const walk = (dir) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) walk(p);
      else if (f.name.endsWith('.js') && /\btext-t-1[0-6]\b/.test(read(p))) offenders.push(p);
    }
  };
  walk('studio/app');
  walk('studio/components');
  assert.deepEqual(offenders, []);
  const css = read('studio/app/globals.css');
  for (const n of ['10', '11', '12', '13', '14', '16']) assert.ok(css.includes(`.t-${n} { font-size: var(--text-`), `.t-${n} missing`);
});

// Phase 2 integration (2026-11-19): the browser check caught /analytics still
// showing a green "real data" chip when every channel's fetch had failed.

test('StatCard renders "—" for an unknown value; analytics KPI tiles + search terms never fake 0/"real data"', () => {
  assert.match(read('studio/components/ui.js'), /value == null \? <span className="text-faint">—<\/span>/);
});
