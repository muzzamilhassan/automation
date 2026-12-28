// The quiet documentary's charcoal cards, film labels and thumbnail (docs/superpowers/specs/2026-12-28-quiet-documentary-template.md).
// One card per render: explainer/quiet-render.mjs makes the pieces, lib/quiet-render.mjs joins them with the film.
import React, { useEffect } from "react";
import { AbsoluteFill, Composition, Easing, Img, Still, continueRender, delayRender, getInputProps, interpolate, registerRoot, staticFile, useCurrentFrame } from "remotion";
const FPS = 30, WHITE = "#FFFFFF", RED = "#F0424A", GREY = "#9A9C9B";
const LIME = (getInputProps() as any).accent || "#D8F92F";
const CL = { extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const };
const out = Easing.out(Easing.cubic), io = Easing.inOut(Easing.cubic);
const go = (t: number, a: number, d = 0.5, e = out) => interpolate(t, [a, a + d], [0, 1], { ...CL, easing: e });
const useT = () => useCurrentFrame() / FPS;
const col = (c?: string) => (c === "lime" ? LIME : c === "red" ? RED : c === "grey" ? GREY : WHITE);
const F = "Montserrat, Arial, sans-serif";
/** The largest size (up to max) at which the longest text fits the width. */
const fit = (texts: string[], width: number, max: number, em = 0.62) => Math.floor(Math.min(max, width / (em * Math.max(1, ...texts.map((x) => String(x).length)))));
/** Counts up to the amount exactly as the sentence writes it ("$1,234", "$8 million", "22%"). */
const count = (text: string, p: number) => {
  if (p >= 1) return text;
  const m = String(text).match(/\d[\d,]*(?:\.\d+)?/);
  if (!m) return text;
  const dec = (m[0].split(".")[1] || "").length, n = Number(m[0].replace(/,/g, "")) * p;
  const s = m[0].includes(",") ? n.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }) : n.toFixed(dec);
  return text.slice(0, m.index) + s + text.slice((m.index || 0) + m[0].length);
};

const Bg: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const t = useT();
  return <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 46%, #313433 0%, #252827 48%, #161817 100%)" }}><AbsoluteFill style={{ transform: `scale(${1 + 0.004 * t})`, fontFamily: F, color: WHITE }}>{children}</AbsoluteFill></AbsoluteFill>;
};
const Mid: React.FC<any> = ({ children, style }) => <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", textAlign: "center", ...style }}>{children}</AbsoluteFill>;
const Row: React.FC<any> = ({ at, children, style }) => { const p = go(useT(), at, 0.55); return <div style={{ opacity: p, transform: `translateY(${(1 - p) * 14}px)`, ...style }}>{children}</div>; };

