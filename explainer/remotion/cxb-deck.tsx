import React, { useEffect, useRef } from "react";
import { onColour } from "./on-colour.mjs";
import { AbsoluteFill, Audio, Sequence, interpolate, interpolateColors, staticFile, useCurrentFrame, useVideoConfig, continueRender, delayRender, Easing } from "remotion";
import * as THREE from "three";
import { cueTimes, cueTimesAnyOrder, heardAt, leadAt, norm, spokenPieces, withSpread, rowTimes, edgeTimes } from "./cue-times.mjs";
import { fitLabel, LABEL_LIMITS } from "./fit-text.mjs";
import { paletteFor } from "./deck-palettes.mjs";
import { FanoutBody, BypassBody, TrendBody, type Skin } from "./motion-scenes";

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

// Surfaces and ink follow the theme (applyPalette, E47); accents and WHITE never change.
// LIGHT = the original constants exactly, so the white deck renders byte-identically.
const WHITE = "#FFFFFF";   // text and glyphs ON a coloured fill (tiles, pills, coins, the mark)
let BG = "#FFFFFF";        // the page
let PAPER = "#FFFFFF";     // card, receipt, field and dot surfaces
let INK = "#0F172A";
const VIOLET = "#7C3AED";
const BLUE = "#2563EB";
const GREEN = "#16A34A";
const ORANGE = "#EA580C";
const FUCHSIA = "#C026D3";
const RED = "#DC2626";
let SLATE = "#94A3B8";   // card border, measured #929FB8
let LINE = "#E2E8F0";
let MUTED = "#64748B";
let SOFT = "#F8FAFC";
let PALE = "#CBD5E1";    // a word before it is spoken
let LABEL = "#475569";   // map column labels
let TERM = "#0F172A";    // the usage meter's terminal window (dark in both themes)
let GHOST = 0.18;        // T1 black-screen fix: waiting cards show as ghosts; brighter on dark so the page never reads as empty (reference ~30%)
let DARK = false;        // dark theme: a waiting word ghosts in its full colour (pale-on-dark at 30% reads as an empty page)
const MONTSERRAT = "Montserrat, Arial, sans-serif";
const SERIF = "'Playfair Display', Georgia, serif";     // T2 V3: the archive look's display face (already bundled)
let DISPLAY = MONTSERRAT; // headlines, spoken phrases, card titles, big numbers — set by the palette
let RADIUS = 16;          // card corners — set by the palette (T2 V3: the archive look's printed cards are squarer)
/** E47 + T2: set the surface/ink palette for this render (each Remotion tab renders one composition).
 *  The palettes live in ./deck-palettes.mjs (light, dark, ledger, archive); an unknown mode is the white deck. */
function applyPalette(mode?: string) {
  const p = paletteFor(mode);
  BG = p.BG; PAPER = p.PAPER; INK = p.INK; SLATE = p.SLATE; LINE = p.LINE; MUTED = p.MUTED; SOFT = p.SOFT; PALE = p.PALE; LABEL = p.LABEL; TERM = p.TERM;
  DARK = p.dark; GHOST = DARK ? 0.3 : 0.18;
  DISPLAY = p.serif ? SERIF : MONTSERRAT; RADIUS = p.radius;
  // V10: the named entity colours "ink"/"muted" follow the page too (white deck: the same values as at load)
  COLOURS.ink = INK; COLOURS.muted = MUTED;
}

const SANS = "Montserrat, Arial, sans-serif";          // the reference uses one family for prose (T2: stays sans on every palette)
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

const loadFonts = (serif = false) => {
  useEffect(() => {
    const h = delayRender("cxb fonts");
    const load = (family: string, file: string, weight: string) =>
      new Promise<void>((res) => {
        const f = new FontFace(family, `url(${staticFile(file)})`, { weight });
        f.load().then((l) => { document.fonts.add(l); res(); }).catch(() => res());
      });
    const fonts = [
      load("Montserrat", "fonts/montserrat-var.ttf", "100 900"),
      load("JetBrains Mono", "fonts/jetbrains-mono.ttf", "100 800"),
    ];
    // T2 V3: only a palette that asks for the serif loads it
    if (serif) fonts.push(load("Playfair Display", "fonts/playfair-display.ttf", "400 900"));
    Promise.all(fonts).then(() => continueRender(h)).catch(() => continueRender(h));
  }, []);
};

// ------------------------------------------------------------------ timing on the voice

type Word = { w: string; t0: number; t1?: number };
type Cueable = string | { text?: string; title?: string; label?: string; cue?: string } | undefined;


// When each element appears: ON the spoken word that names it — the rule (and T1a's spread mode) lives in
// ./cue-times.mjs, shared with tests/cue-times.test.mjs (spec 2026-12-20-motion-floor-t1a-editorial.md F3/F4).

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
  // E28: money icons (Lucide circle-dollar-sign and landmark, MIT)
  coin: (<><circle cx="12" cy="12" r="9" /><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8" /><path d="M12 18V6" /></>),
  bank: (<><path d="M3 22h18" /><path d="M6 18v-7M10 18v-7M14 18v-7M18 18v-7" /><path d="M12 2 20 7H4z" /></>),
};

const Icon: React.FC<{ name?: string; size?: number; color?: string; stroke?: number }> = ({ name, size = 20, color = INK, stroke = 2 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" style={{ flex: "0 0 auto" }}>
    {ICONS[name || "box"] || ICONS.box}
  </svg>
);

/** Opacity of an element that is a faint outline from the cut and goes solid on its word. */
const ghost = (t: number, at: number) => Math.max(interpolate(t, [0.1, 0.4], [0, GHOST], CLAMP), ramp(t, at));
const Ghost: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, children, style }) => (
  <div style={{ opacity: ghost(useT(), at), ...style }}>{children}</div>
);

/** Ghost -> solid. The only entrance this style uses. */
const Fade: React.FC<{ at: number; dur?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, dur = FADE, children, style }) => {
  const p = ramp(useT(), at, dur);
  return <div style={{ opacity: p, ...style }}>{children}</div>;
};

/** E32: the scene's chapter — `no` 1…N (0 for the hook and the outro), `start` on its first scene. */
const SceneCh = React.createContext<{ no: number; start: boolean; count: number }>({ no: 0, start: false, count: 0 });
const pad2 = (n: number) => String(n).padStart(2, "0");
/** Width of the top-right chapter indicator: "03" + one 12 px dot per chapter (the current one 30 px). */
const progressWidth = (count: number) => (count > 0 ? 30 + 14 + (count - 1) * 12 + 30 + (count - 1) * 8 : 0);

/** Headline: top-left, static on the cut, ONE key term in violet, short underline beneath.
 *  E32: a chapter's first scene gets a numbered badge before it; the text shrinks to leave room
 *  for the badge and the chapter indicator beside the mark, never overlapping them. */
