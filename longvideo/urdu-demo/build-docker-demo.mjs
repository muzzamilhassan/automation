// DOCKER KYA HAI — the A+B+C template in action, in Urdu, twice: with faces and without.
//
//   node longvideo/urdu-demo/build-docker-demo.mjs            # both cuts + render
//   node longvideo/urdu-demo/build-docker-demo.mjs --props    # props only, no render
//
// A = dark minimalist tech shell (TechVideo: title/statement/terminal/code/end)
// B = system diagram (flow, containers, versus)
// C = code focus (Dockerfile, line reveal + highlighted line)
//
// Voice: Urdu script -> Edge ur-PK-AsadNeural. Captions: ROMAN URDU.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const PUBLIC = path.join(ROOT, 'explainer', 'public');
const OUT_DIR = path.join(ROOT, 'longvideo', 'out', 'docker-demo');
const FPS = 30;

// ---------------------------------------------------------------- the episode
// One narration sentence per scene, so each scene owns one audio file and one caption track.
const BEATS = [
  {
    visual: { t: 'title', headline: 'Docker kya hai?', sub: '3 MINUTE MEIN' },
    urdu: 'ڈاکر کیا ہے، آج ہم آسان طریقے سے سمجھیں',
    roman: 'Docker kya hai, aaj hum asaan tareeqe se samajhein',
  },
  {
    visual: { t: 'statement', headline: 'Aap ka code chalta hai', sub: 'AAP KE COMPUTER PAR' },
    urdu: 'ایک دن آپ کا کوڈ کمپیوٹر پر چلتا ہے',
    roman: 'ek din aap ka code computer par chalta hai',
  },
  {
    visual: { t: 'figure', accent: 'mint', img: 'faces/ali.png', name: 'Ali', role: 'DEVELOPER', quote: 'Mere laptop pe to chalta hai' },
    fallback: { t: 'statement', accent: 'red', headline: 'Mere laptop pe chalta hai', sub: 'SERVER PAR NAHIN' },
    urdu: 'لیکن سرور پر وہی کوڈ فیل ہو جاتا ہے',
    roman: 'lekin server par wahi code fail ho jata hai',
  },
  {
    visual: { t: 'statement', headline: 'Har developer ke sath', sub: 'YEH NORMAL HAI' },
    urdu: 'یہ مسئلہ ہر ڈویلپر کے ساتھ ہوتا ہے',
    roman: 'yeh masla har developer ke sath hota hai',
  },
  {
    visual: { t: 'flow', label: 'DO ALAG JAGAH', nodes: ['Aap ka computer', 'Server'], caption: 'Wahi code, mukhtalif mahol' },
    urdu: 'وجہ سادہ ہے، ماحول مختلف ہوتا ہے',
    roman: 'wajah sada hai, mahol mukhtalif hota hai',
  },
  {
    visual: { t: 'statement', headline: 'Docker ek dibba hai', sub: 'EK BOX' },
    urdu: 'ڈاکر ایک ڈبہ ہے',
    roman: 'Docker ek dibba hai',
  },
  {
    visual: { t: 'containers', label: 'EK HOST, TEEN DABBE', items: ['App', 'Database', 'Cache'] },
    urdu: 'اس ڈبے میں آپ کی ایپ اور اس کا سارا سامان بند ہوتا ہے',
    roman: 'is dibbe mein aap ki app aur us ka sara saman band hota hai',
  },
  {
    visual: {
      t: 'codefocus', label: 'DOCKERFILE', file: 'Dockerfile', highlight: 1,
      code: ['# meri app ka dibba', 'FROM node:20-alpine', 'WORKDIR /app', 'COPY package.json .', 'RUN npm install', 'COPY . .', 'EXPOSE 3000', 'CMD ["node", "index.js"]'],
      callout: 'bas itni si file',
    },
    urdu: 'ایک چھوٹی فائل بتاتی ہے کہ ڈبہ کیسے بنانا ہے',
    roman: 'ek choti file batati hai ke dibba kaise banana hai',
  },
  {
    visual: { t: 'terminal', termTitle: 'terminal', lines: ['docker build -t meri-app .', 'docker run -p 3000:3000 meri-app'] },
    urdu: 'پھر ایک کمانڈ سے وہ ڈبہ بن جاتا ہے',
    roman: 'phir ek command se woh dibba ban jata hai',
  },
  {
    visual: { t: 'flow', label: 'TEEN QADAM', nodes: ['Dockerfile', 'Image', 'Container'], caption: 'Recipe se cake tak' },
    urdu: 'بنے ہوئے ڈبے کو امیج کہتے ہیں',
    roman: 'bane hue dibbe ko image kehte hain',
  },
  {
    visual: { t: 'flow', label: 'CHALANE PAR', nodes: ['Image', 'Container'] },
    urdu: 'امیج کو چلائیں تو کنٹینر بنتا ہے',
    roman: 'image ko chalayein to container banta hai',
  },
  {
    visual: {
      t: 'versus', accent: 'mint', label: 'FARQ KYA HAI',
      a: 'VIRTUAL MACHINE', aRows: ['poora OS andar hota hai', 'boot hone mein minute lagta hai', 'har VM alag bhaari'],
      b: 'CONTAINER', bRows: ['sirf app aur uski libraries', 'seconds mein start', 'kernel share karta hai'],
    },
    urdu: 'ورچوئل مشین بھاری ہے، کنٹینر ہلکا ہے',
    roman: 'virtual machine bhari hai, container halka hai',
  },
  {
    visual: { t: 'containers', label: 'SHARED KERNEL', items: ['App', 'App', 'App'], kernel: true },
    urdu: 'سب کنٹینر ایک ہی کرنل بانٹتے ہیں',
    roman: 'sab container ek hi kernel baantte hain',
  },
  {
    visual: { t: 'figure', accent: 'mint', img: 'faces/ayesha.png', name: 'Ayesha', role: 'DEVOPS', quote: 'Seconds, minutes nahin' },
    fallback: { t: 'statement', accent: 'mint', headline: 'Seconds, minutes nahin', sub: 'ISI LIYE CONTAINER FAST HAI' },
    urdu: 'اسی لیے کنٹینر سیکنڈوں میں شروع ہوتا ہے',
    roman: 'isi liye container seconds mein shuru hota hai',
  },
  {
    visual: { t: 'statement', headline: 'Har jagah ek jaisa', sub: 'YEH DOCKER HAI' },
    urdu: 'اب آپ کا کوڈ ہر جگہ ایک جیسا چلتا ہے',
    roman: 'ab aap ka code har jagah ek jaisa chalta hai',
  },
  {
    visual: { t: 'end', headline: 'Shukriya', sub: 'NEXT: CODE SHARE KARNA' },
    urdu: 'اگلی بار ہم کوڈ شیئر کرنے پر بات کریں گے',
    roman: 'agli bar hum code share karne par baat karein ge',
  },
];

