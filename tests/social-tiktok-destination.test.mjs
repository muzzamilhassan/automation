// #132 public service S9 — the Distribution card's TikTok picker API and the
// 7-day not_confirmed cancel (spec D9, D12; EARS SVC-33, SVC-34). QA
// docs/qa/svc-s9-qa.md rows 11, 14, 15, 17. The db helpers run over a small
// fake that applies a statement only when its tenant/platform clauses are
// really in the SQL (so a dropped clause fails the test); the real SQL is
// exercised against Neon in the rolled-back rehearsal (QA row 19).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  makeTikTokDestinationDb, handleTikTokPickerGet, handleTikTokPickerPost, cancelUnconfirmedTikTok,
  NO_OPERATOR_NOTE, NOT_CONFIRMED_TEXT,
} from '../studio/lib/social/tiktok-destination.mjs';
import { shapePublications, reasonFor } from '../studio/lib/social/publications-view.mjs';
import { postLabel } from '../studio/lib/svc/svc-compose.mjs';

const OP = '0b0b0b0b-0000-4000-8000-000000000001';
const OTHER = '0d0d0d0d-0000-4000-8000-000000000009';
const A1 = 'a1a1a1a1-0000-4000-8000-000000000001';
const A2 = 'a2a2a2a2-0000-4000-8000-000000000002';
const AX = 'a9a9a9a9-0000-4000-8000-000000000009';
const T0 = new Date('2026-12-23T12:00:00Z');
const DAY = 86_400_000;
const OWNER = { role: 'owner', email: 'owner@example.com' };

function fakeDb({ creators = true, operator = true } = {}) {
  const t = {
    svc_creators: creators ? [{ id: OP, is_operator: operator, status: 'active' }, { id: OTHER, is_operator: false, status: 'active' }] : null,
    social_accounts: [
      { id: A1, platform: 'tiktok', external_id: 'open-A1', display_name: 'QQ TikTok', status: 'connected', creator_id: OP },
      { id: A2, platform: 'tiktok', external_id: 'open-A2', display_name: 'MR TikTok', status: 'needs_relogin', creator_id: OP },
      { id: AX, platform: 'tiktok', external_id: 'open-AX', display_name: 'Someone else', status: 'connected', creator_id: OTHER },
      { id: 'f0f0f0f0-0000-4000-8000-000000000000', platform: 'facebook', external_id: '1145', display_name: 'Page', status: 'connected', creator_id: null },
    ],
    channel_destinations: [{ channel_slug: 'quotequarry', platform: 'facebook', account_ref: '1145', social_account_id: 'f0f0f0f0-0000-4000-8000-000000000000', enabled: true }],
    publications: [],
  };
  const calls = [];
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const client = async (sqlText, p = []) => {
    const sql = norm(sqlText);
    calls.push({ sql, params: p });
    if (sql.startsWith('SELECT id FROM svc_creators')) {
      if (!t.svc_creators) { const e = new Error('relation "svc_creators" does not exist'); e.code = '42P01'; throw e; }
      assert.match(sql, /WHERE is_operator AND status = 'active'/);
      return t.svc_creators.filter((c) => c.is_operator && c.status === 'active').slice(0, 1).map((c) => ({ id: c.id }));
    }
    if (sql.startsWith('SELECT id, display_name, status FROM social_accounts')) {
      assert.match(sql, /WHERE platform = 'tiktok' AND creator_id = \$1/);
      return t.social_accounts.filter((a) => a.platform === 'tiktok' && a.creator_id === p[0]).map(({ id, display_name, status }) => ({ id, display_name, status }));
    }
    if (sql.startsWith('SELECT social_account_id, enabled FROM channel_destinations')) {
      assert.match(sql, /WHERE channel_slug = \$1 AND platform = 'tiktok'/);
      return t.channel_destinations.filter((d) => d.channel_slug === p[0] && d.platform === 'tiktok').map(({ social_account_id, enabled }) => ({ social_account_id, enabled }));
    }
    if (sql.startsWith('INSERT INTO channel_destinations')) {
      assert.match(sql, /FROM social_accounts a WHERE a\.id = \$2 AND a\.platform = 'tiktok' AND a\.creator_id = \$3/);
      assert.match(sql, /SELECT \$1, 'tiktok', a\.external_id, a\.id, true/);
      const [slug, id, op, by, at] = p;
      const a = t.social_accounts.find((x) => x.id === id && x.platform === 'tiktok' && x.creator_id === op);
      if (!a) return [];
      let d = t.channel_destinations.find((x) => x.channel_slug === slug && x.platform === 'tiktok');
      if (!d) { d = { channel_slug: slug, platform: 'tiktok' }; t.channel_destinations.push(d); }
      Object.assign(d, { account_ref: a.external_id, social_account_id: a.id, enabled: true, updated_by: by, updated_at: at });
      return [{ channel_slug: slug }];
    }
    if (sql.startsWith('UPDATE channel_destinations SET social_account_id = NULL, account_ref = NULL, enabled = false')) {
      assert.match(sql, /WHERE channel_slug = \$1 AND platform = 'tiktok'/);
      const hit = t.channel_destinations.filter((x) => x.channel_slug === p[0] && x.platform === 'tiktok');
      for (const d of hit) Object.assign(d, { social_account_id: null, account_ref: null, enabled: false, updated_by: p[1] });
      return hit.map((d) => ({ channel_slug: d.channel_slug }));
    }
    const unconfirmed = (r, cutoff) => r.platform === 'tiktok' && r.origin === 'pipeline' && r.status === 'awaiting_confirm' && !r.external_handle && r.updated_at < cutoff;
    const checkWhere = () => assert.match(sql, /WHERE platform = 'tiktok' AND origin = 'pipeline' AND status = 'awaiting_confirm' AND external_handle IS NULL AND updated_at < \$1/);
    if (sql.startsWith('SELECT count(*)::int AS n FROM publications')) { checkWhere(); return [{ n: t.publications.filter((r) => unconfirmed(r, p[0])).length }]; }
    if (sql.startsWith("UPDATE publications SET status = 'cancelled', last_error_class = 'not_confirmed'")) {
      checkWhere();
      const hit = t.publications.filter((r) => unconfirmed(r, p[0]));
      for (const r of hit) Object.assign(r, { status: 'cancelled', last_error_class: 'not_confirmed', last_error: p[1], updated_at: p[2] });
      return hit.map((r) => ({ id: r.id }));
    }
    throw new Error(`unexpected SQL: ${sql.slice(0, 80)}`);
  };
  return { t, calls, client, db: makeTikTokDestinationDb({ dbClient: client, now: () => T0 }) };
}

