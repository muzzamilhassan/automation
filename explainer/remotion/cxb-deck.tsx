import React, { useEffect, useRef } from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, interpolateColors, staticFile, useCurrentFrame, useVideoConfig, continueRender, delayRender, Easing } from "remotion";
import * as THREE from "three";

// ============ CXB DECK — white editorial explainer ============
// Re-measured from the reference video itself on 2026-12-12
// (docs/handoff/2026-12-12-CXB-DECK-HANDOFF.md, CORRECTIONS box):
//   · paper is WHITE; the frame stays mostly empty
//   · headline top-left in Montserrat ExtraBold, ONE key term violet, a short violet underline on
//     every scene. It does NOT animate: it is there on the cut, and the cut is hard.
//   · cards are WHITE with a 3 px slate border and a SOLID offset shadow (no blur) in the tone
//     colour: violet normal, red fault, slate for actors
//   · content is LIVE and lands on the voice: each element appears on the spoken word that names it
//     (word timings come from the TTS), values count, bars fill, a status pill flips
//   · word-by-word belongs to a big spoken PHRASE in the body: each word fades in pale -> full colour
//     on the word itself
//   · data, keys and code are monospace (JetBrains Mono)
//
// Props: { scenes, starts, durs, audio }  (starts/durs in SECONDS; scenes[i].words = TTS word
// timings in MILLISECONDS from the start of that scene's audio)
// Scene types: title | map | tree | mockup | compare | bars | recap | three | stack | end

const PAPER = "#FFFFFF";
const INK = "#0F172A";
const VIOLET = "#7C3AED";
const BLUE = "#2563EB";
const GREEN = "#16A34A";
const ORANGE = "#EA580C";
const FUCHSIA = "#C026D3";
const RED = "#DC2626";
const SLATE = "#94A3B8";   // card border, measured #929FB8
const LINE = "#E2E8F0";
const MUTED = "#64748B";
const SOFT = "#F8FAFC";

const DISPLAY = "Montserrat, Arial, sans-serif";
const SANS = DISPLAY;                                  // the reference uses one family for prose
const MONO = "'JetBrains Mono', Consolas, monospace";  // data, keys, code
const M = 112;           // left margin, measured 113 px
const HEAD = 64;         // headline size, measured from a 45 px cap height
const FADE = 0.45;       // ghost -> solid
const SHADOW = 12;       // solid offset shadow, measured 12–13 px
// E24: the body under the headline. Every diagram centres its block here and is sized from its
// element count, so a 3-item recap fills the frame as well as a 6-item one does.
const BODY_MID = 635;
const centreTop = (h: number, min = 300) => Math.max(min, Math.round(BODY_MID - h / 2));
/** The longest line of a label that may wrap once at a space (1 line when short). */
const longestLine = (txt: string, wrapAt = 12) => {
  const s = String(txt || "");
  if (s.length <= wrapAt || !s.includes(" ")) return s.length;
  let best = s.length;
  for (let i = s.indexOf(" "); i >= 0; i = s.indexOf(" ", i + 1)) best = Math.min(best, Math.max(i, s.length - i - 1));
  return best;
};

const COLOURS: Record<string, string> = { violet: VIOLET, blue: BLUE, green: GREEN, orange: ORANGE, fuchsia: FUCHSIA, red: RED, ink: INK, muted: MUTED };
const c = (name?: string) => COLOURS[name || "ink"] || INK;

/** The channel's brand, from props.theme (the kit DATA — no channel is named in this file).
 *  accent = every brand element (headline key word, underline, panel shadows, the mark);
 *  entity colours (blue, green…) stay fixed so diagrams read the same on every channel. */
const Brand = React.createContext<{ accent: string; badge?: string; label?: string }>({ accent: VIOLET });
const useA = () => React.useContext(Brand).accent;
/** #RRGGBB mixed toward white (k = 0 … 1) or toward black (k < 0). */
const tint = (hex: string, k: number) => {
  const ok = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : VIOLET;
  return "#" + [1, 3, 5].map((i) => {
    const v = parseInt(ok.slice(i, i + 2), 16);
    const out = k >= 0 ? v + (255 - v) * k : v * (1 + k);
    return Math.round(Math.max(0, Math.min(255, out))).toString(16).padStart(2, "0");
  }).join("");
};
/** The offset-shadow colour for an entity: ink entities (actors) get slate, like "A client". */
const toneOf = (colour: string) => (colour === INK || colour === MUTED ? SLATE : colour);

const loadFonts = () => {
  useEffect(() => {
    const h = delayRender("cxb fonts");
    const load = (family: string, file: string, weight: string) =>
      new Promise<void>((res) => {
        const f = new FontFace(family, `url(${staticFile(file)})`, { weight });
        f.load().then((l) => { document.fonts.add(l); res(); }).catch(() => res());
      });
    Promise.all([
      load("Montserrat", "fonts/montserrat-var.ttf", "100 900"),
      load("JetBrains Mono", "fonts/jetbrains-mono.ttf", "100 800"),
    ]).then(() => continueRender(h)).catch(() => continueRender(h));
  }, []);
};

// ------------------------------------------------------------------ timing on the voice

type Word = { w: string; t0: number; t1?: number };
type Cueable = string | { text?: string; title?: string; label?: string; cue?: string } | undefined;

const STOP = new Set(["the", "a", "an", "and", "of", "to", "in", "on", "for", "is", "it", "you", "your", "its", "are", "with", "that", "this", "one", "two", "who"]);
const norm = (w: string) => String(w || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const keysOf = (text: string) => String(text || "").split(/\s+/).map(norm).filter((k) => k.length >= 3 && !STOP.has(k));
const same = (k: string, q: string) => k === q || (k.length >= 4 && q.length >= 4 && (k.startsWith(q) || q.startsWith(k)));

/**
 * When each element appears: ON the spoken word that names it (an explicit `cue` word, or the first
 * content word of its text), searched in order through the line. An element the voice never names
 * lands `step` seconds after the one before. Never earlier than `start`, never out of order.
 */
/** Spoken words as single normalised pieces with their start time in seconds. */
function spokenPieces(words: Word[] | undefined) {
  return (words || []).flatMap((x) => String(x.w).split(/\s+/).map((piece) => ({ k: norm(piece), t: x.t0 / 1000 })));
}

function cueTimes(words: Word[] | undefined, items: Cueable[], start = 0.6, step = 0.4): number[] {
  // the voice sometimes reports two words as one ("1 second"): every piece keeps that word's time
  const ws = spokenPieces(words);
  let ptr = 0;
  let prev = start - step;
  return items.map((it) => {
    const text = typeof it === "string" ? it : it?.text || it?.title || it?.label || "";
    const keys = typeof it === "object" && it?.cue ? [norm(it.cue)] : keysOf(text);
    let t: number | null = null;
    for (let j = ptr; j < ws.length && keys.length; j++) {
      if (keys.some((q) => same(ws[j].k, q))) { t = ws[j].t; ptr = j + 1; break; }
    }
    if (t === null || t < prev + 0.15) t = Math.max(t ?? 0, prev + step, start);
    prev = t;
    return t;
  });
}

const useT = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return f / fps;
};
const CLAMP = { extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const };
const ramp = (t: number, at: number, dur = FADE) => interpolate(t, [at, at + dur], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });

