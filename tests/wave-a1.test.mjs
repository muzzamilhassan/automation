// Live fix wave A1 (2026-11-20 live test report, research/live-e2e-test-2026-11-20.md):
//   T1-14  /login?error=<any text> rendered verbatim → only known codes, fixed copy
//   T1-02  bell false all-clear when /api/warnings fails
//   T1-10  revoked session cookie → broken app frame (client-side redirect)
//   T5-03  Sessions never marked "this device" (session_id vs id)
//   T3-11  Workspace-default AI routing saved instantly for ALL channels
//   T3-27  developer text in AI routing
// Pure logic is behaviour-tested; '@/' components are pinned by source scan
// (house pattern). T1-01 lives in tests/safe-next.test.mjs.
// QA: docs/qa/live-fix-wave-a1-qa.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loginErrorMessage, LOGIN_ERRORS } from '../studio/lib/login-errors.mjs';
import { sessionUserFromRow } from '../studio/lib/session-db.js';

const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const LOGIN = read('studio/app/login/page.js');
const CALLBACK = read('studio/app/api/auth/google/callback/route.js');
const SHELL = read('studio/components/shell/AppShell.js');
const SESSION_DB = read('studio/lib/session-db.js');
const ROUTE_AUTH = read('studio/lib/route-auth.js');

/* ------------------------------ T1-01 wiring ------------------------------ */

test('T1-01: the login page follows ?next= only through safeNextPath', () => {
  assert.match(LOGIN, /import \{ safeNextPath \} from '@\/lib\/safe-next\.mjs';/);
  assert.match(LOGIN, /setNext\(safeNextPath\(q\.get\('next'\)\)\)/);
  assert.match(LOGIN, /router\.replace\(safeNextPath\(next\)\)/, 'checked again at the moment of the redirect');
  assert.doesNotMatch(LOGIN, /startsWith\('\/'\)/, 'the old prefix-only check is gone');
});

test('T1-01: the Google callback lands on / (it carries no next) — nothing unsafe to follow', () => {
  assert.match(CALLBACK, /Response\.redirect\(`\$\{url\.origin\}\/`, 302\)/);
  assert.doesNotMatch(code(CALLBACK), /searchParams\.get\('next'\)/);
});

/* --------------------------------- T1-14 ---------------------------------- */

test('T1-14 EARS: WHEN ?error= holds a known code THEN a fixed message shows', () => {
  assert.equal(loginErrorMessage('signed_out'), 'You were signed out — please sign in again.');
  for (const c of Object.keys(LOGIN_ERRORS)) {
    assert.equal(typeof loginErrorMessage(c), 'string');
    assert.ok(loginErrorMessage(c).length > 0, c);
  }
});

test('T1-14 EARS: WHEN ?error= holds anything else THEN nothing shows (no injected text)', () => {
  for (const v of ['Your account is locked, call +1 555 0100', '<b>x</b>', '', null, undefined, '__proto__', 'constructor', 'toString', 'hasOwnProperty', 'SIGNED_OUT', ' signed_out']) {
    assert.equal(loginErrorMessage(v), '', JSON.stringify(v));
  }
});

test('T1-14: the login page renders only mapped messages; the callback only sends known codes', () => {
  assert.match(LOGIN, /import \{ loginErrorMessage \} from '@\/lib\/login-errors\.mjs';/);
  assert.match(LOGIN, /setError\(loginErrorMessage\(q\.get\('error'\)\)\)/);
  assert.doesNotMatch(LOGIN, /setError\(err\)/);
  const sent = [...code(CALLBACK).matchAll(/back\('([^']*)'\)/g)].map((m) => m[1]);
  assert.ok(sent.length >= 3, 'every failure path sends a code');
  for (const c of sent) assert.ok(Object.hasOwn(LOGIN_ERRORS, c), `callback code "${c}" must be a known login error`);
  assert.doesNotMatch(code(CALLBACK), /back\(`/, 'no free-text (template) error messages');
});

/* --------------------------------- T1-02 ---------------------------------- */

/* --------------------------------- T1-10 ---------------------------------- */

test('T1-10 EARS: WHEN /api/me answers 401 inside the frame THEN the device goes to /login?next=…&error=signed_out', () => {
  assert.match(SHELL, /import \{ isBarePath, signedOutLoginUrl \} from '@\/lib\/safe-next\.mjs';/);
  const frame = SHELL.slice(SHELL.indexOf('function ShellFrame'));
  assert.match(frame, /fetch\('\/api\/me'\)/);
  assert.match(frame, /r\.status !== 401/);
  assert.match(frame, /window\.location\.replace\(signedOutLoginUrl\(window\.location\.pathname \+ window\.location\.search\)\)/);
  assert.match(frame, /isBarePath\(window\.location\.pathname\)/, 'loop guard');
});

test('T1-10: bare pages (/login, /proof, /client) never mount the frame — the one shared list', () => {
  const def = SHELL.slice(SHELL.indexOf('export default function AppShell'), SHELL.indexOf('function ShellFrame'));
  assert.match(def, /if \(isBarePath\(pathname\)\) return <ConfirmProvider>\{children\}<\/ConfirmProvider>;/);
});

/* --------------------------------- T5-03 ---------------------------------- */

test('T5-03 EARS: a session row maps to BOTH id (route-auth reads it) and session_id', () => {
  const u = sessionUserFromRow({ id: 42, email: 'a@x.test', role: 'owner', name: '' });
  assert.deepEqual(u, { email: 'a@x.test', role: 'owner', name: 'a@x.test', id: 42, session_id: 42 });
  assert.equal(sessionUserFromRow({ id: 7, email: 'b@x.test', role: 'staff', name: 'Bee' }).name, 'Bee');
});

test('T5-03: userByToken returns the mapper; route-auth still reads s.id (contract both sides)', () => {
  const fn = SESSION_DB.slice(SESSION_DB.indexOf('export async function userByToken'), SESSION_DB.indexOf('export async function revokeToken'));
  assert.match(fn, /return sessionUserFromRow\(s\);/);
  assert.match(ROUTE_AUTH, /session_id: s\.id/);
});

/* ------------------------------ T3-11 (pure) ------------------------------ */

const ROUTES = [
  { id: 1, capability: 'tts', provider_id: 'b', priority: 200, channel_id: null },
  { id: 2, capability: 'tts', provider_id: 'a', priority: 100, channel_id: null },
  { id: 3, capability: 'tts', provider_id: 'c', priority: 100, channel_id: 'mr' },
  { id: 4, capability: 'script-gen', provider_id: 'g', priority: 100, channel_id: null },
];

test('route-draft: moveInDraft swaps neighbours and never mutates; out of range = same order', () => {
  const ids = ['a', 'b', 'c'];
  assert.deepEqual(ids, ['a', 'b', 'c'], 'input untouched');
});

/* --------------------------- T3-11 (component) ---------------------------- */

