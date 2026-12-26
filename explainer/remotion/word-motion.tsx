// Word by Word: a picture appears or moves on every meaningful spoken word (spec 2026-12-26-word-by-word-template.md).
// Draws the shots planned by lib/word-motion.mjs. No channel, no script and no number is written in here.
import React, { useEffect, useState } from "react";
import { AbsoluteFill, Audio, Easing, Sequence, continueRender, delayRender, interpolate, spring, staticFile, useCurrentFrame } from "remotion";
import icons from "./word-icons.json";
import { BOX, GROUND, place, sink, ZOOM, BOB } from "./word-layout.mjs";

const INK = "#0F172A", TEAL = "#267CA3", BLUE = "#2563EB", ORANGE = "#EA580C", GREEN = "#16A34A", RED = "#DC2626", VIOLET = "#7C3AED", PINK = "#DB2777", MUTED = "#64748B", PALE = "#CBD5E1", GOLD = "#F2B632", SLATE = "#334155";
const PAGES = [["#FFFFFF", "#E8F1F8"], ["#EAF4FA", "#D5E8F4"], ["#FFF4EB", "#FFE4CF"], [INK, "#1E293B"], ["#EEF7F2", "#D7EEDF"], ["#FFF8E6", "#FCEBB8"], ["#F3F0FD", "#E2DAFA"]];
const TILES = [BLUE, TEAL, ORANGE, VIOLET, GREEN, PINK, "#0E7490", "#B45309"];
const SKIN = ["#F1C9A5", "#C68E5E", "#8D5A3A", "#E8B58B"];
const SANS = "Montserrat, Arial, sans-serif";
const CL = { extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const };
const out3 = Easing.out(Easing.cubic), io3 = Easing.inOut(Easing.cubic);
const go = (t: number, a: number, d = 0.35, e: any = out3) => interpolate(t, [a, a + d], [0, 1], { ...CL, easing: e });
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const pop = (t: number, at: number) => (t < at ? 0 : spring({ frame: (t - at) * 30, fps: 30, config: { damping: 13, stiffness: 200, mass: 0.7 } }));
const bump = (t: number, at: number, d = 0.36) => (t < at || t > at + d ? 0 : Math.sin(((t - at) / d) * Math.PI));
const hash = (s: string) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const fit = (text: string, width: number, max: number) => Math.min(max, width / Math.max(1, String(text).length * 0.64));

const Txt: React.FC<any> = ({ size = 60, w = 900, children, ...p }) => <text fontFamily={SANS} fontWeight={w} fontSize={size} fill={INK} textAnchor="middle" {...p}>{children}</text>;
const Ic: React.FC<any> = ({ n, s = 100, c = INK, w = 2 }) => <g transform={`translate(${-s / 2} ${-s / 2}) scale(${s / 24})`} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">{((icons as any)[n] || []).map((d: string, i: number) => <path key={i} d={d} />)}</g>;

// ------------------------------------------------------------------ the drawn pictures, each inside 300 x 300 around (0, 0)
const Man: React.FC<any> = ({ c = BLUE, skin = SKIN[0], sad, tie }) => <g><path d="M-62 150 V60 Q-62 0 0 0 Q62 0 62 60 V150 Z" fill={c} /><path d="M-18 2 L0 34 L18 2Z" fill="#fff" />{tie && <path d="M-7 30 H7 L12 92 L0 106 L-12 92Z" fill={RED} />}<circle cy={-48} r={42} fill={skin} /><path d="M-42 -52 Q-40 -96 0 -94 Q42 -96 42 -52 Q20 -74 -42 -52Z" fill="#1E293B" /><circle cx={-14} cy={-46} r={4.5} fill="#1E293B" /><circle cx={14} cy={-46} r={4.5} fill="#1E293B" /><path d={sad ? "M-13 -20 Q0 -32 13 -20" : "M-13 -29 Q0 -16 13 -29"} stroke="#1E293B" strokeWidth={4} fill="none" strokeLinecap="round" /></g>;
const Bld: React.FC<any> = ({ x = 0, w = 170, h = 290, c = SLATE, k = 3, t = 0, door = true }) => { const rows = Math.max(1, Math.floor((h - 50) / 42)), cw = (w - 26) / k; return <g transform={`translate(${x} 150)`}><rect x={-w / 2} y={-h} width={w} height={h} rx={8} fill={c} />{Array.from({ length: rows * k }, (_, i) => <rect key={i} x={-w / 2 + 13 + (i % k) * cw + 5} y={-h + 18 + Math.floor(i / k) * 42} width={cw - 10} height={26} rx={3} fill={(Math.floor(t * 2.5 + i * 1.7) + i * 7) % 5 ? "#FDE68A" : "rgba(255,255,255,.2)"} />)}{door && <rect x={-17} y={-34} width={34} height={34} fill="#fff" opacity={0.85} />}</g>; };
const Coin: React.FC<any> = ({ r = 40 }) => <g><circle r={r} cy={r * 0.12} fill="#B97C08" /><circle r={r} fill={GOLD} /><circle r={r * 0.76} fill="none" stroke="#C98A0B" strokeWidth={r * 0.09} /><Txt size={r * 1.15} y={r * 0.4} fill="#7A5200">$</Txt></g>;
const Sheet: React.FC<any> = ({ w = 220, h = 290, head = TEAL, title, grow = 1, children }) => <g><rect x={-w / 2 + 8} y={-h / 2 + 8} width={w} height={h} rx={10} fill="rgba(15,23,42,.18)" /><rect x={-w / 2} y={-h / 2} width={w} height={h} rx={10} fill="#fff" stroke={PALE} strokeWidth={3} /><rect x={-w / 2 + 16} y={-h / 2 + 18} width={(w - 32) * grow} height={46} rx={6} fill={head} />{title && <Txt y={-h / 2 + 50} size={fit(title, w - 44, 26)} fill="#fff">{title}</Txt>}{[0, 1, 2, 3].map((i) => <rect key={i} x={-w / 2 + 18} y={-h / 2 + 84 + i * 28} width={(w - 36) * (i === 3 ? 0.55 : 1) * Math.max(0, Math.min(1, grow * 4 - i))} height={11} rx={5} fill={PALE} />)}{children}</g>;
const Rack: React.FC<any> = ({ x = 0, w = 130, h = 290, t }) => <g transform={`translate(${x} 0)`}><rect x={-w / 2} y={-h / 2} width={w} height={h} rx={10} fill="#1E293B" stroke="#475569" strokeWidth={4} />{Array.from({ length: 7 }, (_, i) => <g key={i} transform={`translate(0 ${-h / 2 + 24 + i * 38})`}><rect x={-w / 2 + 12} y={-8} width={w - 24} height={26} rx={4} fill="#334155" />{[0, 1, 2].map((k) => <circle key={k} cx={-w / 2 + 26 + k * 15} cy={5} r={5} fill={(Math.floor(t * 6) + i * 3 + k * 2 + x) % 5 > 1 ? "#4ADE80" : "#64748B"} />)}<rect x={w / 2 - 50} y={1} width={28} height={8} rx={4} fill="#7DD3FC" opacity={0.5 + 0.5 * Math.sin(t * 7 + i)} /></g>)}</g>;

