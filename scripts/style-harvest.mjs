#!/usr/bin/env node
// STYLE HARVEST — reusable reference capture for building channels in a proven format.
//
// Built for the owner (2026-12-09): "take more screenshots in future … the most
// important channel will be with this template", and it must work for URDU and
// HINDI channels too (RTL text, Devanagari, the right locale/region).
//
// Everything is captured with the LOCAL Chrome through playwright-core. Nothing is
// written inside the repo by default: the output goes to
//   %USERPROFILE%/Documents/style-harvest/<slug>-<date>/
// so a public repo never contains another creator's copyrighted frames.
//
// USAGE
//   node scripts/style-harvest.mjs channel <url | @handle | UCxxxxxxxx> [options]
//   node scripts/style-harvest.mjs page    <url>                        [options]
//   node scripts/style-harvest.mjs sheet   <dir with images>            [options]
//
// CHANNEL OPTIONS
//   --lang <code>     en (default) | ur | hi | ar | …
//   --region <code>   US (default) | PK | IN | …
//   --max <n>         how many videos to list (default 60)
//   --tab <name>      videos (default) | shorts | streams
//   --watch <n>       also screenshot the first n watch pages (default 0)
//   --no-thumbs       skip thumbnail downloads
//   --out <dir>       output folder
//
// PAGE OPTIONS
//   --lang / --region as above
//   --width <px> --height <px>   viewport (default 1440x900)
//   --mobile                     a 9:16 phone viewport (390x844) — for Shorts looks
//   --full                       full-page screenshot instead of the viewport
//   --wait <ms>                  extra settle time (default 2500)
//
// SHEET OPTIONS
//   --cols <n> --cell <px>       grid (default 6 columns, 400px wide cells)
//
// EXAMPLES
//   node scripts/style-harvest.mjs channel @CodeWithHarry --lang hi --region IN
//   node scripts/style-harvest.mjs channel https://www.youtube.com/@UrduCodingAcademy --lang ur --region PK
//   node scripts/style-harvest.mjs page https://example.com --mobile --full
//   node scripts/style-harvest.mjs sheet "%USERPROFILE%/Documents/style-harvest/foo/thumbs"
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

// ---------------------------------------------------------------- chrome lookup
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);
function chromePath() {
  for (const p of CHROME_CANDIDATES) { try { if (fs.existsSync(p)) return p; } catch { } }
  return null; // let playwright find its own
}

// ---------------------------------------------------------------- tiny arg parser
function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._.push(a); continue; }
    const k = a.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) { out[k] = next; i++; }
    else out[k] = true;
  }
  return out;
}
const opt = (o, k, d) => (o[k] === undefined ? d : o[k]);
const num = (v, d) => (Number.isFinite(+v) && +v > 0 ? +v : d);

// ---------------------------------------------------------------- helpers
const YT = 'https://www.youtube.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';

function channelVideosUrl(input, tab = 'videos') {
  const t = String(input || '').trim();
  if (/^https?:\/\//i.test(t)) return t.includes('?') ? `${t}&hl=en` : `${t}`;
  if (t.startsWith('@')) return `${YT}/${t}/${tab}`;
  if (/^UC[\w-]{20,}$/.test(t)) return `${YT}/channel/${t}/${tab}`;
  return `${YT}/@${t.replace(/^@/, '')}/${tab}`;
}
const slugOf = (url) => {
  const m = /youtube\.com\/(?:@|channel\/)([^/?#]+)/i.exec(url);
  return (m ? m[1] : 'page').replace(/[^a-z0-9_-]+/gi, '-').toLowerCase().slice(0, 60);
};
const today = () => new Date().toISOString().slice(0, 10);

function outDirFor(o, slug) {
  if (o.out) return path.resolve(String(o.out));
  const base = process.env.HARVEST_HOME || path.join(process.env.USERPROFILE || process.env.HOME || '.', 'Documents', 'style-harvest');
  return path.join(base, `${slug}-${today()}`);
}

async function fetchText(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' } });
  return { ok: r.ok, status: r.status, text: await r.text() };
}
async function fetchJsonBalanced(html, key) {
  // the page embeds `var ytInitialPlayerResponse = {...}` (also `"key":{` forms)
  let at = html.indexOf(`"${key}":{`);
  let i = at >= 0 ? html.indexOf('{', at) : -1;
  if (i < 0) { const k = html.indexOf(key); if (k < 0) return null; i = html.indexOf('{', k); if (i < 0) return null; }
  let depth = 0, inStr = false, esc = false;
  for (let j = i; j < html.length; j++) {
    const c = html[j];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') { inStr = true; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { try { return JSON.parse(html.slice(i, j + 1)); } catch { return null; } } }
  }
  return null;
}
async function grab(url, dest) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!r.ok) return false;
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length < 1500) return false;
    fs.writeFileSync(dest, b);
    return true;
  } catch { return false; }
}

