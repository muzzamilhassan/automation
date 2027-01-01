// THE notification policy (owner directive 2026-11-19: "I don't want a lot of
// alerts and notifications — just real notifications").
//
//   REAL (count, bell, badges, home, phone push): blocking, action_required,
//     warning — something broke or needs the owner.
//   QUIET (recorded, visible on /warnings under "For your information", never
//     counted, never pushed): advisory, informational — e.g. 180
//     'upload_orphan' rows that literally say "No action needed".
//
// Repeats of the same problem on the same channel collapse into ONE
// notification with a count ("4× script held for review — Money Rulebook");
// different things under one code get a neutral title instead.
// Pure + relative-import-free so node --test can exercise it.

export const REAL_SEVERITIES = ['blocking', 'action_required', 'warning'];

// Review-desk alerts: each one is about a script (or a held slot) and can
// link to /review?id=<script>. The first two only say "a script waits for
// you" — the approval queue already counts those (needsYou below).
export const REVIEW_ALERT_CODES = ['review_hold', 'review_timeout', 'approved_not_published', 'approval_dispatch_failed'];
// 2026-12-13 audit (bug 2): "its facts could not be verified" asks the owner to DECIDE a script; once
// that script is approved, published or rejected the alert is answered. It was never in the sweep,
// so a 3 Dec alert kept the channel's red "Has a problem" after the video went out on 10 Dec.
// Kept OUT of REVIEW_ALERT_CODES (that list also drives links and counts elsewhere).
export const DECISION_ALERT_CODES = ['script_facts_unverified'];

/** The script a decision alert is about — its dedupe key ends in the script id. */
export function decisionScriptIdOf(w) {
  if (!w || !DECISION_ALERT_CODES.includes(w.code)) return null;
  const key = String(w.dedupe_key || '');
  const marker = ':' + w.code + ':';
  const at = key.lastIndexOf(marker);
  return at >= 0 ? key.slice(at + marker.length).trim() || null : null;
}

// Script ids are UUIDs; the evidence reads "script <id> …". Hex-only so
// "no script record" never reads as an id.
const SCRIPT_ID_RE = /\bscript ([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|[0-9a-f]{8,})\b/i;

/** The script a review alert is about, or null. */
export function scriptIdOf(w) {
  if (!w || !REVIEW_ALERT_CODES.includes(w.code)) return null;
  return SCRIPT_ID_RE.exec(String(w.evidence || ''))?.[1] || null;
}

/** The slot day a review_hold alert is about (dedupe key, then title/evidence). */
export function slotDateOf(w) {
  if (!w) return null;
  const fromKey = /:review_hold:(\d{4}-\d{2}-\d{2})$/.exec(String(w.dedupe_key || ''))?.[1];
  if (fromKey) return fromKey;
  const m = /\bslot (\d{4}-\d{2}-\d{2})\b/.exec(`${w.title || ''} ${w.evidence || ''}`);
  return m ? m[1] : null;
}

// Plain outcome note for a script that no longer waits on the owner.
function outcomeNote(s) {
  if (!s) return null;
  if (s.status === 'consumed') return `auto-resolved: script consumed (video ${s.video_id || 'unknown'})`;
  if (s.status === 'rejected') return 'auto-resolved: script rejected (skipped)';
  if (s.status === 'approved') return 'auto-resolved: script approved';
  return null;
}

/**
 * Is this open review alert stale? Returns the audit note to resolve it
 * with, or null to keep it. Unknown state (lookup failed) always keeps it.
 *   script        — the cited script row (null = unknown)
 *   slotScripts   — every script for a review_hold's slot (null = unknown)
 *   dispatchedScriptId — a resume dispatch for this script just succeeded
 */
export function staleReviewReason(w, { script = null, slotScripts = null, dispatchedScriptId = null } = {}) {
  if (w && DECISION_ALERT_CODES.includes(w.code)) {
    return script && script.status !== 'awaiting_review' && script.status !== 'draft' ? outcomeNote(script) : null;
  }
  if (!w || !REVIEW_ALERT_CODES.includes(w.code)) return null;
  const consumed = script?.status === 'consumed' ? outcomeNote(script) : null;

  if (w.code === 'review_hold') {
    if (/:store_unavailable$/.test(String(w.dedupe_key || ''))) return null; // a ledger problem, not a script
    if (slotDateOf(w) && Array.isArray(slotScripts)) {
      if (!slotScripts.length) return null; // nothing to judge by — may still be real
      if (slotScripts.some((s) => s?.status === 'awaiting_review' || s?.status === 'draft')) return null;
      const newest = slotScripts[0];
      if (newest.status === 'rejected') return 'auto-resolved: slot skipped (script rejected)';
      return outcomeNote(newest);
    }
    return script && script.status !== 'awaiting_review' && script.status !== 'draft' ? outcomeNote(script) : null;
  }
  if (w.code === 'review_timeout') {
    return script && script.status !== 'awaiting_review' && script.status !== 'draft' ? outcomeNote(script) : null;
  }
  if (w.code === 'approved_not_published') {
    return consumed || (script?.status === 'rejected' ? outcomeNote(script) : null);
  }
  // approval_dispatch_failed: real until a dispatch for that script works (or it shipped)
  if (consumed) return consumed;
  if (dispatchedScriptId && script?.id === dispatchedScriptId) return 'auto-resolved: dispatch succeeded';
  return null;
}