const Headline: React.FC<{ text: string; accent?: string }> = ({ text, accent }) => {
  const words = String(text || "").split(" ");
  const acc = new Set((accent ? String(accent).split(/\s+/) : [words[words.length - 1]]).map(norm));
  const ch = React.useContext(SceneCh);
  const badge = ch.start && ch.no > 0;
  const room = ch.no > 0 ? 1920 - M - 160 - progressWidth(ch.count) - 48 - (badge ? 110 : 0) : 1480;
  const fit = Math.min(HEAD, Math.floor(room / (String(text).length * 0.62)));
  const A = useA();
  return (
    <div style={{ position: "absolute", left: M, top: 76 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
        {badge ? (
          <span style={{ height: Math.round(fit * 1.2), minWidth: Math.round(fit * 1.35), padding: "0 12px", boxSizing: "border-box", borderRadius: 14, background: A, color: onColour(A), fontFamily: MONO, fontWeight: 800, fontSize: Math.round(fit * 0.62), display: "flex", alignItems: "center", justifyContent: "center" }}>{pad2(ch.no)}</span>
        ) : null}
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: fit, lineHeight: 1.15, letterSpacing: "-0.01em", color: INK, whiteSpace: "nowrap" }}>
          {words.map((w, i) => (
            <span key={i} style={{ color: acc.has(norm(w)) ? A : INK }}>{w}{i < words.length - 1 ? " " : ""}</span>
          ))}
        </div>
      </div>
      <div style={{ marginTop: 34, width: 172, height: 9, borderRadius: 5, background: A }} />
    </div>
  );
};

/** E32: where we are — the chapter number, then one dot per chapter, left of the channel mark. */
const ChapterProgress: React.FC = () => {
  const ch = React.useContext(SceneCh);
  const { accent } = React.useContext(Brand);
  if (!ch.no || !ch.count) return null;
  return (
    <div style={{ position: "absolute", right: 160, top: 70, height: 36, display: "flex", alignItems: "center", gap: 14 }}>
      <span style={{ fontFamily: MONO, fontWeight: 800, fontSize: 24, color: accent }}>{pad2(ch.no)}</span>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {Array.from({ length: ch.count }, (_, i) => (
          <span key={i} style={{ width: i + 1 === ch.no ? 30 : 12, height: 12, borderRadius: 6, background: i + 1 <= ch.no ? accent : LINE }} />
        ))}
      </div>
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
        const pale = acc.has(norm(w)) ? tint(A, 0.6) : PALE;
        // 23 Dec: the whole phrase shows pale from the cut (a ghost), each word goes solid on its spoken word
        const o = Math.max(interpolate(t, [0.1, 0.4], [0, GHOST], CLAMP), ramp(t, at[i], 0.18));
        const col = DARK && t < at[i] ? full : interpolateColors(t, [at[i], at[i] + 0.45], [pale, full]);
        return <span key={i} style={{ opacity: o, color: col }}>{w}{i < parts.length - 1 ? " " : ""}</span>;
      })}
    </div>
  );
};

/** White card, 3 px slate border, SOLID offset shadow in the tone colour. The reference's card. */
const Card: React.FC<{ tone?: string; depth?: number; style?: React.CSSProperties; children?: React.ReactNode }> = ({ tone, depth = SHADOW, style, children }) => {
  const A = useA();
  return <div style={{ background: PAPER, border: `3px solid ${SLATE}`, borderRadius: RADIUS, boxShadow: `${depth}px ${depth}px 0 0 ${tone || A}`, boxSizing: "border-box", ...style }}>{children}</div>;
};

