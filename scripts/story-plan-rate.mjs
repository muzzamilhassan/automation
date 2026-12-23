#!/usr/bin/env node
// M3 rating aid (spec docs/superpowers/specs/2026-12-23-m3-story-plan-shadow.md SP27): the owner rates 15–20 stored
// hook-concept sets, so the gates and the judge can be checked against a person (the plan's M3 owner input; it can
// join the pending Phase 7 critic calibration).
//
//   node scripts/story-plan-rate.mjs [--limit 20]                 plain text, newest first (Neon, read-only)
//   node scripts/story-plan-rate.mjs --serve [--port 4786]        a local page (127.0.0.1 only); every click is saved
//   node scripts/story-plan-rate.mjs --export sets.json           save the sets to a file (rate later with --file)
//   node scripts/story-plan-rate.mjs --file sets.json [--serve]   read the sets from that file instead of Neon
//   --labels <file>  where the answers go (default reports/story-plan-ratings.json — git-ignored)
//
// Reads the database read-only; never writes to it. Answers: per concept "would you keep watching?" 1–5 and
// "honest?" yes/no; per set the best concept and a note.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const WATCH = [1, 2, 3, 4, 5];
export const HONEST = ['yes', 'no'];

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const jsonOf = (v) => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return null; } };

/** Rows ({ id, channel_id, title, created_at, story_plan, intro }) → rateable sets (plans with concepts only). */
export function setsFrom(rows) {
  return (Array.isArray(rows) ? rows : []).map((r) => {
    const sp = jsonOf(r && (r.story_plan || (r.full_render_input && jsonOf(r.full_render_input) && jsonOf(r.full_render_input).story_plan)));
    if (!isObj(sp) || !Array.isArray(sp.concepts) || !sp.concepts.length) return null;
    const rank = sp.judge && sp.judge.status === 'ok' && Array.isArray(sp.judge.ranking) ? sp.judge.ranking : [];
    return {
      key: String(r.id || `${r.channel_id}:${r.created_at}`),
      channel: r.channel_id || '?', title: r.title || '', day: String(r.created_at || '').slice(0, 10), intro: typeof r.intro === 'string' ? r.intro : '',
      chosen: sp.chosen || null, chosen_reason: sp.chosen_reason || '', status: sp.status || '',
      concepts: sp.concepts.map((c) => ({
        id: String(c.id), technique: c.technique || '?', audio: c.audio || '', onscreen: (c.onscreen_text && c.onscreen_text.text) || '',
        visual: c.visual ? `${c.visual.scene_type || '?'} · ${c.visual.kind || '?'}${c.visual.fallback_kind ? ` (else ${c.visual.fallback_kind})` : ''} — ${c.visual.subject || ''}` : '',
        promise: c.promise || '', payoff: c.payoff ? `${(c.payoff.fact_ids || []).join(', ') || 'no fact'} in chapter ${c.payoff.chapter ?? '?'}` : '',
        title_angle: c.title_angle || '', thumb: c.thumb_text || '', pass: c.pass === true, reasons: Array.isArray(c.reasons) ? c.reasons : [],
        judge_rank: rank.includes(c.id) ? rank.indexOf(c.id) + 1 : null,
      })),
    };
  }).filter(Boolean);
}

/** Plain text, one block per set. */
export function textFor(sets) {
  const out = [];
  sets.forEach((s, i) => {
    out.push(`=== Set ${i + 1} of ${sets.length} — ${s.channel} — "${s.title}" (${s.day}) ===`);
    out.push(`Chosen by code: ${s.chosen || 'none'}${s.chosen_reason ? ` — ${s.chosen_reason}` : ''}`);
    if (s.intro) out.push(`The script's real opening: "${s.intro.slice(0, 300)}"`);
    for (const c of s.concepts) {
      out.push('', `  [${c.id}] ${c.technique} — ${c.pass ? 'passed every gate' : 'FAILED a gate'}${c.judge_rank ? ` · judge rank ${c.judge_rank}` : ''}`);
      out.push(`    says:      "${c.audio}"`, `    on screen: "${c.onscreen}"   picture: ${c.visual}`);
      out.push(`    promise:   ${c.promise}   (answer: ${c.payoff})`, `    title:     "${c.title_angle}"   thumbnail: "${c.thumb}"`);
      if (c.reasons.length) out.push(`    why it failed: ${c.reasons.join('; ')}`);
      out.push('    RATE: keep watching? 1 2 3 4 5   honest? yes / no');
    }
    out.push('', '  BEST IDEA IN THIS SET: ____   NOTE: ____', '');
  });
  return out.join('\n');
}

