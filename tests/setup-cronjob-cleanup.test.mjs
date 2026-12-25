// #132 S8 — external trigger for the svc cleanup. GitHub starts this repo's
// daily schedules 6-7 h late (measured 25 Dec 2026), but the privacy policy
// promises leftovers are gone within 24 h (SVC-19).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildSvcCleanupJob, SVC_CLEANUP_TITLE, SVC_CLEANUP_DISPATCH_URL,
  buildSocialPublishJob, buildHeartbeatJob, SOCIAL_PUBLISH_TITLE, HEARTBEAT_TITLE, jobBuilderFor, redactJob,
} from '../scripts/setup-cronjob.mjs';

test('POSTs the svc-cleanup dispatch on main with mode=apply (a blank dispatch would only count)', () => {
  const j = buildSvcCleanupJob('tok');
  assert.equal(SVC_CLEANUP_DISPATCH_URL, 'https://api.github.com/repos/muzzamilhassan/automation/actions/workflows/svc-cleanup.yml/dispatches');
  assert.equal(j.url, SVC_CLEANUP_DISPATCH_URL);
  assert.equal(j.requestMethod, 1);
  assert.deepEqual(JSON.parse(j.extendedData.body), { ref: 'main', inputs: { mode: 'apply' } });
});

test('fires every 6 hours at :20 UTC, under its own title', () => {
  const j = buildSvcCleanupJob('tok');
  assert.deepEqual(j.schedule, { timezone: 'UTC', expiresAt: 0, hours: [3, 9, 15, 21], mdays: [-1], minutes: [20], months: [-1], wdays: [-1] });
  assert.equal(j.title, SVC_CLEANUP_TITLE);
  assert.equal(new Set([SVC_CLEANUP_TITLE, SOCIAL_PUBLISH_TITLE, HEARTBEAT_TITLE]).size, 3);
  assert.equal(j.enabled, true);
  assert.equal(j.notification.onFailure, true);
});

test('the flags pick the right job; two job flags together are refused', () => {
  assert.equal(jobBuilderFor(['--cleanup']), buildSvcCleanupJob);
  assert.equal(jobBuilderFor(['--cleanup', '--history']), buildSvcCleanupJob);
  assert.equal(jobBuilderFor(['--social']), buildSocialPublishJob);
  assert.equal(jobBuilderFor([]), buildHeartbeatJob);
  assert.throws(() => jobBuilderFor(['--social', '--cleanup']), /one/);
});

test('the workflow still accepts mode=apply, never overlaps itself, and keeps its own daily schedule as a backup', () => {
  const y = fs.readFileSync(new URL('../.github/workflows/svc-cleanup.yml', import.meta.url), 'utf8');
  assert.match(y, /options: \["dry", "apply"\]/);
  assert.match(y, /group: svc-cleanup/);
  assert.match(y, /^ {4}- cron: '0 3 \* \* \*'/m);
});

test('the token is only in the header, and redaction hides it', () => {
  const j = buildSvcCleanupJob('secret-token-123');
  assert.equal(j.extendedData.headers.Authorization, 'Bearer secret-token-123');
  assert.ok(!JSON.stringify(redactJob(j)).includes('secret-token-123'));
  assert.throws(() => buildSvcCleanupJob(''), /token/);
});
