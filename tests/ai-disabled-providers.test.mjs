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
