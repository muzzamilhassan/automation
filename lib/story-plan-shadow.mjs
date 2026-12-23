// M3 — the story plan, shadow step (spec docs/superpowers/specs/2026-12-23-m3-story-plan-shadow.md SP1–SP5, SP21–SP23).
//
// Runs in the documentary lane's generate-only (review) run, after the plain-English step and before the save:
//   1. the switch: kit hookConcepts ◄ template visual_grammar.hook.concepts; absent = off = nothing at all (SP1, SP2);
//   2. the time it may take: STORY_PLAN_BUDGET_MS, and never past the 15-minute generate-only child limit (SP21);
//   3. the usage ledger: skip while other runs are being refused, no repair on a tight day (SP22) — read-only, 3 s;
//   4. the channel's last stored plans and hooks (G7 freshness, technique rotation) — read-only, 3 s;
//   5. lib/story-plan.mjs makeStoryPlan with the real call path (routeAndCall: routing, keys, ledger, logging);
//   6. ONE summary line. Returns the record to store, or null. Never throws; changes nothing the writer or render read.
import { makeStoryPlan, hookGrammar, summaryLine, STORY_PLAN_VERSION } from './story-plan.mjs';

export const MODES = ['off', 'shadow', 'on'];
export const DEFAULT_BUDGET_MS = 120000; // 23 Dec real check: Gemini took > 90 s on one H1 prompt, so 90 s left nothing for the fallback
export const DEFAULT_CALL_TIMEOUT_MS = 75000; // one provider attempt: a slow Gemini fails over to Groq inside the budget
export const DEFAULT_CHILD_LIMIT_MS = 900000; // channel-pipeline runChild's default: the generate-only doc child gets 15 min
export const SAVE_MARGIN_MS = 120000; // left for the dup gate + the save after this step
export const MIN_START_MS = 20000;
export const DEFAULT_BUSY_FAILS = 3;
export const DEFAULT_GROQ_SOFT_CAP = 70;
export const READ_TIMEOUT_MS = 3000;

const errMsg = (e) => String((e && e.message) || e).slice(0, 160);
const num = (v, d) => { const n = Number(v); return v !== undefined && v !== null && String(v).trim() !== '' && Number.isFinite(n) && n >= 0 ? n : d; };
const norm = (v) => (MODES.includes(String(v ?? '').trim().toLowerCase()) ? String(v).trim().toLowerCase() : null);

/** SP1–SP4: { mode: 'off'|'shadow', requested, killed }. */
export function conceptsMode({ kit = null, template = null, env = {} } = {}) {
  const k = norm(kit && kit.hookConcepts);
  const vg = template && typeof template === 'object' ? template.visual_grammar : null;
  const t = norm(vg && vg.hook && vg.hook.concepts);
  const requested = k || t || 'off';
  const killed = String((env && env.STORY_PLAN) || '').trim().toLowerCase() === 'off';
  return { mode: killed || requested === 'off' ? 'off' : 'shadow', requested, killed };
}

function withTimeout(p, ms) {
  let t;
  return Promise.race([Promise.resolve(p), new Promise((_, rej) => { t = setTimeout(() => rej(new Error('read timed out')), ms); })]).finally(() => clearTimeout(t));
}

/** The real read-only query function over Neon (null when there is no database). */
async function defaultQuery() {
  try {
    const { db, dbReady } = await import('../studio/lib/db.mjs');
    if (!dbReady || !db) return null;
    return (text, params) => db.unsafe(text, params);
  } catch { return null; }
}

