// Shared by the wide cards (index.tsx, the long video) and the tall ones (tall.tsx, the Shorts).
import React, { useEffect } from "react";
import { Easing, continueRender, delayRender, getInputProps, interpolate, staticFile, useCurrentFrame } from "remotion";
export const FPS = 30, WHITE = "#FFFFFF", RED = "#F0424A", GREY = "#9A9C9B";
export const LIME = (getInputProps() as any).accent || "#D8F92F";
export const CL = { extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const };
export const out = Easing.out(Easing.cubic), io = Easing.inOut(Easing.cubic);
export const go = (t: number, a: number, d = 0.5, e = out) => interpolate(t, [a, a + d], [0, 1], { ...CL, easing: e });
export const useT = () => useCurrentFrame() / FPS;
export const col = (c?: string) => (c === "lime" ? LIME : c === "red" ? RED : c === "grey" ? GREY : WHITE);
export const F = "Montserrat, Arial, sans-serif";
/** The largest size (up to max) at which the longest text fits the width. */
export const fit = (texts: string[], width: number, max: number, em = 0.62) => Math.floor(Math.min(max, width / (em * Math.max(1, ...texts.map((x) => String(x).length)))));
/** Counts up to the amount exactly as the sentence writes it ("$1,234", "$8 million", "22%"). */
export const count = (text: string, p: number) => {
  if (p >= 1) return text;
  const m = String(text).match(/\d[\d,]*(?:\.\d+)?/);
  if (!m) return text;
  const dec = (m[0].split(".")[1] || "").length, n = Number(m[0].replace(/,/g, "")) * p;
  const s = m[0].includes(",") ? n.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }) : n.toFixed(dec);
  return text.slice(0, m.index) + s + text.slice((m.index || 0) + m[0].length);
};
export const Row: React.FC<any> = ({ at, children, style }) => { const p = go(useT(), at, 0.55); return <div style={{ opacity: p, transform: `translateY(${(1 - p) * 14}px)`, ...style }}>{children}</div>; };
export const Fonts: React.FC<any> = ({ children }) => {
  const [h] = React.useState(() => delayRender("font"));
  useEffect(() => { new FontFace("Montserrat", `url(${staticFile("fonts/montserrat-var.ttf")})`, { weight: "100 900" }).load().then((f) => (document.fonts as any).add(f)).finally(() => continueRender(h)); }, [h]);
  return children;
};
