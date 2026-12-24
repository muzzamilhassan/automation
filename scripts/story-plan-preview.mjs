#!/usr/bin/env node
// M3 preview (24 Dec): one REAL Story Plan (4 hook concepts → code gates → judge → choice) for a demo script, so the
// owner can see concept quality before the first stored plan. Facts = the script's own sentences (the hook may only
// promise what the script says). Nothing is stored; the record is printed and written to --out.
//   AI_ONLY_PROVIDERS=cloudflare node scripts/story-plan-preview.mjs [script.json] [--slug yt-bot] [--out story-plan-preview.json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeStoryPlan, hookGrammar } from '../lib/story-plan.mjs';
import { makeRouteCall } from '../lib/story-plan-shadow.mjs';
import { sentences } from '../lib/fact-pack.mjs';
import { docStoryPlan } from '../lib/doc-template.mjs';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const scriptFile = args.find((a, i) => !a.startsWith('--') && !String(args[i - 1] || '').startsWith('--')) || 'longvideo/diagram-demo/ytbot-who-pays.script.json';
const slug = opt('slug', 'yt-bot');
const out = opt('out', 'story-plan-preview.json');

const script = JSON.parse(fs.readFileSync(path.resolve(ROOT, scriptFile), 'utf8'));
const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'yt-mcp', 'studio-channels.json'), 'utf8'));
const entry = (reg.channels || []).find((c) => c.slug === slug) || {};
const kit = { label: entry.label || entry.kit?.label || slug, niche: entry.niche || entry.kit?.niche || '', audience: entry.kit?.audience || '' };

// the channel's own doc template, as the doc lane passes it (hookGrammar(meta, pres, docStoryPlan(meta)))
const templateId = opt('template', entry.kit?.templateId || entry.kit?.docTemplate || null);
const meta = templateId ? REGISTRY_META[templateId] || null : null;

const text = [script.intro, ...(script.chapters || []).map((c) => c.text), script.outro].filter(Boolean).join(' ');
const facts = sentences(text).map((t, i) => ({ n: i + 1, text: t }));
const pack = { facts, corpus: text };

const rec = await makeStoryPlan({
  call: makeRouteCall({ slug, jobId: `story-plan-preview:${slug}`, attemptMs: 75000 }),
  inputs: { topic: script.title, channel: kit.label, niche: kit.niche, audience: kit.audience, brief: null, pack, grammar: hookGrammar(meta, {}, meta ? docStoryPlan(meta) : null), recent: {} },
  mode: 'shadow', requestedMode: 'shadow', budgetMs: 240000,
});

const line = (s) => console.log(s);
line(`[preview] template ${templateId || 'none'} → hook scene types ${JSON.stringify(hookGrammar(meta, {}, meta ? docStoryPlan(meta) : null).scene_types)}`);
line(`[preview] "${script.title}" (${slug}) — status ${rec.status}${rec.reason ? ` (${rec.reason})` : ''}; ${facts.length} facts; calls ${JSON.stringify(rec.calls)}; providers ${JSON.stringify(rec.providers)}`);
for (const c of rec.concepts || []) {
  line(`\n[preview] ${c.pass ? 'PASS' : 'fail'} · ${c.technique} · id ${c.id}`);
  line(`  audio:  ${c.audio || ''}`);
  line(`  visual: ${typeof c.visual === 'object' ? JSON.stringify(c.visual) : c.visual || ''}`);
  line(`  text:   ${c.onscreen_text?.text || ''}${c.onscreen_text?.at_word ? ` (on the word "${c.onscreen_text.at_word}")` : ''}`);
  line(`  promise: ${c.promise || ''} → paid off in chapter ${c.payoff?.chapter ?? '?'} by ${(c.payoff?.fact_ids || []).join(', ') || 'no fact'}`);
  line(`  title angle: ${c.title_angle || ''} | thumb: ${c.thumb_text || ''}`);
  if (!c.pass) line(`  failed: ${(c.reasons || []).join('; ')}`);
}
line(`\n[preview] judge: ${rec.judge ? JSON.stringify(rec.judge).slice(0, 300) : 'none'}`);
line(`[preview] chosen: ${rec.chosen || 'none'} (${rec.chosen_technique || '-'}) — ${rec.chosen_reason || ''}`);
fs.writeFileSync(out, JSON.stringify(rec, null, 2));
process.exit(rec.status === 'failed' ? 1 : 0);
