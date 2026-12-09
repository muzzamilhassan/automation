import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, Sequence, spring, staticFile } from "remotion";
import {
  INK, MONO, SANS, SERIF, MapAudio, MapChrome, MapStage, Vignette,
  clamp01, easeInOut, lerp, prog, rgba, useFonts, useMapState, useWorldImages,
  type Box, type MapDoc, type MapScene, type MapState,
} from "./map-core";
import { H, SEA, W } from "./world";

// MIXED DOCUMENTARY (issue #128, 2026-12-05) — one video, many ways to show a
// story. The planner gives every beat ONE "show": the map (travel, spread),
// a real old picture or a made drawing (people and events), a paper note (facts,
// a key number), a chart (a process, a comparison) or moving footage (landscapes).
// A map beat is the full Living Map. Every other beat shows its picture, note or
// chart in a big panel, with the map kept small at the right — the journey so
// far, still growing — and the narration word by word along the bottom.
// THE OWNER'S RULE (2026-12-06): nothing on the screen stays the same longer
// than two seconds. A picture beat changes every two seconds — about every six
// seconds a new picture, in between the camera closer to a detail (lib/scene-show.mjs
// `pictureShots`). Everywhere else the lane adds a `moves` time wherever the story
// itself changes nothing (`restlessMoves`): the map then looks somewhere else and
// back (map-core), the light of a note or a chart moves on, a still jumps closer.
// Everything is a pure function of the frame.

type Word = { w: string; t0: number; t1: number };
// what the media step (lib/scene-media.mjs) found for a beat
type Ready = { file?: string; source: "library" | "ai" | "stock" | "none"; credit?: string; licence?: string; as?: "still"; duration?: number; w?: number; h?: number; of?: string };
// a change of a picture beat (lib/scene-show.mjs `pictureShots`): when (ms from the start of the beat), which picture, how close the camera is
type Change = { at: number; pic: number; punch: number };
type Show = {
  kind: "archive" | "draw" | "paper" | "graphic" | "clip";
  caption?: string; title?: string; lines?: string[]; number?: string;
  steps?: string[]; bars?: Array<{ label: string; value: number; unit?: string }>;
  style?: string; ready?: Ready;
  next?: Ready[];   // the pictures after the first
  shots?: Change[]; // a change every two seconds
};
type DocScene = MapScene & { show?: Show };
export type MixedDocType = Omit<MapDoc, "scenes" | "lines"> & {
  scenes: DocScene[];
  lines: Array<{ audio: string | null; startMs: number; ms: number; words?: Word[] }>; // word times (ms inside the line) feed the captions
};

// ---- the look: paper, ink and the same night atlas as the map ----
const PAPER = "#F2EAD7";
const PAPER_INK = "#2A2722";
const PAPER_SOFT = "#5B564B";
const TAPE = "rgba(236,226,196,0.62)";
// where things go (screen rectangles: left, top, right, bottom)
const PANEL: Box = [96, 186, 1256, 826];      // the picture, note or chart
const INSET: Box = [1330, 196, 1856, 492];    // the small map
const COLUMN: Box = [1330, 596, 1856, 826];   // the year under it
const RESERVED_MIXED: Box[] = [[40, 30, 1420, 200], [1560, 40, 1900, 100], [40, 868, 1900, 1060]]; // + the captions along the bottom
const INSET_SCALE = (INSET[2] - INSET[0]) / W;
const PW = PANEL[2] - PANEL[0], PH = PANEL[3] - PANEL[1]; // the room of a panel

const bare = (s: string) => s.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "");
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const fmt = (n: number, grouping: boolean, dec: number) => (grouping ? n.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }) : n.toFixed(dec));

// when the narration of this scene first says a word of `text` (the lines of a note or the steps of a chart arrive on it)
const saidAt = (doc: MixedDocType, sc: DocScene, text: string): number | null => {
  const want = text.split(/\s+/).map(bare).filter((w) => w.length >= 3);
  if (!want.length) return null;
  for (const l of doc.lines) {
    if (l.startMs < sc.startMs || l.startMs >= sc.endMs || !l.words) continue;
    for (const w of l.words) if (want.includes(bare(w.w))) return l.startMs + w.t0;
  }
  return null;
};

// who made what is on screen (it also goes into the video description)
const creditOf = (r: Ready): string =>
  r.source === "stock" ? "Video: Pixabay"
    : r.source === "ai" ? (r.as === "still" ? "Picture made with AI" : "Illustration made with AI")
      : r.source === "library" ? `Wikimedia Commons${r.licence ? ` · ${r.licence}` : ""}`
        : "";

type PanelProps = { st: MapState; doc: MixedDocType; sc: DocScene; A: string };

// THE OWNER'S RULE: the changes the lane added to a beat (`moves`, ms from the start of the video)
// because the story itself changes nothing there — those that have happened by now
const movesBefore = (sc: DocScene, ms: number): number[] => (sc.moves || []).filter((t) => t <= ms);