const LEAD = 0.55;   // quiet before the first word
const TAIL = 0.75;   // hold after the last word

const voiced = new Map();
function voice(tag) {
  if (voiced.has(tag)) return voiced.get(tag);
  const dir = `${tag}-demo`;
  const lines = BEATS.map((b, i) => ({ i, urdu: b.urdu, roman: b.roman }));
  const inFile = path.join(HERE, `.lines-${tag}.json`);
  fs.writeFileSync(inFile, JSON.stringify(lines, null, 2), 'utf8');
  console.log(`[${tag}] voicing ${lines.length} lines…`);
  const r = spawnSync('python', [path.join(HERE, 'urdu-tts.py'), inFile], {
    encoding: 'utf8', maxBuffer: 32 << 20, env: { ...process.env, URDU_DIR: dir },
  });
  if (r.status !== 0) { console.error(r.stderr || r.stdout); throw new Error('TTS failed'); }
  fs.unlinkSync(inFile);
  const out = JSON.parse(r.stdout);
  voiced.set(tag, out);
  return out;
}

function props(tag, faces) {
  const timed = voice(tag);
  const scenes = [];
  const starts = [];
  const durs = [];
  const sceneWords = [];
  const sceneAudio = [];
  let t = 0.4;
  BEATS.forEach((b, i) => {
    const v = timed[i];
    const vis = !faces && b.fallback ? b.fallback : b.visual;
    scenes.push(vis);
    starts.push(Math.round(t * 100) / 100);
    const d = Math.round((v.ms / 1000 + TAIL) * 100) / 100;
    durs.push(d);
    sceneWords.push(v.words);
    sceneAudio.push(v.audio);
    t += d;
  });
  return {
    scenes, starts, durs, sceneWords, sceneAudio, music: null,
    _total: Math.round(t * 100) / 100,
  };
}

const propsOnly = process.argv.includes('--props');
const CUTS = [
  { tag: 'docker', faces: true, file: 'docker-faces' },
  { tag: 'docker', faces: false, file: 'docker-nofaces' },
];

for (const cut of CUTS) {
  // both cuts share one voice track, so only voice on the first pass
  const p = props(cut.tag, cut.faces);
  const total = p._total;
  delete p._total;
  const propsPath = path.join(PUBLIC, `lf-${cut.file}.json`);
  fs.writeFileSync(propsPath, JSON.stringify(p, null, 2), 'utf8');
  console.log(`[${cut.tag}] ${cut.file}: ${p.scenes.length} scenes, ${total.toFixed(1)} s -> ${propsPath}`);

  if (!propsOnly) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const out = path.join(OUT_DIR, `${cut.file}.mp4`);
    console.log(`[${cut.tag}] rendering ${cut.file}…`);
    const r = spawnSync('npx', ['remotion', 'render', 'remotion/index.ts', 'TechVideo', out,
      `--props=${propsPath}`, '--concurrency=2', '--timeout=300000'], { cwd: path.join(ROOT, 'explainer'), stdio: 'inherit', shell: true });
    if (r.status !== 0) throw new Error(`render failed: ${cut.file}`);
    console.log(`[${cut.tag}] done -> ${out}`);
  }
}
