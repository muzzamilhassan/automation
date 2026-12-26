// Slide posts (docs/superpowers/specs/2026-12-26-slide-posts.md SL4): one 1080x1350 picture per slide, three styles.
// Colours come in as data (lib/slides/looks.mjs). Fonts sit beside this file and are copied to the render's public folder.
import React, { useEffect, useState } from "react";
import { AbsoluteFill, Img, Still, continueRender, delayRender, registerRoot, staticFile } from "remotion";

type S = { kind: "cover" | "rule" | "end"; big: string; text: string; img: string; hl?: string };
type Pal = { dark: string; paper: string; ink: string; hiDark: string; hiPaper: string; line: string };
type P = { slides: S[]; only: number; look: "magazine" | "thread" | "mix"; label: string; pal: Pal };

const FONTS: [string, string, string][] = [["Montserrat", "montserrat-var", "normal"], ["Playfair", "playfair-display", "normal"], ["Playfair", "serif-i", "italic"], ["Anton", "anton", "normal"], ["Instrument", "instr-i", "italic"], ["DM Sans", "dmsans", "normal"]];
const SANS = "Montserrat, Arial, sans-serif", BODY = "'DM Sans', Arial, sans-serif", SERIF = "Playfair, Georgia, serif";
const POSTER: React.CSSProperties = { fontFamily: "Anton, Impact, sans-serif", fontWeight: 400, textTransform: "uppercase", lineHeight: 1.24, letterSpacing: 0 };
const ITALIC: React.CSSProperties = { fontFamily: "Instrument, Georgia, serif", fontStyle: "italic", fontWeight: 400, textTransform: "none", fontSize: "1.14em", lineHeight: 0.8, letterSpacing: "-0.01em" };
const WRAP: React.CSSProperties = { textWrap: "balance" as any };
// long headlines get smaller letters, so the words never push the photo or each other off the picture
const fit = (big: string, size: number) => size * (big.length > 27 ? 0.8 : big.length > 21 ? 0.9 : 1);

const Mark: React.FC<{ s: S; style: React.CSSProperties }> = ({ s, style }) => {
  const at = s.hl ? s.big.indexOf(s.hl) : -1;
  if (at < 0) return <>{s.big}</>;
  return <>{s.big.slice(0, at)}<span style={style}>{s.hl}</span>{s.big.slice(at + s.hl!.length)}</>;
};
const Pic: React.FC<{ s: S; style: React.CSSProperties }> = ({ s, style }) => (
  <div style={{ overflow: "hidden", ...style }}><Img src={staticFile(s.img)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 40%" }} /></div>
);
const Top: React.FC<{ p: P; ink: string; hi: string; font: string }> = ({ p, ink, hi, font }) => (
  <div style={{ position: "absolute", left: 84, right: 84, top: 70, display: "flex", alignItems: "center", justifyContent: "space-between", fontFamily: font, fontWeight: 700, fontSize: 32, color: ink }}>
    <span>{p.label}</span>
    <span style={{ display: "flex", gap: 10 }}>{p.slides.map((_, k) => <span key={k} style={{ width: k === p.only ? 38 : 14, height: 14, borderRadius: 7, background: k === p.only ? hi : ink, opacity: k === p.only ? 1 : 0.4 }} />)}</span>
  </div>
);

const Magazine: React.FC<{ s: S; i: number; p: P }> = ({ s, i, p }) => {
  const { pal } = p, rule = s.kind === "rule", bg = rule ? pal.paper : pal.dark, ink = rule ? pal.ink : pal.paper, hi = rule ? pal.hiPaper : pal.hiDark, y = 1262;
  // the thread leaves one slide and enters the next at the same height, so a swipe follows it
  const d = i % 2 ? `M0 ${y} C 220 ${y - 50}, 400 ${y + 50}, 600 ${y} S 900 ${y - 45}, 1080 ${y}` : `M0 ${y} C 300 ${y + 50}, 640 ${y + 50}, 640 ${y - 10} S 470 ${y - 60}, 500 ${y - 5} S 860 ${y + 45}, 1080 ${y}`;
  return (
    <AbsoluteFill style={{ background: bg, color: ink, overflow: "hidden" }}>
      <svg width={1080} height={1350} style={{ position: "absolute", left: 0, top: 0 }}><path d={d} fill="none" stroke={pal.line} strokeWidth={7} /></svg>
      <Pic s={s} style={{ position: "absolute", left: 84, right: 84, top: 140, height: 560, borderRadius: 14 }} />
      <div style={{ position: "absolute", left: 84, right: 100, top: 740, display: "flex", gap: 34, alignItems: "flex-start" }}>
        {rule ? <div style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, fontSize: 160, lineHeight: 0.86, color: hi, fontFeatureSettings: '"lnum"', minWidth: 105 }}>{i}</div> : null}
        <div style={{ flex: 1 }}>
          <div style={{ fontFamily: SERIF, fontFeatureSettings: '"lnum"', fontWeight: 800, fontSize: fit(s.big, rule ? 78 : 104), lineHeight: 1.04, letterSpacing: "-0.015em", ...WRAP }}><Mark s={s} style={{ fontStyle: "italic", color: hi }} /></div>
          <div style={{ fontFamily: SANS, marginTop: 24, fontWeight: 600, fontSize: 42, lineHeight: 1.32, ...WRAP }}>{s.text}</div>
        </div>
      </div>
      <Top p={p} ink={ink} hi={hi} font={SANS} />
    </AbsoluteFill>
  );
};