// the line the planner wrote for a picture or a clip, and who made it
const CaptionBar: React.FC<{ st: MapState; at: number; caption?: string; credit: string }> = ({ st, at, caption, credit }) => {
  const slide = prog(st.ms, at, 500);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "46px 34px 20px", background: "linear-gradient(rgba(10,22,34,0) 0%, rgba(10,22,34,0.88) 55%)", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 24, transform: `translateY(${(1 - slide) * 100}%)` }}>
      <div style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 600, fontSize: 38, lineHeight: 1.15, color: INK, textShadow: "0 2px 10px rgba(0,0,0,0.7)", maxWidth: 860 }}>{caption || ""}</div>
      {credit ? <div style={{ fontFamily: MONO, fontSize: 15, letterSpacing: 0.5, color: rgba(INK, 0.62), whiteSpace: "nowrap", paddingBottom: 5 }}>{credit}</div> : null}
    </div>
  );
};

// a band of light that crosses a card every 2.2 seconds: the card is never quite still
const Sweep: React.FC<{ ms: number; start: number; alpha: number }> = ({ ms, start, alpha }) => {
  const p = (((ms - start) / 2200) % 1 + 1) % 1;
  return (
    <div style={{ position: "absolute", top: -220, bottom: -220, width: 220, left: `${lerp(-22, 118, p)}%`, transform: "skewX(-18deg)", background: "linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,1), rgba(255,255,255,0))", opacity: alpha, pointerEvents: "none" }} />
  );
};

// ---- pictures ----
// how close a punch goes and to which detail of the picture (shares of its width and height); 0 = the whole picture
const PUNCH: Array<{ z: number; x: number; y: number } | null> = [null, { z: 1.5, x: 0.3, y: 0.34 }, { z: 1.62, x: 0.7, y: 0.66 }, { z: 1.36, x: 0.5, y: 0.5 }];

/**
 * One picture of a beat on the screen. A long strip or a very tall page travels
 * across the panel; any other picture lies whole on a cream print (tape at the
 * corners) over a blurred copy of itself, and breathes: a slow zoom through its
 * time on screen. `a` is how close the camera is at the start of the change and
 * `b` how close now; `e` is how far that change has gone (a camera jump of 650 ms).
 */
const Shot: React.FC<{ st: MapState; r: Ready; a: number; b: number; e: number; alpha: number; t: number; tilt: number }> = ({ r, a, b, e, alpha, t, tilt }) => {
  const src = staticFile(r.file as string);
  const w = r.w || 16, h = r.h || 9;
  const ar = w / h;
  const wide = ar > 2.6, tall = ar < 0.6;
  // a whole picture fits the room above its caption
  const s = Math.min((PW - 150) / w, (PH - 150) / h);
  const pw = w * s, ph = h * s;
  const cw = pw + 44, chh = ph + 44;
  // where the camera goes: a point of the panel (a strip that fills it) or a point on the print
  const frame = (level: number) => {
    const p = PUNCH[level] || PUNCH[0];
    if (!p) return { z: 1, x: PW / 2, y: PH / 2 };
    if (wide || tall) return { z: p.z, x: p.x * PW, y: p.y * PH };
    return { z: p.z, x: (PW - cw) / 2 + 22 + p.x * pw, y: PH / 2 - 14 - chh / 2 + 22 + p.y * ph };
  };
  const fa = frame(a), fb = frame(b);
  return (
    <div style={{ position: "absolute", inset: 0, opacity: alpha, transform: `scale(${lerp(fa.z, fb.z, e)})`, transformOrigin: `${lerp(fa.x, fb.x, e)}px ${lerp(fa.y, fb.y, e)}px` }}>
      {/* the same picture, big and blurred, fills the room around the print */}
      <Img src={src} style={{ position: "absolute", left: -50, top: -50, width: "calc(100% + 100px)", height: "calc(100% + 100px)", objectFit: "cover", filter: "blur(28px)", transform: `scale(${1.06 + 0.06 * t})` }} />
      <div style={{ position: "absolute", inset: 0, background: "rgba(10,22,34,0.38)" }} />
      {wide || tall ? (
        <Img src={src} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: wide ? `${lerp(0, 100, easeInOut(t))}% 50%` : `50% ${lerp(0, 100, easeInOut(t))}%`, transform: `scale(${1.03 + 0.04 * t})` }} />
      ) : (
        <div style={{ position: "absolute", left: "50%", top: "50%", width: cw, height: chh, marginLeft: -cw / 2, marginTop: -chh / 2 - 14, background: PAPER, borderRadius: 6, boxShadow: "0 30px 70px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.7)", padding: 22, transform: `rotate(${tilt}deg) translateY(${-10 * t}px) scale(${1 + 0.03 * t})` }}>
          <div style={{ width: "100%", height: "100%", overflow: "hidden", background: "#111111" }}>
            <Img src={src} style={{ width: "100%", height: "100%", objectFit: "contain", transform: `scale(${1 + 0.06 * t})` }} />
          </div>
          <div style={{ position: "absolute", left: 28, top: -16, width: 120, height: 32, background: TAPE, transform: "rotate(-38deg)", boxShadow: "0 2px 6px rgba(0,0,0,0.18)" }} />
          <div style={{ position: "absolute", right: 28, top: -16, width: 120, height: 32, background: TAPE, transform: "rotate(38deg)", boxShadow: "0 2px 6px rgba(0,0,0,0.18)" }} />
        </div>
      )}
    </div>
  );
};

