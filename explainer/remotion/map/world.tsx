// The static world of the Living Map (issue #128): every coastline, border and
// grid line, projected ONCE. A frame never strokes these paths — that cost 85%
// of a frame (about 200,000 line segments, re-drawn for each of ~20,000 frames).
// scripts/build-map-world.mjs bakes them into sharp pictures at three zoom
// levels plus one soft copy for statements (explainer/public/map/world-*.png);
// LivingMap.tsx only moves a picture and reads `PATHS.countries` here to light
// single countries up.
import { geoEquirectangular, geoGraticule, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import atlas from "world-atlas/countries-50m.json";
import landAtlas from "world-atlas/land-50m.json";

export const W = 1920;
export const H = 1080;
// the world's own box inside the frame: 360° of longitude are W px, ±90° of latitude W/2 px
export const WORLD_TOP = (H - W / 2) / 2;
export const WORLD_H = W / 2;
const S = W / (2 * Math.PI);
export const PX_PER_DEG = W / 360;

// night atlas — our own palette (the brand accent colours pins, routes and years)
export const SEA = "#0A1622";
export const LAND = "#1B3044";
export const COAST = "#3A5470"; // the edge of a continent
const BORDER = "rgba(243,239,230,0.10)";
const GRID = "rgba(243,239,230,0.06)";

type Shape = { id?: unknown } & object;
const topo = atlas as unknown as { objects: { countries: object } };
export const WORLD: Shape[] = (feature(topo as never, topo.objects.countries as never) as unknown as { features: Shape[] }).features;
const landTopo = landAtlas as unknown as { objects: { land: object } };
const LAND_SHAPE = feature(landTopo as never, landTopo.objects.land as never) as unknown as Shape; // every continent as one outline
export const shapeId = (f: Shape) => (f.id === undefined || f.id === null ? "" : String(f.id).padStart(3, "0"));

// A flat world has a cut line at 180°, so the map is drawn twice — the second
// copy shifted one world-width to the right — and every place is put on the
// copy nearest the camera: the cut is never on screen, wherever the camera looks.
const path = geoPath(geoEquirectangular().scale(S).translate([W / 2, H / 2]).precision(0.3));
export const PATHS = {
  coast: path(LAND_SHAPE as never) || "",
  countries: WORLD.map((f) => ({ id: shapeId(f), d: path(f as never) || "" })),
  graticule: path(geoGraticule().step([30, 30])() as never) || "",
};

/** The drawn world as one SVG group (no camera): what the baked pictures contain.
 *  `stroke` is the line weight in world pixels: a baked picture is shown enlarged by
 *  the camera, so each one is drawn with `1 / ref` to stay about one pixel on screen. */
export const worldSvg = (stroke: number, copies: number[]) => (
  <>
    {copies.map((ox) => (
      <g key={ox} transform={`translate(${ox} 0)`}>
        {/* every continent as one outline (so coastlines read brighter than borders), borders on top */}
        <path d={PATHS.coast} fill={LAND} stroke={COAST} strokeWidth={1.2 * stroke} strokeLinejoin="round" />
        {PATHS.countries.map((f, fi) => <path key={fi} d={f.d} fill="none" stroke={BORDER} strokeWidth={1 * stroke} />)}
        <path d={PATHS.graticule} fill="none" stroke={GRID} strokeWidth={1 * stroke} />
      </g>
    ))}
  </>
);

// How far the camera may zoom, in map widths across the frame (1 = the whole world).
export const K_MIN = 1;
export const K_MAX = 6;

// The three sharp pictures, each twice the size of the last, with the zoom each one
// serves (from K_MIN up to `from` of the next) and `ref`, the zoom in the middle of
// that range it was drawn for.
export const LEVELS: ReadonlyArray<{ level: number; from: number; ref: number }> = [
  { level: 1, from: K_MIN, ref: Math.sqrt(K_MIN * Math.SQRT2) },
  { level: 2, from: Math.SQRT2, ref: Math.sqrt(Math.SQRT2 * 2 * Math.SQRT2) },
  { level: 4, from: 2 * Math.SQRT2, ref: Math.sqrt(2 * Math.SQRT2 * K_MAX) },
];

// The line weight would jump at the switch from one picture to the next, so around
// each switch the two are shown together, one fading into the other.
const FADE = 0.06;
export const worldsAt = (k: number): Array<{ level: number; mix: number }> => {
  let i = 0;
  for (let j = 0; j < LEVELS.length && k >= LEVELS[j].from; j++) i = j;
  const up = LEVELS[i + 1];
  if (!up) return [{ level: LEVELS[i].level, mix: 1 }];
  const lo = up.from / (1 + FADE), hi = up.from * (1 + FADE);
  if (k <= lo) return [{ level: LEVELS[i].level, mix: 1 }];
  const mix = clamp01((k - lo) / (hi - lo));
  return mix >= 1 ? [{ level: up.level, mix: 1 }] : [{ level: LEVELS[i].level, mix: 1 - mix }, { level: up.level, mix }];
};
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