/** Solid rounded-square icon tile with a white glyph. */
const Tile: React.FC<{ icon?: string; colour: string; size?: number; round?: boolean }> = ({ icon, colour, size = 44, round }) => (
  <span style={{ width: size, height: size, borderRadius: round ? size / 2 : size * 0.28, background: colour, display: "flex", alignItems: "center", justifyContent: "center", flex: "0 0 auto", boxShadow: `0 6px 14px ${colour}40` }}>
    <Icon name={icon || "box"} size={Math.round(size * 0.5)} color={onColour(colour)} stroke={2.2} />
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
            return <circle key={off} cx={x} cy={y} r={7} fill={A} stroke={BG} strokeWidth={3} />;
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
      {s.phrase ? <Phrase text={s.phrase} words={s.words} accent={s.phraseAccent} size={fitLabel(s.phrase, LABEL_LIMITS.phrase, 104)} /> : null}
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
  const times = cueTimesAnyOrder(s.words, flat, 0.5, 0.3); // F11: a set — a node said out of order lands on its word
  const at: number[][] = [];
  let k = 0;
  cols.forEach((col, ci) => { at[ci] = col.map(() => times[k++]); });
  const lastNode = Math.max(...times, 0.5);
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      {cols.map((_, ci) => (
        <Fade key={`l${ci}`} at={0.2} style={{ position: "absolute", left: colX[ci], top: labelY, width: W, textAlign: "center" }}>
          <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 22, letterSpacing: "0.14em", textTransform: "uppercase", color: LABEL }}>{s.colLabels?.[ci] || ""}</div>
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
  const cued = cueTimesAnyOrder(s.words, kids, 1.0, 1.1); // F11
  // F12: in a numbered chapter (spread mode) the panel ghosts from the cut and goes solid on its word or its first
  // row's word, whichever is first; null = today's Fade at 0.3 s. No row goes solid before its panel.
  const panelAt = leadAt(s.words, s.chapterNo, Math.min(heardAt(s.words, { text: s.panel || "" }) ?? Infinity, ...kids.map((k) => heardAt(s.words, k) ?? Infinity)));
  const times = cued.map((x) => (panelAt === null ? x : Math.max(x, panelAt)));
  const Panel = panelAt === null ? Fade : Ghost;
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
      <Panel at={panelAt ?? 0.3} style={{ position: "absolute", left: px, top: py }}>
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
                <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: fitLabel(k.text, LABEL_LIMITS.kid, kidFont), color: INK, minWidth: 420 }}>{k.text}</span>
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
      </Panel>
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
                <div style={{ height: 62, borderRadius: 12, background: pressed ? tint(A, -0.25) : A, color: onColour(A), display: "flex", alignItems: "center", justifyContent: "center", gap: 12, fontFamily: SANS, fontWeight: 800, fontSize: 21, boxShadow: pressed ? "none" : `5px 5px 0 0 ${INK}`, transform: pressed ? "translate(3px,3px)" : "none" }}>
                  {done ? <Icon name="check" size={20} color={onColour(A)} stroke={3} /> : null}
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
  const [tl, tr] = cueTimesAnyOrder(s.words, [s.left, s.right], 0.5, 1.2); // F11: either card may be named first
  // T1a step 2: each row on its own beat (CxB CORRECTIONS 6); without spread mode = the old fixed timer exactly
  const [rowsL, rowsR] = rowTimes(s.words, [{ at: tl, rows: s.left?.rows || [] }, { at: tr, rows: s.right?.rows || [] }]);
  // E24: two-row sides get more air per row; the pair centres under the headline
  const rows = Math.max(1, (s.left?.rows || []).length, (s.right?.rows || []).length);
  const pad = rows <= 2 ? 30 : 20;
  const cardH = Math.max(400, 150 + rows * (pad * 2 + 38));
  const top = centreTop(cardH, 290);
  const col = (x: number, side: any, at: number, fallback: string, rowAt: number[]) => {
    const colour = c(side?.colour || fallback);
    return (
      <Ghost at={at} style={{ position: "absolute", left: x, top, width: 760 }}>
        <Card tone={colour} style={{ padding: "30px 34px 22px", minHeight: cardH }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 18 }}>
            <Tile icon={side?.icon} colour={colour} size={72} />
            <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: fitLabel(side?.title || "", LABEL_LIMITS.label, 42), color: INK, letterSpacing: "-0.02em" }}>{side?.title || ""}</div>
            {side?.tag ? <span style={{ marginLeft: "auto" }}><Pill text={side.tag} colour={colour} /></span> : null}
          </div>
          {(side?.rows || []).map((r: string, i: number) => (
            <div key={i} style={{ opacity: ramp(t, rowAt[i]), display: "flex", alignItems: "center", gap: 16, padding: `${pad}px 0`, borderTop: `2px solid ${LINE}`, fontFamily: SANS, fontWeight: 600, fontSize: fitLabel(r, LABEL_LIMITS.row, 30), color: INK }}>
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
      {col(150, s.left, tl, "blue", rowsL)}
      {col(1010, s.right, tr, "violet", rowsR)}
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
                <div style={{ width: 340, fontFamily: SANS, fontWeight: 700, fontSize: fitLabel(b.label, LABEL_LIMITS.label, 30), color: INK }}>{b.label}</div>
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
  const times = cueTimesAnyOrder(s.words, items, 0.5, 0.3); // F11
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
                <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: fitLabel(it.text, LABEL_LIMITS.item, 40), lineHeight: 1.15, color: INK, letterSpacing: "-0.01em" }}>{it.text}</div>
              </Card>
            ) : (
              <Card tone={toneOf(colour)} depth={10} style={{ width: W, height: H, display: "flex", alignItems: "center", gap: 22, padding: "0 28px" }}>
                <Tile icon={it.icon} colour={colour} size={72} />
                <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: fitLabel(it.text, LABEL_LIMITS.item, 34), lineHeight: 1.15, color: INK, letterSpacing: "-0.01em" }}>{it.text}</div>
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
  // the journey starts ON THE CUT: the first card and the token are there while the hook's first line is said.
  // F12: in a numbered chapter (spread mode) the first card instead goes solid on its own spoken word.
  if (times.length) times[0] = leadAt(s.words, s.chapterNo, heardAt(s.words, steps[0]) ?? NaN) ?? Math.min(times[0], 0.5);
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
              <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: fitLabel(st.text, LABEL_LIMITS.step, stepFont), color: INK, lineHeight: 1.15 }}>{st.text}</div>
              {st.sub ? <div style={{ fontFamily: MONO, fontSize: fitLabel(st.sub, LABEL_LIMITS.sub, 22), color: MUTED }}>{st.sub}</div> : null}
            </Card>
            <div style={{ position: "absolute", right: -6, top: -14, opacity: done ? ramp(t, times[i] + 0.15, 0.25) : 0 }}>
              <span style={{ width: 40, height: 40, borderRadius: 20, background: GREEN, display: "flex", alignItems: "center", justifyContent: "center", border: `3px solid ${BG}` }}>
                <Icon name="check" size={20} color={WHITE} stroke={3} />
              </span>
            </div>
          </div>
        );
      })}
      {s.token ? (
        <div style={{ position: "absolute", left: tokenX, top: top - 92, transform: "translateX(-50%)", opacity: tokenO }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 26px", borderRadius: 999, background: A, color: onColour(A), fontFamily: DISPLAY, fontWeight: 800, fontSize: 26, whiteSpace: "nowrap", boxShadow: `0 10px 24px ${A}55` }}>
            <Icon name={s.token.icon || "zap"} size={24} color={onColour(A)} stroke={2.4} />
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
  // 23 Dec (owner: "black screens"): a ghost from the cut, solid on its word — never an empty page (CxB CORRECTIONS 6)
  const p = ghost(useT(), at);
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
  const times = cueTimesAnyOrder(s.words, layers, 0.5, 0.35); // F11: layers are often said bottom-up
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
          <Ghost key={i} at={times[i]} style={{ marginBottom: 24 }}>
            <Card tone={toneOf(c(L.colour))} depth={8} style={{ width: 500, height: 100, display: "flex", alignItems: "center", gap: 18, padding: "0 22px" }}>
              <Tile icon={L.icon || "layers"} colour={c(L.colour)} size={56} />
              <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: fitLabel(L.text, LABEL_LIMITS.layer, 30), color: INK }}>{L.text}</span>
            </Card>
          </Ghost>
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

// ------------------------------------------------------------------ money scenes (E26, E27)

type Pt = [number, number];
/** Point at u (0…1) on the quadratic curve p0 → ctrl → p1. */
const qAt = (p0: Pt, c1: Pt, p1: Pt, u: number): Pt => [
  (1 - u) * (1 - u) * p0[0] + 2 * (1 - u) * u * c1[0] + u * u * p1[0],
  (1 - u) * (1 - u) * p0[1] + 2 * (1 - u) * u * c1[1] + u * u * p1[1],
];
/** Where a line from a card's centre toward `to` leaves the card (half sizes hw×hh, plus a gap). */
const exitPoint = (c0: Pt, to: Pt, hw: number, hh: number, gap = 14): Pt => {
  const dx = to[0] - c0[0], dy = to[1] - c0[1];
  const k = Math.min(dx ? (hw + gap) / Math.abs(dx) : Infinity, dy ? (hh + gap) / Math.abs(dy) : Infinity);
  return [c0[0] + dx * k, c0[1] + dy * k];
};
/** "$20 a month" -> { pre: "$", n: 20, dp: 0, post: " a month" }; null when the text has no number. */
const parseAmount = (txt: string) => {
  const m = String(txt || "").match(/^(.*?)(\d[\d,]*(?:\.\d+)?)(.*)$/);
  if (!m) return null;
  return { pre: m[1], n: Number(m[2].replace(/,/g, "")), dp: (m[2].split(".")[1] || "").length, commas: m[2].includes(","), post: m[3] };
};
/** A money value that counts up from 0 once it appears; plain text when it holds no number. */
const Amount: React.FC<{ text: string; at: number; dur?: number }> = ({ text, at, dur = 0.8 }) => {
  const p = interpolate(useT(), [at, at + dur], [0, 1], { ...CLAMP, easing: Easing.out(Easing.quad) });
  const a = parseAmount(text);
  if (!a) return <>{text}</>;
  const v = a.n * p;
  const shown = a.commas ? v.toLocaleString("en-US", { minimumFractionDigits: a.dp, maximumFractionDigits: a.dp }) : v.toFixed(a.dp);
  return <>{a.pre}{shown}{a.post}</>;
};

/** E26: who pays whom. Nodes placed automatically (hub in the centre, or an oval); curved
 *  arrows with label pills; coins keep travelling along every arrow once it is drawn. */
const SWeb: React.FC<{ s: any }> = ({ s }) => {
  const t = useT();
  const A = useA();
  const nodes: Array<{ text: string; sub?: string; colour?: string; icon?: string; cue?: string }> = (s.nodes || []).slice(0, 6);
  const n = nodes.length;
  const ok = (v: any) => Number.isInteger(v) && v >= 0 && v < n;
  const edges: Array<{ from: number; to: number; label: string; cue?: string }> = (s.edges || []).filter((e: any) => e && ok(e.from) && ok(e.to) && e.from !== e.to).slice(0, 7);
  const deg = nodes.map((_, i) => edges.filter((e) => e.from === i || e.to === i).length);
  // E26: a hub only with 4+ nodes and ONE clear leader (a tie, or 3 nodes, would draw a flat row)
  const top = Math.max(0, ...deg);
  const lead = deg.findIndex((d) => d === top);
  const hub = n >= 4 && top >= 3 && top > edges.length / 2 && deg.filter((d) => d === top).length === 1 ? lead : -1;
  const CX = 960, CY = BODY_MID + 15;
  const ringIdx = nodes.map((_, i) => i).filter((i) => i !== hub);
  const rx = hub >= 0 ? 660 : 600, ry = 280;
  const pos: Pt[] = nodes.map(() => [CX, CY]);
  ringIdx.forEach((ni, k) => {
    // start on the left and go clockwise, so money reads left to right first
    const th = Math.PI + (k * 2 * Math.PI) / ringIdx.length;
    pos[ni] = [CX + rx * Math.cos(th), CY + ry * Math.sin(th)];
  });
  const size = (i: number) => (i === hub ? { w: 400, h: 150 } : { w: 330, h: 124 });
  const nodeT = cueTimesAnyOrder(s.words, nodes, 0.5, 0.35); // F11
  const edgeCue = cueTimes(s.words, edges.map((e) => ({ text: e.label, cue: e.cue })), 0.8, 0.3);
  const edgeAt = edgeTimes(s.words, nodeT, edges, edgeCue); // F18: spread mode draws an arrow on its own word
  const geo = edges.map((e) => {
    const c0 = pos[e.from], c1 = pos[e.to];
    const dx = c1[0] - c0[0], dy = c1[1] - c0[1], len = Math.hypot(dx, dy) || 1;
    // a two-way pair bends harder so its two arrows and labels sit clearly apart
    const bend = (edges.some((o) => o.from === e.to && o.to === e.from) ? 0.3 : 0.16) * len;
    // the bend is perpendicular to from→to, so a two-way pair bows to opposite sides
    const ctrl: Pt = [(c0[0] + c1[0]) / 2 - (dy / len) * bend, (c0[1] + c1[1]) / 2 + (dx / len) * bend];
    const s0 = size(e.from), s1 = size(e.to);
    const p0 = exitPoint(c0, ctrl, s0.w / 2 + SHADOW, s0.h / 2 + SHADOW);
    const p1 = exitPoint(c1, ctrl, s1.w / 2 + SHADOW, s1.h / 2 + SHADOW);
    return { p0, ctrl, p1, mid: qAt(p0, ctrl, p1, 0.5) };
  });
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0 }}>
        {edges.map((e, i) => {
          const g = geo[i];
          const p = interpolate(t, [edgeAt[i], edgeAt[i] + 0.5], [0, 1], CLAMP);
          if (p <= 0) return null;
          const col = toneOf(c(nodes[e.from].colour));
          const a = Math.atan2(g.p1[1] - g.ctrl[1], g.p1[0] - g.ctrl[0]), L = 20, Wd = 11;
          const [x2, y2] = g.p1;
          const head = `${x2},${y2} ${x2 - L * Math.cos(a) + Wd * Math.sin(a)},${y2 - L * Math.sin(a) - Wd * Math.cos(a)} ${x2 - L * Math.cos(a) - Wd * Math.sin(a)},${y2 - L * Math.sin(a) + Wd * Math.cos(a)}`;
          return (
            <g key={i}>
              <path d={`M ${g.p0[0]} ${g.p0[1]} Q ${g.ctrl[0]} ${g.ctrl[1]} ${g.p1[0]} ${g.p1[1]}`} fill="none" stroke={col} strokeWidth={5} strokeLinecap="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - p} />
              <polygon points={head} fill={col} opacity={interpolate(p, [0.8, 1], [0, 1], CLAMP)} />
              {p >= 1
                ? [0, 0.5].map((off) => {
                    // money on the move: coins keep travelling from payer to payee
                    const [x, y] = qAt(g.p0, g.ctrl, g.p1, ((((t - edgeAt[i] - 0.5) / 2.2 + off) % 1) + 1) % 1);
                    return (
                      <g key={off} transform={`translate(${x} ${y})`}>
                        <circle r={16} fill="#F59E0B" stroke={WHITE} strokeWidth={3} />
                        <text y={6} textAnchor="middle" fontFamily={DISPLAY} fontWeight={800} fontSize={18} fill={WHITE}>$</text>
                      </g>
                    );
                  })
                : null}
            </g>
          );
        })}
      </svg>
      {nodes.map((nd, i) => {
        const colour = c(nd.colour || "violet");
        const { w, h } = size(i);
        const big = i === hub;
        const font = Math.max(24, Math.min(big ? 40 : 32, Math.floor((w - (big ? 80 : 64) - 70) / (longestLine(nd.text) * 0.6))));
        return (
          <Ghost key={`n${i}`} at={nodeT[i]} style={{ position: "absolute", left: pos[i][0] - w / 2, top: pos[i][1] - h / 2 }}>
            <Card tone={toneOf(colour)} style={{ width: w, height: h, display: "flex", alignItems: "center", gap: 18, padding: "0 22px" }}>
              <Tile icon={nd.icon} colour={colour} size={big ? 80 : 64} round />
              <div>
                <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: font, lineHeight: 1.1, color: INK }}>{nd.text}</div>
                {nd.sub ? <div style={{ fontFamily: MONO, fontSize: fitLabel(nd.sub, LABEL_LIMITS.sub, 20), color: MUTED, marginTop: 6 }}>{nd.sub}</div> : null}
              </div>
            </Card>
          </Ghost>
        );
      })}
      {/* labels last: a card never covers what moves */}
      {edges.map((e, i) => (
        <div key={`l${i}`} style={{ position: "absolute", left: geo[i].mid[0], top: geo[i].mid[1], transform: "translate(-50%,-50%)", opacity: ramp(t, edgeAt[i] + 0.3, 0.3) }}>
          <span style={{ display: "inline-block", padding: "8px 18px", borderRadius: 999, background: toneOf(c(nodes[e.from].colour)), color: WHITE, fontFamily: MONO, fontWeight: 700, fontSize: fitLabel(e.label, LABEL_LIMITS.edge, 22), whiteSpace: "nowrap", boxShadow: "0 6px 14px rgba(15,23,42,0.18)" }}>{e.label}</span>
        </div>
      ))}
    </>
  );
};

