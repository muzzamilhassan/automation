// The rules that keep a viewer until the end, checked on every finished script. Spec: docs/superpowers/specs/2027-01-01-january-scripts.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { QUIET_BANK } from '../lib/quiet-bank.mjs';
import { COMPASS_LONG_BANK } from '../lib/compass-long-bank.mjs';
import { PAGE_LONG_BANK } from '../lib/page-long-bank.mjs';
import { SIMPLE_LONG_BANK } from '../channels/yt-bot/scripts/long.mjs';
import { COMPASS_SHORTS } from '../lib/compass-short-bank.mjs';
import { PAGE_SHORTS } from '../lib/page-short-bank.mjs';

const textOf = (x) => (typeof x === 'string' ? x : x?.text ?? (x?.says || []).join(' '));
const asks = (t) => (textOf(t).match(/\?/g) || []).length;
const LONG = [...QUIET_BANK, ...COMPASS_LONG_BANK, ...PAGE_LONG_BANK, ...SIMPLE_LONG_BANK];

test('JS3: every finished long script asks early, asks again and again, and ends with a question to the viewer', () => {
  for (const s of LONG) {
    assert.ok(asks(s.title) + asks(s.intro) + asks(s.chapters[0]) > 0, `${s.title}: no question at the start`);
    assert.ok(asks(s.outro) > 0, `${s.title}: no question in the last part`);
    const all = asks(s.intro) + asks(s.outro) + s.chapters.reduce((n, c) => n + asks(c), 0); assert.ok(all >= 4, `${s.title}: only ${all} questions`);
  }
});
test('JS4: the Shorts of Investor\'s Compass and Money Rulebook end with a question', () => {
  for (const s of [...COMPASS_SHORTS, ...PAGE_SHORTS]) assert.match(s.says.at(-1), /\?$/, s.title);
});
test('JS5: no finished title is used twice in one channel', () => {
  for (const bank of [QUIET_BANK, COMPASS_LONG_BANK, PAGE_LONG_BANK, SIMPLE_LONG_BANK, COMPASS_SHORTS, PAGE_SHORTS]) assert.equal(new Set(bank.map((s) => s.title.toLowerCase())).size, bank.length);
});