/**
 * A real old picture or a made drawing. THE OWNER'S RULE: the beat changes
 * every two seconds (`show.shots`) — about every six seconds the next picture
 * fades in over this one, in between the camera jumps closer to another detail
 * of the same picture and on to the next.
 */
const PicturePanel: React.FC<PanelProps> = ({ st, sc }) => {
  const { ms } = st;
  const show = sc.show as Show;
  const pics = [show.ready as Ready, ...(show.next || [])].filter((r) => r && r.file);
  const list = (show.shots || []).filter((s) => s.pic < pics.length);
  let now = -1;
  list.forEach((s, i) => { if (sc.startMs + s.at <= ms) now = i; });
  // no shot list (a timeline from before the rule): the first picture, whole, for the whole beat
  const cur: Change = now >= 0 ? list[now] : { at: 0, pic: 0, punch: 0 };
  const prev: Change | null = now > 0 ? list[now - 1] : null;
  const jump = !!prev && prev.pic === cur.pic; // the camera goes closer to another detail of the same picture…
  const since = prev ? sc.startMs + cur.at : sc.startMs; // …else the next picture fades in over the one before
  const e = prev ? prog(ms, since, jump ? 650 : 700, easeInOut) : 1;
  const next = now + 1 < list.length ? sc.startMs + list[now + 1].at : sc.endMs;
  const tilt = (i: number) => ((sc.n + i) % 2 ? -0.7 : 0.7);
  const credit = [...new Set(pics.map(creditOf).filter(Boolean))].join(" | ");
  return (
    <>
      {prev && !jump ? <Shot st={st} r={pics[prev.pic]} a={prev.punch} b={prev.punch} e={1} alpha={1 - e} t={1} tilt={tilt(prev.pic)} /> : null}
      <Shot st={st} r={pics[cur.pic]} a={jump && prev ? prev.punch : 0} b={cur.punch} e={jump ? e : 1} alpha={jump ? 1 : Math.min(1, e * 1.3)} t={clamp01((ms - since) / Math.max(1500, next - since))} tilt={tilt(cur.pic)} />
      <CaptionBar st={st} at={sc.startMs + 380} caption={show.caption} credit={credit} />
    </>
  );
};

// ---- the light that moves on when a card has said all it has to say ----
/** Which of `items` the light stands behind after `k` moves (it goes round), and which one before. */
const litNow = (items: string[], k: number): string | null => (k > 0 && items.length ? items[(k - 1) % items.length] : null);

/**
 * THE OWNER'S RULE in a chart: after every move (`moves`, ms from the start of the video) the light
 * stands behind the next box or bar that has arrived by then (and only among those).
 * `hot(i)` is how brightly it burns on item `i` at this frame.
 */
const lightOf = (times: number[], mv: number[], frame: number, fps: number) => {
  const k = mv.length;
  const q = k ? spring({ frame: frame - Math.round((mv[k - 1] / 1000) * fps), fps, config: { damping: 16, stiffness: 170 } }) : 0;
  const after = (j: number) => {
    const here = times.map((_, i) => i).filter((i) => times[i] <= mv[j - 1]);
    return here.length ? here[(j - 1) % here.length] : -1;
  };
  const on = k ? after(k) : -1;
  const was = k > 1 ? after(k - 1) : -1;
  return (i: number) => (i === on ? q : i === was ? 1 - q : 0);
};

/** A line of a note with that light behind it: `on` = it is lit now, `was` = it was lit before the light moved at `since` (ms). */
const Lit: React.FC<{ on: boolean; was: boolean; since: number; st: MapState; A: string; children: React.ReactNode }> = ({ on, was, since, st, A, children }) => {
  const q = since < 0 ? 0 : spring({ frame: st.frame - Math.round((since / 1000) * st.fps), fps: st.fps, config: { damping: 16, stiffness: 170 } });
  const alpha = on ? q : was ? 1 - q : 0;
  return (
    <div style={{ position: "relative", borderRadius: 10, margin: "0 -14px 0 -10px", padding: "6px 14px 6px 10px" }}>
      {alpha > 0.001 ? <div style={{ position: "absolute", inset: 0, borderRadius: 10, background: rgba(A, 0.3), boxShadow: `inset 0 0 0 2px ${rgba(A, 0.55)}`, opacity: alpha }} /> : null}
      <div style={{ position: "relative" }}>{children}</div>
    </div>
  );
};

/**
 * A paper note: a title, lines that arrive one by one, and one key number that
 * counts up the moment the narration says it. A beat with no picture at all
 * falls back to the same note, made from its own title — never a blank.
 * THE OWNER'S RULE: once everything has arrived, every two seconds the light
 * moves behind the next line (`moves`), so the card never sits still.
 */
