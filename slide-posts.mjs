// Slide posts: the daily run (docs/superpowers/specs/2026-12-26-slide-posts.md).
//
//   node slide-posts.mjs                              every channel in SLIDE_POSTS
//   node slide-posts.mjs --dry --channel <slug> [--look magazine|thread|mix|all] [--out <folder>]
//                                                     only makes the pictures: nothing stored, queued or sent (SL11)
//
// CI: .github/workflows/slide-posts.yml. Posting itself is social-publisher.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { slideChannels } from './lib/slides/looks.mjs';
import { runChannel } from './lib/slides/run.mjs';

async function main() {
  (await import('./lib/env.mjs')).loadEnv();
  const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : null; };
  const dry = process.argv.includes('--dry');
  const one = arg('channel');
  const slugs = dry ? [one].filter(Boolean) : slideChannels().filter((s) => !one || s === one);
  if (!slugs.length) { console.log(dry ? '[slides] a dry run needs --channel' : '[slides] switched off (SLIDE_POSTS)'); process.exit(dry ? 1 : 0); }
  const { db, dbReady, closeDb } = await import('./studio/lib/db.mjs');
  if (!dbReady) { console.log('[slides] no database configured'); process.exit(1); }
  const { adaptPostgres } = await import('./studio/lib/provider-routing.js');
  const { resolveBrand } = await import('./lib/brand-resolve.mjs');
  const { makeRouteCall } = await import('./lib/story-plan-shadow.mjs');
  const { fetchPhoto, fetchPhotoPixabay } = await import('./explainer/assets-photos.mjs');
  const { renderSlides } = await import('./explainer/render-slides.mjs');
  // SL11: on a machine without the vault key the shared code raises an alert — a dry run then uses the shared AI keys, silently
  const { routeAndCall } = await import('./lib/ai-adapter.mjs');
  const quiet = dry && !process.env.MASTER_KEY ? { route: (cap, o) => routeAndCall(cap, { ...o, injected: { ...(o.injected || {}), keys: () => {} } }) } : {};
  const deps = {
    dbClient: adaptPostgres(db),
    call: (slug, jobId) => makeRouteCall({ slug, jobId, ...quiet }),
    fetchers: [(o) => fetchPhoto({ ...o, key: process.env.PEXELS_API_KEY }), (o) => fetchPhotoPixabay({ ...o, orientation: 'horizontal', key: process.env.PIXABAY_API_KEY })],
    render: renderSlides,
  };
  if (!dry) {
    const { getSocialStore } = await import('./lib/social/social-store.mjs');
    const { uploadFiles } = await import('./lib/slides/assets.mjs');
    const { sendAlert } = await import('./lib/ntfy-alert.mjs');
    const { execFileSync } = await import('node:child_process');
    Object.assign(deps, {
      store: await getSocialStore(),
      upload: (files) => uploadFiles(files),
      zip: async (dir) => { execFileSync('zip', ['-q', '-r', '../post.zip', '.'], { cwd: dir }); return fs.readFileSync(path.join(dir, '..', 'post.zip')); },
      notify: sendAlert,
    });
  }
  let failed = 0;
  for (const slug of slugs) {
    const kit = resolveBrand(slug);
    if (!kit) { console.log(`[slides] unknown channel ${slug}`); failed++; continue; }
    try {
      const r = await runChannel(slug, { kit, dry, look: arg('look'), out: path.resolve(arg('out') || 'slides-out'), deps });
      if (!r.ok) failed++;
    } catch (e) { failed++; console.log(`[slides] ${slug}: failed (${String(e.message).slice(0, 200)})`); }
  }
  await closeDb();
  process.exit(failed ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