/** SP22: { busy, tight, readable, recent_fails, groq_today }. Unreadable = not busy, but tight (no repair). */
export async function readPressure({ query, env = {}, timeoutMs = READ_TIMEOUT_MS } = {}) {
  const busyAt = num(env.STORY_PLAN_BUSY_FAILS, DEFAULT_BUSY_FAILS);
  const cap = num(env.STORY_PLAN_GROQ_SOFT_CAP, DEFAULT_GROQ_SOFT_CAP);
  try {
    if (typeof query !== 'function') throw new Error('no database');
    const rows = await withTimeout(query(
      `SELECT count(*) FILTER (WHERE NOT ok AND error_class IN ('http_error', 'timeout') AND created_at > now() - interval '2 minutes') AS recent_fails,
              count(*) FILTER (WHERE provider = 'groq' AND created_at >= date_trunc('day', now())) AS groq_today
         FROM usage_events WHERE capability = 'script-gen' AND created_at > now() - interval '1 day'`, []), timeoutMs);
    const r = (rows && rows[0]) || {};
    const recentFails = Number(r.recent_fails) || 0;
    const groqToday = Number(r.groq_today) || 0;
    return { readable: true, recent_fails: recentFails, groq_today: groqToday, busy: recentFails >= busyAt, tight: groqToday >= cap };
  } catch (e) {
    return { readable: false, recent_fails: null, groq_today: null, busy: false, tight: true, error: errMsg(e) };
  }
}

/** The channel's last 10 doc scripts: stored techniques (newest first), opening hooks and titles. Never throws. */
export async function readHistory({ query, slug, timeoutMs = READ_TIMEOUT_MS } = {}) {
  try {
    if (typeof query !== 'function') throw new Error('no database');
    const rows = await withTimeout(query(
      `SELECT title, full_render_input->>'intro' AS intro, full_render_input->'story_plan'->>'chosen_technique' AS technique
         FROM scripts WHERE channel_id = $1 AND kind = 'doc' ORDER BY created_at DESC LIMIT 10`, [slug]), timeoutMs);
    const list = Array.isArray(rows) ? rows : [];
    return {
      techniques: list.map((r) => r.technique).filter(Boolean),
      hooks: list.map((r) => r.intro).filter((x) => typeof x === 'string' && x.trim()),
      titles: list.map((r) => r.title).filter((x) => typeof x === 'string' && x.trim()),
    };
  } catch {
    return { techniques: [], hooks: [], titles: [] };
  }
}

/**
 * The real model call: routeAndCall('script-gen') — the routing, channel keys, usage ledger and logging every
 * other script call uses; no outage waits (the budget is short). The judge puts H1's provider LAST (SP18).
 */
export function makeRouteCall({ slug, jobId, route = null, routing = null, attemptMs = DEFAULT_CALL_TIMEOUT_MS } = {}) {
  return async (prompt, { purpose, avoidProvider = null, exclude = [], timeoutMs } = {}) => {
    // routeAndCall gives EACH provider attempt this timeout: cap it, so the next provider still gets a turn
    const perAttempt = Math.min(Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : attemptMs, attemptMs);
    const routeAndCall = route || (await import('./ai-adapter.mjs')).routeAndCall;
    let injected = null;
    const drop = new Set(Array.isArray(exclude) ? exclude : []);
    if (avoidProvider || drop.size) {
      const base = routing || (await import('../youtube-engine.mjs')).scriptGenRouting();
      injected = {
        routing: {
          async resolveCapability(cap, ch) {
            const r = await base.resolveCapability(cap, ch);
            const list = (Array.isArray(r) ? r : []).filter((x) => x && !drop.has(x.providerId));
            return [...list.filter((x) => x.providerId !== avoidProvider), ...list.filter((x) => x.providerId === avoidProvider)];
          },
        },
      };
    }
    const r = await routeAndCall('script-gen', {
      slug, jobId: `${jobId}:${purpose}`, prompt, temperature: purpose === 'judge' ? 0.2 : 0.7,
      timeoutMs: Math.round(perAttempt),
      ...(injected ? { injected } : {}),
    });
    return { ok: !!(r && r.ok), content: r && r.content, provider: r && r.usage ? r.usage.provider : null, model: r && r.usage ? r.usage.model : null, attempts: (r && r.attempts) || [], error: r && r.error };
  };
}

