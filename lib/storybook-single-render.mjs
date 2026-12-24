// Storybook documentary render (yt-deepdive renderStorybookVisuals, "render (SB-9)") — today's two DocV2 passes,
// or, behind a switch, ONE footage pass + the caption strip laid on top
// (docs/superpowers/specs/2026-12-24-storybook-single-render.md, QA docs/qa/storybook-single-render-qa.md).
//
// Today (switch off, SR2): the captioned episode.mp4 (DocV2, port 3492, concurrency 2 then 1, fatal), then — for a
// clips channel whose props burn captions — the caption-free episode-clean.mp4 for the Shorts (port 3494, never
// fatal). The two differ only in DocV2's Captions layer, yet each is a full ~32 min render of the episode.
// Switch on (SR3): render episode-clean.mp4 with today's command, render ONLY the caption strip (DocV2Captions,
// ProRes 4444 with alpha, 1920x280), and composite it at y=720 with ffmpeg into episode.mp4. Any failure falls back
// to today's captioned render for that episode (SR5); a good clean copy is kept, never rendered twice.
// Everything that touches the outside world is injected (npx, ffmpeg, probe, log, now) so the tests record it.
import fs from 'node:fs';

export const SWITCH_ENV = 'STORYBOOK_SINGLE_RENDER';
// mirror of explainer/remotion/longscenes2.tsx CAPTION_STRIP (a test keeps them equal): the rows of the 1920x1080
// frame DocV2's captions can reach (bottom: 170, one 58 px line, the pop scale and the text shadow) with margin
export const CAPTION_STRIP = { top: 720, height: 280 };

/** SR1: '1' | 'on' | 'true' | 'all' = every channel; a comma list of slugs = those channels; anything else = off. */
export function singleRenderOn(slug, env = process.env) {
  const v = String((env && env[SWITCH_ENV]) || '').trim().toLowerCase();
  if (!v) return false;
  if (['1', 'on', 'true', 'all'].includes(v)) return true;
  return v.split(',').map((x) => x.trim()).filter(Boolean).includes(String(slug || '').toLowerCase());
}

/** Today's DocV2 invocation (the make-longform command), byte for byte. */
export function docv2Args({ out, props, conc, port }) {
  return ['remotion', 'render', 'remotion/index.ts', 'DocV2', out, `--props=${props}`, `--concurrency=${conc}`, '--timeout=300000', `--port=${port}`];
}

/** SR3b: the caption strip — the captioned props, only the Captions layer, with alpha, no audio. Concurrency 4: the page
 *  has no footage, and on the 4-vCPU runner 4 tabs took 64 s vs 84 s at 2 for 1440 frames (proof run 51630629187). */
export function captionStripArgs({ out, props, conc = 4, port = 3495 }) {
  return ['remotion', 'render', 'remotion/index.ts', 'DocV2Captions', out, `--props=${props}`,
    '--codec=prores', '--prores-profile=4444', '--pixel-format=yuva444p10le', '--image-format=png', '--muted',
    `--concurrency=${conc}`, '--timeout=300000', `--port=${port}`];
}

/** SR3c: the strip over the clean video; the encoder settings Remotion's own h264 output uses (CRF 18, yuv420p, x264 default preset). */
export function compositeArgs({ clean, strip, out, top = CAPTION_STRIP.top }) {
  return ['-y', '-hide_banner', '-loglevel', 'error', '-i', clean, '-i', strip,
    '-filter_complex', `[0:v][1:v]overlay=x=0:y=${top}:eof_action=pass:format=yuv444,format=yuv420p[v]`,
    '-map', '[v]', '-map', '0:a?', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-video_track_timescale', '90000',
    '-c:a', 'copy', out];
}

const min = (ms) => (ms / 60000).toFixed(1);
const LENGTH_SLACK_S = 0.25;
const NO_CAPTIONS_LINE = '[storybook] no captions burnt (quote-only) — Shorts are cut from episode.mp4, no caption-free copy needed';
const CLEAN_FAIL_LINE = '[storybook] WARN caption-free copy failed — Shorts are cut from the captioned video';

/**
 * Render episode.mp4 (+ episode-clean.mp4 for a clips channel whose props burn captions).
 * Returns { path: 'two-pass' | 'one-pass' | 'single' | 'two-pass-fallback', reason?, ms }. Throws only when the
 * captioned video cannot be made at all ('storybook docv2 render failed'), as today.
 */
