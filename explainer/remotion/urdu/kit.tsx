import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, interpolate, Easing, delayRender, continueRender, cancelRender} from 'remotion';
import {ep} from './props';

export const THEMES = {
  archive: {bg: '#15171C', glow: '#20232B', floor: '#101116', surf: '#22252D', line: '#363A45', text: '#ECE5D3', mute: '#A8A193', brass: '#C8A15A', brassDark: '#8E6D34', red: '#EF767A', green: '#74C69D', card: '#EDE4CC', ink: '#2A241A', light: 0.10},
  notebook: {bg: '#F1EADB', glow: '#FBF7EE', floor: '#E2D8C2', surf: '#E4DBC7', line: '#CDC2AB', text: '#1D2433', mute: '#5B6170', brass: '#B4481E', brassDark: '#7F3012', red: '#B3261E', green: '#1B7F4B', card: '#FFFFFF', ink: '#1D2433', light: 0.10},
  dusk: {bg: '#10262B', glow: '#1A3A41', floor: '#0B1C20', surf: '#1B3A41', line: '#2F525A', text: '#F4EDE1', mute: '#9DB5B5', brass: '#F2A65A', brassDark: '#A8662A', red: '#FF8A80', green: '#8FD9A8', card: '#F6EAD7', ink: '#16292D', light: 0.12},
};
export const C = THEMES[ep.theme as keyof typeof THEMES];
export const FPS = 30;
if (typeof document !== 'undefined') {
  const h = delayRender('fonts');
  Promise.all(([['Nas', 'Nastaliq.ttf', '400 700', 'normal'], ['Mono', 'PlexMono-Medium.ttf', '500', 'normal'], ['Atk', 'Atkinson.ttf', '200 800', 'normal'], ['Barlow', 'BarlowCondensed-Bold.ttf', '700', 'normal']] as const)
    .map(([f, u, weight, style]) => new FontFace(f, `url(${staticFile('fonts/' + u)})`, {weight, style}).load().then(x => document.fonts.add(x))))
    .then(() => continueRender(h)).catch(cancelRender);
}

// ---- time: every scene gets the moments its cue words are spoken ----
export type W = {w: string; s: number; e: number};
export type Sc = {type: string; start: number; end: number; cues: Record<string, number>; words: W[]; audio?: {from: number; to: number; at: number}; [k: string]: any};
export const NEVER = 1e6;
export const cue = (S: Sc, name: string) => S.cues[name] ?? NEVER;
export const useT = () => useCurrentFrame() / FPS;
export const out3 = Easing.out(Easing.cubic);
export const p = (t: number, from: number, dur = 0.45, ease: (n: number) => number = out3) =>
  interpolate(t, [from, from + dur], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease});
export const pop = (t: number, from: number, dur = 0.45) => p(t, from, dur, Easing.out(Easing.back(1.6)));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export const Rise: React.FC<{t: number; from: number; y?: number; style?: React.CSSProperties; children: React.ReactNode}> = ({t, from, y = 26, style, children}) => {
  const k = p(t, from);
  return <div style={{opacity: k, transform: `translateY(${(1 - k) * y}px)`, ...style}}>{children}</div>;
};
export const Mono: React.FC<{children: React.ReactNode; size?: number; color?: string; style?: React.CSSProperties}> = ({children, size = 26, color = C.mute, style}) =>
  <div style={{fontFamily: 'Mono', fontSize: size, color, letterSpacing: 1, ...style}}>{children}</div>;
export const U: React.FC<{size: number; color?: string; w?: number; lh?: number; style?: React.CSSProperties; children: React.ReactNode}> = ({size, color = C.text, w = 400, lh = 2.05, style, children}) =>
  <div dir="rtl" style={{fontFamily: 'Nas, Atk', fontSize: size, fontWeight: w, color, lineHeight: lh, whiteSpace: 'nowrap', ...style}}>{children}</div>;
export const right = (r: number, top: number, width?: number): React.CSSProperties => ({position: 'absolute', right: r, top, width});
export const abs = (left: number, top: number, width?: number, height?: number): React.CSSProperties => ({position: 'absolute', left, top, width, height});