// a plain post card with the channel's own name; no likes, ticks or app logos, because those would be made up
const Thread: React.FC<{ s: S; i: number; p: P }> = ({ s, i, p }) => (
  <AbsoluteFill style={{ background: p.pal.dark, overflow: "hidden", fontFamily: BODY }}>
    <div style={{ position: "absolute", left: 60, right: 60, top: 70, bottom: 70, background: "#fff", color: "#101413", borderRadius: 48, padding: "52px 52px 52px 44px", display: "flex", gap: 30 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ width: 104, height: 104, borderRadius: 52, background: p.pal.dark, color: p.pal.hiDark, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: 46 }}>{p.label.replace(/^the /i, "")[0]}</div>
        <div style={{ flex: 1, width: 6, borderRadius: 3, background: "#D9DEDB", marginTop: 20 }} />
      </div>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 36, height: 60, alignItems: "center" }}><b>{p.label}</b><span style={{ color: "#66706B", fontWeight: 600 }}>{i + 1}/{p.slides.length}</span></div>
        <div style={{ marginTop: 18, ...WRAP, ...POSTER, fontSize: fit(s.big, s.kind === "rule" ? 97 : 118) }}>{s.kind === "rule" ? i + ". " : ""}<Mark s={s} style={{ ...ITALIC, color: p.pal.hiPaper }} /></div>
        <div style={{ fontWeight: 500, fontSize: 44, lineHeight: 1.35, marginTop: 22, ...WRAP }}>{s.text}</div>
        <Pic s={s} style={{ flex: 1, minHeight: 0, borderRadius: 30, marginTop: 34 }} />
      </div>
    </div>
  </AbsoluteFill>
);

const Mix: React.FC<{ s: S; i: number; p: P }> = ({ s, i, p }) => {
  const { pal } = p, dark = i % 2 === 0, ink = dark ? "#FFFFFF" : pal.ink, hi = dark ? pal.hiDark : pal.hiPaper, rule = s.kind === "rule";
  return (
    <AbsoluteFill style={{ background: dark ? pal.dark : pal.paper, color: ink, fontFamily: BODY, overflow: "hidden" }}>
      <Pic s={s} style={{ position: "absolute", left: 84, right: 84, top: 150, height: 620, borderRadius: 44 }} />
      {rule ? <div style={{ position: "absolute", left: 120, top: 714, display: "flex", alignItems: "center", justifyContent: "center", width: 112, height: 112, borderRadius: 30, background: hi, color: dark ? pal.ink : "#FFFFFF", fontWeight: 900, fontSize: 64 }}>{i}</div> : null}
      <div style={{ position: "absolute", left: 84, right: 110, top: rule ? 850 : 822 }}>
        <div style={{ ...WRAP, ...POSTER, fontSize: fit(s.big, 118) }}><Mark s={s} style={{ ...ITALIC, color: hi }} /></div>
        <div style={{ marginTop: 24, fontWeight: 600, fontSize: 46, lineHeight: 1.28, ...WRAP }}>{s.text}</div>
      </div>
      <Top p={p} ink={ink} hi={hi} font={BODY} />
    </AbsoluteFill>
  );
};

const Card: React.FC<P> = (p) => {
  const [h] = useState(() => delayRender("fonts"));
  useEffect(() => { Promise.all(FONTS.map(([n, f, style]) => new FontFace(n, `url(${staticFile("fonts/" + f + ".ttf")})`, { weight: "100 900", style }).load().then((l) => document.fonts.add(l)))).then(() => continueRender(h)); }, []);
  const s = p.slides[p.only];
  if (!s) return null;
  const Look = p.look === "thread" ? Thread : p.look === "mix" ? Mix : Magazine;
  return <Look s={s} i={p.only} p={p} />;
};
const D: P = { slides: [], only: 0, look: "magazine", label: "", pal: { dark: "#16202B", paper: "#F5F2EA", ink: "#141A20", hiDark: "#F2C14E", hiPaper: "#9A4A12", line: "#8FA3B5" } };
registerRoot(() => <Still id="SlideCard" component={Card as any} width={1080} height={1350} defaultProps={D} />);
