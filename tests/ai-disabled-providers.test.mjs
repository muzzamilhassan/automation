// AI_DISABLED_PROVIDERS (docs/superpowers/specs/2026-12-24-ai-disabled-providers.md): a provider switched off by the
// repo setting is skipped instantly (no request), whatever keys the env or the vault holds; unset = today's chain.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { routeAndCall } from '../lib/ai-adapter.mjs';

const ok = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });
const OPENAI_OK = (content) => ok({ choices: [{ message: { content } }], usage: { total_tokens: 10 } });
const ENV = { GROQ_API_KEY: 'g', MISTRAL_API_KEY: 'm', CEREBRAS_API_KEY: 'c' };
const NOOP = { ensureUsageSchema: async () => ({ ok: true }), writeUsageEvent: async () => ({ ok: true }) };
const routes = (...ids) => ({ resolveCapability: async () => ids.map((providerId, i) => ({ providerId, priority: i + 1, source: 'test' })) });
function recorder() {
  const calls = [];
  const f = async (url) => { calls.push(String(url)); return OPENAI_OK('hello'); };
  f.calls = calls;
  return f;
}
const call = (ids, fetch, env) => routeAndCall('script-gen', { prompt: 'WRITE', injected: { routing: routes(...ids), keys: () => null, writer: NOOP, fetch, env: { ...ENV, ...env } } });

test('AD1: listed providers are skipped with no request; the next provider answers', async () => {
  const f = recorder();
  const r = await call(['cerebras', 'mistral', 'groq'], f, { AI_DISABLED_PROVIDERS: 'cerebras, Mistral' });
  assert.equal(r.ok, true);
  assert.equal(r.usage.provider, 'groq');
  assert.deepEqual(r.attempts.slice(0, 2).map((a) => [a.provider, a.skipped, a.error_class]), [['cerebras', true, 'disabled'], ['mistral', true, 'disabled']]);
  assert.equal(f.calls.length, 1);
  assert.ok(!f.calls.some((u) => /cerebras|mistral/.test(u)));
});

test('AD2: unset or empty = today\'s chain (the first provider is called)', async () => {
  for (const v of [undefined, '', '  ']) {
    const f = recorder();
    const r = await call(['cerebras', 'groq'], f, v === undefined ? {} : { AI_DISABLED_PROVIDERS: v });
    assert.equal(r.usage.provider, 'cerebras', String(v));
    assert.ok(f.calls[0].includes('cerebras'));
  }
});

test('AD3: every provider switched off = a clean failure, never a throw', async () => {
  const r = await call(['cerebras'], recorder(), { AI_DISABLED_PROVIDERS: 'cerebras' });
  assert.equal(r.ok, false);
  assert.equal(r.attempts[0].error_class, 'disabled');
});

test('AD4: the workflows that call AI pass the repo variable', () => {
  for (const wf of ['channel-autopilot.yml', 'diagram-dryrun.yml', 'daily-sweeper.yml']) {
    const y = fs.readFileSync(new URL(`../.github/workflows/${wf}`, import.meta.url), 'utf8');
    assert.match(y, /AI_DISABLED_PROVIDERS: \$\{\{ vars\.AI_DISABLED_PROVIDERS \}\}/, wf);
  }
});

// AI_ONLY_PROVIDERS (spec 2026-12-24-ai-disabled-providers.md AD6): a test run can force ONE provider (e.g. cloudflare)
test('AD6: AI_ONLY_PROVIDERS skips every provider not listed, with no request; unset = today', async () => {
  const f = recorder();
  const r = await call(['groq', 'mistral', 'cerebras'], f, { AI_ONLY_PROVIDERS: 'cerebras' });
  assert.equal(r.usage.provider, 'cerebras');
  assert.deepEqual(r.attempts.slice(0, 2).map((a) => [a.provider, a.error_class]), [['groq', 'not_selected'], ['mistral', 'not_selected']]);
  assert.equal(f.calls.length, 1);
  const g = recorder();
  assert.equal((await call(['groq', 'cerebras'], g, { AI_ONLY_PROVIDERS: ' ' })).usage.provider, 'groq');
});

test('AD6: the diagram dry run can force one provider for a test (input ai_only → AI_ONLY_PROVIDERS)', () => {
  const y = fs.readFileSync(new URL('../.github/workflows/diagram-dryrun.yml', import.meta.url), 'utf8');
  assert.match(y, /ai_only:/);
  assert.match(y, /AI_ONLY_PROVIDERS: \$\{\{ inputs\.ai_only \}\}/);
});

// AD7 (25 Dec 2026): a refused call says WHY (Cloudflare 3036 daily allowance vs 3040 out of capacity were both "HTTP 429")
const KEYS = { CLOUDFLARE_API_TOKEN: 't', CLOUDFLARE_ACCOUNT_ID: 'acc', GEMINI_API_KEY: 'g' };
const refuse = (status, body, extra = {}) => async () => ({ ok: false, status, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)), ...extra });
test('AD7: the refusal reason follows "HTTP <status>" for Cloudflare, Groq and Gemini shapes', async () => {
  const cf = await call(['cloudflare'], refuse(429, { errors: [{ code: 3040, message: 'Capacity temporarily exceeded, please try again.' }] }), KEYS);
  assert.equal(cf.attempts[0].detail, 'HTTP 429 — 3040 Capacity temporarily exceeded, please try again.');
  const gq = await call(['groq'], refuse(429, { error: { message: 'Rate limit reached in organization `org_01abcDEF` on tokens per minute (TPM): Limit 8000, Used 7000', code: 'rate_limit_exceeded' } }), KEYS);
  assert.match(gq.attempts[0].detail, /^HTTP 429 — rate_limit_exceeded Rate limit reached .*Limit 8000/);
  assert.ok(!gq.attempts[0].detail.includes('org_01abcDEF'));
  const gm = await call(['gemini'], refuse(503, [{ error: { code: 503, message: 'The model is overloaded.' } }]), KEYS);
  assert.equal(gm.attempts[0].detail, 'HTTP 503 — The model is overloaded.');
});

test('AD7: secrets, account ids, links and emails never reach the reason; it stays one short line', async () => {
  const id = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
  const r = await call(['cloudflare'], refuse(403, { errors: [{ message: `Bearer sk-abc.def account ${id}\n::error::x see https://x.y/z?key=SECRET1 me@example.com ${'long '.repeat(80)}` }] }), KEYS);
  const d = r.attempts[0].detail;
  assert.match(d, /^HTTP 403 — .*account/);
  for (const bad of ['sk-abc', id, 'SECRET1', 'https://', 'me@example.com', '\n', '::']) assert.ok(!d.includes(bad), bad);
  assert.ok(d.length <= 200);
});

test('AD7: a non-JSON, empty, broken or hanging body leaves "HTTP <status>" and still counts as a temporary outage', async () => {
  const { transientOutage } = await import('../youtube-engine.mjs');
  for (const f of [refuse(429, '<html>busy</html>'), refuse(429, ''), refuse(429, '', { text: undefined }), refuse(429, '', { text: async () => { throw new Error('cut'); } }), refuse(429, '', { text: () => new Promise(() => {}) })]) {
    const r = await call(['cloudflare'], f, KEYS);
    assert.equal(r.attempts[0].detail, 'HTTP 429');
  }
  const r = await call(['cloudflare'], refuse(429, { errors: [{ code: 3036, message: 'You have used up your daily free allocation' }] }), KEYS);
  assert.equal(transientOutage(r.attempts), true);
});