const PaperPanel: React.FC<PanelProps> = ({ st, doc, sc, A }) => {
  const { ms, frame, fps } = st;
  const show = sc.show && sc.show.kind === "paper" ? sc.show : null;
  const title = (show && show.title) || sc.title.replace(/\*/g, "");
  // a beat that got no picture: its note is made from its own words — the line the
  // planner wrote for the picture and the places the beat names (they sit on the small map)
  const named: string[] = [];
  if (!show) for (const c of st.cues) {
    if (c.scene !== st.si) continue;
    for (const id of [c.id, c.from, typeof c.to === "string" ? c.to : ""]) {
      const p = id ? st.byId.get(id) : undefined;
      if (p && !named.includes(p.name)) named.push(p.name);
    }
  }
  const lines = ((show && show.lines) || [sc.show && sc.show.caption, named.length ? `On the map: ${named.slice(0, 3).join(" · ")}` : ""].filter(Boolean) as string[]).slice(0, 3);
  const m = show && show.number ? String(show.number).trim().match(/^([\d.,]+)\s*(.*)$/) : null;
  const value = m ? Number(m[1].replace(/,/g, "")) : null;
  const unit = m ? m[2] : "";
  const grouping = m ? /,/.test(m[1]) : false;
  const dec = m && /\./.test(m[1]) ? m[1].split(".")[1].length : 0;
  const hasNum = value !== null && Number.isFinite(value);
  // the number arrives on the word that says it (lib/scene-show.mjs found that word: written or
  // spelled out); without word times, shortly after the note opens
  const numT = show && hasNum ? (typeof sc.numAt === "number" ? sc.numAt : sc.startMs + 700) : 0;
  const count = hasNum ? prog(ms, numT, 1300) : 0;
  const shown = hasNum ? fmt(value * count, grouping, dec) : "";
  // the number is not on the paper until the narration reaches it: then it pops in and counts up
  const pop = hasNum ? spring({ frame: frame - Math.round((numT / 1000) * fps), fps, config: { damping: 14, stiffness: 180 } }) : 0;
  // the light that moves on: number, title, then the lines, round and round
  const mv = movesBefore(sc, ms);
  const items = [...(hasNum ? ["num"] : []), "title", ...lines.map((_, i) => `l${i}`)];
  const k = mv.length;
  const lit = litNow(items, k);
  const was = k > 1 ? items[(k - 2) % items.length] : null;
  const since = k ? mv[k - 1] : -1;
  const beat = Math.max(1500, sc.endMs - sc.startMs);
  const breathe = 1 + 0.012 * clamp01((ms - sc.startMs) / beat);
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "relative", width: 1040, transform: `rotate(-0.8deg) scale(${breathe})` }}>
        {/* the tape lies over the edge of the paper, outside its clipped face */}
        <div style={{ position: "absolute", left: "50%", top: -18, width: 180, height: 38, marginLeft: -90, background: TAPE, transform: "rotate(-2deg)", boxShadow: "0 2px 6px rgba(0,0,0,0.15)", zIndex: 1 }} />
        <div style={{ position: "relative", minHeight: 430, display: "flex", flexDirection: "column", justifyContent: "center", padding: "40px 70px 46px 96px", background: PAPER, backgroundImage: "repeating-linear-gradient(180deg, rgba(0,0,0,0) 0px, rgba(0,0,0,0) 45px, rgba(70,100,150,0.13) 45px, rgba(70,100,150,0.13) 46px)", boxShadow: "0 34px 80px rgba(0,0,0,0.6)", overflow: "hidden" }}>
          <div style={{ position: "absolute", left: 60, top: 0, bottom: 0, width: 2, background: "rgba(200,80,80,0.35)" }} />
        <div style={{ position: "relative", display: "flex", gap: 54, alignItems: "center" }}>
          {hasNum && pop > 0.001 ? (
            <Lit on={lit === "num"} was={was === "num"} since={since} st={st} A={A}>
              <div style={{ fontFamily: SERIF, fontWeight: 800, fontSize: 116, lineHeight: 0.95, color: PAPER_INK, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", opacity: pop, transform: `scale(${0.82 + 0.18 * pop})` }}>
                {shown}
                {unit ? <span style={{ fontSize: 34, fontWeight: 700, marginLeft: 14, color: PAPER_SOFT }}>{unit}</span> : null}
              </div>
            </Lit>
          ) : null}
          <div style={{ flex: "1 1 auto", minWidth: 0 }}>
            <Lit on={lit === "title"} was={was === "title"} since={since} st={st} A={A}>
              <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: hasNum ? 50 : 62, lineHeight: 1.12, color: PAPER_INK }}>{title}</div>
            </Lit>
            {lines.map((l, i) => {
              const p = spring({ frame: frame - Math.round(((sc.startMs + 520 + i * 900) / 1000) * fps), fps, config: { damping: 15, stiffness: 170 } });
              const id = `l${i}`;
              return (
                <div key={i} style={{ marginTop: 10, opacity: p, transform: `translateX(${(1 - p) * -26}px)` }}>
                  <Lit on={lit === id} was={was === id} since={since} st={st} A={A}>
                    <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                      <div style={{ width: 15, height: 15, background: A, boxShadow: `0 0 12px ${rgba(A, 0.6)}`, flex: "0 0 auto" }} />
                      <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 40, lineHeight: 1.2, color: PAPER_INK }}>{l}</div>
                    </div>
                  </Lit>
                </div>
              );
            })}
          </div>
        </div>
          <Sweep ms={ms} start={sc.startMs} alpha={0.5} />
        </div>
      </div>
    </div>
  );
};

