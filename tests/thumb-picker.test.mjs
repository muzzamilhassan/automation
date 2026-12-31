// Feedback round 1 (A + G) — thumbnail design picker, the per-channel
// Thumbnails drawer panel, the wizard wiring, and the template drawer's demo
// cards + Full story / Chapters switch. Components use '@/' imports, so they
// are pinned by source scans (String.raw regexes; CRLF-safe via \s).
// Spec + QA: docs/qa/feedback-r1-templates-thumbs-qa.md.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { thumbDemoUrl, canSaveThumbSet, PICKER_MAX } from '../studio/lib/channel-kit-fields.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

describe('pure helpers', () => {
  test('thumbDemoUrl: the real v2 render via the demo route, in the channel accent', () => {
    assert.equal(thumbDemoUrl('blackout', '#E8C15A'), '/api/thumbs/demo?id=v2%2Fblackout&accent=%23E8C15A');
    assert.equal(thumbDemoUrl('blackout'), '/api/thumbs/demo?id=v2%2Fblackout', 'no accent -> design default');
    assert.equal(thumbDemoUrl('blackout', 'red'), '/api/thumbs/demo?id=v2%2Fblackout', 'a non-hex accent is dropped (the route would 400)');
  });

  test('canSaveThumbSet: none (automatic) or 2-5', () => {
    assert.equal(canSaveThumbSet(0), true);
    assert.equal(canSaveThumbSet(1), false);
    for (let n = 2; n <= PICKER_MAX; n++) assert.equal(canSaveThumbSet(n), true, String(n));
    assert.equal(canSaveThumbSet(PICKER_MAX + 1), false);
  });
});

