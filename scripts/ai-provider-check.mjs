#!/usr/bin/env node
// One tiny script-gen call through the REAL adapter (lib/ai-adapter.mjs routeAndCall), forced to ONE provider —
// proves a newly added key works from a GitHub runner without spending the main chain's quota.
//   node scripts/ai-provider-check.mjs <provider>      e.g. cloudflare | openrouter | groq | gemini
// Prints one line per attempt and a verdict; exit 0 = the provider answered with valid JSON, 1 = it did not.
// No usage-ledger write, no vault keys (env only), never prints a key.
import { routeAndCall } from '../lib/ai-adapter.mjs';

const provider = String(process.argv[2] || 'cloudflare').trim();
const NOOP = { ensureUsageSchema: async () => ({ ok: true }), writeUsageEvent: async () => ({ ok: true }) };
const prompt = 'Reply with this JSON object only, nothing else: {"ok": true, "word": "ledger"}';
const t0 = Date.now();
const r = await routeAndCall('script-gen', {
  prompt,
  injected: { routing: { resolveCapability: async () => [{ providerId: provider, priority: 1, source: 'check' }] }, keys: () => null, writer: NOOP },
});
for (const a of r.attempts || []) {
  console.log(`[ai-check] ${a.provider} ${a.model || ''}: ${a.ok ? 'ok' : a.skipped ? `skipped (${a.error_class})` : `failed ${a.error_class || ''} ${String(a.detail || a.error || '').slice(0, 160)}`}`);
}
let json = null;
if (r.ok) { try { const m = String(r.content).match(/\{[\s\S]*\}/); json = m ? JSON.parse(m[0]) : null; } catch { json = null; } }
const good = !!(r.ok && json && json.ok === true);
console.log(`[ai-check] ${provider}: ${good ? 'WORKS' : r.ok ? 'answered, but not the expected JSON' : 'NOT WORKING'} in ${((Date.now() - t0) / 1000).toFixed(1)} s${r.ok ? ` — model ${r.usage?.model}, ${r.usage?.tokens} tokens, reply ${JSON.stringify(String(r.content).slice(0, 120))}` : ''}`);
process.exit(good ? 0 : 1);
