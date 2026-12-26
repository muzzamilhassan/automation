// Slide posts: one channel's run (docs/superpowers/specs/2026-12-26-slide-posts.md). Every outside action comes in through
// deps, so a dry run simply has none of them; slide-posts.mjs is the command that wires the real ones.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LOOKS, lookFor, paletteFor, noteFor } from './looks.mjs';
import { writeSlides } from './writer.mjs';
import { nextScript, slideTargets, enqueueSlides, slideId } from './queue.mjs';

const PHOTO_AVOID = ['bikini', 'lingerie', 'swimsuit', 'gun', 'weapon', 'blood', 'cigarette', 'beer', 'halloween', 'crypto', 'bitcoin', 'text', 'sign', 'logo', 'letters'];

/** SL5: a photo for every slide, never the same one twice. → { ok, slides, credits } */
export async function addPhotos(slides, { dir, fallback, fetchers }) {
  const used = new Set(), out = [], credits = [];
  for (let i = 0; i < slides.length; i++) {
    const { search, ...s } = slides[i];
    const img = `p${i + 1}.jpg`, outPath = path.join(dir, img);
    let r = null;
    for (const query of [search, fallback]) for (const f of fetchers) r = r || await f({ query, outPath, orientation: 'landscape', match: { used, avoid: PHOTO_AVOID } });
    if (!r) return { ok: false, error: `no photo for slide ${i + 1} ("${search}")` };
    out.push({ ...s, img });
    if (r.source) credits.push(`Slide ${i + 1}: ${r.source.author || 'unknown'}, ${r.source.provider} (${r.source.page_url || ''})`);
  }
  return { ok: true, slides: out, credits };
}

export const captionFor = ({ caption, tags = [], note = '' }) => [caption, note, tags.map((t) => `#${t}`).join(' ')].filter(Boolean).join('\n\n');
export const altsFor = (slides) => slides.map((s, i) => `Slide ${i + 1} of ${slides.length}: ${s.big}. ${s.text}`);

/** YouTube shows posts square: the same picture with its own edges carried out to a square. */
async function squares(files, dir) {
  const sharp = (await import('sharp')).default;
  const out = [];
  for (const [i, f] of files.entries()) {
    const to = path.join(dir, `${i + 1}.jpg`);
    await sharp(f).extend({ left: 135, right: 135, extendWith: 'copy' }).jpeg({ quality: 92 }).toFile(to);
    out.push(to);
  }
  return out;
}

/**
 * One channel. deps carry every outside action, so a dry run simply has none of them:
 * { dbClient, store, call, fetchers, render, upload(files) , zip(dir) , notify(fields) , log, now }
 */
export async function runChannel(slug, { kit, dry = false, look = null, out = null, deps }) {
  const { log = console.log } = deps;
  const next = await nextScript(deps.dbClient, slug);
  if (!next.script && !dry) { log(`[slides] ${slug}: nothing to do (${next.reason})`); return { ok: true, skipped: next.reason }; }
  const script = next.script || (await deps.dbClient(`SELECT id, title, full_render_input FROM scripts WHERE channel_id = $1 AND kind = 'doc' AND status = 'consumed' ORDER BY created_at DESC LIMIT 1`, [slug]))[0];
  if (!script) return { ok: false, error: 'no script' };
  let targets = [];
  if (!dry) {
    const t = await slideTargets(deps.store, slug);
    if (!t.ok) return { ok: false, error: 'could not read the accounts' };
    if (!t.targets.length) { log(`[slides] ${slug}: no switched-on, connected account`); return { ok: true, skipped: 'no account' }; }
    targets = t.targets;
  }
  const w = await writeSlides(script.full_render_input || {}, { label: kit.label, niche: kit.niche, call: deps.call(slug, `slides:${slug}:${script.id}`), log });
  if (!w.ok) { log(`[slides] ${slug}: no post — ${w.error}`); return { ok: false, error: w.error }; }

  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'slides-'));
  try {
    const dir = path.join(work, 'pub');
    fs.mkdirSync(dir);
    const ph = await addPhotos(w.slides, { dir, fallback: kit.theme || kit.niche || 'nature', fetchers: deps.fetchers });
    if (!ph.ok) { log(`[slides] ${slug}: no post — ${ph.error}`); return { ok: false, error: ph.error }; }
    const looks = look === 'all' ? LOOKS : [LOOKS.includes(look) ? look : lookFor(next.nth)];
    const base = dry ? out : work;
    fs.mkdirSync(base, { recursive: true });
    const id = slideId(script.id);
    const files = await deps.render({ dir, posts: looks.map((l) => ({ slides: ph.slides, look: l, label: kit.label, pal: paletteFor(slug), out: path.join(base, `${dry ? slug : id}-${l}`) })) });
    const title = w.slides[0].big, caption = captionFor({ ...w, note: noteFor(slug) });
    if (dry) {
      fs.writeFileSync(path.join(base, `${slug}-post.json`), JSON.stringify({ script: script.title, title, caption, slides: ph.slides, sources: w.sources, credits: ph.credits }, null, 1));
      log(`[slides] ${slug}: dry run, ${files.flat().length} pictures in ${base}`);
      return { ok: true, dry: true, files: files.flat() };
    }
    const up = await deps.upload(files[0].map((f, i) => ({ name: `${id}-${i + 1}.jpg`, bytes: fs.readFileSync(f), type: 'image/jpeg' })));
    if (!up.ok) return { ok: false, error: up.error };
    const q = await enqueueSlides({ store: deps.store, slug, targets, scriptId: script.id, title, caption, look: looks[0], alts: altsFor(ph.slides), asset: { kind: 'slides', tag: up.tag, ids: up.assets.map((a) => a.id) }, now: deps.now ? deps.now() : new Date() });
    if (!q.created) return { ok: false, error: q.errors.join('; ') || 'already queued' };
    log(`[slides] ${slug}: ${files[0].length} pictures (${looks[0]}), ${q.created} post(s) queued`);
    // YouTube has no tool for this: a ready folder goes to the owner. A failure here never touches the queued posts.
    try {
      const yt = path.join(work, 'youtube');
      fs.mkdirSync(yt);
      await squares(files[0], yt);
      fs.writeFileSync(path.join(yt, 'text.txt'), `${title}\n\n${caption}\n`);
      fs.writeFileSync(path.join(yt, 'photo-credits.txt'), ph.credits.join('\n') + '\n');
      const z = await deps.upload([{ name: `${id}-youtube.zip`, bytes: await deps.zip(yt), type: 'application/zip' }]);
      if (z.ok) await deps.notify({ kind: 'info', channel: slug, title: 'Picture post ready for YouTube', message: [`"${title}" is queued for ${targets.map((t) => (t.platform === 'facebook' ? 'Facebook' : 'Instagram')).join(' and ')} by itself.`, 'For YouTube: download the folder, then Create, Post, add the pictures in order and paste the text.'], url: z.assets[0].url, urlLabel: 'the YouTube folder' });
    } catch (e) { log(`[slides] ${slug}: the YouTube folder was not made (${String(e.message).slice(0, 120)})`); }
    return { ok: true, queued: q.created };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}
