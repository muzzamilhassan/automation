// The upright Shorts (docs/superpowers/specs/2026-12-29-urdu-psychology-template.md UP8): their own scenes, same colours, letters and people as
// the long videos. Words stay between y 150 and y 1560: YouTube's own buttons cover the rest.
import React from 'react';
import {AbsoluteFill, Easing} from 'remotion';
import {ep} from './props';
import {C, U, Mono, Rise, Person, cast, talking, p, pop, mix, abs, useT, cue, type Sc} from './kit';
import {Brain, Num} from './more';
import {Sounds, groupsOf} from './Video';
type F = React.FC<{S: Sc}>;
const scenes = ep.scenes as Sc[];
const Svg: React.FC<{children: React.ReactNode; o?: number}> = ({children, o = 1}) => <svg viewBox="0 0 1080 1920" style={{position: 'absolute', opacity: o}}>{children}</svg>;
const Tx: React.FC<{x: number; y: number; size?: number; fill?: string; o?: number; w?: number; children: React.ReactNode}> = ({x, y, size = 48, fill = C.text, o = 1, w = 400, children}) => <text direction={typeof children === 'string' && /[\u0600-\u06FF]/.test(children) ? 'rtl' : undefined} x={x} y={y} textAnchor="middle" direction="rtl" fontFamily="Nas, Atk" fontWeight={w} fontSize={size} fill={fill} opacity={o}>{children}</text>;
const tone = (x?: string) => x === 'green' ? C.green : x === 'red' ? C.red : x === 'mute' ? C.mute : C.brass;
const Mid: React.FC<{top: number; children: React.ReactNode; style?: React.CSSProperties}> = ({top, children, style}) => <div style={{...abs(0, top, 1080), textAlign: 'center', ...style}}>{children}</div>;

