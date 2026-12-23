#!/usr/bin/env node
// M2 visual QC — the shadow report (docs/superpowers/specs/2026-12-23-m2-visual-qc-shadow.md QC20).
//
//   node scripts/visual-qc-report.mjs <storyboard.json> [<storyboard.json> …] [--json]
//
// Reads the storyboard.json of 1–3 (or more) real runs — the `lf-storyboard-<slug>` artifact of a channel run, or
// storyboard.json in a `diagram-dryrun-*` artifact — and prints the M2 exit numbers per video and in total:
// fallbacks ≤ 10% of scenes, 0 duplicates (§18 M2: "shadow report on 3 videos"). A storyboard from before M2 (no `qc`
// block) is checked here with the pure checks; it has no source records, so its licence gaps are not meaningful.
// Read-only: no network, no database.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runVisualQc, FALLBACK_MAX_PCT } from '../lib/visual-qc.mjs';

export const NEEDED_VIDEOS = 3;

/** The summary of one storyboard: its own (resolved by the shadow step) or computed now (an M1 storyboard). */
export function summaryOf(sb) {
  if (sb && sb.qc && sb.qc.summary && typeof sb.qc.summary.scenes === 'number') return { summary: sb.qc.summary, recomputed: false };
  return { summary: runVisualQc(sb, {}).summary, recomputed: true };
}

/** The report's lines for [{ label, storyboard }]. Pure. */
export function reportLines(items) {
  const lines = [];
  const T = { scenes: 0, stock: 0, applied: 0, would: 0, either: 0, dup: 0, rep: 0, placements: 0, pass: 0 };
  for (const { label, storyboard: sb } of items) {
    const { summary: s, recomputed } = summaryOf(sb);
    const r = s.rejects || {};
    lines.push(`${label} (${(sb && sb.slug) || '?'}, ${(sb && sb.family) || '?'}${recomputed ? ', M1 storyboard — re-checked without source records' : ''}): `
      + `${s.scenes} scenes, ${s.stock_scenes} stock · fallbacks ${s.fallbacks_applied} applied + ${s.fallbacks_would_apply} would apply = ${s.fallbacks} (${s.fallback_pct}%) · `
      + `duplicates ${s.duplicates} · 30-day repeats ${s.repeats_30d} (${s.cross_video_reuse_pct}% of pictures) · `
      + `off-topic ${r.relevance || 0}, no licence record ${r.provenance || 0}, brand ${r.brand || 0}, anachronism ${r.anachronism || 0}, multi-shot clips ${s.multi_shot} · `
      + `exit ${s.exit.pass ? 'PASS' : 'FAIL'}`);
    T.scenes += s.scenes; T.stock += s.stock_scenes; T.applied += s.fallbacks_applied; T.would += s.fallbacks_would_apply; T.either += s.fallbacks;
    T.dup += s.duplicates; T.rep += s.repeats_30d; T.placements += s.stock_placements || 0; if (s.exit.pass) T.pass++;
  }
  const pct = T.scenes ? Math.round((T.either / T.scenes) * 100) : 0;
  const allPass = items.length > 0 && T.pass === items.length;
  lines.push(`TOTAL ${items.length} video${items.length === 1 ? '' : 's'}: ${T.scenes} scenes, ${T.stock} stock · fallbacks ${T.applied} applied + ${T.would} would apply = ${T.either} (${pct}%, limit ${FALLBACK_MAX_PCT}%) · duplicates ${T.dup} · 30-day repeats ${T.rep} (${T.placements ? Math.round((T.rep / T.placements) * 100) : 0}%) · ${T.pass}/${items.length} videos pass`);
  lines.push(`M2 exit (fallbacks ≤ ${FALLBACK_MAX_PCT}%, 0 duplicates, on ${NEEDED_VIDEOS} videos): ${items.length < NEEDED_VIDEOS ? `NOT YET — ${items.length} of ${NEEDED_VIDEOS} videos` : allPass ? 'PASS' : 'FAIL'}`);
  return lines;
}

function main(argv) {
  const json = argv.includes('--json');
  const files = argv.filter((a) => a !== '--json');
  if (!files.length) { console.error('usage: node scripts/visual-qc-report.mjs <storyboard.json> [...] [--json]'); return 2; }
  const items = [];
  for (const f of files) {
    try { items.push({ label: path.basename(path.dirname(path.resolve(f))) + '/' + path.basename(f), storyboard: JSON.parse(fs.readFileSync(f, 'utf8')) }); } catch (e) { console.error(`${f}: not read (${String(e.message).slice(0, 100)})`); return 1; }
  }
  if (json) console.log(JSON.stringify(items.map((x) => ({ label: x.label, slug: x.storyboard.slug, ...summaryOf(x.storyboard) })), null, 2));
  else for (const l of reportLines(items)) console.log(l);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