/** E27: what one thing costs, line by line, on a paper receipt. Lines print on their words, the
 *  total counts up after them, and an optional payer card sits to the right with an arrow. */
const SReceipt: React.FC<{ s: any }> = ({ s }) => {
  const t = useT();
  const A = useA();
  const lines: Array<{ label: string; value: string; cue?: string }> = (s.lines || []).slice(0, 6);
  const n = lines.length;
  const total = s.total && s.total.value ? s.total : null;
  const payer = s.payer && s.payer.text ? s.payer : null;
  // 5–6 lines use a tighter receipt so its torn edge stays inside the frame (E24)
  const dense = n >= 5;
  const lineH = dense ? 58 : 80, headH = dense ? 128 : 150, totalH = total ? (dense ? 112 : 130) : 0, zig = 22;
  const RW = 780, RH = 44 + headH + n * lineH + totalH + 40 + zig;
  const top = centreTop(RH, 280);
  const left = payer ? 220 : Math.round((1920 - RW) / 2);
  const cueList = [...lines.map((l) => ({ text: l.label, cue: l.cue })), ...(total ? [{ text: `${total.label} ${total.value}`, cue: total.cue }] : []), ...(payer ? [{ text: payer.text, cue: payer.cue }] : [])];
  const times = cueTimes(s.words, cueList, 0.7, 0.55);
  const lineAt = times.slice(0, n);
  const totalAt = total ? Math.max(times[n], lineAt[n - 1] + 0.6) : 0;
  const payerAt = payer ? Math.max(times[times.length - 1], (total ? totalAt : lineAt[n - 1]) + 0.6) : 0;
  // paper: rounded top, torn (zig-zag) bottom
  const tooth = 30;
  const zz: string[] = [];
  for (let x = RW, k = 0; x > 0; x -= tooth / 2, k++) zz.push(`L ${Math.max(0, x - tooth / 2)} ${k % 2 ? RH - zig : RH}`);
  const paper = `M 18 0 H ${RW - 18} Q ${RW} 0 ${RW} 18 V ${RH - zig} ${zz.join(" ")} L 0 ${RH - zig} V 18 Q 0 0 18 0 Z`;
  const rowY = top + 44 + headH + n * lineH + 40 + totalH / 2 - 20;
  const payerY = total ? rowY : top + RH / 2;
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      <Fade at={0.15} style={{ position: "absolute", left, top, width: RW, height: RH }}>
        <svg width={RW + SHADOW + 4} height={RH + SHADOW + 4} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
          {/* the solid shadow stops above the tear, so the torn edge hangs free */}
          <rect x={SHADOW} y={SHADOW} width={RW} height={RH - zig - SHADOW} rx={18} fill={A} />
          <path d={paper} fill={PAPER} stroke={SLATE} strokeWidth={3} strokeLinejoin="round" />
        </svg>
        <div style={{ position: "absolute", left: 52, right: 52, top: 44 }}>
          <div style={{ height: headH - 30, textAlign: "center" }}>
            <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, color: INK, letterSpacing: "-0.01em" }}>{s.title}</div>
            <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 20, color: MUTED, letterSpacing: "0.3em", marginTop: 10 }}>RECEIPT</div>
          </div>
          <div style={{ borderTop: `3px dashed ${SLATE}`, marginBottom: 10 }} />
          {lines.map((l, i) => (
            <div key={i} style={{ opacity: ghost(t, lineAt[i]), height: lineH, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24 }}>
              <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: n >= 5 ? 28 : 32, color: INK }}>{l.label}</span>
              <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: n >= 5 ? 28 : 32, color: INK, whiteSpace: "nowrap" }}><Amount text={l.value} at={lineAt[i]} /></span>
            </div>
          ))}
          {total ? (
            <div style={{ opacity: ramp(t, totalAt, 0.3) }}>
              <div style={{ borderTop: `3px dashed ${SLATE}`, margin: "14px 0 0" }} />
              <div style={{ height: totalH - 20, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24 }}>
                <span style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 40, color: INK }}>{total.label}</span>
                <span style={{ fontFamily: MONO, fontWeight: 800, fontSize: 50, color: A, whiteSpace: "nowrap" }}><Amount text={total.value} at={totalAt} dur={1.1} /></span>
              </div>
            </div>
          ) : null}
        </div>
      </Fade>
      {payer ? (
        <>
          <Arrow pts={[[left + RW + SHADOW + 18, payerY], [left + RW + 150, payerY]]} at={payerAt} flow />
          <Ghost at={payerAt} style={{ position: "absolute", left: left + RW + 170, top: payerY - 110 }}>
            <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 22, color: MUTED, letterSpacing: "0.2em", marginBottom: 14 }}>PAID BY</div>
            <Card tone={toneOf(c(payer.colour || "violet"))} style={{ width: 560, height: 140, display: "flex", alignItems: "center", gap: 22, padding: "0 28px" }}>
              <Tile icon={payer.icon || "bank"} colour={c(payer.colour || "violet")} size={80} />
              <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 38, color: INK }}>{payer.text}</span>
            </Card>
          </Ghost>
        </>
      ) : null}
    </>
  );
};

