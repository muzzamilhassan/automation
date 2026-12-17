// docs/qa/script-intelligence-qa.md — O1 (timeouts) + opt-in system / json / temperature (spec §14, Phase 1).
// Every option is opt-in: a call without them sends the same request body as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeAndCall } from '../lib/ai-adapter.mjs';

const ok = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });
const OPENAI_OK = (content) => ok({ choices: [{ message: { content } }], usage: { total_tokens: 10 } });
const GEMINI_OK = (text) => ok({ candidates: [{ content: { parts: [{ text }] } }], usageMetadata: { totalTokenCount: 10 } });
const ENV = { GROQ_API_KEY: 'g', GEMINI_API_KEY: 'k', MISTRAL_API_KEY: 'm', CEREBRAS_API_KEY: 'c' };
const NOOP = { ensureUsageSchema: async () => ({ ok: true }), writeUsageEvent: async () => ({ ok: true }) };
const routes = (...ids) => ({ resolveCapability: async () => ids.map((providerId, i) => ({ providerId, priority: i + 1, source: 'test' })) });

function recorder(respond) {
  const calls = [];
  const f = async (url, init) => { calls.push({ url: String(url), init }); return respond(String(url), init); };
  f.calls = calls;
  return f;
}
const call = (ids, fetch, extra = {}) => routeAndCall('script-gen', { prompt: 'WRITE', ...extra, injected: { routing: routes(...ids), keys: () => null, writer: NOOP, fetch, env: { ...ENV } } });

test('default: OpenAI-compatible body is unchanged (one user message, temperature 0.85, no response_format)', async () => {
  const f = recorder(() => OPENAI_OK('X'));
  const r = await call(['groq'], f);
  assert.equal(r.ok, true);
  const body = JSON.parse(f.calls[0].init.body);
  assert.deepEqual(body.messages, [{ role: 'user', content: 'WRITE' }]);
  assert.equal(body.temperature, 0.85);
  assert.equal(body.response_format, undefined);
});

test('default: Gemini body is unchanged (no systemInstruction, temperature 0.85)', async () => {
  const f = recorder(() => GEMINI_OK('X'));
  await call(['gemini'], f);
  const body = JSON.parse(f.calls[0].init.body);
  assert.equal(body.systemInstruction, undefined);
  assert.equal(body.generationConfig.temperature, 0.85);
  assert.deepEqual(body.contents, [{ parts: [{ text: 'WRITE' }] }]);
});

test('system: sent as a system message (OpenAI-compatible) and as systemInstruction (Gemini)', async () => {
  const f = recorder((url) => (url.includes('generativelanguage') ? GEMINI_OK('X') : OPENAI_OK('X')));
  await call(['groq'], f, { system: 'RULES' });
  await call(['gemini'], f, { system: 'RULES' });
  assert.deepEqual(JSON.parse(f.calls[0].init.body).messages, [{ role: 'system', content: 'RULES' }, { role: 'user', content: 'WRITE' }]);
  assert.deepEqual(JSON.parse(f.calls[1].init.body).systemInstruction, { parts: [{ text: 'RULES' }] });
});

test('temperature: an explicit temperature overrides 0.85 on both APIs', async () => {
  const f = recorder((url) => (url.includes('generativelanguage') ? GEMINI_OK('X') : OPENAI_OK('X')));
  await call(['mistral'], f, { temperature: 0.2 });
  await call(['gemini'], f, { temperature: 0.2 });
  assert.equal(JSON.parse(f.calls[0].init.body).temperature, 0.2);
  assert.equal(JSON.parse(f.calls[1].init.body).generationConfig.temperature, 0.2);
});

test('json: response_format json_object only on providers that support it (groq, mistral)', async () => {
  const f = recorder(() => OPENAI_OK('{}'));
  await call(['groq'], f, { json: true });
  await call(['mistral'], f, { json: true });
  await call(['cerebras'], f, { json: true });
  assert.deepEqual(JSON.parse(f.calls[0].init.body).response_format, { type: 'json_object' });
  assert.deepEqual(JSON.parse(f.calls[1].init.body).response_format, { type: 'json_object' });
  assert.equal(JSON.parse(f.calls[2].init.body).response_format, undefined);
});

test('O1: every LLM request carries an abort signal', async () => {
  const f = recorder((url) => (url.includes('generativelanguage') ? GEMINI_OK('X') : OPENAI_OK('X')));
  await call(['groq'], f);
  await call(['gemini'], f);
  for (const c of f.calls) assert.ok(c.init.signal && typeof c.init.signal.aborted === 'boolean');
});

test('O1: a hung provider is aborted after timeoutMs, classed "timeout", and the next provider answers', async () => {
  const f = recorder((url, init) => {
    if (url.includes('groq')) {
      return new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
    }
    return OPENAI_OK('MISTRAL WINS');
  });
  const t0 = Date.now();
  const r = await call(['groq', 'mistral'], f, { timeoutMs: 60 });
  assert.equal(r.ok, true);
  assert.equal(r.content, 'MISTRAL WINS');
  assert.equal(r.attempts[0].error_class, 'timeout');
  assert.ok(Date.now() - t0 < 2000);
});
