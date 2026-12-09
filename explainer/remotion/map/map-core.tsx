import React from "react";
import {
  AbsoluteFill, Audio, Easing, Sequence, continueRender, delayRender,
  spring, staticFile, useCurrentFrame, useVideoConfig,
} from "remotion";
import { geoInterpolate } from "d3-geo";
import { H, K_MAX, K_MIN, PATHS, PX_PER_DEG, SEA, W, WORLD_H, WORLD_TOP, worldsAt } from "./world";

// THE MAP (issue #128) — one real world map for the whole video. The narration
// moves it: cities appear at real coordinates, routes draw themselves, modern
// countries light up, the camera travels and a year counter follows the spoken
// years. Everything is a pure function of the frame (seek-safe). Cue times
// arrive pre-resolved to the real TTS word timestamps by lib/diagram-cues.mjs;
// the places (name + coordinates) arrive in `geo` from the gazetteer. Brand
// colours come from the props. Map state lives per chapter (`module`).
// Two videos are built from these parts: LivingMap.tsx (the map alone) and
// MixedDoc.tsx (the map between pictures, drawings, paper notes, charts and clips).

export type GeoPlace = { id: string; name: string; lat: number; lon: number; cc: string | null; kind: string; n3?: string };
// `moves` (ms from the start of the video): the changes the lane added to a map beat because the story
// itself changes nothing there (THE OWNER'S RULE of 2026-12-06, lib/scene-show.mjs `restlessMoves`)
export type MapScene = { n: number; total: number; title: string; startMs: number; endMs: number; module?: number; badge?: string; numAt?: number | null; moves?: number[] };
export type Cue = { t: number; scene: number; do: string; id?: string; from?: string; to?: string | number; tone?: string; text?: string; k?: number };
export type MapDoc = {
  title: string; fps: number; width: number; height: number; totalMs: number;
  theme: { bg: string; accent: string; label: string };
  scenes: MapScene[]; cues: Cue[]; geo: GeoPlace[];
  lines: Array<{ audio: string | null; startMs: number; ms: number }>;
  // the channel's approved music bed (public-relative path), ducked under the voice
  music?: string | null; musicVolume?: number;
};

// night atlas — our own palette (the brand accent colours pins, routes and years)
export const LIT = "#3E5F82";   // a country the narration lights up (the accent draws its edge)
export const INK = "#F3EFE6";
export const GOOD = "#2EE5A0";
export const BAD = "#FF5D5D";
export const SERIF = "Playfair Display, Georgia, serif";
export const MONO = "JetBrains Mono, monospace";
export const SANS = "Inter, sans-serif";
export const CAM_MS = 1600;
export const VISIT_MS = 9000; // a zoom that was the last move is held this long, then the camera drifts back
export const ROAM_MS = 800;  // how long the camera takes for a look somewhere else and back (a `moves` time of a map beat)
const REST_MS = 300;        // it rests this long on a story key before the first roam starts
export const TITLE_MS = 3200;

export type Cam = { lon: number; lat: number; k: number };
const WORLD_CAM: Cam = { lon: 0, lat: 12, k: 1.15 };
// the camera centre is always between 0 and W, so the visible frame lies within
// [-W/2, 1.5W]: the map at its own place and one copy shifted right cover it
const COPIES = [0, W];

// The coastlines, borders and grid lines are baked pictures (world.tsx →
// scripts/build-map-world.mjs): a frame only chooses the sharpest one for its
// zoom and moves it. The soft copy stands in for a blur under big statements —
// a real blur() of the whole map cost a quarter of those frames.
const SOFT_BLEED = 32;
const worldHref = (level: number) => staticFile(`map/world-${level}.png`);
const softHref = staticFile("map/world-soft.png");

export const rgba = (hex: string, a: number) => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = Easing.out(Easing.cubic);
export const easeInOut = Easing.inOut(Easing.cubic);
export const prog = (ms: number, t: number, dur: number, ease = easeOut) => ease(clamp01((ms - t) / dur));
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
export const wrap = (d: number) => ((((d + 540) % 360) + 360) % 360) - 180; // shortest signed longitude difference
export const fmtYear = (y: number) => (y < 0 ? `${-y} BC` : y < 1000 ? `${y} AD` : `${y}`);
export const lerpCam = (a: Cam, b: Cam, p: number): Cam => ({ lon: a.lon + wrap(b.lon - a.lon) * p, lat: lerp(a.lat, b.lat, p), k: Math.exp(lerp(Math.log(a.k), Math.log(b.k), p)) });
// how close a zoom cue goes by default: cities closer than countries/regions
const defaultK = (p: GeoPlace) => (p.kind === "city" ? 3 : 2.3);

// keep the poles and the map edge out of the frame
function clampCam(c: Cam): Cam {
  const k = Math.max(K_MIN, Math.min(K_MAX, c.k));
  const halfLat = H / 2 / (k * PX_PER_DEG);
  const halfLon = W / 2 / (k * PX_PER_DEG);
  return {
    lon: halfLon >= 180 ? 0 : Math.max(-180 + halfLon, Math.min(180 - halfLon, c.lon)),
    lat: halfLat >= 70 ? 12 : Math.max(-60 + halfLat, Math.min(80 - halfLat, c.lat)),
    k,
  };
}

