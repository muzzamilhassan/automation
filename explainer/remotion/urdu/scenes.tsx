// The scene kit. Each scene gets its texts and numbers from script.json; {cue} marks decide when things happen.
import React from 'react';
import {AbsoluteFill, Easing, interpolate} from 'remotion';
import {ep} from './props';
import {C, U, Mono, Rise, Person, Eye, Cite, cast, talking, bell, p, pop, mix, right, abs, useT, cue, type Sc} from './kit';
import {MORE, SYMBOLS} from './more';
type F = React.FC<{S: Sc}>;
const Svg: React.FC<{children: React.ReactNode; o?: number}> = ({children, o = 1}) => <svg viewBox="0 0 1920 1080" style={{position: 'absolute', opacity: o}}>{children}</svg>;
const Tx: React.FC<{x: number; y: number; size?: number; fill?: string; o?: number; w?: number; f?: string; children: React.ReactNode}> = ({x, y, size = 40, fill = C.text, o = 1, w = 400, f = 'Nas, Atk', children}) => <text direction={typeof children === 'string' && /[\u0600-\u06FF]/.test(children) ? 'rtl' : undefined} x={x} y={y} textAnchor="middle" fontFamily={f} fontWeight={w} fontSize={size} fill={fill} opacity={o}>{children}</text>;
const Num: React.FC<{size: number; color?: string; style?: React.CSSProperties; children: React.ReactNode}> = ({size, color = C.text, style, children}) => <div dir="ltr" style={{fontFamily: 'Barlow', fontSize: size, lineHeight: 0.95, color, ...style}}>{children}</div>;
const Source: React.FC<{t: number; from: number; c?: string[]; top?: number; left?: number}> = ({t, from, c, top = 640, left}) => c ? <Cite t={t} from={from} who={c[0]} title={c[1]} info={c[2]} top={top} {...(left === undefined ? {} : {left})} /> : null;
const Floor = () => <rect x={0} y={885} width={1920} height={195} fill={C.floor} />;
const tone = (x: string) => x === 'green' ? C.green : x === 'red' ? C.red : C.brass;
const sweep = Easing.inOut(Easing.quad);

const PersonScene: F = ({S}) => {
  const t = useT(), u = t - S.start, away = cue(S, 'away'), fid = cue(S, 'fidget'), face = cue(S, 'touch'), no = cue(S, 'punch'), q = p(t, no, 0.35);
  return (<AbsoluteFill>
    <Svg><path d="M530 0 H730 L1100 900 H160Z" fill={C.brass} opacity={C.light + 0.03 * p(u, 0, 1)} /><ellipse cx={630} cy={900} rx={470} ry={40} fill={C.brass} opacity={0.12} />
      <g transform={`translate(630 ${400 - u * 2.5}) scale(${1.42 + u * 0.01})`}><Person who={cast[S.who]} t={t} look={-p(t, away, 0.3)} hand={p(t, face, 0.35)} fidget={t > fid && t < face ? 1 : 0} mouth={t < away - 0.3 ? talking(t, S) : 0} /></g><Floor /></Svg>
    <div style={right(140, 130, 800)}>{S.tags.map(([c, s]: string[]) => { const k = pop(t, cue(S, c), 0.35); return (
      <div key={s} dir="rtl" style={{display: 'flex', alignItems: 'center', gap: 30, height: 150, opacity: Math.min(1, k) * (1 - q * 0.75), transform: `translateX(${(1 - k) * 60}px)`}}>
        <div style={{width: 54, height: 54, border: `4px solid ${C.brass}`, borderRadius: 6, color: C.brass, fontFamily: 'Barlow', fontSize: 48, lineHeight: '48px', textAlign: 'center'}}>{t > no - 1 ? '؟' : '✓'}</div><U size={68}>{s}</U></div>); })}</div>
    <Rise t={t} from={no} style={right(140, 590)}><U size={108} w={700} color={C.brass}>{S.punch}</U></Rise>
  </AbsoluteFill>);
};

const Page: React.FC<{k: number; n?: string}> = ({k, n}) => (<g>
  <rect x={-190} y={-150} width={380} height={330} rx={26} fill={C.card} stroke={C.line} strokeWidth={5} /><path d="M-190 -70V-124a26 26 0 0 1 26-26H164a26 26 0 0 1 26 26V-70Z" fill={C.brass} />
  {[-90, 90].map(x => <rect key={x} x={x - 12} y={-185} width={24} height={66} rx={12} fill={C.brassDark} />)}
  <text textAnchor="middle" y={128} fontFamily="Barlow" fontSize={210} fill={C.ink}>{n ?? Math.max(1, Math.round(21 * k))}</text></g>);
