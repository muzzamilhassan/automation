import test from 'node:test';
import assert from 'node:assert/strict';
import { shapeForTurn, styleForTurn, titleShapesOf, turnFor } from '../lib/take-turns.mjs';
import { applyDocStyle, resolveStyle } from '../lib/script-styles.mjs';
import { buildPackagingPrompt, chooseTitle } from '../lib/packaging.mjs';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';

const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const videoDays = (kit) => Array.from({ length: 420 }, (_, i) => new Date(Date.UTC(2026, 10, 1 + i, 3))).filter((d) => (kit.docDays || [kit.docDay]).includes(names[d.getUTCDay()]));

test('TT1: every video day is one turn further, over a year and a new year', () => {
  for (const kit of [{ docDay: 'Thu' }, { docDays: ['Wed', 'Sun'] }, { docDays: ['Sun', 'Thu'] }, { docDays: ['Mon', 'Fri'] }, { docDays: ['Mon', 'Wed', 'Sat'] }]) {
    const t = videoDays(kit).map((d) => turnFor(kit, d));
    t.forEach((x, i) => assert.ok(!i || x === t[i - 1] + 1, `${JSON.stringify(kit)}: ${t[i - 1]} → ${x}`));
  }
});
test('TT1: a day made up later keeps its number; a channel without video days still has one', () => {
  const kit = { docDay: 'Thu' };
  assert.equal(turnFor(kit, new Date('2026-12-31T05:00Z')), turnFor(kit, new Date('2027-01-02T09:00Z')));
  assert.ok(Number.isInteger(turnFor({}, new Date('2026-12-31T05:00Z'))));
});
test('TT2: one shape each time, all of them in turn, and the title step really sees it', () => {
  const shapes = titleShapesOf(REGISTRY_META['editorial-deck'].story_structure); assert.ok(shapes.length >= 3);
  assert.equal(new Set(shapes.map((_, i) => shapeForTurn(shapes, 100 + i)[0])).size, shapes.length);
  const p = buildPackagingPrompt({ script: { title: 'T' }, titleShapes: shapeForTurn(shapes, 7) });
  assert.ok(p.includes(shapes[7 % shapes.length])); assert.equal(shapes.filter((s) => p.includes(s)).length, 1);
  assert.deepEqual(shapeForTurn(titleShapesOf({ title_patterns: ['a'] }), 1), []); assert.deepEqual(shapeForTurn(titleShapesOf(undefined), 1), []);
});
test('TT3: a title close to a recent one is not chosen', () => {
  const t = [{ text: 'How Index Fund Fees Eat Your Returns', type: 'x', ok: true }, { text: 'The Quiet Cost of One Percent', type: 'x', ok: true }];
  assert.equal(chooseTitle(t, { recentTitles: ['How Index Fund Fees Eat Your Returns'] }).text, 'The Quiet Cost of One Percent');
});
test('TT4, TT5: openings and endings change; a fixed one and "none" stay', () => {
  const style = resolveStyle({ script_style: { preset: 'finance-explainer' } });
  const four = [0, 1, 2, 3].map((i) => styleForTurn(style, i));
  assert.equal(new Set(four.map((s) => s.cta.style)).size, 4); assert.ok(four.every((s) => s.hook_styles.length === 1)); assert.equal(new Set(four.map((s) => s.hook_styles[0])).size, 3);
  const base = 'Write. outro: 2 sentences with a natural subscribe push';
  assert.equal(new Set(four.map((s) => applyDocStyle(base, s).split('\n')[0])).size, 4, 'four different endings reach the AI');
  assert.equal(styleForTurn(style, 1, { fixedCta: true }).cta.style, style.cta.style);
  assert.equal(styleForTurn(resolveStyle({ script_style: { preset: 'speech' } }), 1).cta.style, 'none');
  assert.equal(style.hook_styles.length, 3, 'the style itself is not changed');
});
test('TT6: no style, nothing changes', () => { assert.equal(styleForTurn(null, 3), null); assert.equal(applyDocStyle('abc', styleForTurn(null, 3)), 'abc'); });
