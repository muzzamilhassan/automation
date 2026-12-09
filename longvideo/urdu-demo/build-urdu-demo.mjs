// URDU DEMO — built entirely by us (no Gemini/Groq planner): we write the script AND the
// scene plan, Edge speaks the Urdu script, and the captions show ROMAN URDU
// ("kya haal hain apka"), which is what the owner asked for.
//
//   node longvideo/urdu-demo/build-urdu-demo.mjs            # build the props + render
//   node longvideo/urdu-demo/build-urdu-demo.mjs --props    # only build the props json
//
// Output: longvideo/out/urdu-demo/episode.mp4
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const PUBLIC = path.join(ROOT, 'explainer', 'public');
const OUT_DIR = path.join(ROOT, 'longvideo', 'out', 'urdu-demo');
const PROPS = path.join(PUBLIC, 'lf-urdu-demo.json');

// ------------------------------------------------------------------ the script
// Every line carries BOTH: `urdu` for the voice (correct pronunciation) and `roman` for
// the captions (what a Pakistani viewer reads). Word counts must match 1:1.
const BEATS = [
  {
    title: 'Khana aa gaya',
    label: 'ORDER DELIVERED',
    lines: [
      { urdu: 'علی نے اپنے فون سے کھانا آرڈر کیا', roman: 'Ali ne apne phone se khana order kiya' },
      { urdu: 'پندرہ منٹ میں کھانا دروازے پر تھا', roman: 'pandrah minute mein khana darwaze par tha' },
    ],
  },
  {
    title: 'Lekin kaise?',
    label: 'SAWAL YEH HAI',
    lines: [
      { urdu: 'لیکن یہ کھانا بنانے والے ریستوران تک کیسے پہنچا', roman: 'lekin yeh khana banane wale restaurant tak kaise pohancha' },
    ],
  },
  {
    title: 'Ek asaan jawab',
    label: 'SIRF 3 QADAM',
    lines: [
      { urdu: 'اسی سوال کا جواب سمجھ لیں تو سب کچھ آسان ہو جاتا ہے', roman: 'isi sawal ka jawab samajh lein to sab kuch asaan ho jata hai' },
      { urdu: 'ہر ایپ تین کام کرتی ہے', roman: 'har app teen kaam karti hai' },
      { urdu: 'پوچھتی ہے جواب لیتی ہے اور نتیجہ دکھاتی ہے', roman: 'poochti hai jawab leti hai aur nateeja dikhati hai' },
      { urdu: 'یہی تین قدم ہر جگہ دہرائے جاتے ہیں', roman: 'yahi teen qadam har jagah dohraye jate hain' },
    ],
  },
  {
    title: 'Pehla qadam',
    label: '1. POOCHNA',
    lines: [
      { urdu: 'پہلا قدم سوال بھیجنا', roman: 'pehla qadam sawal bhejna' },
      { urdu: 'ایپ ریستوران کو بتاتی ہے کہ کیا چاہیے', roman: 'app restaurant ko batati hai ke kya chahiye' },
    ],
  },
  {
    title: 'Doosra qadam',
    label: '2. JAWAB',
    lines: [
      { urdu: 'دوسرا قدم جواب واپس آنا', roman: 'doosra qadam jawab wapas aana' },
      { urdu: 'ریستوران بتاتا ہے کہ کھانا تیار ہے یا نہیں', roman: 'restaurant batata hai ke khana tayyar hai ya nahin' },
    ],
  },
  {
    title: 'Teesra qadam',
    label: '3. NATEEJA',
    lines: [
      { urdu: 'تیسرا قدم نتیجہ صارف تک پہنچانا', roman: 'teesra qadam nateeja sarif tak pohanchana' },
      { urdu: 'اور بس یہی ایک رابطہ ہے', roman: 'aur bas yahi ek rabta hai' },
    ],
  },
  {
    title: 'Ab aap jaante hain',
    label: 'YAHI API HAI',
    lines: [
      { urdu: 'اب اگلی بار جب کوئی کہے کہ رابطہ نہیں بن رہا', roman: 'ab agli bar jab koi kahe ke rabta nahin ban raha' },
      { urdu: 'آپ کو پتہ ہوگا کہ مسئلہ کہاں ہے', roman: 'aap ko pata hoga ke masla kahan hai' },
    ],
  },
];

