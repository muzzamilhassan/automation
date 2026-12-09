import React from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import {
  INK, MONO, SANS, SERIF, SEA, Vignette, Film, twoTone,
  clamp01, easeInOut, lerp, prog, rgba, useFonts,
} from "./look";

// the label / annotation helpers are the same pure module the lane uses (lib/scene-vox.mjs);
// the renderer keeps its own copy of the two tiny formatters so the bundle stays self-contained
const labelLines = (label: string) => String(label || "").split("/").map((s) => s.trim()).filter(Boolean);
// stepped motion: 12 fps inside the cut (Vox move 10) — quantise time to whole steps
const stepped = (ms: number, _fps: number, step = 12) => {
  const size = 1000 / step;
  return Math.floor((Number(ms) || 0) / size) * size;
};

// IMAGE DOC (2026-12-08) — the owner's answer to the map look:
//
//   "i dont' like demo template man ... dont' add map or impove map things ...
//    the images you added timestemp 2:38 to 2:45 are too much goo if that time
//    of images so will be better to and full temple most all thta type of images"
//
// There is NO map anywhere in this film. The whole video is carried by pictures
// that fill the frame edge to edge — the sepia engravings and old paintings the
// 2:38-2:45 stretch showed as small prints — plus cream paper notes for the
// numbers and the turns. No charts, no stock clips.
//
// The depth is 2.5D, not a 3D engine: the picture, a blown-up blurred copy of
// itself and a grain plate move at different rates, so a slow push reads as a
// camera in a real space instead of a slideshow. A punch to a detail every two
// seconds keeps THE OWNER'S RULE: nothing on screen stays the same longer than
// two seconds. Everything is a pure function of the frame (seek-safe).

const W = 1920;
const H = 1080;
const PAPER = "#F2EAD7";
const PAPER_INK = "#2A2722";
const PAPER_SOFT = "#5B564B";
const TAPE = "rgba(236,226,196,0.62)";
// NOTE 2026-12-09: the punch table (jump the camera to a corner of the picture) was removed.
// The owner: "the vidoe images movign oneside to another side is not got". Every picture now
// holds still in the centre and only breathes with a slow push-in.

type Word = { w: string; t0: number; t1: number };
type Ready = { file?: string; source: "library" | "ai" | "stock" | "none"; credit?: string; licence?: string; as?: "still"; w?: number; h?: number; duration?: number; of?: string };
type Change = { at: number; pic: number; punch: number };
type Show = {
  kind: "archive" | "draw" | "paper" | "clip";
  caption?: string; title?: string; lines?: string[]; number?: string;
  style?: string; ready?: Ready; next?: Ready[]; shots?: Change[];
  find?: string;
  label?: string;                       // the highlighted label, 2-6 words
  annotate?: Array<{ kind: string; x: number; y: number; x2?: number; y2?: number; r?: number; text?: string }>;
};
type Scene = {
  n: number; total: number; title: string; startMs: number; endMs: number;
  badge?: string; numAt?: number | null; moves?: number[]; show?: Show;
};
export type ImageDocDoc = {
  title: string; fps: number; width: number; height: number; totalMs: number;
  theme: { bg: string; accent: string; label: string };
  scenes: Scene[];
  lines: Array<{ audio: string | null; startMs: number; ms: number; words?: Word[] }>;
  music?: string | null;
};

const bare = (s: string) => s.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "");
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : "");
const fmt = (n: number, grouping: boolean, dec: number) => (grouping ? n.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }) : n.toFixed(dec));

// a fine film grain and the vignette live in ./look (shared, map-free)

/**
 * A soft light that pulses gently in PLACE. It used to travel across the frame, which the
 * owner read as the image "moving one side to another" (2026-12-09). It now only breathes
 * at a fixed centre — the light changes strength, never position.
 */
