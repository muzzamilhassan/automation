// Free AI backups (docs/superpowers/specs/2026-12-24-free-ai-backups.md; research docs/research/2026-12-24-free-ai-backups.md)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PROVIDERS, capabilityProviders } from '../studio/lib/provider-catalog.js';

test('FB1: the baseline tries Cloudflare (10,000 free neurons/day) before OpenRouter (50 free calls/day)', () => {
  const order = capabilityProviders('script-gen');
  assert.ok(order.indexOf('cloudflare') < order.indexOf('openrouter'), order.join(' → '));
});

test('FB2: OpenRouter has a free JSON-capable model, so a key makes it usable (models: [] skipped it as no_model)', () => {
  assert.equal(PROVIDERS.openrouter.models[0], 'z-ai/glm-5.3:free');
  assert.ok(PROVIDERS.openrouter.models.every((m) => m.endsWith(':free')), 'only free models');
});

test('FB3: the AI workflows pass the OpenRouter and Cloudflare secrets', () => {
  for (const wf of ['channel-autopilot.yml', 'diagram-dryrun.yml', 'daily-sweeper.yml', 'codeberry-video.yml', 'hyperframes-create.yml']) {
    const y = fs.readFileSync(new URL(`../.github/workflows/${wf}`, import.meta.url), 'utf8');
    for (const k of ['OPENROUTER_API_KEY', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) {
      assert.match(y, new RegExp(`${k}: \\$\\{\\{ secrets\\.${k} \\}\\}`), `${wf}: ${k}`);
    }
  }
});
