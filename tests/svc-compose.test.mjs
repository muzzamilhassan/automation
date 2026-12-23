// #132 public service S7 — the composer's rules (studio/lib/svc/svc-compose.mjs)
// and the composer's source (spec D7; EARS SVC-20..SVC-25). TikTok Content
// Sharing Guidelines (2026-11-30) texts are pinned word for word.
// QA: docs/qa/svc-s7-qa.md rows 19–25, 28.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  validateCompose, composeState, consentFor, consentParts, commercialLabel, normalizeChoice, postLabel, TEXT, LINKS, PRIVACY_LABELS,
  SCHEDULE_MIN_MS, SCHEDULE_MAX_MS, CAPTION_MAX,
} from '../studio/lib/svc/svc-compose.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const NOW = new Date('2026-12-24T10:00:00Z');
const INFO = { nickname: 'Nick', avatarUrl: 'https://p16.tiktokcdn.com/a.jpg', privacyOptions: ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'SELF_ONLY'], commentDisabled: false, duetDisabled: false, stitchDisabled: true, maxDurationSec: 60, canPost: true };
const body = (o = {}) => ({ caption: 'Hello #fyp', consent: true, when: 'now', tiktok: { privacyLevel: 'SELF_ONLY', ...(o.tiktok || {}) }, ...Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'tiktok')) });
const v = (o, extra = {}) => validateCompose(body(o), { info: INFO, durationSec: 30, now: NOW, legalVersion: '2026-12-23', ...extra });

test('TikTok\'s sentences, word for word (Content Sharing Guidelines 2026-11-30)', () => {
  assert.equal(TEXT.noneSelected, 'You need to indicate if your content promotes yourself, a third party, or both.');
  assert.equal(TEXT.labelPromotional, "Your photo/video will be labeled as 'Promotional content'");
  assert.equal(TEXT.labelPaidPartnership, "Your photo/video will be labeled as 'Paid partnership'");
  assert.equal(TEXT.brandedPrivate, 'Branded content visibility cannot be set to private.');
  assert.equal(TEXT.consentMusic, "By posting, you agree to TikTok's Music Usage Confirmation");
  assert.equal(TEXT.consentBranded, "By posting, you agree to TikTok's Branded Content Policy and Music Usage Confirmation.");
  assert.equal(TEXT.processing, 'Processing can take a few minutes, and the post may take a while to appear on your profile.');
  assert.equal(LINKS.musicUsage, 'https://www.tiktok.com/legal/page/global/music-usage-confirmation/en');
  assert.equal(LINKS.brandedContentPolicy, 'https://www.tiktok.com/legal/page/global/bc-policy/en');
  assert.equal(PRIVACY_LABELS.SELF_ONLY, 'Only me');
});

test('row 21 (SVC-22): consent line and label follow the commercial choices', () => {
  assert.equal(consentFor({}).text, TEXT.consentMusic);
  assert.equal(consentFor({ commercial: true, yourBrand: true }).text, TEXT.consentMusic);
  assert.equal(consentFor({ commercial: true, brandedContent: true }).text, TEXT.consentBranded);
  assert.equal(consentFor({ commercial: true, yourBrand: true, brandedContent: true }).text, TEXT.consentBranded);
  assert.equal(consentFor({ commercial: false, brandedContent: true }).text, TEXT.consentMusic, 'the toggle off means nothing is disclosed');
  assert.deepEqual(consentFor({ commercial: true, brandedContent: true }).links.map((l) => l.href), [LINKS.brandedContentPolicy, LINKS.musicUsage]);
  assert.equal(commercialLabel({ commercial: true, yourBrand: true }), TEXT.labelPromotional);
  assert.equal(commercialLabel({ commercial: true, brandedContent: true }), TEXT.labelPaidPartnership);
  assert.equal(commercialLabel({ commercial: true, yourBrand: true, brandedContent: true }), TEXT.labelPaidPartnership);
  assert.equal(commercialLabel({ commercial: true }), null);
  assert.equal(commercialLabel({}), null);
});

test('rows 20, 21 (SVC-20..22): defaults — no privacy, interactions off, commercial off; Post blocked until privacy chosen', () => {
  assert.deepEqual(normalizeChoice({}), { privacyLevel: '', allowComment: false, allowDuet: false, allowStitch: false, commercial: false, yourBrand: false, brandedContent: false, isAigc: false });
  const s = composeState({}, INFO, { durationSec: 30 });
  assert.equal(s.canSubmit, false);
  assert.equal(s.blocked, TEXT.choosePrivacy);
  assert.equal(composeState({ privacyLevel: 'SELF_ONLY' }, INFO, { durationSec: 30 }).canSubmit, true);
  assert.equal(composeState({ privacyLevel: 'FOLLOWER_OF_CREATOR' }, INFO, { durationSec: 30 }).canSubmit, false, 'not one of TikTok\'s options');
});