// ------------------------------------------------------------------ atoms

/** 24×24 stroke icons (Lucide-derived, MIT). Inline, so rendering has no icon dependency. */
const ICONS: Record<string, React.ReactNode> = {
  browser: (<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 2.5 15.3 0 18M12 3c-2.5 2.7-2.5 15.3 0 18" /></>),
  gateway: (<><rect x="3" y="7" width="18" height="10" rx="2" /><path d="M7 12h.01M11 12h.01" /></>),
  shield: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
  database: (<><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5" /><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></>),
  mail: (<><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m2 7 10 6L22 7" /></>),
  key: (<><circle cx="7.5" cy="15.5" r="4.5" /><path d="m10.7 12.3 8.3-8.3M17 6l2 2M14 9l2 2" /></>),
  lock: (<><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>),
  cookie: (<><path d="M12 3a9 9 0 1 0 9 9 4 4 0 0 1-5-5 4 4 0 0 1-4-4z" /><circle cx="9" cy="10" r="1" /><circle cx="14" cy="14" r="1" /><circle cx="10" cy="15" r="1" /></>),
  clock: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  check: <path d="m4 12 5 5L20 6" />,
  alert: (<><path d="M12 3 2 20h20L12 3z" /><path d="M12 9v5M12 17h.01" /></>),
  user: (<><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" /></>),
  box: (<><path d="M21 8 12 3 3 8v8l9 5 9-5V8z" /><path d="m3 8 9 5 9-5M12 13v8" /></>),
  zap: <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" />,
  layers: (<><path d="m12 3 9 5-9 5-9-5 9-5z" /><path d="m3 13 9 5 9-5" /></>),
};

const Icon: React.FC<{ name?: string; size?: number; color?: string; stroke?: number }> = ({ name, size = 20, color = INK, stroke = 2 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" style={{ flex: "0 0 auto" }}>
    {ICONS[name || "box"] || ICONS.box}
  </svg>
);

/** Opacity of an element that is a faint outline from the cut and goes solid on its word. */
const ghost = (t: number, at: number) => Math.max(interpolate(t, [0.1, 0.4], [0, 0.18], CLAMP), ramp(t, at));
const Ghost: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, children, style }) => (
  <div style={{ opacity: ghost(useT(), at), ...style }}>{children}</div>
);

/** Ghost -> solid. The only entrance this style uses. */
const Fade: React.FC<{ at: number; dur?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, dur = FADE, children, style }) => {
  const p = ramp(useT(), at, dur);
  return <div style={{ opacity: p, ...style }}>{children}</div>;
};

/** Headline: top-left, static on the cut, ONE key term in violet, short underline beneath. */
const Headline: React.FC<{ text: string; accent?: string }> = ({ text, accent }) => {
  const words = String(text || "").split(" ");
  const acc = new Set((accent ? String(accent).split(/\s+/) : [words[words.length - 1]]).map(norm));
  const fit = Math.min(HEAD, Math.floor(1480 / (String(text).length * 0.62)));
  const A = useA();
  return (
    <div style={{ position: "absolute", left: M, top: 76 }}>
      <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: fit, lineHeight: 1.15, letterSpacing: "-0.01em", color: INK, whiteSpace: "nowrap" }}>
        {words.map((w, i) => (
          <span key={i} style={{ color: acc.has(norm(w)) ? A : INK }}>{w}{i < words.length - 1 ? " " : ""}</span>
        ))}
      </div>
      <div style={{ marginTop: 34, width: 172, height: 9, borderRadius: 5, background: A }} />
    </div>
  );
};

/** A spoken phrase, word by word ON the voice: each word fades in pale, then settles to full colour. */
const Phrase: React.FC<{ text: string; words?: Word[]; accent?: string; top?: number; size?: number; start?: number }> = ({ text, words, accent, top = 420, size = 104, start = 0.4 }) => {
  const t = useT();
  const A = useA();
  const parts = String(text || "").split(" ");
  const acc = new Set(String(accent || "").split(/\s+/).filter(Boolean).map(norm));
  const at = cueTimes(words, parts.map((w) => ({ text: w, cue: w })), start, 0.45);
  return (
    <div style={{ position: "absolute", left: M, top, right: M, fontFamily: DISPLAY, fontWeight: 800, fontSize: size, lineHeight: 1.12, letterSpacing: "-0.02em" }}>
      {parts.map((w, i) => {
        const full = acc.has(norm(w)) ? A : INK;
        const pale = acc.has(norm(w)) ? tint(A, 0.6) : "#CBD5E1";
        const o = ramp(t, at[i], 0.18);
        const col = interpolateColors(t, [at[i], at[i] + 0.45], [pale, full]);
        return <span key={i} style={{ opacity: o, color: col }}>{w}{i < parts.length - 1 ? " " : ""}</span>;
      })}
    </div>
  );
};

/** White card, 3 px slate border, SOLID offset shadow in the tone colour. The reference's card. */
const Card: React.FC<{ tone?: string; depth?: number; style?: React.CSSProperties; children?: React.ReactNode }> = ({ tone, depth = SHADOW, style, children }) => {
  const A = useA();
  return <div style={{ background: PAPER, border: `3px solid ${SLATE}`, borderRadius: 16, boxShadow: `${depth}px ${depth}px 0 0 ${tone || A}`, boxSizing: "border-box", ...style }}>{children}</div>;
};

