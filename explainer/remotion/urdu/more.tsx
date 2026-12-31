// Scene kinds added after the approved kit (docs/superpowers/specs/2026-12-29-urdu-psychology-template.md): same colours, letters and drawing parts.
import React from 'react';
import {AbsoluteFill, Easing} from 'remotion';
import {C, U, Mono, Rise, Person, Cite, cast, talking, p, pop, mix, right, abs, useT, cue, type Sc} from './kit';
type F = React.FC<{S: Sc}>;
const NAS = 'Nas, Atk', sweep = Easing.inOut(Easing.quad);
const Svg: React.FC<{children: React.ReactNode; o?: number}> = ({children, o = 1}) => <svg viewBox="0 0 1920 1080" style={{position: 'absolute', opacity: o}}>{children}</svg>;
const Tx: React.FC<{x: number; y: number; size?: number; fill?: string; o?: number; w?: number; f?: string; children: React.ReactNode}> = ({x, y, size = 40, fill = C.text, o = 1, w = 400, f = NAS, children}) => <text direction={typeof children === 'string' && /[\u0600-\u06FF]/.test(children) ? 'rtl' : undefined} x={x} y={y} textAnchor="middle" direction="rtl" fontFamily={f} fontWeight={w} fontSize={size} fill={fill} opacity={o}>{children}</text>;
export const Num: React.FC<{size: number; color?: string; style?: React.CSSProperties; children: React.ReactNode}> = ({size, color = C.text, style, children}) => <div dir="ltr" style={{fontFamily: 'Barlow', fontSize: size, lineHeight: 0.95, color, ...style}}>{children}</div>;
const Floor = () => <rect x={0} y={885} width={1920} height={195} fill={C.floor} />;
const Big: React.FC<{t: number; from: number; children: React.ReactNode; size?: number; top?: number}> = ({t, from, children, size = 116, top = 300}) => <Rise t={t} from={from} style={abs(0, top, 1920)}><U size={size} w={700} color={C.brass} style={{textAlign: 'center'}}>{children}</U></Rise>;