// the default camera of a chapter: every place its cues name, framed with room
// for the headline (top) and the year rail (bottom)
function fitCam(pts: Array<[number, number]>): Cam {
  if (!pts.length) return WORLD_CAM;
  if (pts.length === 1) return clampCam({ lon: pts[0][0], lat: pts[0][1], k: 3 });
  let s = 90, n = -90;
  for (const [, la] of pts) { s = Math.min(s, la); n = Math.max(n, la); }
  // the narrowest arc of longitude that holds every place — it may run across the 180° line
  const lons = pts.map((p) => p[0]).sort((a, b) => a - b);
  let w = lons[0], e = lons[lons.length - 1];
  let gap = -1, gapAt = 0;
  lons.forEach((a, i) => { const b = i + 1 < lons.length ? lons[i + 1] : lons[0] + 360; if (b - a > gap) { gap = b - a; gapAt = i; } });
  const w2 = lons[(gapAt + 1) % lons.length];
  const e2 = gapAt + 1 === lons.length ? lons[gapAt] + 360 : lons[gapAt];
  if (e2 - w2 < e - w) { w = w2; e = e2; }
  const k = Math.min((W - 560) / ((e - w) * PX_PER_DEG + 60), (H - 330) / ((n - s) * PX_PER_DEG + 60));
  return clampCam({ lon: wrap((w + e) / 2), lat: (s + n) / 2 + 3, k });
}

export const useFonts = () => {
  const [h] = React.useState(() => delayRender("map fonts"));
  React.useEffect(() => {
    const want: Array<[string, string, string]> = [
      ["Playfair Display", "fonts/playfair-display.ttf", "400 900"],
      ["Inter", "fonts/inter-600.ttf", "600"],
      ["Inter", "fonts/inter-800.ttf", "800"],
      ["JetBrains Mono", "fonts/jetbrains-mono.ttf", "400 700"],
    ];
    Promise.all(want.map(([fam, file, weight]) => new FontFace(fam, `url(${staticFile(file)})`, { weight })
      .load().then((f) => { document.fonts.add(f); }).catch(() => undefined)))
      .finally(() => continueRender(h));
  }, [h]);
};

// the baked world pictures, decoded once per render tab before the first frame
const WORLD_IMAGES = ["map/world-1.png", "map/world-2.png", "map/world-4.png", "map/world-soft.png"];
export const useWorldImages = () => {
  const [h] = React.useState(() => delayRender("map pictures"));
  React.useEffect(() => {
    const load = (file: string) => new Promise<void>((done) => {
      const im = new Image();
      im.onload = () => { (im.decode ? im.decode().catch(() => undefined) : Promise.resolve()).then(() => done()); };
      im.onerror = () => done();
      im.src = staticFile(file);
    });
    Promise.all(WORLD_IMAGES.map(load)).finally(() => continueRender(h));
  }, [h]);
};

// two-tone "*accent*" text → spans (each followed by a space, so words never touch)
export const twoTone = (text: string, accent: string, style: React.CSSProperties, appear: (i: number) => number, base = INK) =>
  text.split(/\s+/).map((w, i) => {
    const hot = /^\*|\*$/.test(w) || /^\*.*\*[.,!?]?$/.test(w);
    const p = appear(i);
    return (
      <React.Fragment key={i}>
        <span style={{ ...style, color: hot ? accent : base, opacity: p, transform: `translateY(${(1 - p) * 22}px)`, display: "inline-block", marginRight: "0.26em" }}>
          {w.replace(/\*/g, "")}
        </span>
      </React.Fragment>
    );
  });

export type Marks = {
  placed: Map<string, number>;     // place id -> when it was pinned
  regions: Map<string, number>;    // map-shape id -> when it was lit
  routes: Array<{ from: string; to: string; tone: string; t: number }>;
  labels: Array<{ id: string; text: string; t: number }>;
  years: Array<{ y: number; t: number }>;
};
export type Box = [number, number, number, number]; // screen rectangle: left, top, right, bottom
// where no city name may go: the headline, the channel mark, the year rail and counter
export const RESERVED: Box[] = [[40, 30, 1420, 200], [1560, 40, 1900, 100], [40, 930, 1900, 1060]];

// a camera move of a chapter: a key of the story (CAM_MS; the slow push runs while it rests) or a roam
type Move = { t: number; dur: number; cam: Cam; key: boolean };
type Chapter = { start: number; keys: Array<{ t: number; cam: Cam }>; path: Move[] | null; enter: Cam; prev: number | null; fromOverview: Cam | null };

/**
 * Everything the map needs at the current frame: which scene and chapter are
 * on, the camera, the marks drawn so far, the statement and the year.
 * `overview` keeps the camera on the whole chapter instead of following the
 * zoom cues (the small map of the mixed video). `carry` keeps the pins and
 * routes of the earlier chapters, so a journey line grows through the whole
 * video instead of being wiped at every chapter (the year rail stays per chapter).
 */
