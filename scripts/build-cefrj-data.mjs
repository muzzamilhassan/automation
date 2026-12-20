#!/usr/bin/env node
// Builds lib/data/cefrj-wordlist-1.6.json from the official CEFR-J Wordlist Version 1.6 spreadsheet
// (spec docs/superpowers/specs/2026-12-20-plain-english-l1-measure.md, P5).
//
//   node scripts/build-cefrj-data.mjs "<path to CEFR-J Wordlist Ver1.6.xlsx>" [retrieved-date dd/mm/yy]
//
// Source: https://www.cefr-j.org/download.html → data/CEFRJ_wordlist_ver1.6.zip. Licence (from that page):
// "The copyright of this wordlist belongs to Tono Laboratory at TUFS, but the list can be used for both research
// and commercial purposes with a proper acknowledgement of the source." Derived lists are allowed when the original
// is cited (term 4 on the same page). The citation is written into the output file and into NOTICE.md.
// Output: the LOWEST level per lower-cased headword across all parts of speech (sheet "ALL_sep").
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';

const [xlsx, retrieved = '20/12/26'] = process.argv.slice(2);
if (!xlsx) { console.error('usage: node scripts/build-cefrj-data.mjs <xlsx> [dd/mm/yy]'); process.exit(2); }

const RANK = { A1: 1, A2: 2, B1: 3, B2: 4 };
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(xlsx);
const ws = wb.getWorksheet('ALL_sep');
if (!ws) throw new Error('sheet ALL_sep not found');
const best = new Map();
ws.eachRow((row, n) => {
  if (n === 1) return;
  const [head, , level] = row.values.slice(1, 4).map((v) => String(v ?? '').trim());
  if (!head || !RANK[level]) return;
  const key = head.toLowerCase();
  if (!best.has(key) || RANK[level] < RANK[best.get(key)]) best.set(key, level);
});
const levels = { A1: [], A2: [], B1: [], B2: [] };
for (const [w, l] of [...best.entries()].sort((a, b) => a[0].localeCompare(b[0]))) levels[l].push(w);

const out = {
  source: 'The CEFR-J Wordlist Version 1.6. Compiled by Yukio Tono, Tokyo University of Foreign Studies. '
    + `Retrieved from https://www.cefr-j.org/download.html on ${retrieved}.`,
  licence: 'Copyright Tono Laboratory at TUFS; usable for research and commercial purposes with acknowledgement of the source (cefr-j.org download page). This file is a derived list: lowest CEFR level per lower-cased headword.',
  counts: Object.fromEntries(Object.entries(levels).map(([k, v]) => [k, v.length])),
  levels,
};
const dest = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'data', 'cefrj-wordlist-1.6.json');
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, `${JSON.stringify(out)}\n`);
console.log(`wrote ${dest}: ${JSON.stringify(out.counts)}`);