const Drift: React.FC<{ ms: number; A: string }> = ({ ms, A }) => {
  const glow = 0.055 + 0.03 * (0.5 + 0.5 * Math.sin((ms / 1000) * 0.5));
  return (
    <AbsoluteFill style={{ pointerEvents: "none", background: `radial-gradient(900px 620px at 50% 46%, ${rgba(A, glow)}, rgba(0,0,0,0) 72%)` }} />
  );
};

const creditOf = (r: Ready): string =>
  r.source === "stock" ? "Video: Pixabay"
    : r.source === "ai" ? (r.as === "still" ? "Picture made with AI" : "Illustration made with AI")
      : r.source === "library" ? `Wikimedia Commons${r.licence ? ` · ${r.licence}` : ""}`
        : "";

/** The line the planner wrote, and who made the picture — full width, under the frame edge. */
const CaptionBar: React.FC<{ at: number; ms: number; caption?: string; credit: string }> = ({ at, ms, caption, credit }) => {
  const slide = prog(ms, at, 520);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "120px 64px 34px", background: "linear-gradient(rgba(10,22,34,0) 0%, rgba(8,16,24,0.86) 62%, rgba(6,12,18,0.94) 100%)", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 28, transform: `translateY(${(1 - slide) * 100}%)` }}>
      <div style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 600, fontSize: 44, lineHeight: 1.15, color: INK, textShadow: "0 2px 14px rgba(0,0,0,0.8)", maxWidth: 1320 }}>{caption || ""}</div>
      {credit ? <div style={{ fontFamily: MONO, fontSize: 16, letterSpacing: 0.6, color: rgba(INK, 0.58), whiteSpace: "nowrap", paddingBottom: 6 }}>{credit}</div> : null}
    </div>
  );
};

/**
 * One picture, doing the whole frame — CALM (owner, 2026-12-09):
 *
 *   "the vidoe images movign oneside to another side is not got stay it or just
 *    scale zooming it slowly or just stay calm"
 *
 * So there is no lateral movement anywhere: no punch to a corner, no pan across,
 * no parallax slide. The camera is locked to the centre of the picture and only
 * breathes — a slow, even push-in over the beat (about 2% → 7% closer). That is
 * still motion, so a beat never freezes, but nothing travels sideways.
 *
 * A WIDE picture covers the frame. A TALL or square one (a statue on a plinth, a
 * portrait, a page) is shown whole over a blurred copy rather than cropped, and a
 * very tall page sits smaller in the middle. Same calm zoom, still centred.
 */
const FullBleed: React.FC<{ r: Ready; t: number; A: string; alpha?: number }> = ({ r, t, A, alpha = 1 }) => {
  const src = staticFile(r.file as string);
  const ar = (r.w || 16) / (r.h || 9);
  // a very tall page (a document, a narrow portrait) would be a sliver down the middle of a
  // 16:9 frame. Show it at most 62% of the width, as a print on the wall, with a paper edge.
  const whole = ar < 1.45;
  const slim = ar < 0.95;
  // the one move: an even, centred push-in. No origin shift, so the frame never slides.
  const breathe = 1.02 + 0.05 * clamp01(t);
  return (
    <AbsoluteFill style={{ overflow: "hidden", background: SEA, opacity: alpha }}>
      {/* depth 1 — a still, blurred copy: it does not move at all, it only gives the print distance */}
      <Img
        src={src}
        style={{
          position: "absolute", left: -140, top: -140, width: "calc(100% + 280px)", height: "calc(100% + 280px)",
          objectFit: "cover", filter: "blur(50px) saturate(0.8) brightness(0.34)",
        }}
      />
      <AbsoluteFill style={{ background: "rgba(8,16,24,0.34)" }} />
      {/* a tall picture would otherwise letterbox on to black: warm the empty sides so the
          frame reads as a lit wall with a print on it, not as a video with black bars */}
      {whole ? <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 46%, rgba(176,132,64,0.20), rgba(10,22,34,0) 62%)" }} /> : null}
      {/* depth 2 — the picture: a slow, centred push-in and nothing else */}
      <div style={{ position: "absolute", inset: 0, transform: `scale(${slim ? breathe * 0.62 : breathe})`, transformOrigin: "50% 50%" }}>
        <Img
          src={src}
          style={{
            width: "100%", height: "100%", objectFit: whole ? "contain" : "cover",
            padding: whole ? "42px 60px" : 0, boxSizing: "border-box",
            filter: whole
              ? "saturate(1.04) contrast(1.05) brightness(1.04) drop-shadow(0 40px 90px rgba(0,0,0,0.75))"
              : "saturate(1.04) contrast(1.04) brightness(1.02)",
          }}
        />
      </div>
      <Vignette />
      <Film frame={Math.round(t * 900)} />
    </AbsoluteFill>
  );
};