test('row 21 (SVC-22): commercial on with nothing ticked → Post disabled with TikTok\'s hover text; Branded content disables Only me', () => {
  const none = composeState({ privacyLevel: 'PUBLIC_TO_EVERYONE', commercial: true }, INFO);
  assert.deepEqual([none.canSubmit, none.blocked], [false, TEXT.noneSelected]);
  const branded = composeState({ privacyLevel: 'PUBLIC_TO_EVERYONE', commercial: true, brandedContent: true }, INFO);
  assert.equal(branded.canSubmit, true);
  assert.equal(branded.privacyDisabled.SELF_ONLY, TEXT.brandedPrivate);
  assert.equal(branded.consent.text, TEXT.consentBranded);
  const brandedPrivate = composeState({ privacyLevel: 'SELF_ONLY', commercial: true, brandedContent: true }, INFO);
  assert.deepEqual([brandedPrivate.canSubmit, brandedPrivate.blocked], [false, TEXT.brandedPrivate]);
  // ticking "Your brand" only never disables Only me
  assert.deepEqual(composeState({ privacyLevel: 'SELF_ONLY', commercial: true, yourBrand: true }, INFO).privacyDisabled, {});
});

test('rows 22, 23: too long for the account, or TikTok says the creator can\'t post now → Post blocked', () => {
  const long = composeState({ privacyLevel: 'SELF_ONLY' }, INFO, { durationSec: 61 });
  assert.equal(long.canSubmit, false);
  assert.equal(long.tooLong, true);
  assert.match(long.blocked, /61 s long; this TikTok account takes videos up to 60 s/);
  const cant = composeState({ privacyLevel: 'SELF_ONLY' }, { ...INFO, canPost: false });
  assert.deepEqual([cant.canSubmit, cant.blocked], [false, TEXT.cantPost]);
  assert.match(TEXT.cantPost, /Try again later\.$/);
});

test('row 25 (SVC-25): the server refuses every bad choice with a plain reason', () => {
  const reasons = {
    consent_required: v({ consent: false }),
    caption_too_long: v({ caption: 'x'.repeat(CAPTION_MAX + 1) }),
    cannot_post: validateCompose(body(), { info: { ...INFO, canPost: false }, now: NOW }),
    privacy_required: v({ tiktok: { privacyLevel: undefined } }),
    privacy_not_offered: v({ tiktok: { privacyLevel: 'FOLLOWER_OF_CREATOR' } }),
    privacy_not_offered_junk: v({ tiktok: { privacyLevel: 'EVERYONE_PLEASE' } }),
    commercial_none: v({ tiktok: { privacyLevel: 'PUBLIC_TO_EVERYONE', commercial: true } }),
    brand_private: v({ tiktok: { privacyLevel: 'SELF_ONLY', commercial: true, brandedContent: true } }),
    interaction_disabled: v({ tiktok: { privacyLevel: 'SELF_ONLY', allowStitch: true } }),
    too_long: v({}, { durationSec: 90 }),
    bad_time_soon: v({ when: new Date(NOW.getTime() + 5 * 60_000).toISOString() }),
    bad_time_far: v({ when: new Date(NOW.getTime() + SCHEDULE_MAX_MS + 60_000).toISOString() }),
    bad_time_junk: v({ when: 'tomorrow-ish' }),
    bad_request: validateCompose(null, { info: INFO, now: NOW }),
    bad_request_tiktok: validateCompose({ ...body(), tiktok: null }, { info: INFO, now: NOW }),
  };
  for (const [k, r] of Object.entries(reasons)) {
    const want = k.replace(/_(junk|soon|far|tiktok)$/, '');
    assert.equal(r.ok, false, k);
    assert.equal(r.reason, want === 'bad_request' && k === 'bad_request_tiktok' ? 'bad_request' : want, k);
    assert.ok(typeof r.error === 'string' && r.error.length > 10 && !/_/.test(r.error), `${k}: plain English`);
  }
});

