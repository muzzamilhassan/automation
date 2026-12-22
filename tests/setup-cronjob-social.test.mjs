// #132 Phase 2 — external trigger for the social publisher (GitHub's own
// schedule fired 14 times in 3 days instead of every 20 min, so Reels posted
// 3–17 h late). Same cron-job.org pattern as the autopilot heartbeat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSocialPublishJob, SOCIAL_PUBLISH_TITLE, SOCIAL_DISPATCH_URL, HEARTBEAT_TITLE, redactJob } from '../scripts/setup-cronjob.mjs';

test('targets the social-publish dispatch endpoint with POST, on main, with a bounded limit', () => {
  const j = buildSocialPublishJob('tok');
  assert.equal(SOCIAL_DISPATCH_URL, 'https://api.github.com/repos/muzzamilhassan/automation/actions/workflows/social-publish.yml/dispatches');
  assert.equal(j.url, SOCIAL_DISPATCH_URL);
  assert.equal(j.requestMethod, 1);
  assert.deepEqual(JSON.parse(j.extendedData.body), { ref: 'main', inputs: { limit: '20' } });
});

test('fires at :10, :30 and :50 UTC every hour (every 20 min), its own title', () => {
  const j = buildSocialPublishJob('tok');
  assert.deepEqual(j.schedule.minutes, [10, 30, 50]);
  assert.deepEqual(j.schedule.hours, [-1]);
  assert.equal(j.schedule.timezone, 'UTC');
  assert.equal(j.title, SOCIAL_PUBLISH_TITLE);
  assert.notEqual(SOCIAL_PUBLISH_TITLE, HEARTBEAT_TITLE);
  assert.equal(j.enabled, true);
  assert.equal(j.notification.onFailure, true);
});

test('carries the dispatch token only in the header, and redaction hides it', () => {
  const j = buildSocialPublishJob('secret-token-123');
  assert.equal(j.extendedData.headers.Authorization, 'Bearer secret-token-123');
  assert.ok(!JSON.stringify(redactJob(j)).includes('secret-token-123'));
  assert.throws(() => buildSocialPublishJob(''), /token/);
});
