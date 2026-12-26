import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { refusal } from '../scripts/upload-again.mjs';

const ok = { meta: { title: 'Who Pays?', description: 'd', replaces: 'aaaaaaaaaaa' }, old: null, titles: ['Something else'], longUploads: 'allowed', seconds: 966 };

test('uploads only a video that is really gone, once, and that YouTube will keep', () => {
  assert.equal(refusal(ok), null);
  assert.match(refusal({ ...ok, old: { id: 'aaaaaaaaaaa' } }), /still on YouTube/);
  assert.match(refusal({ ...ok, titles: ['who pays'] }), /already has/);
  assert.match(refusal({ ...ok, titles: ['Who Pays? | AI & future tech'] }), /already has/);
  assert.match(refusal({ ...ok, longUploads: 'eligible' }), /not verified/);
  assert.equal(refusal({ ...ok, longUploads: 'eligible', seconds: 400 }), null);
  assert.match(refusal({ ...ok, seconds: NaN }), /length/);
  assert.match(refusal({ ...ok, meta: { ...ok.meta, title: 'x'.repeat(101) } }), /too long/);
  assert.match(refusal({ ...ok, meta: { ...ok.meta, replaces: '' } }), /replaces/);
});

test('by hand only, looks unless told to apply, private until processed', () => {
  const y = fs.readFileSync(new URL('../.github/workflows/upload-again.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(y, /schedule:|push:/);
  assert.match(y, /apply: \{[^}]*default: false/);
  const s = fs.readFileSync(new URL('../scripts/upload-again.mjs', import.meta.url), 'utf8');
  assert.ok(s.indexOf("privacyStatus: 'private'") < s.indexOf("!== 'processed'") && s.indexOf("!== 'processed'") < s.indexOf("privacyStatus: 'public'"));
});