/** Solid rounded-square icon tile with a white glyph. */
const Tile: React.FC<{ icon?: string; colour: string; size?: number; round?: boolean }> = ({ icon, colour, size = 44, round }) => (
  <span style={{ width: size, height: size, borderRadius: round ? size / 2 : size * 0.28, background: colour, display: "flex", alignItems: "center", justifyContent: "center", flex: "0 0 auto", boxShadow: `0 6px 14px ${colour}40` }}>
    <Icon name={icon || "box"} size={Math.round(size * 0.5)} color={PAPER} stroke={2.2} />
  </span>
);

const Pill: React.FC<{ text: string; colour: string; icon?: string }> = ({ text, colour, icon }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "8px 18px", borderRadius: 999, background: `${colour}14`, border: `2px solid ${colour}40`, color: colour, fontFamily: DISPLAY, fontWeight: 700, fontSize: 20, whiteSpace: "nowrap" }}>
    {icon ? <Icon name={icon} size={18} color={colour} stroke={2.6} /> : null}
    {text}
  </span>
);

/** A connector that DRAWS itself from source to target, then shows its head. */
/** The point a fraction f (0…1) of the way along a polyline. */
const along = (pts: Array<[number, number]>, f: number): [number, number] => {
  const seg = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]));
  let d = Math.max(0, Math.min(1, f)) * seg.reduce((a, b) => a + b, 0);
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) {
      const k = seg[i] ? Math.min(1, d / seg[i]) : 0;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
    }
    d -= seg[i];
  }
  return pts[pts.length - 1];
};

const Arrow: React.FC<{ pts: Array<[number, number]>; at: number; colour?: string; dur?: number; flow?: boolean }> = ({ pts, at, colour = SLATE, dur = 0.4, flow }) => {
  const t = useT();
  const A = useA();
  const p = interpolate(t, [at, at + dur], [0, 1], CLAMP);
  if (p <= 0 || pts.length < 2) return null;
  const d = "M " + pts.map(([x, y]) => `${x} ${y}`).join(" L ");
  const [x2, y2] = pts[pts.length - 1];
  const [x1, y1] = pts[pts.length - 2];
  const a = Math.atan2(y2 - y1, x2 - x1), L = 14, W = 8;
  const head = `${x2},${y2} ${x2 - L * Math.cos(a) + W * Math.sin(a)},${y2 - L * Math.sin(a) - W * Math.cos(a)} ${x2 - L * Math.cos(a) - W * Math.sin(a)},${y2 - L * Math.sin(a) + W * Math.cos(a)}`;
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0 }}>
      <path d={d} fill="none" stroke={colour} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - p} />
      <polygon points={head} fill={colour} opacity={interpolate(p, [0.8, 1], [0, 1], CLAMP)} />
      {flow && p >= 1
        ? [0, 0.5].map((off) => {
            // live data on the wire: packets keep travelling once the connector exists
            const [x, y] = along(pts, (((t - at - dur) / 1.6 + off) % 1 + 1) % 1);
            return <circle key={off} cx={x} cy={y} r={7} fill={A} stroke={PAPER} strokeWidth={3} />;
          })
        : null}
    </svg>
  );
};

/** A number that counts up to its value — the reference's counters are live, never static. */
const Count: React.FC<{ to: number; at: number; dur?: number; suffix?: string }> = ({ to, at, dur = 0.9, suffix = "" }) => {
  const p = interpolate(useT(), [at, at + dur], [0, 1], { ...CLAMP, easing: Easing.out(Easing.quad) });
  if (Number.isInteger(to) && to < 10) return <>{to}{suffix}</>; // "1 s" lands whole; counting 0 -> 1 reads as a glitch
  const dp = Math.min(2, (String(to).split(".")[1] || "").length); // 0.3 s counts as 0.0 … 0.3, never "0"
  return <>{(to * p).toFixed(dp)}{suffix}</>;
};

// ------------------------------------------------------------------ scenes

const STitle: React.FC<{ s: any }> = ({ s }) => {
  const parts = String(s.phrase || "").split(" ");
  const last = s.phrase ? cueTimes(s.words, parts.map((w) => ({ text: w, cue: w })), 0.4, 0.45).pop() || 1 : 0.6;
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      {s.phrase ? <Phrase text={s.phrase} words={s.words} accent={s.phraseAccent} /> : null}
      {s.sub ? (
        <Fade at={last + 0.5} style={{ position: "absolute", left: M, top: s.phrase ? 680 : 420 }}>
          <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 30, color: MUTED }}>{s.sub}</div>
        </Fade>
      ) : null}
    </>
  );
};