/** Validates and applies one answer. Returns an error string or null. */
export function applyRating(labels, body, sets) {
  const { set, concept, field, value } = body || {};
  const s = sets.find((x) => x.key === set);
  if (!s) return 'unknown set';
  const l = (labels.sets[set] ||= { concepts: {} });
  if (field === 'best') { if (!s.concepts.some((c) => c.id === value)) return 'unknown concept'; l.best = value; return null; }
  if (field === 'note') { l.note = String(value ?? '').slice(0, 500); return null; }
  if (!s.concepts.some((c) => c.id === concept)) return 'unknown concept';
  if (field === 'watch') { if (!WATCH.includes(value)) return 'bad score'; (l.concepts[concept] ||= {}).watch = value; return null; }
  if (field === 'honest') { if (!HONEST.includes(value)) return 'bad answer'; (l.concepts[concept] ||= {}).honest = value; return null; }
  return 'bad field';
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** The local page (no outside requests). */
export function pageHtml(sets) {
  const blocks = sets.map((s, i) => `
<section data-set="${esc(s.key)}"><h2>Set ${i + 1} of ${sets.length} · ${esc(s.channel)} · ${esc(s.title)} <small>${esc(s.day)}</small></h2>
<p class="meta">Chosen by code: <b>${esc(s.chosen || 'none')}</b> ${esc(s.chosen_reason)}</p>
${s.intro ? `<p class="meta">The script's real opening: “${esc(s.intro.slice(0, 300))}”</p>` : ''}
${s.concepts.map((c) => `<div class="c ${c.pass ? 'ok' : 'bad'}" data-c="${esc(c.id)}"><h3>${esc(c.id)} · ${esc(c.technique)} · ${c.pass ? 'passed every gate' : 'failed a gate'}${c.judge_rank ? ` · judge rank ${c.judge_rank}` : ''}</h3>
<p><b>Says:</b> “${esc(c.audio)}”</p><p><b>On screen:</b> “${esc(c.onscreen)}” · <b>Picture:</b> ${esc(c.visual)}</p>
<p><b>Promise:</b> ${esc(c.promise)} (answer: ${esc(c.payoff)}) · <b>Title:</b> “${esc(c.title_angle)}” · <b>Thumbnail:</b> “${esc(c.thumb)}”</p>
${c.reasons.length ? `<p class="why">Why it failed: ${esc(c.reasons.join('; '))}</p>` : ''}
<p>Would you keep watching? ${WATCH.map((n) => `<button data-f="watch" data-v="${n}">${n}</button>`).join('')} &nbsp; Honest? ${HONEST.map((v) => `<button data-f="honest" data-v="${v}">${v}</button>`).join('')}</p></div>`).join('')}
<p>Best idea in this set: ${s.concepts.map((c) => `<button data-f="best" data-v="${esc(c.id)}">${esc(c.id)}</button>`).join('')} &nbsp; Note: <input data-f="note" size="60"></p></section>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Rate hook ideas</title><style>
body{font:15px/1.45 system-ui,sans-serif;max-width:960px;margin:24px auto;padding:0 16px;color:#1d1d1f}section{border-top:2px solid #ddd;padding:12px 0}
.c{border-left:4px solid #9c9;padding:4px 12px;margin:10px 0}.c.bad{border-color:#d99}.meta,.why{color:#555}button{margin:0 2px;padding:3px 9px;border:1px solid #aaa;background:#fff;border-radius:4px;cursor:pointer}
button.on{background:#1d1d1f;color:#fff}#status{position:fixed;top:8px;right:12px;background:#eef;padding:4px 10px;border-radius:4px}</style></head>
<body><h1>Rate the hook ideas</h1><p>Each set is the 4 hook ideas the system designed for one documentary. Nothing here changed a video. Every click is saved on this laptop at once.</p><div id="status">saved</div>${blocks}
<script>
const st=document.getElementById('status');
async function send(set,concept,field,value){st.textContent='saving…';const r=await fetch('/api/rate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({set,concept,field,value})});st.textContent=r.ok?'saved':'NOT saved: '+await r.text();if(r.ok)paint(await r.json());}
function paint(l){document.querySelectorAll('section').forEach(sec=>{const s=l.sets[sec.dataset.set]||{concepts:{}};sec.querySelectorAll('.c').forEach(div=>{const a=s.concepts[div.dataset.c]||{};div.querySelectorAll('button').forEach(b=>b.classList.toggle('on',String(a[b.dataset.f])===b.dataset.v));});
sec.querySelectorAll(':scope > p button[data-f=best]').forEach(b=>b.classList.toggle('on',s.best===b.dataset.v));const n=sec.querySelector('input[data-f=note]');if(n&&document.activeElement!==n)n.value=s.note||'';});}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const sec=b.closest('section');const div=b.closest('.c');const v=b.dataset.f==='watch'?Number(b.dataset.v):b.dataset.v;send(sec.dataset.set,div?div.dataset.c:null,b.dataset.f,v);});
document.addEventListener('change',e=>{if(e.target.dataset.f==='note')send(e.target.closest('section').dataset.set,null,'note',e.target.value);});
fetch('/api/ratings').then(r=>r.json()).then(paint);
</script></body></html>`;
}

function readLabels(file) { try { const l = JSON.parse(fs.readFileSync(file, 'utf8')); return isObj(l) && isObj(l.sets) ? l : { sets: {} }; } catch { return { sets: {} }; } }
function writeLabels(file, l) {
  l.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(l, null, 1));
  fs.renameSync(tmp, file);
}

async function loadRows(limit) {
  const { loadEnv } = await import('../lib/env.mjs');
  loadEnv();
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL not set (or use --file)');
  const { default: postgres } = await import('postgres');
  const sql = postgres(process.env.DATABASE_URL, { ssl: 'require', max: 1 });
  try {
    return await sql.begin('READ ONLY', (tx) => tx`SELECT id, channel_id, title, created_at::text AS created_at, full_render_input->'story_plan' AS story_plan,
        full_render_input->>'intro' AS intro FROM scripts
      WHERE full_render_input ? 'story_plan' AND jsonb_typeof(full_render_input->'story_plan'->'concepts') = 'array'
        AND jsonb_array_length(full_render_input->'story_plan'->'concepts') > 0
      ORDER BY created_at DESC LIMIT ${limit}`);
  } finally { await sql.end(); }
}

async function main() {
  const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : d; };
  const has = (k) => process.argv.includes(`--${k}`);
  const limit = Math.max(1, Math.min(100, Number(arg('limit', 20)) || 20));
  const file = arg('file', null);
  const rows = file ? JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) : await loadRows(limit);
  const sets = setsFrom(Array.isArray(rows) ? rows : [rows]).slice(0, limit);
  if (has('export')) {
    const out = path.resolve(arg('export', 'story-plan-sets.json'));
    fs.writeFileSync(out, JSON.stringify(rows, null, 1));
    console.log(`[rate] ${sets.length} set(s) saved to ${out}`);
    return 0;
  }
  if (!sets.length) { console.log('[rate] no stored story plans with concepts yet — switch a channel kit to hookConcepts: shadow and wait for its next documentary script'); return 0; }
  if (!has('serve')) { console.log(textFor(sets)); return 0; }
  const labelsFile = path.resolve(arg('labels', path.join(ROOT, 'reports', 'story-plan-ratings.json')));
  const port = Number(arg('port', 4786)) || 4786;
  http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(pageHtml(sets)); return; }
    if (req.method === 'GET' && url.pathname === '/api/ratings') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(readLabels(labelsFile))); return; }
    if (req.method === 'POST' && url.pathname === '/api/rate') {
      let body = '';
      req.on('data', (d) => { body += d; if (body.length > 10000) req.destroy(); });
      req.on('end', () => {
        let parsed; try { parsed = JSON.parse(body); } catch { res.writeHead(400).end('bad json'); return; }
        const l = readLabels(labelsFile);
        const err = applyRating(l, parsed, sets);
        if (err) { res.writeHead(400).end(err); return; }
        writeLabels(labelsFile, l);
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(l));
      });
      return;
    }
    res.writeHead(404).end();
  }).listen(port, '127.0.0.1', () => console.log(`[rate] ${sets.length} set(s): http://localhost:${port}  (answers → ${labelsFile})`));
  return null;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().then((c) => { if (c !== null) process.exit(c); }, (e) => { console.error(`[rate] failed: ${e.message}`); process.exit(1); });
}