const Title: F = ({S}) => {
  const t = useT(), s = S.start, mid = s + (S.end - s) * 0.55;
  const look = interpolate(t, [s, s + 0.5, mid, mid + 0.35], [0.9, 0, 0, -0.95], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});
  return (<AbsoluteFill>
    <Svg><g transform="translate(960 280)">{S.symbol === 'eye' ? <Eye look={look} lid={1 - p(t, s - 0.3, 0.5)} /> : <g transform={`rotate(${Math.sin(t * 2) * 1.5}) scale(${pop(t, s - 0.2, 0.5)})`}>{SYMBOLS[S.symbol] ? SYMBOLS[S.symbol](t) : <Page k={p(t, s, 1.6, Easing.linear)} />}</g>}</g></Svg>
    <U size={S.size ?? 128} w={mix(400, 700, p(t, s, 1.2))} style={{...abs(0, 470, 1920), textAlign: 'center', opacity: p(t, s)}}>{S.text[0]}<span style={{color: C.brass}}>{S.text[1]}</span>{S.text[2]}</U>
    <div style={{...abs(960 - 380 * p(t, s + 0.3, 0.9), 760), width: 760 * p(t, s + 0.3, 0.9), height: 4, background: C.brass}} />
    <Rise t={t} from={s + 0.6} style={abs(0, 772, 1920)}><U size={36} color={C.mute} style={{textAlign: 'center'}}>{S.sub}</U></Rise>
  </AbsoluteFill>);
};

const Study: F = ({S}) => {
  const t = useT(), s = S.start, items = cue(S, 'items'), ppl = cue(S, 'people'), big = S.people.n > 3000;
  const k = p(t, items, 1, Easing.linear), d = p(t, ppl, 1.6, sweep), leave = p(t, ppl - 0.3, 0.35), sp = p(t, cue(S, 'span'), 1.6, sweep);
  const per = S.people.n > 60000 ? 100 : big ? 10 : 1, dots = Math.round(S.people.n / per), rows = big ? 34 : Math.max(4, Math.round(Math.sqrt(dots / 2.2))), cols = Math.ceil(dots / rows), cell = Math.min(1080 / cols, 512 / rows);
  return (<AbsoluteFill>
    <Rise t={t} from={s} style={right(120, /^\d/.test(S.year) ? 70 : 20)}>{/^\d/.test(S.year) ? <Num size={170} color={C.brass}>{S.year}</Num> : <U size={100} w={700} color={C.brass}>{S.year}</U>}</Rise>
    <div style={{...right(120, 235), opacity: 1 - leave}}><Rise t={t} from={cue(S, 'who')}><U size={56}>{S.who[0]}</U><Mono size={24} style={{textAlign: 'right', marginTop: 14}}>{S.who[1]}</Mono></Rise></div>
    {S.items ? <><div style={{...abs(110, 110, 960), opacity: 1 - leave, transform: `translateY(${-leave * 60}px)`}}><svg viewBox="0 0 960 620" width={960}>{Array.from({length: S.items.n}, (_, i) => { const a = Math.min(1, Math.max(0, (k * S.items.n - i) / 8)); return a > 0 && <g key={i} transform={`translate(${900 - (i % 19) * 50} ${Math.floor(i / 19) * 56 - (1 - a) * 30})`} opacity={a}><rect width={38} height={46} rx={3} fill={C.card} /><path d="M7 12h24M7 20h24M15 28h16" stroke={C.mute} strokeWidth={3} /></g>; })}</svg></div>
      <div style={{...right(120, 440), textAlign: 'right', opacity: p(t, items, 0.2) * (1 - leave)}}><Num size={240}>{Math.round(S.items.n * k)}</Num><U size={44} color={C.mute}>{S.items.label}</U></div></>
      : <Svg o={(1 - leave) * p(t, s)}><g transform={`translate(${640 + Math.sin(t * 1.6) * 170} ${380 + Math.cos(t * 1.6) * 60})`}><circle r={150} fill={C.card} opacity={0.5} /><circle r={150} fill="none" stroke={C.brass} strokeWidth={22} /><path d="M108 108L240 240" stroke={C.brassDark} strokeWidth={40} strokeLinecap="round" /></g><Tx x={640} y={420} size={110} w={700} fill={C.text}>؟</Tx></Svg>}
    <div style={{...right(120, 260), textAlign: 'right', opacity: p(t, ppl, 0.3)}}><Num size={210}>{Math.round(S.people.n * d).toLocaleString('en-US')}</Num><U size={42} color={C.mute}>{S.people.label}</U></div>
    <svg viewBox="0 0 1080 512" style={{...abs(110, 90, 1080), opacity: d > 0 ? 1 : 0}}>{Array.from({length: cols}, (_, c) => { let q = ''; for (let y = 0; y < rows && c * rows + y < dots; y++) q += `M${((c + 0.5) * cell).toFixed(1)} ${((y + 0.5) * cell).toFixed(1)}h.01`; return <path key={c} d={q} stroke={t > cue(S, 'w1') && ((c * 7) % 13) < 6 ? C.brass : C.text} strokeWidth={cell * 0.6} strokeLinecap="round" opacity={Math.min(1, Math.max(0, d * (cols + 2) - (cols - 1 - c)))} />; })}</svg>
    {big && <Rise t={t} from={ppl + 0.8} style={abs(660, 610, 530)}><U size={28} color={C.mute}>ایک نقطہ = {per} لوگ</U></Rise>}
    <div dir="rtl" style={{...right(120, 560), display: 'flex', gap: 22}}>{(S.choices ?? []).map((w: string, i: number) => <Rise key={w} t={t} from={cue(S, 'w' + i)}><U size={66} color={i ? C.brass : C.text}>{w}</U></Rise>)}</div>
    {S.note && <Rise t={t} from={cue(S, 'note')} style={right(120, 710)}><U size={40}><span style={{color: S.noteMark ? C.green : C.red}}>{S.noteMark ?? '✕'}</span> {S.note}</U></Rise>}
    {S.span && <div style={{...right(120, 725, 1080), opacity: p(t, cue(S, 'span'), 0.2)}}><div style={{height: 34, background: C.surf, borderRadius: 17, position: 'relative'}}><div style={{position: 'absolute', right: 0, height: 34, width: 1080 * sp, background: C.brass, borderRadius: 17}} /></div><U size={42} lh={1.9}><span style={{fontFamily: 'Barlow', fontSize: 64}}>{Math.round(S.span.n * sp)}</span> {S.span.label}</U></div>}
    <Source t={t} from={ppl + 1.7} c={S.cite} />
  </AbsoluteFill>);
};

