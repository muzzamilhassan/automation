// PICTURES AND CLIPS for the mixed documentary (issue #128, 2026-12-05).
// Every beat that shows a picture or a clip gets its file here, in this order:
//   archive → the free library (old artwork first) → a photo of the place → an AI drawing of the same subject
//   draw    → an AI drawing (Agnes AI, the owner's free key, one of three styles)
//   clip    → a real stock clip → a still picture of the same thing
// A beat where nothing is found gets `show.ready.source = "none"`: the renderer then
// shows a paper card made from the beat's own words, so no beat is ever blank.
// Money: all of it is free. The library (Wikimedia) asks for a contact User-Agent
// and about one request per second — faster answers 429; stock clips come through
// the Pixabay fetcher the pipeline already uses.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fetchBuffer } from './fetch-safe.mjs';
import { resolveBinary } from './ffmpeg.mjs';
import { fetchBroll } from '../explainer/broll-pixabay.mjs';
import { mediaNeeds, DRAW_STYLES } from './scene-show.mjs';
import { narrationRelevance } from './scene-vox.mjs';

export const WIKI_UA = 'QuarryStudio/1.0 (https://github.com/muzzamilhassan/automation; educational videos)';
const AGNES_URL = 'https://apihub.agnes-ai.com/v1/images/generations';
export const AGNES_GAP_MS = 6500; // the free tier makes 10 pictures a minute
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- choosing a picture (pure) ----
// an old artwork: what a history video wants to show when the narration is about people and events
const ART = /\b(paintings?|painted|fresco\w*|engravings?|etchings?|woodcuts?|woodblocks?|miniatures?|manuscripts?|illuminations?|illustrations?|drawings?|tapestr(?:y|ies)|textiles?|fabrics?|embroidery|mosaics?|chronicles?|tempera|oil on (?:canvas|wood|panel)|watercolou?rs?|lithographs?|prints?|portraits?|reliefs?|friezes?|scrolls?|triptych\w*|altarpieces?|codex)\b/i;
// a picture of our own time
const MODERN = /\b(photographs?|photographed|camera|aerial|airport|railway station|19[5-9]\d|20[0-2]\d)\b/i;
// never on screen: medical and gross pictures, sexual content, hate symbols, cruelty
const BLOCK = /\b(gangrene|lesions?|rash|rashes|buboes?|bubo|wounds?|wounded|injur(?:y|ed|ies)|autops(?:y|ies)|dissect\w*|cadavers?|corpses?|mummi\w*|naked|nudes?|nudity|penis|penes|vagina\w*|genital\w*|sex|porn\w*|erotic\w*|fetish\w*|swastika|nazi\w*|hitler|gore|bleeding|blood\w*|mutilat\w*|tortur\w*|behead\w*|executions?|executed|hanged)\b/i;
// a file that is not a scene to look at
const NOT_A_PICTURE = /\.(svg|gif|tiff?|ogv|webm|pdf|djvu)$/i;
const NOT_A_SCENE = /\b(logos?|icons?|locator|coat of arms|diagrams?|charts?|banknotes?|screenshots?|poster|postage|stamps?|banknote|philatel\w*|book covers?|title pages?)\b/i;
// a museum's study of an object (its back, its base, a plan of it): correct, but not what a story wants to show
const STUDY = /\b(pedestal|recto|verso|elevation|sketch|study)\b/i;
// a photo of our own time that shows the people working with an old object, not the object alone
const PEOPLE_PHOTO = /\b(digitis\w*|digitiz\w*|conservators?|restorers?|visitors?|tourists?|bystanders|exhibition (?:view|opening)|gallery view|museum (?:visitors|interior|staff))\b/i;
// a map file is never a scene to show — the video draws its own maps (a Wikipedia map with its
// legend and tiny text was once shown as a "historic portrait"): "Han Expansion.png", "Maps of the Han dynasty"
const IS_MAP = /\b(maps?|atlas|locator|expansion)\b/i;
const MAP_OF = /\b(maps?|atlas) of\b/i;
// words of a search that say nothing about what the picture must show
const STOP = new Set(['a', 'an', 'the', 'of', 'in', 'on', 'at', 'from', 'by', 'with', 'and', 'or', 'for', 'to', 'great', 'old', 'new', 'very', 'real', 'famous', 'scene', 'image', 'picture', 'photo', 'photograph', 'painting', 'drawing', 'artwork', 'illustration', 'art', 'showing',
  // the same words in the languages of many place and picture names
  'de', 'des', 'du', 'di', 'da', 'del', 'der', 'den', 'el', 'la', 'le', 'les', 'los', 'las', 'al', 'et', 'st']);

