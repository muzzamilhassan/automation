// The simple explainer's building blocks (docs/superpowers/specs/2026-12-29-simple-explainer-template.md SE1): the owner-approved
// sample of 29 Dec 2026. Fonts: EB Garamond, Inter, JetBrains Mono (all SIL OFL).
import React from "react";
import { AbsoluteFill, Easing, cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from "remotion";
import base from "../word-icons.json";

const icons: Record<string, string[]> = { ...(base as Record<string, string[]>), user: ["M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0", "M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"],
  dice: ["M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z", "M8.5 8.5h.01", "M15.5 8.5h.01", "M12 12h.01", "M8.5 15.5h.01", "M15.5 15.5h.01"] };
export const C = { bg: "#F4F7FD", ink: "#182038", grey: "#6B768C", line: "#E1E6F0", blue: "#3A7CDC", blueD: "#2F67BE", blueL: "#DCE9FA", red: "#D34A4E", redL: "#FBE4E4", green: "#1E9C6B", greenL: "#DDF4E9" };
export type Tone = "base" | "blue" | "red" | "green";
export const T: Record<Tone, [string, string, string]> = { base: ["#FFFFFF", C.line, C.ink], blue: [C.blueL, C.blue, C.blueD], red: [C.redL, C.red, C.red], green: [C.greenL, C.green, C.green] };

// a font sometimes fails to load on a busy machine and would stop the whole video: six tries
const load = async (family: string, file: string, weight: string, style: string) => { for (let i = 1; ; i++) try { (document.fonts as any).add(await new FontFace(family, `url(${staticFile("fonts/" + file)}?try=${i})`, { weight, style }).load()); return; } catch (e) { if (i >= 6) throw e; await new Promise((r) => setTimeout(r, 250 * i)); } };
if (typeof document !== "undefined") {
  const h = delayRender("simple fonts");
  Promise.all([["Gar", "EBGaramond.ttf", "400 800", "normal"], ["Gar", "EBGaramond-Italic.ttf", "400 800", "italic"], ["Int", "Inter.ttf", "100 900", "normal"], ["JB", "jetbrains-mono.ttf", "100 800", "normal"]].map(([a, b, c, d]) => load(a, b, c, d))).then(() => continueRender(h)).catch(cancelRender);
}
export const useT = () => useCurrentFrame() / 30;
const out3 = Easing.out(Easing.cubic);
export const p = (t: number, from: number, dur = 0.45, ease: (n: number) => number = out3) => interpolate(t, [from, from + dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
export const pop = (t: number, from: number, dur = 0.45) => p(t, from, dur, Easing.out(Easing.back(1.7)));
export const lin = (x: number) => x;
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const box = (left: number, top: number, width?: number, height?: number): React.CSSProperties => ({ position: "absolute", left, top, width, height, boxSizing: "border-box" });
/** The biggest size at which the text stays inside w. */
export const fit = (text: string, w: number, max: number, per = 0.66) => Math.min(max, w / Math.max(1, String(text).length * per));

export const Mono: React.FC<{ s: number; c?: string; w?: number; ls?: number; style?: React.CSSProperties; children: React.ReactNode }> = ({ s, c = C.ink, w = 700, ls = 0.05, style, children }) => <div style={{ fontFamily: "JB", fontSize: s, fontWeight: w, color: c, letterSpacing: s * ls, lineHeight: 1.2, whiteSpace: "nowrap", ...style }}>{children}</div>;
export const Sans: React.FC<{ s: number; c?: string; w?: number; style?: React.CSSProperties; children: React.ReactNode }> = ({ s, c = C.ink, w = 700, style, children }) => <div style={{ fontFamily: "Int", fontSize: s, fontWeight: w, color: c, letterSpacing: -s * (w > 700 ? 0.035 : 0.012), lineHeight: 1.12, whiteSpace: "nowrap", ...style }}>{children}</div>;
export const Icon: React.FC<{ n: string; s: number; c?: string; w?: number; style?: React.CSSProperties }> = ({ n, s, c = C.ink, w = 1.8, style }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" style={{ display: "block", flex: "none", ...style }}>{(icons[n] || icons["circle-dashed"] || []).map((d, i) => <path key={i} d={d} />)}</svg>;
export const Grid: React.FC<{ t: number; children?: React.ReactNode }> = ({ t, children }) => <AbsoluteFill style={{ background: C.bg }}><AbsoluteFill style={{ backgroundImage: "linear-gradient(#DFE8F577 2px, transparent 2px), linear-gradient(90deg, #DFE8F577 2px, transparent 2px)", backgroundSize: "64px 64px", backgroundPosition: `${t * 4}px ${t * 3}px` }} />{children}</AbsoluteFill>;
/** "*words*" are blue, "!words!" red; in the serif they lean as well. */
export const rich = (s: string, sans = false) => s.split(/(\*[^*]+\*|![^!]+!)/).filter(Boolean).map((x, i) => (x.length > 2 && (x[0] === "*" || x[0] === "!") ? <span key={i} style={{ color: x[0] === "*" ? C.blueD : C.red, fontStyle: sans ? "normal" : "italic" }}>{x.slice(1, -1)}</span> : x));
export const Card: React.FC<{ x: number; y: number; w: number; h: number; k?: number; children?: React.ReactNode }> = ({ x, y, w, h, k = 1, children }) => <div style={{ ...box(x, y, w, h), background: "#fff", border: `2px solid ${C.line}`, borderRadius: 22, boxShadow: "0 14px 40px #2A4A8014", opacity: k }}>{children}</div>;
export const Slot: React.FC<{ x: number; y: number; w: number; h: number; o: number }> = ({ x, y, w, h, o }) => (o <= 0 ? null : <div style={{ ...box(x, y, w, h), border: "4px dashed #A9B9D3", background: "#FFFFFF80", borderRadius: 20, opacity: o }} />);
export const bounce = (t: number, hits: number[] = []) => { const h = hits.find((x) => t > x && t < x + 0.5); return h === undefined ? 0 : Math.sin(((t - h) / 0.5) * Math.PI); };
export const Node: React.FC<{ x: number; y: number; w: number; h: number; t: number; at: number; tone?: Tone; icon?: string; name?: string; sub?: string; subAt?: number; hits?: number[]; ns?: number; mark?: string; markAt?: number; big?: boolean }> = ({ x, y, w, h, t, at, tone = "base", icon, name = "", sub, subAt = 0, hits = [], ns = 36, mark, markAt = -1, big }) => {
  const k = p(t, at, 0.4); if (k <= 0) return null;
  const [f, l, c] = T[tone]; const b = bounce(t, [at, ...hits]); const NAME = name.toUpperCase(); const two = NAME.length > 12 && NAME.includes(" ");
  const cut = two ? NAME.split(" ").reduce((r, _, i, a) => (Math.abs(a.slice(0, i + 1).join(" ").length - NAME.length / 2) < Math.abs(a.slice(0, r).join(" ").length - NAME.length / 2) ? i + 1 : r), 1) : 0;
  const rows = two ? [NAME.split(" ").slice(0, cut).join(" "), NAME.split(" ").slice(cut).join(" ")].filter(Boolean) : [NAME];
  const size = Math.min(ns, ...rows.map((r) => fit(r, w - 36, ns, 0.655))); const mk = mark ? pop(t, markAt, 0.35) : 0; const room = h - rows.length * size * 1.2 - (sub ? size : 0) - 56;
  return <div style={{ ...box(x, y, w, h), background: f, border: `${tone === "base" ? 2 : 4}px solid ${l}`, borderRadius: 20, boxShadow: "0 8px 22px #2A4A8012", opacity: k, transform: `translateY(${(1 - k) * 26}px) scale(${1 + b * 0.05})`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10 }}>
    {icon && <Icon n={icon} s={Math.max(40, Math.min(room, w * 0.5, big ? 240 : 170))} c={tone === "base" ? C.ink : c} />}{NAME && <div style={{ textAlign: "center" }}>{rows.map((r) => <Mono key={r} s={size}>{r}</Mono>)}</div>}
    {sub && <Mono s={fit(sub, w - 30, size * 0.8, 0.655)} w={600} c={tone === "base" ? C.grey : c} style={{ opacity: p(t, subAt, 0.3) }}>{sub}</Mono>}
    {mk > 0 && <div style={{ position: "absolute", right: -22, top: -22, width: 50, height: 50, borderRadius: 29, background: l === C.line ? C.blue : l, display: "grid", placeItems: "center", transform: `scale(${mk})`, border: "4px solid #fff", boxSizing: "content-box" }}><Icon n={mark!} s={32} c="#fff" w={2.6} /></div>}</div>;
};
export const Pill: React.FC<{ x: number; y: number; t: number; at: number; tone?: Tone; s?: number; icon?: string | null; solid?: boolean; children: React.ReactNode }> = ({ x, y, t, at, tone = "blue", s = 30, icon, solid, children }) => { const k = pop(t, at, 0.35); if (k <= 0) return null; const [f, l, c] = T[tone]; return <div style={{ position: "absolute", left: x, top: y, transform: `translate(-50%,-50%) scale(${mix(0.6, 1, k)})`, opacity: Math.min(1, k * 2), background: solid ? l : f, border: `3px solid ${l}`, borderRadius: 99, padding: `${s * 0.32}px ${s * 0.8}px`, display: "flex", gap: s * 0.35, alignItems: "center" }}>{icon && <Icon n={icon} s={s * 1.15} c={solid ? "#fff" : c} w={2.2} />}<Mono s={s} c={solid ? "#fff" : c}>{children}</Mono></div>; };
/** A line that draws itself; slow arrows show the direction while something moves (never circles: owner, 29 Dec). */
export const Wire: React.FC<{ a: [number, number]; b: [number, number]; t: number; at: number; run: [number, number]; c?: string; back?: boolean }> = ({ a, b, t, at, run, c = C.blue, back }) => {
  const k = p(t, at, 0.5); if (k <= 0) return null;
  const live = t >= run[0] && t <= run[1]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.max(1, Math.round(L / 120)); const deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + (back ? 180 : 0);
  return <svg style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }} width={1} height={1}><line x1={a[0]} y1={a[1]} x2={mix(a[0], b[0], k)} y2={mix(a[1], b[1], k)} stroke={live ? c : "#CDD6E6"} strokeWidth={5} strokeLinecap="round" />
    {live ? Array.from({ length: n }, (_, i) => { let q = ((t * 85) / L + i / n) % 1; let o = Math.min(1, q * 6, (1 - q) * 6); if (back) q = 1 - q; if (q > k - 0.02 && k < 1) o = 0; return <path key={i} d="M-13 -18 L18 0 L-13 18 Z" fill={c} stroke="#fff" strokeWidth={4} strokeLinejoin="round" opacity={o} transform={`translate(${mix(a[0], b[0], q)} ${mix(a[1], b[1], q)}) rotate(${deg})`} />; }) : k >= 1 && <path d="M-13 -18 L18 0 L-13 18 Z" fill="#AEBBD1" stroke="#fff" strokeWidth={4} strokeLinejoin="round" transform={`translate(${mix(a[0], b[0], 0.5)} ${mix(a[1], b[1], 0.5)}) rotate(${deg})`} />}</svg>;
};