const FPS = 30;
const W = 1920, H = 1080;
const LEAD_MS = 600;       // silence before the first word of a beat
const PAD_MS = 900;        // hold after the last word before the next beat

// ------------------------------------------------------------------ 1. voice
function voice() {
  const flat = [];
  BEATS.forEach((b, bi) => b.lines.forEach((l, li) => flat.push({ i: flat.length, urdu: l.urdu, roman: l.roman, bi, li })));
  const inFile = path.join(HERE, '.lines.json');
  fs.writeFileSync(inFile, JSON.stringify(flat.map(({ i, urdu, roman }) => ({ i, urdu, roman })), null, 2), 'utf8');
  console.log(`[urdu] voicing ${flat.length} lines…`);
  const r = spawnSync('python', [path.join(HERE, 'urdu-tts.py'), inFile], { encoding: 'utf8', maxBuffer: 32 << 20 });
  if (r.status !== 0) { console.error(r.stderr || r.stdout); throw new Error('urdu TTS failed'); }
  const timed = JSON.parse(r.stdout);
  const errors = (r.stderr || '').split('\n').filter((l) => l.includes('[urdu-tts]'));
  errors.slice(-3).forEach((l) => console.log('  ', l.trim()));
  return flat.map((f, k) => ({ ...f, ...timed[k] }));
}

// ------------------------------------------------------------------ 2. timeline
function build(voiced) {
  const scenes = [];
  const lines = [];
  let cursor = 0;
  BEATS.forEach((b, bi) => {
    const mine = voiced.filter((v) => v.bi === bi);
    const startMs = cursor + LEAD_MS;
    let t = startMs;
    for (const v of mine) {
      lines.push({ audio: v.audio, startMs: t, ms: v.ms, words: v.words });
      t += v.ms + 260; // a breath between sentences
    }
    const endMs = t + PAD_MS;
    scenes.push({
      n: bi + 1,
      total: BEATS.length,
      title: b.title,
      startMs,
      endMs,
      ...(bi === 0 ? { badge: '01' } : {}),
      show: {
        kind: 'paper',
        // '' = no title on the card: the beat headline at the top already says it
        title: '',
        label: b.label,
        // the paper card carries the Roman line of the beat, so the card and the caption agree
        lines: mine.map((v) => v.words.map((w) => w.w).join(' ')).slice(0, 3),
      },
    });
    cursor = endMs;
  });
  return {
    title: 'API kya hai — 3 qadam',
    fps: FPS, width: W, height: H, totalMs: cursor + 1200,
    theme: { bg: '#0A1622', accent: '#E8B04B', label: 'URDU DEMO' },
    scenes,
    lines: lines.map(({ audio, startMs, ms, words }) => ({ audio, startMs, ms, words })),
    music: null,
  };
}

// ------------------------------------------------------------------ 3. render
const propsOnly = process.argv.includes('--props');
const voiced = voice();
const doc = build(voiced);
fs.writeFileSync(PROPS, JSON.stringify({ doc }, null, 2), 'utf8');
console.log(`[urdu] props -> ${PROPS}`);
console.log(`[urdu] ${doc.scenes.length} beats, ${doc.lines.length} lines, ${(doc.totalMs / 60000).toFixed(2)} min`);

if (!propsOnly) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const out = path.join(OUT_DIR, 'episode.mp4');
  console.log('[urdu] rendering…');
  const r = spawnSync('npx', ['remotion', 'render', 'remotion/image-doc/index.ts', 'ImageDoc', out,
    `--props=${PROPS}`, '--concurrency=2', '--timeout=300000'], { cwd: path.join(ROOT, 'explainer'), stdio: 'inherit', shell: true });
  if (r.status !== 0) throw new Error('render failed');
  console.log('[urdu] done ->', out);
}