const strip = (s) => String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const noQuery = (u) => String(u || '').split('?')[0]; // the library adds "?utm_source=..." after the file name
const stemOf = (w) => w.replace(/ies$/, 'y').replace(/s$/, '');

/**
 * The words of a search that a picture must be about. Plurals are folded ("caravans" → "caravan").
 * Two-letter words stay: they are names ("Emperor WU of Han" — without "wu" every Han emperor matched,
 * and the portrait of Guangwu was shown for Wu).
 */
export function queryTerms(query) {
  return [...new Set(String(query || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 2 && !STOP.has(w)).map(stemOf))];
}

/**
 * How well a picture matches the search words. With three or fewer words all must match (half of
 * "Byzantine silk" is a different thing; "Emperor WU of Han" is not any Han emperor); with four or
 * more, all but one (a qualifier may be missing: "… Palermo").
 * The LAST word is the thing itself ("Silk Road MAP", "Byzantine SILK", "Mogao CAVES") and must always be
 * there — a photo of silk is no map. Long words may end differently than the planner wrote them
 * ("Bruegel" / "Brueghel"), so for those the first letters decide; y and i are one letter
 * ("bury" is the "burial" asked for). And the picture must name at least one of the words
 * itself (its file name or description) — or sit in categories that say all of them: categories
 * alone do not make a Ming portrait a picture of the Great Wall.
 */
export function relevance(row, terms = []) {
  if (!terms.length) return { hit: 0, need: 0, inTitle: 0, ok: true };
  const fold = (text) => text.replace(/y/g, 'i');
  const has = (t, text) => {
    if (t.endsWith('y') && new RegExp(`(^|[^a-z0-9])${t.slice(0, - 1)}(?:y|ies)`).test(text)) return true; // "city" finds "cities"
    // a long word may end differently than the planner wrote it ("Bruegel" / "Brueghel", "bury" / "burial"): its first letters decide
    const key = t.length >= 6 ? fold(t.slice(0, t.length - 2)) : t;
    return new RegExp(`(^|[^a-z0-9])${key}`).test(t.length >= 6 ? fold(text) : text);
  };
  const title = String(row.title || '').toLowerCase();
  const about = [title, row.description, row.tags].filter(Boolean).join(' ').toLowerCase();
  const hit = terms.filter((t) => has(t, about)).length;
  const inTitle = terms.filter((t) => has(t, title)).length;
  const need = terms.length <= 3 ? terms.length : terms.length - 1;
  const headIn = terms.length === 1 || has(terms[terms.length - 1], about);
  // a picture must name at least one of the words itself, or sit in categories that say all of
  // them — a Ming portrait in "Clothing of China" and "Hanfu in art" is no "Great Wall of China Han"
  const ownHit = terms.some((t) => has(t, [title, row.description].filter(Boolean).join(' ').toLowerCase()));
  const byCategory = terms.every((t) => has(t, String(row.tags || '').toLowerCase()));
  return { hit, need, inTitle, ok: hit >= need && headIn && (ownHit || byCategory) };
}

/** May this picture be shown, and if not, why not. `minW` raises the size floor for a look that fills the whole frame. */
export function pictureAllowed(c, { minW = 0 } = {}) {
  const t = String(c.title || '');
  // the description and categories are read too: the "Emperor Wu of Han" file that was shown
  // as history is a POSTAGE STAMP, and only its description says so
  const about = [t, c.description, c.tags].filter(Boolean).join(' ');
  if (NOT_A_PICTURE.test(t) || NOT_A_SCENE.test(about) || PEOPLE_PHOTO.test(t) || IS_MAP.test(t) || MAP_OF.test(`${c.description || ''} ${c.tags || ''}`)) return { ok: false, why: 'not a picture' };
  if (BLOCK.test(t) || BLOCK.test(String(c.description || ''))) return { ok: false, why: 'medical or gross' };
  const lic = String(c.licence || '').toLowerCase();
  const free = (/cc[- ]by\b/.test(lic) && !/[- ]nc\b|[- ]nd\b|noderiv|noncommercial/.test(lic)) || /public domain|cc0|no restrictions|pdm/.test(lic);
  if (!free) return { ok: false, why: 'licence' };
  // big enough for the screen. A tall page lies whole on its print and is never more than about
  // 490 px high there (the picture panel of MixedDoc), so its height is what counts: 450 × 613 is
  // the portrait of Emperor Wu of Han
  const w = +c.width, h = +c.height;
  if (minW) {
    // a full-frame look shows the picture at 1920 wide: a 450 px portrait turns to mush.
    // Both sides must clear the floor (a tall scan is fine when it is tall AND wide enough).
    if (!(w >= minW && h >= Math.round(minW * 0.52))) return { ok: false, why: 'too small for a full frame' };
    return { ok: true };
  }
  const tallPage = h > w && h / w <= 1 / 0.6 && h >= 520;
  if (!(tallPage || (w >= 900 && h >= 600))) return { ok: false, why: 'too small' };
  return { ok: true };
}

