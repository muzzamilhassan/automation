// #132 public service S7 — the TikTok composer's rules, in ONE pure module
// shared by the page (what to enable, which sentence to show) and the PATCH
// route (re-validation, SVC-25). No I/O, no imports: safe in the browser.
//
// TikTok Content Sharing Guidelines (developers.tiktok.com/doc/content-sharing-guidelines,
// last updated 2026-11-30) and the Direct Post reference (…/content-posting-api-reference-direct-post,
// 2026-12-22). Every sentence below is TikTok's own wording where TikTok gives one.
//
// Body the composer sends (PATCH /api/svc/posts/[id]):
//   { caption, consent:true, when:'now'|ISO,
//     tiktok:{ privacyLevel, allowComment, allowDuet, allowStitch,
//              commercial, yourBrand, brandedContent, isAigc } }
// What is stored (spec data model, options.tiktok — S6's adapter reads it):
//   { privacy_level, disable_comment, disable_duet, disable_stitch,
//     brand_content_toggle, brand_organic_toggle, is_aigc, consent_text, legal_version }

export const CAPTION_MAX = 2200; // UTF-16 units = JS string length (Direct Post title)
export const SCHEDULE_MIN_MS = 10 * 60_000;
export const SCHEDULE_MAX_MS = 30 * 86_400_000;
// the page asks for ≥ 10 min; the server allows a little for the time the request takes
export const SCHEDULE_GRACE_MS = 2 * 60_000;
export const PRIVACY_LEVELS = Object.freeze(['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'FOLLOWER_OF_CREATOR', 'SELF_ONLY']);
export const PRIVACY_LABELS = Object.freeze({
  PUBLIC_TO_EVERYONE: 'Everyone',
  MUTUAL_FOLLOW_FRIENDS: 'Friends',
  FOLLOWER_OF_CREATOR: 'Followers',
  SELF_ONLY: 'Only me',
});

export const LINKS = Object.freeze({
  musicUsage: 'https://www.tiktok.com/legal/page/global/music-usage-confirmation/en',
  brandedContentPolicy: 'https://www.tiktok.com/legal/page/global/bc-policy/en',
});

export const TEXT = Object.freeze({
  commercialToggle: 'Disclose commercial content',
  commercialHelp: 'Turn this on if this video promotes yourself, a brand, a product or a service.',
  yourBrand: 'Your brand',
  yourBrandHelp: 'You are promoting yourself or your own business.',
  brandedContent: 'Branded content',
  brandedContentHelp: 'You are promoting another brand or a third party.',
  labelPromotional: "Your photo/video will be labeled as 'Promotional content'",
  labelPaidPartnership: "Your photo/video will be labeled as 'Paid partnership'",
  noneSelected: 'You need to indicate if your content promotes yourself, a third party, or both.',
  brandedPrivate: 'Branded content visibility cannot be set to private.',
  consentMusic: "By posting, you agree to TikTok's Music Usage Confirmation",
  consentBranded: "By posting, you agree to TikTok's Branded Content Policy and Music Usage Confirmation.",
  processing: 'Processing can take a few minutes, and the post may take a while to appear on your profile.',
  unaudited: 'Until TikTok finishes reviewing Quarry Studio, TikTok lets us post only videos that just you can see ("Only me"), and only to private TikTok accounts.',
  cantPost: 'TikTok says this account can\'t post right now. Try again later.',
  choosePrivacy: 'Choose who can see this video.',
  aigc: 'This video is AI-generated',
  aigcHelp: 'TikTok adds the label "Creator labeled as AI-generated".',
  goesOut: 'It goes out within about 20 minutes.',
});

/** D7.4: the consent line above the Post button, and its links. */
export function consentFor({ commercial = false, brandedContent = false } = {}) {
  const branded = commercial === true && brandedContent === true;
  return branded
    ? { text: TEXT.consentBranded, links: [{ label: 'Branded Content Policy', href: LINKS.brandedContentPolicy }, { label: 'Music Usage Confirmation', href: LINKS.musicUsage }] }
    : { text: TEXT.consentMusic, links: [{ label: 'Music Usage Confirmation', href: LINKS.musicUsage }] };
}

/**
 * The consent sentence cut into plain text and links, so the page shows
 * TikTok's exact sentence with the policy names linked. → [{text}|{text, href}]
 */
export function consentParts(consent) {
  const parts = [];
  let rest = String(consent.text);
  for (const l of consent.links) {
    const i = rest.indexOf(l.label);
    if (i < 0) continue;
    if (i > 0) parts.push({ text: rest.slice(0, i) });
    parts.push({ text: l.label, href: l.href });
    rest = rest.slice(i + l.label.length);
  }
  if (rest) parts.push({ text: rest });
  return parts;
}

/** D7.3: the label sentence for the commercial choices (null when none applies). */
export function commercialLabel({ commercial = false, yourBrand = false, brandedContent = false } = {}) {
  if (commercial !== true) return null;
  if (brandedContent === true) return TEXT.labelPaidPartnership; // branded alone, or both
  if (yourBrand === true) return TEXT.labelPromotional;
  return null;
}

const bool = (v) => v === true;
const strOr = (v, d = '') => (typeof v === 'string' ? v : d);

/** The composer's choices with every missing value at TikTok's required default. */
export function normalizeChoice(t = {}) {
  const o = t && typeof t === 'object' && !Array.isArray(t) ? t : {};
  const commercial = bool(o.commercial);
  return {
    privacyLevel: PRIVACY_LEVELS.includes(o.privacyLevel) ? o.privacyLevel : '',
    allowComment: bool(o.allowComment),
    allowDuet: bool(o.allowDuet),
    allowStitch: bool(o.allowStitch),
    commercial,
    yourBrand: commercial && bool(o.yourBrand),
    brandedContent: commercial && bool(o.brandedContent),
    isAigc: bool(o.isAigc),
  };
}

/** What creator_info allows (the S6 creator-info answer), normalised. */
export function normalizeInfo(info = {}) {
  const i = info && typeof info === 'object' ? info : {};
  return {
    privacyOptions: Array.isArray(i.privacyOptions) ? i.privacyOptions.filter((p) => PRIVACY_LEVELS.includes(p)) : [],
    commentDisabled: i.commentDisabled === true,
    duetDisabled: i.duetDisabled === true,
    stitchDisabled: i.stitchDisabled === true,
    maxDurationSec: Number(i.maxDurationSec) > 0 ? Number(i.maxDurationSec) : 0,
    canPost: i.canPost === true,
  };
}

/**
 * The page's view of one moment: which privacy options are disabled (and
 * why), and whether Post may be pressed (and why not — the hover text).
 */
export function composeState(choice, info, { durationSec = null, caption = '' } = {}) {
  const c = normalizeChoice(choice);
  const i = normalizeInfo(info);
  const privacyDisabled = {};
  if (c.brandedContent) privacyDisabled.SELF_ONLY = TEXT.brandedPrivate;
  const tooLong = Number(durationSec) > 0 && i.maxDurationSec > 0 && Number(durationSec) > i.maxDurationSec;
  let blocked = null;
  if (!i.canPost) blocked = TEXT.cantPost;
  else if (tooLong) blocked = `This video is ${Math.round(Number(durationSec))} s long; this TikTok account takes videos up to ${i.maxDurationSec} s.`;
  else if (c.commercial && !c.yourBrand && !c.brandedContent) blocked = TEXT.noneSelected;
  else if (!c.privacyLevel || !i.privacyOptions.includes(c.privacyLevel)) blocked = TEXT.choosePrivacy;
  else if (c.brandedContent && c.privacyLevel === 'SELF_ONLY') blocked = TEXT.brandedPrivate;
  else if (String(caption ?? '').length > CAPTION_MAX) blocked = `The caption is longer than ${CAPTION_MAX} characters.`;
  return { canSubmit: !blocked, blocked, tooLong, privacyDisabled, label: commercialLabel(c), consent: consentFor(c) };
}

const REASON_TEXT = Object.freeze({
  bad_request: 'Send the post details as JSON.',
  consent_required: 'Confirm the consent line before posting.',
  caption_too_long: `The caption can be at most ${CAPTION_MAX} characters.`,
  cannot_post: TEXT.cantPost,
  privacy_required: TEXT.choosePrivacy,
  privacy_not_offered: 'TikTok doesn\'t offer that privacy setting for this account any more. Choose again.',
  commercial_none: TEXT.noneSelected,
  brand_private: TEXT.brandedPrivate,
  interaction_disabled: 'This TikTok account has comments, Duet or Stitch turned off in the TikTok app, so that box can\'t be ticked.',
  too_long: 'This video is longer than this TikTok account allows.',
  bad_time: 'Pick a time between 10 minutes and 30 days from now.',
});
const refuse = (reason) => ({ ok: false, reason, error: REASON_TEXT[reason] || 'That post can\'t be saved.' });

/**
 * SVC-25: re-validate everything the composer sent, against a FRESH
 * creator_info. → { ok:true, value:{ caption, tiktok, scheduledFor } } or
 * { ok:false, reason, error } (the route's 422).
 */
export function validateCompose(body, { info, durationSec = null, now = new Date(), legalVersion = '' } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return refuse('bad_request');
  if (body.consent !== true) return refuse('consent_required');
  const caption = strOr(body.caption, '');
  if (body.caption != null && typeof body.caption !== 'string') return refuse('bad_request');
  if (caption.length > CAPTION_MAX) return refuse('caption_too_long');
  if (!body.tiktok || typeof body.tiktok !== 'object' || Array.isArray(body.tiktok)) return refuse('bad_request');
  const i = normalizeInfo(info);
  if (!i.canPost) return refuse('cannot_post');
  const raw = body.tiktok;
  const c = normalizeChoice(raw);
  if (!c.privacyLevel) return refuse(raw.privacyLevel ? 'privacy_not_offered' : 'privacy_required');
  if (!i.privacyOptions.includes(c.privacyLevel)) return refuse('privacy_not_offered');
  if (c.commercial && !c.yourBrand && !c.brandedContent) return refuse('commercial_none');
  if (c.brandedContent && c.privacyLevel === 'SELF_ONLY') return refuse('brand_private');
  if ((c.allowComment && i.commentDisabled) || (c.allowDuet && i.duetDisabled) || (c.allowStitch && i.stitchDisabled)) return refuse('interaction_disabled');
  if (Number(durationSec) > 0 && i.maxDurationSec > 0 && Number(durationSec) > i.maxDurationSec) return refuse('too_long');
  let scheduledFor = null;
  if (body.when !== 'now') {
    if (typeof body.when !== 'string') return refuse('bad_time');
    const t = new Date(body.when);
    const ms = t.getTime();
    const n = new Date(now).getTime();
    if (Number.isNaN(ms) || ms < n + SCHEDULE_MIN_MS - SCHEDULE_GRACE_MS || ms > n + SCHEDULE_MAX_MS) return refuse('bad_time');
    scheduledFor = t.toISOString();
  }
  const consent = consentFor(c);
  return {
    ok: true,
    value: {
      caption,
      scheduledFor,
      tiktok: {
        privacy_level: c.privacyLevel,
        disable_comment: !c.allowComment,
        disable_duet: !c.allowDuet,
        disable_stitch: !c.allowStitch,
        brand_content_toggle: c.brandedContent,
        brand_organic_toggle: c.yourBrand,
        is_aigc: c.isAigc,
        consent_text: consent.text,
        legal_version: String(legalVersion || ''),
      },
    },
  };
}

// ---------------------------------------------------------------------------
// "My posts" — a status in plain words (never a raw error class)
// ---------------------------------------------------------------------------
const STATUS_LABEL = Object.freeze({
  draft: 'Draft — not sent',
  queued: 'Waiting to post',
  awaiting_confirm: 'Needs your confirmation',
  uploading: 'Sending to TikTok',
  processing: 'TikTok is processing it',
  scheduled: 'Scheduled',
  published: 'Posted',
  held: 'On hold',
  failed: 'Not posted',
  cancelled: 'Cancelled',
});
const REASON_LABEL = Object.freeze({
  paused: 'Posting is paused for everyone right now. It goes out when posting is back on.',
  creator_suspended: 'Your account is suspended.',
  auth: 'TikTok needs reconnecting. Open Accounts and connect TikTok again.',
  account_disconnected: 'The TikTok account was disconnected.',
  daily_limit: 'This TikTok account reached today\'s limit. It goes out after midnight (UTC).',
  quota: 'TikTok\'s daily limit for this account was reached. It is tried again tomorrow.',
  too_late: 'Not posted within 24 hours of the chosen time.',
  not_confirmed: 'Not confirmed within 7 days, so it was cancelled.',
  settings_changed: 'TikTok settings changed — open and confirm again.',
  consent_required: 'Open the post and confirm it.',
  cancelled_by_user: 'You cancelled it.',
  media_deleted: 'The video was deleted.',
  unaudited_private_only: "TikTok only allows private accounts until our app's audit is done.",
  terminal_media: 'TikTok could not take this video file.',
  account_blocked: 'TikTok has blocked posting on this account.',
});

export function postLabel(status, errorClass = null) {
  const label = STATUS_LABEL[status] || 'Unknown';
  const reason = (['published'].includes(status) ? null : REASON_LABEL[errorClass]) || null;
  return { label, reason };
}

/** Rows the creator can still open in the composer. */
export const COMPOSABLE = Object.freeze(['draft', 'awaiting_confirm']);
/** Rows the creator can still cancel (DELETE /api/svc/posts/[id]), before TikTok has the video. */
export const CANCELLABLE = Object.freeze(['draft', 'queued', 'awaiting_confirm']);