const Who: F = ({S}) => {
  const t = useT(), at = [0, 1, 2].map(i => cue(S, 't' + i)), q = cue(S, 'punch'), z = p(t, q, 0.35), sad = S.mood !== 'happy';
  return (<AbsoluteFill><div style={{opacity: 1 - z * 0.85}}><Svg><path d="M440 420H640L960 1330H120Z" fill={C.brass} opacity={C.light + 0.04} />
    <g transform={`translate(${S.two ? 330 : 540} 940) scale(${S.two ? 1.15 : 1.35})`}><Person who={cast[S.who]} t={t} look={S.two ? 0.8 : -0.7 * p(t, at[0], 0.3) + 1.3 * p(t, at[1], 0.3)} up={sad ? -0.6 * p(t, at[1], 0.4) : 0.4} hand={S.touch ? p(t, at[1], 0.4) : 0} mouth={t < at[0] ? talking(t, S) : 0} />
      {S.stain && <path d="M-30 300C-70 290 -80 340 -50 352C-60 390 0 400 10 366C50 372 50 316 10 318C4 292 -20 288 -30 300Z" fill="#5B3A1E" opacity={p(t, at[0], 0.2)} />}</g>
    {S.two && <g transform="translate(780 940) scale(1.15)"><g transform="scale(-1 1)"><Person who={cast[(S.who + 2) % 4]} t={t} seed={2} look={0.8} mouth={t > at[0] && t < at[1] ? talking(t, S) : 0} /></g></g>}
    {S.eyes && Array.from({length: 7}, (_, i) => { const k = pop(t, at[1] + i * 0.08, 0.3), x = [130, 950, 90, 990, 200, 880, 540][i], y = [640, 640, 880, 880, 1120, 1120, 560][i]; return <g key={i} transform={`translate(${x} ${y}) scale(${k})`}><path d="M-58 0Q0 -52 58 0Q0 46 -58 0Z" fill="#EFE8D7" stroke={C.line} strokeWidth={4} /><circle cx={x < 540 ? 14 : x > 540 ? -14 : 0} r={20} fill={C.brassDark} /><circle cx={x < 540 ? 14 : x > 540 ? -14 : 0} r={9} fill="#101116" /></g>; })}
    <rect x={0} y={1290} width={1080} height={630} fill={C.floor} /></Svg>
    {S.tags.map((x: string, i: number) => { const k = pop(t, at[i], 0.35); return x && <Mid key={i} top={500 + i * 118}><div style={{display: 'inline-block', background: C.card, borderRadius: 60, padding: '0 46px 8px', opacity: Math.min(1, k) * (i < S.tags.length - 1 && S.swap ? 1 - p(t, at[i + 1] - 0.1, 0.2) : 1), transform: `translateY(${S.swap ? -i * 125 : 0}px) scale(${k})`}}><U size={52} w={600} lh={1.95} color={C.ink}>{x}</U></div></Mid>; })}</div>
    <Mid top={760}><Rise t={t} from={q}><U size={S.punch.length > 17 ? 110 : 128} w={700} color={C.brass}>{S.punch}</U></Rise></Mid></AbsoluteFill>);
};
const Source: F = ({S}) => {
  const t = useT(), n = cue(S, 'n'), k = p(t, n - 0.1, 1), c = pop(t, S.start + 0.15, 0.5), d = Math.min(S.n ?? 0, 200), cols = 16;
  return (<AbsoluteFill><div style={{...abs(120, 545, 840), background: '#EDE4CC', color: '#2A241A', borderRadius: 12, padding: '26px 44px 34px', opacity: Math.min(1, c * 1.5), transform: `translateY(${(1 - c) * 90}px) rotate(${mix(4, -1.2, c)}deg)`, boxShadow: '0 18px 0 #0004'}}><U size={38} color="#6B4E16" lh={1.5} style={{marginTop: -8}}>حوالہ</U><div style={{height: 3, background: '#B4533F', margin: '6px -44px 22px'}} /><div style={{fontFamily: 'Atk', fontWeight: 650, fontSize: 46, lineHeight: 1.15}}>{S.cite[0]}</div><div style={{fontFamily: 'Atk', fontStyle: 'italic', fontSize: 38, lineHeight: 1.2, marginTop: 8}}>{S.cite[1]}</div><Mono size={29} color="#5D5340" style={{marginTop: 14, letterSpacing: 0}}>{S.cite[2]}</Mono></div>
    {S.n ? <Mid top={920}><Num size={270} color={C.brass} style={{opacity: p(t, n - 0.1, 0.2)}}>{Math.round(S.n * k).toLocaleString('en-US')}</Num><U size={62} color={C.text} style={{opacity: p(t, n)}}>{S.label}</U></Mid>
      : <Mid top={960}><Rise t={t} from={n}><U size={S.size ?? 84} w={700} color={C.brass}>{S.label}</U></Rise></Mid>}</AbsoluteFill>);
};
// two amounts side by side; without numbers it says that it is only a picture
const Duel: F = ({S}) => {
  const t = useT(), H = S.note ? 415 : 560, bar = (x: number, d: any, at: number) => { const k = p(t, at - 0.1, 0.8); return <g><rect x={x} y={1180 - H * d.v / 100 * k} width={280} height={H * d.v / 100 * k} rx={18} fill={tone(d.tone)} />{d.text && <g opacity={p(t, at)}><Tx x={x + 140} y={1130 - H * d.v / 100} size={62} w={700} fill={tone(d.tone)}>{d.text}</Tx></g>}<Tx x={x + 140} y={1262} size={50} o={p(t, S.start + 0.2)}>{d.label}</Tx></g>; };
  return (<AbsoluteFill><Svg><path d="M110 1183H970" stroke={C.line} strokeWidth={8} strokeLinecap="round" />{bar(610, S.a, cue(S, 'a'))}{bar(190, S.b, cue(S, 'b'))}</Svg>{S.note && <Mid top={515}><U size={34} color={C.mute}>{S.note}</U></Mid>}</AbsoluteFill>);
};
const StampT: F = ({S}) => {
  const t = useT(), m = cue(S, 'stamp'), k = p(t, m - 0.08, 0.16, Easing.in(Easing.quad)), sh = t > m + 0.08 && t < m + 0.4 ? Math.sin(t * 90) * 10 * (1 - (t - m - 0.08) / 0.32) : 0, col = tone(S.tone);
  return (<AbsoluteFill style={{transform: `translate(${sh}px, ${sh * 0.6}px)`}}><div style={{...abs(70, 545, 940), background: C.card, borderRadius: 12, padding: '14px 30px 26px', transform: 'rotate(1deg)', opacity: p(t, S.start)}}><U size={40} color={C.brassDark} lh={1.8} style={{textAlign: 'center', marginBottom: 14}}>مشہور بات</U>{S.claim.map((x: string) => <U key={x} size={74} w={600} lh={1.95} color={C.ink} style={{textAlign: 'center'}}>{x}</U>)}</div>
    {t > m - 0.08 && <Mid top={965}><div style={{display: 'inline-block', transform: `rotate(-6deg) scale(${mix(2.2, 1, k)})`, opacity: Math.min(1, k * 2.5), border: `14px solid ${col}`, borderRadius: 20, padding: '0 50px 22px', background: C.bg}}><U size={118} w={700} color={col}>{S.stamp}</U></div></Mid>}
    {S.note && <Mid top={1262}><Rise t={t} from={S.cues.note ?? m + 0.4}><U size={46} color={C.mute}>{S.note}</U></Rise></Mid>}</AbsoluteFill>);
};
const Tips: F = ({S}) => { const t = useT(); return <AbsoluteFill><div style={abs(90, 560, 900)}>{S.items.map((x: string, i: number) => { const k = pop(t, cue(S, 's' + i), 0.35), on = S.marks ? S.marks[i] : '✓', col = on === '✕' ? C.red : C.green; return <div key={x} dir="rtl" style={{display: 'flex', alignItems: 'center', gap: 34, minHeight: 190, marginBottom: 28, padding: '0 40px', background: C.surf, borderRadius: 28, borderRight: `14px solid ${col}`, opacity: Math.min(1, k), transform: `translateX(${(1 - k) * 70}px)`}}><span style={{fontFamily: 'Atk', fontWeight: 800, fontSize: 80, color: col}}>{on}</span><U size={62} w={600}>{x}</U></div>; })}</div></AbsoluteFill>; };
// "left brain, right brain", then one brain
const Halves: F = ({S}) => {
  const t = useT(), l = p(t, cue(S, 'l'), 0.4), r = p(t, cue(S, 'r'), 0.4), b = p(t, cue(S, 'both'), 0.5), g = mix(46, 6, b);
  const half = (x: number, on: number, col: string) => <g transform={`translate(${540 + x * g} 860) scale(${x} 1)`}><path d="M0 -290C120 -330 300 -230 330 -90C380 20 340 170 250 230C180 300 60 300 0 270Z" fill="#D9A9A0" stroke={C.bg} strokeWidth={8} /><path d="M0 -290C120 -330 300 -230 330 -90C380 20 340 170 250 230C180 300 60 300 0 270Z" fill={col} opacity={on * 0.85} /><path d="M50 -210C110 -240 130 -170 200 -200M40 -110C110 -140 150 -70 270 -110M50 0C120 -40 170 40 290 0M40 110C110 80 150 150 260 110M50 200C100 180 130 220 190 195" stroke={C.bg} strokeWidth={12} fill="none" strokeLinecap="round" opacity={0.6} /></g>;
  return (<AbsoluteFill><Svg>{half(-1, Math.max(l, b), b > 0.5 ? C.green : C.brass)}{half(1, Math.max(r, b), b > 0.5 ? C.green : C.red)}</Svg>
    <div style={{...abs(20, 1165, 500), textAlign: 'center', opacity: l * (1 - b)}}><U size={56} w={700} color={C.brass} style={{textAlign: 'center'}}>{S.left}</U></div><div style={{...abs(560, 1165, 500), opacity: r * (1 - b)}}><U size={56} w={700} color={C.red} style={{textAlign: 'center'}}>{S.right}</U></div>
    <Mid top={1170}><Rise t={t} from={cue(S, 'both')}><U size={76} w={700} color={C.green}>{S.both}</U></Rise></Mid></AbsoluteFill>);
};
// one bar cut into parts
const Parts: F = ({S}) => {
  const t = useT(), H = 700; let y = 540; const cols = [C.red, C.brass, C.green];
  return (<AbsoluteFill><Svg>{S.parts.map(([n, l]: [number, string], i: number) => { const h = H * n / 100, y0 = y, k = p(t, cue(S, 'x' + i) - 0.1, 0.6); y += h + 14; return <g key={l} opacity={k > 0 ? 1 : 0}><rect x={620} y={y0} width={340 * k} height={h} rx={12} fill={cols[i]} /><text x={430} y={y0 + h / 2 + 46} textAnchor="middle" fontFamily="Barlow" fontSize={128} fill={cols[i]}>{Math.round(n * k)}%</text><Tx x={180} y={y0 + h / 2 + 18} size={58} o={k}>{l}</Tx></g>; })}</Svg></AbsoluteFill>);
};
// two cups that look the same
const Cups: F = ({S}) => {
  const t = useT(), a = cue(S, 'a'), b = cue(S, 'b'), z = cue(S, 'same'), cup = (x: number, at: number, label: string, sugar: boolean) => { const k = pop(t, at, 0.4); return <g opacity={Math.min(1, k)} transform={`translate(${x} ${840 + (1 - k) * 80})`}><path d="M-130 -170H130L98 170H-98Z" fill={C.card} /><path d="M-121 -80H121L98 170H-98Z" fill={sugar ? '#E58A9A' : '#9CC7E0'} /><path d="M40 -330L10 60" stroke={C.brass} strokeWidth={18} strokeLinecap="round" /><Tx x={0} y={265} size={52} w={600}>{label}</Tx></g>; };
  return (<AbsoluteFill><Svg>{cup(790, a, S.a, true)}{cup(290, b, S.b, false)}<g opacity={p(t, z, 0.3)}><path d="M490 800H590M490 860H590" stroke={C.green} strokeWidth={22} strokeLinecap="round" /></g></Svg><Mid top={1150}><Rise t={t} from={z}><U size={72} w={700} color={C.green}>{S.same}</U></Rise></Mid></AbsoluteFill>);
};
// how many out of a hundred
const Share: F = ({S}) => {
  const t = useT(), k = p(t, cue(S, 'n') - 0.1, 1), n = Math.round(S.n * k), col = tone(S.tone);
  return (<AbsoluteFill><Svg>{Array.from({length: 100}, (_, i) => <circle key={i} cx={903 - (i % 10) * 81} cy={560 + Math.floor(i / 10) * 47} r={18} fill={i < n ? col : C.line} />)}</Svg><Mid top={1035}><Num size={190} color={col}>{n}%</Num><U size={54} style={{marginTop: -6}}>{S.label}</U></Mid></AbsoluteFill>);
};
const End: F = ({S}) => { const t = useT(), b = cue(S, 'b'); return (<AbsoluteFill><Mid top={620}><Rise t={t} from={S.cues.a ?? S.start}><U size={S.size ?? 104} w={600}>{S.a}</U></Rise><Rise t={t} from={b}><U size={S.size ?? 104} w={700} color={C.brass}>{S.b}</U></Rise></Mid><div style={{...abs(540 - 250 * p(t, b + 0.4, 0.7), 1120), width: 500 * p(t, b + 0.4, 0.7), height: 5, background: C.brass}} /><Mid top={1150}><Rise t={t} from={b + 0.5}><Mono size={30}>{ep.sources.join(' · ')}</Mono></Rise></Mid></AbsoluteFill>); };
const KINDS: Record<string, F> = {who: Who, source: Source, duel: Duel, stamp: StampT, tips: Tips, halves: Halves, parts: Parts, cups: Cups, share: Share, end: End};