// ---- a person, drawn in code ----
type Look = {skin: string; hair: string; top: string; style: 0 | 1 | 2 | 3 | 4};
export const cast: Look[] = [
  {skin: '#D9A77F', hair: '#2B2430', top: '#7A2E2E', style: 0},
  {skin: '#8D5B3F', hair: '#17151A', top: '#C8A15A', style: 1},
  {skin: '#EBC6A4', hair: '#8A4B2A', top: '#3F6B66', style: 4},
  {skin: '#B97F58', hair: '#26202A', top: '#5D6B4A', style: 3},
];
export const Person: React.FC<{who: Look; look?: number; up?: number; hand?: number; fidget?: number; mouth?: number; t: number; seed?: number}> =
  ({who, look = 0, up = 0, hand = 0, fidget, mouth = 0, t, seed = 0}) => {
    const blinkT = (t + seed * 1.3) % 3.4, lid = blinkT < 0.14 ? Math.sin((blinkT / 0.14) * Math.PI) : 0;
    const breathe = Math.sin(t * 1.6 + seed) * 3, turn = look * 13;
    const hx = mix(96, 47, hand), hy = mix(fidget === undefined ? 480 : 300, 118, hand) + (fidget ?? 0) * Math.sin(t * 24) * 7;
    const open = Math.max(0, mouth);
    return (
      <g>
        <path d={`M-175 400 C-175 270 -120 ${232 + breathe} -48 ${218 + breathe} L48 ${218 + breathe} C120 ${232 + breathe} 175 270 175 400 Z`} fill={who.top} />
        <path d={`M-48 ${218 + breathe} Q0 262 48 ${218 + breathe} L40 206 L-40 206 Z`} fill="#0003" />
        <rect x={-34} y={130} width={68} height={104} rx={30} fill={who.skin} /><path d="M-34 168 Q0 198 34 168 L34 184 Q0 212 -34 184Z" fill="#0002" />
        <g transform={`translate(${turn * 0.5} ${breathe * 0.6}) rotate(${look * 4})`}>
          {who.style === 1 && <circle cx={0} cy={15} r={132} fill={who.hair} />}
          {who.style === 2 && <path d="M-108 20 C-120 -130 120 -130 108 20 L118 190 Q70 210 70 150 L-70 150 Q-70 210 -118 190Z" fill={who.hair} />}
          <ellipse cx={-88 + turn * 0.3} cy={42} rx={15} ry={22} fill={who.skin} /><ellipse cx={88 + turn * 0.3} cy={42} rx={15} ry={22} fill={who.skin} />
          {who.style === 4 && <path d="M-122 40 C-134 -148 134 -148 122 40 C124 130 150 190 128 236 L-128 236 C-150 190 -124 130 -122 40Z" fill="#C8A15A" />}
          <path d="M-86 20 C-90 -86 90 -86 86 20 C88 104 48 152 0 152 C-48 152 -88 104 -86 20Z" fill={who.skin} />
          {who.style === 0 && <path d="M-92 18 C-112 -116 104 -128 92 18 C78 -20 58 -40 20 -40 C-24 -34 -74 -34 -92 18Z" fill={who.hair} />}
          {who.style === 1 && <path d="M-88 14 C-94 -90 94 -90 88 14 C60 -46 -60 -46 -88 14Z" fill={who.hair} />}
          {who.style === 2 && <path d="M-90 24 C-96 -98 96 -98 90 24 C74 -14 40 -46 -10 -48 C-30 -20 -70 -6 -90 24Z" fill={who.hair} />}
          {who.style === 4 && <><path d="M-88 22 C-92 -84 92 -84 88 22 C72 -26 40 -50 0 -56 C-40 -50 -72 -26 -88 22Z" fill={who.hair} /><path d="M-122 40 C-134 -148 134 -148 122 40 L96 60 C104 -106 -104 -106 -96 60Z" fill="#DDB870" /></>}
          {who.style === 3 && <><path d="M-90 6 C-94 -96 94 -96 90 6 C70 -34 -70 -34 -90 6Z" fill={who.hair} /><path d="M-84 60 C-80 168 80 168 84 60 C70 98 40 92 0 90 C-40 92 -70 98 -84 60Z" fill={who.hair} /></>}
          {[-1, 1].map(s => (
            <g key={s} transform={`translate(${s * 36 + turn} 32)`}>
              <ellipse rx={20} ry={14 * (1 - lid) + 0.5} fill="#FBF7EC" />
              <circle cx={look * 11} cy={-up * 7} r={8.5} fill="#1B1820" opacity={1 - lid} />
              <circle cx={look * 11 + 3} cy={-up * 7 - 3} r={2.6} fill="#fff" opacity={1 - lid} />
              <path d={`M-22 ${-24 - up * 4} Q0 ${-34 - up * 5} 22 ${-24 - up * 4}`} stroke={who.hair} strokeWidth={7} fill="none" strokeLinecap="round" />
            </g>))}
          <path d={`M${turn * 1.3} 42 q${8 + look * 6} 22 -4 28`} stroke="#0004" strokeWidth={5} fill="none" strokeLinecap="round" />
          <ellipse cx={turn} cy={104} rx={20 - open * 3} ry={3 + open * 11} fill="#5B2323" />
        </g>
        <path d={`M150 420 Q${mix(190, 178, hand)} ${mix(350, 262, hand)} ${hx + 12} ${hy + 22}`} stroke={who.top} strokeWidth={62} fill="none" strokeLinecap="round" />
        <circle cx={hx} cy={hy} r={31} fill={who.skin} />
        {[0, 1, 2].map(i => <path key={i} d={`M${hx - 8 + i * 10} ${hy - 10} l-7 -31`} stroke={who.skin} strokeWidth={14} strokeLinecap="round" />)}
      </g>);
  };