const Compare: F = ({S}) => {
  const t = useT(), s = S.start, n = cue(S, 'big'), flip = cue(S, 'flip'), ref = cue(S, 'ref'), k = p(t, n - 0.2, 0.7), spin = p(t, flip, ref - flip, Easing.out(Easing.quad)), sx = Math.cos(spin * Math.PI * 8), up = Math.sin(spin * Math.PI) * 130, b = p(t, ref, 0.4), X = 1500;
  const bar = (y: number, v: number, kk: number, col: string, label: string) => <div style={right(200, y, X)}><U size={38} lh={1.7} style={{opacity: Math.min(1, kk * 3)}}>{label}</U><div style={{marginTop: 8, width: X, height: 70, background: C.surf, borderRadius: 4, position: 'relative'}}><div style={{position: 'absolute', right: 0, width: X * v / 100 * kk, height: 70, background: col, borderRadius: 4}} /></div></div>;
  return (<AbsoluteFill>
    <div dir="rtl" style={{...right(200, 70), opacity: p(t, n - 0.2, 0.2), display: 'flex', alignItems: 'center', gap: 50}}><Num size={380} color={C.brass}>{Math.round(S.big * k)}%</Num><Rise t={t} from={cue(S, 'cap')}><U size={62}>{S.cap[0]}<br />{S.cap[1]}</U></Rise></div>
    {t < n - 0.2 && <Rise t={t} from={s} style={right(200, 130)}><U size={110}>{S.intro}</U></Rise>}
    {bar(455, S.big, k, C.brass, S.bars[0])}{bar(620, S.ref, b, C.mute, S.bars[1])}
    <Svg o={p(t, flip, 0.2)}><g transform={`translate(380 ${260 - up}) scale(${Math.abs(sx) < 0.06 ? 0.06 : sx} 1)`}><circle r={140} fill={C.brassDark} /><circle r={124} fill={C.brass} /><circle r={104} fill="none" stroke={C.brassDark} strokeWidth={5} strokeDasharray="4 12" /><text textAnchor="middle" y={38} fontFamily="Barlow" fontSize={110} fill={C.bg}>{b > 0 ? S.ref : '?'}</text></g>
      <path d={`M${1720 - X * S.ref / 100} 520 V830`} stroke={C.text} strokeWidth={4} strokeDasharray="10 10" opacity={b} /></Svg>
    <Rise t={t} from={ref + 0.1} style={right(200 + X * S.ref / 100 + 24, 775)}><U size={34} lh={1.8}>{S.refText}</U></Rise>
  </AbsoluteFill>);
};

const Hundred: F = ({S}) => {
  const t = useT();
  const box = (r: number, x: any, show: number, at: number) => { const k = p(t, at - 0.1, 0.8), col = tone(x.tone); return (<div style={{...right(r, 60), opacity: p(t, show)}}><U size={54}>{x.label}</U><div dir="rtl" style={{display: 'flex', gap: 50, marginTop: 10, alignItems: 'center'}}>
    <svg viewBox="0 0 400 400" width={410}>{Array.from({length: 100}, (_, i) => { const on = i < Math.round(x.n * k); return <circle key={i} cx={380 - (i % 10) * 40} cy={Math.floor(i / 10) * 40 + 20} r={on ? 16 : 12} fill={on ? col : C.line} />; })}</svg>
    <div><Num size={200} color={col} style={{opacity: k > 0 ? 1 : 0}}>{Math.round(x.n * k)}%</Num><U size={40} color={C.mute} style={{opacity: k > 0 ? 1 : 0}}>{x.sub}</U></div></div></div>); };
  return (<AbsoluteFill>{box(130, S.a, cue(S, 'showA'), cue(S, 'a'))}{box(1010, S.b, cue(S, 'showB'), cue(S, 'b'))}
    <Rise t={t} from={cue(S, 'line')} style={abs(0, 635, 1920)}><U size={76} style={{textAlign: 'center'}}>{S.line[0]}<span style={{color: C.brass, opacity: p(t, cue(S, 'accent'), 0.3)}}>{S.line[1]}</span></U><Mono size={26} style={{textAlign: 'center', opacity: p(t, cue(S, 'accent') + 0.3)}}>{S.small}</Mono></Rise></AbsoluteFill>);
};

