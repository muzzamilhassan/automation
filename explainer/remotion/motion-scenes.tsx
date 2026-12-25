// Three animated scenes for the editorial deck, drawn with GSAP: money spreading out (fanout), a route that bends
// around someone (bypass), a line that dips and rises (trend). Spec: docs/superpowers/specs/2026-12-25-gsap-motion-scenes.md.
// cxb-deck.tsx draws the headline and passes its page palette as `skin`, so nothing here knows a palette or a channel.
//
// GSAP never plays: each scene builds ONE paused timeline and moves it to the time of the frame being drawn, so a
// frame looks the same whichever browser tab renders it, and in any order (G9).
import React, { useLayoutEffect, useRef } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { gsap } from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { MorphSVGPlugin } from "gsap/MorphSVGPlugin";
import { onColour } from "./on-colour.mjs";
import { bypassTimes, fanoutTimes, trendTimes, wrapFit } from "./motion-times.mjs";

gsap.registerPlugin(DrawSVGPlugin, MotionPathPlugin, MorphSVGPlugin);

export type Skin = {
  BG: string; PAPER: string; INK: string; SLATE: string; LINE: string; LABEL: string; GHOST: number; DISPLAY: string; MONO: string; RADIUS: number;
  accent: string; c: (name?: string) => string; toneOf: (colour: string) => string; icons: Record<string, React.ReactNode>;
};
type SceneProps = { s: any; skin: Skin };
const SkinCtx = React.createContext<Skin>(null as any);
const useSkin = () => React.useContext(SkinCtx);

// ------------------------------------------------------------------ the stage

type Build = (tl: gsap.core.Timeline, q: (sel: string) => any[], end: number) => void;
/** One paused timeline, moved to the frame's own time. `end` = the scene's length in seconds. */
const Stage: React.FC<{ skin: Skin; build: Build; children: React.ReactNode }> = ({ skin, build, children }) => {
  const ref = useRef<SVGSVGElement>(null);
  const tl = useRef<gsap.core.Timeline | null>(null);
  const { fps, durationInFrames } = useVideoConfig(); // inside a Sequence: this scene's own length
  const t = useCurrentFrame() / fps;
  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      tl.current = gsap.timeline({ paused: true });
      build(tl.current, gsap.utils.selector(ref), durationInFrames / fps);
    }, ref as any);
    return () => ctx.revert();
  }, []);
  useLayoutEffect(() => { tl.current?.seek(t, true); });
  return (
    <SkinCtx.Provider value={skin}>
      <svg ref={ref} width={1920} height={1080} viewBox="0 0 1920 1080" style={{ position: "absolute", inset: 0 }}>{children}</svg>
    </SkinCtx.Provider>
  );
};