export async function renderStorybookPair({ doc, jsonPath, cleanJson, final, clean, strip, shortsSource, on = false, npx, ffmpeg, probe, log = console.log, now = Date.now }) {
  const t0 = now();
  const wantsClean = shortsSource === 'clips' && doc.captions !== false;
  const fullHd = (doc.width || 1920) === 1920 && (doc.height || 1080) === 1080;

  // today's captioned render: concurrency 2 with a concurrency-1 retry, fatal
  const captioned = () => {
    let r = npx(docv2Args({ out: final, props: jsonPath, conc: 2, port: 3492 }));
    if (r.status !== 0) {
      log('[storybook] render retry concurrency 1');
      r = npx(docv2Args({ out: final, props: jsonPath, conc: 1, port: 3492 }));
    }
    if (r.status !== 0) throw new Error('storybook docv2 render failed');
  };
  // today's caption-free render command (same props file, same arguments); true = rendered
  const renderClean = () => {
    fs.writeFileSync(cleanJson, JSON.stringify({ ...doc, captions: false }));
    const rc = npx(docv2Args({ out: clean, props: cleanJson, conc: 2, port: 3494 }));
    log(rc.status === 0 ? `[storybook] caption-free copy for Shorts -> ${clean}` : CLEAN_FAIL_LINE);
    return rc.status === 0;
  };

  if (on && wantsClean && fullHd) {
    const steps = {};
    let cleanTried = false;
    let reason = null;
    try {
      let t = now();
      cleanTried = true;
      if (!renderClean()) {
        fs.rmSync(clean, { force: true }); // never leave a half-written copy for the clips lane
        reason = 'caption-free render failed';
      } else {
        steps.clean = now() - t;
        const cleanS = probe(clean);
        if (!(cleanS > 0)) reason = "could not read the clean video's length";
        if (!reason) {
          t = now();
          const rs = npx(captionStripArgs({ out: strip, props: jsonPath }));
          steps.strip = now() - t;
          if (rs.status !== 0) reason = 'caption strip render failed';
        }
        if (!reason) {
          const stripS = probe(strip);
          if (!(Math.abs((stripS || 0) - cleanS) <= LENGTH_SLACK_S)) reason = `caption strip length ${(stripS || 0).toFixed(2)} s ≠ clean ${cleanS.toFixed(2)} s`;
        }
        if (!reason) {
          t = now();
          const rf = ffmpeg(compositeArgs({ clean, strip, out: final }));
          steps.composite = now() - t;
          if (rf.status !== 0) reason = 'composite failed';
        }
        if (!reason) {
          const finS = probe(final);
          const size = fs.existsSync(final) ? fs.statSync(final).size : 0;
          if (!(Math.abs((finS || 0) - cleanS) <= LENGTH_SLACK_S)) reason = `composite length ${(finS || 0).toFixed(2)} s ≠ clean ${cleanS.toFixed(2)} s`;
          else if (size < Math.max(1024, 0.5 * fs.statSync(clean).size)) reason = `composite too small (${size} bytes)`;
        }
      }
    } catch (e) {
      reason = String((e && e.message) || e).slice(0, 120);
    }
    try { fs.rmSync(strip, { force: true }); } catch { }
    if (!reason) {
      log(`[storybook] render path: single (clean + caption strip + composite) in ${min(now() - t0)} min (clean ${min(steps.clean)}, strip ${min(steps.strip)}, composite ${min(steps.composite)})`);
      return { path: 'single', ms: now() - t0, steps };
    }
    // SR5: today's captioned render for this episode; the clean copy (good or already failed once) is not redone
    fs.rmSync(final, { force: true });
    log(`[storybook] single render fell back: ${reason} — rendering the captioned video as today`);
    captioned();
    if (!cleanTried) {
      try { renderClean(); } catch (e) { log(`[storybook] WARN caption-free copy skipped (${String(e.message).slice(0, 80)})`); }
    }
    log(`[storybook] render path: two-pass fallback (${reason}) in ${min(now() - t0)} min`);
    return { path: 'two-pass-fallback', reason, ms: now() - t0 };
  }

  // today (SR2 / SR6)
  captioned();
  // 2026-11-27 (owner: Shorts showed two subtitle lines): a clips channel's Shorts
  // are cut from this video, which has captions burnt in — so render the same
  // video once more WITHOUT them; the clips lane cuts from that copy and adds its
  // own big captions. Never fatal: without it the clips lane uses episode.mp4.
  if (shortsSource === 'clips') {
    if (doc.captions === false) log(NO_CAPTIONS_LINE);
    else try {
      renderClean();
    } catch (e) { log(`[storybook] WARN caption-free copy skipped (${String(e.message).slice(0, 80)})`); }
  }
  const pathName = wantsClean ? 'two-pass' : 'one-pass';
  const why = wantsClean ? (on ? 'not 1920x1080' : 'switch off') : 'no caption-free copy needed';
  log(`[storybook] render path: ${pathName} (${why}) in ${min(now() - t0)} min`);
  return { path: pathName, ms: now() - t0 };
}