/**
 * A chart: two to four steps of a process joined by arrows (a dot keeps
 * travelling along each arrow), or two to three bars of a comparison. Every box
 * and every bar arrives when the narration says its words; a band of light
 * crosses the chart so it never freezes. THE OWNER'S RULE for bars: once they
 * stand, every two seconds the light moves to the next bar.
 */
const GraphicPanel: React.FC<PanelProps> = ({ st, doc, sc, A }) => {
  const { ms, frame, fps } = st;
  const show = sc.show as Show;
  const steps = (show.steps || []).filter((s) => s && String(s).trim());
  const bars = (show.bars || []).filter((b) => b && Number.isFinite(b.value));
  const pw = PW, ph = PH;
  const pop = (t: number) => spring({ frame: frame - Math.round((t / 1000) * fps), fps, config: { damping: 14, stiffness: 170 } });
  // when a box or a bar arrives: on its spoken word, else one after another
  const slot = (text: string, i: number, n: number) => {
    const said = saidAt(doc, sc, text);
    if (said !== null && said < sc.endMs - 500) return said;
    const step = Math.min(1000, Math.max(350, (sc.endMs - sc.startMs - 1600) / Math.max(1, n - 1 || 1)));
    return sc.startMs + 600 + i * step;
  };
  const boxStyle: React.CSSProperties = { position: "absolute", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", padding: 16, borderRadius: 18, border: `2px solid ${rgba(A, 0.8)}`, background: "linear-gradient(180deg, rgba(62,95,130,0.40), rgba(62,95,130,0.16))", boxShadow: `0 0 0 1px rgba(0,0,0,0.25), 0 14px 34px rgba(0,0,0,0.35)` };
  const textStyle: React.CSSProperties = { fontFamily: SERIF, fontWeight: 700, fontSize: 38, lineHeight: 1.12, color: INK };
  let body: React.ReactNode = null;
  if (steps.length >= 2) {
    const n = steps.length;
    const gap = n >= 4 ? 70 : 96;
    const inner = pw - 120;
    const bw = (inner - (n - 1) * gap) / n;
    const bh = n <= 3 ? 236 : 200; // few steps: big boxes, easy to read from a phone
    const top = (ph - bh) / 2;
    const x0 = 60;
    const times = steps.map((s, i) => slot(s, i, n));
    // the light that moves from box to box
    const hot = lightOf(times, movesBefore(sc, ms), frame, fps);
    body = (
      <>
        {steps.map((s, i) => {
          const p = pop(times[i]);
          // before its word a box waits as a faint outline: the panel is never empty
          if (p <= 0.001) return <div key={i} style={{ position: "absolute", left: x0 + i * (bw + gap), top, width: bw, height: bh, borderRadius: 18, border: `1.5px dashed ${rgba(A, 0.45)}` }} />;
          return (
            <div key={i} style={{ ...boxStyle, left: x0 + i * (bw + gap), top, width: bw, height: bh, opacity: p, transform: `scale(${(0.82 + 0.18 * p) * (1 + 0.05 * hot(i))})`, boxShadow: `0 0 0 1px rgba(0,0,0,0.25), 0 14px 34px rgba(0,0,0,0.35), 0 0 0 ${3 * hot(i)}px ${rgba(A, 0.9)}, 0 0 ${40 * hot(i)}px ${rgba(A, 0.5 * hot(i))}` }}>
              {hot(i) > 0.001 ? <div style={{ position: "absolute", inset: 0, borderRadius: 16, background: rgba(A, 0.24), opacity: hot(i) }} /> : null}
              <div style={{ ...textStyle, position: "relative", fontSize: n >= 4 ? 36 : 48 }}>{s}</div>
            </div>
          );
        })}
        {steps.slice(0, -1).map((_, i) => {
          const ax = x0 + bw + i * (bw + gap) + 16;
          const ay = top + bh / 2;
          const len = gap - 32;
          const draw = prog(ms, times[i] + 250, 500);
          if (draw <= 0) return null;
          const head = prog(ms, times[i] + 650, 250);
          const t0 = times[i] + 700;
          const run = ms >= t0 ? (((ms - t0) / 1500) % 1 + 1) % 1 : -1;
          return (
            <svg key={`a${i}`} width={pw} height={ph} style={{ position: "absolute", inset: 0 }}>
              <line x1={ax} y1={ay} x2={ax + len * draw} y2={ay} stroke={A} strokeWidth={5} strokeLinecap="round" />
              <polygon points={`${ax + len - 16},${ay - 13} ${ax + len + 6},${ay} ${ax + len - 16},${ay + 13}`} fill={A} opacity={head} />
              {run >= 0 ? <circle cx={ax + len * run} cy={ay} r={8} fill="#FFF6DE" opacity={0.95 * Math.sin(run * Math.PI)} /> : null}
            </svg>
          );
        })}
      </>
    );
  } else if (bars.length >= 2) {
    const n = bars.length;
    const max = Math.max(...bars.map((b) => Math.max(0, b.value)), 1e-9);
    const row = 128;
    const top = (ph - n * row) / 2 + 10;
    const tx = 330, tw = 590;
    const times = bars.map((b, i) => slot(b.label, i, n));
    // the light that moves from bar to bar
    const hot = lightOf(times, movesBefore(sc, ms), frame, fps);
    body = bars.map((b, i) => {
      const p = pop(times[i]);
      const y = top + i * row;
      // before its word a bar waits as an empty outline: the panel is never empty
      if (p <= 0.001) return <div key={i} style={{ position: "absolute", left: tx, top: y + 25, width: tw, height: 46, borderRadius: 23, border: `1.5px dashed ${rgba(A, 0.45)}` }} />;
      const share = Math.max(0, b.value) / max;
      const unit = b.unit && b.unit !== "%" ? ` ${b.unit}` : "";
      const val = `${fmt(b.value * p, Math.abs(b.value) >= 1000, Number.isInteger(b.value) ? 0 : 1)}${b.unit === "%" ? "%" : unit}`;
      return (
        <div key={i} style={{ position: "absolute", left: 60, right: 60, top: y, height: 96, opacity: p, transform: `translateX(${(1 - p) * -30}px)` }}>
          {hot(i) > 0.001 ? <div style={{ position: "absolute", inset: "-10px -18px", borderRadius: 16, background: rgba(A, 0.16), boxShadow: `0 0 24px ${rgba(A, 0.25)}`, opacity: hot(i) }} /> : null}
          <div style={{ position: "absolute", left: 0, top: 0, width: 250, height: 96, display: "flex", alignItems: "center", fontFamily: MONO, fontWeight: 700, fontSize: 27, lineHeight: 1.1, color: INK }}>{b.label}</div>
          <div style={{ position: "absolute", left: tx, top: 25, width: tw, height: 46, borderRadius: 23, background: "rgba(243,239,230,0.12)", overflow: "hidden" }}>
            <div style={{ width: `${Math.max(3, share * tw * p)}px`, height: "100%", borderRadius: 23, background: `linear-gradient(90deg, ${rgba(A, 0.5)}, ${A})`, boxShadow: `0 0 18px ${rgba(A, 0.5)}` }} />
          </div>
          <div style={{ position: "absolute", left: tx + tw + 26, top: 20, fontFamily: MONO, fontWeight: 700, fontSize: 46, lineHeight: 1, color: A, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{val}</div>
        </div>
      );
    });
  }
  return (
    <>
      {body}
      {(!steps.length || steps.length < 2) && bars.length < 2 ? <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", ...textStyle, fontSize: 60 }}>{sc.title.replace(/\*/g, "")}</div> : null}
      <Sweep ms={ms} start={sc.startMs} alpha={0.07} />
    </>
  );
};

/**
 * Moving footage, looping inside the beat with a slow zoom. When no clip of
 * the subject exists, the still picture the media step found stands in and
 * travels across the panel instead — and, THE OWNER'S RULE, jumps closer to a
 * detail and back every two seconds.
 */
const ClipPanel: React.FC<PanelProps> = ({ st, sc }) => {
  const { ms, frame, fps } = st;
  const show = sc.show as Show;
  const r = show.ready as Ready;
  const beat = Math.max(1500, sc.endMs - sc.startMs);
  const t = clamp01((ms - sc.startMs) / beat);
  const zoom = `scale(${1.04 + 0.08 * t})`;
  let body: React.ReactNode = null;
  if (r.source === "stock" && r.file) {
    const loop = Math.max(15, Math.round((r.duration || 8) * fps));
    const startF = Math.round((sc.startMs / 1000) * fps);
    const local = Math.max(0, frame - startF);
    const inLoop = local % loop;
    const dip = 0.35 + 0.65 * Math.min(1, inLoop / 6, (loop - inLoop) / 6); // a quick dip hides the cut where the clip starts over
    body = (
      <Sequence from={startF + local - inLoop} durationInFrames={loop}>
        <OffthreadVideo src={staticFile(r.file)} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transform: zoom, opacity: dip }} />
      </Sequence>
    );
  } else if (r.file) {
    const wide = (r.w || 16) / (r.h || 9) > 2.6;
    // every other move goes closer to a detail, the next one back
    const mv = movesBefore(sc, ms);
    const k = mv.length;
    const q = k ? prog(ms, mv[k - 1], 600, easeInOut) : 0;
    const close = k % 2 === 1;
    const spot = (close ? (k + 1) / 2 : k / 2) % 2 ? [0.68, 0.62] : [0.32, 0.38];
    const inn = close ? q : 1 - q;
    body = <Img src={staticFile(r.file)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: wide ? `${lerp(0, 100, easeInOut(t))}% 50%` : "50% 50%", transform: `${zoom} scale(${1 + 0.45 * inn})`, transformOrigin: `${50 + (spot[0] * 100 - 50) * inn}% ${50 + (spot[1] * 100 - 50) * inn}%` }} />;
  }
  return (
    <>
      {body}
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(10,22,34,0.5) 100%)" }} />
      <CaptionBar st={st} at={sc.startMs + 380} caption={show.caption} credit={creditOf(r)} />
    </>
  );
};