// ------------------------------------------------------------------ number and quote scenes (E29, E30)

/** E29: a share. A big number counts up on its spoken word while that many dots of the grid fill
 *  one by one; every dot is a faint outline from the cut. Colour changes only — nothing scales. */
const SDots: React.FC<{ s: any }> = ({ s }) => {
  const t = useT();
  const A = useA();
  const of = Math.max(4, Math.min(100, Math.round(Number(s.of) || 100)));
  const count = Math.max(0, Math.min(of, Math.round(Number(s.count) || 0)));
  const fill = s.colour ? c(s.colour) : A;
  // E29/E24: 10 dots or fewer sit in two rows of big dots (4 = a 2×2 square), never a thin line
  const cols = of <= 10 ? Math.ceil(of / 2) : 10, rows = Math.ceil(of / cols);
  const cell = Math.min(760 / cols, 600 / rows, 240);
  const dot = Math.round(cell * 0.74);
  const gridW = cols * cell, gridH = rows * cell;
  const blockH = Math.max(gridH, 420);
  const top = centreTop(blockH);
  // the dots fill on the spoken number (else shortly after the cut)
  const heard = spokenPieces(s.words).find((w) => w.k === norm(String(count)));
  const at = heard ? heard.t : 1.0;
  const fillDur = Math.min(1.6, 0.4 + count * 0.012);
  const value = String(s.value || `${count} in ${of}`);
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      <div style={{ position: "absolute", left: M, top, width: 820, height: blockH, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <Fade at={Math.max(0.2, at - 0.1)}>
          <div style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: value.length <= 5 ? 210 : 150, lineHeight: 1, color: fill, letterSpacing: "-0.03em", whiteSpace: "nowrap" }}>
            <Amount text={value} at={at} dur={fillDur} />
          </div>
        </Fade>
        <Fade at={at + 0.3} style={{ marginTop: 28 }}>
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 46, lineHeight: 1.15, color: INK, maxWidth: 800 }}>{s.label}</div>
        </Fade>
        {s.source ? (
          <Fade at={at + fillDur + 0.5} style={{ marginTop: 22 }}>
            <div style={{ fontFamily: MONO, fontSize: 22, color: MUTED }}>source: {s.source}</div>
          </Fade>
        ) : null}
      </div>
      <div style={{ position: "absolute", left: 1000 + (800 - gridW) / 2, top: top + (blockH - gridH) / 2, width: gridW, height: gridH, display: "grid", gridTemplateColumns: `repeat(${cols}, ${cell}px)`, gridAutoRows: `${cell}px` }}>
        {Array.from({ length: of }, (_, i) => {
          const on = i < count;
          const dAt = at + (count > 1 ? (i / (count - 1)) * fillDur : 0);
          const col = on ? interpolateColors(t, [dAt, dAt + 0.22], [LINE, fill]) : LINE;
          return (
            <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "center", opacity: interpolate(t, [0.1, 0.4], [0.35, 1], CLAMP) }}>
              <span style={{ width: dot, height: dot, borderRadius: dot / 2, background: col }} />
            </div>
          );
        })}
      </div>
    </>
  );
};

/** E30: a person's exact words. The card is an outline from the cut; the quote's words appear
 *  on the voice, pale then ink (accent words in the accent). Initials stand in for a photo. */
