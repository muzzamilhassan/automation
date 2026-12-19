#!/usr/bin/env node
// M0 labelling page — a local-only server for the owner to label sampled shots (spec B4–B6).
//
//   node scripts/visual-baseline-label.mjs --dir <output dir of visual-baseline.mjs> [--port 4785]
//
// Binds to 127.0.0.1 only. Every answer is written to <dir>/labels.json the moment it is clicked
// (temp file + rename), so closing the page loses nothing. Nothing leaves this laptop.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const DIR = path.resolve(arg('dir', '.'));
const PORT = +arg('port', 4785);
const LABELS = path.join(DIR, 'labels.json');
const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));

const CHANNEL = { 'yt-bot': 'Behind The AI Bill', 'debt-free-doctrine': 'Debt-Free Doctrine', 'investors-compass': "Investor's Compass", 'money-rulebook': 'The Money Rulebook', quotequarry: 'Quote Quarry' };
const SHOT_ANSWERS = ['fits', 'partly', 'no', 'cant'];
const SAME_ANSWERS = ['yes', 'partly', 'no'];

function readLabels() {
  try { return JSON.parse(fs.readFileSync(LABELS, 'utf8')); } catch { return { shots: {}, hooks: {} }; }
}
function writeLabels(l) {
  l.updatedAt = new Date().toISOString();
  const tmp = `${LABELS}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(l, null, 1));
  fs.renameSync(tmp, LABELS);
}

/** Validates one answer; returns an error string or null. */
function applyLabel(l, body) {
  const { kind, key, field, value } = body || {};
  if (kind === 'shot') {
    const [vid, i] = String(key).split('#');
    const v = manifest.videos.find((x) => x.id === vid);
    if (!v || !v.sample.some((s) => String(s.i) === i)) return 'unknown shot';
    if (field === 'fit' && !SHOT_ANSWERS.includes(value)) return 'bad answer';
    if (field !== 'fit' && field !== 'note') return 'bad field';
    (l.shots[key] ||= {})[field] = field === 'note' ? String(value).slice(0, 500) : value;
    return null;
  }
  if (kind === 'hook') {
    if (!manifest.videos.some((x) => x.id === key)) return 'unknown video';
    if (field === 'stay' && !(Number.isInteger(value) && value >= 1 && value <= 5)) return 'bad score';
    if (field === 'same' && !SAME_ANSWERS.includes(value)) return 'bad answer';
    if (!['stay', 'same', 'note'].includes(field)) return 'bad field';
    (l.hooks[key] ||= {})[field] = field === 'note' ? String(value).slice(0, 500) : value;
    return null;
  }
  return 'bad kind';
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function page() {
  const total = manifest.videos.reduce((n, v) => n + v.sample.length, 0);
  const sections = manifest.videos.map((v) => {
    const shots = v.sample.map((s) => {
      const key = `${v.id}#${s.i}`;
      return `<article class="shot" data-key="${esc(key)}">
  <div class="stills">${[1, 0, 2].map((k) => `<figure${k === 1 ? ' class="main"' : ''}><img loading="lazy" src="/media/${esc(v.id)}/${esc(s.stills[k])}" alt="${['start', 'middle', 'end'][k]} of the shot"><figcaption>${['start', 'middle', 'end'][k]}</figcaption></figure>`).join('')}</div>
  <div class="meta">${s.hook ? '<span class="badge">Opening</span>' : ''}<span class="time">${mmss(s.start)}–${mmss(s.end)}</span></div>
  <blockquote>${s.narration ? `“${esc(s.narration)}”` : '<em>(no narration during this shot)</em>'}</blockquote>
  <div class="q">Does the picture fit what is being said?</div>
  <div class="answers">${[['fits', 'Fits'], ['partly', 'Partly'], ['no', 'Doesn’t fit'], ['cant', 'Can’t tell']].map(([val, lab]) => `<button type="button" data-field="fit" data-value="${val}">${lab}</button>`).join('')}</div>
  <input class="note" data-field="note" placeholder="Note (optional) — e.g. “generic city footage”, “wrong decade”">
</article>`;
    }).join('\n');
    return `<section class="video" id="${esc(v.id)}">
  <header><div class="chan">${esc(CHANNEL[v.slug] || v.slug)}</div><h2>${esc(v.title || v.id)}</h2>
  <div class="sub">${mmss(v.durationS)} long · ${v.stats.shots} shots · ${v.sample.length} to label</div></header>
  <div class="hook" data-key="${esc(v.id)}">
    <video controls preload="metadata" src="/media/${esc(v.id)}/hook.mp4"></video>
    <div class="hookq">
      <div class="q">The first 30 seconds: would this opening make a new viewer keep watching?</div>
      <div class="answers scale">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-field="stay" data-value="${n}">${n}</button>`).join('')}<span class="hint">1 = would leave · 5 = hooked</span></div>
      <div class="q">Do the pictures and the words tell the same story here?</div>
      <div class="answers">${[['yes', 'Yes'], ['partly', 'Partly'], ['no', 'No']].map(([val, lab]) => `<button type="button" data-field="same" data-value="${val}">${lab}</button>`).join('')}</div>
      <input class="note" data-field="note" placeholder="Note on the opening (optional)">
    </div>
  </div>
  <div class="grid">${shots}</div>
