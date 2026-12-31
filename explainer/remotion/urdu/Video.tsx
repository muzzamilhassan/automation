import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile} from 'remotion';
import {ep} from './props';
import {C, FPS, U, Person, cast, p, right, abs, useT, type Sc, type W} from './kit';
import {SCENES} from './scenes';
import {Brain} from './more';
const scenes = ep.scenes as unknown as Sc[];

// ---- captions: whole sentences cut into even parts, real spaces between words (or Urdu letters join up) ----
export const groupsOf = (max: number) => scenes.flatMap(l => {
  const sents: W[][] = [[]]; for (const w of l.words) { sents[sents.length - 1].push(w); if (/[۔؟:]$/.test(w.w)) sents.push([]); }
  return sents.filter(x => x.length).flatMap(sen => {
    const len = (a: W[]) => a.reduce((n, w) => n + w.w.length + 1, 0), parts = Math.ceil(len(sen) / max), out: W[][] = [[]];
    for (const w of sen) { const cur = out[out.length - 1]; if (out.length < parts && cur.length && len(cur) + w.w.length / 2 > len(sen) / parts) out.push([w]); else cur.push(w); }
    return out;
  });
});
const groups = groupsOf(46);
const Captions: React.FC = () => {
  const t = useT(), i = groups.findIndex((g, j) => t >= g[0].s - 0.05 && t < Math.min(g[g.length - 1].e + 0.5, groups[j + 1] ? groups[j + 1][0].s - 0.05 : 1e9));
  if (i < 0) return null;
  return <div dir="rtl" style={{...abs(0, 905, 1920), textAlign: 'center', fontFamily: 'Nas', fontWeight: 500, fontSize: 48, lineHeight: 2.6, whiteSpace: 'nowrap'}}>{groups[i].map((w, j) => <React.Fragment key={j}>{j ? ' ' : ''}<span style={{color: t >= w.s - 0.03 && t < (groups[i][j + 1]?.s ?? w.e + 0.4) - 0.03 ? C.brass : C.text, display: 'inline-block'}}>{w.w}</span></React.Fragment>)}</div>;
};
export const SOUND: Record<string, [string, number]> = {stamp: ['stamp', 0.8], big: ['ding', 0.3], result: ['ding', 0.3], avg: ['ding', 0.3], center: ['ding', 0.3], ok: ['ding', 0.25], done: ['ding', 0.25], lit: ['ding', 0.3], all: ['ding', 0.3], b1: ['ding', 0.25], other: ['ding', 0.25], same: ['ding', 0.25], both: ['ding', 0.25]};
export const QUIET = ['show', 'line', 'our', 'join', 'grid', 'punch', 'cap', 'flip', 'accent'];

export const Sounds: React.FC<{starts: number[]}> = ({starts}) => (<>
      {scenes.map((s, i) => s.audio && <Sequence key={i} from={Math.round(s.audio.at * FPS)} durationInFrames={Math.ceil((s.audio.to - s.audio.from) * FPS)}><Audio src={staticFile('ep/full.wav')} startFrom={Math.round(s.audio.from * FPS)} /></Sequence>)}
      {scenes.flatMap((s, i) => Object.entries(s.cues).filter(([c]) => !QUIET.some(q => c.startsWith(q))).map(([c, at]) => { const [f, v] = SOUND[c] ?? ['tick', 0.35]; return <Sequence key={i + c} from={Math.round(at * FPS)} durationInFrames={48}><Audio src={staticFile(`sfx/${f}.wav`)} volume={v} /></Sequence>; }))}
      {starts.slice(1).map((s, i) => <Sequence key={'w' + i} from={Math.max(0, Math.round((s - 0.2) * FPS))} durationInFrames={24}><Audio src={staticFile('sfx/whoosh.wav')} volume={0.22} /></Sequence>)}
      <Audio src={staticFile('sfx/bed.wav')} volume={0.13} />
</>);