/** How well a picture serves a history video: old artwork first, wide pictures, big and free. */
export function scorePicture(c) {
  const t = String(c.title || ''), d = String(c.description || '');
  const lic = String(c.licence || '').toLowerCase();
  let s = 0;
  s += (ART.test(t) ? 6 : ART.test(d) ? 3 : 0);
  if (MODERN.test(t)) s -= 1;
  else if (MODERN.test(d)) s -= 0.5;
  // a museum's study of an object (a conservation sheet, an X-ray, a plan) is correct but dull:
  // "Legendary Leizu" opened on a grey study sheet before the painted portrait (run 47996140310)
  if (STUDY.test(t)) s -= 4;
  else if (STUDY.test(d)) s -= 2;
  s += /public domain|cc0|no restrictions|pdm/.test(lic) ? 1.5 : 1;
  const ar = +c.width / +c.height;
  s += ar >= 1.2 && ar <= 2.3 ? 1.5 : ar < 1 ? -0.5 : 0.5; // a tall picture is shown whole on a card, so it loses little
  if (c.lead) s += 1; // the main picture of an article on the subject
  s += Math.min(1, Math.max(0, (+c.width - 900) / 1500));
  return s;
}

/** The best allowed picture for a search, or null. want "art" = only an old artwork will do. The picture that is most about the search words wins; a picture that is not about them never wins. `skip` names the files that are already in the video. */
export function pickPicture(rows, want = 'art', terms = [], skip = new Set(), { minW = 0 } = {}) {
  const good = (rows || [])
    .filter((r) => pictureAllowed(r, { minW }).ok && relevance(r, terms).ok && !skip.has(String(r.title || '')))
    .map((r) => {
      const rel = relevance(r, terms);
      return {
        r,
        art: ART.test(String(r.title || '')) ? 2 : ART.test(String(r.description || '')) ? 1 : 0,
        on: terms.length ? (rel.hit + rel.inTitle) / (2 * terms.length) : 0, // a word in the name counts twice
      };
    })
    .filter((x) => want !== 'art' || x.art > 0)
    .map((x) => ({ ...x, s: scorePicture(x.r) }))
    .filter((x) => x.s >= (want === 'art' ? 4 : 2))
    // the main picture of an article on the subject first (the portrait of Emperor Wu, not a photo of
    // his tomb whose file name happens to say "Emperor Han Wudi"); then the picture that names the
    // words itself; then the better picture
    .sort((a, b) => Number(STUDY.test(String(a.r.title || ''))) - Number(STUDY.test(String(b.r.title || ''))) || Number(!!b.r.lead) - Number(!!a.r.lead) || b.on - a.on || b.s - a.s);
  return good.length ? good[0].r : null;
}

/** The library's image-info answer → rows for pickPicture (text cleaned, tracking tail cut). `of` maps a file to the article it sits in. */
export function rowsFromImageInfo(api, { lead = [], of = {} } = {}) {
  const out = [];
  const name = (t) => String(t || '').replace(/^File:/, '').replace(/_/g, ' '); // the main picture comes with underscores, the file list with spaces
  const main = lead.map(name);
  const articleOf = Object.fromEntries(Object.entries(of).map(([k, v]) => [name(k), v]));
  for (const p of Object.values((api && api.query && api.query.pages) || {})) {
    const ii = Array.isArray(p.imageinfo) ? p.imageinfo[0] : null;
    if (!ii || !ii.url || !(+ii.width > 0)) continue;
    const meta = ii.extmetadata || {};
    out.push({
      title: name(p.title),
      article: articleOf[name(p.title)] || '',
      url: noQuery(ii.url),
      thumb: noQuery(ii.thumburl),
      width: +ii.width,
      height: +ii.height,
      licence: strip(meta.LicenseShortName?.value),
      description: strip([meta.ImageDescription?.value, meta.ObjectName?.value].filter(Boolean).join(' ')).slice(0, 400),
      tags: strip(meta.Categories?.value).slice(0, 200),
      artist: strip(meta.Artist?.value).slice(0, 60),
      lead: main.includes(name(p.title)),
    });
  }
  return out;
}