/**
 * THE HIGHLIGHTED LABEL (Vox move 1). Two to six words, heavy uppercase, near-black on
 * a pale yellow marker block, snapped in on the cut with a quick left-to-right swipe.
 * It sits at the top in the quiet band the picture leaves clear.
 */
const HighlightLabel: React.FC<{ text: string; lines: string[]; since: number; ms: number; A: string }> = ({ text, lines, since, ms, A }) => {
  const inP = prog(ms, since, 260, easeInOut);
  const swipe = prog(ms, since + 80, 320, easeInOut);
  if (!text || inP <= 0) return null;
  return (
    <div style={{ position: "absolute", left: 84, top: 132, maxWidth: 1180 }}>
      {lines.map((ln, i) => (
        <div
          key={i}
          style={{
            display: "inline-block",
            marginTop: i ? 8 : 0,
            padding: "10px 22px 12px",
            background: "#F5E27A",
            color: "#16130C",
            fontFamily: SANS,
            fontWeight: 800,
            fontSize: 62,
            lineHeight: 1.02,
            letterSpacing: 0.5,
            textTransform: "uppercase",
            boxShadow: "0 10px 30px rgba(0,0,0,0.42)",
            // the marker stroke sweeps across the block, then holds
            clipPath: `inset(0 ${(1 - swipe) * 100}% 0 0)`,
            transform: `translateY(${(1 - inP) * -14}px) rotate(${-0.6 + i * 0.4}deg)`,
            opacity: inP,
          }}
        >
          {ln}
        </div>
      ))}
      <div style={{ display: "block", height: 2 }} />
    </div>
  );
};

/**
 * ANNOTATION (Vox move 4). Circles, arrows, pins and underlines draw themselves over the
 * picture, stepped rather than gliding, in the accent colour. This is the layer that says
 * "look here" — it is what lets an ordinary photograph carry an exact claim.
 */
