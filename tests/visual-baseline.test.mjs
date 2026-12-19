// M0 visual baseline — pure helpers (spec 2026-12-19-visual-storytelling-m0-baseline.md, B1–B3, B7).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseSrt, parseShowinfoTimes, parseSceneScores, cutsFromScores, parseFreezes, shotsFromCuts, narrationFor,
  pickSample, phash, hamming, findRepeats, shotStats, hashBoundaries, mergeCuts,
} from '../lib/visual-baseline.mjs';

test('B1 parseSrt reads cues with millisecond times and joins wrapped lines', () => {
  const srt = '1\r\n00:00:00,000 --> 00:00:02,500\r\nYour phone has\r\nno internet.\r\n\r\n2\n00:00:02,600 --> 00:00:04,000\nAirplane mode is on.\n';
  assert.deepEqual(parseSrt(srt), [
    { startMs: 0, endMs: 2500, text: 'Your phone has no internet.' },
    { startMs: 2600, endMs: 4000, text: 'Airplane mode is on.' },
  ]);
});

test('B1 parseShowinfoTimes pulls pts_time values from ffmpeg showinfo lines', () => {
  const log = '[Parsed_showinfo_2 @ 0x1] n:   0 pts:  12345 pts_time:4.115   duration:1\n' +
    '[Parsed_showinfo_2 @ 0x1] n:   1 pts:  22000 pts_time:7.3 duration:1\nother line pts_time:9 not showinfo\n';
  assert.deepEqual(parseShowinfoTimes(log), [4.115, 7.3]);
});

test('B1 parseSceneScores reads ffmpeg metadata=print output (pts_time + lavfi.scene_score)', () => {
  const txt = 'frame:0    pts:0       pts_time:0\nlavfi.scene_score=0.000000\nframe:1    pts:1       pts_time:0.1\nlavfi.scene_score=0.082000\n';
  assert.deepEqual(parseSceneScores(txt), [[0, 0], [0.1, 0.082]]);
});

test('B1 cutsFromScores finds white-on-white deck cuts (low absolute scores) and ignores noise', () => {
  // 10 fps, near-zero background, two cuts scoring 0.05 and 0.09, plus tiny jitter
  const s = Array.from({ length: 300 }, (_, k) => [k / 10, k % 7 === 0 ? 0.004 : 0.0005]);
  s[100][1] = 0.05; s[101][1] = 0.02; s[220][1] = 0.09;
  assert.deepEqual(cutsFromScores(s), [10, 22]);
});

test('B1 cutsFromScores on footage: a hard cut stands out from steady camera motion; motion alone is no cut', () => {
  const s = Array.from({ length: 300 }, (_, k) => [k / 10, 0.04 + 0.01 * Math.sin(k)]); // panning shot
  s[150][1] = 0.45;
  assert.deepEqual(cutsFromScores(s), [15]);
});

// 2 fps frames: picture A for 10 s, a 2 s fade (half the bits changed), picture B for 10 s
const A = '0000000000000000'; const HALF = '00000000ffff0000'; const B = 'ffffffff00000000';
const fadeFrames = [...Array.from({ length: 20 }, (_, k) => ({ t: k / 2, hash: A })),
  ...Array.from({ length: 4 }, (_, k) => ({ t: 10 + k / 2, hash: HALF })),
  ...Array.from({ length: 20 }, (_, k) => ({ t: 12 + k / 2, hash: B }))];

test('B1 hashBoundaries finds a slow fade that has no single-frame score peak', () => {
  const b = hashBoundaries(fadeFrames, { threshold: 26, holdS: 1.5 });
  assert.equal(b.length, 1);
  assert.ok(b[0] >= 11.5 && b[0] <= 12.5, `boundary at ${b[0]}`);
});

test('B1 hashBoundaries ignores a brief flash and small within-shot changes', () => {
  const frames = Array.from({ length: 40 }, (_, k) => ({ t: k / 2, hash: k === 10 ? B : (k % 3 ? A : '000000000000ffff') }));
  assert.deepEqual(hashBoundaries(frames, { threshold: 26, holdS: 1.5 }), []);
});