const get = (f, user = OWNER, slug = 'quotequarry') => handleTikTokPickerGet({ user, slug, getDb: async () => f.db });
const post = (f, body, user = OWNER, extra = {}) => handleTikTokPickerPost({ user, body: { platform: 'tiktok', ...body }, getDb: async () => f.db, ...extra });

test('row 14: GET — owner only; signed out 401; staff/client 403; bad slug 400; no database 503', async () => {
  const f = fakeDb();
  assert.equal((await get(f, null)).status, 401);
  assert.equal((await get(f, { role: 'staff' })).status, 403);
  assert.equal((await get(f, { role: 'client' })).status, 403);
  assert.equal((await get(f, OWNER, 'bad slug!')).status, 400);
  assert.equal((await handleTikTokPickerGet({ user: OWNER, slug: 'quotequarry', getDb: async () => null })).status, 503);
  assert.equal(f.calls.length, 0, 'nothing read for a refused caller');
});

test('row 14: GET lists ONLY the operator\'s TikTok accounts — id, name, status; never an open_id or another creator\'s account', async () => {
  const f = fakeDb();
  const r = await get(f);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, {
    ok: true, slug: 'quotequarry', selectedId: null, enabled: false, operator: true,
    accounts: [{ id: A1, name: 'QQ TikTok', status: 'connected' }, { id: A2, name: 'MR TikTok', status: 'needs_relogin' }],
  });
  assert.doesNotMatch(JSON.stringify(r.body), /open-|Someone else/);
});

test('row 14: no operator yet (or the svc tables don\'t exist) → a plain note, no accounts', async () => {
  for (const f of [fakeDb({ operator: false }), fakeDb({ creators: false })]) {
    const r = await get(f);
    assert.equal(r.status, 200);
    assert.equal(r.body.operator, false);
    assert.deepEqual(r.body.accounts, []);
    assert.equal(r.body.note, NO_OPERATOR_NOTE);
  }
});