const Annotation: React.FC<{ a: any; since: number; ms: number; A: string; W: number; H: number }> = ({ a, since, ms, A, W, H }) => {
  const p = prog(ms, since, 480, easeInOut);
  if (p <= 0 || !a) return null;
  const x = a.x * W, y = a.y * H;
  const stroke = 7;
  const ink = A;
  if (a.kind === "arrow") {
    const x2 = (a.x2 ?? a.x) * W, y2 = (a.y2 ?? a.y) * H;
    const ex = lerp(x, x2, p), ey = lerp(y, y2, p);
    const ang = Math.atan2(y2 - y, x2 - x);
    const head = 26 * Math.min(1, p * 2.2);
    return (
      <svg width={W} height={H} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        <line x1={x} y1={y} x2={ex} y2={ey} stroke={ink} strokeWidth={stroke} strokeLinecap="round" opacity={0.96} />
        <polygon
          points={`${ex},${ey} ${ex - head * Math.cos(ang - 0.42)},${ey - head * Math.sin(ang - 0.42)} ${ex - head * Math.cos(ang + 0.42)},${ey - head * Math.sin(ang + 0.42)}`}
          fill={ink}
          opacity={0.96}
        />
      </svg>
    );
  }
  if (a.kind === "circle") {
    const r = (a.r ?? 0.14) * Math.min(W, H) * (0.6 + 0.4 * p);
    return (
      <svg width={W} height={H} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        <ellipse cx={x} cy={y} rx={r} ry={r * 0.86} fill="none" stroke={ink} strokeWidth={stroke}
          strokeDasharray={2 * Math.PI * r} strokeDashoffset={2 * Math.PI * r * (1 - p)} opacity={0.96}
          transform={`rotate(-8 ${x} ${y})`} />
      </svg>
    );
  }
  if (a.kind === "pin") {
    return (
      <svg width={W} height={H} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        <circle cx={x} cy={y} r={13 * p} fill={ink} opacity={0.95} />
        <circle cx={x} cy={y} r={30 * p} fill="none" stroke={ink} strokeWidth={4} opacity={0.55 * p} />
      </svg>
    );
  }
  if (a.kind === "underline") {
    return (
      <svg width={W} height={H} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        <line x1={x - 150} y1={y} x2={x - 150 + 300 * p} y2={y + 4 * p} stroke={ink} strokeWidth={stroke} strokeLinecap="round" opacity={0.95} />
      </svg>
    );
  }
  // bracket
  const bw = 120, bh = 90;
  return (
    <svg width={W} height={H} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      <path d={`M ${x - bw / 2} ${y + bh / 2} L ${x - bw / 2} ${y - bh / 2} L ${x + bw / 2} ${y - bh / 2} L ${x + bw / 2} ${y + bh / 2}`}
        fill="none" stroke={ink} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray={2 * (bw + bh)} strokeDashoffset={2 * (bw + bh) * (1 - p)} opacity={0.95} />
    </svg>
  );
};

/** Real footage, looping inside the beat. Same calm rule: the only move is a slow, centred
 *  push-in — the footage itself supplies the motion, nothing is panned. */
const ClipBeat: React.FC<{ sc: Scene; ms: number; frame: number; fps: number; A: string }> = ({ sc, ms, frame, fps, A }) => {
  const show = sc.show as Show;
  const r = show.ready as Ready;
  const beat = Math.max(1500, sc.endMs - sc.startMs);
  const t = clamp01((ms - sc.startMs) / beat);
  if (!r || !r.file) return null;
  const loop = Math.max(15, Math.round((r.duration || 8) * fps));
  const startF = Math.round((sc.startMs / 1000) * fps);
  const local = Math.max(0, frame - startF);
  const inLoop = local % loop;
  return (
    <AbsoluteFill style={{ overflow: "hidden", background: SEA }}>
      <Sequence from={startF + local - inLoop} durationInFrames={loop}>
        <OffthreadVideo src={staticFile(r.file)} muted
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transform: `scale(${1.02 + 0.05 * t})` }} />
      </Sequence>
      <Vignette />
      <Film frame={frame} strength={0.05} />
      <Drift ms={ms} A={A} />
      <CaptionBar at={sc.startMs + 420} ms={ms} caption={show.caption} credit={creditOf(r)} />
    </AbsoluteFill>
  );
};

/**
 * A beat with real pictures — CALM. A new picture is simply a CUT (a short cross-fade),
 * and each one holds with the same slow centred push-in. The owner's note of 2026-12-09:
 * "the vidoe images movign oneside to another side is not got" — so the punch to a corner
 * is gone; the beat's own shots now only decide WHEN the picture changes, never where the
 * camera looks. Nothing travels sideways on screen.
 */