/** The panel of one beat with the thing it shows. A beat that needs a picture and got none shows a paper note made from its title instead. */
const ScenePanel: React.FC<PanelProps & { alpha: number }> = ({ st, doc, sc, A, alpha }) => {
  const kind = sc.show ? sc.show.kind : "paper";
  const ready = sc.show ? sc.show.ready : undefined;
  const needsPicture = kind === "archive" || kind === "draw" || kind === "clip";
  const noPicture = needsPicture && (!ready || ready.source === "none" || !ready.file);
  const enter = spring({ frame: st.frame - Math.round((sc.startMs / 1000) * st.fps), fps: st.fps, config: { damping: 16, stiffness: 150 } });
  const props = { st, doc, sc, A };
  let body: React.ReactNode;
  if (kind === "paper" || noPicture) body = <PaperPanel {...props} />;
  else if (kind === "graphic") body = <GraphicPanel {...props} />;
  else if (kind === "clip") body = <ClipPanel {...props} />;
  else body = <PicturePanel {...props} />;
  return (
    <div style={{ position: "absolute", left: PANEL[0], top: PANEL[1], width: PW, height: PH, borderRadius: 18, overflow: "hidden", background: SEA, boxShadow: "0 30px 80px rgba(0,0,0,0.55)", opacity: alpha * enter, transform: `translateY(${(1 - enter) * 36}px) scale(${0.965 + 0.035 * enter})` }}>
      {body}
    </div>
  );
};

