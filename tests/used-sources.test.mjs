import test from 'node:test';
import assert from 'node:assert/strict';
import { usedSources } from '../lib/used-sources.mjs';
import { aboutOnly, fallbackQueries, subjectWords } from '../lib/fact-pack.mjs';
import { speechLongTheme } from '../lib/speech-short.mjs';

const wiki = (t) => ({ url: `https://en.wikipedia.org/wiki/${t.replace(/ /g, '_')}`, title: `${t} — Wikipedia` });
test('the real case of 30 Dec 2026: none of the three unrelated pages is listed', () => {
  const s = [wiki('Labour Day'), wiki('Time-of-check to time-of-use'), wiki('Coordinated Universal Time'), wiki('Interview with the Vampire (TV series)')];
  assert.deepEqual(usedSources(s, [{ claim: 'Each day contains 24 hours and each hour contains 60 minutes.', sourceIdx: 2, verification: 'verified' }]), []);
});
test('a page the script really speaks about is listed, an unused or unverified one is not', () => {
  const s = [wiki('Stoicism'), wiki('Marcus Aurelius'), wiki('Self-control')];
  const c = [{ claim: 'Marcus Aurelius was born in 121.', sourceIdx: 1, verification: 'verified' }, { claim: 'Stoicism helps.', sourceIdx: 0, verification: 'flagged' }];
  assert.deepEqual(usedSources(s, c).map((x) => x.title), ['Marcus Aurelius — Wikipedia']);
  assert.deepEqual(usedSources(undefined, undefined), []);
});
test('the instruction to the speaker never becomes the subject of the fact search', () => {
  for (let d = 0; d < 28; d++) {
    const t = speechLongTheme(d);
    assert.ok(t.length > aboutOnly(t).length);
    for (const w of ['speak', 'living', 'tonight']) { assert.ok(!subjectWords(t).includes(w), `${t}: ${w}`); assert.ok(!fallbackQueries(t).join(' ').includes(w)); }
  }
  assert.equal(aboutOnly('Money habits of old families'), 'Money habits of old families');
});