test('row 24/25: a valid post → the stored options.tiktok (TikTok\'s required toggles, consent text, legal version); Schedule 10 min – 30 days', () => {
  const r = v({ tiktok: { privacyLevel: 'PUBLIC_TO_EVERYONE', allowComment: true, commercial: true, yourBrand: true, isAigc: true } });
  assert.equal(r.ok, true);
  assert.deepEqual(r.value, {
    caption: 'Hello #fyp', scheduledFor: null,
    tiktok: { privacy_level: 'PUBLIC_TO_EVERYONE', disable_comment: false, disable_duet: true, disable_stitch: true, brand_content_toggle: false, brand_organic_toggle: true, is_aigc: true, consent_text: TEXT.consentMusic, legal_version: '2026-12-23' },
  });
  const at = new Date(NOW.getTime() + SCHEDULE_MIN_MS).toISOString();
  assert.equal(v({ when: at }).value.scheduledFor, at);
  assert.equal(v({ when: new Date(NOW.getTime() + SCHEDULE_MAX_MS).toISOString() }).ok, true);
  // commercial OFF: ticks underneath never leak into the toggles
  assert.deepEqual([v({ tiktok: { privacyLevel: 'SELF_ONLY', yourBrand: true, brandedContent: true } }).value.tiktok.brand_content_toggle, v({ tiktok: { privacyLevel: 'SELF_ONLY', yourBrand: true } }).value.tiktok.brand_organic_toggle], [false, false]);
  // unknown length (an operator archive clip): the publisher re-checks with ffprobe
  assert.equal(v({}, { durationSec: null }).ok, true);
});

test('row 21: the consent sentence renders as TikTok\'s exact text with the policy names linked', () => {
  const m = consentParts(consentFor({}));
  assert.deepEqual(m, [{ text: "By posting, you agree to TikTok's " }, { text: 'Music Usage Confirmation', href: LINKS.musicUsage }]);
  assert.equal(m.map((p) => p.text).join(''), TEXT.consentMusic);
  const b = consentParts(consentFor({ commercial: true, brandedContent: true }));
  assert.equal(b.map((p) => p.text).join(''), TEXT.consentBranded);
  assert.deepEqual(b.filter((p) => p.href).map((p) => p.href), [LINKS.brandedContentPolicy, LINKS.musicUsage]);
});

test('My posts labels are plain words, never a raw class', () => {
  assert.deepEqual(postLabel('published', null), { label: 'Posted', reason: null });
  assert.deepEqual(postLabel('held', 'paused').label, 'On hold');
  assert.match(postLabel('failed', 'too_late').reason, /24 hours/);
  assert.match(postLabel('awaiting_confirm', 'settings_changed').reason, /TikTok settings changed/);
  assert.deepEqual(postLabel('failed', 'some_new_class'), { label: 'Not posted', reason: null });
});

// ------------------------------------------------------------------ the page source
const COMPOSER = 'studio/components/svc/Composer.js';
const OPTIONS = 'studio/components/svc/TikTokOptions.js';

test('row 19 (SVC-20): the composer fetches creator-info on EVERY open (no cache) and shows nickname and avatar', () => {
  const s = src(COMPOSER);
  assert.match(s, /\/api\/svc\/tiktok\/creator-info\?account=/);
  assert.match(s, /cache: 'no-store'/);
  assert.match(s, /info\.nickname/);
  assert.match(s, /info\.avatarUrl/);
  assert.doesNotMatch(s, /localStorage|sessionStorage/, 'nothing remembered between opens');
});

test('rows 19–21: TikTokOptions — dropdown with an empty first option and only TikTok\'s options; interactions unchecked and disabled when TikTok says so; commercial toggle off', () => {
  const s = src(OPTIONS);
  assert.match(s, /<option value="" disabled>/, 'no default choice');
  assert.match(s, /info\.privacyOptions\.map/);
  assert.doesNotMatch(s, /PRIVACY_LEVELS\.map/, 'never TikTok\'s full list — only the creator\'s');
  for (const k of ['commentDisabled', 'duetDisabled', 'stitchDisabled']) assert.match(s, new RegExp(`disabled=\\{info\\.${k}`));
  assert.match(s, /TEXT\.unaudited/);
  assert.match(s, /state\.privacyDisabled/);
  const c = src(COMPOSER);
  assert.match(c, /privacyLevel: ''/);
  assert.match(c, /allowComment: false, allowDuet: false, allowStitch: false, commercial: false, yourBrand: false, brandedContent: false, isAigc: false/);
});

test('rows 21, 24, 28: Post/Schedule disabled with the hover reason; the consent sentence above the button; processing notice after; nothing sent before the press', () => {
  const c = src(COMPOSER);
  assert.match(c, /disabled=\{!state\.canSubmit/);
  assert.match(c, /title=\{state\.blocked/);
  assert.match(c, /consentParts\(state\.consent\)/);
  assert.match(c, /TEXT\.processing/);
  assert.match(c, /method: 'PATCH'/);
  assert.match(c, /consent: true/);
  // the only calls the page makes: read the post, read creator-info, PATCH on press
  const fetches = [...c.matchAll(/fetch\(([^,)]+)/g)].map((m) => m[1].trim());
  assert.ok(fetches.every((f) => /\/api\/svc\//.test(f) || /^url$|^`\/api\/svc/.test(f)), fetches.join(' | '));
  assert.doesNotMatch(c, /tiktokapis\.com/);
});