/** The small map at the right: the whole chapter in view, the journey so far growing under it as names. */
const Inset: React.FC<{ ov: MapState; A: string }> = ({ ov, A }) => {
  const newest = [...ov.now.placed.entries()].sort((a, b) => a[1] - b[1]).slice(-3);
  return (
    <>
      <div style={{ position: "absolute", left: INSET[0], top: INSET[1], width: INSET[2] - INSET[0], height: INSET[3] - INSET[1], borderRadius: 16, overflow: "hidden", border: `1.5px solid ${rgba(A, 0.5)}`, boxShadow: "0 20px 60px rgba(0,0,0,0.55)" }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, transform: `scale(${INSET_SCALE})`, transformOrigin: "top left", filter: "brightness(1.2) saturate(1.1)" }}>
          <MapStage st={ov} weight={1 / INSET_SCALE} flow ghosts names={false} reserved={[]} pinK={2.3} />
        </div>
      </div>
      <div style={{ position: "absolute", left: INSET[0], top: INSET[3] + 18, width: INSET[2] - INSET[0], display: "flex", flexWrap: "wrap", gap: 8 }}>
        {newest.map(([id], i) => {
          const p = ov.byId.get(id);
          if (!p) return null;
          const last = i === newest.length - 1;
          return (
            <div key={id} style={{ fontFamily: MONO, fontSize: 18, lineHeight: "30px", padding: "0 12px", borderRadius: 8, color: last ? INK : rgba(INK, 0.6), background: last ? rgba(A, 0.22) : "rgba(10,22,34,0.7)", border: `1px solid ${last ? rgba(A, 0.7) : "rgba(243,239,230,0.14)"}`, whiteSpace: "nowrap" }}>{p.name}</div>
          );
        })}
      </div>
    </>
  );
};

