// Public service slice S2 (#132) — the public site TikTok's reviewers read:
// /welcome, /privacy, /terms, /data-deletion, /data-deletion/status/[code].
// Spec: docs/superpowers/specs/2026-12-23-quarry-studio-public-service-design.md
// (D13, N4, N7, SVC-38). QA: docs/qa/svc-s2-qa.md.
//
// Behavioral: the content module studio/lib/svc/svc-legal.mjs (pure, no '@/'
// imports). Source pins for the pages/components (JSX can't load in plain
// node); comment-stripped and CRLF-safe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STUDIO = path.join(ROOT, 'studio');
const legal = await import(pathToFileURL(path.join(STUDIO, 'lib/svc/svc-legal.mjs')).href);
const {
  SVC_LEGAL_VERSION,
  SVC_SITE_URL,
  SVC_BETA_BANNER,
  PUBLIC_SITE_LINKS,
  legalOperator,
  privacySections,
  termsSections,
  deletionSections,
  splitLinks,
  normalizeDeletionCode,
  SVC_SUPPORT_EMAIL_DEFAULT,
  supportEmailFrom,
} = legal;

const code = (src) =>
  src
    .replace(/\r\n/g, '\n')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
const read = (rel) => fs.readFileSync(path.join(STUDIO, rel), 'utf8');

const PAGES = {
  welcome: 'app/welcome/page.js',
  privacy: 'app/privacy/page.js',
  terms: 'app/terms/page.js',
  deletion: 'app/data-deletion/page.js',
  status: 'app/data-deletion/status/[code]/page.js',
};
const S2_FILES = [
  ...Object.values(PAGES),
  'lib/svc/svc-legal.mjs',
  'components/svc/PublicFooter.js',
  'components/svc/PublicPage.js',
];

// Every word of every section, flattened, for content checks.
const textOf = (sections) =>
  sections
    .flatMap((s) => [s.title, ...s.body.flatMap((b) => (typeof b === 'string' ? [b] : b.list))])
    .join('\n');

const ENV_SET = {
  SVC_SUPPORT_EMAIL: 'quarry.support@example.com',
  SVC_OPERATOR_EMAIL: 'owner-signin@example.com',
  MASTER_KEY: 'super-secret-master-key-value',
  YOUTUBE_CLIENT_SECRET: 'yt-secret-value',
};

/* ------------------------------ operator (N4) ----------------------------- */

test('N4: the operator is the owner as an individual, named on the legal pages', () => {
  const op = legalOperator({});
  assert.equal(op.name, 'Muzzamil Hassan');
  assert.equal(op.isIndividual, true);
  assert.match(op.description, /individual developer/i);
  assert.match(op.description, /own channels/i);
});

