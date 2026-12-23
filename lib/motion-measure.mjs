// Dry-run motion measure (docs/superpowers/specs/2026-12-23-dryrun-motion-measure.md): still and black stretches of a
// rendered episode, from ffmpeg freezedetect/blackdetect output. Pure — the ffmpeg call lives in scripts/motion-measure.mjs.
import { parseFreezes } from './visual-baseline.mjs';

/** The filter the M0 baseline and the T1 motion floor use: a "still" is ≥ 4 s with no visible change. */
export const MOTION_FILTER = 'scale=320:-2,freezedetect=n=0.003:d=4,blackdetect=d=0.5:pix_th=0.10';
export const LONG_STILL_S = 7;

const r1 = (n) => Math.round(n * 10) / 10;

/** blackdetect lines → [{ start, dur }] */
export function parseBlacks(log) {
  return [...String(log || '').matchAll(/black_start:\s*([\d.]+)\s+black_end:\s*[\d.]+\s+black_duration:\s*([\d.]+)/g)]
    .map((m) => ({ start: +m[1], dur: +m[2] }));
}

/** The scene under a time, from deck props ({ scenes[].t, starts[], durs[] } in seconds); null when unknown. */
function sceneAt(props, sec) {
  if (!props || !Array.isArray(props.scenes) || !Array.isArray(props.starts) || !Array.isArray(props.durs)) return null;
  const i = props.starts.findIndex((st, j) => st <= sec && st + props.durs[j] > sec);
  if (i < 0) return null;
  return `${props.scenes[i].t || '?'} S${i} (${Number(props.durs[i]).toFixed(1)} s scene)`;
}

/** MM2/MM5: the numbers for one episode. */
export function motionSummary({ log, durationS, props = null }) {
  const freezes = parseFreezes(log, durationS);
  const blacks = parseBlacks(log);
  const stillS = freezes.reduce((n, f) => n + f.dur, 0);
  return {
    duration_s: r1(durationS),
    stills: freezes.length,
    still_s: r1(stillS),
    still_pct: durationS > 0 ? Math.round((stillS / durationS) * 100) : 0,
    longest_s: r1(freezes.reduce((m, f) => Math.max(m, f.dur), 0)),
    black: { count: blacks.length, seconds: r1(blacks.reduce((n, b) => n + b.dur, 0)) },
    long_stills: freezes.filter((f) => f.dur >= LONG_STILL_S)
      .map((f) => ({ start_s: r1(f.start), dur_s: r1(f.dur), scene: sceneAt(props, f.start + 1) })),
  };
}

/** MM3: one line for the run page. */
export function summaryText(s) {
  return `${(s.duration_s / 60).toFixed(1)} min · ${s.still_pct}% still (${s.still_s} s in ${s.stills} stills) · longest ${s.longest_s} s · ${s.black.count} black`;
}