const SMap: React.FC<{ s: any }> = ({ s }) => {
  const cols: Array<Array<{ text: string; colour: string; icon?: string; cue?: string }>> = s.cols || [];
  const links: number[][] = s.links || [];
  // centred on the columns it actually uses (a 3-column map no longer leaves the right third empty)
  const n = Math.max(1, cols.length);
  const maxRows = Math.max(1, ...cols.map((col) => col.length));
  // E24: card size from the map's shape. A one-row map gets tall cards (icon on top), never a
  // thin line across a white frame; labels wrap once instead of shrinking.
  const oneRow = maxRows === 1;
  const W = n <= 2 ? 520 : n === 3 ? 440 : 360;
  const H = oneRow ? 340 : maxRows === 2 ? 150 : 128;
  const rowGap = H + (maxRows >= 3 ? 56 : 70);
  const TILE = oneRow ? 112 : 64;
  const midY = BODY_MID + 31; // the block (column labels + rows) centres under the headline
  const fitFont = (txt: string) => Math.max(22, Math.min(oneRow ? 44 : 34, Math.floor((oneRow ? W - 48 : W - TILE - 60) / (longestLine(txt) * 0.6))));
  const gap = n > 1 ? Math.min(250, (1920 - 2 * M - SHADOW - n * W) / (n - 1)) : 0;
  const x0 = (1920 - (n * W + (n - 1) * gap)) / 2;
  const colX = cols.map((_, ci) => x0 + ci * (W + gap));
  const labelY = midY - ((maxRows - 1) / 2) * rowGap - H / 2 - 62;
  const pos = cols.map((col, ci) => col.map((_, ri) => ({ x: colX[ci], y: midY + (ri - (col.length - 1) / 2) * rowGap })));
  const flat = cols.flatMap((col) => col);
  const times = cueTimes(s.words, flat, 0.5, 0.3);
  const at: number[][] = [];
  let k = 0;
  cols.forEach((col, ci) => { at[ci] = col.map(() => times[k++]); });
  const lastNode = Math.max(...times, 0.5);
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      {cols.map((_, ci) => (
        <Fade key={`l${ci}`} at={0.2} style={{ position: "absolute", left: colX[ci], top: labelY, width: W, textAlign: "center" }}>
          <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 22, letterSpacing: "0.14em", textTransform: "uppercase", color: "#475569" }}>{s.colLabels?.[ci] || ""}</div>
        </Fade>
      ))}
      {links.map(([c1, r1, c2, r2], i) => {
        const a = pos[c1]?.[r1], b = pos[c2]?.[r2];
        if (!a || !b) return null;
        const x1 = a.x + W + SHADOW + 6, x2 = b.x - 10, mid = (x1 + x2) / 2;
        const pts: Array<[number, number]> = a.y === b.y ? [[x1, a.y], [x2, b.y]] : [[x1, a.y], [mid, a.y], [mid, b.y], [x2, b.y]];
        return <Arrow key={`e${i}`} pts={pts} at={Math.max(at[c1][r1], at[c2][r2]) + 0.3} flow />;
      })}
      {cols.map((col, ci) =>
        col.map((node, ri) => {
          const p = pos[ci][ri];
          const colour = c(node.colour);
          return (
            <Ghost key={`n${ci}-${ri}`} at={at[ci][ri]} style={{ position: "absolute", left: p.x, top: p.y - H / 2 }}>
              <Card tone={toneOf(colour)} depth={oneRow ? SHADOW : 10} style={oneRow
                ? { width: W, height: H, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 22, padding: "0 24px", textAlign: "center" }
                : { width: W, height: H, display: "flex", alignItems: "center", gap: 18, padding: "0 22px" }}>
                <Tile icon={node.icon} colour={colour} size={TILE} />
                <span style={{ fontFamily: SANS, fontWeight: oneRow ? 800 : 700, fontSize: fitFont(node.text), lineHeight: 1.12, color: INK }}>{node.text}</span>
              </Card>
            </Ghost>
          );
        })
      )}
      {s.legend ? (
        <Fade at={lastNode + 0.6} style={{ position: "absolute", left: M, bottom: 90, display: "flex", gap: 30 }}>
          {(s.legend as any[]).map((l, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: MONO, fontSize: 16, color: MUTED }}>
              <span style={{ width: 14, height: 14, borderRadius: 4, background: c(l.colour) }} />
              {l.text}
            </div>
          ))}
        </Fade>
      ) : null}
    </>
  );
};

const STree: React.FC<{ s: any }> = ({ s }) => {
  const t = useT();
  const A = useA();
  const kids: Array<{ text: string; colour: string; icon?: string; cue?: string; fields?: Array<{ k: string; v: string }>; status?: string }> = s.kids || [];
  const times = cueTimes(s.words, kids, 1.0, 1.1);
  const n = kids.length;
  const rootW = Math.max(270, Math.round(String(s.root || "").length * 19 + 120));
  // E24: fewer rows get taller rows, and the panel centres under the headline
  const rowH = n <= 2 ? 150 : n === 3 ? 128 : n === 4 ? 110 : 96, gap = 16, headH = 100;
  const kidTile = n <= 3 ? 60 : 52, kidFont = n <= 3 ? 34 : 30;
  const panelH = headH + n * (rowH + gap) + 26;
  const px = M + rootW + 72, py = centreTop(panelH, 262), pw = 1920 - M - SHADOW - (M + rootW + 72);
  const rootY = py + headH + ((n * (rowH + gap)) - gap) / 2 + 10;
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      <Fade at={0.15} style={{ position: "absolute", left: M, top: rootY - 60 }}>
        <Card tone={SLATE} depth={8} style={{ width: rootW, height: 120, display: "flex", alignItems: "center", gap: 16, padding: "0 22px" }}>
          <Tile icon="user" colour={INK} size={56} />
          <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: 30, color: INK, whiteSpace: "nowrap" }}>{s.root}</span>
        </Card>
      </Fade>
      <Arrow pts={[[M + rootW + 16, rootY], [px - 12, rootY]]} at={0.5} flow />
      <Fade at={0.3} style={{ position: "absolute", left: px, top: py }}>
        <Card style={{ width: pw, padding: "22px 28px 26px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18, height: headH - 22 }}>
            <Tile icon={s.panelIcon || "shield"} colour={A} size={56} />
            <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: 34, color: INK }}>{s.panel || "Inside"}</span>
            <span style={{ marginLeft: "auto", fontFamily: MONO, fontSize: 20, color: MUTED, letterSpacing: "0.06em" }}>
              {kids.filter((_, i) => t >= times[i]).length} / {kids.length} STEPS
            </span>
          </div>
          {kids.map((k, i) => {
            const colour = c(k.colour);
            const o = ghost(t, times[i]);
            return (
              <div key={i} style={{ opacity: o, marginTop: gap, height: rowH, boxSizing: "border-box", border: `2px solid ${LINE}`, borderRadius: 14, display: "flex", alignItems: "center", gap: 18, padding: "0 22px" }}>
                <Tile icon={k.icon} colour={colour} size={kidTile} round />
                <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: kidFont, color: INK, minWidth: 420 }}>{k.text}</span>
                <div style={{ display: "flex", gap: 40, marginLeft: "auto", alignItems: "center" }}>
                  {(k.fields || []).map((f, j) => (
                    <div key={j} style={{ opacity: ramp(t, times[i] + 0.25 + j * 0.15) }}>
                      <div style={{ fontFamily: MONO, fontSize: 18, color: MUTED, letterSpacing: "0.04em" }}>{f.k}</div>
                      <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 24, color: INK, marginTop: 3, whiteSpace: "nowrap" }}>{f.v}</div>
                    </div>
                  ))}
                  <div style={{ width: 150, display: "flex", justifyContent: "flex-end", opacity: ramp(t, times[i] + 0.6, 0.3) }}>
                    {k.status ? <Pill text={k.status} colour={colour} icon="check" /> : null}
                  </div>
                </div>
              </div>
            );
          })}
        </Card>
      </Fade>
    </>
  );
};

