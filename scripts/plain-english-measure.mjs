#!/usr/bin/env node
// L1 — measure how easy English is: VOA Learning English (calibration), our published scripts, narration speed.
// Spec: docs/superpowers/specs/2026-12-20-plain-english-l1-measure.md (P6–P8, P10). READ-ONLY.
//
//   node scripts/plain-english-measure.mjs [--voa <urls.txt> [--max 30]] [--neon [--limit 10]] [--srt <dir>] [--out <file.json>]
//
//   --voa   fetch each URL once, measure the article text in memory. Article text is NEVER written anywhere:
//           only the URL and the numbers are kept (VOA's own material is public domain, but stories based on
//           agency reports are not, so nothing is stored).
//   --neon  read the latest published long-video scripts (scripts.kind='doc', video_id set) in a READ-ONLY
//           session (DATABASE_URL). Nothing is written.
//   --srt   every *.srt under the folder → words per minute (speaking time and elapsed time).
import fs from 'node:fs';
import path from 'node:path';
import { measureEnglish, srtSpeed } from '../lib/plain-english.mjs';
import { pageText } from '../lib/fact-pack.mjs';
import { parseSrt } from '../lib/visual-baseline.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const has = (k) => process.argv.includes(`--${k}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SUMMARY_KEYS = ['coverage', 'aboveB1Share', 'a1a2Share', 'meanSentence', 'longShare'];
const quant = (xs, q) => { const s = xs.filter((x) => x != null).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.round((s.length - 1) * q))] : null; };
const summarise = (rows) => Object.fromEntries(SUMMARY_KEYS.map((k) => [k, { p10: quant(rows.map((r) => r[k]), 0.1), p25: quant(rows.map((r) => r[k]), 0.25), median: quant(rows.map((r) => r[k]), 0.5), p75: quant(rows.map((r) => r[k]), 0.75), p90: quant(rows.map((r) => r[k]), 0.9) }]));
const pick = (m) => ({ words: m.words, sentences: m.sentences, coverage: m.coverage, aboveB1Share: m.aboveB1Share, a1a2Share: m.a1a2Share, meanSentence: m.meanSentence, maxSentence: m.maxSentence, longShare: m.longShare, abbreviations: m.abbreviations.length, topOffList: m.offList.slice(0, 15).map((o) => `${o.word}(${o.level || '—'})×${o.count}`) });

/** VOA article page → story text without the end-of-story vocabulary list and sign-off. */
export function voaStory(html) {
  // the vocabulary list sits under an <h2> that pageText() skips, so cut the HTML itself
  const raw = String(html ?? '');
  const at = raw.search(/Words in This Story|<p>\s*_{5,}\s*<\/p>/i);
  const text = pageText(at > 0 ? raw.slice(0, at) : raw);
  const credit = /^(?:I['’]m|I am) [A-Z][a-z]+(?: [A-Z][a-z]+)*\.?$|\b(?:wrote|adapted|reported|edited) (?:this|the) (?:story|report)\b|^_{3,}/;
  return text.split('\n').filter((p) => !credit.test(p.trim())).join('\n');
}

async function measureVoa(file, max) {
  const urls = fs.readFileSync(file, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#')).slice(0, max);
  const out = [];
  for (const url of urls) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'plain-english-calibration (research; contact via repo owner)' }, signal: AbortSignal.timeout(60000) });
      if (!r.ok) { out.push({ url, error: `HTTP ${r.status}` }); continue; }
      const story = voaStory(await r.text());
      const m = measureEnglish(story);
      out.push(m.words >= 150 ? { url, ...pick(m) } : { url, error: `too short (${m.words} words)` });
    } catch (e) { out.push({ url, error: String(e.message).slice(0, 80) }); }
    await sleep(1500); // polite: one request at a time
  }
  return out;
}

async function measureNeon(limit) {
  const { default: postgres } = await import('postgres');
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL not set');
  const sql = postgres(process.env.DATABASE_URL, { max: 1, idle_timeout: 5, connection: { default_transaction_read_only: true } });
  try {
    const rows = await sql`select id, channel_id, template_id, template_version, video_id, created_at::date::text as d,
      (full_render_input ? 'quality') as new_system, text from scripts
      where kind = 'doc' and video_id is not null order by created_at desc limit ${limit}`;
    return rows.map((r) => {
      const body = String(r.text || '').split('\n').slice(1).join('\n'); // first line is the title
      return { id: r.id, channel: r.channel_id, template: `${r.template_id}@${r.template_version}`, date: r.d, videoId: r.video_id, newSystem: r.new_system, ...pick(measureEnglish(body)) };
    });
  } finally { await sql.end(); }
}

function measureSrt(dir) {
  const files = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith('.srt')) files.push(p); } };
  walk(dir);
  return files.map((f) => ({ file: path.relative(dir, f).replace(/\\/g, '/'), ...srtSpeed(parseSrt(fs.readFileSync(f, 'utf8'))) }));
}

async function main() {
  const res = { createdAt: new Date().toISOString(), wordlist: 'CEFR-J Wordlist v1.6 (see NOTICE.md)' };
  if (arg('voa')) { res.voa = await measureVoa(arg('voa'), +arg('max', 30)); res.voaSummary = summarise(res.voa.filter((r) => !r.error)); }
  if (has('neon')) { res.scripts = await measureNeon(+arg('limit', 10)); res.scriptsSummary = summarise(res.scripts); }
  if (arg('srt')) res.speed = measureSrt(arg('srt'));
  const json = JSON.stringify(res, null, 1);
  if (arg('out')) fs.writeFileSync(arg('out'), json); else console.log(json);
  const ok = (res.voa || []).filter((r) => !r.error).length;
  console.error(`done: VOA ${ok}/${(res.voa || []).length} measured, scripts ${(res.scripts || []).length}, SRT ${(res.speed || []).length}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