/** The narration word by word along the bottom: a few words at a time, the word being said in the brand colour. */
const Captions: React.FC<{ doc: MixedDocType; st: MapState; A: string }> = ({ doc, st, A }) => {
  const { ms } = st;
  const line = doc.lines.find((l) => l.words && l.words.length && l.startMs <= ms && ms < l.startMs + l.ms);
  if (!line || !line.words) return null;
  const words = line.words;
  const at = ms - line.startMs;
  let wi = -1;
  words.forEach((w, i) => { if (w.t0 <= at) wi = i; });
  if (wi < 0) return null;
  // a new group after a comma or a full stop, or after six words, or before the
  // line would grow past 28 letters (it must stay on one line between rail and year)
  const bounds: number[] = [0];
  let chars = 0;
  words.forEach((w, i) => {
    if (i > 0 && (/[.,;:!?—–]$/.test(words[i - 1].w) || i - bounds[bounds.length - 1] >= 6 || chars + w.w.length + 1 > 28)) { bounds.push(i); chars = 0; }
    chars += w.w.length + 1;
  });
  let c = 0;
  bounds.forEach((b, i) => { if (b <= wi) c = i; });
  const from = bounds[c];
  const to = bounds[c + 1] ?? words.length;
  return (
    <div style={{ position: "absolute", left: 470, right: 470, bottom: 58, display: "flex", justifyContent: "center" }}>
      <div style={{ display: "inline-flex", flexWrap: "wrap", justifyContent: "center", gap: "0 18px", padding: "10px 28px", borderRadius: 16, background: "rgba(8,18,28,0.62)", boxShadow: "0 8px 30px rgba(0,0,0,0.35)" }}>
        {words.slice(from, to).map((w, i) => {
          const idx = from + i;
          const now = idx === wi;
          const text = idx === 0 ? cap(w.w) : w.w;
          const pop = now ? spring({ frame: st.frame - Math.round(((line.startMs + w.t0) / 1000) * st.fps), fps: st.fps, config: { damping: 12, stiffness: 220 } }) : 1;
          return (
            <span key={idx} style={{ fontFamily: SANS, fontWeight: 800, fontSize: 50, lineHeight: 1.15, color: now ? A : INK, opacity: idx <= wi ? 1 : 0.38, transform: now ? `translateY(${(1 - pop) * 6}px) scale(${0.92 + 0.08 * pop})` : undefined, display: "inline-block", textShadow: "0 2px 10px rgba(0,0,0,0.5)", whiteSpace: "pre" }}>{text}</span>
          );
        })}
      </div>
    </div>
  );
};

/** A soft light that drifts across the whole frame: there is never a perfectly still moment. */
const Ambient: React.FC<{ ms: number; A: string }> = ({ ms, A }) => {
  const x = 50 + 30 * Math.sin((ms / 1000) * 0.42);
  const y = 45 + 25 * Math.cos((ms / 1000) * 0.31);
  return <AbsoluteFill style={{ pointerEvents: "none", background: `radial-gradient(620px 420px at ${x}% ${y}%, ${rgba(A, 0.07)}, rgba(0,0,0,0) 70%)` }} />;
};

export const MixedDoc: React.FC<{ doc: MixedDocType }> = ({ doc }) => {
  useFonts();
  useWorldImages();
  const st = useMapState(doc, { carry: true });
  const ov = useMapState(doc, { overview: true, carry: true });
  const { ms, frame, fps, A, si } = st;
  const sc: DocScene | undefined = doc.scenes[si]; // the same scene, with what it shows
  if (!sc) return null;
  const isMap = !sc.show;
  const enter = spring({ frame: frame - Math.round((sc.startMs / 1000) * fps), fps, config: { damping: 16, stiffness: 150 } });
  const prev: DocScene | undefined = si > 0 ? doc.scenes[si - 1] : undefined;
  // the map fades out under a new picture beat; a picture beat fades out under a new map beat
  const mapAlpha = isMap ? 1 : 1 - enter;
  const panelOut = isMap && prev && prev.show && ms < sc.startMs + 900 ? 1 - enter : 0;
  return (
    <AbsoluteFill style={{ background: SEA, overflow: "hidden" }}>
      {/* a map beat: the full map, with thicker lines that keep running with light once drawn */}
      {mapAlpha > 0.001 ? (
        <div style={{ position: "absolute", inset: 0, opacity: mapAlpha }}>
          <MapStage st={st} mute={isMap ? st.titleOn : 0} soft={isMap && st.soft} weight={1.5} flow ghosts reserved={RESERVED_MIXED} />
        </div>
      ) : null}
      {mapAlpha > 0.001 ? <Vignette /> : null}

      {!isMap ? (
        <>
          {/* the same map, faint and far, keeps the atlas behind everything (the world alone: its lines would look loose out there) */}
          <div style={{ position: "absolute", inset: 0, opacity: 0.34 * enter }}>
            <MapStage st={ov} soft names={false} marks={false} reserved={[]} />
            <AbsoluteFill style={{ background: "rgba(10,22,34,0.35)" }} />
          </div>
          <div style={{ position: "absolute", inset: 0, opacity: enter }}>
            <Inset ov={ov} A={A} />
          </div>
        </>
      ) : null}

      {panelOut > 0.001 && prev ? <ScenePanel st={st} doc={doc} sc={prev} A={A} alpha={panelOut} /> : null}
      {!isMap ? <ScenePanel st={st} doc={doc} sc={sc} A={A} alpha={1} /> : null}

      <MapChrome st={st} doc={doc} layout={isMap ? "full" : "inset"} railWidth={360} column={COLUMN} />
      <Ambient ms={ms} A={A} />
      <Captions doc={doc} st={st} A={A} />
      <MapAudio doc={doc} />
    </AbsoluteFill>
  );
};