// ---------------------------------------------------------------- channel mode
async function modeChannel(o) {
  const target = o._[1];
  if (!target) { console.error('usage: style-harvest.mjs channel <url|@handle|UCid> [--lang ur] [--region PK]'); process.exit(2); }
  const tab = opt(o, 'tab', 'videos');
  const url = channelVideosUrl(target, tab);
  const lang = opt(o, 'lang', 'en');
  const region = opt(o, 'region', 'US');
  const max = num(o.max, 60);
  const out = outDirFor(o, slugOf(url));
  for (const d of ['', 'channel', 'thumbs', 'meta', 'watch']) fs.mkdirSync(path.join(out, d), { recursive: true });
  console.log(`[harvest] ${url}`);
  console.log(`[harvest] lang=${lang} region=${region} tab=${tab} max=${max}`);
  console.log(`[harvest] out=${out}`);

  const exe = chromePath();
  const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), headless: true, args: ['--disable-blink-features=AutomationControlled', '--lang=' + lang] });
  const ctx = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    locale: `${lang}-${region}`,
    extraHTTPHeaders: { 'Accept-Language': `${lang}-${region},${lang};q=0.9,en;q=0.8` },
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(45000);
  const glued = `${url}${url.includes('?') ? '&' : '?'}hl=${lang}&gl=${region}`;
  await page.goto(glued, { waitUntil: 'domcontentloaded', timeout: 90000 });
  for (const rx of [/Reject all/i, /Accept all/i, /سب مسترد/i, /सभी अस्वीकार/i]) {
    try { const b = page.getByRole('button', { name: rx }).first(); if (await b.count()) { await b.click({ timeout: 2500 }); break; } } catch { }
  }
  await page.waitForSelector('ytd-rich-item-renderer, ytd-grid-video-renderer', { timeout: 60000 });
  await page.waitForTimeout(2200);

  let last = -1;
  for (let i = 0; i < 80; i++) {
    await page.evaluate(() => window.scrollBy(0, window.innerHeight * 2));
    await page.waitForTimeout(1100);
    const n = await page.locator('ytd-rich-item-renderer, ytd-grid-video-renderer').count();
    if (n === last) break;
    last = n;
    if (n >= max) break;
  }

  const videos = await page.evaluate((limit) => {
    const out = [];
    const cards = document.querySelectorAll('ytd-rich-item-renderer, ytd-grid-video-renderer');
    for (const card of cards) {
      const a = card.querySelector('a.ytLockupMetadataViewModelTitle, #video-title-link, #video-title, a#thumbnail');
      if (!a) continue;
      const href = a.getAttribute('href') || '';
      const m = href.match(/[?&]v=([\w-]{11})|\/shorts\/([\w-]{11})/);
      if (!m) continue;
      const id = m[1] || m[2];
      const titleEl = card.querySelector('a.ytLockupMetadataViewModelTitle, #video-title');
      const title = (titleEl ? (titleEl.getAttribute('title') || titleEl.textContent) : a.getAttribute('aria-label') || '').trim();
      const dur = (card.querySelector('badge-shape .ytBadgeShapeText, ytd-thumbnail-overlay-time-status-renderer')?.textContent || '').trim();
      const metaRow = card.querySelector('[class*="MetadataRow"], #metadata-line');
      const meta = metaRow ? metaRow.textContent.replace(/\s+/g, ' ').trim() : '';
      const img = card.querySelector('img')?.getAttribute('src') || '';
      out.push({ id, title, duration: dur, meta, img });
    }
    const seen = new Set(); const uniq = [];
    for (const v of out) { if (!seen.has(v.id)) { seen.add(v.id); uniq.push(v); } }
    return uniq.slice(0, limit);
  }, max);

  fs.writeFileSync(path.join(out, 'videos.json'), JSON.stringify(videos, null, 2), 'utf8');
  console.log(`[harvest] videos: ${videos.length}`);
  for (const v of videos) console.log('  ', v.id, '|', v.duration.padEnd(8), '|', (v.meta || '').slice(0, 30).padEnd(30), '|', v.title.slice(0, 70));

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(out, 'channel', 'channel-top.png') });
  await page.evaluate(() => window.scrollBy(0, window.innerHeight * 2));
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(out, 'channel', 'channel-grid.png') });

  // watch pages (layout + description text, UTF-8 so Urdu/Hindi survive intact)
  const watchN = num(o.watch, 0);
  for (const v of videos.slice(0, watchN)) {
    try {
      await page.goto(`${YT}/watch?v=${v.id}&hl=${lang}&gl=${region}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForTimeout(2500);
      try { const more = page.locator('tp-yt-paper-button#expand, #expand, ytd-text-inline-expander #expand').first(); if (await more.count()) { await more.click({ timeout: 2500 }); await page.waitForTimeout(700); } } catch { }
      await page.screenshot({ path: path.join(out, 'watch', `${v.id}-page.png`) });
      const desc = await page.evaluate(() => {
        const el = document.querySelector('#description-inline-expander, #description, ytd-text-inline-expander');
        return el ? el.textContent.replace(/\n{3,}/g, '\n\n').trim() : '';
      });
      if (desc) fs.writeFileSync(path.join(out, 'watch', `${v.id}-description.txt`), desc, 'utf8');
      console.log('  watch:', v.id);
    } catch (e) { console.log('  watch failed:', v.id, String(e.message).slice(0, 70)); }
  }
  await browser.close();

  // thumbnails + full descriptions from the player response (no browser needed)
  if (!o['no-thumbs']) {
    let n = 0;
    for (const v of videos) {
      const dest = path.join(out, 'thumbs', `${v.id}.jpg`);
      if (await grab(`https://i.ytimg.com/vi/${v.id}/maxresdefault.jpg`, dest)) n++;
      else if (await grab(`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, dest)) n++;
    }
    console.log(`[harvest] thumbnails: ${n}/${videos.length}`);
  }
  let metaOk = 0;
  for (const v of videos) {
    try {
      const { ok, text } = await fetchText(`${YT}/watch?v=${v.id}&hl=${lang}`);
      if (!ok) continue;
      const pr = await fetchJsonBalanced(text, 'ytInitialPlayerResponse');
      const vd = (pr && pr.videoDetails) || {};
      const desc = String(vd.shortDescription || '');
      const stamps = [...desc.matchAll(/(\d{1,2}:\d{2}(?::\d{2})?)\s*[-–]?\s*(.{0,80})/g)].map((m) => `${m[1]} ${m[2].trim()}`).slice(0, 40);
      fs.writeFileSync(path.join(out, 'meta', `${v.id}.txt`),
        `TITLE: ${vd.title || v.title}\nLENGTH: ${v.duration}\nSTATS: ${v.meta}\nKEYWORDS: ${(vd.keywords || []).join(', ')}\n\n--- DESCRIPTION ---\n${desc}\n\n--- TIMESTAMPS (${stamps.length}) ---\n${stamps.join('\n')}\n`,
        'utf8');
      if (desc) metaOk++;
    } catch { }
  }
  console.log(`[harvest] descriptions: ${metaOk}/${videos.length}`);

  // contact sheet
  await buildSheet(path.join(out, 'thumbs'), path.join(out, 'sheet-thumbnails.jpg'), num(o.cols, 6), num(o.cell, 400));

  fs.writeFileSync(path.join(out, 'README.md'),
    `# Style harvest — ${slugOf(url)}\n\nsource: ${url}\nlang: ${lang} · region: ${region} · tab: ${tab}\ncaptured: ${new Date().toISOString()}\n\n` +
    `videos: ${videos.length}\nthumbnails: ${fs.readdirSync(path.join(out, 'thumbs')).length}\ndescriptions: ${metaOk}\n\n` +
    `Files: videos.json · channel/*.png · thumbs/*.jpg · meta/*.txt · watch/* · sheet-thumbnails.jpg\n\n` +
    `Research material — another creator's work. Keep it out of any public repo.\n`, 'utf8');
  console.log('[harvest] done →', out);
}

// ---------------------------------------------------------------- page mode
async function modePage(o) {
  const url = o._[1];
  if (!url) { console.error('usage: style-harvest.mjs page <url> [--mobile] [--full]'); process.exit(2); }
  const lang = opt(o, 'lang', 'en');
  const region = opt(o, 'region', 'US');
  const mobile = !!o.mobile;
  const width = num(o.width, mobile ? 390 : 1440);
  const height = num(o.height, mobile ? 844 : 900);
  const wait = num(o.wait, 2500);
  const out = outDirFor(o, slugOf(url) === 'page' ? (new URL(url).hostname.replace(/[^a-z0-9.-]+/gi, '-')) : slugOf(url));
  fs.mkdirSync(out, { recursive: true });

  const exe = chromePath();
  const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), headless: true, args: ['--lang=' + lang] });
  const ctx = await browser.newContext({ viewport: { width, height }, locale: `${lang}-${region}`, extraHTTPHeaders: { 'Accept-Language': `${lang}-${region},${lang};q=0.9,en;q=0.8` } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(45000);
  console.log('[harvest] page', url, `${width}x${height}`, mobile ? '(mobile)' : '');
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(wait);
  const name = `${mobile ? 'mobile' : 'desktop'}${o.full ? '-full' : ''}.png`;
  await page.screenshot({ path: path.join(out, name), fullPage: !!o.full });
  console.log('[harvest] saved', path.join(out, name));
  await browser.close();
}

// ---------------------------------------------------------------- sheet mode
async function buildSheet(dir, dest, cols, cell) {
  if (!fs.existsSync(dir)) return;
  const files = fs.readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort()
    .map((f) => path.join(dir, f));
  if (!files.length) return;
  const rows = Math.ceil(files.length / cols);
  const ch = Math.round(cell * 9 / 16);
  const comps = [];
  for (let i = 0; i < files.length; i++) {
    try {
      const buf = await sharp(files[i]).resize(cell, ch, { fit: 'cover' }).png().toBuffer();
      comps.push({ input: buf, left: (i % cols) * cell, top: Math.floor(i / cols) * ch });
    } catch { }
  }
  await sharp({ create: { width: cols * cell, height: rows * ch, channels: 3, background: '#111' } })
    .composite(comps).jpeg({ quality: 82 }).toFile(dest);
  console.log(`[harvest] sheet: ${dest} (${cols}x${rows})`);
}

async function modeSheet(o) {
  const dir = o._[1];
  if (!dir) { console.error('usage: style-harvest.mjs sheet <dir> [--cols 6] [--cell 400]'); process.exit(2); }
  const dest = o.out ? path.resolve(String(o.out)) : path.join(path.resolve(dir), '..', `sheet-${path.basename(dir)}.jpg`);
  await buildSheet(path.resolve(dir), dest, num(o.cols, 6), num(o.cell, 400));
}

// ---------------------------------------------------------------- main
const o = args(process.argv.slice(2));
const mode = o._[0];
try {
  if (mode === 'channel') await modeChannel(o);
  else if (mode === 'page') await modePage(o);
  else if (mode === 'sheet') await modeSheet(o);
  else {
    console.log('STYLE HARVEST — reusable reference capture\n');
    console.log('  node scripts/style-harvest.mjs channel <url|@handle|UCid> [--lang ur --region PK] [--watch 3]');
    console.log('  node scripts/style-harvest.mjs page <url> [--mobile] [--full]');
    console.log('  node scripts/style-harvest.mjs sheet <dir> [--cols 6 --cell 400]');
    console.log('\nIt uses the local Chrome; output goes to Documents/style-harvest/ (never into the repo).');
    process.exit(mode ? 2 : 0);
  }
} catch (e) {
  console.error('[harvest] failed:', String(e && e.message || e));
  process.exit(1);
}