export function useMapState(doc: MapDoc, { overview = false, carry = false }: { overview?: boolean; carry?: boolean } = {}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ms = (frame / fps) * 1000;
  const { scenes, cues, geo, theme } = doc;
  const A = theme.accent;
  const modOf = (s: MapScene) => s.module ?? s.n;
  const byId = React.useMemo(() => new Map(geo.map((p) => [p.id, p])), [geo]);

  const si = Math.max(0, scenes.reduce((k, s, i) => (s.startMs <= ms ? i : k), 0));
  const sc = scenes[si];
  const m = sc ? modOf(sc) : 1;
  const spr = (tMs: number, damping = 14) => spring({ frame: frame - (tMs / 1000) * fps, fps, config: { damping, stiffness: 170 } });
  // while the camera rests on a key it keeps pushing in very slowly (2.5% over 12 s), so
  // the map is never perfectly still; every move away from the key starts from the pushed value
  const pushK = (kx: { t: number; cam: Cam }, at: number) => kx.cam.k * (1 + 0.025 * clamp01((at - (kx.t + CAM_MS)) / 12000));
  // The camera of a chapter at `at`: the keys in order, each with the slow push. A zoom is a VISIT:
  // when the camera has rested on a zoom-in for VISIT_MS it drifts back to the chapter's whole
  // picture, so a long beat never freezes on one tight corner with its route running off the
  // screen. A later key starts from where the camera really is then, so nothing jumps.
  const camOf = (keys: Array<{ t: number; cam: Cam }>, enter: Cam, at: number): Cam => {
    let cam = enter; // where the camera is when the next key starts
    let rest: { t: number; cam: Cam } | null = null; // the key it rests on (its push runs until the next key starts)
    for (let j = 0; j < keys.length; j++) {
      const kx = keys[j];
      if (kx.t > at) break;
      const to = { ...kx.cam, k: pushK(kx, at) };
      const p = prog(at, kx.t, CAM_MS, easeInOut);
      if (p < 1) return lerpCam(rest ? { ...rest.cam, k: pushK(rest, kx.t) } : cam, to, p); // on the way to a key
      const home = keys[0].cam;
      if (j > 0 && kx.cam.k > home.k * 1.35 && at > kx.t + VISIT_MS) {
        const t0 = kx.t + VISIT_MS;
        const back = { ...home, k: pushK({ t: t0, cam: home }, at) };
        const q = prog(at, t0, CAM_MS * 2, easeInOut);
        if (q < 1) return lerpCam({ ...kx.cam, k: pushK(kx, t0) }, back, q); // drifting back
        cam = back;
        rest = null;
      } else {
        cam = to; // at rest the camera is exactly the key
        rest = kx;
      }
    }
    return cam;
  };
  // THE OWNER'S RULE on a map beat: where the story changes nothing for two seconds, the lane adds a
  // move (`scene.moves`). On it the camera makes a short ROAM — closer to the place the narration
  // named last (else the one it is going to name), set a little off-centre so the picture really
  // changes — and on the next move back to where the story framed the chapter. A visit (a zoom key)
  // is still held VISIT_MS: until then the roams return to the zoom, after it to the whole chapter.
  const pathOf = (keys: Array<{ t: number; cam: Cam }>, moves: number[], cs: Cue[]): Move[] | null => {
    if (!moves.length || !keys.length) return null;
    const ks = keys.filter((kx, i) => i === keys.length - 1 || keys[i + 1].t > kx.t); // two keys at one time: the last wins
    const home = ks[0].cam;
    // every place the chapter names, in the order the narration names it
    const named: Array<{ lon: number; lat: number; t: number }> = [];
    for (const c of [...cs].sort((a, b) => a.t - b.t)) for (const id of [c.id, c.from, typeof c.to === "string" ? c.to : ""]) {
      const p = id ? byId.get(id) : undefined;
      if (p) named.push({ lon: p.lon, lat: p.lat, t: c.t });
    }
    const target = (at: number, n: number, kx: { t: number; cam: Cam }): Cam => {
      const zoomed = kx.cam.k > home.k * 1.35; // the story is inside a visit
      const back = zoomed ? home : kx.cam;     // where the roams return to
      if (n % 2 === 1) return zoomed && at < kx.t + VISIT_MS ? kx.cam : back;
      const k = Math.min(Math.max(back.k, kx.cam.k) * 2, 4); // clearly closer: the change must be seen
      const p = [...named].reverse().find((q) => q.t <= at) || named.find((q) => q.t > at);
      const side = (n / 2) % 2 ? 1 : -1;
      return clampCam({
        lon: (p ? p.lon : back.lon + (side * 10) / back.k) + (side * W / 6) / (k * PX_PER_DEG),
        lat: (p ? p.lat : back.lat + 4) + (H / 8) / (k * PX_PER_DEG),
        k,
      });
    };
    const path: Move[] = [];
    let free = ks[0].t; // when the camera is next free
    let n = 0;          // the roams so far
    let last = ks[0];   // the story key the roams follow
    const roam = (m: number, until: number) => {
      const at = Math.max(m, free + REST_MS);
      if (at + ROAM_MS + 100 > until) return; // the story moves the camera itself right after: nothing is squeezed in
      path.push({ t: at, dur: ROAM_MS, cam: target(at, n++, last), key: false });
      free = at + ROAM_MS;
    };
    let j = 0;
    for (const kx of ks) {
      while (j < moves.length && moves[j] < kx.t) roam(moves[j++], kx.t);
      path.push({ t: kx.t, dur: CAM_MS, cam: kx.cam, key: true });
      last = kx;
      free = Math.max(free, kx.t + CAM_MS);
    }
    while (j < moves.length) roam(moves[j++], Infinity);
    return path;
  };
  // The camera on a chapter's path: the moves in order, never overlapping. Every move starts from
  // where the camera really is then (a story key at rest keeps its slow push), so nothing jumps.
  const camOnPath = (path: Move[], enter: Cam, at: number): Cam => {
    let cam = enter;
    let rest: Move | null = null; // the story key the camera rests on
    for (const mv of path) {
      if (mv.t > at) break;
      const from = rest ? { ...rest.cam, k: pushK(rest, mv.t) } : cam;
      const p = prog(at, mv.t, mv.dur, easeInOut);
      if (p < 1) return lerpCam(from, mv.cam, p);
      cam = mv.key ? { ...mv.cam, k: pushK(mv, at) } : mv.cam;
      rest = mv.key ? mv : null;
    }
    return cam;
  };
  const camAt = (c: Chapter, at: number): Cam => (c.path ? camOnPath(c.path, c.enter, at) : camOf(c.keys, c.enter, at));

  // ---- per chapter: camera keys and the camera each chapter is entered from ----
  const chapters = React.useMemo(() => {
    const out = new Map<number, Chapter>();
    let enter = WORLD_CAM;
    let prev: number | null = null;
    for (const s of scenes) {
      const mm = modOf(s);
      if (out.has(mm)) continue;
      const cs = cues.filter((c) => scenes[c.scene] && modOf(scenes[c.scene]) === mm);
      // the added moves of the chapter's map beats (a beat with a `show` is not on the main map)
      const moves: number[] = [];
      for (const x of scenes) if (modOf(x) === mm && !(x as { show?: unknown }).show) for (const t of x.moves || []) moves.push(t);
      moves.sort((a, b) => a - b);
      const pts: Array<[number, number]> = [];
      for (const c of cs) for (const id of [c.id, c.from, typeof c.to === "string" ? c.to : ""]) {
        const p = id ? byId.get(id) : undefined;
        if (p) pts.push([p.lon, p.lat]);
      }
      const raw: Array<{ t: number; cam: Cam | null }> = [{ t: s.startMs, cam: pts.length ? fitCam(pts) : null }];
      for (const c of cs) {
        if (c.do === "world") raw.push({ t: c.t, cam: WORLD_CAM });
        else if (c.do === "zoom") {
          const p = c.id ? byId.get(c.id) : undefined;
          if (p) raw.push({ t: c.t, cam: clampCam({ lon: p.lon, lat: p.lat, k: c.k || defaultK(p) }) });
        }
      }
      raw.sort((a, b) => a.t - b.t);
      // a key without a camera keeps the one before it: every key resolves to a real camera
      const keys: Array<{ t: number; cam: Cam }> = [];
      let cur = enter;
      for (const kx of raw) { if (kx.cam) cur = kx.cam; keys.push({ t: kx.t, cam: cur }); }
      out.set(mm, { start: s.startMs, keys, path: pathOf(keys, moves, cs), enter, prev, fromOverview: null });
      enter = keys[keys.length - 1].cam;
      prev = mm;
    }
    // a chapter is entered from where the previous one really is at that moment (slow push, a roam
    // in progress and the look back after a visit included), so nothing jumps at the change
    const list = [...out.values()];
    list.forEach((c, i) => {
      if (i === 0) return;
      const before = list[i - 1];
      c.enter = camAt(before, c.start);
      c.fromOverview = before.keys[0].cam;
    });
    return out;
  }, [scenes, cues, byId]);
  const ch = chapters.get(m);

  // the fixed projection as plain arithmetic (equirectangular): x grows east, y shrinks north
  const px = (lon: number) => W / 2 + PX_PER_DEG * lon;
  const py = (lat: number) => H / 2 - PX_PER_DEG * lat;

  // ---- camera now ----
  let cam: Cam = WORLD_CAM;
  if (ch) {
    const first = ch.keys[0];
    if (overview) {
      // the whole chapter in view, still pushing in slowly; a new chapter travels there from the last one
      const target = { ...first.cam, k: pushK(first, ms) };
      if (ch.fromOverview && ms < ch.start + CAM_MS) {
        cam = lerpCam({ ...ch.fromOverview, k: pushK({ t: ch.start - 60000, cam: ch.fromOverview }, ms) }, target, prog(ms, ch.start, CAM_MS, easeInOut));
      } else cam = target;
      } else cam = camAt(ch, ms);
  }
  // every place sits on the world copy nearest the camera (the camera may pan across the cut)
  const rel = (lon: number) => cam.lon + wrap(lon - cam.lon);
  const cx = px(cam.lon);
  const cy = py(cam.lat);
  const toScreen = (p: GeoPlace): [number, number] => [W / 2 + cam.k * (px(rel(p.lon)) - cx), H / 2 + cam.k * (py(p.lat) - cy)];
  const transform = `translate(${W / 2} ${H / 2}) scale(${cam.k}) translate(${-cx} ${-cy})`;

  // ---- what the story has drawn so far (one chapter, or every chapter so far) ----
  const marksOf = (mm: number | null, until: number): Marks => {
    const out: Marks = { placed: new Map(), regions: new Map(), routes: [], labels: [], years: [] };
    const cs = cues.filter((c) => scenes[c.scene] && (mm === null || modOf(scenes[c.scene]) === mm) && c.t <= until);
    let clearT = -1;
    for (const c of cs) if (c.do === "clear") clearT = Math.max(clearT, c.t);
    for (const c of cs) {
      if (c.t <= clearT) continue;
      if (c.do === "place" && c.id) out.placed.set(c.id, c.t);
      else if (c.do === "route") {
        out.routes.push({ from: String(c.from || ""), to: String(c.to || ""), tone: c.tone || "", t: c.t });
        for (const id of [String(c.from || ""), String(c.to || "")]) if (id && !out.placed.has(id)) out.placed.set(id, c.t);
      } else if (c.do === "region" && c.id) { const p = byId.get(c.id); if (p && p.n3) out.regions.set(p.n3, c.t); }
      else if (c.do === "label" && c.id) out.labels.push({ id: c.id, text: String(c.text || ""), t: c.t });
      else if (c.do === "year") out.years.push({ y: Number(c.to), t: c.t });
    }
    return out;
  };
  const now = marksOf(carry ? null : m, ms);
  const own = carry ? marksOf(m, ms) : now; // the chapter's own years: the counter and the rail stay with the chapter
  const allYears = ch ? marksOf(m, Infinity).years : [];
  // the chapter that just ended: its marks fade while the camera travels on (not when marks are carried over)
  const outFade = !carry && ch && ch.prev !== null && ms < ch.start + 700 ? 1 - prog(ms, ch.start, 700, easeInOut) : 0;
  const before = outFade > 0 && ch && ch.prev !== null ? marksOf(ch.prev, Infinity) : null;

  // ---- year counter + rail (the span is the chapter's spoken years; ends only) ----
  const yearVals = allYears.map((y) => y.y);
  const yMin = yearVals.length ? Math.min(...yearVals) : 0;
  const yMax = yearVals.length ? Math.max(...yearVals) : 0;
  const cur = own.years.length ? own.years[own.years.length - 1] : null;
  const prevY = own.years.length > 1 ? own.years[own.years.length - 2] : null;
  // a step of a few years counts up to the new one; a big jump (1894 -> 1338) switches at
  // once — counting through the years between only flashes meaningless numbers
  const YEAR_ROLL = 10;
  const yearNow = cur
    ? prevY && Math.abs(cur.y - prevY.y) <= YEAR_ROLL
      ? Math.round(lerp(prevY.y, cur.y, prog(ms, cur.t, 900, easeInOut)))
      : cur.y
    : null;
  const railPos = cur && yMax > yMin && yearNow !== null ? clamp01((yearNow - yMin) / (yMax - yMin)) : cur ? 0.5 : 0;

  // ---- statement ----
  const titleCue = (() => {
    let found: Cue | null = null;
    for (const c of cues) if (c.do === "title" && scenes[c.scene] && modOf(scenes[c.scene]) === m && c.t <= ms && ms < c.t + TITLE_MS) found = c;
    return found;
  })();
  const titleOn = titleCue ? Math.min(prog(ms, titleCue.t, 350), 1 - prog(ms, titleCue.t + TITLE_MS - 400, 400)) : 0;

  // places the current beat will name but has not named yet: they wait on the map as
  // turning rings and light up when the narration reaches them, so a map beat never opens bare
  const ghost = new Set<string>();
  const beat = scenes[si];
  if (beat) for (const c of cues) {
    if (c.scene !== si || c.t <= ms) continue;
    for (const id of [c.id, c.from, typeof c.to === "string" ? c.to : ""]) {
      const p = id ? byId.get(id) : undefined;
      if (p && !now.placed.has(p.id)) ghost.add(p.id);
    }
  }

  const chipIn = sc ? spr(sc.startMs + 80, 16) : 0;
  return {
    frame, fps, ms, theme, scenes, cues, byId, A, modOf, si, sc, m, spr, ch, cam, toScreen, transform, rel, px, py,
    now, before, outFade, titleCue, titleOn, chipIn, yearNow, cur, yMin, yMax, railPos, ghost,
    soft: titleOn > 0.05,
    worlds: titleOn > 0.05 ? [] : worldsAt(cam.k),
  };
}
export type MapState = ReturnType<typeof useMapState>;