export const Demo: React.FC = () => {
  const t = useT(), starts = scenes.map((s, i) => i ? s.start - 0.25 : 0);
  return (
    <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 40%, ${C.glow} 0%, ${C.bg} 65%)`}}>
      {scenes.map((s, i) => { const a = starts[i], b = starts[i + 1] ?? 1e9, X = SCENES[s.type]; if (t < a || t >= b) return null; return <AbsoluteFill key={i} style={{opacity: i ? p(t, a, 0.2) : 1}}><X S={s} /></AbsoluteFill>; })}
      <Captions />
      <Sounds starts={starts} />
    </AbsoluteFill>);
};

// One clear message, from the 29 Dec 2026 look at popular thumbnails: name the topic, answer it, show the thing itself.
const Sheet: React.FC<{x: number; n: string; unit: string; top: string; c: string; wrong?: boolean; cross?: boolean}> = ({x, n, unit, top, c, wrong, cross = true}) => (
  <div style={{...abs(x, 400, 760, 620), background: '#fff', borderRadius: 40, boxShadow: '0 18px 0 #0005'}}>
    <div style={{height: 140, background: c, borderRadius: '40px 40px 0 0', textAlign: 'center'}}><U size={66} w={700} lh={2.05} color="#fff">{top}</U></div>
    {[44, 672].map(l => <div key={l} style={{...abs(l, -46, 44, 110), background: '#2B2F3A', borderRadius: 22}} />)}
    <div dir="rtl" style={{display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 34, height: 470}}>
      <span style={{fontFamily: 'Barlow', fontSize: unit === '%' ? 360 : 430, lineHeight: 1, color: wrong ? '#8A8F9C' : c}}>{n}</span>{unit === '%' ? <span style={{fontFamily: 'Barlow', fontSize: 210, order: 1, color: wrong ? '#8A8F9C' : c}}>%</span> : <U size={130} w={700} lh={1.4} color={wrong ? '#8A8F9C' : c}>{unit}</U>}</div>
    {wrong && cross && <svg viewBox="0 0 760 620" style={{...abs(0, 0, 760, 620), overflow: 'visible'}}><path d="M110 190L650 570M650 190L110 570" stroke="#E5322D" strokeWidth={58} strokeLinecap="round" /></svg>}
  </div>);
export const Thumb: React.FC = () => { const T = ep.thumb as any; const red = '#E5322D';
  if (T.kind === 'versus') return (
    <AbsoluteFill style={{background: '#A9DDF0'}}>
      <U size={138} w={700} lh={1.9} color="#14171F" style={{...abs(0, 62, 1920), textAlign: 'center'}}>{T.ask}</U>
      <Sheet x={1070} n={T.wrong} unit={T.unit} top={T.wrongTop} c="#5C6270" wrong cross={T.cross !== false} /><Sheet x={90} n={T.right} unit={T.unit} top={T.rightTop} c="#128A4A" />
    </AbsoluteFill>);
  if (T.kind === 'thing') return (
    <AbsoluteFill style={{background: T.thing === 'brain' ? '#FFD23F' : '#1C5D99'}}>
      <U size={T.size ?? 168} w={700} lh={1.9} color={T.thing === 'brain' ? '#14171F' : '#fff'} style={{...abs(0, 44, 1920), textAlign: 'center'}}>{T.lines[0]}</U>
      <svg viewBox="0 0 1920 1080" style={{position: 'absolute'}}>{T.thing === 'brain' ? <g transform="translate(520 690) scale(1.55)"><Brain share={0.12} on="#E5322D" /></g>
        : [[3, 250, 0.9], [0, 590, 0.9], [2, 930, 0.9]].map(([w, x, l]) => <g key={x} transform={`translate(${x} 640) scale(1.12)`}><Person who={cast[w]} t={1} look={l} seed={w} hand={w === 0 ? 1 : 0} /></g>)}</svg>
      <div style={{...abs(1130, 540, 730, 300), background: T.thing === 'brain' ? red : '#128A4A', borderRadius: 40, textAlign: 'center', transform: 'rotate(-4deg)', boxShadow: '0 18px 0 #0004'}}><U size={T.answerSize ?? 150} w={700} lh={1.75} color="#fff">{T.answer}</U></div>
    </AbsoluteFill>);
  return (
    <AbsoluteFill style={{background: '#14171F'}}>
      <svg viewBox="0 0 1920 1080" style={{position: 'absolute'}}><rect width={800} height={1080} fill="#F6C445" /><g transform="translate(400 500) scale(2.5)"><Person who={cast[T.who]} t={1} look={-1} /></g>
        {T.mark === 'none' ? null : T.mark === 'anger' ? [150, 400, 640].map((x, i) => <path key={x} d={`M${x} ${150 - (i % 2) * 30}q40 -40 0 -80q-40 -40 0 -80`} stroke={red} strokeWidth={30} fill="none" strokeLinecap="round" transform="translate(0 40)" />) : <ellipse cx={372} cy={585} rx={312} ry={140} fill="none" stroke={red} strokeWidth={30} />}{T.mark === 'anger' && <path d="M205 470L345 520M600 470L460 520" stroke="#17151A" strokeWidth={26} strokeLinecap="round" />}{T.mark !== 'none' && <g transform="translate(640 800)"><circle r={112} fill={red} stroke="#fff" strokeWidth={14} /><path d="M-44 -44L44 44M44 -44L-44 44" stroke="#fff" strokeWidth={32} strokeLinecap="round" /></g>}</svg>
      <div style={{...abs(800, 40, 1120), textAlign: 'center'}}><U size={T.size ?? 190} w={700} lh={1.95} color="#fff">{T.lines[0]}</U><U size={T.size ?? 190} w={700} lh={1.95} color="#F6C445" style={{marginTop: -40}}>{T.lines[1]}</U></div>
      <div style={{...abs(860, 790, 1000, 230), background: red, borderRadius: 30, textAlign: 'center'}}><U size={124} w={700} lh={1.65} color="#fff">{T.answer}</U></div>
    </AbsoluteFill>); };