test('row 15: POST links the channel — account id, account_ref = the open_id (copied in the database), switched on; audited without the open_id', async () => {
  const f = fakeDb();
  const audits = [];
  const released = [];
  const store = { releaseHeld: async (a) => { released.push(a); return { ok: true, released: 2 }; } };
  const r = await post(f, { slug: 'quotequarry', accountId: A1 }, OWNER, { audit: async (...a) => audits.push(a), getStore: async () => store });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true, slug: 'quotequarry', platform: 'tiktok', accountId: A1, enabled: true, released: 2 });
  const d = f.t.channel_destinations.find((x) => x.platform === 'tiktok');
  assert.equal(d.social_account_id, A1);
  assert.equal(d.account_ref, 'open-A1');
  assert.equal(d.enabled, true);
  assert.ok(!f.calls.some((c) => c.params.includes('open-A1')), 'the open_id never passes through the code');
  assert.deepEqual(released, [{ classes: ['switched_off'], channelSlug: 'quotequarry', platform: 'tiktok' }]);
  assert.equal(audits.length, 1);
  assert.equal(audits[0][1], 'social.tiktok');
  assert.match(audits[0][2], /^quotequarry tiktok linked a1a1a1a1/);
  assert.doesNotMatch(JSON.stringify(audits), /open-A1/);
  const g = await get(f);
  assert.equal(g.body.selectedId, A1);
  assert.equal(g.body.enabled, true);
  // the Facebook destination is untouched
  assert.deepEqual(f.t.channel_destinations[0], { channel_slug: 'quotequarry', platform: 'facebook', account_ref: '1145', social_account_id: 'f0f0f0f0-0000-4000-8000-000000000000', enabled: true });
});

test('row 15: POST accountId:null clears and switches off', async () => {
  const f = fakeDb();
  await post(f, { slug: 'quotequarry', accountId: A1 });
  const r = await post(f, { slug: 'quotequarry', accountId: null });
  assert.equal(r.status, 200);
  assert.equal(r.body.enabled, false);
  const d = f.t.channel_destinations.find((x) => x.platform === 'tiktok');
  assert.deepEqual([d.social_account_id, d.account_ref, d.enabled], [null, null, false]);
});

test('row 15: another creator\'s account, a panel account or an unknown id → 404, nothing changes; needs reconnecting → 409; bad input → 400; staff → 403', async () => {
  const f = fakeDb();
  for (const id of [AX, 'f0f0f0f0-0000-4000-8000-000000000000', 'eeeeeeee-0000-4000-8000-000000000000']) {
    const r = await post(f, { slug: 'quotequarry', accountId: id });
    assert.equal(r.status, 404, id);
  }
  assert.equal((await post(f, { slug: 'quotequarry', accountId: A2 })).status, 409);
  assert.ok(!f.t.channel_destinations.some((x) => x.platform === 'tiktok'), 'no TikTok destination written');
  assert.equal((await post(f, { slug: 'quotequarry', accountId: 'x' })).status, 400);
  assert.equal((await post(f, { slug: 'quotequarry' })).status, 400);
  assert.equal((await post(f, { slug: '../x', accountId: A1 })).status, 400);
  assert.equal((await post(f, { slug: 'quotequarry', accountId: A1 }, { role: 'staff' })).status, 403);
  assert.equal((await post(fakeDb({ operator: false }), { slug: 'quotequarry', accountId: A1 })).status, 409);
});

test('row 15: the route sends a TikTok pick to the picker and everything else to the unchanged Facebook/Instagram switch', () => {
  const src = fs.readFileSync('studio/app/api/social/destinations/route.js', 'utf8');
  assert.match(src, /handleDestinationToggle\(\{ user, body, getStore: \(\) => getSocialStore\(\), audit: appendAudit \}\)/);
  assert.match(src, /body\.platform === 'tiktok' && Object\.prototype\.hasOwnProperty\.call\(body, 'accountId'\)/);
  assert.match(src, /export async function GET/);
});