</section>`;
  }).join('\n');
  const nav = manifest.videos.map((v) => `<a href="#${esc(v.id)}" data-nav="${esc(v.id)}">${esc(CHANNEL[v.slug] || v.slug)} · ${esc((v.title || '').slice(0, 28))}</a>`).join('');

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Do the pictures fit the words? — M0 labelling</title>
<style>
:root{--ink:#1d2330;--muted:#5b6475;--line:#e3e6ec;--bg:#f6f7f9;--card:#fff;--acc:#3b5bdb;--ok:#2b8a3e;--mid:#e67700;--bad:#c92a2a}
*{box-sizing:border-box}body{margin:0;font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink);background:var(--bg)}
.top{position:sticky;top:0;z-index:5;background:#fff;border-bottom:1px solid var(--line);padding:10px 24px;display:flex;gap:16px;align-items:center}
.top strong{font-size:15px}.bar{flex:1;height:8px;background:var(--line);border-radius:4px;overflow:hidden}.bar i{display:block;height:100%;background:var(--acc);width:0;transition:width .2s}
.saved{font-size:13px;color:var(--muted);min-width:90px;text-align:right}
main{max-width:1180px;margin:0 auto;padding:24px}
.intro{background:#fff;border:1px solid var(--line);border-radius:10px;padding:18px 22px;margin-bottom:20px}
.intro h1{font-size:20px;margin:0 0 8px}.intro p{margin:6px 0;color:var(--muted)}.intro b{color:var(--ink)}
nav{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 0}nav a{font-size:12.5px;padding:4px 9px;border:1px solid var(--line);border-radius:999px;color:var(--ink);text-decoration:none;background:#fff}
nav a.done{border-color:var(--ok);color:var(--ok)}
.video{margin:34px 0}.video header{margin-bottom:12px}.chan{font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--acc)}
.video h2{margin:2px 0;font-size:19px}.sub{color:var(--muted);font-size:13px}
.hook{display:grid;grid-template-columns:minmax(0,520px) 1fr;gap:20px;background:#fff;border:1px solid var(--line);border-radius:10px;padding:16px;margin-bottom:16px}
.hook video{width:100%;border-radius:6px;background:#000}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(400px,1fr));gap:16px}
.shot{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px}
.shot.answered{border-color:#c9d3e6}.stills{display:grid;grid-template-columns:1fr 1fr;gap:4px}.stills .main{grid-column:1/-1}figure img{cursor:zoom-in}
#zoom{position:fixed;inset:0;background:rgba(10,12,18,.88);display:none;align-items:center;justify-content:center;z-index:20;cursor:zoom-out}#zoom.on{display:flex}#zoom img{width:min(94vw,1500px);height:auto;max-height:92vh;object-fit:contain;border-radius:6px;background:#fff}
figure{margin:0}figure img{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:4px;background:#ddd;display:block}
figcaption{font-size:11px;color:var(--muted);text-align:center}
.meta{display:flex;gap:8px;align-items:center;font-size:12.5px;color:var(--muted)}.badge{background:#edf2ff;color:var(--acc);padding:1px 7px;border-radius:999px;font-weight:600;font-size:11.5px}
blockquote{margin:0;font-size:14.5px;line-height:1.45;color:var(--ink)}
.q{font-weight:600;font-size:13.5px;margin-top:4px}
.answers{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.answers .hint{font-size:12px;color:var(--muted);margin-left:4px}
button{font:inherit;font-size:13.5px;padding:6px 12px;border-radius:7px;border:1px solid var(--line);background:#fff;cursor:pointer;color:var(--ink)}
button:hover{border-color:#b7c0d0}button:focus-visible,input:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
button.on[data-value="fits"],button.on[data-value="yes"]{background:var(--ok);border-color:var(--ok);color:#fff}
button.on[data-value="partly"]{background:var(--mid);border-color:var(--mid);color:#fff}
button.on[data-value="no"]{background:var(--bad);border-color:var(--bad);color:#fff}
button.on[data-value="cant"],.scale button.on{background:var(--ink);border-color:var(--ink);color:#fff}
.note{font:inherit;font-size:13px;padding:6px 9px;border:1px solid var(--line);border-radius:7px;width:100%}
@media (max-width:760px){.hook{grid-template-columns:1fr}.grid{grid-template-columns:1fr}}
</style></head><body>
<div class="top"><strong>Do the pictures fit the words?</strong><div class="bar"><i id="bar"></i></div><span id="count">0 / ${total}</span><span class="saved" id="saved"></span></div>
<div id="zoom" role="dialog" aria-label="Full-size still"><img alt=""></div>
<main>
<div class="intro"><h1>Label ${total} shots from your last ${manifest.videos.length} long videos</h1>
<p>For each shot you see <b>three stills</b> (the middle one large; click any still to see it full size) and <b>the words spoken at that moment</b>. Answer one question: <b>does the picture fit what is being said?</b></p>
<p><b>Fits</b> — it shows what the words are about. <b>Partly</b> — related, but generic or a loose match. <b>Doesn’t fit</b> — unrelated, wrong, or misleading. <b>Can’t tell</b> — not enough to judge.</p>
<p>Each video also has its <b>first 30 seconds</b> to watch, with two quick questions about the opening. Every click saves at once; you can stop and come back any time.</p>
<nav>${nav}</nav></div>
${sections}
</main>
<script>
const total=${total};let labels={shots:{},hooks:{}};
const $=(s,r=document)=>[...r.querySelectorAll(s)];
function paint(){
  for(const el of $('.shot')){const l=labels.shots[el.dataset.key]||{};for(const b of $('button',el))b.classList.toggle('on',b.dataset.value===l.fit);el.classList.toggle('answered',!!l.fit);const n=el.querySelector('.note');if(document.activeElement!==n)n.value=l.note||'';}
  for(const el of $('.hook')){const l=labels.hooks[el.dataset.key]||{};for(const b of $('button',el))b.classList.toggle('on',String(l[b.dataset.field])===b.dataset.value);const n=el.querySelector('.note');if(document.activeElement!==n)n.value=l.note||'';}
  const done=Object.values(labels.shots).filter(l=>l.fit).length;document.getElementById('count').textContent=done+' / '+total;document.getElementById('bar').style.width=(100*done/total)+'%';
  for(const a of $('nav a')){const sec=document.getElementById(a.dataset.nav);const keys=$('.shot',sec).map(e=>e.dataset.key);const h=labels.hooks[a.dataset.nav]||{};a.classList.toggle('done',keys.every(k=>(labels.shots[k]||{}).fit)&&h.stay&&h.same);}
}
async function save(kind,key,field,value){
  const s=document.getElementById('saved');s.textContent='saving…';
  try{const r=await fetch('/api/label',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind,key,field,value})});
    if(!r.ok)throw new Error(await r.text());labels=await r.json();s.textContent='saved ✓';paint();}
  catch(e){s.textContent='NOT saved — '+e.message;}
}
document.addEventListener('click',e=>{const b=e.target.closest('button[data-field]');if(!b)return;const card=b.closest('.shot,.hook');
  const kind=card.classList.contains('shot')?'shot':'hook';const v=b.dataset.field==='stay'?Number(b.dataset.value):b.dataset.value;save(kind,card.dataset.key,b.dataset.field,v);});
document.addEventListener('change',e=>{if(!e.target.classList.contains('note'))return;const card=e.target.closest('.shot,.hook');save(card.classList.contains('shot')?'shot':'hook',card.dataset.key,'note',e.target.value);});
const zoom=document.getElementById('zoom');
document.addEventListener('click',e=>{const im=e.target.closest('figure img');if(im){zoom.querySelector('img').src=im.src;zoom.classList.add('on');return;}if(e.target.closest('#zoom'))zoom.classList.remove('on');});
document.addEventListener('keydown',e=>{if(e.key==='Escape')zoom.classList.remove('on');});
fetch('/api/labels').then(r=>r.json()).then(l=>{labels=l;paint();});
</script></body></html>`;
}

