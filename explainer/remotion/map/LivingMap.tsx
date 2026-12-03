import React from "react";
import {
  AbsoluteFill, Audio, Easing, Sequence, continueRender, delayRender,
  spring, staticFile, useCurrentFrame, useVideoConfig,
} from "remotion";
import { geoEquirectangular, geoGraticule, geoInterpolate, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import atlas from "world-atlas/countries-50m.json";
import landAtlas from "world-atlas/land-50m.json";

// LIVING MAP (issue #128) — one real world map for the whole video. The narration
// moves it: cities appear at real coordinates, routes draw themselves, modern
// countries light up, the camera travels and a year counter follows the spoken
// years. Everything is a pure function of the frame (seek-safe). Cue times
// arrive pre-resolved to the real TTS word timestamps by lib/diagram-cues.mjs;
// the places (name + coordinates) arrive in `geo` from the gazetteer. Brand
// colours come from the props. Map state lives per chapter (`module`).

type GeoPlace = { id: string; name: string; lat: number; lon: number; cc: string | null; kind: string; n3?: string };
type Scene = { n: number; total: number; title: string; startMs: number; endMs: number; module?: number; badge?: string };
type Cue = { t: number; scene: number; do: string; id?: string; from?: string; to?: string | number; tone?: string; text?: string; k?: number };
export type MapDoc = {
  title: string; fps: number; width: number; height: number; totalMs: number;
  theme: { bg: string; accent: string; label: string };
  scenes: Scene[]; cues: Cue[]; geo: GeoPlace[];
  lines: Array<{ audio: string | null; startMs: number; ms: number }>;
  // the channel's approved music bed (public-relative path), ducked under the voice
  music?: string | null; musicVolume?: number;
};

const W = 1920;
const H = 1080;
const S = W / (2 * Math.PI); // equirectangular: the world is exactly W px wide at k = 1
const PX_PER_DEG = W / 360;
// night atlas — our own palette (the brand accent colours pins, routes and years)
const SEA = "#0A1622";
const LAND = "#1B3044";
const COAST = "#3A5470"; // the edge of a continent
const LIT = "#3E5F82";   // a country the narration lights up (the accent draws its edge)
const INK = "#F3EFE6";
const GOOD = "#2EE5A0";
const BAD = "#FF5D5D";
const SERIF = "Playfair Display, Georgia, serif";
const MONO = "JetBrains Mono, monospace";
const SANS = "Inter, sans-serif";
const CAM_MS = 1600;
const TITLE_MS = 3200;

type Cam = { lon: number; lat: number; k: number };
const WORLD_CAM: Cam = { lon: 0, lat: 12, k: 1.15 };
// the camera centre is always between 0 and W, so the visible frame lies within
// [-W/2, 1.5W]: the map at its own place and one copy shifted right cover it
const COPIES = [0, W];

type Shape = { id?: unknown } & object;
const topo = atlas as unknown as { objects: { countries: object } };
const WORLD: Shape[] = (feature(topo as never, topo.objects.countries as never) as unknown as { features: Shape[] }).features;
const landTopo = landAtlas as unknown as { objects: { land: object } };
const LAND_SHAPE = feature(landTopo as never, landTopo.objects.land as never) as unknown as Shape; // every continent as one outline
const shapeId = (f: Shape) => (f.id === undefined || f.id === null ? "" : String(f.id).padStart(3, "0"));

// The projection never changes (the camera only moves a group), so every shape is
// projected ONCE, here. A flat world has a cut line at 180°, so the map is drawn twice —
// the second copy shifted one world-width to the right — and every place is put on the
// copy nearest the camera: the cut is never on screen, wherever the camera looks.
const PATHS = (() => {
  const path = geoPath(geoEquirectangular().scale(S).translate([W / 2, H / 2]).precision(0.3));
  return {
    coast: path(LAND_SHAPE as never) || "",
    countries: WORLD.map((f) => ({ id: shapeId(f), d: path(f as never) || "" })),
    graticule: path(geoGraticule().step([30, 30])() as never) || "",
  };
})();

const rgba = (hex: string, a: number) => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = Easing.out(Easing.cubic);
const easeInOut = Easing.inOut(Easing.cubic);
const prog = (ms: number, t: number, dur: number, ease = easeOut) => ease(clamp01((ms - t) / dur));
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const wrap = (d: number) => ((((d + 540) % 360) + 360) % 360) - 180; // shortest signed longitude difference
const fmtYear = (y: number) => (y < 0 ? `${-y} BC` : y < 1000 ? `${y} AD` : `${y}`);
const lerpCam = (a: Cam, b: Cam, p: number): Cam => ({ lon: a.lon + wrap(b.lon - a.lon) * p, lat: lerp(a.lat, b.lat, p), k: Math.exp(lerp(Math.log(a.k), Math.log(b.k), p)) });
// how close a zoom cue goes by default: cities closer than countries/regions
const defaultK = (p: GeoPlace) => (p.kind === "city" ? 3 : 2.3);

// keep the poles and the map edge out of the frame
function clampCam(c: Cam): Cam {
  const k = Math.max(1, Math.min(6, c.k));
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

const useFonts = () => {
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

// two-tone "*accent*" text → spans (each followed by a space, so words never touch)
const twoTone = (text: string, accent: string, style: React.CSSProperties, appear: (i: number) => number, base = INK) =>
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

type Marks = {
  placed: Map<string, number>;     // place id -> when it was pinned
  regions: Map<string, number>;    // map-shape id -> when it was lit
  routes: Array<{ from: string; to: string; tone: string; t: number }>;
  labels: Array<{ id: string; text: string; t: number }>;
  years: Array<{ y: number; t: number }>;
};
type Box = [number, number, number, number]; // screen rectangle: left, top, right, bottom
// where no city name may go: the headline, the channel mark, the year rail and counter
const RESERVED: Box[] = [[40, 30, 1420, 200], [1560, 40, 1900, 100], [40, 930, 1900, 1060]];

export const LivingMap: React.FC<{ doc: MapDoc }> = ({ doc }) => {
  useFonts();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ms = (frame / fps) * 1000;
  const { scenes, cues, geo, theme } = doc;
  const A = theme.accent;
  const modOf = (s: Scene) => s.module ?? s.n;
  const byId = React.useMemo(() => new Map(geo.map((p) => [p.id, p])), [geo]);

  const si = Math.max(0, scenes.reduce((k, s, i) => (s.startMs <= ms ? i : k), 0));
  const sc = scenes[si];
  const m = sc ? modOf(sc) : 1;
  const spr = (tMs: number, damping = 14) => spring({ frame: frame - (tMs / 1000) * fps, fps, config: { damping, stiffness: 170 } });
  // while the camera rests on a key it keeps pushing in very slowly (2.5% over 12 s), so
  // the map is never perfectly still; every move away from the key starts from the pushed value
  const pushK = (kx: { t: number; cam: Cam }, at: number) => kx.cam.k * (1 + 0.025 * clamp01((at - (kx.t + CAM_MS)) / 12000));

  // ---- per chapter: camera keys and the camera each chapter is entered from ----
  const chapters = React.useMemo(() => {
    const out = new Map<number, { start: number; keys: Array<{ t: number; cam: Cam }>; enter: Cam; prev: number | null }>();
    let enter = WORLD_CAM;
    let prev: number | null = null;
    for (const s of scenes) {
      const mm = modOf(s);
      if (out.has(mm)) continue;
      const cs = cues.filter((c) => scenes[c.scene] && modOf(scenes[c.scene]) === mm);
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
      out.set(mm, { start: s.startMs, keys, enter, prev });
      enter = keys[keys.length - 1].cam;
      prev = mm;
    }
    // a chapter is entered from where the previous one came to rest, slow push included
    const list = [...out.values()];
    list.forEach((c, i) => {
      if (i === 0) return;
      const last = list[i - 1].keys[list[i - 1].keys.length - 1];
      c.enter = { ...last.cam, k: pushK(last, c.start) };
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
    let i = -1;
    ch.keys.forEach((kx, j) => { if (kx.t <= ms) i = j; });
    if (i < 0) cam = ch.enter;
    else {
      const from = i > 0 ? { ...ch.keys[i - 1].cam, k: pushK(ch.keys[i - 1], ch.keys[i].t) } : ch.enter;
      const to = { ...ch.keys[i].cam, k: pushK(ch.keys[i], ms) };
      const p = prog(ms, ch.keys[i].t, CAM_MS, easeInOut);
      cam = p >= 1 ? to : lerpCam(from, to, p); // at rest the camera is exactly the key
    }
  }
  // every place sits on the world copy nearest the camera (the camera may pan across the cut)
  const rel = (lon: number) => cam.lon + wrap(lon - cam.lon);
  const cx = px(cam.lon);
  const cy = py(cam.lat);
  const toScreen = (p: GeoPlace): [number, number] => [W / 2 + cam.k * (px(rel(p.lon)) - cx), H / 2 + cam.k * (py(p.lat) - cy)];
  const transform = `translate(${W / 2} ${H / 2}) scale(${cam.k}) translate(${-cx} ${-cy})`;

  // ---- what the chapter has drawn so far ----
  const marksOf = (mm: number, until: number): Marks => {
    const out: Marks = { placed: new Map(), regions: new Map(), routes: [], labels: [], years: [] };
    const cs = cues.filter((c) => scenes[c.scene] && modOf(scenes[c.scene]) === mm && c.t <= until);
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
  const now = marksOf(m, ms);
  const allYears = ch ? marksOf(m, Infinity).years : [];
  // the chapter that just ended: its marks fade while the camera travels on
  const outFade = ch && ch.prev !== null && ms < ch.start + 700 ? 1 - prog(ms, ch.start, 700, easeInOut) : 0;
  const before = outFade > 0 && ch && ch.prev !== null ? marksOf(ch.prev, Infinity) : null;

  // routes: great-circle lines; longitudes are unwrapped along the line, so a path that
  // crosses the cut runs on into the neighbouring copy instead of jumping
  const routeD = (a?: GeoPlace, b?: GeoPlace) => {
    if (!a || !b) return "";
    const ip = geoInterpolate([a.lon, a.lat], [b.lon, b.lat]);
    let lon = rel(a.lon);
    const pts: string[] = [];
    for (let i = 0; i < 48; i++) {
      const q = ip(i / 47);
      if (i > 0) lon += wrap(q[0] - lon);
      pts.push(`${px(lon).toFixed(1)},${py(q[1]).toFixed(1)}`);
    }
    return `M${pts.join("L")}`;
  };
  const routeLayer = (mk: Marks, opacity: number) => mk.routes.map((r, i) => {
    const a = byId.get(r.from), b = byId.get(r.to);
    const d = routeD(a, b);
    if (!d) return null;
    const dist = a && b ? Math.hypot(a.lon - b.lon, a.lat - b.lat) : 10;
    const p = prog(ms, r.t, 700 + Math.min(1900, dist * 9), easeInOut);
    if (p <= 0) return null;
    const col = r.tone === "bad" ? BAD : r.tone === "good" ? GOOD : A;
    return (
      <g key={i} opacity={opacity}>
        <path d={d} fill="none" stroke={col} strokeWidth={7} strokeLinecap="round" opacity={0.16} pathLength={1} strokeDasharray="1" strokeDashoffset={1 - p} vectorEffect="non-scaling-stroke" />
        <path d={d} fill="none" stroke={col} strokeWidth={3.2} strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - p} vectorEffect="non-scaling-stroke" style={{ filter: `drop-shadow(0 0 6px ${rgba(col, 0.8)})` }} />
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
    // 1. pins and area names keep their own space
    const areaBox = new Map<string, Box>();
    for (const [id, t] of order) {
      const p = byId.get(id), xy = xyOf(id);
      if (!p || !xy || spr(t, 13) <= 0.001) continue;
      if (p.kind === "city") { taken.push([xy[0] - 11, xy[1] - 11, xy[0] + 11, xy[1] + 11]); continue; }
      const w = p.name.length * 17.5 + 24;
      const b: Box = [xy[0] - w / 2, xy[1] - 16, xy[0] + w / 2, xy[1] + 16];
      taken.push(b);
      areaBox.set(id, b);
    }
    // 2. tags, then city names, newest first
    const tagBox = new Map<string, Box | null>();
    mk.labels.forEach((l, j) => {
      const xy = xyOf(l.id);
      if (!xy) return;
      const w = l.text.length * 11.4 + 26, h = 36;
      tagBox.set(String(j), claim([[xy[0] + 14, xy[1] + 14, w, h], [xy[0] - 14 - w, xy[1] + 14, w, h], [xy[0] + 14, xy[1] - 14 - h, w, h], [xy[0] - 14 - w, xy[1] - 14 - h, w, h]]));
    });
    const nameBox = new Map<string, Box | null>();
    for (let i = order.length - 1; i >= 0; i--) {
      const [id, t] = order[i];
      const p = byId.get(id), xy = xyOf(id);
      if (!p || !xy || p.kind !== "city" || !(showName.has(id) || cam.k >= 3) || spr(t, 13) <= 0.001) continue;
      const w = p.name.length * 12.6 + 6, h = 28;
      nameBox.set(id, claim([[xy[0] + 16, xy[1] - 14, w, h], [xy[0] - 16 - w, xy[1] - 14, w, h], [xy[0] - w / 2, xy[1] - 48, w, h], [xy[0] - w / 2, xy[1] + 20, w, h]]));
    }
    return (
      <>
        {order.map(([id, t]) => {
          const p = byId.get(id), xy = xyOf(id);
          if (!p || !xy) return null;
          const pop = spr(t, 13);
          if (pop <= 0.001) return null;
          const area = p.kind !== "city";
          const box = nameBox.get(id);
          return (
            <React.Fragment key={id}>
              {!area && (
                <div style={{ position: "absolute", left: xy[0], top: xy[1], width: 0, height: 0, opacity: pop * opacity }}>
                  <div style={{ position: "absolute", left: -9, top: -9, width: 18, height: 18, borderRadius: 9, background: A, border: "2.5px solid #FFF6DE", boxShadow: `0 0 0 6px ${rgba(A, 0.2)}, 0 0 22px ${rgba(A, 0.75)}`, transform: `scale(${pop})` }} />
                </div>
              )}
              {area && (
                <>
                  <div style={{ position: "absolute", left: xy[0] - 150, top: xy[1] - 150, width: 300, height: 300, borderRadius: 150, background: `radial-gradient(circle, ${rgba(A, 0.22)} 0%, rgba(0,0,0,0) 68%)`, opacity: pop * opacity }} />
                  <div style={{ position: "absolute", left: xy[0], top: xy[1], transform: "translate(-50%, -50%)", fontFamily: MONO, fontSize: 22, fontWeight: 700, letterSpacing: 4, color: A, textShadow: "0 2px 10px rgba(0,0,0,0.9)", whiteSpace: "nowrap", opacity: pop * opacity * (0.55 + 0.45 * dim) }}>{p.name.toUpperCase()}</div>
                </>
              )}
              {!area && box && (
                <div style={{ position: "absolute", left: box[0], top: box[1], height: 28, lineHeight: "28px", fontFamily: MONO, fontSize: 21, color: INK, textShadow: "0 2px 8px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.9)", whiteSpace: "nowrap", opacity: pop * opacity }}>{p.name}</div>
              )}
            </React.Fragment>
          );
        })}
        {mk.labels.map((l, j) => {
          const b = tagBox.get(String(j));
          if (!b) return null;
          const lp = spr(l.t, 14);
          return (
            <div key={`t${j}`} style={{ position: "absolute", left: b[0], top: b[1], height: 36, lineHeight: "33px", opacity: lp * opacity, transform: `translateY(${(1 - lp) * 8}px)`, background: "rgba(10,22,34,0.9)", border: `1.5px solid ${rgba(A, 0.7)}`, borderRadius: 9, padding: "0 12px", fontFamily: MONO, fontSize: 19, color: INK, whiteSpace: "nowrap" }}>{l.text}</div>
          );
        })}
      </>
    );
  };

  // ---- year counter + rail (the span is the chapter's spoken years; ends only) ----
  const yearVals = allYears.map((y) => y.y);
  const yMin = yearVals.length ? Math.min(...yearVals) : 0;
  const yMax = yearVals.length ? Math.max(...yearVals) : 0;
  const cur = now.years.length ? now.years[now.years.length - 1] : null;
  const prevY = now.years.length > 1 ? now.years[now.years.length - 2] : null;
  const yearNow = cur ? Math.round(lerp(prevY ? prevY.y : cur.y, cur.y, prevY ? prog(ms, cur.t, 900, easeInOut) : 1)) : null;
  const railPos = cur && yMax > yMin && yearNow !== null ? clamp01((yearNow - yMin) / (yMax - yMin)) : cur ? 0.5 : 0;

  // ---- statement, headline ----
  const titleCue = (() => {
    let found: Cue | null = null;
    for (const c of cues) if (c.do === "title" && scenes[c.scene] && modOf(scenes[c.scene]) === m && c.t <= ms && ms < c.t + TITLE_MS) found = c;
    return found;
  })();
  const titleOn = titleCue ? Math.min(prog(ms, titleCue.t, 350), 1 - prog(ms, titleCue.t + TITLE_MS - 400, 400)) : 0;
  const chipIn = sc ? spr(sc.startMs + 80, 16) : 0;
  const pct = clamp01(ms / doc.totalMs);

  if (!sc) return null;
  const lit = (id: string) => {
    const t = now.regions.get(id) ?? (before ? before.regions.get(id) : undefined);
    return t === undefined ? null : { t, own: now.regions.has(id) };
  };

  return (
    <AbsoluteFill style={{ background: SEA, overflow: "hidden" }}>
      {/* the map: static shapes, moved by one camera transform */}
      <svg width={W} height={H} style={{ position: "absolute", inset: 0, overflow: "visible", opacity: 1 - 0.55 * titleOn, filter: titleOn > 0.01 ? `blur(${2.5 * titleOn}px)` : undefined }}>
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
              {/* every continent as one outline (so coastlines read brighter than borders), borders on top */}
              <path d={PATHS.coast} fill={LAND} stroke={COAST} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
              {PATHS.countries.map((f, fi) => <path key={fi} d={f.d} fill="none" stroke={rgba(INK, 0.10)} strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
              <path d={PATHS.graticule} fill="none" stroke={rgba(INK, 0.06)} strokeWidth={1} vectorEffect="non-scaling-stroke" />
            </g>
          ))}
          {/* lit countries (some atlas shapes share an ISO number, so keys are positions) */}
          {COPIES.map((ox) => (
            <g key={ox} transform={`translate(${ox} 0)`}>
              {PATHS.countries.map((f, fi) => {
                const on = lit(f.id);
                if (!on) return null;
                const p = prog(ms, on.t, 700, easeInOut) * (on.own ? 1 : outFade);
                if (p <= 0.001) return null;
                return <path key={fi} d={f.d} fill={LIT} opacity={0.96 * p} stroke={A} strokeWidth={1.8} strokeLinejoin="round" vectorEffect="non-scaling-stroke" style={{ filter: `drop-shadow(0 0 7px ${rgba(A, 0.4)})` }} />;
              })}
            </g>
          ))}
          {before && routeLayer(before, outFade)}
          {routeLayer(now, 1)}
        </g>
      </svg>

      {/* one shared list of taken space, so a fading name never sits on a new one */}
      {(() => {
        const taken = RESERVED.slice();
        return (
          <div style={{ position: "absolute", inset: 0, opacity: 1 - 0.5 * titleOn }}>
            {before && pinLayer(before, outFade, 0.4, taken)}
            {pinLayer(now, 1, 1, taken)}
          </div>
        );
      })()}

      {/* vignette */}
      <svg width={W} height={H} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        <defs>
          <radialGradient id="vig" cx="50%" cy="50%" r="75%">
            <stop offset="55%" stopColor="rgba(0,0,0,0)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.5)" />
          </radialGradient>
        </defs>
        <rect width={W} height={H} fill="url(#vig)" />
      </svg>

      {/* statement — centred, serif, word by word */}
      {titleCue && titleOn > 0.01 && (
        <div style={{ position: "absolute", inset: 0, display: "flex", flexWrap: "wrap", alignContent: "center", justifyContent: "center", gap: "0 24px", padding: "0 220px", opacity: titleOn }}>
          {twoTone(titleCue.text || "", A, { fontFamily: SERIF, fontWeight: 700, fontSize: 86, lineHeight: 1.12, textShadow: "0 10px 50px rgba(0,0,0,0.9)" }, (i) => spr(titleCue.t + i * 70, 13))}
        </div>
      )}

      {/* chapter badge + beat headline */}
      <div style={{ position: "absolute", left: 72, top: 46, display: "flex", alignItems: "flex-start", gap: 22, maxWidth: 1240, opacity: chipIn, transform: `translateX(${(1 - chipIn) * -30}px)` }}>
        {sc.badge && (
          <div style={{ background: A, color: SEA, fontFamily: MONO, fontWeight: 700, fontSize: 30, minWidth: 66, height: 66, borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center" }}>{sc.badge}</div>
        )}
        <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 58, lineHeight: 1.1, color: INK, textShadow: "0 4px 26px rgba(0,0,0,0.85)" }}>
          {twoTone(sc.title, A, { fontFamily: SERIF, fontWeight: 700, fontSize: 58, lineHeight: 1.1 }, (i) => spr(sc.startMs + 120 + i * 60, 14))}
        </div>
      </div>

      {/* channel mark */}
      <div style={{ position: "absolute", right: 72, top: 60, fontFamily: SANS, fontWeight: 800, fontSize: 18, letterSpacing: 5, color: rgba(INK, 0.5) }}>{theme.label}</div>

      {/* year counter (bottom right) + time rail (bottom left) */}
      {yearNow !== null && (
        <div style={{ position: "absolute", right: 72, bottom: 76, fontFamily: MONO, fontWeight: 700, fontSize: 78, color: A, textShadow: `0 0 34px ${rgba(A, 0.4)}, 0 6px 20px rgba(0,0,0,0.7)`, fontVariantNumeric: "tabular-nums" }}>
          {fmtYear(yearNow).replace(/ (BC|AD)$/, "")}
          <span style={{ fontSize: 34, marginLeft: 12, letterSpacing: 2 }}>{/ (BC|AD)$/.test(fmtYear(yearNow)) ? fmtYear(yearNow).split(" ")[1] : ""}</span>
        </div>
      )}
      {cur && yMax > yMin && (
        <div style={{ position: "absolute", left: 96, bottom: 84, width: 560, opacity: prog(ms, cur.t, 400) }}>
          <div style={{ position: "relative", height: 2, background: rgba(INK, 0.24), borderRadius: 1 }}>
            <div style={{ position: "absolute", left: `${railPos * 100}%`, top: -8, width: 18, height: 18, borderRadius: 9, background: A, transform: "translateX(-50%)", boxShadow: `0 0 16px ${rgba(A, 0.85)}` }} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14, fontFamily: MONO, fontSize: 24, color: rgba(INK, 0.72), fontVariantNumeric: "tabular-nums" }}>
            <span>{fmtYear(yMin)}</span>
            <span>{fmtYear(yMax)}</span>
          </div>
        </div>
      )}

      <div style={{ position: "absolute", left: 0, bottom: 0, height: 5, width: `${pct * 100}%`, background: rgba(A, 0.75) }} />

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
    </AbsoluteFill>
  );
};