test('row 11 (SVC-34): only pipeline TikTok rows waiting 7 days are cancelled (not_confirmed); dry run only counts', async () => {
  const f = fakeDb();
  const row = (id, o) => f.t.publications.push({ id, platform: 'tiktok', origin: 'pipeline', status: 'awaiting_confirm', external_handle: null, updated_at: new Date(+T0 - 8 * DAY), ...o });
  row('old');                                                   // → cancelled
  row('six', { updated_at: new Date(+T0 - 6 * DAY) });         // 6 days: keep
  row('svc', { origin: 'svc' });                               // a creator's own row: keep
  row('fb', { platform: 'facebook' });                         // Facebook: keep
  row('q', { status: 'queued' });                              // confirmed: keep
  row('sent', { external_handle: 'v_pub_1' });                 // TikTok has it: keep
  const dry = await cancelUnconfirmedTikTok({ dbClient: f.client, now: T0 });
  assert.deepEqual(dry, { ok: true, apply: false, count: 1 });
  assert.ok(f.t.publications.every((r) => r.status !== 'cancelled'), 'dry run changes nothing');
  const r = await cancelUnconfirmedTikTok({ dbClient: f.client, now: T0, apply: true });
  assert.deepEqual(r, { ok: true, apply: true, count: 1, ids: ['old'] });
  assert.deepEqual(f.t.publications.map((x) => [x.id, x.status]), [['old', 'cancelled'], ['six', 'awaiting_confirm'], ['svc', 'awaiting_confirm'], ['fb', 'awaiting_confirm'], ['q', 'queued'], ['sent', 'awaiting_confirm']]);
  assert.equal(f.t.publications[0].last_error_class, 'not_confirmed');
  assert.equal(f.t.publications[0].last_error, NOT_CONFIRMED_TEXT);
  assert.deepEqual(await cancelUnconfirmedTikTok({ dbClient: async () => { throw new Error('down'); }, now: T0, apply: true }), { ok: false, apply: true, count: 0 });
});

test('row 11: the cleanup script runs the 7-day cancel with only DATABASE_URL, honours --apply, logs a count only', () => {
  const src = fs.readFileSync('scripts/svc-cleanup.mjs', 'utf8');
  const i = src.indexOf('cancelUnconfirmedTikTok({');
  assert.ok(i > 0);
  assert.ok(i < src.indexOf('SVC_BLOB_READ_WRITE_TOKEN is not set'), 'runs before the Blob/MASTER_KEY checks');
  assert.match(src.slice(i, i + 200), /apply: APPLY/);
});

test('row 17: Distribution card and My posts reasons for TikTok rows are in TikTok words; Facebook/Instagram unchanged', () => {
  assert.equal(reasonFor('auth', 'tiktok'), 'TikTok needs reconnecting — connect it again at quarry-studio.vercel.app/app/accounts');
  assert.equal(reasonFor('not_confirmed', 'tiktok'), 'Not confirmed within 7 days — cancelled');
  assert.equal(reasonFor('consent_required', 'tiktok'), 'Waiting for you to confirm it in the TikTok composer');
  assert.equal(reasonFor('auth', 'facebook'), 'Facebook needs reconnecting');
  assert.equal(reasonFor('auth', 'instagram'), 'Instagram needs reconnecting — click Reconnect Facebook');
  assert.equal(postLabel('cancelled', 'not_confirmed').reason, 'Not confirmed within 7 days, so it was cancelled.');
  const [w] = shapePublications([{ id: 'e1e1e1e1-0000-4000-8000-000000000001', platform: 'tiktok', status: 'awaiting_confirm', options: { shadow: false } }]);
  assert.equal(w.statusLabel, 'Waiting for you');
  assert.equal(w.composeUrl, '/app/compose/e1e1e1e1-0000-4000-8000-000000000001');
  const [fb] = shapePublications([{ id: 'x', platform: 'facebook', status: 'queued', options: { shadow: false } }]);
  assert.equal(fb.composeUrl, undefined, 'Facebook rows unchanged');
});

test('row 16: the Distribution card shows the TikTok picker to the owner only and posts { slug, platform:"tiktok", accountId|null }', () => {
  const src = fs.readFileSync('studio/components/DistributionPanel.js', 'utf8');
  assert.match(src, /\{canManage && tiktok \? \(/);
  assert.match(src, /if \(ownerView\) loadTikTok\(\)/);
  assert.match(src, /post\('\/api\/social\/destinations', \{ slug, platform: 'tiktok', accountId: e\.target\.value \|\| null \}, 'tiktok'\)/);
  assert.match(src, /<option value="">Not posting to TikTok<\/option>/);
  assert.match(src, /\{canManage && p\.composeUrl \? \(/);
  // the Facebook/Instagram switch is unchanged
  assert.match(src, /const SWITCHABLE = \['facebook', 'instagram'\];/);
  assert.match(src, /post\('\/api\/social\/destinations', \{ slug, platform: d\.platform, enabled: on \}, `switch-\$\{d\.platform\}`\)/);
});
