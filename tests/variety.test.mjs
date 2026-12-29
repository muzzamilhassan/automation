import test from 'node:test';
import assert from 'node:assert/strict';
import { titleShape, openingShape, endingShape, compareVideo, repeatedLines } from '../lib/variety.mjs';

const v = (title, text) => ({ title, text });
const same = Array.from({ length: 6 }, (_, i) => v(`How Habit ${i} Works`, `Before sunrise number${i} wakes. Then a${i} b${i} c${i} d${i} happens. Subscribe.`));

test('shapes', () => {
  assert.equal(titleShape('How Silent Habits Grow Wealth | Money Rules'), 'how …');
  assert.equal(titleShape('The Silent Rules That Keep Wealth Invisible'), 'the hidden/silent …');
  assert.equal(titleShape('The Six Silent Rules'), 'the hidden/silent …');
  assert.equal(titleShape('Buffett and the Dying Mill'), 'other');
  assert.equal(openingShape('Before dawn, the servers hum.'), 'time of day');
  assert.equal(openingShape('In 1962, Warren Buffett began'), 'in a year');
  assert.equal(endingShape('That is all. Hit subscribe now.'), 'asks to subscribe');
});
test('a video like the last ones is reported', () => assert.deepEqual(compareVideo(same[0], same.slice(1)).map((x) => x.sign), ['title', 'opening', 'ending']));
test('a different video is not', () => assert.deepEqual(compareVideo(v('Buffett and the Dying Mill', 'Warren bought a mill. It lost money for years.'), same), []));
test('copied wording is named', () => {
  const t = 'the mill lost money for twenty years and he kept it open because he liked the people there';
  assert.match(compareVideo(v('A', t), [v('B', t), v('C', 'x y z'), v('D', 'p q r')]).map((x) => x.pattern).join(), /100% the same as "B"/);
});
test('with fewer than three older videos nothing is claimed', () => assert.deepEqual(compareVideo(same[0], same.slice(1, 3)), []));
test('repeated description lines', () => assert.equal(repeatedLines(Array(4).fill('Follow for daily money rules.\nhi'))[0].count, 4));
