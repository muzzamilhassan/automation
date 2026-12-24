#!/usr/bin/env node
// Does Groq count the REQUESTED max_tokens against its tokens-per-minute limit, or only the tokens used? (24 Dec)
// Two tiny calls to openai/gpt-oss-120b — max_tokens 16000 (what the planners ask for), then 500 — and Groq's own
// x-ratelimit-remaining-tokens after each. Reserved up front → the first call leaves ~0 (or is refused); used only →
// it leaves ~8,000 minus a few hundred. Never prints the key.
const key = process.env.GROQ_API_KEY;
if (!key) { console.log('[groq-tpm] no GROQ_API_KEY'); process.exit(1); }
const ask = async (maxTokens) => {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'openai/gpt-oss-120b', messages: [{ role: 'user', content: 'Reply with the single word: ok' }], max_tokens: maxTokens, reasoning_effort: 'low' }),
  });
  const h = (k) => res.headers.get(k);
  let used = null; let msg = '';
  try { const j = await res.json(); used = j.usage ? j.usage.total_tokens : null; msg = j.error ? String(j.error.message || '').slice(0, 200) : ''; } catch { /* no body */ }
  console.log(`[groq-tpm] max_tokens ${String(maxTokens).padStart(5)} → HTTP ${res.status}; used ${used ?? '-'} tokens; TPM limit ${h('x-ratelimit-limit-tokens')}, remaining ${h('x-ratelimit-remaining-tokens')}, resets in ${h('x-ratelimit-reset-tokens')}; requests left today ${h('x-ratelimit-remaining-requests')}${msg ? `; error: ${msg}` : ''}`);
  return { status: res.status, used, remaining: Number(h('x-ratelimit-remaining-tokens')), limit: Number(h('x-ratelimit-limit-tokens')) };
};
const a = await ask(16000);
const b = await ask(500);
if (a.status === 200 && Number.isFinite(a.remaining) && Number.isFinite(a.limit)) {
  const gone = a.limit - a.remaining;
  console.log(`[groq-tpm] verdict: the 16000-token request took ${gone} of ${a.limit} from this minute (it used ${a.used}) → ${gone > 4000 ? 'the REQUESTED max_tokens is counted — asking for less would let more calls through' : 'only the tokens USED are counted — asking for less changes nothing'}`);
} else console.log(`[groq-tpm] verdict: no clear reading (first call HTTP ${a.status})`);