const Crowd: F = ({S}) => {
  const t = useT(), s = S.start, say = cue(S, 'say'), act = cue(S, 'act');
  return (<AbsoluteFill><Rise t={t} from={s} style={abs(0, 34, 1920)}><U size={80} style={{textAlign: 'center'}}>{S.title}</U></Rise>
    <Svg>{[3, 2, 1, 0].map((ci, i) => { const k = pop(t, s + 0.25 + i * 0.2, 0.45), x = 270 + (3 - i) * 460, q = p(t, act + i * 0.05, 0.25), b = pop(t, say - 0.5 + i * 0.16, 0.35), u = S.bubbles[i], ur = /[\u0600-\u06FF]/.test(u); return (<g key={i} opacity={Math.min(1, k)}>
      <g transform={`translate(${x} ${575 + (1 - k) * 120}) scale(1.02)`}><Person who={cast[ci]} t={t} seed={i} look={q * (i % 2 ? -1 : 1)} mouth={t > s + 1.5 && t < act ? Math.abs(Math.sin(t * 13 + i * 2)) * 0.7 : 0} /></g>
      <g transform={`translate(${x} 335) scale(${b})`}><rect x={-205} y={-60} width={410} height={106} rx={18} fill={C.card} /><path d="M-18 44 L0 78 L24 44Z" fill={C.card} /><Tx x={0} y={ur ? 8 : 6} f={ur ? 'Nas' : 'Atk'} w={600} size={ur ? 38 : 34} fill={C.ink}>{u}</Tx></g></g>); })}<Floor /></Svg></AbsoluteFill>);
};

// a belief is examined under a lens, then many results pop up one by one, then two groups are compared
const Probe: F = ({S}) => {
  const t = useT(), s = S.start, g0 = cue(S, 'grid'), g1 = cue(S, 'gridEnd'), li = cue(S, 'a'), tr = cue(S, 'b'), join = cue(S, 'join'), z = cue(S, 'result'), dif = li - 0.15;
  const m = p(t, join, Math.max(0.5, z - join + 0.15), Easing.inOut(Easing.cubic)), gap = mix(230, 2, m), lens = 1 - p(t, g0 - 0.15, 0.4), n = Math.min(S.n, Math.floor(p(t, g0, g1 - g0 + 0.7, Easing.linear) * S.n + 0.001)), gone = p(t, dif - 0.2, 0.3);
  const lx = 960 + Math.sin((t - s) * 1.9) * 260, ly = 480 + Math.cos((t - s) * 1.3) * 70, look = Math.sin((t - s) * 1.9) * 0.9;
  return (<AbsoluteFill>
    <Rise t={t} from={s} style={right(130, 20)}>{t < join && <U size={68}>{t < dif ? S.titles[0] : S.titles[1]}</U>}</Rise><Rise t={t} from={join} style={right(130, 20)}><U size={68}>{S.titles[2]}</U></Rise>
    <Svg>
      {lens > 0 && <g opacity={lens * p(t, s, 0.3)}><g transform="translate(960 500) scale(1.1)"><Eye look={look} /></g>
        <clipPath id="lens"><circle cx={lx} cy={ly} r={165} /></clipPath><g clipPath="url(#lens)"><rect width={1920} height={1080} fill={C.surf} /><g transform={`translate(${lx} ${ly}) scale(1.8) translate(${-lx} ${-ly}) translate(960 500) scale(1.1)`}><g transform={`translate(${look * 150} -6)`}><circle r={112} fill={C.brassDark} /><circle r={104} fill={C.brass} /><circle r={50} fill="#101116" /><circle cx={24} cy={-30} r={17} fill="#fff" /></g></g></g>
        <circle cx={lx} cy={ly} r={165} fill="none" stroke={C.text} strokeWidth={18} /><path d={`M${lx - 120} ${ly + 120}l-130 130`} stroke={C.text} strokeWidth={38} strokeLinecap="round" /></g>}
      {Array.from({length: n}, (_, i) => { const k = pop(t, g0 + (i / S.n) * (g1 - g0 + 0.7), 0.3), e = Math.sin(t * 3 + i) * 14; return <g key={i} transform={`translate(${1660 - (i % 8) * 200} ${270 + Math.floor(i / 8) * 135}) scale(${k * (1 - gone)})`}><path d="M-55 0Q0 -48 55 0Q0 44 -55 0Z" fill="#EFE8D7" stroke={C.line} strokeWidth={3} /><circle cx={e} r={19} fill={C.brass} /><circle cx={e} r={9} fill="#101116" /></g>; })}
      <g opacity={p(t, dif, 0.3)} transform="translate(1100 190)"><path d="M-620 400H620" stroke={C.mute} strokeWidth={4} />
        <g opacity={p(t, li, 0.3)}><path d={bell(gap) + 'Z'} fill={C.red} opacity={0.35} /><path d={bell(gap)} fill="none" stroke={C.red} strokeWidth={7} /></g><g opacity={p(t, tr, 0.3)}><path d={bell(-gap) + 'Z'} fill={C.green} opacity={0.3} /><path d={bell(-gap)} fill="none" stroke={C.green} strokeWidth={7} strokeDasharray={m > 0.9 ? '22 16' : undefined} /></g>
        <Tx x={mix(gap, 300, m)} y={mix(38, 175, m)} size={46} fill={C.red} o={p(t, li, 0.3)}>{S.a}</Tx><Tx x={mix(-gap, -300, m)} y={mix(38, 175, m)} size={46} fill={C.green} o={p(t, tr, 0.3)}>{S.b}</Tx><Tx x={500} y={458} size={30} fill={C.mute}>{S.low}</Tx><Tx x={-500} y={458} size={30} fill={C.mute}>{S.high}</Tx></g></Svg>
    <div dir="rtl" style={{...right(170, 735), display: 'flex', alignItems: 'center', gap: 26, opacity: p(t, g0, 0.3) * (1 - gone)}}><Num size={130} color={C.brass}>{n}</Num><U size={52}>{S.unit}</U></div>
    {t >= z - 0.1 && <div dir="rtl" style={{...right(130, 665), display: 'flex', alignItems: 'center', gap: 40, transform: `scale(${mix(1.25, 1, p(t, z - 0.1, 0.25))})`, transformOrigin: 'right center'}}><Num size={190} color={C.brass}>{S.result[0]}</Num><U size={56}>{S.result[1]}</U></div>}
    <div style={{...abs(110, 180, 420), opacity: p(t, dif) * 0.9}}><U size={24} color={C.mute} style={{textAlign: 'left'}}>{t < join ? S.note[0] : S.note[1]}</U></div><Source t={t} from={z + 0.1} c={S.cite} top={680} />
  </AbsoluteFill>);
};