const SMockup: React.FC<{ s: any }> = ({ s }) => {
  const t = useT();
  const [tEmail, tPass, tBtn] = cueTimes(s.words, [{ cue: "email" }, { cue: "password" }, { text: s.cta, cue: s.ctaCue || "button" }], 0.8, 0.6);
  const A = useA();
  const pressed = t >= tBtn + 0.5;
  const done = t >= tBtn + 1.0;
  const fields = [
    { label: "Email", value: s.email || "you@example.com", icon: "mail", at: tEmail },
    { label: "Password", value: s.password || "••••••••••", icon: "lock", at: tPass },
  ];
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      <Fade at={0.2} style={{ position: "absolute", left: 250, top: 262, width: 1400 }}>
        <Card style={{ overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "14px 18px", borderBottom: `2px solid ${LINE}`, background: SOFT }}>
            {["#FF5F57", "#FEBC2E", "#28C840"].map((col) => <span key={col} style={{ width: 12, height: 12, borderRadius: 6, background: col }} />)}
            <div style={{ marginLeft: 16, flex: 1, height: 32, borderRadius: 8, border: `2px solid ${LINE}`, background: PAPER, display: "flex", alignItems: "center", gap: 10, paddingLeft: 14, fontFamily: MONO, fontSize: 15, color: MUTED }}>
              <Icon name="lock" size={14} color={GREEN} />
              {s.url || "app.example.com/login"}
            </div>
          </div>
          <div style={{ display: "flex", minHeight: 470 }}>
            <div style={{ width: 520, background: SOFT, borderRight: `2px solid ${LINE}`, padding: "48px 44px", display: "flex", flexDirection: "column", justifyContent: "center", gap: 18 }}>
              <Tile icon="shield" colour={A} size={56} />
              <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, color: INK, lineHeight: 1.15, letterSpacing: "-0.02em" }}>{s.brand || "Welcome back"}</div>
              <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 19, color: MUTED, lineHeight: 1.5 }}>{s.blurb || "Sign in to continue to your account."}</div>
            </div>
            <div style={{ flex: 1, padding: "50px 64px", display: "flex", flexDirection: "column", gap: 22 }}>
              {fields.map((fld) => (
                <Fade key={fld.label} at={fld.at}>
                  <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 16, color: MUTED, marginBottom: 8 }}>{fld.label}</div>
                  <div style={{ height: 60, borderRadius: 12, border: `2px solid ${LINE}`, background: PAPER, display: "flex", alignItems: "center", gap: 12, padding: "0 18px", fontFamily: MONO, fontSize: 20, color: INK }}>
                    <Icon name={fld.icon} size={18} color={MUTED} />
                    {fld.value}
                  </div>
                </Fade>
              ))}
              <Fade at={tBtn}>
                <div style={{ height: 62, borderRadius: 12, background: pressed ? tint(A, -0.25) : A, color: PAPER, display: "flex", alignItems: "center", justifyContent: "center", gap: 12, fontFamily: SANS, fontWeight: 800, fontSize: 21, boxShadow: pressed ? "none" : `5px 5px 0 0 ${INK}`, transform: pressed ? "translate(3px,3px)" : "none" }}>
                  {done ? <Icon name="check" size={20} color={PAPER} stroke={3} /> : null}
                  {done ? s.ctaDone || "Signed in" : pressed ? "Signing in…" : s.cta || "Log in"}
                </div>
              </Fade>
              <div style={{ opacity: ramp(t, tBtn + 1.0, 0.3) }}>
                <Pill text={s.result || "200 OK · session created"} colour={GREEN} icon="check" />
              </div>
            </div>
          </div>
        </Card>
      </Fade>
    </>
  );
};

const SCompare: React.FC<{ s: any }> = ({ s }) => {
  const t = useT();
  const [tl, tr] = cueTimes(s.words, [s.left, s.right], 0.5, 1.2);
  // E24: two-row sides get more air per row; the pair centres under the headline
  const rows = Math.max(1, (s.left?.rows || []).length, (s.right?.rows || []).length);
  const pad = rows <= 2 ? 30 : 20;
  const cardH = Math.max(400, 150 + rows * (pad * 2 + 38));
  const top = centreTop(cardH, 290);
  const col = (x: number, side: any, at: number, fallback: string) => {
    const colour = c(side?.colour || fallback);
    return (
      <Ghost at={at} style={{ position: "absolute", left: x, top, width: 760 }}>
        <Card tone={colour} style={{ padding: "30px 34px 22px", minHeight: cardH }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 18 }}>
            <Tile icon={side?.icon} colour={colour} size={72} />
            <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 42, color: INK, letterSpacing: "-0.02em" }}>{side?.title || ""}</div>
            {side?.tag ? <span style={{ marginLeft: "auto" }}><Pill text={side.tag} colour={colour} /></span> : null}
          </div>
          {(side?.rows || []).map((r: string, i: number) => (
            <div key={i} style={{ opacity: ramp(t, at + 0.4 + i * 0.35), display: "flex", alignItems: "center", gap: 16, padding: `${pad}px 0`, borderTop: `2px solid ${LINE}`, fontFamily: SANS, fontWeight: 600, fontSize: 30, color: INK }}>
              <span style={{ width: 12, height: 12, borderRadius: 6, background: colour, flex: "0 0 auto" }} />
              {r}
            </div>
          ))}
        </Card>
      </Ghost>
    );
  };
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      {col(150, s.left, tl, "blue")}
      {col(1010, s.right, tr, "violet")}
    </>
  );
};