const SQuote: React.FC<{ s: any }> = ({ s }) => {
  const t = useT();
  const A = useA();
  const parts = String(s.quote || "").split(/\s+/).filter(Boolean);
  const acc = new Set((Array.isArray(s.accentWords) ? s.accentWords : []).map((w: string) => norm(w)));
  const at = cueTimes(s.words, parts.map((w) => ({ text: w, cue: w })), 0.6, 0.28);
  const last = at[at.length - 1] || 1;
  const len = String(s.quote || "").length;
  const fs = len <= 60 ? 60 : len <= 100 ? 52 : 46;
  const CW = 1560, textW = CW - 2 * 56 - 200 - 56;
  const lines = Math.max(1, Math.ceil((len * fs * 0.56) / textW));
  const cardH = Math.max(400, 56 + 64 + 24 + lines * fs * 1.25 + (s.source ? 64 : 0) + 56);
  const top = centreTop(cardH);
  const initials = String(s.who || "").split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      <Ghost at={0.3} style={{ position: "absolute", left: (1920 - CW) / 2, top }}>
        <Card style={{ width: CW, minHeight: cardH, display: "flex", alignItems: "center", gap: 56, padding: "56px 56px" }}>
          <div style={{ flex: "0 0 auto", width: 200, height: 200, borderRadius: 100, background: LINE, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: DISPLAY, fontWeight: 800, fontSize: 72, color: MUTED }}>{initials}</div>
          <div style={{ flex: 1 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 24 }}>
              {s.year ? <span style={{ padding: "8px 18px", borderRadius: 999, background: A, color: onColour(A), fontFamily: MONO, fontWeight: 700, fontSize: 24 }}>{s.year}</span> : null}
              <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 34, color: INK }}>{s.who}</span>
              {s.role ? <span style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 30, color: MUTED }}>{s.role}</span> : null}
            </div>
            <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: fs, lineHeight: 1.25, letterSpacing: "-0.01em" }}>
              {parts.map((w, i) => {
                const full = acc.has(norm(w)) ? A : INK;
                const pale = acc.has(norm(w)) ? tint(A, 0.6) : PALE;
                return (
                  <span key={i} style={{ opacity: ramp(t, at[i], 0.18), color: interpolateColors(t, [at[i], at[i] + 0.4], [pale, full]) }}>
                    {i === 0 ? "“" : ""}{w}{i === parts.length - 1 ? "”" : " "}
                  </span>
                );
              })}
            </div>
            {s.source ? (
              <Fade at={last + 0.5} style={{ marginTop: 26 }}>
                <div style={{ fontFamily: MONO, fontSize: 22, color: MUTED }}>{s.source}</div>
              </Fade>
            ) : null}
          </div>
        </Card>
      </Ghost>
    </>
  );
};

/** E33: dated events on a line. Dots and labels (alternating above and below, on stems) appear on
 *  their spoken dates; an accent line fills along the base line up to the newest dot. */
const STimeline: React.FC<{ s: any }> = ({ s }) => {
  const t = useT();
  const A = useA();
  const ev: Array<{ date: string; text: string; cue?: string }> = (s.events || []).slice(0, 6);
  const n = Math.max(1, ev.length);
  // E24: few events get longer stems, so a 3-event timeline still fills the frame
  const x0 = 260, x1 = 1660, y = BODY_MID + 15, stem = n <= 4 ? 100 : 70, R = 22;
  const xs = ev.map((_, i) => (n > 1 ? x0 + (i * (x1 - x0)) / (n - 1) : 960));
  const times = cueTimes(s.words, ev.map((e) => ({ text: `${e.date} ${e.text}`, cue: e.cue })), 0.6, 0.6);
  const keyT = [Math.max(0, (times[0] || 0.6) - 0.35), ...times];
  const keyX = [160, ...xs];
  const fillX = interpolate(t, keyT, keyX, { ...CLAMP, easing: Easing.inOut(Easing.cubic) });
  const labelW = Math.min(460, n > 1 ? (2 * (x1 - x0)) / (n - 1) - 40 : 600);
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0 }}>
        <line x1={160} y1={y} x2={1760} y2={y} stroke={LINE} strokeWidth={10} strokeLinecap="round" />
        <line x1={160} y1={y} x2={fillX} y2={y} stroke={A} strokeWidth={10} strokeLinecap="round" />
        {ev.map((_, i) => {
          const above = i % 2 === 0;
          return <line key={`s${i}`} x1={xs[i]} y1={above ? y - R : y + R} x2={xs[i]} y2={above ? y - R - stem : y + R + stem} stroke={A} strokeWidth={4} opacity={ghost(t, times[i])} />;
        })}
        {ev.map((_, i) => {
          const on = t >= times[i];
          return <circle key={`d${i}`} cx={xs[i]} cy={y} r={R} fill={PAPER} stroke={on ? A : SLATE} strokeWidth={10} opacity={interpolate(t, [0.1, 0.4], [0.35, 1], CLAMP)} />;
        })}
      </svg>
      {ev.map((e, i) => {
        const above = i % 2 === 0;
        const left = Math.max(M, Math.min(1920 - M - labelW, xs[i] - labelW / 2));
        const pos = above ? { bottom: 1080 - (y - R - stem - 10) } : { top: y + R + stem + 10 };
        return (
          <Ghost key={`l${i}`} at={times[i]} style={{ position: "absolute", left, width: labelW, textAlign: "center", ...pos }}>
            <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 30, color: A }}>{e.date}</div>
            <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 36, lineHeight: 1.15, color: INK, marginTop: 6 }}>{e.text}</div>
          </Ghost>
        );
      })}
    </>
  );
};

// ------------------------------------------------------------------ money split and news page (E35, E36)

/** E35: where an amount goes. A total bar on the left; ribbons grow to one bar per part on its
 *  spoken word. Ribbon widths come from each part's OWN stated value, never from the plan. */
const SSplit: React.FC<{ s: any }> = ({ s }) => {
  const t = useT();
  const A = useA();
  const parts: Array<{ label: string; value: string; colour?: string; cue?: string }> = (s.parts || []).slice(0, 5);
  const n = Math.max(1, parts.length);
  const nums = parts.map((p) => parseAmount(p.value)?.n);
  const weights = nums.every((v) => typeof v === "number" && v > 0) ? (nums as number[]) : parts.map(() => 1);
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const H = 560, top = centreTop(H, 300);
  const lx = 420, lw = 64, rx = 1080, rw = 44, gap = 26, minH = 36;
  let acc = top;
  const L = weights.map((w) => { const h = (H * w) / sum; const r = [acc, acc + h]; acc += h; return r; });
  const avail = H - gap * (n - 1) - minH * n;
  let acc2 = top;
  const RR = weights.map((w) => { const h = minH + (avail * w) / sum; const r = [acc2, acc2 + h]; acc2 += h + gap; return r; });
  const times = cueTimes(s.words, parts.map((p) => ({ text: p.label, cue: p.cue })), 0.8, 0.7);
  const totalVal = String(s.total?.value || "");
  const tFont = Math.min(80, Math.floor(280 / (Math.max(2, totalVal.length) * 0.62)));
  const id = `split${norm(String(s.headline || "")).slice(0, 12)}`;
  const x0 = lx + lw, mx = (x0 + rx) / 2;
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      <Fade at={0.15} style={{ position: "absolute", left: M, top: top + H / 2 - 70, width: lx - M - 24, textAlign: "right" }}>
        <div style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: tFont, lineHeight: 1, color: A, whiteSpace: "nowrap" }}>{totalVal}</div>
        {s.total?.label ? <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 26, color: MUTED, marginTop: 10 }}>{s.total.label}</div> : null}
      </Fade>
      <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0 }}>
        <defs>
          {parts.map((_, i) => (
            <clipPath key={i} id={`${id}-${i}`}>
              <rect x={x0} y={0} width={interpolate(t, [times[i], times[i] + 0.7], [0, rx - x0], { ...CLAMP, easing: Easing.out(Easing.cubic) })} height={1080} />
            </clipPath>
          ))}
        </defs>
        <rect x={lx} y={top} width={lw} height={H} rx={12} fill={A} opacity={interpolate(t, [0.1, 0.4], [0.3, 1], CLAMP)} />
        {parts.map((p, i) => {
          const col = c(p.colour || "violet");
          const [a0, a1] = L[i], [b0, b1] = RR[i];
          const d = `M ${x0} ${a0} C ${mx} ${a0} ${mx} ${b0} ${rx} ${b0} L ${rx} ${b1} C ${mx} ${b1} ${mx} ${a1} ${x0} ${a1} Z`;
          return (
            <g key={i}>
              {/* faint outline from the cut (E23), then the ribbon grows on its word */}
              <path d={d} fill={col} opacity={0.06} />
              <path d={d} fill={col} opacity={0.28} clipPath={`url(#${id}-${i})`} />
              <rect x={rx} y={b0} width={rw} height={b1 - b0} rx={8} fill={col} opacity={ghost(t, times[i] + 0.5)} />
            </g>
          );
        })}
      </svg>
      {parts.map((p, i) => {
        const [b0, b1] = RR[i];
        return (
          <Ghost key={`l${i}`} at={times[i] + 0.5} style={{ position: "absolute", left: rx + rw + 28, top: (b0 + b1) / 2 - 22, display: "flex", alignItems: "baseline", gap: 18, whiteSpace: "nowrap" }}>
            <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 34, color: INK }}>{p.label}</span>
            <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 30, color: c(p.colour || "violet") }}><Amount text={p.value} at={times[i] + 0.5} /></span>
          </Ghost>
        );
      })}
    </>
  );
};