export const Stamp: React.FC<{k: number; size?: number; text: string; color?: string}> = ({k, size = 1, text, color = C.red}) => <div style={{transform: `rotate(-7deg) scale(${mix(2.4, 1, k) * size})`, opacity: Math.min(1, k * 2.5), border: `14px solid ${color}`, borderRadius: 18, padding: '0 56px 26px', background: C.bg}}><U size={140} w={700} lh={2.05} color={color}>{text}</U></div>;
const Verdict: F = ({S}) => {
  const t = useT(), m = cue(S, 'stamp'), k = p(t, m - 0.08, 0.16, Easing.in(Easing.quad)), sh = t > m + 0.08 && t < m + 0.4 ? Math.sin(t * 90) * 10 * (1 - (t - m - 0.08) / 0.32) : 0;
  const g = p(t, S.start + 0.3, Math.max(0.8, m - S.start - 0.7), sweep), gone = p(t, m - 0.4, 0.3), note = S.cues.note ?? m;
  return (<AbsoluteFill style={{transform: `translate(${sh}px, ${sh * 0.6}px) scale(${1 + 0.006 * (t - S.start)})`}}>
    <Rise t={t} from={S.start} style={abs(210, 110, 1500)}><div style={{background: C.card, padding: '24px 70px 36px', transform: 'rotate(1deg)', borderRadius: 6}}><U size={36} color={C.brassDark} lh={1.8}>مشہور بات</U><U size={S.claimSize ?? 98} w={600} color={C.ink}>{S.claim}</U></div></Rise>
    <Rise t={t} from={cue(S, 'our')} style={right(230, 560)}><U size={60}>ہمارا فیصلہ</U><U size={34} color={C.mute} style={{opacity: p(t, note), transform: `translateX(${(1 - p(t, note)) * 50}px)`}}>{S.note}</U></Rise>
    <Svg o={p(t, S.start + 0.2, 0.3) * (1 - gone)}><g transform={`translate(${mix(1560, 760, g)} ${335 + Math.sin(g * 9) * 18})`}><path d="M-62 62 L-150 150" stroke={C.brassDark} strokeWidth={30} strokeLinecap="round" /><circle r={88} fill={C.brass} fillOpacity={0.14} stroke={C.brass} strokeWidth={16} /></g></Svg>
    <div style={abs(280, 470)}>{t > m - 0.08 && <Stamp k={k} text={S.stamp} color={tone(S.tone)} />}</div></AbsoluteFill>);
};

const Steps: F = ({S}) => {
  const t = useT(), c = [0, 1, 2].map(i => cue(S, 's' + i)), froms = [c[0] + 0.1, c[1], c[1] + 0.6];
  return (<AbsoluteFill><Rise t={t} from={S.start} style={right(130, 15)}><U size={78}>{S.title}</U></Rise>
    <div style={right(130, 195)}>{S.steps.map((x: string, i: number) => { const k = pop(t, c[i], 0.4), now = t >= c[i] && (i === 2 || t < c[i + 1]); return <div key={x} dir="rtl" style={{display: 'flex', alignItems: 'center', gap: 34, height: 148, opacity: Math.min(1, k), transform: `translateX(${(1 - k) * 50}px)`}}><div style={{fontFamily: 'Barlow', fontSize: 100, width: 60, color: C.brass}}>{i + 1}</div><U size={60} color={now ? C.text : C.mute} w={now ? 700 : 400}>{x}</U></div>; })}</div>
    <div style={{...abs(130, 170, 850, 480), background: C.surf, borderRadius: 24, opacity: p(t, S.start + 0.2)}} />
    {S.chat.map((x: string, i: number) => { const k = pop(t, froms[i], 0.35), me = i === 1; return <div key={x} style={{position: 'absolute', top: 195 + i * 115, ...(me ? {left: 170} : {right: 975}), background: me ? C.brass : C.card, padding: '0 34px 6px', borderRadius: 22, opacity: Math.min(1, k), transform: `scale(${k})`, transformOrigin: me ? 'left top' : 'right top'}}><U size={38} w={500} color={me ? C.bg : C.ink}>{x}</U></div>; })}
    <Rise t={t} from={c[2]} style={right(985, 545)}><U size={34} color={C.brass}>{S.after}</U></Rise>
    <Rise t={t} from={cue(S, 'warn')} style={abs(130, 690, 1660)}><div dir="rtl" style={{borderRight: `10px solid ${C.red}`, background: C.surf, padding: '2px 40px 10px', display: 'flex', alignItems: 'center', gap: 50}}><U size={52}>{S.warn[0]}<span style={{color: C.red, fontWeight: 700, opacity: mix(0.3, 1, p(t, cue(S, 'strong'), 0.2))}}>{S.warn[1]}</span></U><U size={34} color={C.mute} style={{opacity: p(t, cue(S, 'note') - 0.2)}}>{S.warn[2]}</U></div></Rise></AbsoluteFill>);
};

