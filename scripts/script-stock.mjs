// Writes the finished scripts for the admin panel's calendar: node scripts/script-stock.mjs (lib/script-stock.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { STOCK_DIR, stockFiles } from '../lib/script-stock.mjs';

const files = await stockFiles();
fs.mkdirSync(STOCK_DIR, { recursive: true });
let changed = 0;
for (const [name, text] of files) {
  const f = path.join(STOCK_DIR, name);
  if (fs.existsSync(f) && fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n') === text) continue;
  fs.writeFileSync(f, text); changed += 1;
}
console.log(`[stock] ${files.length} files, ${changed} changed`);