/** E36: a reported sentence on a plain, redrawn news page. The address bar only ever says
 *  "news article" — never a domain, an outlet name, colours or logo. A highlighter sweeps the
 *  sentence word by word on the voice; the source line attributes it. */
const SNews: React.FC<{ s: any }> = ({ s }) => {
  const t = useT();
  const A = useA();
  const points: Array<{ text: string; colour?: string; icon?: string }> = (Array.isArray(s.points) ? s.points : []).slice(0, 2);
  const W = points.length ? 1000 : 1400;
  const left = points.length ? M : (1920 - W) / 2;
  const words = String(s.sentence || "").split(/\s+/).filter(Boolean);
  const at = cueTimes(s.words, words.map((w) => ({ text: w, cue: w })), 1.0, 0.22);
  const hlStart = at[0] || 1, hlEnd = (at[at.length - 1] || 1) + 0.3;
  const titleH = s.title ? (String(s.title).length * 24 > W - 88 ? 112 : 58) + 22 : 0;
  // the window fits its content (no blank page bottom), never under 420 px so it still fills the frame (E24)
  const sentLines = Math.max(1, Math.ceil((words.join(" ").length * 34 * 0.55) / (W - 88)));
  const H = Math.max(420, 66 + 40 + titleH + 78 + sentLines * 51 + 22 + 78 + 30 + 36);
  const top = centreTop(H);
  const sentY = top + 64 + 44 + titleH + 64;
  const curX = interpolate(t, [hlStart - 0.6, hlStart, hlEnd], [left + W - 140, left + 70, left + Math.min(W - 160, 70 + words.join(" ").length * 18)], { ...CLAMP, easing: Easing.inOut(Easing.cubic) });
  const bar = (w: string, k: string) => <div key={k} style={{ height: 16, width: w, borderRadius: 8, background: LINE, marginBottom: 14 }} />;
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      <Ghost at={0.3} style={{ position: "absolute", left, top, width: W }}>
        <Card style={{ width: W, minHeight: H, overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "16px 20px", borderBottom: `2px solid ${LINE}`, background: SOFT }}>
            {["#FF5F57", "#FEBC2E", "#28C840"].map((col) => <span key={col} style={{ width: 14, height: 14, borderRadius: 7, background: col }} />)}
            <div style={{ marginLeft: 18, height: 34, padding: "0 18px", borderRadius: 999, border: `2px solid ${LINE}`, background: PAPER, display: "flex", alignItems: "center", gap: 10, fontFamily: MONO, fontSize: 18, color: MUTED }}>
              <Icon name="browser" size={16} color={MUTED} />
              news article
            </div>
          </div>
          <div style={{ padding: "40px 44px 36px" }}>
            {s.title ? <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 44, lineHeight: 1.15, color: INK, marginBottom: 22, opacity: ramp(t, 0.5, 0.4) }}>{s.title}</div> : null}
            {bar("94%", "a")}{bar("82%", "b")}
            <div style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 34, lineHeight: 1.5, color: INK, margin: "18px 0 22px" }}>
              {words.map((w, i) => {
                const h = ramp(t, at[i], 0.2);
                return (
                  <span key={i} style={{ backgroundImage: `linear-gradient(transparent 52%, rgba(253,230,138,${h}) 52%)` }}>{w}{i < words.length - 1 ? " " : ""}</span>
                );
              })}
            </div>
            {bar("90%", "c")}{bar("64%", "d")}
            <div style={{ fontFamily: MONO, fontSize: 22, color: MUTED, marginTop: 18, opacity: ramp(t, hlEnd + 0.3, 0.3) }}>Source: {s.source}</div>
          </div>
        </Card>
      </Ghost>
      {/* the cursor arrives as the highlight starts and follows it along the line */}
      <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0, opacity: ramp(t, hlStart - 0.6, 0.3) }}>
        <path transform={`translate(${curX} ${sentY + 30})`} d="M0 0 L0 40 L11 29 L19 47 L27 43 L19 26 L35 26 Z" fill={INK} stroke={PAPER} strokeWidth={3} strokeLinejoin="round" />
      </svg>
      {points.map((p, i) => {
        const pAt = hlEnd + 0.6 + i * 0.5;
        const ph = 140, py = top + H / 2 - (points.length * ph + (points.length - 1) * 40) / 2 + i * (ph + 40);
        return (
          <Ghost key={i} at={pAt} style={{ position: "absolute", left: left + W + 70, top: py }}>
            <Card tone={toneOf(c(p.colour || "violet"))} style={{ width: 1920 - M - SHADOW - (left + W + 70), height: ph, display: "flex", alignItems: "center", gap: 20, padding: "0 26px" }}>
              <Tile icon={p.icon} colour={c(p.colour || "violet")} size={68} round />
              <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 34, lineHeight: 1.15, color: INK }}>{p.text}</span>
            </Card>
          </Ghost>
        );
      })}
    </>
  );
};

/** E38: usage adding up. Rows land (no typewriter) in a dark terminal-style window on their
 *  spoken words; a white meter card counts up to the STATED total while its bar fills. */
