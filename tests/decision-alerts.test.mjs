// 2026-12-13 audit, bug 2: a "facts could not be verified" alert is answered once its script is decided.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decisionScriptIdOf, staleReviewReason, REVIEW_ALERT_CODES, DECISION_ALERT_CODES } from '../studio/lib/notify-policy.mjs';
import { resolveStaleReviewAlerts } from '../studio/lib/warnings-store.mjs';

const ALERT = { id: 7, channel_id: 'yt-bot', code: 'script_facts_unverified', dedupe_key: 'yt-bot:script_facts_unverified:f7855811-e277-4ad8-b387-3698537f0411', evidence: 'chapter 1: "…" — "Shanghai" is not in the sources' };

test('the alert names its script through its dedupe key', () => {
  assert.equal(decisionScriptIdOf(ALERT), 'f7855811-e277-4ad8-b387-3698537f0411');
  assert.equal(decisionScriptIdOf({ code: 'review_hold', dedupe_key: 'x:review_hold:2026-12-13' }), null);
  assert.ok(!REVIEW_ALERT_CODES.includes('script_facts_unverified'), 'kept out of the review list (links + counts unchanged)');
  assert.deepEqual(DECISION_ALERT_CODES, ['script_facts_unverified']);
});

test('answered once the script is approved, published or rejected; kept while it still waits', () => {
  assert.match(staleReviewReason(ALERT, { script: { status: 'consumed', video_id: 'lxjxrlOTfKo' } }), /consumed \(video lxjxrlOTfKo\)/);
  assert.match(staleReviewReason(ALERT, { script: { status: 'approved' } }), /approved/);
  assert.match(staleReviewReason(ALERT, { script: { status: 'rejected' } }), /rejected/);
  assert.equal(staleReviewReason(ALERT, { script: { status: 'awaiting_review' } }), null);
  assert.equal(staleReviewReason(ALERT, { script: null }), null, 'unknown script = keep the alert');
});

test('the sweep resolves it with an audit note, and asks the store for it', async () => {
  const asked = [];
  const resolved = [];
  const store = {
    listOpenByCodes: async ({ codes }) => { asked.push(...codes); return { ok: true, rows: [ALERT] }; },
    resolve: async (id, { note }) => { resolved.push([id, note]); return { ok: true }; },
  };
  const r = await resolveStaleReviewAlerts(store, { getScript: async (id) => (id === 'f7855811-e277-4ad8-b387-3698537f0411' ? { id, status: 'consumed', video_id: 'lxjxrlOTfKo' } : null) });
  assert.ok(asked.includes('script_facts_unverified'));
  assert.equal(r.ok, true);
  assert.deepEqual(resolved, [[7, 'auto-resolved: script consumed (video lxjxrlOTfKo)']]);
});