const curve = (p: number[][]) => p.map(([x, y], i) => { if (!i) return `M ${x} ${y}`; const [a, b] = p[i - 1], m = (a + x) / 2; return `C ${m} ${b} ${m} ${y} ${x} ${y}`; }).join(" ");
// a line that shows a direction only: no scale, no figures, always marked (WW6)
const Chart: React.FC<any> = ({ t, since, moves }) => {
  const dir = moves.length ? moves[moves.length - 1] : null, ys = [20, 4, 26, 8], q = dir ? go(t, dir.t, 0.4) : 0;
  const pts = [[-125, ys[0]], [-85, ys[1]], [-45, ys[2]], [-5, ys[3]]], c = dir ? (dir.a === "up" ? GREEN : RED) : BLUE;
  if (dir) pts.push([mix(-5, 62, q), mix(8, dir.a === "up" ? -40 : 66, q)], [mix(-5, 122, q), mix(8, dir.a === "up" ? -96 : 112, q)]); else pts.push([60, 14 + Math.sin(t * 5) * 9], [122, 2 + Math.sin(t * 5 + 1) * 12]);
  const L = curve(pts), e = pts[pts.length - 1], w = 300 * go(t, since, 0.4);
  const id = `c${Math.round(since * 1000)}`;
  return <g><rect x={-150} y={-140} width={300} height={290} rx={20} fill="#fff" stroke={PALE} strokeWidth={4} />{[-90, -25, 40, 105].map((y) => <line key={y} x1={-128} x2={128} y1={y} y2={y} stroke={PALE} strokeWidth={2} strokeDasharray="6 8" />)}<clipPath id={id}><rect x={-150} y={-160} width={w} height={320} /></clipPath><g clipPath={`url(#${id})`}><path d={`${L} L ${e[0]} 118 L -125 118 Z`} fill={c} opacity={0.16} /><path d={L} fill="none" stroke={c} strokeWidth={10} strokeLinecap="round" /><circle cx={e[0]} cy={e[1]} r={12} fill={c} stroke="#fff" strokeWidth={5} /></g><Txt x={128} y={140} size={17} w={700} fill={MUTED} textAnchor="end">Illustration</Txt></g>;
};
const Bars: React.FC<any> = ({ t, since, moves }) => { const dir = moves.length ? moves[moves.length - 1] : null, q = dir ? go(t, dir.t, 0.4) : 0; return <g><rect x={-150} y={-140} width={300} height={290} rx={20} fill="#fff" stroke={PALE} strokeWidth={4} />{[0, 1, 2, 3].map((i) => { const base = [95, 120, 108, 130][i], to = dir ? (dir.a === "up" ? [90, 130, 170, 215][i] : [200, 150, 100, 55][i]) : base + Math.sin(t * 4 + i) * 9, h = mix(base, to, dir ? q : 1) * go(t, since + i * 0.05, 0.3); return <rect key={i} x={-122 + i * 64} y={112 - h} width={50} height={h} rx={7} fill={dir ? (dir.a === "up" ? GREEN : RED) : [BLUE, TEAL, VIOLET, ORANGE][i]} />; })}<Txt x={128} y={140} size={17} w={700} fill={MUTED} textAnchor="end">Illustration</Txt></g>; };