/**
 * The map itself: the baked world moved by the camera, lit countries, routes and
 * pins with their names. `weight` thickens lines and pins (a small copy of the map
 * keeps the same on-screen thickness); `flow` lets light dashes run along every
 * finished route, so a route keeps moving after it is drawn; `marks` false draws
 * the world alone (a faint backdrop); `ghosts` shows the places the current beat
 * is going to name as waiting rings.
 */
export const MapStage: React.FC<{ st: MapState; mute?: number; soft?: boolean; weight?: number; flow?: boolean; names?: boolean; marks?: boolean; ghosts?: boolean; reserved?: Box[]; pinK?: number }> = ({ st, mute = 0, soft = false, weight = 1, flow = false, names = true, marks = true, ghosts = false, reserved = RESERVED, pinK = 1 }) => {
  const { ms, cam, transform, now, before, outFade, byId, A, spr, toScreen, rel, px, py, ghost } = st;

  // routes: great-circle lines; longitudes are unwrapped along the line, so a path that
  // crosses the cut runs on into the neighbouring copy instead of jumping. The draw-on is
  // cut from the points themselves — never a dash pattern: dashes on a long, scaled path
  // came back with a hole in the middle of the line in some frames ("the lines are not full")
  const routePts = (a?: GeoPlace, b?: GeoPlace): Array<[number, number]> => {
    if (!a || !b) return [];
    const ip = geoInterpolate([a.lon, a.lat], [b.lon, b.lat]);
    let lon = rel(a.lon);
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 48; i++) {
      const q = ip(i / 47);
      if (i > 0) lon += wrap(q[0] - lon);
      pts.push([px(lon), py(q[1])]);
    }
    return pts;
  };
  // the first `p` of a polyline, by length
  const cut = (pts: Array<[number, number]>, p: number): Array<[number, number]> => {
    if (!(p < 1) || pts.length < 2) return pts;
    const lens = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]));
    const want = lens.reduce((s, l) => s + l, 0) * Math.max(0, p);
    const out = [pts[0]];
    let run = 0;
    for (let i = 0; i < lens.length; i++) {
      if (run + lens[i] >= want) {
        const f = lens[i] > 0 ? (want - run) / lens[i] : 0;
        const a = pts[i], b = pts[i + 1];
        out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
        break;
      }
      run += lens[i];
      out.push(pts[i + 1]);
    }
    return out;
  };
  const pathOf = (pts: Array<[number, number]>) => (pts.length ? `M${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L")}` : "");
  const routeLayer = (mk: Marks, opacity: number) => mk.routes.map((r, i) => {
    const a = byId.get(r.from), b = byId.get(r.to);
    const pts = routePts(a, b);
    const d = pathOf(pts);
    if (!d) return null;
    const dist = a && b ? Math.hypot(a.lon - b.lon, a.lat - b.lat) : 10;
    const draw = 700 + Math.min(1900, dist * 9);
    const p = prog(ms, r.t, draw, easeInOut);
    if (p <= 0) return null;
    const col = r.tone === "bad" ? BAD : r.tone === "good" ? GOOD : A;
    const run = flow ? prog(ms, r.t + draw, 700) : 0;
    const drawn = pathOf(cut(pts, p));
    return (
      <g key={i} opacity={opacity}>
        <path d={drawn} fill="none" stroke={col} strokeWidth={9 * weight} strokeLinecap="round" opacity={0.2} vectorEffect="non-scaling-stroke" />
        <path d={drawn} fill="none" stroke={col} strokeWidth={3.2 * weight} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {run > 0 && (
          <path d={d} fill="none" stroke="#FFF6DE" strokeWidth={2.2 * weight} strokeLinecap="round" pathLength={1} strokeDasharray="0.011 0.06" strokeDashoffset={-(((ms - r.t) / 1000) * 0.071) % 0.071} opacity={0.85 * run} vectorEffect="non-scaling-stroke" />
        )}
      </g>
    );
  });

  // pins and names (screen space, so they stay the same size at every zoom).
  // Names are placed one by one — right, left, above, below their pin — and never
  // overlap another name, a pin, the headline or the year rail. The newest names win;
  // a name with nowhere to go is simply left out (the pin stays).
  const pinLayer = (mk: Marks, opacity: number, dim: number, taken: Box[]) => {
    const overlaps = (a: Box, b: Box) => !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);
    // try each spot (x, y, width, height); the first free one inside the frame is claimed
    const claim = (spots: Box[]): Box | null => {
      for (const [x, y, w, h] of spots) {
        const b: Box = [x, y, x + w, y + h];
        if (b[0] < 16 || b[1] < 16 || b[2] > W - 16 || b[3] > H - 16) continue;
        if (taken.some((o) => overlaps(b, o))) continue;
        taken.push(b);
        return b;
      }
      return null;
    };
    const order = [...mk.placed.entries()].sort((a, b) => a[1] - b[1]);
    const showName = new Set(order.slice(-7).map(([id]) => id));
    const xyOf = (id: string) => { const p = byId.get(id); return p ? toScreen(p) : null; };
    // 1. every city pin keeps its own space (a pin is never hidden)
    for (const [id, t] of order) {
      const p = byId.get(id), xy = xyOf(id);
      if (!p || !xy || p.kind !== "city" || spr(t, 13) <= 0.001) continue;
      taken.push([xy[0] - 11 * pinK, xy[1] - 11 * pinK, xy[0] + 11 * pinK, xy[1] + 11 * pinK]);
    }
    // 2. every name and tag asks for room (tags, then city names, then area names — a city
    //    is always named before the land around it; in each group the newest first); one
    //    with nowhere free is left out — its pin or glow stays
    const boxOf = new Map<string, Box>();
    if (names) {
      const wants: Array<{ key: string; t: number; rank: number; spots: Box[] }> = [];
      mk.labels.forEach((l, j) => {
        const xy = xyOf(l.id);
        if (!xy) return;
        const w = l.text.length * 11.4 + 26, h = 36;
        wants.push({ key: `t${j}`, t: l.t, rank: 0, spots: [[xy[0] + 14, xy[1] + 14, w, h], [xy[0] - 14 - w, xy[1] + 14, w, h], [xy[0] + 14, xy[1] - 14 - h, w, h], [xy[0] - 14 - w, xy[1] - 14 - h, w, h]] });
      });
      for (const [id, t] of order) {
        const p = byId.get(id), xy = xyOf(id);
        if (!p || !xy || spr(t, 13) <= 0.001) continue;
        if (p.kind === "city") {
          if (!(showName.has(id) || cam.k >= 3)) continue;
          const w = p.name.length * 12.6 + 6, h = 28;
          wants.push({ key: id, t, rank: 1, spots: [[xy[0] + 16, xy[1] - 14, w, h], [xy[0] - 16 - w, xy[1] - 14, w, h], [xy[0] - w / 2, xy[1] - 48, w, h], [xy[0] - w / 2, xy[1] + 20, w, h]] });
        } else {
          // an area names itself beside its glow: centred, or a step up, right, left, down, higher
          const w = p.name.length * 17.5 + 24, h = 32;
          wants.push({ key: id, t, rank: 2, spots: [[xy[0] - w / 2, xy[1] - 16, w, h], [xy[0] - w / 2, xy[1] - 56, w, h], [xy[0] + 22, xy[1] - 16, w, h], [xy[0] - 22 - w, xy[1] - 16, w, h], [xy[0] - w / 2, xy[1] + 24, w, h], [xy[0] - w / 2, xy[1] - 96, w, h]] });
        }
      }
      // tags first, then city names, then area names; inside each group the newest first
      wants.sort((a, b) => a.rank - b.rank || b.t - a.t);
      for (const wnt of wants) { const b = claim(wnt.spots); if (b) boxOf.set(wnt.key, b); }
    }
    return (
      <>
        {order.map(([id, t]) => {
          const p = byId.get(id), xy = xyOf(id);
          if (!p || !xy) return null;
          const pop = spr(t, 13);
          if (pop <= 0.001) return null;
          const area = p.kind !== "city";
          const box = boxOf.get(id);
          return (
            <React.Fragment key={id}>
              {!area && (
                <div style={{ position: "absolute", left: xy[0], top: xy[1], width: 0, height: 0, opacity: pop * opacity }}>
                  <div style={{ position: "absolute", left: -9 * pinK, top: -9 * pinK, width: 18 * pinK, height: 18 * pinK, borderRadius: 9 * pinK, background: A, border: `${2.5 * Math.min(pinK, 1.6)}px solid #FFF6DE`, boxShadow: `0 0 0 ${6 * pinK}px ${rgba(A, 0.2)}, 0 0 ${22 * Math.min(pinK, 1.6)}px ${rgba(A, 0.75)}`, transform: `scale(${pop})` }} />
                </div>
              )}
              {area && (
                <>
                  <div style={{ position: "absolute", left: xy[0] - 150, top: xy[1] - 150, width: 300, height: 300, borderRadius: 150, background: `radial-gradient(circle, ${rgba(A, 0.22)} 0%, rgba(0,0,0,0) 68%)`, opacity: pop * opacity }} />
                  {box && (
                    <div style={{ position: "absolute", left: box[0], top: box[1], width: box[2] - box[0], textAlign: "center", lineHeight: "32px", fontFamily: MONO, fontSize: 22, fontWeight: 700, letterSpacing: 4, color: A, textShadow: "0 2px 10px rgba(0,0,0,0.9)", whiteSpace: "nowrap", opacity: pop * opacity * (0.55 + 0.45 * dim) }}>{p.name.toUpperCase()}</div>
                  )}
                </>
              )}
              {!area && box && (
                <div style={{ position: "absolute", left: box[0], top: box[1], height: 28, lineHeight: "28px", fontFamily: MONO, fontSize: 21, color: INK, textShadow: "0 2px 8px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.9)", whiteSpace: "nowrap", opacity: pop * opacity }}>{p.name}</div>
              )}
            </React.Fragment>
          );
        })}
        {mk.labels.map((l, j) => {
          const b = boxOf.get(`t${j}`);
          if (!b) return null;
          const lp = spr(l.t, 14);
          return (
            <div key={`t${j}`} style={{ position: "absolute", left: b[0], top: b[1], height: 36, lineHeight: "33px", opacity: lp * opacity, transform: `translateY(${(1 - lp) * 8}px)`, background: "rgba(10,22,34,0.9)", border: `1.5px solid ${rgba(A, 0.7)}`, borderRadius: 9, padding: "0 12px", fontFamily: MONO, fontSize: 19, color: INK, whiteSpace: "nowrap" }}>{l.text}</div>
          );
        })}
      </>
    );
  };

  const lit = (id: string) => {
    const t = now.regions.get(id) ?? (before ? before.regions.get(id) : undefined);
    return t === undefined ? null : { t, own: now.regions.has(id) };
  };
  const taken = reserved.slice();
  return (
    <>
      {/* the map: a baked world picture, moved by one camera transform */}
      <svg width={W} height={H} style={{ position: "absolute", inset: 0, overflow: "visible", opacity: 1 - 0.55 * mute }}>
        <defs>
          <radialGradient id="seaGlow" cx="50%" cy="45%" r="70%">
            <stop offset="0%" stopColor="rgba(56,120,170,0.20)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0)" />
          </radialGradient>
        </defs>
        <rect width={W} height={H} fill="url(#seaGlow)" />
        <g transform={transform}>
          {/* the world, twice: the second copy one world-width to the right covers the cut at 180° */}
          {COPIES.map((ox) => (
            <g key={ox} transform={`translate(${ox} 0)`}>
              {soft
                ? <image href={softHref} x={-SOFT_BLEED} y={WORLD_TOP - SOFT_BLEED} width={W + 2 * SOFT_BLEED} height={WORLD_H + 2 * SOFT_BLEED} preserveAspectRatio="none" />
                : st.worlds.map((w) => <image key={w.level} href={worldHref(w.level)} opacity={w.mix} x={0} y={WORLD_TOP} width={W} height={WORLD_H} preserveAspectRatio="none" />)}
            </g>
          ))}
          {/* lit countries (some atlas shapes share an ISO number, so keys are positions) */}
          {marks && COPIES.map((ox) => (
            <g key={ox} transform={`translate(${ox} 0)`}>
              {PATHS.countries.map((f, fi) => {
                const on = lit(f.id);
                if (!on) return null;
                const p = prog(ms, on.t, 700, easeInOut) * (on.own ? 1 : outFade);
                if (p <= 0.001) return null;
                // the halo is three stacked translucent strokes, not a blur: a drop-shadow
                // filter on a big country path costs a software blur per frame
                return (
                  <g key={fi} opacity={p}>
                    <path d={f.d} fill="none" stroke={rgba(A, 0.05)} strokeWidth={18} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                    <path d={f.d} fill="none" stroke={rgba(A, 0.12)} strokeWidth={11} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                    <path d={f.d} fill="none" stroke={rgba(A, 0.26)} strokeWidth={6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                    <path d={f.d} fill={LIT} fillOpacity={0.96} stroke={A} strokeWidth={1.8} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                  </g>
                );
              })}
            </g>
          ))}
          {marks && before && routeLayer(before, outFade)}
          {marks && routeLayer(now, 1)}
        </g>
      </svg>

      {/* pins always; names only when asked for (a small copy of the map has no room for them). One shared list of taken space, so a fading name never sits on a new one */}
      {marks && (
        <div style={{ position: "absolute", inset: 0, opacity: 1 - 0.5 * mute }}>
          {/* the places this beat is going to name wait as turning rings (they turn about once a second) */}
          {ghosts && [...ghost].map((id) => {
            const p = byId.get(id);
            const xy = p ? toScreen(p) : null;
            if (!p || !xy) return null;
            const pulse = 0.5 + 0.5 * Math.sin(ms / 160);
            return (
              <div key={`wait-${id}`} style={{ position: "absolute", left: xy[0], top: xy[1], width: 0, height: 0 }}>
                <div style={{ position: "absolute", left: -14 * pinK, top: -14 * pinK, width: 28 * pinK, height: 28 * pinK, borderRadius: 14 * pinK, border: `${2.5 * Math.min(pinK, 1.3)}px dashed #FFE2A0`, background: rgba(A, 0.16), boxShadow: `0 0 ${18 * pinK}px ${rgba(A, 0.55)}`, opacity: 0.35 + 0.45 * pulse, transform: `scale(${1 + 0.22 * pulse}) rotate(${ms / 40}deg)` }} />
              </div>
            );
          })}
          {before && pinLayer(before, outFade, 0.4, taken)}
          {pinLayer(now, 1, 1, taken)}
        </div>
      )}
    </>
  );
};