const Thought: F = ({S}) => {
  const t = useT(), aw = p(t, cue(S, 'away'), 0.35), nn = cue(S, 'strike'), th = cue(S, 'bubble'), k = pop(t, th - 0.1, 0.45);
  return (<Svg><path d="M1200 0 H1400 L1770 900 H830Z" fill={C.brass} opacity={C.light} /><g transform="translate(1300 420) scale(1.35)"><Person who={cast[S.who]} t={t} look={-aw} up={aw} /></g><g transform={`translate(${430 - 60 * (1 - p(t, S.start, 0.6))} 610) scale(1.05)`} opacity={p(t, S.start, 0.4)}><Person who={cast[(S.who + 2) % cast.length]} t={t} seed={2} look={0.9 * p(t, S.start + 0.5, 0.3)} up={p(t, th, 0.4)} hand={p(t, aw ? cue(S, 'away') + 0.3 : 1e6, 0.4) * (1 - p(t, nn, 0.4))} /></g><Floor />
    <g opacity={p(t, cue(S, 'word'), 0.2) * (1 - p(t, th - 0.4, 0.3))}><Tx x={620} y={370} w={700} size={150} fill={C.red}>{S.word}</Tx><path d={`M${850 - 460 * p(t, nn, 0.4)} 318 H850`} stroke={C.text} strokeWidth={14} opacity={t > nn ? 1 : 0} /></g>
    <g transform={`translate(620 280) scale(${k})`}><circle cx={450} cy={150} r={16} fill={C.card} /><circle cx={390} cy={108} r={28} fill={C.card} /><rect x={-390} y={-130} width={740} height={250} rx={120} fill={C.card} /><Tx x={-20} y={14} size={56} fill={C.ink}>{S.bubble}</Tx></g></Svg>);
};

// days get ticked off one by one
const Calendar: F = ({S}) => {
  const t = useT(), f = cue(S, 'fill'), d = cue(S, 'done'), pu = cue(S, 'punch'), k = p(t, f, Math.min(d - f, 4), Easing.linear), q = p(t, pu, 0.4), n = Math.floor(k * S.n + 0.001);
  return (<AbsoluteFill><div style={{opacity: 1 - q * 0.82}}><Svg><g transform="translate(110 120)"><rect x={-20} y={-20} width={1090} height={490} rx={24} fill={C.surf} />{Array.from({length: S.n}, (_, i) => { const on = i < n, x = 900 - (i % 7) * 150, y = Math.floor(i / 7) * 150, a = pop(t, f + (i + 1) / S.n * Math.min(d - f, 4) - 0.05, 0.25); return <g key={i} transform={`translate(${x} ${y})`}><rect width={134} height={134} rx={14} fill={C.card} /><text x={20} y={46} fontFamily="Barlow" fontSize={36} fill={C.mute}>{i + 1}</text>{on && <path d="M38 78l24 26l44-56" stroke={C.green} strokeWidth={14 * a} fill="none" strokeLinecap="round" strokeLinejoin="round" />}</g>; })}</g></Svg>
    <div style={{...right(150, 110), textAlign: 'right'}}><Num size={360} color={C.brass}>{Math.max(1, n)}</Num><U size={70} style={{textAlign: 'right'}}>دن</U></div><Rise t={t} from={d} style={right(150, 610)}><U size={80} w={700} color={C.green}>{S.done}</U></Rise></div>
    <Rise t={t} from={pu} style={abs(0, 270, 1920)}><U size={130} w={700} style={{textAlign: 'center'}}>{S.punch}</U></Rise></AbsoluteFill>);
};