test('N4: operator wording uses no gendered pronouns (the owner never stated any)', () => {
  const op = legalOperator({});
  const all = [op.description, textOf(privacySections(op)), textOf(termsSections(op)), textOf(deletionSections(op))].join('\n');
  assert.doesNotMatch(all, /\b(he|him|his|she|her|hers)\b/i);
  for (const rel of ['app/welcome/page.js', 'components/svc/PublicFooter.js', 'app/data-deletion/status/[code]/page.js']) {
    assert.doesNotMatch(code(read(rel)).replace(/className="[^"]*"/g, ''), /\b(he|him|his|she|her|hers)\b/i, rel);
  }
});

test('N4: the support email is ONE value: SVC_SUPPORT_EMAIL env, else the SVC_SUPPORT_EMAIL_DEFAULT constant', () => {
  assert.equal(typeof SVC_SUPPORT_EMAIL_DEFAULT, 'string');
  // until the owner creates the support Gmail the constant stays empty: no invented address
  if (SVC_SUPPORT_EMAIL_DEFAULT) assert.match(SVC_SUPPORT_EMAIL_DEFAULT, /@/);
  assert.equal(supportEmailFrom({}, 'help.quarry@example.com'), 'help.quarry@example.com');
  assert.equal(supportEmailFrom({ SVC_SUPPORT_EMAIL: 'env.quarry@example.com' }, 'help.quarry@example.com'), 'env.quarry@example.com');
  assert.equal(supportEmailFrom({}, ''), null);
  assert.equal(supportEmailFrom({}, 'not-an-email'), null);
  assert.equal(supportEmailFrom({ SVC_OPERATOR_EMAIL: 'owner-signin@example.com' }, ''), null);
  assert.equal(legalOperator({}).supportEmail, supportEmailFrom({}, SVC_SUPPORT_EMAIL_DEFAULT));
});

test('N4: the placeholder makes no promise about sign-up timing (sign-up is open, N7)', () => {
  const t = legalOperator({ SVC_SUPPORT_EMAIL: '' }).contactText;
  if (legalOperator({}).contactReady) return; // constant already set by the owner
  assert.match(t, /support email/i);
  assert.doesNotMatch(t, /sign-up opens|before sign-up/i);
});

test('N1/N2: privacy and terms say plainly it is a free beta, TikTok only for creators', () => {
  for (const [name, f] of [['privacy', privacySections], ['terms', termsSections]]) {
    const t = textOf(f(legalOperator({})));
    assert.match(t, /free public beta/i, name);
    assert.match(t, /TikTok only/i, name);
    assert.match(t, /Facebook and Instagram are not (available|offered) to creators/i, name);
    assert.match(t, /individual developer/i, name);
  }
});

test('N4: the support email comes from SVC_SUPPORT_EMAIL, with a safe placeholder when unset', () => {
  const set = legalOperator(ENV_SET);
  assert.equal(set.supportEmail, 'quarry.support@example.com');
  assert.equal(set.contactReady, true);
  const unset = legalOperator({});
  assert.equal(unset.supportEmail, null);
  assert.equal(unset.contactReady, false);
  assert.ok(unset.contactText.length > 10, 'placeholder text explains how to reach support');
  assert.doesNotMatch(unset.contactText, /@/);
});

test('N4: a malformed SVC_SUPPORT_EMAIL is not shown (falls back to the placeholder)', () => {
  for (const bad of ['not-an-email', 'a@b', '<script>@x.com', 'x@y.com, z@w.com', ' ']) {
    const op = legalOperator({ SVC_SUPPORT_EMAIL: bad });
    assert.equal(op.supportEmail, null, bad);
  }
});

test('no secrets: the public operator never exposes SVC_OPERATOR_EMAIL or any secret env value', () => {
  const op = legalOperator(ENV_SET);
  const all = JSON.stringify([op, privacySections(op), termsSections(op), deletionSections(op)]);
  assert.ok(!all.includes('owner-signin@example.com'), 'operator sign-in email must stay private');
  assert.ok(!all.includes('super-secret-master-key-value'));
  assert.ok(!all.includes('yt-secret-value'));
  // and the private one is never a fallback for the public contact
  assert.equal(legalOperator({ SVC_OPERATOR_EMAIL: 'owner-signin@example.com' }).supportEmail, null);
});

test('D13: legal version + effective date (env override, ISO date default)', () => {
  assert.match(SVC_LEGAL_VERSION, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(legalOperator({}).effectiveDate, SVC_LEGAL_VERSION);
  assert.equal(legalOperator({ SVC_LEGAL_EFFECTIVE_DATE: '2027-01-05' }).effectiveDate, '2027-01-05');
  assert.equal(legalOperator({ SVC_LEGAL_EFFECTIVE_DATE: 'soon' }).effectiveDate, SVC_LEGAL_VERSION);
  assert.equal(SVC_SITE_URL, 'https://quarry-studio.vercel.app');
});

test('N7: the beta banner text is exactly the approved sentence', () => {
  assert.equal(SVC_BETA_BANNER, 'TikTok posts are private until TikTok completes its review of Quarry Studio.');
});

/* -------------------------------- privacy -------------------------------- */

test('D13 privacy: every required section is present', () => {
  const ids = privacySections(legalOperator({})).map((s) => s.id);
  for (const id of ['who', 'collect', 'use', 'share', 'storage', 'retention', 'choices', 'meta', 'children', 'rights', 'changes', 'contact']) {
    assert.ok(ids.includes(id), `privacy section ${id}`);
  }
  assert.equal(new Set(ids).size, ids.length, 'section ids are unique (anchors)');
});

test('D13 privacy: names the data collected from Google and TikTok, and the content', () => {
  const t = textOf(privacySections(legalOperator(ENV_SET)));
  for (const s of ['email address', 'name', 'profile picture', 'open_id', 'nickname', 'avatar', 'access token', 'refresh token', 'videos you upload', 'caption', 'post records']) {
    assert.ok(t.includes(s), `mentions ${s}`);
  }
  assert.match(t, /user\.info\.basic/);
  assert.match(t, /video\.publish/);
  assert.match(t, /never .*password/i);
});

test('D13 privacy: purpose, storage, encryption, retention and no sale', () => {
  const t = textOf(privacySections(legalOperator(ENV_SET)));
  assert.match(t, /only when you tell it to|on your instruction/i);
  assert.match(t, /AES-256-GCM/);
  assert.match(t, /Neon/);
  assert.match(t, /Vercel Blob/);
  assert.match(t, /3 days/);
  assert.match(t, /right after/i);
  assert.match(t, /24 hours/);
  assert.match(t, /30 days/);
  assert.match(t, /do not sell/i);
  assert.match(t, /no ads|do not show ads|never show you ads/i);
});

test('D13 privacy: processors TikTok, Google, Meta, Vercel, Neon and GitHub are named', () => {
  const t = textOf(privacySections(legalOperator({})));
  for (const p of ['TikTok', 'Google', 'Meta', 'Vercel', 'Neon', 'GitHub']) assert.ok(t.includes(p), p);
});

test('D13/D11 privacy: revoke path in TikTok and the Meta deletion callback route', () => {
  const t = textOf(privacySections(legalOperator({})));
  assert.match(t, /Security.*Manage app permissions/);
  assert.ok(t.includes(`${SVC_SITE_URL}/api/svc/meta/data-deletion`));
  assert.ok(t.includes('/data-deletion/status/'));
  assert.match(t, /\[[^\]]+\]\(\/data-deletion\)/, 'links the data-deletion page');
});

test('D13 privacy: contact is the support email (mailto link) when set', () => {
  const t = textOf(privacySections(legalOperator(ENV_SET)));
  assert.ok(t.includes('(mailto:quarry.support@example.com)'));
});

/* --------------------------------- terms --------------------------------- */

test('D13 terms: every required section is present', () => {
  const ids = termsSections(legalOperator({})).map((s) => s.id);
  for (const id of ['about', 'beta', 'account', 'tiktok', 'content', 'acceptable-use', 'posting', 'suspension', 'warranty', 'third-party', 'changes', 'law', 'contact']) {
    assert.ok(ids.includes(id), `terms section ${id}`);
  }
});

test('D13/D10 terms: beta "as is", user owns content, accounts you own, no unlawful content, suspension', () => {
  const t = textOf(termsSections(legalOperator({})));
  assert.match(t, /"as is"/);
  assert.match(t, /You own/);
  assert.match(t, /rights/);
  assert.match(t, /accounts? you (do not|don't) own/i);
  assert.match(t, /unlawful/i);
  assert.match(t, /infring/i);
  assert.match(t, /suspend/i);
  assert.match(t, /Muzzamil Hassan/);
  assert.match(t, /not a company/i);
  assert.match(t, /not affiliated with/i);
});

test('N6/N7/D10 terms: the beta limits and the private-until-audit rule are stated', () => {
  const t = textOf(termsSections(legalOperator({})));
  assert.match(t, /100 MB/);
  assert.match(t, /10 minutes/);
  assert.match(t, /10 videos/);
  assert.match(t, /30 uploads/);
  assert.match(t, /50 creators/);
  assert.match(t, /private/);
  assert.match(t, /Music Usage Confirmation/);
});

test('D13 terms: governing law is left to the owner (env), with a neutral default', () => {
  const def = textOf(termsSections(legalOperator({})));
  assert.match(def, /where the operator lives/);
  const set = textOf(termsSections(legalOperator({ SVC_GOVERNING_LAW: 'Pakistan' })));
  assert.match(set, /laws of Pakistan/);
});

test('N2 (changed to Hobby): free, no ads, no payments; 100 MB files; delete right after posting; 3-day unscheduled expiry', () => {
  const op = legalOperator({});
  const all = [textOf(privacySections(op)), textOf(termsSections(op)), textOf(deletionSections(op)), code(read(PAGES.welcome))].join('\n');
  // the old Pro-plan limits are gone everywhere
  assert.doesNotMatch(all, /250 MB/);
  assert.doesNotMatch(all, /14 days/);
  for (const t of [textOf(termsSections(op)), code(read(PAGES.welcome))]) {
    assert.match(t, /100 MB/);
    assert.match(t, /3 days/);
  }
  const terms = textOf(termsSections(op));
  assert.match(terms, /free/i);
  assert.match(terms, /no paid plans|never charge|no payments/i);
  assert.match(terms, /no ads|never show(s)? (you )?ads/i);
  // no promise of a paid tier anywhere
  assert.doesNotMatch(all, /premium plan|paid (plan|tier)s? (are|is) coming|pro plan|upgrade to/i);
  // honest about the shared storage cap (Hobby guards)
  assert.match(terms, /storage/i);
  const privacy = textOf(privacySections(op));
  assert.match(privacy, /private Vercel Blob/);
  assert.match(privacy, /right after/i);
});

/* ------------------------------ data deletion ----------------------------- */

test('D13/D11 data deletion: in-app steps, TikTok revoke, email, Facebook, what stays', () => {
  const secs = deletionSections(legalOperator(ENV_SET));
  const ids = secs.map((s) => s.id);
  for (const id of ['in-app', 'disconnect', 'email', 'facebook', 'what-stays', 'status']) assert.ok(ids.includes(id), id);
  const t = textOf(secs);
  assert.match(t, /Delete my account/);
  assert.match(t, /DELETE/);
  assert.match(t, /Manage app permissions/);
  assert.match(t, /mailto:quarry\.support@example\.com/);
  assert.match(t, /stay on TikTok/i);
  assert.match(t, /30 days/);
});

test('D11: deletion confirmation codes are 16 chars A-Z0-9 (case-insensitive); anything else is refused', () => {
  assert.equal(normalizeDeletionCode('ABCD1234EFGH5678'), 'ABCD1234EFGH5678');
  assert.equal(normalizeDeletionCode('abcd1234efgh5678'), 'ABCD1234EFGH5678');
  for (const bad of ['', 'ABC', 'ABCD1234EFGH56789', 'ABCD1234EFGH567!', '../../etc/passwd', null, undefined, 42, 'ABCD1234EFGH567 ']) {
    assert.equal(normalizeDeletionCode(bad), null, String(bad));
  }
});

/* --------------------------- inline link markup --------------------------- */

test('splitLinks turns [text](href) into link parts and keeps plain text', () => {
  assert.deepEqual(splitLinks('See [Privacy](/privacy) now.'), ['See ', { text: 'Privacy', href: '/privacy' }, ' now.']);
  assert.deepEqual(splitLinks('plain'), ['plain']);
  assert.deepEqual(splitLinks('[a](mailto:x@y.com)'), [{ text: 'a', href: 'mailto:x@y.com' }]);
});

test('splitLinks only allows same-site, mailto and https links (no javascript:)', () => {
  assert.deepEqual(splitLinks('[x](javascript:alert(1))'), ['[x](javascript:alert(1))']);
  const hrefs = [privacySections, termsSections, deletionSections]
    .flatMap((f) => f(legalOperator(ENV_SET)))
    .flatMap((s) => s.body.flatMap((b) => (typeof b === 'string' ? [b] : b.list)))
    .flatMap((x) => splitLinks(x))
    .filter((p) => typeof p === 'object')
    .map((p) => p.href);
  assert.ok(hrefs.length > 5);
  for (const h of hrefs) assert.match(h, /^(\/|mailto:|https:\/\/)/, h);
});

/* ----------------------------- pages (SVC-38) ----------------------------- */

test('SVC-38: the footer links to Privacy, Terms and Data deletion as plain visible links', () => {
  assert.deepEqual(
    PUBLIC_SITE_LINKS.map((l) => l.href),
    ['/welcome', '/privacy', '/terms', '/data-deletion'],
  );
  const src = code(read('components/svc/PublicFooter.js'));
  assert.match(src, /PUBLIC_SITE_LINKS/);
  assert.match(src, /<footer/);
  // not hidden behind a menu, details/summary or a hidden class
  assert.doesNotMatch(src, /<details|<summary|\bhidden\b|aria-hidden|<button|<select/);
});

test('SVC-38: every footer link has a real page file', () => {
  for (const { href } of PUBLIC_SITE_LINKS) {
    assert.ok(fs.existsSync(path.join(STUDIO, 'app', href, 'page.js')), href);
  }
});

test('D13: every public page renders the shared footer and is a server component', () => {
  for (const [name, rel] of Object.entries(PAGES)) {
    const src = code(read(rel));
    assert.match(src, /PublicPage|PublicFooter/, `${name} uses the public frame`);
    assert.doesNotMatch(src, /^['"]use client['"]/m, `${name} has no client JS`);
    assert.doesNotMatch(src, /process\.env/, `${name} reads env only through svc-legal`);
  }
  assert.match(code(read('components/svc/PublicPage.js')), /<PublicFooter/);
});

test('D13/N7: /welcome describes the product, shows the beta banner and the Google sign-up', () => {
  const src = code(read(PAGES.welcome));
  assert.match(src, /svcBetaBanner\(\)/); // the notice, until TikTok's audit (docs/qa/svc-beta-banner-qa.md)
  assert.match(src, /href="\/app\/sign-in"/);
  assert.match(src, /Sign up with Google/);
  assert.match(src, /description/, 'says who runs it (operator.description)');
  for (const s of ['Connect your TikTok', 'Upload', 'Post now', 'Schedule', 'no default', 'Music Usage Confirmation', 'Facebook', 'Instagram']) {
    assert.ok(src.includes(s), `welcome mentions ${s}`);
  }
});

test('legal pages render their sections from svc-legal (one source of truth)', () => {
  assert.match(code(read(PAGES.privacy)), /privacySections\(/);
  assert.match(code(read(PAGES.terms)), /termsSections\(/);
  assert.match(code(read(PAGES.deletion)), /deletionSections\(/);
  const status = code(read(PAGES.status));
  assert.match(status, /normalizeDeletionCode\(/);
  assert.match(status, /notFound\(\)/);
  assert.match(status, /await params/);
});

test('no secrets: S2 files hard-code no email address and read no secret env', () => {
  for (const rel of S2_FILES) {
    const raw = read(rel);
    assert.doesNotMatch(raw, /[A-Za-z0-9._%+-]+@(gmail|outlook|yahoo|hotmail)\.com/i, rel);
    const src = code(raw); // comments may name what is NOT read
    assert.doesNotMatch(src, /SVC_OPERATOR_EMAIL|MASTER_KEY|_SECRET|_TOKEN|DATABASE_URL/, rel);
  }
});

test('D1.3 boundary: S2 files under lib/svc and components/svc import only allowed modules', () => {
  const allowed = (spec) =>
    spec === 'react' ||
    spec.startsWith('next/') ||
    spec === 'lucide-react' ||
    spec.startsWith('@/lib/svc/') ||
    spec.startsWith('@/components/svc/') ||
    spec.startsWith('./');
  for (const rel of ['lib/svc/svc-legal.mjs', 'components/svc/PublicFooter.js', 'components/svc/PublicPage.js']) {
    const specs = [...code(read(rel)).matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
    for (const s of specs) assert.ok(allowed(s), `${rel} imports ${s}`);
  }
});