export const Vignette: React.FC = () => (
  <svg width={W} height={H} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
    <defs>
      <radialGradient id="vig" cx="50%" cy="50%" r="75%">
        <stop offset="55%" stopColor="rgba(0,0,0,0)" />
        <stop offset="100%" stopColor="rgba(0,0,0,0.5)" />
      </radialGradient>
    </defs>
    <rect width={W} height={H} fill="url(#vig)" />
  </svg>
);

/**
 * Everything around the map: the big statement, the beat headline with its
 * badge, the channel mark, the year counter with its time rail and the progress
 * bar. layout "full": years bottom left and right (the map alone). layout
 * "inset": the years sit in the right column under the small map, and the time
 * rail is shorter (captions run along the bottom).
 */
export const MapChrome: React.FC<{ st: MapState; doc: MapDoc; layout?: "full" | "inset"; railWidth?: number; column?: Box }> = ({ st, doc, layout = "full", railWidth = 560, column = [1330, 600, 1856, 820] }) => {
  const { titleCue, titleOn, sc, chipIn, A, theme, yearNow, cur, yMin, yMax, railPos, ms, spr, frame, fps } = st;
  const pct = clamp01(ms / doc.totalMs);
  // the rail keeps its distance from the bottom edge (full layout) or from the top (inset column)
  const rail = (left: number, width: number, at: { bottom: number } | { top: number }) => cur && yMax > yMin ? (
    <div style={{ position: "absolute", left, width, opacity: prog(ms, cur.t, 400), ...at }}>
      <div style={{ position: "relative", height: 2, background: rgba(INK, 0.24), borderRadius: 1 }}>
        <div style={{ position: "absolute", left: `${railPos * 100}%`, top: -8, width: 18, height: 18, borderRadius: 9, background: A, transform: "translateX(-50%)", boxShadow: `0 0 16px ${rgba(A, 0.85)}` }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14, fontFamily: MONO, fontSize: 24, color: rgba(INK, 0.72), fontVariantNumeric: "tabular-nums" }}>
        <span>{fmtYear(yMin)}</span>
        <span>{fmtYear(yMax)}</span>
      </div>
    </div>
  ) : null;
  return (
    <>
      {/* statement — centred, serif, word by word (a picture behind it steps back into the dark) */}
      {layout === "inset" && titleOn > 0.01 && <AbsoluteFill style={{ background: SEA, opacity: 0.62 * titleOn }} />}
      {titleCue && titleOn > 0.01 && (
        <div style={{ position: "absolute", inset: 0, display: "flex", flexWrap: "wrap", alignContent: "center", justifyContent: "center", gap: "0 24px", padding: "0 220px", opacity: titleOn }}>
          {twoTone(titleCue.text || "", A, { fontFamily: SERIF, fontWeight: 700, fontSize: 86, lineHeight: 1.12, textShadow: "0 10px 50px rgba(0,0,0,0.9)" }, (i) => spr(titleCue.t + i * 70, 13))}
        </div>
      )}

      {/* chapter badge + beat headline */}
      <div style={{ position: "absolute", left: 72, top: 46, display: "flex", alignItems: "flex-start", gap: 22, maxWidth: 1240, opacity: chipIn, transform: `translateX(${(1 - chipIn) * -30}px)` }}>
        {sc && sc.badge && (
          <div style={{ background: A, color: SEA, fontFamily: MONO, fontWeight: 700, fontSize: 30, minWidth: 66, height: 66, borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center" }}>{sc.badge}</div>
        )}
        <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 58, lineHeight: 1.1, color: INK, textShadow: "0 4px 26px rgba(0,0,0,0.85)" }}>
          {sc ? twoTone(sc.title, A, { fontFamily: SERIF, fontWeight: 700, fontSize: 58, lineHeight: 1.1 }, (i) => spr(sc.startMs + 120 + i * 60, 14)) : null}
        </div>
      </div>

      {/* channel mark */}
      <div style={{ position: "absolute", right: 72, top: 60, fontFamily: SANS, fontWeight: 800, fontSize: 18, letterSpacing: 5, color: rgba(INK, 0.5) }}>{theme.label}</div>

      {/* year counter + time rail */}
      {yearNow !== null && layout === "full" && (
        <div style={{ position: "absolute", right: 72, bottom: 76, fontFamily: MONO, fontWeight: 700, fontSize: 78, color: A, textShadow: `0 0 34px ${rgba(A, 0.4)}, 0 6px 20px rgba(0,0,0,0.7)`, fontVariantNumeric: "tabular-nums" }}>
          {fmtYear(yearNow).replace(/ (BC|AD)$/, "")}
          <span style={{ fontSize: 34, marginLeft: 12, letterSpacing: 2 }}>{/ (BC|AD)$/.test(fmtYear(yearNow)) ? fmtYear(yearNow).split(" ")[1] : ""}</span>
        </div>
      )}
      {layout === "full" ? rail(96, railWidth, { bottom: 84 }) : null}
      {layout === "inset" && yearNow !== null && (
        <div style={{ position: "absolute", left: column[0], top: column[1], width: column[2] - column[0], display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
          <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 17, letterSpacing: 5, color: rgba(INK, 0.5) }}>THE YEAR</div>
          <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 84, lineHeight: 1, color: A, textShadow: `0 0 34px ${rgba(A, 0.4)}, 0 6px 20px rgba(0,0,0,0.7)`, fontVariantNumeric: "tabular-nums" }}>
            {fmtYear(yearNow).replace(/ (BC|AD)$/, "")}
            <span style={{ fontSize: 34, marginLeft: 12, letterSpacing: 2 }}>{/ (BC|AD)$/.test(fmtYear(yearNow)) ? fmtYear(yearNow).split(" ")[1] : ""}</span>
          </div>
        </div>
      )}
      {layout === "inset" ? rail(column[0], column[2] - column[0], { top: column[1] + 118 }) : null}

      <div style={{ position: "absolute", left: 0, bottom: 0, height: 5, width: `${pct * 100}%`, background: rgba(A, 0.75) }} />
    </>
  );
};

// the channel's music bed (ducked at the start and the end) and every spoken line at its time
export const MapAudio: React.FC<{ doc: MapDoc }> = ({ doc }) => {
  const { fps } = useVideoConfig();
  return (
    <>
      {doc.music ? (
        <Audio
          src={staticFile(doc.music)}
          loop
          volume={(f) => {
            const t = (f / fps) * 1000;
            const v = doc.musicVolume ?? 0.11;
            return v * clamp01(t / 1500) * clamp01((doc.totalMs - t) / 2000);
          }}
        />
      ) : null}
      {doc.lines.map((l, i) => l.audio ? (
        <Sequence key={i} from={Math.round((l.startMs / 1000) * fps)} durationInFrames={Math.max(1, Math.ceil((l.ms / 1000) * fps))}>
          <Audio src={staticFile(l.audio)} />
        </Sequence>
      ) : null)}
    </>
  );
};