// where a popular idea first came from
const Origin: F = ({S}) => {
  const t = useT(), y = cue(S, 'year'), b = cue(S, 'book'), m = cue(S, 'mirror'), no = cue(S, 'not'), k = pop(t, b, 0.5), mk = p(t, m, 0.5), days = Math.round(21 * p(t, m + 0.4, 2, Easing.linear));
  return (<AbsoluteFill><Rise t={t} from={y - 0.1} style={right(120, 70)}><Num size={190} color={C.brass}>{S.year}</Num></Rise><Rise t={t} from={y + 1} style={right(120, 250)}><U size={62} w={600}>{S.author[0]}</U><U size={40} color={C.mute} lh={1.7}>{S.author[1]}</U></Rise>
    <Svg>
      <g opacity={p(t, y + 0.6, 0.4) * (1 - mk)} transform={`translate(${mix(560, 300, p(t, b, 0.5))} 490)`}><Person who={cast[3]} t={t} mouth={talking(t, S) * 0.7} look={0.5} /></g>
      <g opacity={Math.min(1, k) * (1 - mk)} transform={`translate(820 430) scale(${k}) rotate(4)`}><rect x={-150} y={-210} width={300} height={420} rx={10} fill={C.brass} /><rect x={-150} y={-210} width={34} height={420} fill={C.brassDark} /><rect x={-90} y={-130} width={210} height={110} fill={C.card} /><text x={15} y={-82} textAnchor="middle" fontFamily="Atk" fontWeight={700} fontSize={27} fill={C.ink}>{S.book.split('-')[0]}-</text><text x={15} y={-48} textAnchor="middle" fontFamily="Atk" fontWeight={700} fontSize={27} fill={C.ink}>{S.book.split('-')[1]}</text></g>
      <g opacity={mk}><g transform="translate(330 490)"><Person who={cast[1]} t={t} look={0.9} hand={p(t, m + 0.5)} /></g><rect x={560} y={150} width={430} height={640} rx={210} fill={C.card} stroke={C.brass} strokeWidth={20} /><clipPath id="mir"><rect x={570} y={160} width={410} height={620} rx={200} /></clipPath><g clipPath="url(#mir)"><g transform="translate(775 490) scale(-1 1)"><Person who={cast[1]} t={t} look={0.9} hand={p(t, m + 0.5)} /></g></g></g><Floor /></Svg>
    <div style={{opacity: mk * (1 - p(t, no - 0.2, 0.3))}}><div dir="rtl" style={{...right(120, 520), display: 'flex', alignItems: 'center', gap: 24}}><Num size={200} color={C.brass}>{days}</Num><U size={62}>دن</U></div><div style={right(120, 720)}><U size={38} color={C.mute} lh={1.6}>{S.caption}</U></div></div>
    <div style={right(120, 425)}>{S.not.map((x: string, i: number) => <Rise key={x} t={t} from={i ? cue(S, 'x' + (i - 1)) : no}><U size={64} w={i ? 400 : 700} lh={1.95}><span style={{color: i ? C.red : C.green, fontFamily: 'Atk'}}>{i ? '✕' : '✓'}</span> {x}</U></Rise>)}</div></AbsoluteFill>);
};

// a number line, right to left
const Range: F = ({S}) => {
  const t = useT(), X0 = 1760, W = 1600, x = (v: number) => X0 - W * v / S.scale, a = cue(S, 'min'), b = cue(S, 'max'), v = cue(S, 'avg'), m = cue(S, 'myth'), grow = p(t, b, 1.1, sweep), Y = 545;
  const pin = (n: number, label: string, at: number, up: boolean, col: string, size = 120) => { const k = pop(t, at, 0.45); return <g opacity={Math.min(1, k)} transform={`translate(${x(n)} ${Y})`}><path d={`M0 0V${(up ? -110 : 110) * k}`} stroke={col} strokeWidth={6} /><circle r={18 * k} fill={col} /><text textAnchor="middle" y={up ? -130 : 215} fontFamily="Barlow" fontSize={size} fill={col}>{Math.round(n * Math.min(1, k))}</text><Tx x={0} y={up ? -130 - size * 1.05 : 280} size={36} fill={C.text}>{label}</Tx></g>; };
  return (<AbsoluteFill><Rise t={t} from={S.start} style={right(150, 15)}><U size={74}>{S.title}</U></Rise><Svg><path d={`M${X0} ${Y}H${X0 - W * p(t, S.start, 0.9)}`} stroke={C.line} strokeWidth={16} strokeLinecap="round" />
    {Array.from({length: 28}, (_, i) => <path key={i} d={`M${x(i * 10)} ${Y - 14}v28`} stroke={C.mute} strokeWidth={3} opacity={p(t, S.start + i * 0.03, 0.3)} />)}
    <path d={`M${x(S.min[0])} ${Y}H${mix(x(S.min[0]), x(S.max[0]), grow)}`} stroke={C.brass} strokeWidth={26} strokeLinecap="round" opacity={t > b ? 0.55 : 0} />
    {pin(S.min[0], S.min[1], a, true, C.text)}{pin(S.max[0], S.max[1], b + 0.6, true, C.text)}{pin(S.avg[0], S.avg[1], v, true, C.brass, 150)}{pin(S.myth[0], S.myth[1], m, false, C.red, 130)}
    {t > m + 0.8 && <g opacity={p(t, m + 0.8)}><path d={`M${x(21) - 30} ${Y + 60}H${x(66)}`} stroke={C.red} strokeWidth={6} strokeDasharray="12 10" /><Tx x={x(66) - 130} y={Y + 90} size={60} w={700} fill={C.red}>3x</Tx></g>}</Svg><Source t={t} from={v + 1.2} c={S.cite} top={650} /></AbsoluteFill>);
};