const SBars: React.FC<{ s: any }> = ({ s }) => {
  const t = useT();
  const bars: Array<{ label: string; v: number; colour: string; cue?: string }> = s.bars || [];
  const max = Math.max(...bars.map((b) => b.v), 1);
  const total = bars.reduce((a, b) => a + b.v, 0);
  const A = useA();
  const unit = s.unit ? ` ${s.unit}` : "";
  const times = cueTimes(s.words, bars.map((b) => ({ text: b.label, cue: b.cue })), 0.6, 0.35);
  // E24: few bars get thicker bars and more space; the panel centres under the headline
  const few = bars.length <= 3;
  const barH = few ? 64 : 48, barGap = few ? 34 : 20;
  const panelH = Math.max(400, 28 + 56 + 18 + bars.length * (barH + barGap) + 34);
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      <Fade at={0.2} style={{ position: "absolute", left: M + 60, top: centreTop(panelH, 290), width: 1560 }}>
        <Card style={{ padding: "28px 36px 34px", minHeight: panelH, display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 18 }}>
            <Tile icon="clock" colour={A} size={56} />
            <span style={{ fontFamily: SANS, fontWeight: 800, fontSize: 34, color: INK }}>{s.panel || "Where the time goes"}</span>
            <span style={{ marginLeft: "auto", fontFamily: MONO, fontWeight: 700, fontSize: 26, color: A }}>
              total <Count to={total} at={times[0]} dur={Math.max(1, times[times.length - 1] - times[0] + 0.9)} suffix={unit} />
            </span>
          </div>
          {bars.map((b, i) => {
            const colour = c(b.colour);
            const grow = interpolate(t, [times[i], times[i] + 0.9], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });
            return (
              <div key={i} style={{ opacity: ramp(t, times[i], 0.25), display: "flex", alignItems: "center", gap: 28, marginTop: barGap }}>
                <div style={{ width: 340, fontFamily: SANS, fontWeight: 700, fontSize: 30, color: INK }}>{b.label}</div>
                <div style={{ flex: 1, height: barH, background: SOFT, border: `2px solid ${LINE}`, borderRadius: 12, overflow: "hidden", boxSizing: "border-box" }}>
                  <div style={{ height: "100%", width: `${(b.v / max) * 100 * grow}%`, background: colour, borderRadius: 10 }} />
                </div>
                <div style={{ width: 170, textAlign: "right", fontFamily: MONO, fontWeight: 700, fontSize: 28, color: INK }}>
                  <Count to={b.v} at={times[i]} suffix={unit} />
                </div>
              </div>
            );
          })}
        </Card>
      </Fade>
    </>
  );
};

const SRecap: React.FC<{ s: any }> = ({ s }) => {
  const items: Array<{ text: string; colour: string; icon?: string; cue?: string }> = s.items || [];
  const times = cueTimes(s.words, items, 0.5, 0.3);
  // E24: up to 3 points = one row of tall cards; 4 = a 2×2 grid; 5–6 = rows of 3, last row centred
  const n = Math.max(1, items.length);
  const cols = n <= 3 ? n : n === 4 ? 2 : 3;
  const rowsN = Math.ceil(n / cols);
  const gapX = 40, gapY = 40;
  const W = Math.floor((1920 - 2 * M - SHADOW - (cols - 1) * gapX) / cols);
  const tall = rowsN === 1;
  const H = tall ? 400 : 180;
  const top = centreTop(rowsN * H + (rowsN - 1) * gapY);
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      {items.map((it, i) => {
        const colour = c(it.colour);
        const r = Math.floor(i / cols), inRow = Math.min(cols, n - r * cols);
        const left = M + ((cols - inRow) * (W + gapX)) / 2 + (i % cols) * (W + gapX);
        const num = String(i + 1).padStart(2, "0");
        return (
          <Ghost key={i} at={times[i]} style={{ position: "absolute", left, top: top + r * (H + gapY) }}>
            {tall ? (
              <Card tone={toneOf(colour)} style={{ width: W, height: H, position: "relative", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 28, padding: "0 30px", textAlign: "center" }}>
                <div style={{ position: "absolute", right: 26, top: 22, fontFamily: MONO, fontWeight: 700, fontSize: 22, color: MUTED }}>{num}</div>
                <Tile icon={it.icon} colour={colour} size={112} />
                <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, lineHeight: 1.15, color: INK, letterSpacing: "-0.01em" }}>{it.text}</div>
              </Card>
            ) : (
              <Card tone={toneOf(colour)} depth={10} style={{ width: W, height: H, display: "flex", alignItems: "center", gap: 22, padding: "0 28px" }}>
                <Tile icon={it.icon} colour={colour} size={72} />
                <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 34, lineHeight: 1.15, color: INK, letterSpacing: "-0.01em" }}>{it.text}</div>
                <div style={{ marginLeft: "auto", fontFamily: MONO, fontWeight: 700, fontSize: 22, color: MUTED }}>{num}</div>
              </Card>
            )}
          </Ghost>
        );
      })}
    </>
  );
};

/**
 * The HOOK scene: 3–5 big step cards across the frame, a token (what travels: "Message", "$1")
 * moving card to card ON the voice — it reaches each card on the word that names it, the card
 * goes solid and gets a tick — and an optional counter that counts up once the trip is done.
 * Faint outlines of every card are there from the cut, so the opening is never an empty frame.
 */