const PictureBeat: React.FC<{ sc: Scene; ms: number; frame: number; fps: number; A: string }> = ({ sc, ms, frame, fps, A }) => {
  const show = sc.show as Show;
  const pics = [show.ready as Ready, ...(show.next || [])].filter((r) => r && r.file);
  const list = (show.shots || []).filter((s) => s.pic < pics.length);
  let now = -1;
  list.forEach((s, i) => { if (sc.startMs + s.at <= ms) now = i; });
  const cur: Change = now >= 0 ? list[now] : { at: 0, pic: 0, punch: 0 };
  const prev: Change | null = now > 0 ? list[now - 1] : null;
  const swap = !!prev && prev.pic !== cur.pic;         // the next picture fades in over this one
  const since = prev ? sc.startMs + cur.at : sc.startMs;
  const e = prev ? prog(ms, since, swap ? 820 : 700, easeInOut) : 1;
  const beat = Math.max(1500, sc.endMs - sc.startMs);
  const credit = [...new Set(pics.map(creditOf).filter(Boolean))].join(" | ");
  const fade = now < 0 ? 1 : Math.min(1, e * 1.35);
  // the calm clock: this picture's own time on screen, used for its slow centred push-in
  const hold = Math.max(1200, (list[now + 1] ? sc.startMs + list[now + 1].at : sc.endMs) - since);
  const t = clamp01((ms - since) / hold);
  return (
    <>
      {prev && swap ? <FullBleed r={pics[prev.pic]} t={1} A={A} alpha={1 - e} /> : null}
      <div style={{ position: "absolute", inset: 0, opacity: swap ? fade : 1 }}>
        <FullBleed r={pics[cur.pic]} t={t} A={A} />
      </div>
      <CaptionBar at={sc.startMs + 420} ms={ms} caption={show.caption} credit={credit} />
    </>
  );
};

// when the narration of this scene first says a word of `text`
const saidAt = (doc: ImageDocDoc, sc: Scene, text: string): number | null => {
  const want = String(text ?? "").split(/\s+/).map(bare).filter((w) => w.length >= 3);
  if (!want.length) return null;
  for (const l of doc.lines) {
    if (l.startMs < sc.startMs || l.startMs >= sc.endMs || !l.words) continue;
    for (const w of l.words) if (want.includes(bare(w.w))) return l.startMs + w.t0;
  }
  return null;
};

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

const Lit: React.FC<{ on: boolean; was: boolean; since: number; frame: number; fps: number; A: string; children: React.ReactNode }> = ({ on, was, since, frame, fps, A, children }) => {
  const q = since < 0 ? 0 : spring({ frame: frame - Math.round((since / 1000) * fps), fps, config: { damping: 16, stiffness: 170 } });
  const alpha = on ? q : was ? 1 - q : 0;
  return (
    <div style={{ position: "relative", borderRadius: 10, margin: "0 -16px 0 -12px", padding: "7px 16px 7px 12px" }}>
      {alpha > 0.001 ? <div style={{ position: "absolute", inset: 0, borderRadius: 10, background: rgba(A, 0.3), boxShadow: `inset 0 0 0 2px ${rgba(A, 0.55)}`, opacity: alpha }} /> : null}
      <div style={{ position: "relative" }}>{children}</div>
    </div>
  );
};

/**
 * A cream paper note on the dark frame: a title, lines arriving one by one and
 * one key number that counts up on the word the narration says. It breathes a
 * little and its light moves on, so a note never freezes either.
 */