test('B1 mergeCuts keeps every score cut and adds hash boundaries only where no score cut is near', () => {
  assert.deepEqual(mergeCuts([10, 30], [10.8, 20, 31.5], { gapS: 2 }), [10, 20, 30]);
});

test('B3 parseFreezes pairs freeze_start with freeze_duration, including an open freeze at the end', () => {
  const log = '[freezedetect @ 0x] lavfi.freezedetect.freeze_start: 10.5\n' +
    '[freezedetect @ 0x] lavfi.freezedetect.freeze_duration: 4.25\n' +
    '[freezedetect @ 0x] lavfi.freezedetect.freeze_end: 14.75\n' +
    '[freezedetect @ 0x] lavfi.freezedetect.freeze_start: 50\n';
  assert.deepEqual(parseFreezes(log, 56), [{ start: 10.5, dur: 4.25 }, { start: 50, dur: 6 }]);
});

test('B1 shotsFromCuts merges cuts closer than the minimum and covers the whole video', () => {
  const shots = shotsFromCuts([0.2, 3, 3.4, 9, 20], 25, { minShotS: 0.8 });
  assert.deepEqual(shots.map((s) => [s.start, s.end]), [[0, 3], [3, 9], [9, 20], [20, 25]]);
  assert.deepEqual(shots.map((s) => s.i), [0, 1, 2, 3]);
});

test('B1 shotsFromCuts with no cuts gives one shot', () => {
  assert.deepEqual(shotsFromCuts([], 12).map((s) => [s.start, s.end]), [[0, 12]]);
});

test('B1 narrationFor keeps cues that are mostly inside the shot, in order', () => {
  const cues = [
    { startMs: 0, endMs: 2000, text: 'one' },
    { startMs: 2000, endMs: 4000, text: 'two' },
    { startMs: 4000, endMs: 6000, text: 'three' },
  ];
  // shot 1.8–4.3 s: 'one' only overlaps 0.2 s (10%), 'two' fully, 'three' 0.3 s (15%)
  assert.equal(narrationFor({ start: 1.8, end: 4.3 }, cues), 'two');
  // a short shot inside one long cue still gets that cue
  assert.equal(narrationFor({ start: 4.5, end: 5.0 }, cues), 'three');
});

test('B2 pickSample takes every hook shot (capped) plus later shots, deterministically', () => {
  const shots = Array.from({ length: 40 }, (_, i) => ({ i, start: i * 3, end: i * 3 + 3 }));
  const a = pickSample(shots, { seed: 'yt-bot-1', hookS: 30, hookCap: 8, later: 6 });
  const b = pickSample(shots, { seed: 'yt-bot-1', hookS: 30, hookCap: 8, later: 6 });
  assert.deepEqual(a, b);
  const hook = a.filter((s) => s.hook);
  assert.equal(hook.length, 8); // 10 shots start before 30 s, capped at 8
  assert.deepEqual(hook.map((s) => s.i), [0, 1, 2, 3, 4, 5, 6, 7]);
  const later = a.filter((s) => !s.hook);
  assert.equal(later.length, 6);
  assert.ok(later.every((s) => s.start >= 30));
  assert.deepEqual(later.map((s) => s.i), [...later.map((s) => s.i)].sort((x, y) => x - y));
  const c = pickSample(shots, { seed: 'other', hookS: 30, hookCap: 8, later: 6 });
  assert.notDeepEqual(c.filter((s) => !s.hook).map((s) => s.i), later.map((s) => s.i));
});

test('B2 pickSample skips very short later shots when longer ones exist', () => {
  const shots = [{ i: 0, start: 0, end: 31 }, ...Array.from({ length: 20 }, (_, k) => ({ i: k + 1, start: 31 + k * 2, end: 31 + k * 2 + (k % 2 ? 2 : 0.4) }))];
  const later = pickSample(shots, { seed: 's', later: 6 }).filter((s) => !s.hook);
  assert.ok(later.every((s) => s.end - s.start >= 1));
});