const groups = groupsOf(27);
const Captions: React.FC = () => {
  const t = useT(), i = groups.findIndex((g, j) => t >= g[0].s - 0.05 && t < Math.min(g[g.length - 1].e + 0.5, groups[j + 1] ? groups[j + 1][0].s - 0.05 : 1e9));
  if (i < 0) return null;
  const size = Math.min(70, 70 * 32 / Math.max(1, groups[i].reduce((n, w) => n + w.w.length + 1, 0)));
  return <div dir="rtl" style={{...abs(0, 1355, 1080), textAlign: 'center', fontFamily: 'Nas', fontWeight: 600, fontSize: size, lineHeight: 2.3, whiteSpace: 'nowrap'}}>{groups[i].map((w, j) => <React.Fragment key={j}>{j ? ' ' : ''}<span style={{color: t >= w.s - 0.03 && t < (groups[i][j + 1]?.s ?? w.e + 0.4) - 0.03 ? C.brass : C.text, display: 'inline-block'}}>{w.w}</span></React.Fragment>)}</div>;
};
export const Tall: React.FC = () => {
  const t = useT(), starts = scenes.map((s, i) => i ? s.start - 0.25 : 0), total = ep.frames / 30;
  return (<AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 42%, ${C.glow} 0%, ${C.bg} 70%)`}}>
    {scenes.map((s, i) => { const a = starts[i], b = starts[i + 1] ?? 1e9, X = KINDS[s.type]; if (t < a || t >= b) return null; return <AbsoluteFill key={i} style={{opacity: i ? p(t, a, 0.2) : 1}}><X S={s} /></AbsoluteFill>; })}
    <Mid top={150}><U size={36} color={C.mute} lh={1.7}>مشہور بات، تحقیق کی نظر میں</U></Mid>
    <div style={{...abs(120, 232, 840, 5), background: C.line}} /><div style={{...abs(960 - 840 * Math.min(1, t / total), 232, 840 * Math.min(1, t / total), 5), background: C.brass}} />
    <Mid top={274}><U size={ep.headSize ?? 82} w={700} lh={2.1}>{ep.head[0]}<span style={{color: C.brass}}>{ep.head[1]}</span>{ep.head[2]}</U></Mid>
    <Captions /><Sounds starts={starts} /></AbsoluteFill>);
};
