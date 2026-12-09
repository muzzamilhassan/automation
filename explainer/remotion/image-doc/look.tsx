import React from "react";
import { AbsoluteFill, continueRender, delayRender, Easing, staticFile } from "remotion";

// THE IMAGE DOC LOOK — the shared primitives (2026-12-08).
//
// These are the same values the Living Map used (ink, the three families, the
// easing helpers, the vignette), copied here rather than imported, on purpose:
// this template has NO MAP, so nothing in its renderer may reach into
// remotion/map (which pulls in d3-geo, topojson and the baked world pictures).
// One file, no map, no gazetteer, no geo.

export const INK = "#F3EFE6";
export const SERIF = "Playfair Display, Georgia, serif";
export const MONO = "JetBrains Mono, monospace";
export const SANS = "Inter, sans-serif";
export const SEA = "#0A1622";

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const easeInOut = Easing.inOut(Easing.cubic);
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

const easeOut = Easing.out(Easing.cubic);
export const prog = (ms: number, t: number, dur: number, ease = easeOut) => ease(clamp01((ms - t) / dur));

/** "#rrggbb" + alpha → rgba() */
export const rgba = (hex: string, a: number) => {
  const h = String(hex || "").replace("#", "");
  const n = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const r = parseInt(n.slice(0, 2), 16) || 0;
  const g = parseInt(n.slice(2, 4), 16) || 0;
  const b = parseInt(n.slice(4, 6), 16) || 0;
  return `rgba(${r},${g},${b},${a})`;
};

/** The three fonts, loaded once per render tab before the first frame. */
export const useFonts = () => {
  const [h] = React.useState(() => delayRender("image-doc fonts"));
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

export const Vignette: React.FC = () => (
  <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
    <defs>
      <radialGradient id="vig-image-doc" cx="50%" cy="50%" r="76%">
        <stop offset="48%" stopColor="rgba(0,0,0,0)" />
        <stop offset="100%" stopColor="rgba(0,0,0,0.58)" />
      </radialGradient>
    </defs>
    <rect width={1920} height={1080} fill="url(#vig-image-doc)" />
  </svg>
);

/** "*accent*" words drawn in the accent colour, arriving one after another. */
export const twoTone = (text: string, accent: string, style: React.CSSProperties, appear: (i: number) => number, base = INK) =>
  String(text || "").split(/\s+/).map((w, i) => {
    const hot = /^\*|\*$/.test(w) || /^\*.*\*[.,!?]?$/.test(w);
    const p = appear(i);
    return (
      <React.Fragment key={i}>
        <span style={{ ...style, color: hot ? accent : base, opacity: p, transform: `translateY(${(1 - p) * 20}px)`, display: "inline-block", marginRight: "0.26em" }}>
          {w.replace(/\*/g, "")}
        </span>
      </React.Fragment>
    );
  });

/** A fine film grain, shifted every frame: the frame is never perfectly still. */
const GRAIN = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)' opacity='0.55'/></svg>")`;

export const Film: React.FC<{ frame: number; strength?: number }> = ({ frame, strength = 0.055 }) => (
  <AbsoluteFill
    style={{
      pointerEvents: "none",
      backgroundImage: GRAIN,
      backgroundRepeat: "repeat",
      opacity: strength,
      mixBlendMode: "overlay",
      transform: `translate(${(frame * 13) % 180}px, ${(frame * 7) % 180}px)`,
    }}
  />
);