const DRAW: Record<string, (p: any) => React.ReactNode> = {
  worker: ({ sad, v }) => <Man c={[BLUE, TEAL, ORANGE, VIOLET][v % 4]} skin={SKIN[v % 4]} sad={sad} />,
  boss: ({ sad }) => <Man c={INK} skin={SKIN[3]} tie sad={sad} />,
  people: ({ t, since, sad, v }) => [0, 1, 2].map((i) => <g key={i} transform={`translate(${(i - 1) * 104} ${(1 - go(t, since + i * 0.07, 0.25)) * 60 + (i === 1 ? 0 : 14)}) scale(${i === 1 ? 1 : 0.9})`}><Man c={[TEAL, BLUE, ORANGE, VIOLET, GREEN, PINK][(i + (v % 2) * 3) % 6]} skin={SKIN[(i + v) % 4]} sad={sad} /></g>),
  crowd: ({ t, since, sad }) => Array.from({ length: 12 }, (_, i) => <g key={i} transform={`translate(${(i % 4) * 78 - 117 + (Math.floor(i / 4) % 2) * 20} ${-78 + Math.floor(i / 4) * 78 + (1 - go(t, since + i * 0.03, 0.2)) * 50}) scale(0.5)`}><Man c={TILES[i % 6]} skin={SKIN[i % 4]} sad={sad} /></g>),
  building: ({ t, v }) => <Bld t={t} w={190} c={[SLATE, TEAL, BLUE, VIOLET][v % 4]} />,
  city: ({ t, since }) => [[-105, 180, TEAL], [-10, 290, SLATE], [95, 225, BLUE]].map(([x, h, c]: any, i) => <Bld key={i} x={x} h={h * go(t, since + i * 0.07, 0.3) + 10} w={92} k={2} c={c} t={t} door={false} />),
  bank: () => <g><path d="M-140 -50 L0 -140 L140 -50 Z" fill={SLATE} /><rect x={-130} y={-46} width={260} height={24} fill="#94A3B8" />{[-100, -34, 34, 100].map((x) => <rect key={x} x={x - 16} y={-20} width={32} height={120} fill="#E2E8F0" stroke="#94A3B8" strokeWidth={3} />)}<rect x={-145} y={102} width={290} height={46} rx={5} fill={SLATE} /><circle cy={-84} r={20} fill={GOLD} /></g>,
  house: ({ t }) => <g><rect x={-105} y={-20} width={210} height={170} fill="#FDE9D3" stroke="#B45309" strokeWidth={5} /><path d="M-145 -10 L0 -135 L145 -10 Z" fill="#B45309" /><rect x={-25} y={60} width={50} height={90} rx={5} fill="#7C2D12" />{[-75, 45].map((x) => <rect key={x} x={x} y={15} width={36} height={36} fill={Math.sin(t * 3) > -0.6 ? "#FDE047" : "#94A3B8"} stroke="#B45309" strokeWidth={4} />)}</g>,
  factory: ({ t }) => <g>{[0, 1, 2].map((i) => { const q = (t * 0.5 + i / 3) % 1; return <circle key={i} cx={78 + q * 40} cy={-100 - q * 50} r={14 + q * 20} fill="#94A3B8" opacity={0.6 * (1 - q)} />; })}<rect x={60} y={-90} width={38} height={150} fill="#7C2D12" /><path d="M-145 150 V-10 L-75 -60 V-10 L-5 -60 V-10 L60 -60 V0 H145 V150 Z" fill={SLATE} />{[-110, -45, 20, 85].map((x) => <rect key={x} x={x} y={45} width={36} height={36} fill="#FDE68A" />)}</g>,
  store: () => <g><rect x={-125} y={-60} width={250} height={210} fill="#FEF3C7" stroke="#92400E" strokeWidth={5} />{Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${-144 + i * 48} -120 h48 v60 q-24 34 -48 0Z`} fill={i % 2 ? "#fff" : RED} stroke="#E2E8F0" />)}<rect x={-95} y={5} width={100} height={80} fill="#BAE6FD" stroke="#92400E" strokeWidth={4} /><rect x={35} y={5} width={60} height={145} fill="#92400E" /></g>,
  rack: ({ t }) => <Rack t={t} w={190} />,
  datacenter: ({ t, since }) => [-103, 0, 103].map((x, i) => <g key={i} opacity={go(t, since + i * 0.07, 0.15)}><Rack x={x} w={94} t={t} /></g>),
  pylon: ({ t }) => <g stroke={SLATE} strokeWidth={9} strokeLinecap="round" fill="none"><path d="M-70 150 L-22 -140 H22 L70 150 M-110 -84 H110 M-90 -30 H90 M-56 60 L42 -30 M56 60 L-42 -30 M-66 130 L56 60 M66 130 L-56 60" />{[-110, 110].map((x) => <circle key={x} cx={x} cy={-66} r={9 + 4 * Math.sin(t * 14 + x)} fill={GOLD} stroke="none" />)}</g>,
  plant: ({ t }) => <g>{[0, 1, 2, 3].map((i) => { const q = (t * 0.45 + i / 4) % 1; return <circle key={i} cx={(i % 2 ? 72 : -62) + q * 26} cy={-96 - q * 46} r={16 + q * 22} fill="#CBD5E1" opacity={0.8 * (1 - q)} />; })}{[-65, 70].map((x) => <path key={x} d={`M${x - 66} 150 Q${x - 26} 20 ${x - 40} -86 H${x + 40} Q${x + 26} 20 ${x + 66} 150Z`} fill="#94A3B8" stroke="#64748B" strokeWidth={4} />)}<rect x={-145} y={112} width={290} height={38} fill={SLATE} /></g>,
  coin: ({ t }) => <g transform={`scale(${Math.max(0.15, Math.abs(Math.cos(t * 2.2)))} 1)`}><Coin r={130} /></g>,
  coins: ({ t, since }) => Array.from({ length: 12 }, (_, i) => { const c = i % 3, r = Math.floor(i / 3), p = go(t, since + i * 0.03, 0.22, Easing.in(Easing.quad)); return p > 0 && <g key={i} transform={`translate(${(c - 1) * 96 + (r % 2) * 14} ${mix(-260, 100 - r * 66, p)})`}><Coin r={48} /></g>; }),
  cash: ({ t }) => [0, 1, 2].map((i) => <g key={i} transform={`translate(${(i - 1) * 14} ${(1 - i) * 44 + 10 + Math.sin(t * 3 + i) * 3}) rotate(${(i - 1) * 5})`}><rect x={-135} y={-66} width={270} height={132} rx={10} fill="#22A35A" stroke="#14733D" strokeWidth={5} /><rect x={-118} y={-50} width={236} height={100} rx={8} fill="none" stroke="#86EFAC" strokeWidth={3} /><circle r={36} fill="#86EFAC" /><Txt y={20} size={56} fill="#14733D">$</Txt></g>),
  wallet: ({ t }) => <g><g transform={`translate(0 ${-24 + Math.sin(t * 3) * 6})`}><rect x={-95} y={-110} width={190} height={90} rx={8} fill="#22A35A" /></g><rect x={-145} y={-80} width={290} height={220} rx={28} fill="#7C4A21" /><rect x={-145} y={-80} width={290} height={52} rx={22} fill="#5F3716" /><rect x={62} y={5} width={96} height={68} rx={18} fill="#A5672F" /><circle cx={94} cy={39} r={13} fill={GOLD} /></g>,
  bill: ({ t, since }) => <Sheet head={RED} title="BILL" grow={go(t, since, 0.5)}><rect x={-92} y={62} width={184} height={56} rx={8} fill="#FEE2E2" /><Txt y={104} size={44} fill={RED}>$</Txt></Sheet>,
  paper: ({ t, since }) => <Sheet grow={go(t, since, 0.5)}><path d="M-80 104 q20 -34 34 0 t34 0 t30 -6" stroke={BLUE} strokeWidth={6} fill="none" strokeDasharray={170} strokeDashoffset={170 * (1 - go(t, since + 0.3, 0.5))} /></Sheet>,
  news: ({ t, since }) => <Sheet w={280} h={270} head={INK} title="NEWS" grow={go(t, since, 0.5)}><rect x={-120} y={70} width={104} height={50} rx={6} fill="#BAE6FD" /><rect x={0} y={74} width={118} height={11} rx={5} fill={PALE} /><rect x={0} y={100} width={80} height={11} rx={5} fill={PALE} /></Sheet>,
  chart: (p) => <Chart {...p} />,
  bars: (p) => <Bars {...p} />,
  phone: ({ t }) => <g><rect x={-85} y={-150} width={170} height={300} rx={28} fill={INK} stroke="#475569" strokeWidth={4} /><rect x={-70} y={-122} width={140} height={238} rx={10} fill="#E0F2FE" />{[0, 1, 2].map((i) => { const s = Math.floor(t * 1.4 + i) % 3; return <rect key={i} x={i % 2 ? -10 : -58} y={-104 + i * 64} width={68} height={44} rx={12} fill={[BLUE, "#fff", GREEN][s]} />; })}<circle cy={133} r={8} fill="#64748B" /></g>,
  laptop: ({ t }) => <g><rect x={-125} y={-110} width={250} height={175} rx={14} fill={INK} /><rect x={-111} y={-97} width={222} height={149} rx={6} fill="#0B3A53" />{[0, 1, 2, 3].map((i) => <rect key={i} x={-94} y={-78 + i * 32} width={60 + ((Math.floor(t * 5) * 23 + i * 47) % 110)} height={13} rx={6} fill={["#7DD3FC", "#4ADE80", "#FDE68A", "#7DD3FC"][i]} />)}<path d="M-150 68 H150 L132 98 H-132 Z" fill="#94A3B8" /></g>,
  chip: ({ t }) => <g>{[-78, -26, 26, 78].map((p) => <g key={p} fill="#94A3B8"><rect x={p - 9} y={-148} width={18} height={40} /><rect x={p - 9} y={108} width={18} height={40} /><rect x={-148} y={p - 9} width={40} height={18} /><rect x={108} y={p - 9} width={40} height={18} /></g>)}<rect x={-112} y={-112} width={224} height={224} rx={20} fill={INK} /><rect x={-62} y={-62} width={124} height={124} rx={12} fill={TEAL} opacity={0.75 + 0.25 * Math.sin(t * 8)} /><Ic n="cpu" s={96} c="#fff" /></g>,
  globe: ({ t }) => { const id = "wm-globe"; return <g><clipPath id={id}><circle r={136} /></clipPath><circle r={140} fill="#38A3DB" /><g clipPath={`url(#${id})`} fill="#3DAA5C">{[0, 1, 2].map((i) => <g key={i} transform={`translate(${((t * 60 + i * 200) % 600) - 300} 0)`}><path d="M-60 -90 q50 -30 84 6 q-6 44 -40 52 q-10 36 -40 20 q-28 -40 -4 -78Z" /><path d="M10 20 q44 -10 56 24 q-10 50 -44 66 q-30 -40 -12 -90Z" /></g>)}</g><circle r={140} fill="none" stroke="#0E6FA3" strokeWidth={7} /></g>; },
  box: () => <g><path d="M-125 -60 L0 -120 L125 -60 V80 L0 145 L-125 80Z" fill="#C98A4B" /><path d="M-125 -60 L0 0 L125 -60 L0 -120Z" fill="#E3AD72" /><path d="M0 0 V145" stroke="#A66A2E" strokeWidth={6} /><path d="M-64 -90 L62 -30 V12 L36 0 V-42 L-90 -76Z" fill="#F4D3A8" /></g>,
  clock: ({ t }) => <g><circle r={138} fill="#fff" stroke={INK} strokeWidth={18} />{Array.from({ length: 12 }, (_, i) => <rect key={i} x={-4} y={-116} width={8} height={20} fill={MUTED} transform={`rotate(${i * 30})`} />)}<path d="M0 0 V-88" stroke={INK} strokeWidth={14} strokeLinecap="round" transform={`rotate(${t * 220})`} /><path d="M0 0 V-58" stroke={RED} strokeWidth={14} strokeLinecap="round" transform={`rotate(${t * 40 + 100})`} /><circle r={12} fill={INK} /></g>,
  megaphone: ({ t }) => <g><circle r={118} fill={ORANGE} transform={`rotate(${Math.sin(t * 24) * 5})`} /><g transform={`rotate(${-8 + Math.sin(t * 24) * 5})`}><Ic n="speakerphone" s={150} c="#fff" /></g>{[0, 1].map((i) => { const q = (t * 1.5 + i / 2) % 1; return <circle key={i} r={118 + q * 32} fill="none" stroke={ORANGE} strokeWidth={8} opacity={1 - q} />; })}</g>,
  meter: ({ t, moves }) => { const v = moves.length ? (moves[moves.length - 1].a === "up" ? 62 : -52) * go(t, moves[moves.length - 1].t, 0.4) : Math.sin(t * 2.6) * 22; return <g><circle r={140} fill="#fff" stroke={SLATE} strokeWidth={12} /><path d="M-92 40 A100 100 0 0 1 -50 -86" stroke={GREEN} strokeWidth={22} fill="none" /><path d="M-40 -92 A100 100 0 0 1 40 -92" stroke={GOLD} strokeWidth={22} fill="none" /><path d="M50 -86 A100 100 0 0 1 92 40" stroke={RED} strokeWidth={22} fill="none" /><path d="M0 14 L0 -82" stroke={INK} strokeWidth={12} strokeLinecap="round" transform={`rotate(${v})`} /><circle r={16} fill={INK} /><g transform="translate(0 78)"><Ic n="bolt" s={74} c={ORANGE} w={2.6} /></g></g>; },
  balance: ({ t }) => { const a = Math.sin(t * 2.2) * 8; return <g><path d="M0 -120 V120 M-64 138 H64" stroke={SLATE} strokeWidth={15} strokeLinecap="round" /><g transform={`translate(0 -108) rotate(${a})`}><path d="M-115 0 H115" stroke={SLATE} strokeWidth={13} strokeLinecap="round" />{[-115, 115].map((x) => <g key={x} transform={`translate(${x} 0) rotate(${-a})`}><path d="M0 0 L-34 96 M0 0 L34 96" stroke={MUTED} strokeWidth={5} /><path d="M-44 96 H44 Q34 136 0 136 Q-34 136 -44 96Z" fill={x < 0 ? GOLD : BLUE} /></g>)}</g></g>; },
  signal: ({ t }) => <g>{[0, 1, 2].map((i) => { const q = (t * 0.9 + i / 3) % 1; return <circle key={i} cy={-70} r={24 + q * 120} fill="none" stroke={TEAL} strokeWidth={12 * (1 - q) + 2} opacity={1 - q} />; })}<path d="M0 -70 L-60 148 M0 -70 L60 148 M-28 30 H28 M-44 88 H44" stroke={SLATE} strokeWidth={11} strokeLinecap="round" /><circle cy={-76} r={24} fill={GOLD} /></g>,
};

const Tile: React.FC<any> = ({ id, tone }) => { const c = tone === "up" ? TEAL : tone === "down" ? ORANGE : TILES[hash(id) % TILES.length]; return <g><rect x={-125} y={-113} width={250} height={250} rx={52} fill="rgba(15,23,42,.22)" /><rect x={-125} y={-125} width={250} height={250} rx={52} fill={c} /><path d="M-125 -73 q0 -52 52 -52 h146 q52 0 52 52 v30 q-125 60 -250 0Z" fill="#fff" opacity={0.13} /><Ic n={id} s={158} c="#fff" /></g>; };

// a figure counts up to exactly what was said; its unit arrives on its own word
const Num: React.FC<any> = ({ s, t }) => {
  const raw = String(s.n).replace(/,/g, ""), dec = (raw.split(".")[1] || "").length, target = Number(raw), v = target * go(t, s.t, 0.5);
  const text = go(t, s.t, 0.5) >= 1 ? s.n : v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: /,/.test(s.n) });
  const units: any[] = s.units || [], pct = s.suf === "%" || units.some((u) => u.w === "%" && t >= u.t), full = `${s.pre || ""}${s.n}${s.suf || ""}`, share = pct && target <= 100;
  const c = s.pre ? GREEN : pct ? VIOLET : BLUE, words = units.filter((u) => u.w !== "%" && t >= u.t), dots = !s.pre && !s.suf && !units.length && Number.isInteger(target) && target >= 10 && target <= 400;
  if (share) return <g><circle r={128} fill="#fff" stroke="#E2E8F0" strokeWidth={34} /><circle r={128} fill="none" stroke={c} strokeWidth={34} strokeLinecap="butt" strokeDasharray={`${(v / 100) * 804.25} 804.25`} transform="rotate(-90)" /><Txt y={28} size={fit(`${s.n}%`, 200, 84)} fill={c}>{text}%</Txt></g>;
  const cols = Math.ceil(Math.sqrt(target * 2.6)), gap = Math.min(30, 300 / cols, 112 / Math.ceil(target / cols)), x0 = (-gap * cols) / 2;
  return <g><rect x={-172} y={-140} width={344} height={280} rx={34} fill="#fff" stroke={c} strokeWidth={9} /><Txt y={words.length || dots ? -18 : 44} size={fit(full, 330, 124)} fill={c}>{s.pre || ""}{text}{s.suf || ""}{pct && !share ? "%" : ""}</Txt>
    {words.map((u, i) => <g key={i} transform={`translate(0 ${words.length > 1 ? 50 + i * 54 : 78}) scale(${Math.min(1.05, pop(t, u.t))})`}><Txt size={fit(u.w, 300, words.length > 1 ? 48 : 62)}>{u.w}</Txt></g>)}
    {dots && Array.from({ length: Math.round(v) }, (_, i) => <circle key={i} cx={x0 + gap / 2 + (i % cols) * gap} cy={14 + gap / 2 + Math.floor(i / cols) * gap} r={gap * 0.36} fill={c} opacity={0.85} />)}</g>;
};
const Year: React.FC<any> = ({ s, t }) => { const q = go(t, s.t, 0.4); return <g><rect x={-165} y={-120} width={330} height={260} rx={26} fill="#fff" stroke={PALE} strokeWidth={5} /><path d="M-165 -56 V-94 Q-165 -120 -139 -120 H139 Q165 -120 165 -94 V-56Z" fill={RED} />{[-90, 90].map((x) => <rect key={x} x={x - 9} y={-146} width={18} height={50} rx={9} fill={SLATE} />)}<g transform={`translate(0 42) scale(1 ${Math.max(0.05, q)})`}><Txt y={40} size={fit(s.text, 300, 118)}>{s.text}</Txt></g></g>; };
const Name: React.FC<any> = ({ s, t }) => { const more: any[] = s.more || [], whole = String(s.text), rest = more.reduce((x, m) => x.replace(new RegExp(` ${m.w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), ""), whole.split(" ").slice(0, Math.max(1, whole.split(" ").length - more.length)).join(" ")); const lines = [{ w: rest, t: s.t }, ...more], n = lines.length, h = Math.max(150, n * 92 + 50); return <g><rect x={-180} y={-h / 2 + 10} width={360} height={h} rx={26} fill="rgba(15,23,42,.25)" /><rect x={-180} y={-h / 2} width={360} height={h} rx={26} fill={INK} stroke="#64748B" strokeWidth={4} /><rect x={-180} y={-h / 2 + 24} width={12} height={h - 48} fill={GOLD} />{lines.map((l, i) => <g key={i} transform={`translate(4 ${(i - (n - 1) / 2) * 88 + 26}) scale(${Math.min(1.04, pop(t, l.t))})`}><Txt size={fit(l.w, 310, 78)} fill="#fff">{l.w}</Txt></g>)}</g>; };
const Card: React.FC<any> = ({ words, t }) => { const n = words.length, h = Math.max(150, n * 88 + 54), c = TILES[hash(words[n - 1].w) % TILES.length]; return <g transform="rotate(-3)"><rect x={-184} y={-h / 2 + 11} width={368} height={h} rx={30} fill="rgba(15,23,42,.2)" /><rect x={-184} y={-h / 2} width={368} height={h} rx={30} fill={words[0].tone === "cross" ? RED : c} />{words.map((l: any, i: number) => <g key={i} transform={`translate(0 ${(i - (n - 1) / 2) * 84 + 24}) scale(${Math.min(1.05, pop(t, l.t))})`}><Txt size={fit(l.w, 330, 84)} fill="#fff">{l.w}</Txt></g>)}</g>; };

// ------------------------------------------------------------------ what an action does to a picture
const BADGE: Record<string, [string, string]> = { up: ["arrow-up", TEAL], down: ["arrow-down", ORANGE], cut: ["scissors", RED], break: ["bolt", RED], hide: ["ghost", SLATE], show: ["eye", BLUE], shake: ["alert-triangle", ORANGE], spin: ["refresh", VIOLET], hit: ["bolt", ORANGE], stop: ["hand-stop", RED], start: ["player-play", GREEN], hold: ["lock", SLATE], ok: ["check", GREEN], many: ["plus", BLUE], burn: ["flame", ORANGE], leave: ["door-exit", SLATE], big: ["maximize", TEAL], small: ["minimize", ORANGE], flow: ["coins", GREEN], send: ["arrow-right", BLUE], make: ["settings", VIOLET], join: ["link", TEAL] };

const Label: React.FC<any> = ({ text, t, at, c = INK }) => { const z = fit(text, 350, 44); return <g transform={`translate(0 ${(BOX.labelTop + BOX.labelBottom) / 2}) scale(${Math.min(1.04, pop(t, at))})`}><rect x={-text.length * z * 0.32 - 20} y={-34} width={text.length * z * 0.64 + 40} height={68} rx={22} fill="#fff" stroke="rgba(15,23,42,.12)" strokeWidth={3} /><Txt y={z * 0.35} size={z} w={800} fill={c}>{text}</Txt></g>; };

const Slot: React.FC<{ s: any; acts: any[]; t: number; i: number }> = ({ s, acts, t, i, drop = 26 }) => {
  const live = [...(s.mark ? [{ t: s.t + 0.04, a: s.mark }] : []), ...(s.tone ? [{ t: s.t + 0.04, a: s.tone }] : []), ...acts].filter((a) => t >= a.t).sort((a, b) => a.t - b.t);
  const early = s.words && s.words.length && t < s.t;
  const said = early ? s.words.filter((w: any) => t >= w.t) : [], lead = said[said.length - 1];
  if (early && lead.icon) return <g transform={`scale(${Math.min(1.06, pop(t, lead.t))})`}><Tile id={lead.icon} /><Label text={lead.w} t={t} at={lead.t} /></g>;
  if (early) return <g transform={`scale(${Math.min(1.06, pop(t, s.words[0].t))})`}><Card words={s.words.filter((w: any) => t >= w.t)} t={t} /></g>;
  let k = 1, dx = 0, dy = 0, rot = 0, o = 1, flip = 1;
  for (const a of live) {
    const q = go(t, a.t, 0.35), b = bump(t, a.t);
    if (a.a === "up" || a.a === "big") k *= mix(1, 1.09, q); if (a.a === "down" || a.a === "small") k *= mix(1, 0.8, q);
    if (a.a === "up") dy -= 26 * b; if (a.a === "down") dy += drop * b;
    if (a.a === "shake") dx += Math.sin((t - a.t) * 46) * 13 * Math.max(0, 1 - (t - a.t) / 0.6);
    if (a.a === "break") rot += 9 * q; if (a.a === "spin") flip = Math.cos(Math.min(1, (t - a.t) / 0.45) * Math.PI * 2);
    if (a.a === "hide" || a.a === "leave") o = mix(1, 0.42, q); if (a.a === "show") o = 1;
    if (a.a === "hit") { rot += Math.sin((t - a.t) * 30) * 7 * Math.max(0, 1 - (t - a.t) / 0.5); }
    k *= 1 + 0.1 * b;
  }
  k = Math.max(0.68, Math.min(1.14, k));
  const kind = s.kind, p = s.carried ? 1 : s.words && s.words.length && kind !== "text" ? mix(0.55, 1, Math.min(1.12, pop(t, s.t))) : kind === "text" && s.words && s.words.length ? 1 : Math.min(1.08, pop(t, s.t));
  const moves = live.filter((a) => a.a === "up" || a.a === "down"), sad = live.some((a) => ["shake", "down", "cut", "stop", "break", "leave", "burn", "cross"].includes(a.a)) || s.cross;
  const body = kind === "num" ? <Num s={s} t={t} /> : kind === "year" ? <Year s={s} t={t} /> : kind === "name" ? <Name s={s} t={t} /> : kind === "ord" ? <g><circle r={140} fill={TILES[(s.n - 1) % 5]} /><Txt y={74} size={210} fill="#fff">{s.n}</Txt></g>
    : kind === "text" ? <Card words={[...(s.words || []), { w: s.text, t: s.t, ...(s.cross ? { tone: "cross" } : {}) }]} t={t} />
    : DRAW[s.id] ? DRAW[s.id]({ t, since: s.carried ? s.t - 5 : s.t, moves, sad, v: hash(s.label || s.id) }) : <Tile id={s.id} tone={s.tone} />;
  const last = [...live].reverse().find((a) => BADGE[a.a] && !(kind === "pic" && ["chart", "bars", "meter"].includes(s.id) && (a.a === "up" || a.a === "down"))), many = live.find((a) => a.a === "many"), cut = live.find((a) => a.a === "cut"), ring = [...live].reverse().find((a) => a.a === "focus" || a.a === "show"), no = live.find((a) => a.a === "cross") || (s.cross ? { t: s.t + 0.12 } : null), crack = live.find((a) => a.a === "break");
  const whole = [...(s.words || []).map((w: any) => w.w), s.label].filter(Boolean).join(" "), label = kind === "pic" ? (whole.length > 22 ? s.label : whole) : kind === "num" || kind === "year" || kind === "name" || kind === "ord" ? (s.words || []).map((w: any) => w.w).join(" ") : "";
  return <g transform={`translate(${dx} ${dy + Math.sin(t * 2 + i * 1.7) * BOB}) scale(${p})`}>
    <g transform={`rotate(${rot}) scale(${k * (Math.abs(flip) < 0.08 ? 0.08 : flip < 0 ? -flip : flip)} ${k})`} opacity={o}>
      {many && [2, 1].map((j) => <g key={j} transform={`translate(${j * 20 * go(t, many.t, 0.3)} ${-j * 20 * go(t, many.t, 0.3)})`} opacity={0.35}>{body}</g>)}
      {body}
    </g>
    {ring && <circle r={168} fill="none" stroke={GOLD} strokeWidth={13} strokeLinecap="round" strokeDasharray={1056} strokeDashoffset={1056 * (1 - go(t, ring.t, 0.35))} transform="rotate(-90)" opacity={1 - go(t, ring.t + 1.1, 0.4)} />}
    {cut && <g><path d={`M-165 ${10} H${mix(-165, 165, go(t, cut.t, 0.35))}`} stroke={RED} strokeWidth={9} strokeDasharray="20 14" /></g>}
    {crack && <path d="M-20 -150 L18 -70 L-22 -20 L26 50 L-8 150" fill="none" stroke="#fff" strokeWidth={13} strokeDasharray={340} strokeDashoffset={340 * (1 - go(t, crack.t, 0.25))} />}
    {no && [[-1, 0], [1, 0.1]].map(([d, w]: any) => <path key={d} d={`M${-125 * d} -125 L${125 * d} 125`} stroke={RED} strokeWidth={30} strokeLinecap="round" strokeDasharray={355} strokeDashoffset={355 * (1 - go(t, no.t + w, 0.18))} opacity={t > no.t + w ? 0.92 : 0} />)}
    {last && <g transform={`translate(${kind === "text" || kind === "name" ? "168 -96" : "122 -112"}) scale(${Math.min(1.12, pop(t, last.t))})`}><circle r={52} fill="#fff" /><circle r={45} fill={BADGE[last.a][1]} /><Ic n={BADGE[last.a][0]} s={60} c="#fff" w={2.6} /></g>}
    {label && <Label text={label} t={t} at={s.carried ? s.t : s.t + 0.05} c={s.cross ? RED : INK} />}
  </g>;
};

const at = (shot: any, i: number, t: number) => {
  const st: any[] = shot.steps, j = st.reduce((n, x, q) => (t >= x.t ? q : n), 0), b = place(shot.layout, Math.max(st[j]?.k || 1, i + 1), i);
  if (!j) return b;
  const a = place(shot.layout, Math.max(st[j - 1].k, i + 1), i), q = go(t, st[j].t, 0.3, io3);
  return { x: mix(a.x, b.x, q), y: mix(a.y, b.y, q), s: mix(a.s, b.s, q) };
};
const MONEY = new Set(["coin", "coins", "cash", "wallet", "bill", "bank", "credit-card", "businessplan", "report-money"]);
const Arrow: React.FC<any> = ({ shot, a, t, dark }) => {
  if (a.to === undefined || t < a.t) return null;
  const A = at(shot, a.on, t), B = at(shot, a.to, t), len = Math.hypot(B.x - A.x, B.y - A.y) || 1, ux = (B.x - A.x) / len, uy = (B.y - A.y) / len, r0 = 178 * A.s, r1 = 192 * B.s, q = go(t, a.t, 0.3), L = Math.max(0, len - r0 - r1);
  const x0 = A.x + ux * r0, y0 = A.y + uy * r0, c = dark ? "#7DD3FC" : TEAL, end = L * q, money = a.a === "flow" && (MONEY.has(shot.slots[a.on]?.id) || MONEY.has(shot.slots[a.to]?.id) || /pa(y|id)|buy|bought|spen|sell|sold|fund|invest|purchas|financ/i.test(a.w || ""));
  if (L < 24) return null;
  const ang = (Math.atan2(uy, ux) * 180) / Math.PI;
  return <g transform={`translate(${x0} ${y0}) rotate(${ang})`}><line x2={Math.max(0, end - 14)} stroke={c} strokeWidth={a.a === "join" ? 12 : 16} strokeLinecap="round" strokeDasharray={a.a === "join" ? "2 24" : undefined} opacity={0.9} />{a.a !== "join" && <path d={`M${end - 34} -28 L${end} 0 L${end - 34} 28`} fill="none" stroke={c} strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" />}{q > 0.6 && [0, 1, 2].map((i) => { const z = (t * 1.1 + i / 3) % 1; return <g key={i} transform={`translate(${z * L} 0) rotate(${-ang})`} opacity={Math.min(1, z * 6, (1 - z) * 6)}>{money ? <Coin r={24} /> : <circle r={11} fill={GOLD} />}</g>; })}</g>;
};

const Shot: React.FC<{ shot: any; t: number; end: number }> = ({ shot, t, end }) => {
  const [bg, blob] = PAGES[shot.tone % PAGES.length], dark = bg === INK, z = mix(1, ZOOM, Math.max(0, Math.min(1, (t - shot.t) / Math.max(1, end - shot.t)))), d = (t - shot.t) * 14;
  return <g><rect width={1920} height={1080} fill={bg} /><circle cx={260 + d} cy={210} r={300} fill={blob} opacity={0.75} /><circle cx={1690 - d} cy={860} r={360} fill={blob} opacity={0.75} />{shot.layout === "stage" && <rect y={GROUND} width={1920} height={1080 - GROUND} fill={dark ? "#334155" : "#D8E1EA"} />}
    <g transform={`translate(960 500) scale(${z}) translate(-960 -500)`}>
      {shot.acts.filter((a: any) => a.to !== undefined).map((a: any, i: number) => <Arrow key={i} shot={shot} a={a} t={t} dark={dark} />)}
      {shot.slots.map((s: any, i: number) => { const since = s.words && s.words.length ? s.words[0].t : s.t; if (t < since) return null; const p = at(shot, i, t); return <g key={i} transform={`translate(${p.x} ${p.y}) scale(${p.s})`}><Slot s={s} i={i} t={t} drop={sink(p)} acts={shot.acts.filter((a: any) => a.on === i && a.to === undefined)} /></g>; })}
    </g></g>;
};

const Caption: React.FC<{ rows: any[]; t: number; accent: string; dark: boolean }> = ({ rows, t, accent, dark }) => {
  let i = 0; for (let k = 0; k < rows.length; k++) if (t >= rows[k].words[0].t - 0.08) i = k;
  const row = rows[i]; if (!row) return null;
  const chars = row.words.map((w: any) => w.w).join(" ").length, size = Math.min(46, 1560 / (chars * 0.66));
  return <div style={{ position: "absolute", left: 0, right: 0, bottom: 34, display: "flex", justifyContent: "center", fontFamily: SANS, fontWeight: 800, fontSize: size }}><div style={{ display: "flex", gap: 4, background: dark ? "#1E293B" : "#fff", borderRadius: 22, padding: "10px 20px", boxShadow: "0 6px 24px rgba(15,23,42,.18)", whiteSpace: "nowrap" }}>{row.words.map((w: any, k: number) => { const said = t >= w.t - 0.05, now = said && t < (row.words[k + 1] ? row.words[k + 1].t : w.e + 0.15) - 0.05; return <span key={k} style={{ padding: "4px 10px", borderRadius: 12, background: now ? accent : "transparent", color: now ? "#fff" : said ? (dark ? "#fff" : INK) : dark ? "#94A3B8" : "#7C8BA1" }}>{w.w}</span>; })}</div></div>;
};

const useFonts = () => {
  const [h] = useState(() => delayRender("word-motion fonts"));
  useEffect(() => { new FontFace("Montserrat", `url(${staticFile("fonts/montserrat-var.ttf")})`, { weight: "100 900" }).load().then((l) => (document as any).fonts.add(l)).catch(() => undefined).finally(() => continueRender(h)); }, [h]);
};

export const WordMotion: React.FC<any> = (props) => {
  useFonts();
  const t = useCurrentFrame() / 30, shots: any[] = props?.scenes || [], theme = props?.theme || {}, total = (Number(props?.totalMs) || 1000) / 1000;
  const accent = /^#[0-9a-fA-F]{6}$/.test(String(theme.accent || "")) ? theme.accent : TEAL;
  if (!shots.length) return <AbsoluteFill style={{ background: "#fff" }} />;
  let i = 0; for (let k = 0; k < shots.length; k++) if (t >= shots[k].t - 0.001) i = k;
  const shot = shots[i], end = shots[i + 1]?.t ?? total, q = i ? go(t, shot.t, 0.24, out3) : 1, side = i % 3 === 2, dark = PAGES[shot.tone % PAGES.length][0] === INK;
  let ch: any = null; for (let k = i; k >= 0 && !ch; k--) if (shots[k].chapter) ch = { ...shots[k].chapter, t: shots[k].t };
  const tag = ch && t < ch.t + 4 ? ch : null, w = tag ? String(tag.title).length * 21 + 118 : 0, tq = tag ? go(t, tag.t + 0.1, 0.35) * (1 - go(t, tag.t + 3.6, 0.35)) : 0;
  return <AbsoluteFill style={{ background: PAGES[shot.tone % PAGES.length][0] }}>
    <svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{ position: "absolute" }}>
      {q < 1 && <g transform={side ? `translate(0 ${-1080 * q})` : `translate(${-1920 * q} 0)`}><Shot shot={shots[i - 1]} t={t} end={shot.t} /></g>}
      <g transform={q < 1 ? (side ? `translate(0 ${1080 * (1 - q)})` : `translate(${1920 * (1 - q)} 0)`) : undefined}><Shot shot={shot} t={t} end={end} /></g>
      <rect width={1920 * Math.min(1, t / total)} height={9} fill={accent} />
      {tag && <g transform={`translate(${mix(-w - 80, 56, tq)} 34)`}><rect width={w} height={70} rx={35} fill={INK} /><circle cx={35} cy={35} r={27} fill={accent} /><Txt x={35} y={46} size={31} fill="#fff">{tag.no}</Txt><Txt x={78} y={47} size={34} w={800} fill="#fff" textAnchor="start">{tag.title}</Txt></g>}
      {theme.badge && <g><rect x={1800} y={32} width={72} height={72} rx={17} fill={accent} /><Txt x={1836} y={78} size={fit(theme.badge, 62, 28)} fill="#fff">{theme.badge}</Txt></g>}
    </svg>
    <Caption rows={props?.captions || []} t={t} accent={accent} dark={dark} />
    {(props?.lines || []).map((l: any, k: number) => (l && l.audio ? <Sequence key={k} from={Math.round(((l.startMs || 0) / 1000) * 30)} durationInFrames={Math.max(1, Math.round((((l.ms || 4000) + 600) / 1000) * 30))}><Audio src={staticFile(l.audio)} /></Sequence> : null))}
    {props?.music ? <Audio src={staticFile(props.music)} volume={0.1} loop /> : null}
  </AbsoluteFill>;
};
