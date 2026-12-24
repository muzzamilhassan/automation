// docs/qa/svc-beta-banner-qa.md — the "private until TikTok's review" notice on the
// public pages follows SVC_TIKTOK_AUDITED (B1–B5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SVC_BETA_BANNER, svcBetaBanner, svcTiktokAudited } from '../studio/lib/svc/svc-legal.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('B1: not audited (unset, empty, off, anything else) → the exact approved sentence', () => {
  for (const v of [undefined, '', 'off', 'OFF', 'yes', 'true', '1']) {
    assert.equal(svcBetaBanner({ SVC_TIKTOK_AUDITED: v }), SVC_BETA_BANNER, String(v));
    assert.equal(svcTiktokAudited({ SVC_TIKTOK_AUDITED: v }), false, String(v));
  }
  assert.equal(svcBetaBanner({}), SVC_BETA_BANNER);
});

test('B2/B5: audited (on, any case, trimmed) → no notice', () => {
  for (const v of ['on', 'ON', ' on ', 'On']) {
    assert.equal(svcBetaBanner({ SVC_TIKTOK_AUDITED: v }), null, v);
    assert.equal(svcTiktokAudited({ SVC_TIKTOK_AUDITED: v }), true, v);
  }
});

test('B1/B2: /welcome and /app/sign-in show the notice only through svcBetaBanner() (settings are read in svc-legal only)', () => {
  for (const p of ['studio/app/welcome/page.js', 'studio/app/app/sign-in/page.js']) {
    const src = read(p);
    assert.match(src, /svcBetaBanner\(\)/, `${p} asks the helper`);
    assert.doesNotMatch(src, /\{SVC_BETA_BANNER\}/, `${p} no longer prints the fixed sentence directly`);
  }
});

test('B3/B4: the creator home keeps its tiktokAudited rule; the Terms text is unchanged', () => {
  assert.match(read('studio/app/app/page.js'), /!me\.tiktokAudited \?/);
  assert.match(read('studio/lib/svc/svc-legal.mjs'), /\$\{SVC_BETA_BANNER\} Until then TikTok also allows only private TikTok accounts/);
});
