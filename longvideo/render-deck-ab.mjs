#!/usr/bin/env node
// T1a A/B (docs/qa/motion-floor-t1a-qa.md row 7): re-render the SAME editorial deck — same AI scene plan, same voice,
// same timings — with the in-scene timing (spreadUntil: spread cues + compare rows one per beat) removed.
// Each dry run re-plans its scenes with the AI, so two separate runs are never comparable; this one is.
//
//   node longvideo/render-deck-ab.mjs <slug> <out.mp4>
//
// Reads explainer/public/lf-<slug>-diagram.json (written by lib/diagram-episode.mjs during the dry run), writes
// lf-<slug>-diagram-nospread.json beside it, renders CxbDeck. Test-only: used by diagram-dryrun.yml (ab_spread=1).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const [slug, out] = process.argv.slice(2);
if (!slug || !out) { console.error('usage: render-deck-ab.mjs <slug> <out.mp4>'); process.exit(2); }
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXPL = path.join(ROOT, 'explainer');
const src = path.join(EXPL, 'public', `lf-${slug}-diagram.json`);
const props = JSON.parse(fs.readFileSync(src, 'utf8'));
if (!Array.isArray(props.scenes)) { console.error('[ab] not an editorial deck props file'); process.exit(1); }
const marked = props.scenes.filter((s) => 'spreadUntil' in s).length;
if (!marked) { console.error('[ab] no scene carries spreadUntil — the A side has no T1a timing to remove'); process.exit(1); }
const stripped = { ...props, scenes: props.scenes.map(({ spreadUntil, ...rest }) => rest) };
const dst = path.join(EXPL, 'public', `lf-${slug}-diagram-nospread.json`);
fs.writeFileSync(dst, JSON.stringify(stripped));
console.log(`[ab] ${props.scenes.length} scenes, ${marked} with spreadUntil — rendering the same plan without them`);
const args = ['remotion', 'render', 'remotion/index.ts', 'CxbDeck', path.resolve(out), `--props=${dst}`, '--concurrency=2', '--timeout=300000'];
const r = spawnSync('npx', args, { cwd: EXPL, stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(r.status ?? 1);
