// M3 — the weekly report lists the stored story plans (SP26). Report only: without plans data the report is unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWeeklyReport, storyPlanSection, storyPlanStats } from '../lib/performance-report.mjs';
import { toStoryPlans } from '../scripts/performance-report.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const c = (id, pass, reasons = []) => ({ id, pass, reasons });
const ROWS = [
  { channel_id: 'yt-bot', title: 'Why AI Costs Rise', created_at: '2026-12-22 01:00:00+00', status: 'ok', chosen: 'h2', technique: 'contradiction', judge_status: 'ok', ranking: ['h2', 'h3'],
    concepts: [c('h1', false, ['coherent: the title angle and the audio do not share the promise\'s key word']), c('h2', true), c('h3', true), c('h4', false, ['payoff: no fact answers the promise', 'payoff: answered in chapter 5 — must be chapter 1 to 3'])] },
  { channel_id: 'yt-bot', title: 'The Data Center Bill', created_at: '2026-12-20 01:00:00+00', status: 'no_pass', chosen: null, technique: null, judge_status: 'skipped', ranking: null,
    concepts: [c('h1', false, ['grounded: audio — number 45 is not in its source']), c('h2', false, ['grounded: x', 'honest: bait wording in the audio'])] },
  { channel_id: 'quotequarry', title: 'The Quiet Rule', created_at: '2026-12-21 01:00:00+00', status: 'ok', chosen: 'h1', technique: 'question', judge_status: 'skipped', ranking: null, concepts: [c('h1', true)] },
  { channel_id: 'quotequarry', title: 'Busy day', created_at: '2026-12-19 01:00:00+00', status: 'skipped', chosen: null, technique: null, judge_status: null, ranking: null, concepts: [] },
  { channel_id: 'yt-bot', title: 'Old one', created_at: '2026-12-01 01:00:00+00', status: 'ok', chosen: 'h1', technique: 'story', judge_status: 'not_run', ranking: null, concepts: [c('h1', true), c('h2', false, ['fits: x'])] },
];
const label = (s) => ({ 'yt-bot': 'Behind The AI Bill', quotequarry: 'Quote Quarry' }[s] || s);

test('SP26 toStoryPlans: rows → compact plans (strings parsed, ids kept); rows without a channel dropped, unreadable concepts = none', () => {
  const plans = toStoryPlans([...ROWS, { channel_id: 'x', concepts: 'not json' }, null, { channel_id: 'y', concepts: JSON.stringify([c('h1', true)]), ranking: '["h1"]', created_at: '2026-12-21' }]);
  assert.equal(plans.length, 7);
  assert.equal(plans[0].slug, 'yt-bot');
  assert.equal(plans[0].day, '2026-12-22');
  assert.deepEqual(plans[5].concepts, []);
  assert.deepEqual(plans[6].concepts, [{ id: 'h1', pass: true, reasons: [] }]);
  assert.deepEqual(plans[6].ranking, ['h1']);
});

test('SP26 stats: plans all time / this week, gate pass rate, with a choice, skipped', () => {
  const s = storyPlanStats(toStoryPlans(ROWS), '2026-12-23');
  assert.deepEqual(s, { total: 5, week: 4, concepts: 9, passing: 4, withChoice: 3, skipped: 1, ran: 4 });
});

test('SP26 section: totals, one row per plan this week, gate failures per gate, judge rank of the choice, the M3 exit line', () => {
  const lines = storyPlanSection(toStoryPlans(ROWS), { today: '2026-12-23', labelOf: label });
  const md = lines.join('\n');
  assert.match(md, /^## Story plans \(shadow\)/);
  assert.match(md, /\*\*5 plans stored\*\* \(all time\) · 4 this week · gate pass rate 4 of 9 concepts \(44%\) · 3 with a chosen hook · 1 skipped/);
  assert.match(md, /\| Channel \| Episode \| Day \| Chosen technique \| Concepts passing \| Gate failures \| Judge rank of the choice \|/);
  assert.match(md, /\| Behind The AI Bill \| Why AI Costs Rise \| 2026-12-22 \| contradiction \| 2 \/ 4 \| coherent ×1, payoff ×1 \| 1 of 2 \|/);
  assert.match(md, /\| Behind The AI Bill \| The Data Center Bill \| 2026-12-20 \| none \| 0 \/ 2 \| grounded ×2, honest ×1 \| judge skipped \|/);
  assert.match(md, /\| Quote Quarry \| The Quiet Rule \| 2026-12-21 \| question \| 1 \/ 1 \| — \| judge skipped \|/);
  assert.match(md, /\| Quote Quarry \| Busy day \| 2026-12-19 \| skipped \| — \| — \| — \|/);
  assert.ok(!md.includes('Old one'), 'older than 7 days: only in the totals');
  assert.match(md, /M3 exit \(≥ 10 episodes with stored plans\): 4 of 10 so far/);
  const none = storyPlanSection([], { today: '2026-12-23' }).join('\n');
  assert.match(none, /No story plans stored yet/);
});

test('SP26 report only: without plans data the report is byte-identical; with plans the section sits before the notes', () => {
  const ch = [{ slug: 'yt-bot', label: 'Behind The AI Bill', videos: [] }];
  const a = buildWeeklyReport({ today: '2026-12-23', channels: ch });
  const b = buildWeeklyReport({ today: '2026-12-23', channels: ch, storyPlans: null });
  assert.deepEqual(a, b);
  const w = buildWeeklyReport({ today: '2026-12-23', channels: ch, storyPlans: toStoryPlans(ROWS) });
  assert.ok(w.markdown.indexOf('## Story plans (shadow)') > 0 && w.markdown.indexOf('## Story plans (shadow)') < w.markdown.indexOf('## Notes'));
  assert.equal(w.markdown.replace(/## Story plans \(shadow\)[\s\S]*?(?=## Notes)/, ''), a.markdown);
  assert.deepEqual(w.summary.slice(0, a.summary.length), a.summary);
  assert.equal(w.summary.at(-1), 'Story plans: 4 this week; gate pass rate 4 of 9 concepts (all time)');
});

test('SP26 the loader reads the plans read-only, inside a savepoint (a failure leaves the section out)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'scripts', 'performance-report.mjs'), 'utf8');
  assert.match(src, /full_render_input \? 'story_plan'/);
  assert.match(src, /async function loadStoryPlans\(tx\)[\s\S]*tx\.savepoint/);
  assert.match(src, /storyPlans: data\.storyPlans \? toStoryPlans\(data\.storyPlans\) : null/);
  assert.ok(!/(INSERT|UPDATE|DELETE)\s/i.test(src.slice(src.indexOf('async function loadStoryPlans'), src.indexOf('async function loadStoryPlans') + 1500)), 'read only');
});
