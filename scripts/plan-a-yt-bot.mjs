#!/usr/bin/env node
// ONE-OFF owner plan (2026-12-13, "plan A"): Behind The AI Bill makes its documentary on Monday
// 14 Dec and it goes public that day at 17:00 UTC; on Tuesday the schedule goes back to Thursday.
// Runs on GitHub (.github/workflows/yt-bot-plan-a.yml) because the owner's laptop is off.
//
//   node scripts/plan-a-yt-bot.mjs start     Monday: if today's slot is empty and the channel is 7/7 ready,
//                                            start the doc run exactly like the panel's "Ask the factory"
//                                            (channel + topic + lane=doc), wait for the script, then add
//                                            Monday to the long-form days (yt-mcp/cadence.json — the file the
//                                            panel's Save schedule writes and the engine reads), and send the
//                                            owner the audit + the Review link. It NEVER approves the script.
//   node scripts/plan-a-yt-bot.mjs restore   Tuesday: take Monday back out of the long-form days.
// Every step is safe to run twice (the workflow fires several times because GitHub drops cron ticks).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { readinessFor } from '../studio/lib/channel-readiness.mjs';
import { sendAlert } from '../lib/ntfy-alert.mjs';

const SLUG = 'yt-bot';
const LABEL = 'Behind The AI Bill';
const TOPIC = 'who really pays the electricity bill for AI data centers';
const START_DATE = '2026-12-14';
const RESTORE_DATE = '2026-12-15';
const EXTRA_DAY = 'Mon';
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const CADENCE = process.env.PLAN_A_CADENCE || path.resolve('yt-mcp', 'cadence.json');
const REGISTRY = path.resolve('yt-mcp', 'studio-channels.json');
const PANEL = 'https://quarry-studio.vercel.app';
const today = () => new Date().toISOString().slice(0, 10);
const log = (m) => console.log(`[plan-a] ${m}`);
const summary = (md) => { if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`); };
const words = (t) => String(t || '').split(/\s+/).filter(Boolean).length;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const mode = process.argv[2] || '';
const anyDay = process.argv.includes('--any-day');

async function db() {
  const { default: postgres } = await import('postgres');
  return postgres(process.env.DATABASE_URL, { max: 1, idle_timeout: 20, onnotice: () => {} });
}
async function todaysScript(sql) {
  const rows = await sql`SELECT id, status, title, template_id, full_render_input, created_at FROM scripts
    WHERE channel_id = ${SLUG} AND slot_date = ${today()} ORDER BY created_at DESC LIMIT 1`;
  return rows[0] || null;
}

/** Commit one file change to main, retrying over the autopilot's own commits. */
function commitFile(file, message) {
  const git = (...a) => execFileSync('git', a, { stdio: 'pipe', encoding: 'utf8' });
  git('config', 'user.name', 'quarry-bot');
  git('config', 'user.email', 'bot@quotequarry.local');
  git('add', file);
  if (!git('status', '--porcelain', file).trim()) { log('nothing to commit'); return; }
  git('commit', '-m', message);
  for (let i = 1; i <= 4; i++) {
    try { git('pull', '--rebase', 'origin', 'main'); git('push', 'origin', 'HEAD:main'); log(`pushed: ${message}`); return; }
    catch (e) { log(`push attempt ${i} failed — retrying`); execFileSync('sleep', [String(5 * i)]); }
  }
  throw new Error('could not push the schedule change');
}

export function setLongDays(change) {
  const cad = JSON.parse(fs.readFileSync(CADENCE, 'utf8'));
  const row = cad[SLUG] || {};
  const before = Array.isArray(row.docDays) ? row.docDays : [];
  const after = WEEK.filter((d) => change(new Set(before)).has(d));
  if (after.join() === before.join()) return { before, after, changed: false };
  cad[SLUG] = { ...row, docDays: after, updated: new Date().toISOString(), updatedBy: 'plan-a (GitHub Action, owner-approved one-off)' };
  fs.writeFileSync(CADENCE, `${JSON.stringify(cad, null, 2)}\n`);
  return { before, after, changed: true };
}

export function audit(s) {
  const f = s.full_render_input || {};
  const fc = f.factCheck || {};
  const points = Array.isArray(f.points) ? f.points : [];
  const hook = words(f.intro);
  const rows = [
    `- **Title:** ${s.title}`,
    `- **Template:** ${s.template_id}`,
    `- **Hook:** ${hook} words (target ${fc.hookTarget ? `≥ ${fc.hookTarget}` : '69–84'})${fc.hookTarget && hook < fc.hookTarget ? ' — SHORT' : ''}`,
    `- **Fact-check:** ${fc.status || 'unknown'} · ${fc.verified ?? '?'} verified · ${fc.removed ?? 0} removed · ${(fc.problems || []).length} open problem(s)`,
    `- **Chapters starting mid-thought:** ${(fc.openingsDropped || []).length ? fc.openingsDropped.join(', ') : 'none'}`,
    `- **Chapters:** ${points.length} · ${words(points.map((p) => p.line || p.text).join(' ')) + hook + words(f.closing)} words in all`,
  ];
  return { hook, fc, md: rows.join('\n') };
}

async function start() {
  if (today() !== START_DATE && !anyDay) { log(`today is ${today()}, not ${START_DATE} — nothing to do`); return; }
  const registry = JSON.parse(fs.readFileSync(REGISTRY, 'utf8'));
  const cadence = JSON.parse(fs.readFileSync(CADENCE, 'utf8'));
  const ready = readinessFor({ registry, cadence, slug: SLUG });
  if (!ready.ready) {
    const missing = (ready.items || []).filter((i) => !i.ok).map((i) => i.label).join('; ');
    await sendAlert({ kind: 'problem', channel: SLUG, title: `${LABEL}: Monday video NOT started`, message: `The channel is not 7/7 ready (missing: ${missing}). Nothing was started.`, url: `${PANEL}/channels/${SLUG}` });
    throw new Error(`not ready: ${missing}`);
  }
  const sql = await db();
  try {
    let s = await todaysScript(sql);
    if (s && s.status === 'rejected') { log('today\'s slot already has a REJECTED script — stopping (a rejection closes the day)'); return; }
    if (!s) {
      log(`slot empty — starting the documentary: "${TOPIC}"`);
      const r = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/actions/workflows/channel-autopilot.yml/dispatches`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.GH_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'plan-a' },
        // exactly what the panel's "Ask the factory" Start sends (studio/lib/factory-plan.mjs dispatchInputs)
        body: JSON.stringify({ ref: 'main', inputs: { channel: SLUG, topic: TOPIC, lane: 'doc' } }),
      });
      if (r.status !== 204) throw new Error(`dispatch refused: ${r.status} ${(await r.text()).slice(0, 200)}`);
      // wait for the held run to save the script (about 5 minutes; allow 35)
      for (let i = 0; i < 70 && !(s && s.status === 'awaiting_review'); i++) { await sleep(30000); s = await todaysScript(sql); }
      if (!s) {
        await sendAlert({ kind: 'problem', channel: SLUG, title: `${LABEL}: Monday script did not appear`, message: 'The documentary run was started but no script was saved within 35 minutes. Check Runs in the panel.', url: `${PANEL}/runs` });
        throw new Error('no script after 35 min');
      }
    } else log(`today's slot already has a script (${s.status}) — not starting another`);

    // Monday becomes a long-video day ONLY now (a script holds the slot, so the autopilot cannot start a second one)
    const days = setLongDays((set) => set.add(EXTRA_DAY));
    log(`long-form days ${days.before.join(',')} -> ${days.after.join(',')}${days.changed ? '' : ' (already set)'}`);
    if (days.changed) commitFile('yt-mcp/cadence.json', `schedule: ${SLUG} long-form days ${days.after.join('+')} for today's one-off doc (plan A) [skip ci]`);

    const a = audit(s);
    summary(`## ${LABEL} — Monday documentary\n\n${a.md}\n\n**Status:** ${s.status}. Approve at ${PANEL}/review?id=${s.id} — approving starts the render; it goes public today at 17:00 UTC if approved before then.\n`);
    if (s.status === 'awaiting_review') {
      await sendAlert({
        kind: 'warning', channel: SLUG,
        title: `${LABEL}: Monday script ready, needs your OK`,
        message: `"${s.title}". Hook ${a.hook} words; facts ${a.fc.status || '?'} (${a.fc.verified ?? '?'} verified, ${a.fc.removed ?? 0} removed); chapters starting mid-thought: ${(a.fc.openingsDropped || []).join(', ') || 'none'}.`,
        action: 'Open Review, read it, Approve + resume run before 17:00 UTC (10 pm PKT) to publish today. Reject only if it is bad: that closes today.',
        url: `${PANEL}/review?id=${s.id}`, urlLabel: 'Open the script',
      });
    }
  } finally { await sql.end(); }
}

async function restore() {
  if (today() < RESTORE_DATE && !anyDay) { log(`today is ${today()} — the restore runs from ${RESTORE_DATE}`); return; }
  const days = setLongDays((set) => { set.delete(EXTRA_DAY); return set; });
  log(`long-form days ${days.before.join(',')} -> ${days.after.join(',')}${days.changed ? '' : ' (already back)'}`);
  if (days.changed) commitFile('yt-mcp/cadence.json', `schedule: ${SLUG} long-form days back to ${days.after.join('+')} (plan A done) [skip ci]`);
  summary(`## ${LABEL} — schedule restored\n\nLong-form days: ${days.after.join(', ')}.\n`);
}

const direct = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (direct) {
  if (mode === 'start') await start();
  else if (mode === 'restore') await restore();
  else { console.error('usage: node scripts/plan-a-yt-bot.mjs start|restore [--any-day]'); process.exit(1); }
}