// ---- a brain from the side: forehead left, back of the head right ----
const LOBES = { // front = moving, top = touch, back = seeing, side = hearing
  front: 'M-20 -190C-150 -215 -290 -130 -300 -10C-305 60 -260 100 -190 95C-130 90 -90 60 -60 30C-30 -20 -10 -90 -20 -190Z',
  top: 'M-10 -192C90 -215 200 -170 250 -80C210 -50 170 -30 130 -10C70 10 10 30 -50 30C-20 -30 0 -100 -10 -192Z',
  back: 'M255 -72C310 0 310 90 240 130C200 150 160 130 150 95C140 60 135 20 138 -4C180 -25 220 -45 255 -72Z',
  side: 'M-52 40C20 40 80 20 128 4C128 50 135 90 145 110C100 160 -20 180 -110 160C-170 145 -190 115 -180 103C-130 100 -85 70 -52 40Z',
};
export type Lobe = keyof typeof LOBES;
export const Brain: React.FC<{lit?: Partial<Record<Lobe, number>>; share?: number; base?: string; on?: string}> = ({lit = {}, share, base = '#D9A9A0', on = C.brass}) => (<g>
  <path d="M85 150C78 210 92 250 105 285L150 285C148 240 150 205 165 170Z" fill={base} /><ellipse cx={178} cy={158} rx={92} ry={52} fill={base} stroke={C.bg} strokeWidth={9} /><path d="M100 150H255M106 172H246" stroke={C.bg} strokeWidth={5} opacity={0.5} />
  {(Object.keys(LOBES) as Lobe[]).map(k => <g key={k}><path d={LOBES[k]} fill={base} stroke={C.bg} strokeWidth={9} strokeLinejoin="round" /><path d={LOBES[k]} fill={on} opacity={lit[k] ?? 0} stroke={C.bg} strokeWidth={9} strokeLinejoin="round" /></g>)}
  {share !== undefined && <><clipPath id="share"><rect x={-310} y={-220} width={620 * share} height={420} /></clipPath><g clipPath="url(#share)">{(Object.keys(LOBES) as Lobe[]).map(k => <path key={k} d={LOBES[k]} fill={on} stroke={C.bg} strokeWidth={9} />)}</g></>}
  <path d="M-250 -40C-210 -70 -180 -30 -140 -60M-215 -110C-170 -130 -150 -90 -105 -120M-240 40C-200 20 -170 60 -120 30M20 -140C60 -120 80 -160 130 -130M30 -70C70 -50 110 -90 170 -80M175 20C205 10 220 45 260 30M-90 100C-50 80 -10 120 40 95M185 80C210 70 230 95 250 80" stroke={C.bg} strokeWidth={10} fill="none" strokeLinecap="round" opacity={0.55} />
</g>);
const Flame: React.FC<{t: number}> = ({t}) => <g transform={`scale(${1 + Math.sin(t * 9) * 0.03} ${1 + Math.sin(t * 7) * 0.05})`}><path d="M0 -210C30 -110 150 -60 130 70C118 160 60 200 0 200C-60 200 -128 160 -132 70C-136 0 -80 -30 -70 -100C-40 -80 -28 -50 -25 -20C10 -60 20 -130 0 -210Z" fill={C.red} /><path d="M5 -40C20 20 75 40 65 110C58 160 30 180 0 180C-34 180 -66 158 -66 110C-66 70 -35 55 -30 20C-12 35 -8 50 -6 66C10 40 14 0 5 -40Z" fill={C.brass} /></g>;
const Book: React.FC<{t: number}> = ({t}) => <g><path d="M0 -110C-70 -160 -190 -160 -250 -130V130C-190 100 -70 100 0 150C70 100 190 100 250 130V-130C190 -160 70 -160 0 -110Z" fill={C.card} stroke={C.brass} strokeWidth={14} strokeLinejoin="round" /><path d="M0 -110V150" stroke={C.brassDark} strokeWidth={10} />{[-60, -10, 40].map(y => <path key={y} d={`M-205 ${y}C-160 ${y - 20} -90 ${y - 16} -45 ${y + 8}M205 ${y}C160 ${y - 20} 90 ${y - 16} 45 ${y + 8}`} stroke={C.line} strokeWidth={9} fill="none" strokeLinecap="round" />)}<path d={`M0 -110C${mix(70, -70, (t * 0.7) % 1)} -165 ${mix(190, -190, (t * 0.7) % 1)} -165 ${mix(250, -250, (t * 0.7) % 1)} -130`} stroke={C.brass} strokeWidth={8} fill="none" /></g>;
const Hands: React.FC<{t: number}> = ({t}) => { const d = Math.sin(t * 2) * 8; return <g><g transform={`translate(${-d} 0)`}><rect x={-330} y={-46} width={200} height={92} rx={20} fill={cast[0].top} /><path d="M-140 -40H-40C0 -40 40 -20 60 10L20 44H-140Z" fill={cast[0].skin} /></g><g transform={`translate(${d} 0)`}><rect x={130} y={-46} width={200} height={92} rx={20} fill={cast[2].top} /><path d="M140 40H20C-20 40 -60 20 -80 -14C-60 -40 -30 -30 0 -10L40 -40H140Z" fill={cast[2].skin} stroke={C.bg} strokeWidth={6} /></g></g>; };
export const SYMBOLS: Record<string, (t: number) => React.ReactNode> = {brain: () => <g transform="translate(0 -20) scale(0.95)"><Brain /></g>, flame: t => <g transform="scale(0.95)"><Flame t={t} /></g>, book: t => <Book t={t} />, hand: t => <Hands t={t} />,
  moon: t => <g><path d="M70 -190A200 200 0 1 0 190 70A165 165 0 0 1 70 -190Z" fill={C.brass} />{[[150, -120, 9], [215, -30, 6], [95, -40, 7]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r + Math.sin(t * 3 + i) * 2} fill={C.text} />)}</g>,
  coin: t => <g transform={`scale(${Math.cos(t * 1.4) * 0.12 + 0.88} 1)`}><circle r={180} fill={C.brassDark} /><circle r={160} fill={C.brass} /><circle r={132} fill="none" stroke={C.brassDark} strokeWidth={6} strokeDasharray="5 14" /><text textAnchor="middle" y={52} fontFamily="Barlow" fontSize={150} fill={C.bg}>Rs</text></g>};

