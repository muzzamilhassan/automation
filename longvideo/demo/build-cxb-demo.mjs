// ENGLISH DEMO in the Cloud X Berry visual language (white paper, violet accent, fade only).
//   node longvideo/demo/build-cxb-demo.mjs            # voice + props + render
//   node longvideo/demo/build-cxb-demo.mjs --props    # no render
//
// Visual rules come from research/cxb-reference-blueprint-2026-12-10.md.
// No captions on screen: in this style the voice explains and the frame shows the idea.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const PUBLIC = path.join(ROOT, 'explainer', 'public');
const OUT_DIR = path.join(ROOT, 'longvideo', 'out', 'cxb-demo');
const PROPS = path.join(PUBLIC, 'lf-cxb-demo.json');
const VOICE = process.env.DEMO_VOICE || 'en-US-AndrewNeural';
const TAIL = 0.8;

const BEATS = [
  {
    t: 'title',
    kicker: 'System design, one step at a time',
    headline: 'What happens when you press Log in',
    line: 'You press one button. Behind it, four separate services wake up.',
  },
  {
    t: 'mockup',
    kicker: '01  The button',
    headline: 'The only part you ever see',
    url: 'app.example.com/login',
    brand: 'Welcome back',
    blurb: 'Sign in to continue to your account.',
    email: 'you@example.com',
    password: '••••••••••',
    cta: 'Log in',
    line: 'This is the only part you ever see. An email field, a password field, and one button.',
  },
  {
    t: 'map',
    kicker: '02  The route',
    headline: 'Your request has a path',
    colLabels: ['Browser', 'Edge', 'Services', 'Data'],
    cols: [
      [{ text: 'Browser', colour: 'ink' }],
      [{ text: 'API gateway', colour: 'violet' }],
      [{ text: 'Auth service', colour: 'blue' }, { text: 'Sessions', colour: 'green' }, { text: 'Email', colour: 'fuchsia' }],
      [{ text: 'Sessions DB', colour: 'green' }],
    ],
    links: [[0, 0, 1, 0], [1, 0, 2, 0], [1, 0, 2, 1], [1, 0, 2, 2], [2, 1, 3, 0]],
    legend: [
      { text: 'A message', colour: 'ink' },
      { text: 'A service', colour: 'blue' },
      { text: 'Stored state', colour: 'green' },
    ],
    line: 'Your browser sends one small message to the gateway, and the gateway decides who should answer.',
  },
  {
    t: 'tree',
    kicker: '03  The work',
    headline: 'Five things happen inside',
    root: 'Log in',
    kids: [
      { text: 'Validate the email', colour: 'green', note: 'format' },
      { text: 'Check the password', colour: 'blue', note: 'hash' },
      { text: 'Create a session', colour: 'violet', note: '15 min' },
      { text: 'Sign an access token', colour: 'fuchsia', note: 'jwt' },
      { text: 'Set a secure cookie', colour: 'orange', note: 'httpOnly' },
    ],
    line: 'Inside the auth service, five things happen, one after another. Validate the email, check the password, create a session, sign a token, and set a cookie.',
  },
  {
    t: 'compare',
    kicker: '04  The choice',
    headline: 'Two ways to stay signed in',
    left: { title: 'Session cookie', colour: 'blue', rows: ['The server keeps the state', 'You can revoke it instantly', 'One extra lookup per request'] },
    right: { title: 'JWT', colour: 'violet', rows: ['The client carries the state', 'No lookup in the path', 'Revoking is painful'] },
    line: 'You can keep that state on the server, or hand it to the client. Both work, but they fail differently.',
  },
  {
    t: 'bars',
    kicker: '05  The cost',
    headline: 'Most of the time is the password hash',
    bars: [
      { label: 'Network', v: 60, colour: 'blue' },
      { label: 'Gateway', v: 20, colour: 'violet' },
      { label: 'Password hash', v: 140, colour: 'orange' },
      { label: 'Database', v: 40, colour: 'green' },
    ],
    line: 'Most of those milliseconds are not the network. They are the password hash.',
  },
  {
    t: 'recap',
    kicker: '06  The recap',
    headline: 'Six steps, one button',
    items: [
      { text: 'Press log in', colour: 'ink' },
      { text: 'Gateway routes', colour: 'violet' },
      { text: 'Auth checks', colour: 'blue' },
      { text: 'Session saved', colour: 'green' },
      { text: 'Token signed', colour: 'fuchsia' },
      { text: 'Cookie set', colour: 'orange' },
    ],
    line: 'Six steps you never see. That is the whole trip.',
  },
  {
    t: 'end',
    headline: "That's the whole trip.",
    sub: 'Six steps, one button.',
    line: 'Six steps, one button.',
  },
];

function voice() {
  const dir = 'cxb-demo';
  const lines = BEATS.map((b, i) => ({ i, urdu: b.line, roman: b.line }));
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

const scenes = [];
const starts = [];
const durs = [];
const audio = [];
let t = 0.35;
BEATS.forEach((b, i) => {
  const v = timed[i];
  const { line, ...visual } = b;
  scenes.push(visual);
  starts.push(Math.round(t * 100) / 100);
  const d = Math.round((v.ms / 1000 + TAIL) * 100) / 100;
  durs.push(d);
  audio.push(v.audio);
  t += d;
});

const doc = { scenes, starts, durs, audio };
fs.writeFileSync(PROPS, JSON.stringify(doc, null, 2), 'utf8');
console.log(`[cxb] ${scenes.length} scenes, ${t.toFixed(1)} s -> ${PROPS}`);

if (!propsOnly) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const out = path.join(OUT_DIR, 'cxb-style-demo.mp4');
  console.log('[cxb] rendering…');
  const r = spawnSync('npx', ['remotion', 'render', 'remotion/index.ts', 'CxbDeck', out,
    `--props=${PROPS}`, '--concurrency=2', '--timeout=300000'], { cwd: path.join(ROOT, 'explainer'), stdio: 'inherit', shell: true });
  if (r.status !== 0) throw new Error('render failed');
  console.log('[cxb] done ->', out);
}
