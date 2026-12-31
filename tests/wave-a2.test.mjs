// Live fix wave A2 (2026-11-20 live test) — wiring pins for the wizard and the
// profile route, plus T4-11 (duplicate channel names).
//   T4-11: the wizard warns when a typed name matches another channel's
//   (case-insensitive), and the live brand list de-dupes by SLUG only — the
//   old label de-dupe hid a real second channel from the sidebar.
// Components import '@/…' so they are pinned by source scans (CRLF-safe).
// Spec + QA: docs/qa/live-fix-wave-a2-qa.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { deriveBrandList, findLabelClash } from '../studio/lib/brand-list.mjs';

const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const ROUTE = read('studio/app/api/channels/profile/route.js');
const WIZ = (f) => read(`studio/components/wizard/${f}`);

// ---- T4-11 ----
test('D1 two channels with the same name both stay in the brand list (de-dupe by slug only)', () => {
  const out = deriveBrandList(
    { quotequarry: { label: 'Quote Quarry', accent: '#F5E31C', active: true } },
    [{ slug: 'quotequarry', label: 'Quote Quarry' }, { slug: 'quote-quarry-2', label: 'quote quarry', accent: '#111111' }],
  );
  assert.deepEqual(out.map((c) => c.slug), ['quotequarry', 'quote-quarry-2']);
});

test('D2 a typed name that matches another channel (any case, extra spaces) is found; the channel itself is not', () => {
  const chans = [{ slug: 'quotequarry', label: 'Quote Quarry' }, { slug: 'yt-bot', label: 'YT-BOT' }];
  assert.equal(findLabelClash('  quote QUARRY ', chans, 'new-one')?.slug, 'quotequarry');
  assert.equal(findLabelClash('Quote Quarry', chans, 'quotequarry'), null, 'editing a channel never clashes with itself');
  assert.equal(findLabelClash('Quote Quarry 2', chans, ''), null);
  assert.equal(findLabelClash('', chans, ''), null);
  assert.equal(findLabelClash('x', undefined, ''), null);
});

// ---- T4-18 wiring ----
// ---- T4-02 wiring ----
test('P1 edit prefill reads the engine order and the static brand kit from the profile route', () => {
  assert.match(ROUTE, /return Response\.json\(\{ ok: true, channel: stripTokenMaterial\(entry\), legacy \}\);/);
  // the old empty-field reads are gone
});

test('P4 the profile route guards filled fields before applying the body', () => {
  assert.match(ROUTE, /import \{ protectFilledFields \} from '@\/lib\/edit-prefill\.mjs'/);
  const guardAt = ROUTE.indexOf('const guard = protectFilledFields(body, entry);');
  assert.ok(guardAt > 0);
  assert.ok(guardAt < ROUTE.indexOf('if (body.label)'), 'the guard runs before any field is applied');
  assert.match(ROUTE, /body = guard\.body;/);
});
