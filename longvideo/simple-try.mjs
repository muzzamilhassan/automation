// Local look at the simple explainer, nothing is uploaded:
//   node longvideo/simple-try.mjs short <number of the finished Short> <outdir> [--stills]
//   node longvideo/simple-try.mjs long <script.json> <outdir> [--stills] [--no-ai]
//   node longvideo/simple-try.mjs thumbs <outdir>
// --silent = made-up word times instead of a voice (the free Achird allowance is 10 requests a day for each model)
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from '../lib/env.mjs';
import { renderSimpleEpisode, renderSimpleShort, renderSimpleThumb } from '../lib/simple-render.mjs';
import { SIMPLE_SHORTS } from '../lib/simple-short-bank.mjs';
import { simpleShortScript } from '../lib/simple-short.mjs';

loadEnv();
const [what, a, b] = process.argv.slice(2); const stills = process.argv.includes('--stills');
// about the pace of the real voice: 156 words a minute, a breath after each sentence
const silent = async ({ parts, out, lead = 0.5, partGap = 0.9 }) => {
  const lines = []; let at = lead;
  for (const [si, p] of parts.entries()) { for (const say of p.says) { let t = 0; const words = say.split(/\s+/).map((w) => { const d = 130 + w.length * 42; const x = { w, t0: t, t1: t + d - 20 }; t += d; return x; }); lines.push({ si, say, i: lines.length, startMs: Math.round(at * 1000), ms: t, words }); at += t / 1000 + 0.45; } at += partGap; }
  const { wavHead } = await import('../lib/google-voice.mjs'); const n = Math.ceil(at * 48000) * 2; fs.writeFileSync(out, Buffer.concat([wavHead(n), Buffer.alloc(n)]));
  return { voice: 'silent', lines, totalMs: Math.round(at * 1000) };
};
const google = process.argv.includes('--silent') ? silent : undefined;
const kit = { label: 'Behind The AI Bill' };
// one picture shortly before the end of every scene
const frames = stills ? (p) => p.scenes.map((s) => Math.max(0, s.f1 - 12)) : null;
if (what === 'short') console.log(await renderSimpleShort({ kit, script: simpleShortScript(SIMPLE_SHORTS[Number(a)], 'simple-bank'), workDir: b, frames, google }).then((r) => r.file || r.total));
else if (what === 'long') {
  const { callScriptBrain } = await import('../youtube-engine.mjs');
  const { isDiagramPlanReply } = await import('../lib/diagram-episode.mjs');
  const call = process.argv.includes('--no-ai') ? null : async (prompt) => { const r = await callScriptBrain({ slug: 'yt-bot', jobId: 'simple-try', prompt, isValidJson: isDiagramPlanReply, maxAttempts: 2, suffix: '\nReply with the raw JSON object ONLY.' }); return r.ok ? r.parsed : null; };
  console.log(await renderSimpleEpisode({ kit, script: JSON.parse(fs.readFileSync(a, 'utf8')), workDir: b, call, frames, google, gapMs: 1500 }).then((r) => r.final || r.total));
} else if (what === 'thumbs') { fs.mkdirSync(a, { recursive: true }); for (const [i, s] of SIMPLE_SHORTS.entries()) if (i < 12) fs.writeFileSync(path.join(a, `${i}.jpg`), await renderSimpleThumb(s.title, { text: s.thumb || '' })); }
