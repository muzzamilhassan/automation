// docs/qa/template-catalogue-tidy-qa.md (template audit step 6, 2026-12-16)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';
import { validateRegistryMeta, validateAssignment } from '../studio/lib/template-registry.js';

const entries = Object.entries(REGISTRY_META);

test('C1: every "awaiting owner approval" note is followed by the 17 Nov approval note', () => {
  const staged = entries.filter(([, t]) => (t.changelog || []).some((c) => /awaiting owner approval/.test(c.note)));
  assert.equal(staged.length, 9, 'the 9 drafts the owner approved on 17 Nov');
  for (const [id, t] of staged) {
    const i = t.changelog.findIndex((c) => /awaiting owner approval/.test(c.note));
    const next = t.changelog[i + 1];
    assert.ok(next && next.date === '2026-11-17' && /approved by the owner in the Studio drafts inbox/.test(next.note), `${id}: the approval follows the draft note`);
    assert.equal(next.version, t.changelog[i].version, `${id}: no version bump for a note`);
  }
});

test('C2: old-banners is retired with a date and a reason, and the assignment check refuses it', () => {
  const t = REGISTRY_META['old-banners-storybook'];
  assert.equal(t.deprecated, true);
  assert.equal(t.deprecated_on, '2026-12-16');
  assert.match(t.changelog.at(-1).note, /^retired \(owner, template audit step 6\)/);
  const caps = Object.fromEntries((t.required_capabilities || []).map((c) => [c, true]));
  const v = validateAssignment(t, { niche: t.niches[0], formats: t.formats }, caps);
  assert.equal(v.ok, false);
  assert.ok(v.reasons.some((r) => r.code === 'deprecated_template'));
});

test('C3: the templates the owner keeps, and every template a channel uses, stay assignable', () => {
  const keep = ['living-images', 'cashflow-challenge-storybook', 'silicon-pulse-storybook', 'systems-diagram', 'living-map-atlas', 'money-flow-diagram', 'mr-case-files-storybook', 'paper-trail-storybook'];
  const channels = JSON.parse(fs.readFileSync(new URL('../yt-mcp/studio-channels.json', import.meta.url), 'utf8'));
  const used = [...JSON.stringify(channels).matchAll(/"templateId":\s*"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(used.length >= 5, 'the 5 channels are read');
  for (const id of new Set([...keep, ...used])) {
    assert.ok(REGISTRY_META[id], `${id} exists`);
    assert.notEqual(REGISTRY_META[id].deprecated, true, `${id} is not retired`);
  }
  assert.deepEqual(entries.filter(([, t]) => t.deprecated_on === '2026-12-16').map(([id]) => id), ['old-banners-storybook'], 'old-banners is the only retirement today');
});

test('every registry entry still passes the validator', () => {
  for (const [id, t] of entries) {
    const r = validateRegistryMeta(t);
    assert.ok(r.ok, `${id}: ${(r.errors || []).join('; ')}`);
  }
});