// ---- drawings (Agnes AI, free tier) ----
// Every prompt ends with the same negatives. "no maps, no diagrams, no charts, no arrows,
// no connecting lines" is not decoration: run 48341526634 asked for "a network of desert
// oases, mountain passes and sea lanes linking continents" and got a flat blue schematic
// with boxes and radiating lines — a diagram, which the owner had explicitly ruled out
// ("dont' add map"). The style prompt now says what NOT to draw, so the wording of the
// scene alone cannot turn a picture beat into a diagram.
const NO_DIAGRAM = 'no maps, no diagrams, no charts, no graphs, no arrows, no connecting lines, no schematic, no infographic';
const STYLES = {
  engraving: (s) => `Vintage 19th century steel engraving illustration of ${s}, fine crosshatching, sepia ink on aged paper, detailed, no text, no letters, no words, ${NO_DIAGRAM}`,
  flat: (s) => `Flat vector editorial illustration for a history video essay, limited palette of deep navy, cream and warm gold, simple bold shapes, ${s}, subtle paper texture, no text, no letters, no words, ${NO_DIAGRAM}`,
  paper: (s) => `Paper cutout collage illustration, layered torn paper shapes with soft shadows: ${s}, cream, navy and gold paper, on a craft paper background, no text, no letters, no words, ${NO_DIAGRAM}`,
  photo: (s) => `Cinematic wide photograph of ${s}, natural light, muted navy and cream tones, soft film grain, no text, no letters, no words`,
};

/** The picture request for a drawing. Three styles (the owner chose all three) and a photo look. */
export function agnesPrompt(subject, style = 'engraving') {
  const s = String(subject || '').replace(/[\s.!?]+$/, '');
  return (STYLES[style] || STYLES.engraving)(s);
}

/** One picture from Agnes AI; null when the service is down or the key is missing. The key travels only in the header. */
export async function agnesImage({ key, prompt, size = '1K', ratio = '16:9', fetchImpl = fetch, sleep = pause, log = () => {}, timeoutMs = 360000 }) {
  if (!key || !prompt) return null;
  for (let a = 1; a <= 3; a++) {
    let r;
    try {
      r = await fetchImpl(AGNES_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: 'agnes-image-2.5-flash', prompt, size, aspect_ratio: ratio, n: 1 }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      log(`[media] drawing: ${String(e.message).slice(0, 80)}`);
      await sleep(4000 * a);
      continue;
    }
    if (r.status === 429 || r.status >= 500) { log(`[media] drawing: HTTP ${r.status} — waiting`); await sleep(AGNES_GAP_MS * a); continue; }
    if (!r.ok) { log(`[media] drawing: HTTP ${r.status}`); return null; }
    let j = null;
    try { j = await r.json(); } catch { j = null; }
    const d = (j && j.data && j.data[0]) || {};
    if (d.b64_json) return { buf: Buffer.from(d.b64_json, 'base64') };
    if (d.url) {
      try {
        const ir = await fetchImpl(d.url, { signal: AbortSignal.timeout(120000) });
        if (ir.ok) return { buf: Buffer.from(await ir.arrayBuffer()) };
      } catch { /* fall through: no picture */ }
    }
    return null;
  }
  return null;
}

let lastDrawing = 0;

// the size written in a picture's first bytes (PNG): the renderer lays a picture out by it
export const pngSize = (b) => (Buffer.isBuffer(b) && b.length > 24 && b[0] === 0x89 && b[1] === 0x50 ? { w: b.readUInt32BE(16), h: b.readUInt32BE(20) } : {});

/** A drawing of a scene; the free tier is kept to one picture every AGNES_GAP_MS. */
export async function makeDrawing({ key, subject, style, fetchImpl = fetch, log = () => {}, sleep = pause, now = Date.now }) {
  if (!key || !subject) return null;
  const wait = lastDrawing + AGNES_GAP_MS - now();
  if (lastDrawing && wait > 0) await sleep(wait);
  lastDrawing = now();
  const t0 = now();
  const out = await agnesImage({ key, prompt: agnesPrompt(subject, style), fetchImpl, log, sleep });
  if (!out || !out.buf || out.buf.length < 5000) { log(`[media] no drawing for "${String(subject).slice(0, 50)}"`); return null; }
  log(`[media] drawing (${style}) "${String(subject).slice(0, 50)}" in ${((now() - t0) / 1000).toFixed(0)}s`);
  return { buf: out.buf, ext: 'png', ...pngSize(out.buf) };
}

