// What is planned for the coming slots, and what is ready (docs/superpowers/specs/2027-01-01-calendar-ready.md).
// Pure. The stock (yt-mcp/script-stock/index.json) is written by the repo's scripts/script-stock.mjs; which finished
// script comes next follows the makers' own rules, and tests/calendar-ready.test.mjs runs both side by side.

const HOUR = 3600_000;
const DAY = 24 * HOUR;
/** The steps of the calendar, in order, with the stations (lib/stations.mjs) behind each. */
export const STEPS = Object.freeze([
  { key: 'script', label: 'Script', from: ['script'] },
  { key: 'voice', label: 'Voice', from: ['voice'] },
  { key: 'video', label: 'Video', from: ['render'] },
  { key: 'thumbnail', label: 'Thumbnail', from: ['thumbnail'] },
  { key: 'upload', label: 'Uploaded', from: ['upload'] },
]);
const allSteps = (state) => Object.fromEntries(STEPS.map((s) => [s.key, state]));

/* ---------- is this title used? the makers' three rules, in the same words ---------- */

const STOP = new Set(['a', 'an', 'the', 'your', 'you', 'for', 'of', 'to', 'now', 'this', 'that', 'these', 'those', 'is', 'are', 'be', 'it', 'its']);
const norm = (s) => String(s || '').replace(/\s+-\s+motivational speech\s*$/i, '').split('|')[0].toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\b\d+\b/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w)).join(' ');
/** lib/dup-gate.mjs isDupTitle */
export function sameTitle(a, b) {
  const A = norm(a); const B = norm(b);
  if (!A || !B) return false;
  if (A === B) return true;
  if ((A.length <= B.length ? A : B).split(' ').length >= 3 && (A.includes(B) || B.includes(A))) return true;
  const ta = new Set(A.split(' ')); const tb = new Set(B.split(' '));
  const inter = [...ta].filter((w) => tb.has(w)).length; const union = new Set([...ta, ...tb]).size;
  if (inter >= 3 && union === inter + 2) return false;
  return inter / union >= 0.6;
}
const nameKey = (t) => String(t ?? '').split('|')[0].replace(/#\S+/g, '').normalize('NFC').replace(/[\u064B-\u065F\u0670]/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ۂ/g, 'ہ').replace(/[^\p{L}\p{N}%]/gu, '').toLowerCase();
const RULES = {
  start: (it, used) => used.some((t) => t.toLowerCase().startsWith(it.title.toLowerCase())),
  dup: (it, used) => used.some((t) => sameTitle(t, it.title)),
  name: (it, used) => { const seen = new Set(used.map(nameKey).filter(Boolean)); return [it.title, it.also].filter(Boolean).some((t) => seen.has(nameKey(t))); },
};
/** The finished scripts of a lane that no video carries yet, in the maker's order. */
export const unusedOf = (lane, used) => (lane?.items || []).filter((it) => !(RULES[lane.match] || RULES.dup)(it, used));

/* ---------- when is the video for this slot made? ---------- */

/** The last start of the daily job ("M H * * *", UTC) at least an hour before the slot; without one, the slot itself. */
export function madeAt(slotAt, cron) {
  const at = Date.parse(slotAt); const m = /^(\d{1,2}) (\d{1,2}) \* \* \*$/.exec(String(cron || ''));
  if (!m) return at;
  const d = new Date(at); let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), Number(m[2]), Number(m[1]));
  while (t > at - HOUR) t -= DAY;
  return t;
}

/* ---------- the plan ---------- */

/**
 * One channel: its open slots (sorted) + its stock + the titles it has used → what each slot will hold.
 * used = null means nobody could say which titles are used: the slots get their mode but no title (CR4).
 * → { slots: [{…slot, plan, stockId?, title, steps}], left: { long, short } | null }
 */
export function planChannel({ slots = [], stock = null, used = null, cron = null } = {}) {
  if (!stock) return { slots: slots.map((s) => ({ ...s })), left: null };
  const pool = {}; const left = {};
  for (const lane of ['long', 'short']) {
    const l = stock[lane] || { mode: 'daily', items: [] };
    pool[lane] = used ? unusedOf(l, used) : null;
    left[lane] = { mode: l.mode, count: pool[lane] ? pool[lane].length : null, until: null };
  }
  const out = slots.map((s) => {
    const l = stock[s.lane] || { mode: 'daily' };
    const blank = { ...s, title: '', steps: { ...allSteps('not_yet') } };
    if (l.mode === 'finished' || l.mode === 'then-ai') {
      const list = pool[s.lane];
      if (!list) return { ...blank, plan: 'unknown' };
      const t = madeAt(s.at, cron);
      const i = list.findIndex((it) => (!it.from || t >= Date.parse(it.from)) && (!it.until || t < Date.parse(it.until)));
      if (i < 0) return { ...blank, plan: l.mode === 'finished' ? 'none' : 'daily' };
      const [it] = list.splice(i, 1);
      left[s.lane].until = s.at;
      return { ...blank, plan: 'ready', stockId: it.id, title: it.title, steps: { ...allSteps('not_yet'), script: 'done' } };
    }
    return { ...blank, plan: l.mode };
  });
  return { slots: out, left };
}

/* ---------- live steps ---------- */

/** A station strip (lib/station-read.mjs deriveStrip) → the calendar's steps; null when the run says nothing about them. */
export function stepsFromStrip(stations) {
  const by = new Map((stations || []).map((s) => [s.key, s.state]));
  const out = {}; let told = false;
  for (const s of STEPS) {
    const st = s.from.map((k) => by.get(k)).find(Boolean);
    out[s.key] = ['done', 'running', 'failed'].includes(st) ? st : 'not_yet';
    if (out[s.key] !== 'not_yet') told = true;
  }
  return told ? out : null;
}

/**
 * Steps on every calendar item (CR8). An uploaded video has them all. A script that is approved or waits has its script;
 * the live steps are added only when today's job is the job of exactly that script (jobScript = { id, stations }).
 */
export function withSteps(it, jobScript = null) {
  if (it.steps || it.kind === 'free') return it;
  if (it.kind !== 'waiting') return { ...it, steps: allSteps('done') };
  const live = jobScript && it.scriptId && String(jobScript.id) === String(it.scriptId) ? stepsFromStrip(jobScript.stations) : null;
  return { ...it, steps: { ...allSteps('not_yet'), ...(live || {}), script: 'done' } };
}

const days = (a, b) => Math.floor((Date.parse(b) - a) / DAY);
/** true when a lane that has finished scripts ends within two weeks (or is empty and nobody else writes). */
export function runsLow(lane, now = Date.now(), nextSlot = null) {
  if (!lane || !['finished', 'then-ai'].includes(lane.mode) || lane.count == null) return false;
  if (!lane.count || !lane.until) return Boolean(nextSlot) || !lane.count;
  return days(now, lane.until) < 14;
}