const SMeter: React.FC<{ s: any }> = ({ s }) => {
  const t = useT();
  const A = useA();
  const rows: Array<{ label: string; value: string; cue?: string }> = (s.rows || []).slice(0, 6);
  const n = Math.max(1, rows.length);
  const colour = s.colour ? c(s.colour) : GREEN;
  const onDark = tint(colour, 0.35); // the same hue, light enough to read on the dark window
  const times = cueTimes(s.words, rows.map((r) => ({ text: r.label, cue: r.cue })), 0.8, 0.6);
  const first = times[0] || 0.8, last = times[times.length - 1] || 1.5;
  const rowH = n >= 5 ? 62 : 74;
  const WW = 1060, WH = Math.max(440, 72 + 36 + (n + 1) * rowH + 36);
  const top = centreTop(WH);
  const left = M;
  const cx = left + WW + 70, CW = 1920 - M - SHADOW - cx, CH = 360, cy = top + (WH - CH) / 2;
  const dur = Math.max(0.8, last - first + 0.6);
  const fill = interpolate(t, [first, first + dur], [0, 1], { ...CLAMP, easing: Easing.out(Easing.quad) });
  // the cursor waits on the next empty line, hidden while a row is fading in (0.25 s), so it
  // never sits on top of a row or below an empty one
  const shown = times.filter((x) => t >= x).length;
  const fading = times.some((x) => t >= x && t < x + 0.25);
  return (
    <>
      <Headline text={s.headline} accent={s.accent} />
      <Ghost at={0.3} style={{ position: "absolute", left, top, width: WW, height: WH }}>
        <div style={{ width: WW, height: WH, background: TERM, borderRadius: 18, boxShadow: `${SHADOW}px ${SHADOW}px 0 0 ${A}`, overflow: "hidden", boxSizing: "border-box" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, height: 72, padding: "0 26px", borderBottom: "2px solid #1E293B" }}>
            {["#FF5F57", "#FEBC2E", "#28C840"].map((col) => <span key={col} style={{ width: 14, height: 14, borderRadius: 7, background: col }} />)}
            <span style={{ marginLeft: 16, fontFamily: MONO, fontSize: 22, color: "#94A3B8" }}>{s.title}</span>
          </div>
          <div style={{ padding: "18px 34px" }}>
            {rows.map((r, i) => (
              <div key={i} style={{ height: rowH, display: "flex", alignItems: "center", gap: 18, fontFamily: MONO, fontSize: 30, opacity: ramp(t, times[i], 0.25) }}>
                <span style={{ color: onDark, fontWeight: 700 }}>›</span>
                <span style={{ color: "#E2E8F0", flex: 1 }}>{r.label}</span>
                <span style={{ color: onDark, fontWeight: 700, whiteSpace: "nowrap" }}><Amount text={r.value} at={times[i]} dur={0.5} /></span>
              </div>
            ))}
            {/* the cursor waits on the next line */}
            <div style={{ height: rowH, display: "flex", alignItems: "center", gap: 18, fontFamily: MONO, fontSize: 30, position: "relative", top: (shown - n) * rowH }}>
              <span style={{ color: onDark, fontWeight: 700 }}>›</span>
              <span style={{ width: 16, height: 32, background: "#E2E8F0", opacity: fading ? 0 : Math.floor(t * 2) % 2 ? 0.9 : 0.15 }} />
            </div>
          </div>
        </div>
      </Ghost>
      <Ghost at={0.3} style={{ position: "absolute", left: cx, top: cy }}>
        <Card tone={toneOf(colour)} style={{ width: CW, height: CH, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 40px" }}>
          <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 22, color: MUTED, letterSpacing: "0.14em", textTransform: "uppercase" }}>{s.meter?.label}</div>
          <div style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: String(s.meter?.value || "").length > 7 ? 76 : 96, lineHeight: 1.1, color: colour, margin: "14px 0 24px", whiteSpace: "nowrap" }}>
            <Amount text={String(s.meter?.value || "")} at={first} dur={dur} />
          </div>
          <div style={{ height: 18, borderRadius: 9, background: LINE, overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${fill * 100}%`, background: colour, borderRadius: 9 }} />
          </div>
        </Card>
      </Ghost>
    </>
  );
};

/** The three GSAP scenes (spec 2026-12-25-gsap-motion-scenes.md): the deck's still headline over a body that gets this
 *  page's palette. Planned only for a template with doc_presentation.motion_scenes: true. */
const motionScene = (Body: React.FC<{ s: any; skin: Skin }>): React.FC<{ s: any }> => ({ s }) => {
  const accent = useA();
  return (
    <>
      <Body s={s} skin={{ BG, PAPER, INK, SLATE, LINE, LABEL, GHOST, DISPLAY, MONO, RADIUS, accent, c, toneOf, icons: ICONS }} />
      <Headline text={s.headline} accent={s.accent} />
    </>
  );
};

const RENDERERS: Record<string, React.FC<any>> = {
  title: STitle, map: SMap, tree: STree, mockup: SMockup,
  compare: SCompare, bars: SBars, recap: SRecap, three: SThree, stack: SStack, end: SEnd, flow: SFlow,
  web: SWeb, receipt: SReceipt, dots: SDots, quote: SQuote, timeline: STimeline, split: SSplit, news: SNews,
  meter: SMeter,
  fanout: motionScene(FanoutBody), bypass: motionScene(BypassBody), trend: motionScene(TrendBody),
};

/** The channel's own mark, top right — the only chrome in the frame: its badge (initials) on its
 *  accent. Never the reference channel's logo. No badge = a plain square glyph. */
const Mark: React.FC = () => {
  const { accent, badge } = React.useContext(Brand);
  return (
    <div style={{ position: "absolute", right: 76, top: 58 }}>
      <div style={{ width: 60, height: 60, borderRadius: 16, background: accent, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {badge
          ? <span style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: String(badge).length > 2 ? 19 : 24, color: onColour(accent), letterSpacing: "-0.01em" }}>{String(badge).slice(0, 3)}</span>
          : <div style={{ width: 22, height: 22, borderRadius: 6, border: `3px solid ${onColour(accent)}` }} />}
      </div>
    </div>
  );
};

export const CxbDeck: React.FC<any> = (props) => {
  loadFonts(paletteFor(props?.theme?.mode).serif);
  const { fps } = useVideoConfig();
  const u = (s: number) => Math.round(s * fps);
  const scenes: any[] = props?.scenes || [];
  const starts: number[] = props?.starts || [];
  const durs: number[] = props?.durs || [];
  const audio: Array<string | null> = props?.audio || [];
  // the doc lane (style 'editorial') voices LINES across the whole episode: several per scene
  const lines: Array<{ startMs: number; ms?: number; audio: string | null }> | null = Array.isArray(props?.lines) ? props.lines : null;
  const theme = props?.theme || {};
  applyPalette(theme.mode); // E47: light (default) or dark surfaces
  const brand = { accent: /^#[0-9a-fA-F]{6}$/.test(String(theme.accent || "")) ? theme.accent : VIOLET, badge: theme.badge || "", label: theme.label || "" };
  return (
    <Brand.Provider value={brand}>
    <AbsoluteFill style={{ background: BG }}>
      {scenes.map((s, i) => {
        const R = RENDERERS[s.t] || STitle;
        return (
          <Sequence key={`s${i}`} from={u(starts[i] || 0)} durationInFrames={u(durs[i] || 4)}>
            <SceneCh.Provider value={{ no: Number(s.chapterNo) || 0, start: !!s.chapterStart, count: Number(props?.chapterCount) || 0 }}>
              {/* T1a: scene_pacing "sentence" — unheard elements keep building until the speech ends (cue-times.mjs) */}
              <R s={s.spreadUntil ? { ...s, words: withSpread(s.words, s.spreadUntil) } : s} />
              <Mark />
              <ChapterProgress />
            </SceneCh.Provider>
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
