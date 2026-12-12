// Build the white-editorial deck from a PLAN FILE, not from code.
//   node longvideo/demo/build-cxb-demo.mjs                 # validate + voice + props + render
//   node longvideo/demo/build-cxb-demo.mjs --props         # no render
//   node longvideo/demo/build-cxb-demo.mjs --plan=path.json
//
// The plan is the template's input. Today longvideo/demo/plan.json is hand-written; when the
// template goes live an LLM writes the same JSON from a script, and lib/cxb-plan.mjs is what
// stops a malformed plan from reaching the renderer.
//
// Visual rules: research/cxb-reference-blueprint-2026-12-10.md.
// No captions on screen — in this style the voice explains and the frame shows the idea.
// Each scene carries its TTS word timings, so the deck can time every element to the voice.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validatePlan, normalisePlan } from '../../lib/cxb-plan.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const PUBLIC = path.join(ROOT, 'explainer', 'public');
const OUT_DIR = path.join(ROOT, 'longvideo', 'out', 'cxb-demo');
const PROPS = path.join(PUBLIC, 'lf-cxb-demo.json');
const TAIL = 0.8;

const planArg = process.argv.find((a) => a.startsWith('--plan='));
const PLAN_PATH = planArg ? path.resolve(planArg.slice(7)) : path.join(HERE, 'plan.json');

// ---------------------------------------------------------------- 1. validate
const raw = JSON.parse(fs.readFileSync(PLAN_PATH, 'utf8'));
const { ok, errors, warnings } = validatePlan(raw);
warnings.forEach((w) => console.log(`[cxb] warn  ${w}`));
if (!ok) {
  errors.forEach((e) => console.error(`[cxb] ERROR ${e}`));
  throw new Error(`plan rejected: ${errors.length} error(s) in ${path.basename(PLAN_PATH)}`);
}
const PLAN = normalisePlan(raw);
const BEATS = PLAN.scenes;
const VOICE = process.env.DEMO_VOICE || PLAN.voice || 'en-US-AndrewNeural';
console.log(`[cxb] plan ok — ${BEATS.length} scenes, template ${PLAN.template}`);

// ---------------------------------------------------------------- 2. voice
function voice() {
  const dir = 'cxb-demo';
  const lines = BEATS.map((b, i) => ({ i, urdu: b.line || '', roman: b.line || '' }));
  const inFile = path.join(HERE, '.lines.json');
  fs.writeFileSync(inFile, JSON.stringify(lines, null, 2), 'utf8');
  console.log(`[cxb] voicing ${lines.length} lines with ${VOICE}…`);
  const r = spawnSync('python', [path.join(ROOT, 'longvideo', 'urdu-demo', 'urdu-tts.py'), inFile], {
    encoding: 'utf8', maxBuffer: 32 << 20, env: { ...process.env, URDU_DIR: dir, URDU_VOICE: VOICE },
  });
  if (r.status !== 0) { console.error(r.stderr || r.stdout); throw new Error('TTS failed'); }
  fs.unlinkSync(inFile);
  return JSON.parse(r.stdout);
}

const propsOnly = process.argv.includes('--props');
const timed = voice();

// ---------------------------------------------------------------- 3. timing
const scenes = [];
const starts = [];
const durs = [];
const audio = [];
let t = 0.35;
BEATS.forEach((b, i) => {
  const v = timed[i];
  const { line, ...visual } = b;
  // word timings (ms) let every element land ON the word that names it
  scenes.push({ ...visual, words: v.words || [] });
  starts.push(Math.round(t * 100) / 100);
  const d = Math.round((v.ms / 1000 + TAIL) * 100) / 100;
  durs.push(d);
  audio.push(v.audio);
  t += d;
});

const doc = { template: PLAN.template, fps: PLAN.fps || 30, scenes, starts, durs, audio };
fs.writeFileSync(PROPS, JSON.stringify(doc, null, 2), 'utf8');
console.log(`[cxb] ${scenes.length} scenes, ${t.toFixed(1)} s -> ${PROPS}`);

// ---------------------------------------------------------------- 4. render
if (!propsOnly) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const out = path.join(OUT_DIR, 'cxb-style-demo.mp4');
  // one tab only: a 3D scene opens a WebGL context, and two tabs racing for them can deadlock
  const has3D = scenes.some((s) => s.t === 'three');
  console.log('[cxb] rendering…');
  const r = spawnSync('npx', ['remotion', 'render', 'remotion/index.ts', 'CxbDeck', out,
    `--props=${PROPS}`, `--concurrency=${has3D ? 1 : 2}`, '--timeout=300000'], { cwd: path.join(ROOT, 'explainer'), stdio: 'inherit', shell: true });
  if (r.status !== 0) throw new Error('render failed');
  console.log('[cxb] done ->', out);
}
