// Editorial Deck as an assignable registry template — spec E1, E2, E9, E13
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';
import { TEMPLATES_DATA } from '../studio/lib/templates-catalog.js';
import { loadRegistryTemplates } from '../studio/lib/template-registry.js';
import { CANONICAL_NICHES } from '../studio/lib/niches.js';
import { docRenderOf, docPresentation } from '../lib/doc-storybook.mjs';
import { isDiagramPlanReply } from '../lib/diagram-episode.mjs';

const meta = REGISTRY_META['editorial-deck'];

test('E1: editorial-deck is a valid registry template on the diagram lane, style editorial, long only', () => {
  assert.ok(meta, 'entry exists');
  const { templates, invalid } = loadRegistryTemplates(TEMPLATES_DATA, { 'editorial-deck': meta });
  assert.deepEqual(invalid, []);
  assert.equal(templates.length, 1);
  assert.equal(docRenderOf(meta), 'diagram');
  assert.equal(docPresentation(meta, { label: 'Any Channel' }).style, 'editorial');
  assert.deepEqual(meta.formats, ['long']);
  for (const n of meta.niches) assert.ok(CANONICAL_NICHES.includes(n), `niche "${n}" is canonical`);
  assert.ok(meta.niches.length >= 5, 'assignable to many channels');
});

test('E2: the template names no channel — no slug, label, handle or accent of any channel', () => {
  const kits = {
    ...JSON.parse(fs.readFileSync(new URL('../lib/brands.json', import.meta.url), 'utf8')),
    ...Object.fromEntries(JSON.parse(fs.readFileSync(new URL('../yt-mcp/studio-channels.json', import.meta.url), 'utf8')).channels.map((c) => [c.slug, c])),
  };
  const text = JSON.stringify(meta).toLowerCase();
  for (const [slug, k] of Object.entries(kits)) {
    for (const v of [slug, k && k.label, k && k.handle, k && k.accent]) {
      if (!v || String(v).length < 4) continue;
      assert.ok(!text.includes(String(v).toLowerCase()), `entry mentions "${v}"`);
    }
  }
});

test('E9: the brand comes from the kit — two channels on the same template get their own names', () => {
  assert.equal(docPresentation(meta, { label: 'Channel One' }).brand, 'Channel One');
  assert.equal(docPresentation(meta, { label: 'Second Show' }).badge, 'SS');
});

test('E13: the plan-reply check accepts the editorial reply, and still the others', () => {
  assert.ok(isDiagramPlanReply({ scenes: [] }));
  assert.ok(isDiagramPlanReply({ nodes: [], lines: [] }));
  assert.ok(isDiagramPlanReply({ beats: [] }));
  assert.ok(!isDiagramPlanReply({ foo: 1 }));
});
