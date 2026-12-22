// #132 Phase 2 — Facebook caption builder (spec D10; EARS S2-16). QA row 16.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCaption, CAPTION_MAX } from '../lib/social/caption.mjs';

test('S2-16: the title appears once even when the description repeats it', () => {
  const c = buildCaption({ title: 'Why Saving Feels Like Heavy Manual Labor', description: 'Why Saving Feels Like Heavy Manual Labor\n\nFrom our documentary "The First Balance Sheet".\nFollow for daily money rules.\n#personalfinance #moneytips' });
  assert.equal(c.split('Why Saving Feels Like Heavy Manual Labor').length - 1, 1);
  assert.match(c, /^Why Saving Feels Like Heavy Manual Labor\n\nFrom our documentary/);
  assert.match(c, /#personalfinance #moneytips$/);
});

test('S2-16: the stored caption (title + description joined) is handled the same way', () => {
  const c = buildCaption({ title: 'A title', caption: 'A title\n\nA title\n\nBody line.' });
  assert.equal(c, 'A title\n\nBody line.');
});

test('S2-16: YouTube-only lines are removed — links, subscribe calls, #shorts', () => {
  const c = buildCaption({
    title: 'Money rule 7',
    description: [
      'The rule in one line.',
      'Watch the full documentary: https://www.youtube.com/watch?v=abc123',
      'More: youtu.be/xyz',
      'Subscribe for more money rules!',
      '👉 SUBSCRIBE and hit the bell',
      '#shorts #money #Shorts',
      'Keep this line.',
    ].join('\n'),
  });
  assert.doesNotMatch(c, /youtube\.com|youtu\.be/i);
  assert.doesNotMatch(c, /subscribe/i);
  assert.doesNotMatch(c, /#shorts\b/i);
  assert.match(c, /#money/);
  assert.match(c, /The rule in one line\./);
  assert.match(c, /Keep this line\./);
});

test('S2-16: at most 2,000 characters, cut at a line break when one is available', () => {
  assert.equal(CAPTION_MAX, 2000);
  const long = Array.from({ length: 80 }, (_, i) => `Line ${i} ` + 'x'.repeat(40)).join('\n');
  const c = buildCaption({ title: 'T', description: long });
  assert.ok(c.length <= 2000, `length ${c.length}`);
  assert.match(c, /x$/, 'ends on a whole line');
  const oneLine = buildCaption({ title: 'T', description: 'y'.repeat(5000) });
  assert.ok(oneLine.length <= 2000);
});

test('S2-16: empty / missing input → title alone or empty string, never throws', () => {
  assert.equal(buildCaption({ title: 'Only title' }), 'Only title');
  assert.equal(buildCaption({}), '');
  assert.equal(buildCaption(), '');
  assert.equal(buildCaption({ title: null, description: '\n\n  \n' }), '');
});

test('S2-16: blank-line runs collapse to one blank line', () => {
  assert.equal(buildCaption({ title: 'T', description: 'a\n\n\n\nb' }), 'T\n\na\n\nb');
});

// #132 Phase 3 — the Instagram caption (spec owner decision 4; EARS S3-8). QA row 8.
test('S3-8: Instagram caption — title once, and no web links at all (not only YouTube ones)', () => {
  const c = buildCaption({
    title: 'Rule 7',
    description: 'Rule 7\n\nRead the guide: https://example.com/guide\nMore at www.example.org and http://x.y/z today.\nhttps://youtu.be/abc\nBody line.',
  }, { platform: 'instagram' });
  assert.equal(c.split('Rule 7').length - 1, 1);
  assert.doesNotMatch(c, /https?:\/\/|www\./i);
  assert.match(c, /More at and today\.|More at today\./);
  assert.match(c, /Body line\.$/);
  assert.doesNotMatch(c, /Read the guide:/, 'a label left empty by a removed link goes too');
});

test('S3-8: Instagram caption keeps at most 30 hashtags (the first 30)', () => {
  const tags = Array.from({ length: 40 }, (_, i) => `#tag${i + 1}`).join(' ');
  const c = buildCaption({ title: 'T', description: `Body #inline\n${tags}` }, { platform: 'instagram' });
  const found = c.match(/#[\p{L}\p{N}_]+/gu) || [];
  assert.equal(found.length, 30);
  assert.equal(found[0], '#inline');
  assert.ok(!c.includes('#tag30'), 'the 31st hashtag onwards is dropped');
  assert.ok(c.includes('#tag29'));
});

test('S3-8: Instagram caption is at most 2,200 characters, cut at a line break', () => {
  const lines = Array.from({ length: 80 }, (_, i) => `Line ${i} ${'x'.repeat(40)}`).join('\n');
  const c = buildCaption({ title: 'T', description: lines }, { platform: 'instagram' });
  assert.ok(c.length <= 2200 && c.length > 2000, `length ${c.length}`);
  assert.match(c, /x$/);
});

test('S3-8: the Facebook caption is unchanged by the Instagram option (default platform)', () => {
  const input = { title: 'T', description: 'Visit https://example.com\n#a #b' };
  assert.equal(buildCaption(input), buildCaption(input, { platform: 'facebook' }));
  assert.match(buildCaption(input), /https:\/\/example\.com/);
  assert.equal(CAPTION_MAX, 2000);
});
