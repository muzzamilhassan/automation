// Creator City — Station drawer (research §5 item 7, 2026-11-23): the
// /api/stations/history route and the UI wiring. Studio files import through
// the '@/' alias, which plain node --test cannot resolve, so the wiring is
// pinned by SOURCE SCAN (house pattern: tests/stations-api.test.mjs). The
// behaviour behind it is proven in tests/station-settings.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { allowedRoles } from '../studio/lib/route-roles.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const route = read('studio/app/api/stations/history/route.js');
const slugPage = read('studio/app/channels/[slug]/page.js');

// ------------------------------------------------------------------ route
test('history: WHEN no user resolves THEN 401 before any data loads (fail-closed)', () => {
  assert.match(route, /getUser\(req\)\.catch\(\(\) => null\)/);
  const gate = route.indexOf("if (!user) return Response.json({ ok: false, error: 'not signed in' }, { status: 401 })");
  assert.ok(gate > 0, 'unknown user → 401');
  assert.ok(gate < route.indexOf('makeJobsRead('), '401 fires before the DB is touched');
});

test('history: WHEN the role is not owner/staff THEN 403 (in-route re-check, same as /api/stations)', () => {
  assert.match(route, /if \(!\['owner', 'staff'\]\.includes\(user\.role\)\)/);
  assert.match(route, /status: 403/);
  assert.ok(route.indexOf('status: 403') < route.indexOf('makeJobsRead('));
});

test('history: WHEN channel/station are invalid THEN 400 (parseHistoryQuery) before the DB', () => {
  assert.match(route, /const params = new URL\(req\.url\)\.searchParams;\s*const query = parseHistoryQuery\(params\);/);
  assert.match(route, /if \(!query\.ok\) return Response\.json\(\{ ok: false, reason: query\.reason \}, \{ status: 400 \}\);/);
  assert.ok(route.indexOf('status: 400') < route.indexOf('makeJobsRead('));
});

test('history: WHEN the DB is missing or throws THEN 503 history_unavailable, never an empty "nothing ran"', () => {
  const n = route.match(/Response\.json\(\{ ok: false, error: 'history_unavailable' \}, \{ status: 503 \}\)/g) || [];
  assert.equal(n.length, 2, 'both the not-configured and the query-failure paths answer 503');
  assert.match(route, /if \(!dbReady \|\| !db\)/);
  assert.match(route, /catch \{\s*return Response\.json\(\{ ok: false, error: 'history_unavailable' \}/);
});

test('history: reads Neon through the house client, last 5 via loadStationHistory + historyRows, GET only, force-dynamic', () => {
  assert.match(route, /from '@\/lib\/db\.mjs'/);
  assert.match(route, /makeJobsRead\(adaptPostgres\(db\)\)\.loadStationHistory\(\{ channel: query\.channel, station: query\.station, limit: HISTORY_LIMIT \}\)/);
  assert.match(route, /rows: historyRows\(rows, \{ now: Date\.now\(\) \}\)/);
  assert.match(route, /export const dynamic = 'force-dynamic'/);
  assert.match(route, /export async function GET\(req\)/);
  assert.doesNotMatch(route, /export async function (POST|PUT|PATCH|DELETE)/, 'read-only route');
  assert.doesNotMatch(route, /from '\.\.\//, 'never reaches the repo-root lib/ (Vercel deploys studio/ alone)');
});

test('route-roles: /api/stations/history is owner+staff (clients refused at the front door)', () => {
  const roles = allowedRoles('/api/stations/history');
  assert.ok(roles && roles.includes('owner') && roles.includes('staff') && !roles.includes('client'));
});

// ---------------------------------------------------------- StationDrawer

// ----------------------------------------------------------- entry points

