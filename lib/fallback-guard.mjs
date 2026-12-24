// Deck fallback guard (docs/superpowers/specs/2026-12-24-deck-fallback-guard.md): a deck plan that is mostly safe-
// fallback title cards (an AI provider outage — 23 Dec: 104 of 130) is held, not rendered and published.

export const DECK_FALLBACK_CODE = 'DECK_PLAN_FALLBACKS';
export const DEFAULT_MAX_SHARE = 0.3; // FG1: more than 30% …
export const MIN_FALLBACKS = 5;       // … and at least 5 fallbacks

/** FG4: the limit as a share in (0, 1]; anything else means the default. */
function maxShare(env) {
  const raw = env && env.DECK_FALLBACK_MAX;
  const n = Number(raw);
  return raw !== undefined && String(raw).trim() !== '' && Number.isFinite(n) && n > 0 && n <= 1 ? n : DEFAULT_MAX_SHARE;
}

/** FG1/FG3/FG4: { hold, fallbacks, scenes, share (%), limit (%) } for a plan { scenes[], fallbacks }. */
export function fallbackVerdict(plan, { env = process.env } = {}) {
  const scenes = Array.isArray(plan && plan.scenes) ? plan.scenes.length : 0;
  const fallbacks = Math.max(0, Number(plan && plan.fallbacks) || 0);
  const max = maxShare(env);
  const off = String((env && env.DECK_FALLBACK_GUARD) || '').trim().toLowerCase() === 'off';
  const ratio = scenes ? fallbacks / scenes : 0;
  return {
    hold: !off && scenes > 0 && fallbacks >= MIN_FALLBACKS && ratio > max,
    off, fallbacks, scenes,
    share: Math.round(ratio * 100),
    limit: Math.round(max * 100),
  };
}

/** FG1/FG6: one log line when the plan has fallbacks; throws an error with code DECK_PLAN_FALLBACKS on a hold. */
export function guardDeckPlan(plan, { env = process.env, log = console.log } = {}) {
  const v = fallbackVerdict(plan, { env });
  if (!v.fallbacks) return v;
  const line = `[fallback-guard] ${v.fallbacks} of ${v.scenes} scenes are fallbacks (${v.share}%) — limit ${v.limit}%: ${v.hold ? 'HOLD' : v.off ? 'ok (guard off)' : 'ok'}`;
  try { log(v.hold ? `${line} — the AI planner did not answer for most scenes (provider outage?); this video is held, not made` : line); } catch { /* logging never decides */ }
  if (v.hold) {
    const e = new Error(`deck plan held: ${v.fallbacks} of ${v.scenes} scenes are safe-fallback title cards (${v.share}%, limit ${v.limit}%) — the AI planner did not answer for most of the video`);
    e.code = DECK_FALLBACK_CODE;
    e.verdict = v;
    throw e;
  }
  return v;
}
