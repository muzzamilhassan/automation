#!/usr/bin/env node
// M0 — turn the manifest + the owner's labels into the baseline numbers (spec B9). Read-only.
//
//   node scripts/visual-baseline-report.mjs --dir <output dir of visual-baseline.mjs> [--json]
//
// Prints Markdown tables (or JSON with --json): per video and per channel — relevance (owner labels),
// opening scores, shots, median shot length, static time, repeats.
import fs from 'node:fs';
import path from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const DIR = path.resolve(arg('dir', '.'));
const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
const labels = fs.existsSync(path.join(DIR, 'labels.json')) ? JSON.parse(fs.readFileSync(path.join(DIR, 'labels.json'), 'utf8')) : { shots: {}, hooks: {} };

const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : 'no data');
const tally = (keys) => {
  const t = { fits: 0, partly: 0, no: 0, cant: 0, unlabelled: 0 };
  for (const k of keys) { const f = labels.shots[k]?.fit; if (f) t[f] += 1; else t.unlabelled += 1; }
  t.judged = t.fits + t.partly + t.no;
  return t;
};

function videoRow(v) {
  const full = JSON.parse(fs.readFileSync(path.join(DIR, v.id, 'video.json'), 'utf8'));
  const keys = v.sample.map((s) => `${v.id}#${s.i}`);
  const hookKeys = v.sample.filter((s) => s.hook).map((s) => `${v.id}#${s.i}`);
  const rep = manifest.repeats[v.slug] || { within: [], across: [] };
  const within = rep.within.filter((p) => p.a.startsWith(`${v.id}#`));
  const shotsInRepeats = new Set(within.flatMap((p) => [p.a, p.b]));
  return {
    id: v.id, slug: v.slug, title: v.title, durationS: v.durationS, ...v.stats,
    all: tally(keys), hook: tally(hookKeys), opening: labels.hooks[v.id] || {},
    repeatPairsWithin: within.length, shotsInRepeatsShare: full.shots.length ? shotsInRepeats.size / full.shots.length : 0,
  };
}

const rows = manifest.videos.map(videoRow);
const sum = (xs, f) => xs.reduce((n, x) => n + f(x), 0);
const channels = [...new Set(rows.map((r) => r.slug))].map((slug) => {
  const rs = rows.filter((r) => r.slug === slug);
  const all = { fits: sum(rs, (r) => r.all.fits), partly: sum(rs, (r) => r.all.partly), no: sum(rs, (r) => r.all.no), judged: sum(rs, (r) => r.all.judged), cant: sum(rs, (r) => r.all.cant) };
  const hook = { fits: sum(rs, (r) => r.hook.fits), judged: sum(rs, (r) => r.hook.judged) };
  const stays = rs.map((r) => r.opening.stay).filter(Boolean);
  const rep = manifest.repeats[slug] || { within: [], across: [] };
  return {
    slug, videos: rs.length, all, hook,
    staySpread: stays.length ? stays.join(', ') : 'no data',
    same: rs.map((r) => r.opening.same || '—').join(', '),
    staticShare: sum(rs, (r) => r.staticS) / sum(rs, (r) => r.durationS),
    medianShotS: rs.map((r) => r.medianShotS).join(' / '),
    repeatsWithin: rep.within.length, repeatsAcross: rep.across.length,
  };
});

if (process.argv.includes('--json')) { console.log(JSON.stringify({ rows, channels }, null, 1)); process.exit(0); }

console.log('### Per channel\n');
console.log('| Channel | Videos | Picture fits (all sampled) | Partly | Doesn’t fit | Fits in opening | Opening scores (1–5) | Same story in opening | Static time | Median shot (s) | Repeat pairs within / across videos |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|');
for (const c of channels) {
  console.log(`| ${c.slug} | ${c.videos} | ${pct(c.all.fits, c.all.judged)} (${c.all.fits}/${c.all.judged}) | ${pct(c.all.partly, c.all.judged)} | ${pct(c.all.no, c.all.judged)} | ${pct(c.hook.fits, c.hook.judged)} | ${c.staySpread} | ${c.same} | ${(100 * c.staticShare).toFixed(1)}% | ${c.medianShotS} | ${c.repeatsWithin} / ${c.repeatsAcross} |`);
}
console.log('\n### Per video\n');
console.log('| Video | Length | Shots | Median shot (s) | Static (s, share, longest) | Fits / Partly / No / Can’t / unlabelled | Opening: stay, same | Shots in repeats |');
console.log('|---|---|---|---|---|---|---|---|');
for (const r of rows) {
  const m = `${Math.floor(r.durationS / 60)}:${String(Math.round(r.durationS % 60)).padStart(2, '0')}`;
  console.log(`| ${r.id} — ${String(r.title || '').slice(0, 48)} | ${m} | ${r.shots} | ${r.medianShotS} | ${r.staticS}, ${(100 * r.staticShare).toFixed(1)}%, ${r.longestStaticS} | ${r.all.fits} / ${r.all.partly} / ${r.all.no} / ${r.all.cant} / ${r.all.unlabelled} | ${r.opening.stay ?? '—'}, ${r.opening.same ?? '—'} | ${(100 * r.shotsInRepeatsShare).toFixed(0)}% |`);
}
const notes = Object.entries(labels.shots).filter(([, l]) => l.note).map(([k, l]) => `- ${k} (${l.fit || '—'}): ${l.note}`);
const hookNotes = Object.entries(labels.hooks).filter(([, l]) => l.note).map(([k, l]) => `- ${k} opening: ${l.note}`);
if (notes.length || hookNotes.length) console.log(`\n### Owner notes\n\n${[...hookNotes, ...notes].join('\n')}`);