const skipRecord = (requested, reason, extra = {}) => ({ version: STORY_PLAN_VERSION, mode: 'shadow', requested_mode: requested, status: 'skipped', reason, concepts: [], judge: null, chosen: null, chosen_technique: null, chosen_reason: null, beats: [], calls: { plan: 0, judge: 0, repair: 0 }, providers: {}, ...extra, created_at: new Date().toISOString() });

/**
 * The shadow step. Returns the record to store at full_render_input.story_plan (also a 'skipped' record, so the
 * weekly report sees how often it could not run), or null when the switch is off. Never throws.
 */
export async function shadowStoryPlan({
  slug = '', kit = null, template = null, pres = null, plan = null, topic = '', brief = null, pack = null, recentTitles = [],
  env = process.env, log = console.log, call = null, query, uptimeMs = process.uptime() * 1000, today = new Date().toISOString().slice(0, 10),
} = {}) {
  const say = (m) => { try { log(m); } catch { /* a failing log changes nothing */ } };
  let requested = 'off';
  try {
    const m = conceptsMode({ kit, template, env });
    requested = m.requested;
    if (m.killed) { say('[story-plan] off (STORY_PLAN=off)'); return null; }
    if (m.mode === 'off') return null;
    const childLeft = num(env.STORY_PLAN_CHILD_LIMIT_MS, DEFAULT_CHILD_LIMIT_MS) - (Number(uptimeMs) || 0) - SAVE_MARGIN_MS;
    const budgetMs = Math.min(num(env.STORY_PLAN_BUDGET_MS, DEFAULT_BUDGET_MS), childLeft);
    if (!(budgetMs >= MIN_START_MS)) {
      const reason = `not enough time left in this run (${Math.max(0, Math.round(budgetMs / 1000))} s)`;
      say(`[story-plan] skipped: ${reason}`);
      return skipRecord(requested, reason);
    }
    const t0 = Date.now();
    const q = query === undefined ? await defaultQuery() : query;
    const pressure = await readPressure({ query: q, env });
    if (pressure.busy) {
      const reason = `providers busy — ${pressure.recent_fails} refused script call(s) in the last 2 min; left for the writers`;
      say(`[story-plan] skipped: ${reason}`);
      return skipRecord(requested, reason, { pressure });
    }
    const history = await readHistory({ query: q, slug });
    const titles = [...new Set([...(history.titles || []), ...(Array.isArray(recentTitles) ? recentTitles : [])].filter(Boolean))].slice(0, 10);
    const rec = await makeStoryPlan({
      call: call || makeRouteCall({ slug, jobId: `story-plan:${slug}:${today}`, attemptMs: num(env.STORY_PLAN_CALL_TIMEOUT_MS, DEFAULT_CALL_TIMEOUT_MS) }),
      inputs: {
        topic, channel: kit && kit.label, niche: kit && kit.niche, audience: kit && kit.audience, brief, pack,
        grammar: hookGrammar(template, pres || {}, plan),
        recent: { techniques: history.techniques, hooks: history.hooks, titles },
      },
      mode: 'shadow', requestedMode: requested,
      budgetMs: Math.max(MIN_START_MS, budgetMs - (Date.now() - t0)),
      // a tight day (Groq's shared daily calls running low, or the ledger unreadable): no repair, and Groq is not used
      tight: pressure.tight, tightExclude: ['groq'],
    });
    rec.pressure = { readable: pressure.readable, recent_fails: pressure.recent_fails, groq_today: pressure.groq_today, tight: pressure.tight };
    say(summaryLine(rec));
    return rec;
  } catch (e) {
    say(`[story-plan] skipped: ${errMsg(e)}`);
    return requested === 'off' ? null : skipRecord(requested, `the step stopped (${errMsg(e)})`);
  }
}