const SFlow: React.FC<{ s: any }> = ({ s }) => {
  const t = useT();
  const A = useA();
  const steps: Array<{ text: string; sub?: string; colour?: string; icon?: string; cue?: string }> = (s.steps || []).slice(0, 5);
  const n = Math.max(1, steps.length);
  const times = cueTimes(s.words, steps, 0.6, 0.8);
  // the journey starts ON THE CUT: the first card and the token are there while the hook's first line is said
  if (times.length) times[0] = Math.min(times[0], 0.5);
  // E24: tall cards; the block (token above, counter below) centres under the headline
  const W = n <= 3 ? 480 : n === 4 ? 360 : 280, H = 400;
  const stepFont = n >= 5 ? 30 : n === 4 ? 34 : 40, stepTile = n >= 5 ? 88 : 104;
  const gap = n > 1 ? Math.min(140, (1920 - 2 * M - SHADOW - n * W) / (n - 1)) : 0;
  const x0 = (1920 - (n * W + (n - 1) * gap)) / 2;
  const top = s.counter ? 330 : 420, cy = top + H / 2;
  const cx = steps.map((_, i) => x0 + i * (W + gap) + W / 2);
  // the token sits on card i from times[i]; it travels during the 0.55 s before the next card's word
  const keysT: number[] = [], keysX: number[] = [];
  steps.forEach((_, i) => {
    if (i > 0) { keysT.push(Math.max(times[i] - 0.55, keysT[keysT.length - 1] + 0.01)); keysX.push(cx[i - 1]); }
    keysT.push(i > 0 ? Math.max(times[i], keysT[keysT.length - 1] + 0.01) : times[0]); keysX.push(cx[i]);
  });
  const tokenX = keysT.length > 1 ? interpolate(t, keysT, keysX, { ...CLAMP, easing: Easing.inOut(Easing.cubic) }) : cx[0];
  const tokenO = ramp(t, times[0] - 0.2, 0.3);
  const last = times[times.length - 1] || 1;
  // the counter lands ON its spoken number (a hook usually says it in the first line), not at the end
  const said = s.counter ? spokenPieces(s.words).find((w) => w.k === norm(String(s.counter.cue || s.counter.v))) : null;
  const cAt = s.counter ? (said ? said.t : last + 0.3) : 0;
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      {steps.slice(1).map((_, i) => (
        <Arrow key={`fa${i}`} pts={[[cx[i] + W / 2 + SHADOW + 10, cy], [cx[i + 1] - W / 2 - 12, cy]]} at={0.3} flow />
      ))}
      {steps.map((st, i) => {
        const colour = c(st.colour || "violet");
        const done = t >= times[i];
        return (
          <div key={i} style={{ position: "absolute", left: cx[i] - W / 2, top, opacity: ghost(t, times[i]) }}>
            <Card tone={toneOf(colour)} style={{ width: W, height: H, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 22, padding: "0 22px", textAlign: "center" }}>
              <Tile icon={st.icon} colour={colour} size={stepTile} />
              <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: stepFont, color: INK, lineHeight: 1.15 }}>{st.text}</div>
              {st.sub ? <div style={{ fontFamily: MONO, fontSize: 22, color: MUTED }}>{st.sub}</div> : null}
            </Card>
            <div style={{ position: "absolute", right: -6, top: -14, opacity: done ? ramp(t, times[i] + 0.15, 0.25) : 0 }}>
              <span style={{ width: 40, height: 40, borderRadius: 20, background: GREEN, display: "flex", alignItems: "center", justifyContent: "center", border: `3px solid ${PAPER}` }}>
                <Icon name="check" size={20} color={PAPER} stroke={3} />
              </span>
            </div>
          </div>
        );
      })}
      {s.token ? (
        <div style={{ position: "absolute", left: tokenX, top: top - 92, transform: "translateX(-50%)", opacity: tokenO }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 26px", borderRadius: 999, background: A, color: PAPER, fontFamily: DISPLAY, fontWeight: 800, fontSize: 26, whiteSpace: "nowrap", boxShadow: `0 10px 24px ${A}55` }}>
            <Icon name={s.token.icon || "zap"} size={24} color={PAPER} stroke={2.4} />
            {s.token.text}
          </div>
        </div>
      ) : null}
      {s.counter ? (
        <Fade at={cAt} style={{ position: "absolute", left: 0, right: 0, top: top + H + 56, textAlign: "center" }}>
          <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 24, letterSpacing: "0.14em", textTransform: "uppercase", color: MUTED }}>{s.counter.label}</div>
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 104, lineHeight: 1.1, color: A, letterSpacing: "-0.02em", marginTop: 4 }}>
            <Count to={Number(s.counter.v) || 0} at={cAt} dur={1.1} />{s.counter.unit ? <span style={{ fontSize: 52, marginLeft: 12 }}>{s.counter.unit}</span> : null}
          </div>
        </Fade>
      ) : null}
    </>
  );
};

/** One plate of the CSS-3D stack. Opacity must live on the SAME element as the transform:
 *  an opacity wrapper flattens `preserve-3d` and collapses the whole stack into one plate. */
const Plate: React.FC<{ at: number; z: number; colour: string; i: number }> = ({ at, z, colour, i }) => {
  const p = ramp(useT(), at);
  return (
    <div style={{
      position: "absolute", left: 250, top: 150, width: 560, height: 380,
      transform: `translateZ(${z}px)`, opacity: p,
      background: `${colour}12`, border: `3px solid ${toneOf(colour)}`, borderRadius: 28,
      boxShadow: `0 26px 50px rgba(16,24,40,${0.05 + i * 0.015})`,
    }} />
  );
};

/** CSS-3D stack: the "layers" idea drawn in the DOM. Far faster than WebGL and it keeps the
 *  white palette. The reference has no 3D at all — keep this scene rare. */
const SStack: React.FC<{ s: any }> = ({ s }) => {
  const layers: Array<{ text: string; colour: string; icon?: string; cue?: string }> = s.layers || [];
  const n = layers.length;
  const times = cueTimes(s.words, layers, 0.5, 0.35);
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      <div style={{ position: "absolute", left: 700, top: 270, width: 1120, height: 700, perspective: 1900 }}>
        <div style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d", transform: "rotateX(56deg) rotateZ(-40deg)" }}>
          {layers.map((L, i) => (
            <Plate key={i} at={times[i]} z={(n - 1 - i) * 66} colour={c(L.colour)} i={i} />
          ))}
        </div>
      </div>
      <div style={{ position: "absolute", left: M, top: centreTop(n * 124 + (s.caption ? 100 : 0)) }}>
        {layers.map((L, i) => (
          <Fade key={i} at={times[i]} style={{ marginBottom: 24 }}>
            <Card tone={toneOf(c(L.colour))} depth={8} style={{ width: 500, height: 100, display: "flex", alignItems: "center", gap: 18, padding: "0 22px" }}>
              <Tile icon={L.icon || "layers"} colour={c(L.colour)} size={56} />
              <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 30, color: INK }}>{L.text}</span>
            </Card>
          </Fade>
        ))}
        {s.caption ? (
          <Fade at={Math.max(...times) + 0.5} style={{ marginTop: 18 }}>
            <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 26, color: MUTED, maxWidth: 520, lineHeight: 1.45 }}>{s.caption}</div>
          </Fade>
        ) : null}
      </div>
    </>
  );
};