/** Ghost from the cut, solid on its word — the deck's only entrance for cards. */
const solid = (tl: gsap.core.Timeline, el: any, at: number, ghost: number) => {
  tl.fromTo(el, { opacity: 0 }, { opacity: ghost, duration: 0.3, ease: "none", immediateRender: true }, 0.1);
  tl.to(el, { opacity: 1, duration: 0.45, ease: "power2.out" }, Math.max(at, 0.41));
};
const pop = (tl: gsap.core.Timeline, el: any, at: number) => tl.fromTo(el, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out", immediateRender: true }, at);
const draw = (tl: gsap.core.Timeline, el: any, at: number, duration: number, ease = "power1.inOut") => tl.fromTo(el, { drawSVG: "0%" }, { drawSVG: "100%", duration, ease, immediateRender: true }, at);
/** Tokens leave one after another and keep travelling until the scene is cut. */
const stream = (tl: gsap.core.Timeline, els: any[], path: any, at: number, dur: number, end: number, ease = "power1.inOut") => {
  els.forEach((el, i) => {
    const s = at + (i * dur) / els.length;
    if (s >= end) return;
    tl.set(el, { opacity: 1 }, s);
    tl.fromTo(el, { immediateRender: false }, { motionPath: { path }, duration: dur, ease, repeat: Math.ceil((end - s) / dur), immediateRender: false }, s);
  });
};

// ------------------------------------------------------------------ the pieces

const IconG: React.FC<{ name?: string; x: number; y: number; size: number; color: string }> = ({ name, x, y, size, color }) => {
  const { icons } = useSkin();
  return <g transform={`translate(${x - size / 2} ${y - size / 2}) scale(${size / 24})`} fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">{icons[name || "box"] || icons.box}</g>;
};
const TileG: React.FC<{ icon?: string; x: number; y: number; size: number; colour: string }> = ({ icon, x, y, size, colour }) => (
  <g><rect x={x - size / 2} y={y - size / 2} width={size} height={size} rx={size * 0.28} fill={colour} /><IconG name={icon} x={x} y={y} size={size * 0.5} color={onColour(colour)} /></g>
);
/** The deck's card: paper, 3 px slate border, solid offset shadow in the entity's colour. */
const Box: React.FC<{ x: number; y: number; w: number; h: number; colour: string }> = ({ x, y, w, h, colour }) => {
  const { PAPER, SLATE, RADIUS, toneOf } = useSkin();
  return <g><rect x={x + 12} y={y + 12} width={w} height={h} rx={RADIUS} fill={toneOf(colour)} /><rect x={x + 1.5} y={y + 1.5} width={w - 3} height={h - 3} rx={Math.max(0, RADIUS - 1)} fill={PAPER} stroke={SLATE} strokeWidth={3} /></g>;
};
/** The page colour under a card that starts faint, so a route never shows through it. */
const Plate: React.FC<{ x: number; y: number; w: number; h: number }> = ({ x, y, w, h }) => {
  const { BG, RADIUS } = useSkin();
  return <rect x={x} y={y} width={w} height={h} rx={RADIUS} fill={BG} />;
};
/** A label centred on y, on up to `lines` lines, sized to stay inside `w`. */
const Label: React.FC<{ x: number; y: number; w: number; text: string; base: number; lines?: number; anchor?: "start" | "middle"; fill?: string }> = ({ x, y, w, text, base, lines = 2, anchor = "middle", fill }) => {
  const { INK, DISPLAY } = useSkin();
  const f = wrapFit(text, w, base, lines);
  const lh = f.size * 1.18;
  return (
    <text fontFamily={DISPLAY} fontWeight={800} fontSize={f.size} fill={fill || INK} textAnchor={anchor}>
      {f.lines.map((l: string, i: number) => <tspan key={i} x={x} y={y + f.size * 0.35 + (i - (f.lines.length - 1) / 2) * lh}>{l}</tspan>)}
    </text>
  );
};
const Tag: React.FC<{ x: number; y: number; anchor?: "start" | "middle" | "end"; size?: number; children: React.ReactNode }> = ({ x, y, anchor = "middle", size = 22, children }) => {
  const { LABEL, MONO } = useSkin();
  return <text x={x} y={y} fontFamily={MONO} fontWeight={700} fontSize={size} letterSpacing={2} fill={LABEL} textAnchor={anchor} style={{ textTransform: "uppercase" }}>{children}</text>;
};
const Tokens: React.FC<{ cls: string; n: number; colour: string; icon?: string; r?: number }> = ({ cls, n, colour, icon, r = 24 }) => {
  const { BG } = useSkin();
  return (
    <>{Array.from({ length: n }, (_, i) => (
      <g key={i} className={cls} opacity={0}><circle r={r} fill={colour} stroke={BG} strokeWidth={4} />{icon ? <IconG name={icon} x={0} y={0} size={r * 1.25} color={onColour(colour)} /> : null}</g>
    ))}</>
  );
};
const PillG: React.FC<{ cls: string; x: number; y: number; max: number; colour: string; text: string }> = ({ cls, x, y, max, colour, text }) => {
  const f = wrapFit(text, max - 56, 28, 1);
  const w = Math.min(max, Math.max(150, text.length * f.size * 0.66 + 56));
  return <g className={cls} opacity={0}><rect x={x - w / 2} y={y - 32} width={w} height={64} rx={32} fill={colour} /><Label x={x} y={y} w={w - 56} text={text} base={28} lines={1} fill={onColour(colour)} /></g>;
};
/** An upright card: tile over label. */
const Upright: React.FC<{ x: number; y: number; w: number; h: number; item: any; colour: string }> = ({ x, y, w, h, item, colour }) => (
  <g><Box x={x} y={y} w={w} h={h} colour={colour} /><TileG icon={item?.icon} x={x + w / 2} y={y + h * 0.39} size={112} colour={colour} /><Label x={x + w / 2} y={y + h * 0.79} w={w - 56} text={item?.text} base={38} /></g>
);
const route = (d: string, colour: string, cls: string) => <path className={cls} d={d} fill="none" stroke={colour} strokeOpacity={0.4} strokeWidth={8} strokeLinecap="round" />;

// ------------------------------------------------------------------ fanout: one place, several destinations

const RING = "M342 485 A120 120 0 1 1 341.9 485 Z";
export const FanoutBody: React.FC<SceneProps> = ({ s, skin }) => {
  const targets: any[] = (s.targets || []).slice(0, 4);
  const n = Math.max(1, targets.length);
  const x = fanoutTimes(s.words, { ...s, targets });
  const H = n >= 4 ? 130 : n === 3 ? 160 : 190, gap = n >= 4 ? 36 : n === 3 ? 55 : 80;
  const top = 635 - (n * H + (n - 1) * gap) / 2;
  const ys = targets.map((_, i) => top + i * (H + gap));
  const colour = skin.c(s.origin?.colour || "violet");
  const cols = targets.map((g) => skin.c(g.colour || "green"));
  const icon = s.carries || "coin";
  return (
    <Stage skin={skin} build={(tl, q, end) => {
      const first = Math.min(...x.leave);
      solid(tl, q(".origin"), x.origin, skin.GHOST);
      // inside, the tokens only go round and round, until the first one leaves
      stream(tl, q(".in"), q(".ring")[0], 0.45, 1.9, Math.max(0.5, first), "none");
      tl.to(q(".in"), { opacity: 0, duration: 0.25 }, Math.max(0.75, first + 0.1));
      targets.forEach((_, i) => {
        draw(tl, q(".way")[i], x.leave[i], 0.7, "power2.inOut");
        stream(tl, q(`.t${i}`), q(".way")[i], x.leave[i] + 0.15, 1.35, end);
        solid(tl, q(".out")[i], x.targets[i], skin.GHOST);
      });
    }}>
      {ys.map((y, i) => <React.Fragment key={i}>{route(`M400 610 C800 610 800 ${y + H / 2} 1230 ${y + H / 2}`, cols[i], "way")}</React.Fragment>)}
      {ys.map((_, i) => <Tokens key={i} cls={`t${i}`} n={3} colour={cols[i]} icon={icon} />)}
      <Plate x={112} y={410} w={460} h={450} />
      <g className="origin">
        <Box x={112} y={410} w={460} h={450} colour={colour} />
        <path className="ring" d={RING} fill="none" stroke={skin.LINE} strokeWidth={6} />
        <TileG icon={s.origin?.icon} x={342} y={605} size={110} colour={colour} />
        <Label x={342} y={798} w={404} text={s.origin?.text} base={38} />
        {s.origin?.tag ? <Tag x={342} y={388}>{s.origin.tag}</Tag> : null}
      </g>
      <Tokens cls="in" n={4} colour={colour} icon={icon} r={22} />
      {targets.map((g, i) => (
        <g key={i}>
          <Plate x={1200} y={ys[i]} w={590} h={H} />
          <g className="out"><Box x={1200} y={ys[i]} w={590} h={H} colour={cols[i]} /><TileG icon={g.icon} x={1280} y={ys[i] + H / 2} size={88} colour={cols[i]} /><Label x={1350} y={ys[i] + H / 2} w={410} text={g.text} base={36} anchor="start" /></g>
        </g>
      ))}
    </Stage>
  );
};

// ------------------------------------------------------------------ bypass: a route that bends around someone

const STRAIGHT = "M302 655 C500 655 640 655 760 655 S900 655 960 655";
const ARC = "M302 655 C420 335 700 295 960 295 S1490 335 1608 655";
const BACK = "M1608 700 C1490 985 1200 990 960 990 S420 985 302 700";
export const BypassBody: React.FC<SceneProps> = ({ s, skin }) => {
  const x: any = bypassTimes(s.words, s);
  const o = skin.c(s.origin?.colour || "green"), k = skin.c(s.skipped?.colour || "ink"), g = skin.c(s.target?.colour || "blue");
  const icon = s.carries || "coin";
  return (
    <Stage skin={skin} build={(tl, q, end) => {
      solid(tl, q(".o"), x.origin, skin.GHOST);
      solid(tl, q(".k"), x.skipped, skin.GHOST);
      solid(tl, q(".g"), x.target, skin.GHOST);
      draw(tl, q(".flow"), x.draw, x.drawDur);
      tl.to(q(".flow"), { morphSVG: { shape: ARC, shapeIndex: 0 }, duration: 0.9, ease: "power3.inOut" }, x.bend);
      stream(tl, q(".over"), q(".arc")[0], x.flow, 2.2, end);
      tl.to(q(".fade"), { opacity: Math.max(0.4, skin.GHOST), y: 22, duration: 0.7, ease: "power2.inOut" }, x.dim);
      if (x.note !== undefined) pop(tl, q(".note"), x.note);
      if (x.back !== undefined) {
        draw(tl, q(".back"), x.back, 1, "power2.inOut");
        stream(tl, q(".ret"), q(".back")[0], x.back + 0.7, 2.2, end);
        pop(tl, q(".loop"), x.back + 0.3);
      }
    }}>
      <path className="arc" d={ARC} fill="none" stroke="none" />
      {route(STRAIGHT, o, "flow")}
      {s.back ? route(BACK, g, "back") : null}
      <Tokens cls="over" n={4} colour={o} icon={icon} />
      {s.back ? <Tokens cls="ret" n={3} colour={g} icon={icon} /> : null}
      <Plate x={112} y={500} w={380} h={310} /><g className="o"><Upright x={112} y={500} w={380} h={310} item={s.origin} colour={o} /></g>
      <g className="fade"><Plate x={770} y={500} w={380} h={310} /><g className="k"><Upright x={770} y={500} w={380} h={310} item={s.skipped} colour={k} /></g></g>
      <Plate x={1418} y={500} w={380} h={310} /><g className="g"><Upright x={1418} y={500} w={380} h={310} item={s.target} colour={g} /></g>
      {s.skipped?.note ? <PillG cls="note" x={960} y={420} max={560} colour={k} text={String(s.skipped.note)} /> : null}
      {s.back ? <PillG cls="loop" x={960} y={912} max={620} colour={skin.accent} text={String(s.back.text)} /> : null}
    </Stage>
  );
};

// ------------------------------------------------------------------ trend: a line that dips and rises

const TOP = 350, HIGH = 560;
export const TrendBody: React.FC<SceneProps> = ({ s, skin }) => {
  const lines: any[] = (s.lines || []).slice(0, 2);
  const x = trendTimes(s.words, { ...s, lines });
  const W = lines.length > 1 ? 800 : 1672;
  const left = lines.map((_, i) => (i ? 990 : 112));
  // the curves on an 800 px card, stretched to the card's width
  const px = (i: number, v: number) => Math.round(left[i] + (v * W) / 800);
  const P = (i: number, pts: number[][]) => pts.map(([a, b]) => `${px(i, a)} ${TOP + b}`);
  const dip = (i: number) => { const [a, b, c1, d, e, f] = P(i, [[48, 280], [128, 265], [168, 290], [218, 370], [308, 460], [368, 460]]); return `M${a} C${b} ${c1} ${d} S${e} ${f}`; };
  const up = (i: number, dips: boolean) => {
    const [a, b, c1, d, e, f] = P(i, dips ? [[368, 460], [468, 460], [508, 380], [568, 305], [678, 200], [748, 180]] : [[48, 450], [200, 440], [320, 410], [430, 385], [630, 340], [745, 300]]);
    return `M${a} C${b} ${c1} ${d} S${e} ${f}`;
  };
  return (
    <Stage skin={skin} build={(tl, q, end) => {
      lines.forEach((L, i) => {
        const m = x[i];
        solid(tl, q(`.card${i}`), m.at, skin.GHOST);
        if (L.shape === "dip-rise") {
          draw(tl, q(`.dip${i}`), m.dip, m.dipDur, "power1.in");
          tl.fromTo(q(`.mark${i}`), { opacity: 0 }, { opacity: 1, duration: 0.3, immediateRender: true }, m.dip + m.dipDur - 0.1);
          if (L.low) pop(tl, q(`.low${i}`), m.low);
        }
        draw(tl, q(`.up${i}`), m.rise, m.riseDur, "power2.inOut");
        stream(tl, q(`.dot${i}`), q(`.up${i}`)[0], m.rise, m.riseDur, end, "power2.inOut");
        if (L.end) pop(tl, q(`.end${i}`), m.end);
      });
    }}>
      {lines.map((L, i) => {
        const colour = skin.c(L.colour || "blue"), dips = L.shape === "dip-rise";
        return (
          <g key={i}>
            <g className={`card${i}`}>
              <Box x={left[i]} y={TOP} w={W} h={HIGH} colour={colour} />
              <TileG icon={L.icon} x={left[i] + 74} y={TOP + 74} size={76} colour={colour} />
              <Label x={left[i] + 132} y={TOP + (L.measures ? 60 : 74)} w={W - 170} text={L.text} base={36} lines={1} anchor="start" />
              {L.measures ? <Tag x={left[i] + 132} y={TOP + 108} anchor="start">{L.measures}</Tag> : null}
              <Tag x={left[i] + W - 28} y={TOP + HIGH - 26} anchor="end" size={18}>Illustration</Tag>
            </g>
            {dips ? <path className={`dip${i}`} d={dip(i)} fill="none" stroke={skin.SLATE} strokeWidth={10} strokeLinecap="round" /> : null}
            <path className={`up${i}`} d={up(i, dips)} fill="none" stroke={colour} strokeWidth={10} strokeLinecap="round" />
            <Tokens cls={`dot${i}`} n={2} colour={colour} r={16} />
            {dips ? <g className={`mark${i}`} opacity={0}><circle cx={px(i, 368)} cy={TOP + 460} r={18} fill={skin.INK} stroke={skin.PAPER} strokeWidth={4} /></g> : null}
            {dips && L.low ? <g className={`low${i}`} opacity={0}><Label x={px(i, 368)} y={TOP + 512} w={390} text={L.low} base={28} lines={1} fill={skin.LABEL} /></g> : null}
            {L.end ? <PillG cls={`end${i}`} x={px(i, dips ? 330 : 400)} y={TOP + (dips ? 200 : 220)} max={440} colour={colour} text={String(L.end)} /> : null}
          </g>
        );
      })}
    </Stage>
  );
};