// ---- the free library (Wikimedia) ----
let lastCall = 0;

async function wiki(params, { host = 'https://en.wikipedia.org', fetchImpl = fetch, ua = WIKI_UA, gapMs = 1100, step = 'ask' } = {}) {
  for (let a = 1; a <= 4; a++) {
    const wait = lastCall + gapMs - Date.now();
    if (lastCall && wait > 0) await pause(wait);
    lastCall = Date.now();
    let r;
    try {
      r = await fetchImpl(`${host}/w/api.php?${new URLSearchParams({ format: 'json', ...params })}`, { headers: { 'User-Agent': ua }, signal: AbortSignal.timeout(25000) });
    } catch (e) {
      // a dropped line is common; the library is asked again
      if (a === 4) throw new Error(`${step}: no answer (${String(e.message).slice(0, 40)})`);
      await pause([2000, 5000, 10000][a - 1] || 2000);
      continue;
    }
    if (r.status === 429) { await pause(6000 * a); continue; }
    if (!r.ok) throw new Error(`${step}: HTTP ${r.status}`);
    return r.json();
  }
  throw new Error(`${step}: the library asked to slow down (429)`);
}

/**
 * A free picture of a subject: first the main picture and the pictures inside the
 * articles on the subject, then a direct file search. Old artwork first ("art"),
 * or any good picture of a place ("place"). Null when nothing suitable exists. `skip` names the
 * files that must not come again (they are already in the video).
 */
export async function findLibraryPicture(query, want = 'art', { fetchImpl = fetch, ua = WIKI_UA, gapMs = 1100, log = () => {}, skip = new Set(), minW = 0 } = {}) {
  const q = String(query || '').trim();
  if (!q) return null;
  const terms = queryTerms(q);
  let pick = null;
  let how = '';
  let why = '';
  // 1. the main picture and the pictures inside the articles on the subject
  try {
    const s = await wiki({ action: 'query', list: 'search', srsearch: q, srlimit: 6 }, { fetchImpl, ua, gapMs, step: 'search' });
    const found = (((s.query || {}).search) || []).filter((h) => h.ns === 0).map((h) => h.title);
    // articles named after the search's words come first (a search for "Black Death" also lists death metal).
    // Here every word but one is enough: "Black Death" is the article for "Black Death burial" — the pictures inside are checked strictly
    const named = found.filter((t) => { const r = relevance({ title: t }, terms); return r.hit >= r.need; });
    const titles = (named.length ? named : found).slice(0, 4);
    if (titles.length) {
      const p = await wiki({ action: 'query', titles: titles.join('|'), redirects: 1, prop: 'pageimages|images', piprop: 'name|original', imlimit: 60 }, { fetchImpl, ua, gapMs, step: 'articles' });
      const lead = [];
      const files = [];
      const of = {};
      for (const pg of Object.values((p.query || {}).pages || {})) {
        if (pg.pageimage) { lead.push(`File:${pg.pageimage}`); of[`File:${pg.pageimage}`] = pg.title; }
        for (const im of pg.images || []) {
          if (/\.(jpe?g|png|webp)$/i.test(im.title) && !files.includes(im.title)) files.push(im.title);
          of[im.title] = pg.title;
        }
      }
      // an article can hold sixty pictures and twenty-four are asked about (one call): the ones named after
      // the search's words go first — with fourteen, the portrait of Marcus Aurelius fell just outside
      const onTopic = (t) => relevance({ title: t.replace(/^File:/, '') }, terms).hit > 0;
      const asks = [...new Set([...lead, ...files.filter(onTopic), ...files])].slice(0, 24);
      if (asks.length) {
        const ii = await wiki({ action: 'query', titles: asks.join('|'), prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: 1600 }, { fetchImpl, ua, gapMs, step: 'file info' });
        pick = pickPicture(rowsFromImageInfo(ii, { lead, of }), want, terms, skip, { minW });
        if (pick) how = `article "${pick.article || titles[0]}"`;
      }
    }
  } catch (e) {
    why = String(e.message).slice(0, 80);
  }
  // 2. a direct search among all the files. Both libraries answer the same search;
  //    the second is asked only when the first cannot be reached.
  if (!pick) {
    for (const [name, host] of [['wikipedia', 'https://en.wikipedia.org'], ['commons', 'https://commons.wikimedia.org']]) {
      if (pick) break;
      try {
        const c = await wiki({ action: 'query', generator: 'search', gsrsearch: `${q} filetype:bitmap`, gsrlimit: 12, gsrnamespace: 6, prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: 1600 }, { host, fetchImpl, ua, gapMs, step: `file search on ${name}` });
        // the long tail of a file search is where the studies live (the plan of a pedestal): only a real scene
        pick = pickPicture(rowsFromImageInfo(c).filter((r) => !STUDY.test(String(r.title || ''))), want, terms, skip, { minW });
        if (pick) how = 'file search';
        break;
      } catch (e) {
        why = why || String(e.message).slice(0, 80);
      }
    }
  }
  if (!pick) {
    log(`[media] library: no ${want === 'art' ? 'old artwork' : 'picture'} about "${q}"${why ? ` (${why})` : ''}`);
    return null;
  }
  try {
    const { buf } = await fetchBuffer(pick.width > 2000 && pick.thumb ? pick.thumb : pick.url, { timeoutMs: 90000, headers: { 'User-Agent': ua } });
    if (buf.length < 8000) return null;
    log(`[media] picture (${want}, ${how}): "${pick.title}" — ${pick.licence}`);
    return { buf, ext: /\.(png|webp)$/i.test(pick.url) ? 'png' : 'jpg', credit: `${pick.artist ? `${pick.artist} · ` : ''}Wikimedia Commons`, licence: pick.licence, w: pick.width, h: pick.height, of: pick.title, about: [pick.title, pick.description].filter(Boolean).join(' ') };
  } catch (e) {
    log(`[media] library: download failed — ${String(e.message).slice(0, 60)}`);
    return null;
  }
}