const PaperBeat: React.FC<{ doc: ImageDocDoc; sc: Scene; ms: number; frame: number; fps: number; A: string }> = ({ doc, sc, ms, frame, fps, A }) => {
  const show = sc.show && sc.show.kind === "paper" ? sc.show : null;
  // an explicit EMPTY show.title means "no title on the card" — used when the beat headline
  // already says it, so the card and the headline do not repeat the same words
  const title = show && show.title !== undefined ? show.title : sc.title.replace(/\*/g, "");
  const lines = ((show && show.lines) || [sc.show && sc.show.caption].filter(Boolean) as string[]).slice(0, 3);
  const m = show && show.number ? String(show.number).trim().match(/^([\d.,]+)\s*(.*)$/) : null;
  const value = m ? Number(m[1].replace(/,/g, "")) : null;
  const unit = m ? m[2] : "";
  const grouping = m ? /,/.test(m[1]) : false;
  const dec = m && /\./.test(m[1]) ? m[1].split(".").length > 1 ? m[1].split(".")[1].length : 0 : 0;
  const hasNum = value !== null && Number.isFinite(value);
  const numT = show && hasNum ? (typeof sc.numAt === "number" ? sc.numAt : sc.startMs + 700) : 0;
  const count = hasNum ? prog(ms, numT, 1300) : 0;
  const shown = hasNum ? fmt((value as number) * count, grouping, dec) : "";
  const pop = hasNum ? spring({ frame: frame - Math.round((numT / 1000) * fps), fps, config: { damping: 14, stiffness: 180 } }) : 0;
  const mv = (sc.moves || []).filter((x) => x <= ms);
  const items = [...(hasNum ? ["num"] : []), "title", ...lines.map((_, i) => `l${i}`)];
  const k = mv.length;
  const lit = k > 0 && items.length ? items[(k - 1) % items.length] : null;
  const was = k > 1 ? items[(k - 2) % items.length] : null;
  const since = k ? mv[k - 1] : -1;
  const beat = Math.max(1500, sc.endMs - sc.startMs);
  const breathe = 1 + 0.012 * clamp01((ms - sc.startMs) / beat);
  return (
    <AbsoluteFill style={{ background: SEA, alignItems: "center", justifyContent: "center" }}>
      {/* the paper lies on a soft pool of light, and the pool drifts */}
      <Drift ms={ms} A={A} />
      <div style={{ position: "relative", width: 1180, transform: `rotate(-0.7deg) scale(${breathe})` }}>
        <div style={{ position: "absolute", left: "50%", top: -18, width: 200, height: 38, marginLeft: -100, background: TAPE, transform: "rotate(-2deg)", boxShadow: "0 2px 6px rgba(0,0,0,0.18)", zIndex: 1 }} />
        <div style={{ position: "relative", minHeight: 470, display: "flex", flexDirection: "column", justifyContent: "center", padding: "46px 78px 52px 108px", background: PAPER, backgroundImage: "repeating-linear-gradient(180deg, rgba(0,0,0,0) 0px, rgba(0,0,0,0) 49px, rgba(70,100,150,0.13) 49px, rgba(70,100,150,0.13) 50px)", boxShadow: "0 40px 90px rgba(0,0,0,0.66)", overflow: "hidden" }}>
          <div style={{ position: "absolute", left: 66, top: 0, bottom: 0, width: 2, background: "rgba(200,80,80,0.32)" }} />
          <div style={{ position: "relative", display: "flex", gap: 58, alignItems: "center" }}>
            {hasNum && pop > 0.001 ? (
              <Lit on={lit === "num"} was={was === "num"} since={since} frame={frame} fps={fps} A={A}>
                <div style={{ fontFamily: SERIF, fontWeight: 800, fontSize: 124, lineHeight: 0.95, color: PAPER_INK, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", opacity: pop, transform: `scale(${0.82 + 0.18 * pop})` }}>
                  {shown}
                  {unit ? <span style={{ fontSize: 36, fontWeight: 700, marginLeft: 14, color: PAPER_SOFT }}>{unit}</span> : null}
                </div>
              </Lit>
            ) : null}
            <div style={{ flex: "1 1 auto", minWidth: 0 }}>
              {title ? (
                <Lit on={lit === "title"} was={was === "title"} since={since} frame={frame} fps={fps} A={A}>
                  <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: hasNum ? 54 : 66, lineHeight: 1.12, color: PAPER_INK }}>{title}</div>
                </Lit>
              ) : null}
              {lines.map((l, i) => {
                const p = spring({ frame: frame - Math.round(((sc.startMs + 520 + i * 900) / 1000) * fps), fps, config: { damping: 15, stiffness: 170 } });
                return (
                  <div key={i} style={{ marginTop: 12, opacity: p }}>
                    <Lit on={lit === `l${i}`} was={was === `l${i}`} since={since} frame={frame} fps={fps} A={A}>
                      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
                        <div style={{ width: 16, height: 16, background: A, boxShadow: `0 0 12px ${rgba(A, 0.6)}`, flex: "0 0 auto" }} />
                        <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 42, lineHeight: 1.2, color: PAPER_INK }}>{l}</div>
                      </div>
                    </Lit>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <Film frame={frame} strength={0.04} />
    </AbsoluteFill>
  );
};

/** The narration word by word along the bottom: a few words at a time, the word being said in the accent. */
const Captions: React.FC<{ doc: ImageDocDoc; ms: number; frame: number; fps: number; A: string }> = ({ doc, ms, frame, fps, A }) => {
  const line = doc.lines.find((l) => l.words && l.words.length && l.startMs <= ms && ms < l.startMs + l.ms);
  if (!line || !line.words) return null;
  const words = line.words;
  const at = ms - line.startMs;
  let wi = -1;
  words.forEach((w, i) => { if (w.t0 <= at) wi = i; });
  if (wi < 0) return null;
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
    <div style={{ position: "absolute", left: 380, right: 380, bottom: 196, display: "flex", justifyContent: "center" }}>
      <div style={{ display: "inline-flex", flexWrap: "wrap", justifyContent: "center", gap: "0 18px", padding: "12px 32px", borderRadius: 18, background: "rgba(8,18,28,0.66)", boxShadow: "0 10px 34px rgba(0,0,0,0.4)" }}>
        {words.slice(from, to).map((w, i) => {
          const idx = from + i;
          const now = idx === wi;
          const text = idx === 0 ? cap(w.w) : w.w;
          const pop = now ? spring({ frame: frame - Math.round(((line.startMs + w.t0) / 1000) * fps), fps, config: { damping: 12, stiffness: 220 } }) : 1;
          return (
            <span key={idx} style={{ fontFamily: SANS, fontWeight: 800, fontSize: 52, lineHeight: 1.15, color: now ? A : INK, opacity: idx <= wi ? 1 : 0.36, transform: now ? `translateY(${(1 - pop) * 6}px) scale(${0.92 + 0.08 * pop})` : undefined, display: "inline-block", textShadow: "0 2px 12px rgba(0,0,0,0.6)", whiteSpace: "pre" }}>{text}</span>
          );
        })}
      </div>
    </div>
  );
};

/** The headline at the top left and the channel mark at the top right — no map, no year rail. */
const Chrome: React.FC<{ sc: Scene; frame: number; fps: number; ms: number; A: string; label: string; totalMs: number }> = ({ sc, frame, fps, ms, A, label, totalMs }) => {
  const enter = spring({ frame: frame - Math.round((sc.startMs / 1000) * fps), fps, config: { damping: 16, stiffness: 150 } });
  return (
    <>
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(rgba(6,12,18,0.72) 0%, rgba(6,12,18,0.28) 22%, rgba(0,0,0,0) 40%)", pointerEvents: "none" }} />
      <div style={{ position: "absolute", left: 72, top: 44, display: "flex", alignItems: "flex-start", gap: 22, maxWidth: 1300, opacity: enter }}>
        {sc.badge ? (
          <div style={{ background: A, color: SEA, fontFamily: MONO, fontWeight: 700, fontSize: 30, minWidth: 66, height: 66, borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center" }}>{sc.badge}</div>
        ) : null}
        <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 58, lineHeight: 1.1, color: INK, textShadow: "0 4px 26px rgba(0,0,0,0.9)" }}>
          {twoTone(sc.title, A, { fontFamily: SERIF, fontWeight: 700, fontSize: 58, lineHeight: 1.1 }, (i) => spring({ frame: frame - Math.round(((sc.startMs + 120 + i * 60) / 1000) * fps), fps, config: { damping: 14, stiffness: 170 } }))}
        </div>
      </div>
      <div style={{ position: "absolute", right: 72, top: 58, fontFamily: SANS, fontWeight: 800, fontSize: 18, letterSpacing: 5, color: rgba(INK, 0.5) }}>{label}</div>
      <div style={{ position: "absolute", left: 0, bottom: 0, height: 5, width: `${clamp01(ms / Math.max(1, totalMs)) * 100}%`, background: rgba(A, 0.8) }} />
    </>
  );
};

/** The music bed (ducked at both ends) and every spoken line, each starting at its own time. */
const AudioTrack: React.FC<{ doc: ImageDocDoc }> = ({ doc }) => {
  const { fps } = useVideoConfig();
  return (
    <>
      {doc.music ? (
        <Audio src={staticFile(doc.music)} volume={(f) => {
          const p = f / Math.max(1, (doc.totalMs / 1000) * fps);
          return 0.16 * Math.min(1, p * 12, (1 - p) * 12);
        }} />
      ) : null}
      {doc.lines.map((l, i) => (l.audio ? (
        <Sequence key={i} from={Math.round((l.startMs / 1000) * fps)} layout="none">
          <Audio src={staticFile(l.audio)} />
        </Sequence>
      ) : null))}
    </>
  );
};

export const ImageDoc: React.FC<{ doc: ImageDocDoc }> = ({ doc }) => {
  useFonts();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ms = (frame / fps) * 1000;
  // STEPPED MOTION (Vox move 10): graphics move at 12 fps inside a 30 fps cut, so they
  // step rather than glide. `gms` is the stepped clock the label and annotations run on;
  // the pictures keep the smooth clock, which is what makes the step read as deliberate.
  const gms = stepped(ms, fps);
  const A = doc.theme.accent;
  const si = Math.max(0, doc.scenes.reduce((k, s, i) => (s.startMs <= ms ? i : k), 0));
  const sc = doc.scenes[si];
  if (!sc) return null;
  const kind = sc.show ? sc.show.kind : "paper";
  const needsPicture = kind === "archive" || kind === "draw";
  const ready = sc.show?.ready;
  const noPicture = needsPicture && (!ready || ready.source === "none" || !ready.file);
  const enter = spring({ frame: frame - Math.round((sc.startMs / 1000) * fps), fps, config: { damping: 16, stiffness: 150 } });
  const prev = si > 0 ? doc.scenes[si - 1] : undefined;
  const crossOut = prev && ms < sc.startMs + 700 ? 1 - enter : 0;
  const label = sc.show && (sc.show as Show).label;
  const anns = (sc.show && (sc.show as Show).annotate) || [];
  const annAt = sc.startMs + 520; // the stroke draws just after the cut, on the first pause
  return (
    <AbsoluteFill style={{ background: SEA, overflow: "hidden" }}>
      {crossOut > 0.001 && prev
        ? prev.show && (prev.show.kind === "archive" || prev.show.kind === "draw") && prev.show.ready?.file
          ? <div style={{ position: "absolute", inset: 0, opacity: crossOut }}><FullBleed r={prev.show.ready} t={1} A={A} /></div>
          : null
        : null}
      {/* a beat enters by a soft fade ONLY — no slide, no scale-in. The picture is already
          full-frame; moving it on entry is the "one side to another" the owner objected to */}
      <div style={{ position: "absolute", inset: 0, opacity: enter }}>
        {kind === "paper" || noPicture
          ? <PaperBeat doc={doc} sc={sc} ms={ms} frame={frame} fps={fps} A={A} />
          : kind === "clip"
            ? <ClipBeat sc={sc} ms={ms} frame={frame} fps={fps} A={A} />
            : <PictureBeat sc={sc} ms={ms} frame={frame} fps={fps} A={A} />}
      </div>
      {/* annotations sit over the picture, stepped, in the one accent colour */}
      {anns.map((a: any, i: number) => (
        <Annotation key={i} a={a} since={annAt + i * 260} ms={gms} A={A} W={W} H={H} />
      ))}
      <Chrome sc={sc} frame={frame} fps={fps} ms={ms} A={A} label={doc.theme.label} totalMs={doc.totalMs} />
      {label ? <HighlightLabel text={label} lines={labelLines(label)} since={sc.startMs + 140} ms={gms} A={A} /> : null}
      <Captions doc={doc} ms={ms} frame={frame} fps={fps} A={A} />
      <AudioTrack doc={doc} />
    </AbsoluteFill>
  );
};