// only a small part of the brain glows
const BrainTen: F = ({S}) => {
  const t = useT(), a = cue(S, 'ten'), r = cue(S, 'rest'), q = cue(S, 'punch'), k = p(t, a, 0.8), z = p(t, q, 0.4), nap = t > r && t < q;
  return (<AbsoluteFill><div style={{opacity: 1 - z * 0.85}}><Svg><g transform={`translate(600 ${430 + Math.sin(t * 1.5) * 6}) scale(${1.35 * pop(t, S.start - 0.3, 0.5)})`}><Brain share={k * S.n / 100} /></g>
    {nap && [0, 1, 2].map(i => { const u = ((t - r) * 0.6 + i / 3) % 1; return <text key={i} x={880 + u * 90} y={260 - u * 170} fontFamily="Barlow" fontSize={50 + u * 50} fill={C.mute} opacity={Math.sin(u * Math.PI)}>z</text>; })}</Svg>
    <div style={{...right(150, 110), textAlign: 'right', opacity: p(t, a - 0.1, 0.2)}}><Num size={360} color={C.brass}>{Math.round(S.n * k)}%</Num></div>
    <Rise t={t} from={r} style={right(150, 480)}><U size={76}>{S.rest[0]}<br />{S.rest[1]}</U></Rise></div><Big t={t} from={q} size={130}>{S.punch}</Big></AbsoluteFill>);
};
// an old page and what it really says
const Letter: F = ({S}) => {
  const t = useT(), y = cue(S, 'year'), w = cue(S, 'who'), x = cue(S, 'text'), z = cue(S, 'twist'), k = pop(t, S.start, 0.5);
  return (<AbsoluteFill><div style={{...abs(150, 90, 880, 640), background: C.card, borderRadius: 10, boxShadow: '0 22px 0 #0004', opacity: Math.min(1, k * 1.5), transform: `rotate(${mix(-6, -1.5, k)}deg)`}}>
      <div style={{position: 'absolute', left: 60, right: 60, top: 70, height: 4, background: C.brass}} />
      <div style={abs(50, 95, 780)}>{S.quote.map((q: string, i: number) => <Rise key={q} t={t} from={x + i * 0.55}><U size={74} w={i === 1 ? 700 : 400} lh={2.1} color={i === 1 ? '#8E2F2F' : C.ink} style={{textAlign: 'center'}}>{S.marks && i === 0 ? '”' : ''}{q}{S.marks && i === S.quote.length - 1 ? '“' : ''}</U></Rise>)}</div></div>
    <Rise t={t} from={y - 0.1} style={right(140, 80)}><Num size={230} color={C.brass}>{S.year}</Num></Rise><Rise t={t} from={w} style={right(140, 310)}><U size={62} w={600}>{S.who[0]}</U><U size={40} color={C.mute} lh={1.7}>{S.who[1]}</U></Rise>
    <Rise t={t} from={z} style={right(140, 610)}><div style={{border: `8px solid ${C.red}`, borderRadius: 16, padding: '0 34px 12px'}}><U size={56} w={700} color={C.red}>{S.twist}</U></div></Rise></AbsoluteFill>);
};
// two shares of one whole
const Rings: F = ({S}) => {
  const t = useT(), ring = (x: number, d: any, at: number, col: string) => { const k = p(t, at - 0.1, 1), L = 2 * Math.PI * 170; return <g opacity={p(t, S.start + 0.1, 0.4)}><circle cx={x} cy={390} r={170} fill="none" stroke={C.line} strokeWidth={56} /><circle cx={x} cy={390} r={170} fill="none" stroke={col} strokeWidth={56} strokeDasharray={`${L * d.n / 100 * k} ${L}`} transform={`rotate(-90 ${x} 390)`} /><text x={x} y={430} textAnchor="middle" fontFamily="Barlow" fontSize={118} fill={col} opacity={p(t, at - 0.1, 0.2)}>≈{Math.round(d.n * k)}%</text><Tx x={x} y={665} size={52} o={p(t, S.start + 0.3)}>{d.label}</Tx></g>; };
  return (<AbsoluteFill><Rise t={t} from={S.start} style={right(130, 10)}><U size={70}>{S.head}</U></Rise><Svg>{ring(1420, S.a, cue(S, 'a'), C.text)}{ring(900, S.b, cue(S, 'b'), C.brass)}
    <g transform="translate(340 320) scale(0.72)" opacity={p(t, S.start, 0.4)}><Brain lit={{front: p(t, cue(S, 'b'), 0.6), top: p(t, cue(S, 'b'), 0.8), side: p(t, cue(S, 'b'), 1), back: p(t, cue(S, 'b'), 1.2)}} /></g></Svg>
    <Rise t={t} from={cue(S, 'line')} style={right(150, 735)}><U size={62}>{S.line[0]}<span style={{color: C.brass, fontWeight: 700}}>{S.line[1]}</span></U></Rise>{S.cite && <Cite t={t} from={cue(S, 'b') + 1.2} who={S.cite[0]} title={S.cite[1]} info={S.cite[2]} top={655} left={75} />}</AbsoluteFill>);
};
// each job lights its own part, then all of it
const BrainMap: F = ({S}) => {
  const t = useT(), at = [0, 1, 2, 3].map(i => cue(S, 'p' + i)), all = cue(S, 'all'), ni = S.cues.night ?? 1e6, ord: Lobe[] = ['back', 'side', 'front', 'top'], a = p(t, all, 0.6), n = p(t, ni, 0.6);
  const glow = 0.86 + 0.14 * Math.sin(t * 4), lit = Object.fromEntries(ord.map((l, i) => [l, Math.max(a * glow, p(t, at[i], 0.25) * (i < 3 ? 1 - p(t, at[i + 1], 0.4) * 0.6 : 1 - p(t, at[i] + 1.4, 0.5) * 0.6))]));
  const spot = [[1400, 480], [900, 760], [420, 250], [1240, 130]];
  return (<AbsoluteFill><Svg><g opacity={n}>{Array.from({length: 26}, (_, i) => <circle key={i} cx={(i * 397) % 1900} cy={30 + (i * 211) % 700} r={3 + (i % 3)} fill={C.text} opacity={0.3 + 0.4 * Math.abs(Math.sin(t * 1.5 + i))} />)}<path d="M330 560A95 95 0 1 0 430 690A78 78 0 1 1 330 560Z" fill={C.brass} /></g>
    <g transform="translate(900 420) scale(1.3)" opacity={p(t, S.start - 0.2, 0.3)}><Brain lit={lit} /></g>
    {S.parts.map((x: string, i: number) => { const k = pop(t, at[i], 0.35); return <g key={x} transform={`translate(${spot[i][0]} ${spot[i][1]}) scale(${k})`} opacity={1 - a}><rect x={-135} y={-62} width={270} height={124} rx={62} fill={C.card} /><Tx x={0} y={16} size={52} w={600} fill={C.ink}>{x}</Tx></g>; })}</Svg>
    <Rise t={t} from={all} style={right(90, 640)}><U size={66} w={700} color={C.brass}>{S.all}</U></Rise><Rise t={t} from={ni} style={right(90, 765)}><U size={44} color={C.mute}>{S.night}</U></Rise></AbsoluteFill>);
};
// a person beats a pillow
const Boil: F = ({S}) => {
  const t = useT(), h = cue(S, 'hit'), q = cue(S, 'punch'), z = p(t, q, 0.4), beat = t > h && t < q ? Math.max(0, Math.sin((t - h) * 9)) : 0, heat = p(t, S.start, 1);
  return (<AbsoluteFill><div style={{opacity: 1 - z * 0.85}}><Svg><path d="M530 0H730L1100 900H160Z" fill={C.red} opacity={0.07 + 0.05 * beat} />
      {[0, 1, 2, 3].map(i => { const u = ((t * 0.8) + i / 4) % 1; return <path key={i} d={`M${440 + i * 95} ${200 - u * 150}q26 -26 0 -52q-26 -26 0 -52`} stroke={C.red} strokeWidth={12} fill="none" strokeLinecap="round" opacity={heat * Math.sin(u * Math.PI) * 0.9} />; })}
      <g transform={`translate(${590 + beat * 10} 400) scale(1.3)`}><Person who={cast[S.who]} t={t} look={0.5} hand={0} mouth={Math.max(beat * 0.9, 0.2)} /><path d="M-62 -6L-16 12M62 -6L16 12" stroke={cast[S.who].hair} strokeWidth={9} strokeLinecap="round" transform="translate(6 -8)" /></g>
      <g transform={`translate(900 700) scale(${1 + beat * 0.06} ${1 - beat * 0.2})`}><path d="M-170 -90C-120 -110 120 -110 170 -90C190 -40 190 40 170 90C120 110 -120 110 -170 90C-190 40 -190 -40 -170 -90Z" fill={C.card} stroke={C.line} strokeWidth={6} /><path d="M-120 -40C-60 -20 60 -20 120 -40" stroke={C.line} strokeWidth={6} fill="none" /></g>
      <g transform={`translate(${mix(800, 890, beat)} ${mix(480, 610, beat)})`}><circle r={62} fill={cast[S.who].skin} /><path d="M-36 -10H36M-34 14H34" stroke="#0004" strokeWidth={6} /></g>
      {beat > 0.8 && [0, 1, 2, 3, 4].map(i => <path key={i} d="M0 -90V-140" transform={`translate(900 610) rotate(${-80 + i * 40})`} stroke={C.brass} strokeWidth={10} strokeLinecap="round" />)}<Floor /></Svg>
    <div style={right(140, 130, 700)}>{S.tags.map(([c, s]: string[]) => { const k = pop(t, cue(S, c), 0.35); return <div key={s} dir="rtl" style={{display: 'flex', alignItems: 'center', gap: 30, height: 160, opacity: Math.min(1, k), transform: `translateX(${(1 - k) * 60}px)`}}><div style={{width: 26, height: 26, borderRadius: 13, background: C.red}} /><U size={66}>{s}</U></div>; })}</div></div>
    <Big t={t} from={q} size={140}>{S.punch}</Big></AbsoluteFill>);
};
// two kinds of things to do, one thermometer
const Gauge: F = ({S}) => {
  const t = useT(), down = cue(S, 'down'), late = p(t, down - 0.2, 0.4), fall = cue(S, 'fall'), flat = cue(S, 'flat'), lvl = mix(0.78, 0.3, p(t, fall - 0.2, 1.1, sweep)) + (t > cue(S, 'up') && t < flat ? Math.sin(t * 7) * 0.02 : 0), H = 520, col = lvl > 0.55 ? C.red : C.green;
  const list = (xs: string[], c: string, o: number, tone: string) => <div style={{...right(140, 190, 900), opacity: o}}>{xs.map((x, i) => { const k = pop(t, cue(S, c + i), 0.35); return <div key={x} dir="rtl" style={{display: 'flex', alignItems: 'center', gap: 30, height: 138, opacity: Math.min(1, k), transform: `translateX(${(1 - k) * 60}px)`}}><div style={{width: 30, height: 30, borderRadius: 15, background: tone}} /><U size={66}>{x}</U></div>; })}</div>;
  const o1 = 1 - late;
  return (<AbsoluteFill><div style={{...right(140, 20), opacity: p(t, cue(S, 'up') - 0.2) * o1}}><U size={74} w={600} color={C.red}>{S.titles[0]}</U></div><div style={{...right(140, 20), opacity: late}}><U size={74} w={600} color={C.green}>{S.titles[1]}</U></div>
    {list(S.up, 'u', o1, C.red)}{list(S.down, 'd', late, C.green)}
    <Svg><g transform="translate(470 110)" opacity={p(t, S.start, 0.4)}><rect x={-62} y={-20} width={124} height={H + 80} rx={62} fill={C.surf} stroke={C.line} strokeWidth={8} /><circle cy={H + 90} r={100} fill={col} stroke={C.line} strokeWidth={8} /><rect x={-34} y={H - H * lvl} width={68} height={H * lvl + 60} rx={34} fill={col} />{Array.from({length: 9}, (_, i) => <path key={i} d={`M78 ${i * H / 8}h${i % 2 ? 22 : 40}`} stroke={C.mute} strokeWidth={5} />)}<Tx x={0} y={H + 108} size={42} w={700} fill={C.bg}>{S.label}</Tx>
      <path d={`M130 ${H * 0.22}H270`} stroke={C.mute} strokeWidth={5} strokeDasharray="14 12" /></g></Svg>
    <Rise t={t} from={flat} style={right(140, 640)}><div style={{opacity: o1}}><U size={74} w={700} color={C.text}>{S.flat}</U></div></Rise><Rise t={t} from={fall} style={right(140, 640)}><U size={84} w={700} color={C.green}>{S.fall}</U></Rise>
    <div style={{...abs(640, 800, 300), opacity: p(t, S.start + 0.5) * 0.9}}><U size={24} color={C.mute}>{S.note}</U></div></AbsoluteFill>);
};
// the wrong way beside the right way
const Methods: F = ({S}) => {
  const t = useT(), l = cue(S, 'l'), r = cue(S, 'r');
  const col = (x: number, d: any, at: number, c: string, tone: string, mark: string, dim: number) => <div style={{...abs(x, 90, 800, 560), background: C.surf, borderRadius: 28, borderTop: `16px solid ${tone}`, opacity: p(t, at) * dim, transform: `translateY(${(1 - p(t, at)) * 40}px)`}}>
    <U size={64} w={700} color={tone} style={{textAlign: 'center'}}>{d.head}</U>{d.items.map((q: string, i: number) => { const k = pop(t, cue(S, c + i), 0.35); return <div key={q} dir="rtl" style={{display: 'flex', alignItems: 'center', gap: 30, height: 150, padding: '0 70px', opacity: Math.min(1, k), transform: `scale(${mix(0.85, 1, k)})`}}><span style={{fontFamily: 'Atk', fontWeight: 800, fontSize: 70, color: tone}}>{mark}</span><U size={60}>{q}</U></div>; })}</div>;
  return (<AbsoluteFill>{col(1010, S.left, l, 'l', C.red, '✕', mix(1, 0.55, p(t, r)))}{col(110, S.right, r, 'r', C.green, '✓', 1)}{S.foot && <Rise t={t} from={cue(S, 'foot')} style={abs(0, 715, 1920)}><U size={50} color={C.mute} style={{textAlign: 'center'}}>{S.foot}</U></Rise>}</AbsoluteFill>);
};
// reading the same page again and again
const Desk: F = ({S}) => {
  const t = useT(), a = cue(S, 'again'), su = cue(S, 'sure'), g = cue(S, 'gone'), q = cue(S, 'punch'), z = p(t, q, 0.4), n = t < a ? 1 : Math.min(9, 1 + Math.floor((t - a) * 2.4)), out = p(t, g - 0.2, 0.3), b = pop(t, su, 0.4) * (1 - out);
  return (<AbsoluteFill><div style={{opacity: 1 - z * 0.85}}><Svg><path d="M560 0H760L1130 900H190Z" fill={C.brass} opacity={C.light} /><g transform="translate(660 360) scale(1.25)"><Person who={cast[S.who]} t={t} look={mix(0.15, -0.5, out)} up={mix(-1, 1, out)} mouth={t < a ? talking(t, S) : 0} hand={out} /></g><rect x={160} y={770} width={1000} height={36} rx={10} fill={C.brassDark} /><Floor />
      <g transform="translate(660 730) scale(0.95 0.5)" opacity={1 - out}><Book t={t > a ? t * 2 : t} /></g><g opacity={out} transform="translate(660 715)"><rect x={-190} y={-50} width={380} height={86} rx={8} fill={C.card} stroke={C.line} strokeWidth={5} transform="skewX(-14)" /></g>
      <g transform={`translate(1290 230) scale(${b})`}><rect x={-240} y={-90} width={480} height={180} rx={90} fill={C.card} /><circle cx={-270} cy={90} r={22} fill={C.card} /><Tx x={0} y={18} size={64} w={700} fill={C.green}>{S.sure}</Tx></g>
      <text x={1290} y={420} textAnchor="middle" fontFamily="Nas" fontWeight={700} fontSize={330} fill={C.red} opacity={out}>{S.gone}</text></Svg>
    <div style={{...right(140, 420), textAlign: 'right', opacity: p(t, a, 0.2) * (1 - out)}}><Num size={260} color={C.brass}>{n}x</Num></div></div><Big t={t} from={q}>{S.punch}</Big></AbsoluteFill>);
};
// two moments, two ways: the winner changes
const Swap: F = ({S}) => {
  const t = useT(), H = 420, bar = (x: number, v: number, at: number, col: string, win: boolean) => { const k = p(t, at - 0.15, 0.7); return <g key={x} opacity={k > 0 ? 1 : 0}><rect x={x} y={700 - H * v / 100 * k} width={170} height={H * v / 100 * k} rx={12} fill={col} /><text x={x + 85} y={680 - H * v / 100 * k} textAnchor="middle" fontFamily="Barlow" fontSize={win ? 118 : 96} fill={col}>{Math.round(v * k)}%</text></g>; };
  const names = [C.mute, C.brass];
  return (<AbsoluteFill><Rise t={t} from={S.start} style={right(130, 0)}><U size={64}>{S.title}</U></Rise><Svg><path d="M130 703H1790" stroke={C.line} strokeWidth={7} strokeLinecap="round" />{S.groups.map((g: any, i: number) => { const x = i ? 260 : 1130; return <g key={g.label}>{bar(x + 210, g.v[0], cue(S, 'a' + i), names[0], g.v[0] > g.v[1])}{bar(x, g.v[1], cue(S, 'b' + i), names[1], g.v[1] > g.v[0])}<Tx x={x + 190} y={792} size={56} w={600} o={p(t, cue(S, 'g' + i))}>{g.label}</Tx></g>; })}</Svg>
    <div dir="rtl" style={{...abs(130, 25, 900), display: 'flex', gap: 60, opacity: p(t, S.start + 0.3)}}>{S.names.map((n: string, i: number) => <div key={n} style={{display: 'flex', alignItems: 'center', gap: 20}}><div style={{width: 38, height: 38, borderRadius: 8, background: names[i]}} /><U size={46}>{n}</U></div>)}</div></AbsoluteFill>);
};
// very sure, and still wrong
const Boast: F = ({S}) => {
  const t = useT(), su = cue(S, 'sure'), re = cue(S, 'real'), ot = cue(S, 'other'), b = pop(t, su, 0.4), X = 900;
  const bar = (y: number, d: any, at: number, col: string) => { const k = p(t, at - 0.1, 0.8); return <div style={{...right(130, y, X), opacity: p(t, at - 0.3)}}><div dir="rtl" style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}><U size={48}>{d.label}</U><Num size={120} color={col}>{Math.round(d.n * k)}%</Num></div><div style={{height: 56, background: C.surf, borderRadius: 8, position: 'relative'}}><div style={{position: 'absolute', right: 0, height: 56, borderRadius: 8, width: X * d.n / 100 * k, background: col}} /></div></div>; };
  return (<AbsoluteFill><Svg><path d="M330 0H530L820 900H40Z" fill={C.brass} opacity={C.light} /><g transform="translate(430 460) scale(1.15)"><Person who={cast[S.who]} t={t} look={0.4} mouth={t > su && t < re - 0.5 ? talking(t, S) * 0.7 : 0} up={p(t, re, 0.3) * (1 - p(t, ot, 0.3))} /></g><Floor /><g transform={`translate(450 215) scale(${b})`}><rect x={-330} y={-85} width={660} height={160} rx={80} fill={C.card} /><path d="M-30 70L0 115L34 70Z" fill={C.card} /><Tx x={0} y={16} size={52} w={700} fill={C.ink}>{S.sure}</Tx></g></Svg>
    {bar(170, S.real, re, C.red)}{bar(450, S.other, ot, C.green)}<Rise t={t} from={re} style={right(130, 720)}><U size={36} color={C.mute}>{S.note}</U></Rise></AbsoluteFill>);
};
// a fight in the street, and people around it
const Street: F = ({S}) => {
  const t = useT(), f = cue(S, 'fall'), c = cue(S, 'crowd'), q = cue(S, 'punch'), z = p(t, q, 0.4), shake = t > f && t < q ? Math.sin(t * 16) * 8 : 0;
  return (<AbsoluteFill><div style={{opacity: 1 - z * 0.8}}><Svg>{[80, 420, 1240, 1590].map((x, i) => <g key={x}><rect x={x} y={120 + (i % 2) * 70} width={270} height={780} fill={C.surf} />{Array.from({length: 12}, (_, j) => <rect key={j} x={x + 40 + (j % 3) * 70} y={170 + (i % 2) * 70 + Math.floor(j / 3) * 110} width={42} height={62} fill={(i + j) % 4 ? C.line : C.brass} opacity={0.8} />)}</g>)}
      {[[0, 170], [2, 420], [3, 1500], [1, 1750]].map(([w, x], i) => { const k = pop(t, c + i * 0.15, 0.4); return <g key={x} opacity={Math.min(1, k)} transform={`translate(${x} ${590 + (1 - k) * 120}) scale(0.8)`}><Person who={cast[w]} t={t} seed={i} look={x < 960 ? 0.9 : -0.9} /></g>; })}
      <g opacity={p(t, f - 0.2, 0.3)}><g transform={`translate(${830 + shake} 520) rotate(4) scale(0.95)`}><Person who={cast[1]} t={t} look={1} mouth={0.8} fidget={1} /></g><g transform={`translate(${1090 - shake} 520) rotate(-4) scale(0.95)`}><g transform="scale(-1 1)"><Person who={cast[0]} t={t} look={1} mouth={0.5} fidget={1} /></g></g><path d="M960 250L985 310L1050 290L1015 345L1070 390L1000 390L960 450L920 390L850 390L905 345L870 290L935 310Z" fill={C.red} transform={`translate(${-960 * 0.6} ${-350 * 0.6 - 120}) scale(1.6)`} opacity={0.75 + 0.25 * Math.sin(t * 12)} /></g><Floor /></Svg></div>
    <Big t={t} from={q} size={112}>{S.punch}</Big></AbsoluteFill>);
};
// security cameras light up: 9 of 10
const Monitors: F = ({S}) => {
  const t = useT(), g = cue(S, 'grid'), n = cue(S, 'num'), li = cue(S, 'lit'), k = p(t, n - 0.1, 1);
  return (<AbsoluteFill><Svg>{Array.from({length: 10}, (_, i) => { const a = pop(t, g + i * 0.07, 0.35), on = i < S.lit ? p(t, li + i * 0.13, 0.25) : 0, off = i >= S.lit ? p(t, li + 1.4, 0.3) : 0, x = 1000 - (i % 5) * 205, y = 200 + Math.floor(i / 5) * 230, u = Math.sin(t * 2 + i * 1.7) * 26; return <g key={i} transform={`translate(${x} ${y}) scale(${a})`}><rect x={-92} y={-85} width={184} height={150} rx={14} fill={on ? C.green : C.surf} fillOpacity={on ? 0.35 + 0.65 * on * 0.35 : 1} stroke={off ? C.red : on > 0.5 ? C.green : C.line} strokeWidth={8} /><g fill={on > 0.5 ? C.text : C.mute}><circle cx={-22 + u * 0.4} cy={-28} r={14} /><rect x={-38 + u * 0.4} y={-10} width={32} height={48} rx={12} /><circle cx={24 - u * 0.4} cy={-28} r={14} /><rect x={8 - u * 0.4} y={-10} width={32} height={48} rx={12} /></g><circle cx={-70} cy={-64} r={6} fill={C.red} opacity={Math.sin(t * 5 + i) > 0 ? 1 : 0.2} />{on > 0 && <path d="M-26 78l22 24l48-50" stroke={C.green} strokeWidth={14 * on} fill="none" strokeLinecap="round" strokeLinejoin="round" />}{off > 0 && <path d="M-22 66L22 106M22 66L-22 106" stroke={C.red} strokeWidth={13 * off} strokeLinecap="round" />}</g>; })}</Svg>
    <div style={right(120, 40)}>{S.places.map((x: string, i: number) => <Rise key={x} t={t} from={cue(S, 'p' + i)}><U size={56} lh={1.85}>{x}</U></Rise>)}</div>
    <div dir="rtl" style={{...right(120, 370), display: 'flex', alignItems: 'center', gap: 26, opacity: p(t, n - 0.1, 0.2)}}><Num size={190} color={C.brass}>{Math.round(S.n * k)}</Num><U size={46} color={C.mute}>{S.label}</U></div>
    <Rise t={t} from={li} style={right(120, 580)}><U size={72} w={700} color={C.green}>{S.result[0]}</U><U size={52}>{S.result[1]}</U></Rise><Cite t={t} from={li + 1.2} who={S.cite[0]} title={S.cite[1]} info={S.cite[2]} top={630} left={110} /></AbsoluteFill>);
};
// people step forward
const Helpers: F = ({S}) => {
  const t = useT(), f = cue(S, 'four'), m = cue(S, 'more'), a = cue(S, 'any'), late = p(t, m - 0.3, 0.4), up = p(t, m, 1.2, sweep);
  return (<AbsoluteFill><div style={{opacity: 1 - late}}><Svg>{Array.from({length: S.n}, (_, i) => { const k = pop(t, f - 0.2 + i * 0.22, 0.45); return <g key={i} opacity={Math.min(1, k)} transform={`translate(${1610 - i * 430} ${520 + (1 - k) * 140}) scale(1.05)`}><Person who={cast[i % 4]} t={t} seed={i} look={0} hand={i === 1 ? 1 : 0} /></g>; })}<Floor /></Svg><Rise t={t} from={f} style={abs(0, 40, 1920)}><U size={92} w={700} color={C.brass} style={{textAlign: 'center'}}>{S.four}</U></Rise></div>
    <div style={{opacity: late}}><Svg><path d="M330 140V730H1700" stroke={C.line} strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round" /><path d={`M380 680L${mix(380, 1560, up)} ${mix(680, 210, up)}`} stroke={C.green} strokeWidth={18} strokeLinecap="round" /><circle cx={mix(380, 1560, up)} cy={mix(680, 210, up)} r={26} fill={C.brass} />
      {Array.from({length: 7}, (_, i) => <g key={i} opacity={p(t, m + i * 0.16, 0.25)} transform={`translate(${430 + i * 185} 0)`}>{Array.from({length: i + 1}, (_, j) => <circle key={j} cx={-30 + (j % 3) * 30} cy={770 + Math.floor(j / 3) * 28} r={11} fill={C.text} />)}</g>)}</Svg>
      <Rise t={t} from={m} style={abs(1290, 555, 420)}><U size={58}>{S.more}</U></Rise><Rise t={t} from={a} style={abs(400, 120, 760)}><U size={74} w={700} color={C.green} style={{textAlign: 'center'}}>{S.any}</U></Rise></div></AbsoluteFill>);
};
export const MORE: Record<string, F> = {brainten: BrainTen, letter: Letter, rings: Rings, brainmap: BrainMap, boil: Boil, gauge: Gauge, methods: Methods, desk: Desk, swap: Swap, boast: Boast, street: Street, monitors: Monitors, helpers: Helpers};