/** Real 3D: a stack of layers, lit and slowly turning. Frame-driven, so it is deterministic. */
const ThreeStack: React.FC<{ s: any }> = ({ s }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const R = { left: 760, top: 250, w: 1080, h: 760 };
  const rig = useRef<{ renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; group: THREE.Group } | null>(null);

  useEffect(() => {
    const h = delayRender("three stack");
    const cv = canvas.current;
    if (!cv) { continueRender(h); return; }
    try {
      const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      renderer.setSize(R.w, R.h, false);
      renderer.setPixelRatio(1);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, R.w / R.h, 0.1, 100);
      camera.position.set(6.4, 5.2, 7.6);
      camera.lookAt(0, 1.0, 0);
      scene.add(new THREE.AmbientLight(0xffffff, 1.25));
      const key = new THREE.DirectionalLight(0xffffff, 1.9);
      key.position.set(5, 9, 7);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x8b5cf6, 0.9);
      rim.position.set(-7, 3, -5);
      scene.add(rim);

      const group = new THREE.Group();
      const layers = (s.layers || []).slice(0, 5);
      const n = layers.length;
      layers.forEach((L: any, i: number) => {
        // layers[0] is the TOP layer in the picture
        const y = (n - 1 - i) * 0.52;
        const geo = new THREE.BoxGeometry(3.0, 0.34, 2.2);
        const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.02 }));
        mesh.position.y = y;
        group.add(mesh);
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(geo),
          new THREE.LineBasicMaterial({ color: new THREE.Color(c(L.colour)) })
        );
        edges.position.y = y;
        group.add(edges);
        // marker proud of the front edge, so every layer's colour is visible even when stacked
        const disc = new THREE.Mesh(
          new THREE.CylinderGeometry(0.26, 0.26, 0.1, 32),
          new THREE.MeshStandardMaterial({ color: new THREE.Color(c(L.colour)), roughness: 0.35, metalness: 0.1 })
        );
        disc.position.set(0, y + 0.2, 1.28);
        group.add(disc);
      });
      scene.add(group);
      rig.current = { renderer, scene, camera, group };
      renderer.render(scene, camera);
    } catch (e) {
      // never leave the render hanging: a broken WebGL context must fall through to the HTML layer
      console.warn("three stack failed:", String((e as Error)?.message || e).slice(0, 120));
    } finally {
      continueRender(h);
    }
  }, []);

  useEffect(() => {
    const r = rig.current;
    if (!r) return;
    const t = frame / fps;
    // a calm drift, not an orbit — the reference has no camera movement at all
    r.group.rotation.y = -0.6 + Math.sin(t * 0.12) * 0.08;
    r.renderer.render(r.scene, r.camera);
  }, [frame, fps]);

  return <canvas ref={canvas} width={R.w} height={R.h} style={{ position: "absolute", left: R.left, top: R.top, width: R.w, height: R.h }} />;
};


const SThree: React.FC<{ s: any }> = ({ s }) => {
  const layers: Array<{ text: string; colour: string; icon?: string }> = s.layers || [];
  const times = cueTimes(s.words, layers, 0.6, 0.35);
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      <ThreeStack s={s} />
      <div style={{ position: "absolute", left: M, top: 360 }}>
        {layers.map((L, i) => (
          <Fade key={i} at={times[i]} style={{ marginBottom: 22 }}>
            <Card tone={toneOf(c(L.colour))} depth={7} style={{ width: 420, height: 76, display: "flex", alignItems: "center", gap: 14, padding: "0 18px" }}>
              <Tile icon={L.icon || "layers"} colour={c(L.colour)} size={42} />
              <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 23, color: INK }}>{L.text}</span>
            </Card>
          </Fade>
        ))}
        {s.caption ? (
          <Fade at={Math.max(...times) + 0.5} style={{ marginTop: 18 }}>
            <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 20, color: MUTED, maxWidth: 470, lineHeight: 1.5 }}>{s.caption}</div>
          </Fade>
        ) : null}
      </div>
    </>
  );
};

/** Closing card: the headline is there on the cut, like every other headline. */
const SEnd: React.FC<{ s: any }> = ({ s }) => {
  const A = useA();
  return (
  <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
    <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 92, color: INK, letterSpacing: "-0.02em" }}>{s.headline}</div>
    <div style={{ marginTop: 30, width: 172, height: 9, borderRadius: 5, background: A }} />
    {s.sub ? (
      <Fade at={0.6} style={{ marginTop: 30 }}>
        <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 30, color: MUTED }}>{s.sub}</div>
      </Fade>
    ) : null}
  </AbsoluteFill>
  );
};

const RENDERERS: Record<string, React.FC<any>> = {
  title: STitle, map: SMap, tree: STree, mockup: SMockup,
  compare: SCompare, bars: SBars, recap: SRecap, three: SThree, stack: SStack, end: SEnd, flow: SFlow,
};

/** The channel's own mark, top right — the only chrome in the frame: its badge (initials) on its
 *  accent. Never the reference channel's logo. No badge = a plain square glyph. */
const Mark: React.FC = () => {
  const { accent, badge } = React.useContext(Brand);
  return (
    <div style={{ position: "absolute", right: 76, top: 58 }}>
      <div style={{ width: 60, height: 60, borderRadius: 16, background: accent, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {badge
          ? <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: String(badge).length > 2 ? 19 : 24, color: PAPER, letterSpacing: "-0.01em" }}>{String(badge).slice(0, 3)}</span>
          : <div style={{ width: 22, height: 22, borderRadius: 6, border: `3px solid ${PAPER}` }} />}
      </div>
    </div>
  );
};

export const CxbDeck: React.FC<any> = (props) => {
  loadFonts();
  const { fps } = useVideoConfig();
  const u = (s: number) => Math.round(s * fps);
  const scenes: any[] = props?.scenes || [];
  const starts: number[] = props?.starts || [];
  const durs: number[] = props?.durs || [];
  const audio: Array<string | null> = props?.audio || [];
  // the doc lane (style 'editorial') voices LINES across the whole episode: several per scene
  const lines: Array<{ startMs: number; ms?: number; audio: string | null }> | null = Array.isArray(props?.lines) ? props.lines : null;
  const theme = props?.theme || {};
  const brand = { accent: /^#[0-9a-fA-F]{6}$/.test(String(theme.accent || "")) ? theme.accent : VIOLET, badge: theme.badge || "", label: theme.label || "" };
  return (
    <Brand.Provider value={brand}>
    <AbsoluteFill style={{ background: PAPER }}>
      {scenes.map((s, i) => {
        const R = RENDERERS[s.t] || STitle;
        return (
          <Sequence key={`s${i}`} from={u(starts[i] || 0)} durationInFrames={u(durs[i] || 4)}>
            <R s={s} />
            <Mark />
          </Sequence>
        );
      })}
      {lines
        ? lines.map((l, i) =>
            l && l.audio ? (
              <Sequence key={`l${i}`} from={u((l.startMs || 0) / 1000)} durationInFrames={Math.max(1, u(((l.ms || 4000) + 600) / 1000))}>
                <Audio src={staticFile(l.audio)} />
              </Sequence>
            ) : null
          )
        : audio.map((a, i) =>
            a ? (
              <Sequence key={`a${i}`} from={u(starts[i] || 0)} durationInFrames={u(durs[i] || 4)}>
                <Audio src={staticFile(a)} />
              </Sequence>
            ) : null
          )}
      {props?.music ? <Audio src={staticFile(props.music)} volume={0.1} loop /> : null}
    </AbsoluteFill>
    </Brand.Provider>
  );
};