const Lines: React.FC<any> = ({ rows, c }) => { const size = fit(rows.map((r: any) => r.text), 1560, 82); return <Bg><Mid style={{ fontWeight: 600, fontSize: size, lineHeight: 1.42 }}>{rows.map((r: any, i: number) => <Row key={i} at={r.at} style={{ color: i === rows.length - 1 && rows.length > 1 ? col(c || "lime") : WHITE }}>{r.text}</Row>)}</Mid></Bg>; };
const Big: React.FC<any> = ({ small, below, num, c, t: at }) => { const t = useT(), p = go(t, at, 0.6); return <Bg><Mid>{small && <div style={{ fontWeight: 600, fontSize: fit([small], 1500, 50), opacity: go(t, 0.1) }}>{small}</div>}<div style={{ fontWeight: 800, fontSize: fit([num], 1560, 176, 0.66), letterSpacing: -4, lineHeight: 1.24, color: col(c), opacity: p, transform: `scale(${0.96 + 0.04 * p})`, fontVariantNumeric: "tabular-nums" }}>{count(num, go(t, at, 0.9, io))}</div>{below && <div style={{ fontWeight: 600, fontSize: fit([below], 1500, 50), opacity: go(t, at + 0.5) }}>{below}</div>}</Mid></Bg>; };
const Chapter: React.FC<any> = ({ no, text }) => { const t = useT(); return <Bg><div style={{ position: "absolute", left: 236, top: 0, bottom: 0, width: 1450, display: "flex", flexDirection: "column", justifyContent: "center" }}><div style={{ fontWeight: 800, fontSize: 200, lineHeight: 1, color: LIME, opacity: go(t, 0.1) }}>{no}</div><div style={{ fontWeight: 600, fontSize: String(text).length > 30 ? 72 : 88, lineHeight: 1.18, marginTop: 34, opacity: go(t, 0.3) }}>{text}</div><div style={{ height: 6, marginTop: 34, background: LIME, width: 430 * go(t, 0.5, 0.9, io) }} /></div></Bg>; };
const Name: React.FC<any> = ({ name, t: at }) => { const t = useT(); return <Bg><div style={{ position: "absolute", left: 210, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center" }}><div style={{ height: 8, background: LIME, width: 180 * go(t, at, 0.7, io), marginBottom: 40 }} /><Row at={at} style={{ fontWeight: 800, fontSize: fit([name], 1500, 150), letterSpacing: -3, lineHeight: 1.1 }}>{name}</Row></div></Bg>; };
const Bars: React.FC<any> = ({ rows }) => { const t = useT(), max = Math.max(...rows.map((r: any) => r.v)); return <Bg>{rows.map((r: any, i: number) => { const g = go(t, r.at, 0.9, io); return <div key={i} style={{ position: "absolute", left: 210, top: 300 + i * 260, opacity: go(t, r.at, 0.35) }}><div style={{ fontWeight: 600, fontSize: 46, marginBottom: 20 }}>{r.label}</div><div style={{ display: "flex", alignItems: "center" }}><div style={{ height: 92, width: Math.max(10, (1000 * r.v) / max) * g, background: i === rows.length - 1 ? LIME : WHITE }} /><div style={{ marginLeft: 30, color: i === rows.length - 1 ? LIME : WHITE, fontWeight: 800, fontSize: fit([r.text], 480, 82, 0.66), whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{count(r.text, g)}</div></div></div>; })}</Bg>; };
const Rise: React.FC<any> = ({ a, b, t1, t2 }) => { const t = useT(), up = b.n > a.n, x1 = 330, x2 = 1480, y1 = up ? 760 : 400, y2 = up ? 400 : 760, g = go(t, t2 - 0.5, 1.1, io), x = x1 + (x2 - x1) * g, y = y1 + (y2 - y1) * g;
  return <Bg><svg width={1920} height={1080} style={{ fontFamily: F }}><path d={`M${x1 - 90} 860H${x2 + 110}`} stroke={GREY} strokeWidth={3} opacity={go(t, 0.05)} /><path d={`M${x1} ${y1}L${x} ${y}`} stroke={LIME} strokeWidth={10} strokeLinecap="round" /><circle cx={x1} cy={y1} r={15} fill={WHITE} opacity={go(t, t1)} /><circle cx={x} cy={y} r={16} fill={LIME} opacity={g > 0 ? 1 : 0} /><text x={x1} y={y1 - 50} fill={WHITE} fontSize={76} fontWeight={800} textAnchor="middle" opacity={go(t, t1)}>{a.text}</text><text x={x2} y={y2 - 56} fill={LIME} fontSize={104} fontWeight={800} textAnchor="middle" opacity={go(t, t2 + 0.2)}>{b.text}</text></svg></Bg>; };
const Dots: React.FC<any> = ({ n, text, c, t: at }) => { const t = useT(); return <Bg><div style={{ position: "absolute", left: 240, top: 190, width: 700, display: "grid", gridTemplateColumns: "repeat(10, 1fr)", gap: 22 }}>{Array.from({ length: 100 }, (_, i) => { const on = i < n ? go(t, at + (i / Math.max(1, n)) * 0.9, 0.3) : 0; return <div key={i} style={{ position: "relative", height: 48, width: 48, borderRadius: 24, background: "#4A4D4C", opacity: go(t, 0.05 + (i % 10) * 0.02) }}><div style={{ position: "absolute", inset: 0, borderRadius: 24, background: col(c), opacity: on }} /></div>; })}</div><Row at={at} style={{ position: "absolute", left: 1080, top: 420, fontWeight: 800, fontSize: 120, letterSpacing: -3, color: col(c) }}>{text}</Row></Bg>; };
const List: React.FC<any> = ({ rows }) => { const t = useT(); return <Bg><div style={{ position: "absolute", left: 236, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: 44 }}>{rows.map((r: any, i: number) => <Row key={i} at={r.at} style={{ display: "flex", alignItems: "center", fontWeight: 600, fontSize: 76 }}><div style={{ width: 10, height: 74 * go(t, r.at, 0.5, io), background: LIME, marginRight: 40 }} />{r.text}</Row>)}</div></Bg>; };
const Quote: React.FC<any> = ({ text, t: at }) => <Bg><Mid style={{ padding: "0 220px" }}><Row at={0.05} style={{ color: LIME, fontWeight: 800, fontSize: 190, lineHeight: 0.6, height: 90 }}>“</Row><Row at={at} style={{ fontWeight: 600, fontSize: String(text).length > 70 ? 62 : 76, lineHeight: 1.4 }}>{text}</Row></Mid></Bg>;
/** Over film (transparent): a place or a year, bottom left; the channel's name at the end, centred. */
const Label: React.FC<any> = ({ label, center }) => <AbsoluteFill><AbsoluteFill style={{ background: center ? "rgba(0,0,0,.34)" : "linear-gradient(0deg, rgba(0,0,0,.72) 0%, rgba(0,0,0,0) 46%)" }} /><div style={{ position: "absolute", ...(center ? { left: 0, right: 0, top: 480, textAlign: "center" as const } : { left: 132, bottom: 118 }), fontFamily: F, color: WHITE, fontWeight: 700, fontSize: fit([label], 1560, 84), letterSpacing: -1, lineHeight: 1.1 }}>{label}</div></AbsoluteFill>;
const KIND: any = { lines: Lines, big: Big, chapter: Chapter, name: Name, bars: Bars, rise: Rise, dots: Dots, list: List, quote: Quote, film: Label, end: Label };

const Fonts: React.FC<any> = ({ children }) => {
  const [h] = React.useState(() => delayRender("font"));
  useEffect(() => { new FontFace("Montserrat", `url(${staticFile("fonts/montserrat-var.ttf")})`, { weight: "100 900" }).load().then((f) => (document.fonts as any).add(f)).finally(() => continueRender(h)); }, [h]);
  return children;
};
const Card: React.FC<any> = ({ s }) => { const C = KIND[s.kind]; return <Fonts><C {...s} /></Fonts>; };
const Thumb: React.FC<any> = ({ img, rows }) => <Fonts><AbsoluteFill style={{ background: "#0E0F0F" }}>{img && <Img src={img} style={{ position: "absolute", left: 330, top: 0, width: 950, height: 720, objectFit: "cover", filter: "saturate(.5) contrast(1.1) brightness(.92)" }} />}<AbsoluteFill style={{ background: "linear-gradient(90deg, rgb(14,15,15) 0%, rgb(14,15,15) 27%, rgba(14,15,15,.74) 44%, rgba(14,15,15,0) 74%)" }} /><div style={{ position: "absolute", left: 60, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center", fontFamily: F, fontWeight: 900, lineHeight: 1.08, letterSpacing: -2, textShadow: "0 3px 22px rgba(0,0,0,.55)" }}>{(rows || []).map((r: any, i: number) => <div key={i} style={{ fontSize: r.size, color: col(r.c), whiteSpace: "nowrap" }}>{r.text}</div>)}</div></AbsoluteFill></Fonts>;
registerRoot(() => <><Composition id="QuietCard" component={Card} width={1920} height={1080} fps={FPS} durationInFrames={30} defaultProps={{ s: { kind: "lines", rows: [], frames: 30 } as any }} calculateMetadata={({ props }: any) => ({ durationInFrames: Math.max(1, props.s.frames || 1) })} /><Still id="QuietThumb" component={Thumb} width={1280} height={720} defaultProps={{ img: "", rows: [] as any[] }} /></>);