// the mouth follows the narration only while a word is spoken
export const talking = (t: number, S: Sc) => S.words.some(w => t >= w.s && t <= w.e) ? 0.35 + 0.5 * Math.abs(Math.sin(t * 17)) : 0;

export const Eye: React.FC<{look: number; lid?: number; r?: number}> = ({look, lid = 0}) => (
  <g>
    <clipPath id="eyeclip"><path d={`M-330 0 Q0 ${-300 * (1 - lid)} 330 0 Q0 ${260 * (1 - lid)} -330 0Z`} /></clipPath>
    <g clipPath="url(#eyeclip)">
      <rect x={-340} y={-200} width={680} height={400} fill="#EFE8D7" />
      <g transform={`translate(${look * 150} -6)`}>
        <circle r={112} fill="#6B4E26" /><circle r={104} fill={C.brass} />
        {Array.from({length: 48}, (_, i) => <path key={i} d={`M0 ${-52 - (i % 3) * 5} L0 -100`} transform={`rotate(${i * 7.5})`} stroke="#6B4E26" strokeWidth={4} opacity={0.6} />)}
        <circle r={50} fill="#101116" /><circle cx={24} cy={-30} r={17} fill="#fff" />
      </g>
      <path d="M-340 -210 H340 V-90 Q0 -230 -340 -20Z" fill="#0000001f" />
    </g>
    <path d={`M-330 0 Q0 ${-300 * (1 - lid)} 330 0`} stroke={ep.theme === "notebook" ? C.ink : C.text} strokeWidth={9} fill="none" strokeLinecap="round" />
    <path d={`M-330 0 Q0 ${260 * (1 - lid)} 330 0`} stroke={C.mute} strokeWidth={4} fill="none" strokeLinecap="round" />
  </g>);

// ---- library card: where the fact comes from ----
export const Cite: React.FC<{t: number; from: number; who: string; title: string; info: string; left?: number; top?: number}> = ({t, from, who, title, info, left = 110, top = 640}) => {
  const k = pop(t, from, 0.55);
  return (
    <div style={{...abs(left, top, 530), background: '#EDE4CC', color: '#2A241A', padding: '24px 30px 22px', borderRadius: 6, opacity: Math.min(1, k * 1.5), transform: `translateY(${(1 - k) * 90}px) rotate(${mix(5, -1.4, k)}deg)`, boxShadow: '0 16px 0 #0004'}}>
      <div style={{position: 'absolute', left: 0, right: 0, top: 68, height: 2, background: '#B4533F'}} />
      <U size={24} color="#6B4E16" lh={1.5} style={{marginTop: -10}}>حوالہ</U>
      <div style={{fontFamily: 'Atk', fontWeight: 650, fontSize: 32, marginTop: 24, lineHeight: 1.12}}>{who}</div>
      <div style={{fontFamily: 'Atk', fontStyle: 'italic', fontSize: 28, marginTop: 4, lineHeight: 1.15}}>{title}</div>
      <Mono size={21} color="#5D5340" style={{marginTop: 12, letterSpacing: 0}}>{info}</Mono>
    </div>);
};

export const bell = (cx: number) => { let d = ''; for (let i = 0; i <= 80; i++) { const x = -420 + i * 10.5; d += `${i ? 'L' : 'M'}${(cx + x).toFixed(1)} ${(400 - 330 * Math.exp(-(x * x) / (2 * 135 * 135))).toFixed(1)}`; } return d; };