// ---- stock clips (Pixabay, through the fetcher the pipeline already uses) ----

/** A stock clip is often 4K: a 720p copy of it renders several times faster and looks the same in the panel. The original is kept when this fails. */
export function shrinkClip(file, { run = (args) => spawnSync(resolveBinary('ffmpeg'), args, { stdio: 'ignore' }), out = file.replace(/\.[a-z0-9]+$/i, '') + '.web.mp4' } = {}) {
  try {
    const r = run(['-y', '-loglevel', 'error', '-i', file, '-vf', "scale='min(1280,iw)':-2", '-r', '30', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]);
    if (!r || r.status !== 0 || !fs.existsSync(out) || fs.statSync(out).size < 10000) return file;
    return out;
  } catch {
    return file;
  }
}

// A clip filmed on a GREEN SCREEN is made to be cut out: shown raw it is a horse on bright
// green (the last beat of run 47988886511). Its green is a very bright, very saturated green
// (77, 255, 36 in that clip after compression); grass and leaves keep at least about half as much
// red as green, or are darker.
/** The share of RGB pixels (`bytes` = raw rgb24) that are chroma green. */
export function greenShare(bytes) {
  let green = 0;
  const n = Math.floor(bytes.length / 3);
  for (let i = 0; i < n; i++) {
    const r = bytes[i * 3], g = bytes[i * 3 + 1], b = bytes[i * 3 + 2];
    if (g >= 170 && r < g * 0.42 && b < g * 0.45) green++;
  }
  return n ? green / n : 0;
}