// synthetic 32×32 grayscale images
const img = (f) => Uint8Array.from({ length: 1024 }, (_, k) => f(k % 32, Math.floor(k / 32)));
const gradient = img((x, y) => Math.round((x * 4 + y * 3) % 256));
const stripes = img((x) => (Math.floor(x / 4) % 2 ? 230 : 20));
const blob = img((x, y) => ((x - 10) ** 2 + (y - 20) ** 2 < 60 ? 240 : 30));

test('B7 phash is a stable 16-hex-digit hash', () => {
  const h = phash(gradient);
  assert.match(h, /^[0-9a-f]{16}$/);
  assert.equal(h, phash(gradient));
});

// a structured picture (sky band, a disc, a box) — closer to a real frame than a pure gradient
const scene = img((x, y) => { let v = 60 + y * 2; if ((x - 9) ** 2 + (y - 12) ** 2 < 36) v = 220; if (x > 18 && x < 28 && y > 16 && y < 28) v = 150; if (y < 5) v = 20 + x * 5; return v; });

test('B7 phash: a brightened, re-encoded (noisy) or 1-px shifted copy stays within the repeat distance', () => {
  const brighter = Uint8Array.from(scene, (v) => Math.min(255, v + 15));
  let s = 11; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const noisy = Uint8Array.from(scene, (v) => Math.max(0, Math.min(255, v + Math.round((rnd() - 0.5) * 8))));
  const shifted = img((x, y) => scene[y * 32 + Math.min(31, x + 1)]);
  assert.ok(hamming(phash(scene), phash(brighter)) <= 2);
  assert.ok(hamming(phash(scene), phash(noisy)) <= 4);
  assert.ok(hamming(phash(scene), phash(shifted)) <= 8);
});

test('B7 phash: different pictures are far apart', () => {
  assert.ok(hamming(phash(scene), phash(stripes)) > 16);
  assert.ok(hamming(phash(stripes), phash(blob)) > 16);
  assert.ok(hamming(phash(gradient), phash(stripes)) > 16);
});

test('B7 hamming counts differing bits', () => {
  assert.equal(hamming('0000000000000000', '000000000000000f'), 4);
  assert.equal(hamming('ffffffffffffffff', '0000000000000000'), 64);
});

test('B3 findRepeats reports non-adjacent near-duplicates within and across videos', () => {
  const items = [
    { video: 'a', i: 0, hash: '0000000000000000' },
    { video: 'a', i: 1, hash: '0000000000000001' }, // adjacent to 0: not a repeat (a shot continuing)
    { video: 'a', i: 5, hash: '0000000000000003' }, // non-adjacent to 0 → repeat
    { video: 'b', i: 0, hash: '0000000000000007' }, // other video → cross repeat
    { video: 'b', i: 9, hash: 'ffffffffffffffff' },
  ];
  const r = findRepeats(items, { maxDist: 8 });
  const key = (p) => `${p.a.video}${p.a.i}-${p.b.video}${p.b.i}`;
  assert.ok(r.within.map(key).includes('a0-a5'));
  assert.ok(!r.within.map(key).includes('a0-a1'));
  assert.ok(r.across.map(key).includes('a0-b0'));
  assert.ok(!r.across.some((p) => p.b.i === 9 || p.a.i === 9));
});

test('B3 findRepeats ignores flat frames (blank or single-colour) which hash alike', () => {
  const items = [
    { video: 'a', i: 0, hash: '0000000000000000', flat: true },
    { video: 'a', i: 4, hash: '0000000000000000', flat: true },
  ];
  assert.equal(findRepeats(items).within.length, 0);
});

test('B3 shotStats gives count, median length and static seconds', () => {
  const s = shotStats([{ start: 0, end: 2 }, { start: 2, end: 6 }, { start: 6, end: 16 }], [{ start: 6, dur: 5 }, { start: 12, dur: 4 }], 16);
  assert.equal(s.shots, 3);
  assert.equal(s.medianShotS, 4);
  assert.equal(s.staticS, 9);
  assert.equal(s.staticShare, 0.5625);
  assert.equal(s.longestStaticS, 5);
});