const TYPES = { '.jpg': 'image/jpeg', '.mp4': 'video/mp4' };

function serveMedia(req, res, rel) {
  const file = path.resolve(DIR, rel);
  if (!file.startsWith(DIR + path.sep) || !TYPES[path.extname(file)] || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
  const size = fs.statSync(file).size;
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (range) {
    const start = range[1] ? +range[1] : 0; const end = range[2] ? Math.min(+range[2], size - 1) : size - 1;
    res.writeHead(206, { 'content-type': TYPES[path.extname(file)], 'content-range': `bytes ${start}-${end}/${size}`, 'accept-ranges': 'bytes', 'content-length': end - start + 1 });
    fs.createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)], 'content-length': size, 'accept-ranges': 'bytes' });
    fs.createReadStream(file).pipe(res);
  }
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'GET' && url.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page()); return; }
  if (req.method === 'GET' && url.pathname === '/api/labels') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(readLabels())); return; }
  if (req.method === 'POST' && url.pathname === '/api/label') {
    let body = '';
    req.on('data', (d) => { body += d; if (body.length > 10000) req.destroy(); });
    req.on('end', () => {
      let parsed; try { parsed = JSON.parse(body); } catch { res.writeHead(400).end('bad json'); return; }
      const l = readLabels();
      const err = applyLabel(l, parsed);
      if (err) { res.writeHead(400).end(err); return; }
      writeLabels(l);
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(l));
    });
    return;
  }
  if (req.method === 'GET' && url.pathname.startsWith('/media/')) { serveMedia(req, res, decodeURIComponent(url.pathname.slice(7))); return; }
  res.writeHead(404).end();
}).listen(PORT, '127.0.0.1', () => console.log(`labelling page: http://localhost:${PORT}  (labels → ${LABELS})`));