// a chain of days with one missing link, while the line above keeps rising
const Streak: F = ({S}) => {
  const t = useT(), s = S.start, ms = cue(S, 'miss'), ok = cue(S, 'ok'), n = S.days, x = (i: number) => 1700 - i * (1540 / (n - 1)), y = (i: number) => 560 - 330 * (1 - Math.exp(-i / 4.5)), first = p(t, s + 0.2, Math.max(0.6, ms - s - 0.3), Easing.linear) * (S.missAt - 1), rest = p(t, ms + 0.9, Math.max(0.8, ok - ms - 0.7), Easing.linear) * (n - S.missAt), upto = first + (t > ms + 0.9 ? 1 + rest : 0);
  let d = ''; for (let i = 0; i <= upto; i += 0.25) d += `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(i).toFixed(1)}`;
  return (<AbsoluteFill><Rise t={t} from={s} style={right(150, 15)}><U size={74}>{S.title}</U></Rise><Svg><path d="M160 600H1750V200" stroke={C.line} strokeWidth={5} fill="none" /><path d={d} stroke={C.green} strokeWidth={14} fill="none" strokeLinecap="round" />
    {Array.from({length: n}, (_, i) => { const miss = i === S.missAt - 1, on = i <= upto + 0.01, k = miss ? pop(t, ms, 0.4) : on ? 1 : 0; return <g key={i} transform={`translate(${x(i)} 690)`}><circle r={44} fill={C.surf} stroke={miss && k ? C.red : C.line} strokeWidth={5} /><g transform={`scale(${k})`}>{miss ? <path d="M-17 -17L17 17M17 -17L-17 17" stroke={C.red} strokeWidth={11} strokeLinecap="round" /> : <><circle r={44} fill={C.green} /><path d="M-19 1l13 15l25-30" stroke={C.bg} strokeWidth={10} fill="none" strokeLinecap="round" strokeLinejoin="round" /></>}</g></g>; })}
    <circle cx={x(Math.max(0, upto))} cy={y(Math.max(0, upto))} r={20} fill={C.brass} /></Svg><div style={right(190, 165)}><U size={34} color={C.mute} lh={1.8}>{S.y}</U></div>
    <Rise t={t} from={ok} style={abs(0, 745, 1920)}><U size={70} w={700} color={C.green} style={{textAlign: 'center'}}>{S.ok}</U></Rise></AbsoluteFill>);
};

// three steps that feed each other
const Loop: F = ({S}) => {
  const t = useT(), c = cue(S, 'center'), P: [number, number][] = [[1440, 330], [960, 700], [480, 330]], cx = 960, cy = 420, run = p(t, c - 0.2, 0.5);
  const arc = (i: number) => { const a = P[i], b = P[(i + 1) % 3], far = i === 2 ? -170 : 60; return `M${a[0]} ${a[1]}Q${(a[0] + b[0]) / 2 + (i === 0 ? 130 : i === 1 ? -130 : 0)} ${(a[1] + b[1]) / 2 + (i === 2 ? far : 90)} ${b[0]} ${b[1]}`; };
  return (<AbsoluteFill><Rise t={t} from={S.start} style={right(150, 0)}><U size={70}>{S.title}</U></Rise><Svg>
    {[0, 1, 2].map(i => { const k = i < 2 ? p(t, cue(S, 'n' + (i + 1)) - 0.4, 0.6) : p(t, cue(S, 'n2') + 0.5, 0.7); return <path key={i} d={arc(i)} pathLength={1} fill="none" stroke={C.brass} strokeWidth={12} strokeDasharray="1" strokeDashoffset={1 - k} opacity={k > 0 ? 0.8 : 0} />; })}
    {[0, 1, 2].map(i => <g key={'g' + i} opacity={p(t, S.start + 0.15 * i, 0.4)} transform={`translate(${P[i][0]} ${P[i][1]})`}><rect x={-250} y={-105} width={500} height={210} rx={105} fill={C.surf} stroke={C.line} strokeWidth={5} strokeDasharray="18 14" /><text textAnchor="middle" y={36} fontFamily="Barlow" fontSize={100} fill={C.line}>{i + 1}</text></g>)}
    {[0, 1, 2].map(i => { const k = pop(t, cue(S, 'n' + i), 0.45), pulse = run * Math.max(0, Math.sin((t * 1.2 - i / 3) * Math.PI * 2)) * 0.06; return <g key={i} transform={`translate(${P[i][0]} ${P[i][1]}) scale(${k * (1 + pulse)})`}><rect x={-250} y={-105} width={500} height={210} rx={105} fill={C.card} stroke={C.brass} strokeWidth={8} /><Tx x={0} y={-8} size={52} w={700} fill={C.ink}>{S.nodes[i][0]}</Tx><Tx x={0} y={66} size={32} fill={ep.theme === 'notebook' ? C.mute : C.brassDark}>{S.nodes[i][1]}</Tx></g>; })}
    {run > 0 && <g opacity={run}><Tx x={cx} y={cy + 20} size={mix(60, 92, run)} w={700} fill={C.green}>{S.center}</Tx></g>}</Svg></AbsoluteFill>);
};

const Outro: F = ({S}) => {
  const t = useT(), a = S.cues.a !== undefined ? S.start : S.start + 0.1, b = S.cues.b ?? S.start + 0.5, l = S.cues.b !== undefined ? S.end : S.start + 0.8;
  return (<AbsoluteFill style={{textAlign: 'center'}}><div style={abs(0, 110, 1920)}><Rise t={t} from={a}><U size={108} w={600} lh={2.3} style={{textAlign: 'center'}}>{S.a}</U></Rise><Rise t={t} from={b}><U size={108} w={600} lh={2.3} color={C.brass} style={{textAlign: 'center'}}>{S.b}</U></Rise></div>
    <div style={{...abs(960 - 280 * p(t, l, 0.7), 690), width: 560 * p(t, l, 0.7), height: 4, background: C.brass}} /><Rise t={t} from={l + 0.2} style={abs(0, 735, 1920)}><Mono size={26} style={{textAlign: 'center'}}>{ep.sources.join(' · ')}</Mono></Rise></AbsoluteFill>);
};

export const SCENES: Record<string, F> = {...MORE, person: PersonScene, title: Title, study: Study, origin: Origin, compare: Compare, hundred: Hundred, crowd: Crowd, probe: Probe, verdict: Verdict, steps: Steps, thought: Thought, calendar: Calendar, range: Range, streak: Streak, loop: Loop, outro: Outro};
