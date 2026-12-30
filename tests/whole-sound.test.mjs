// DS15: no video with lost sound (docs/superpowers/specs/2026-12-27-dark-speech-template.md)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mixSound, mustBeWhole, soundSeconds } from '../lib/whole-sound.mjs';

const seconds = (n) => Buffer.alloc(Math.round(n * 8000) * 2);
const fake = (lengths) => { const calls = []; const run = async (args) => { calls.push(args); return args.at(-1) === '-' ? seconds(lengths[args[args.indexOf('-i') + 1]] ?? 40) : Buffer.alloc(0); }; return { run, calls }; };
const mix = { cwd: '.', voice: 'v.wav', music: 'm.mp3', voiceAf: 'VOICE', musicAf: 'MUSIC', duck: 'DUCK', limit: 'LIMIT', total: 40 };
test('the seconds of sound are counted from the samples', async () => { assert.equal(await soundSeconds(fake({ a: 22.5 }).run, 'a'), 22.5); });
test('a file with a hole is refused, a whole one passes', async () => {
  await assert.rejects(mustBeWhole(fake({ a: 22.4 }).run, 'a', 39.3), /not whole: 22\.4 of 39\.3/);
  assert.equal(await mustBeWhole(fake({ a: 39.2 }).run, 'a', 39.3), 39.2);
});
test('voice, music and mix are made one after the other and each is measured', async () => {
  const f = fake({}); assert.equal(await mixSound(f.run, mix), 'sound.wav');
  assert.equal(f.calls.filter((c) => c.at(-1) === '-').length, 3); assert.ok(f.calls.every((c) => !c.join(' ').includes('libx264')));
  await assert.rejects(mixSound(fake({ 'sound-voice.wav': 30 }).run, mix), /sound-voice\.wav is not whole/);
  await assert.rejects(mixSound(fake({ 'sound.wav': 36 }).run, mix), /sound\.wav is not whole/);
  const solo = fake({}); await mixSound(solo.run, { ...mix, music: null }); assert.equal(solo.calls.length, 2);
});
test('the looks with music never mix it in the step that writes the picture, and measure the finished file', () => {
  for (const f of ['speech', 'quiet']) { const s = fs.readFileSync(new URL(`../lib/${f}-render.mjs`, import.meta.url), 'utf8'); assert.doesNotMatch(s, /amix|-map', '\[o\]', '-t', total/, f); assert.match(s, /mustBeWhole\(run/, f); }
});