/** Is this video filmed on a green screen? One small frame, one second in, decides. A clip that cannot be read is not refused here. */
export function isGreenScreen(file, { run = (args) => spawnSync(resolveBinary('ffmpeg'), args, { maxBuffer: 8 << 20 }) } = {}) {
  try {
    const r = run(['-v', 'error', '-ss', '1', '-i', file, '-vf', 'scale=64:36', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
    if (!r || r.status !== 0 || !r.stdout || r.stdout.length < 64 * 36 * 3) return false;
    return greenShare(r.stdout) > 0.3;
  } catch {
    return false;
  }
}

// A clip of the WRONG CENTURY is the same failure as a green screen: the "Silk gifts horsemen"
// beat of run 47996140310 showed a modern white car on a dirt road, captioned "Silk caravans on
// the steppe", because the search words ("road", "steppe") matched a car advert. When the beat is
// about people, animals or goods that moved, a vehicle made of metal and glass is never the shot.
const ANACHRONISTIC_SUBJECT = /\b(caravans?|silk|camel|camels|horse|horses|horsemen|riders?|merchants?|traders?|pilgrims?|soldiers?|legion\w*|army|armies|spice|paper|scroll|han|roman|medieval|ancient)\b/i;
// words a stock caption uses for a motor vehicle, and the query words that mean "on foot / on an animal"
const MODERN_VEHICLE = /\b(cars?|trucks?|lorr(?:y|ies)|vans?|suv|pickups?|automobiles?|vehicles?|jeeps?|motorcycles?|bikes?|motorbikes?|buses?|coach|highway|motorway|traffic|parking|4x4|off-?road(?:er|ers)?|dirt road|asphalt|tarmac)\b/i;
const ON_AN_ANIMAL = /\b(caravans?|steppe|camel|horse|horsem(en)?|desert|dune|silk|merchants?|traders?)\b/i;

/** Would this clip show a modern vehicle in a scene that must not have one? Pure. */
export function anachronisticClip(query, caption = '') {
  const q = String(query || '');
  const c = String(caption || '');
  if (!ON_AN_ANIMAL.test(q)) return false;             // the scene is not a "people/animals moving" one
  if (!MODERN_VEHICLE.test(c)) return false;           // the clip's own words do not say "car"
  return ANACHRONISTIC_SUBJECT.test(q) || /\b(road|steppe|desert)\b/i.test(q);
}

/** A moving clip of a subject from the free stock library, shrunk for the render. Null when there is none — when it is filmed on a green screen, or when it shows a modern vehicle in a scene of an older world (the beat then shows a still that is made to move). */
export async function findStockClip({ key, query, outPath, minDurationSec = 6, shrink = shrinkClip, log = () => {}, green = isGreenScreen, fetchClip = fetchBroll }) {
  if (!key || !query) return null;
  const r = await fetchClip({ key, query, minDurationSec, outPath });
  if (!r || !fs.existsSync(r.file)) return null;
  const file = shrink(r.file);
  if (green(file)) {
    for (const f of [file, r.file]) { try { fs.unlinkSync(f); } catch { /* already gone */ } }
    log(`[media] stock clip "${query}" is filmed on a green screen — not shown, the beat takes a still`);
    return null;
  }
  // the words the clip came with (Pixabay returns its tags) decide whether it is the wrong century
  if (anachronisticClip(query, r.tags || r.caption || '')) {
    for (const f of [file, r.file]) { try { fs.unlinkSync(f); } catch { /* already gone */ } }
    log(`[media] stock clip "${query}" shows a modern vehicle — not shown, the beat takes a still`);
    return null;
  }
  return { file, duration: r.duration, w: r.width, h: r.height, small: file !== r.file };
}

// how the later pictures of one beat look at its subject: as the planner wrote it, then nearer, then wider
const FRAMING = ['', 'a close view of', 'a wide view of'];
const framed = (text, k) => (FRAMING[k] ? `${FRAMING[k]} ${text[0].toLowerCase()}${text.slice(1)}` : text);

/**
 * Fetch the picture or clip of every beat that needs one (in place: `scene.show.ready`).
 * A beat shows more than one picture when `show.shots` (lib/scene-show.mjs) asks for them:
 * the others wait in `show.next`.
 * @returns {{ tally: {library:number, ai:number, stock:number, none:number}, credits: string[] }}
 */
export async function resolveSceneMedia(scenes, { outDir, relDir = '', log = () => {}, keys = {}, library, drawing, video, artOnly = false, minW = 0, styles = DRAW_STYLES, strictRelevance = false } = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  const lib = library || ((q, want, skip) => findLibraryPicture(q, want, { log, skip, minW }));
  const draw = drawing || ((subject, style) => makeDrawing({ key: keys.agnes, subject, style, log }));
  const clip = video || ((q, outPath) => findStockClip({ key: keys.pixabay, query: q, outPath, log }));
  const rel = (file) => (relDir ? `${relDir}/${path.basename(file)}` : path.basename(file));
  const tally = { library: 0, ai: 0, stock: 0, none: 0 };
  const credits = [];
  const shown = new Set(); // one library picture is never shown twice in one video
  // the same picture again would look like a mistake: the beat goes on to the next source
  const fresh = async (q, want) => {
    const g = await lib(q, want, shown);
    if (g && g.of && shown.has(g.of)) { log(`[media] "${g.of}" is already in this video — looking for something else`); return null; }
    return g;
  };
  // the drawings of one video never use the same style twice in a row — a drawing that stands in
  // for a missing picture included — so all three styles appear
  let lastStyle = null;
  const styleFor = (pref) => {
    const style = styles.includes(pref) && pref !== lastStyle ? pref : styles[(styles.indexOf(lastStyle) + 1) % styles.length];
    lastStyle = style;
    return style;
  };

  for (const si of mediaNeeds(scenes)) {
    const show = scenes[si].show;
    const stem = `s${String(si + 1).padStart(2, '0')}-${show.kind}`;
    const subject = show.find || show.draw;
    // THE WORDS BEING SPOKEN WHILE THIS PICTURE IS ON SCREEN. The owner's complaint
    // (2026-12-08): "the images you are picks its zero% not relateve with that words which
    // carry on that time". Every picture is now checked against these before it is used.
    const said = (scenes[si].lines || []).map((l) => l.say || '').filter(Boolean);
    if (show.kind === 'clip') {
      const c = await clip(show.find, path.join(outDir, `${stem}.mp4`));
      if (c) {
        show.ready = { file: rel(c.file), source: 'stock', duration: c.duration, of: show.find };
        tally.stock++;
        credits.push(`scene ${si + 1}: stock video (Pixabay) — "${show.find}"`);
        log(`[media] scene ${si + 1}: stock clip "${show.find}" ${c.duration}s${c.small ? ' (a 720p copy for the render)' : ''}`);
        continue;
      }
    }
    // a new picture about every six seconds of a beat (lib/scene-show.mjs `pictureShots`), the
    // camera closer to a detail in between: a beat is never one still picture
    const many = Math.min(FRAMING.length, 1 + Math.max(0, ...(show.shots || []).map((s) => Number(s.pic) || 0)));
    // all the drawings of one beat share a style: the same subject nearer or wider is one family
    let beatStyle = null;
    const styleOnce = () => beatStyle || (beatStyle = styleFor(show.kind === 'draw' ? show.style : 'engraving'));
    const shots = [];
    for (let k = 0; k < many; k++) {
      let got = null;
      let source = 'none';
      let asked = subject;
      if (show.kind === 'archive') {
        got = await fresh(show.find, show.want || 'art');
        if (got && strictRelevance) {
          // a picture whose own name and description share no word with the narration is
          // the wrong picture, however good it looks. Reject it and draw the beat instead.
          const rel = narrationRelevance(got.about || got.of || '', said);
          if (!rel.ok) {
            log(`[media] scene ${si + 1}: "${got.of || show.find}" is not about the narration (${rel.shared.length}/${rel.need} shared words) — drawing it instead`);
            got = null;
          }
        }
        // artOnly (the image-led look): never fall back to a PHOTOGRAPH of the place. On
        // 2026-12-08 a modern snapshot of two tourists in polo shirts was shown for
        // "Watchtowers along the desert" — a photo of the spot, not of the story. A drawing
        // of the same subject is always better than a snapshot of today.
        if (!got && show.want !== 'place' && !artOnly) got = await fresh(show.find, 'place');
        if (got) source = 'library';
        else {
          // drawn from the beat's own action when the planner supplied one; the artwork's
          // title is only a last resort (it produces an illustration of a painting)
          asked = show.draw || subject;
          got = await draw(asked, styleOnce());
          if (got) source = 'ai';
        }
      } else if (show.kind === 'draw') {
        asked = framed(show.draw, k);
        got = await draw(asked, styleOnce());
        if (got) source = 'ai';
      } else {
        // no moving footage of it: a still picture stands in (the renderer makes it move)
        got = await fresh(show.find, 'place');
        if (got) source = 'library';
        else { asked = `${FRAMING[k] || FRAMING[2]} ${show.find}`; got = await draw(asked, 'photo'); if (got) source = 'ai'; }
      }
      if (!got) break;
      if (source === 'library' && got.of) shown.add(got.of);
      const file = path.join(outDir, `${stem}${k ? `-${k + 1}` : ''}.${got.ext}`);
      fs.writeFileSync(file, got.buf);
      shots.push({
        ready: {
          file: rel(file), source,
          ...(show.kind === 'clip' ? { as: 'still' } : {}),
          ...(got.credit ? { credit: got.credit } : {}), ...(got.licence ? { licence: got.licence } : {}),
          ...(got.w ? { w: got.w, h: got.h } : {}), // the renderer lays the picture out by its shape
        },
        by: source === 'ai' ? 'AI illustration (Agnes)' : `${got.credit}${got.licence ? ` (${got.licence})` : ''}`,
        asked,
      });
      tally[source]++;
    }
    if (!shots.length) {
      show.ready = { source: 'none' };
      tally.none++;
      log(`[media] scene ${si + 1}: nothing found for "${subject}" — the beat shows a paper card`);
      continue;
    }
    show.ready = shots[0].ready;
    if (shots.length > 1) show.next = shots.slice(1).map((s) => s.ready);
    for (const [k, s] of shots.entries()) {
      credits.push(`scene ${si + 1}: ${s.by} — "${s.asked}"`);
      log(`[media] scene ${si + 1}: ${s.ready.source} "${s.asked}"${k ? ` (picture ${k + 1} of the beat)` : ''}`);
    }
  }
  return { tally, credits };
}
