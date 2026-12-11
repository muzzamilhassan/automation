import React, { useEffect } from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, continueRender, delayRender, Easing } from "remotion";

// ============ CXB DECK — white editorial explainer ============
// Reverse-engineered from Cloud X Berry's "System Design Architecture Patterns" (2 h course).
// The rules that matter, all measured from the reference:
//   · paper is WHITE (#FFFFFF), 60-90% of the frame stays empty
//   · one violet accent (#7C3AED) for kickers, underlines and the headline's final clause
//   · motion is FADE ONLY — nothing slides, scales, bounces or zooms
//   · headline words arrive one at a time, every 0.4-0.6 s, over a ~0.3 s fade
//   · diagrams build nodes -> connectors -> labels -> legend
//   · scene changes are hard cuts on white
//
// Props: { scenes, starts, durs, audio }  (starts/durs in SECONDS)
// Scene types: title | map | tree | mockup | compare | bars | recap | end

const PAPER = "#FFFFFF";
const INK = "#0F172A";
const VIOLET = "#7C3AED";
const BLUE = "#2563EB";
const GREEN = "#16A34A";
const ORANGE = "#EA580C";
const FUCHSIA = "#C026D3";
const RED = "#EF4444";
const LINE = "#E5E7EB";
const MUTED = "#64748B";
const SOFT = "#F8FAFC";

const SANS = "Inter, Arial, sans-serif";
const M = 96;               // safe margin
const HEAD = 88;            // headline size
const WORD_STEP = 0.45;     // seconds between headline words
const FADE = 0.3;           // seconds per fade

const COLOURS: Record<string, string> = { violet: VIOLET, blue: BLUE, green: GREEN, orange: ORANGE, fuchsia: FUCHSIA, red: RED, ink: INK, muted: MUTED };
const c = (name?: string) => COLOURS[name || "ink"] || INK;

const loadFonts = () => {
  useEffect(() => {
    const h = delayRender("cxb fonts");
    Promise.all(
      [600, 800, 900].map(
        (w) => new Promise<void>((res) => {
          const f = new FontFace("Inter", `url(${staticFile(`fonts/inter-${w}.ttf`)})`, { weight: String(w) });
          f.load().then((l) => { document.fonts.add(l); res(); }).catch(() => res());
        })
      )
    ).then(() => continueRender(h)).catch(() => continueRender(h));
  }, []);
};

/** Pure opacity fade, the only entrance this style uses. */
const Fade: React.FC<{ at: number; dur?: number; children: React.ReactNode; style?: React.CSSProperties; from?: number }> = ({ at, dur = FADE, children, style, from }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const start = from ?? at;
  const p = interpolate(f / fps, [start, start + dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.quad) });
  return <div style={{ opacity: p, ...style }}>{children}</div>;
};

const Kicker: React.FC<{ text: string; colour?: string; at?: number }> = ({ text, colour = VIOLET, at = 0.05 }) => (
  <Fade at={at}>
    <div style={{ position: "absolute", left: M, top: 64, fontFamily: SANS, fontWeight: 700, fontSize: 18, letterSpacing: "0.18em", textTransform: "uppercase", color: colour }}>{text}</div>
  </Fade>
);

/** Headline assembled word by word; words from `accentFrom` on are violet.
 *  The size is capped so the line never wraps, and the underline sits in normal flow
 *  (below the block) so it can never collide with a second line. */
const Headline: React.FC<{ text: string; accentFrom?: number; top?: number; size?: number; at?: number; underline?: boolean; sub?: string }> = ({ text, accentFrom, top = 108, size = HEAD, at = 0.35, underline = true, sub }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = f / fps;
  const words = String(text).split(" ");
  const firstEnd = words.findIndex((w) => /[,.;:]$/.test(w));
  const accentIdx = accentFrom ?? (firstEnd >= 0 ? firstEnd + 1 : -1);
  // 1728 px of usable width; Inter 800 advances at roughly 0.56 em
  const fit = Math.min(size, Math.floor(1728 / (String(text).length * 0.56)));
  const uW = words[0].replace(/[^\p{L}\p{N}]/gu, "").length * fit * 0.56;
  return (
    <div style={{ position: "absolute", left: M, top, right: M }}>
      <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: fit, lineHeight: 1.12, color: INK, letterSpacing: "-0.02em" }}>
        {words.map((w, i) => {
          const start = at + i * WORD_STEP;
          const p = interpolate(t, [start, start + FADE], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          return (
            <span key={i} style={{ opacity: p, color: accentIdx >= 0 && i >= accentIdx ? VIOLET : INK }}>
              {w}{i < words.length - 1 ? " " : ""}
            </span>
          );
        })}
      </div>
      {underline ? (
        <Fade at={at + 0.5} style={{ marginTop: 30 }}>
          <div style={{ width: Math.max(uW, 60), height: 10, borderRadius: 6, background: VIOLET }} />
        </Fade>
      ) : null}
      {sub ? (
        <Fade at={at + words.length * WORD_STEP + 0.2} style={{ marginTop: 34 }}>
          <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 30, color: MUTED }}>{sub}</div>
        </Fade>
      ) : null}
    </div>
  );
};

/** Entity chip: colour square + label, the atom of every diagram in this style. */
const Chip: React.FC<{ text: string; colour: string; w?: number; h?: number; size?: number; active?: boolean }> = ({ text, colour, w, h = 64, size = 23, active }) => (
  <div style={{ display: "inline-flex", alignItems: "center", gap: 12, height: h, padding: "0 18px 0 12px", width: w, boxSizing: "border-box", background: PAPER, border: `1px solid ${active ? colour : LINE}`, borderRadius: 10, boxShadow: active ? `0 0 0 3px ${colour}1a, 0 1px 2px rgba(16,24,40,.06)` : "0 1px 2px rgba(16,24,40,.06)" }}>
    <span style={{ width: h * 0.42, height: h * 0.42, borderRadius: 6, background: colour, flex: "0 0 auto" }} />
    <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: size, color: INK, whiteSpace: "nowrap" }}>{text}</span>
  </div>
);

const Card: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ background: PAPER, border: `1px solid ${LINE}`, borderRadius: 16, boxShadow: "0 1px 3px rgba(16,24,40,.07)", ...style }}>{children}</div>
);

// ------------------------------------------------------------------ scenes

const STitle: React.FC<{ s: any }> = ({ s }) => (
  <>
    <Kicker text={s.kicker || ""} />
    <Headline text={s.headline} top={128} size={100} at={0.6} underline sub={s.sub} />
  </>
);

const SMap: React.FC<{ s: any }> = ({ s }) => {
  const cols: Array<Array<{ text: string; colour: string }>> = s.cols || [];
  const links: number[][] = s.links || [];
  const colX = [M + 40, 700, 1140, 1580];
  const rowGap = 112;
  const pos: Array<Array<{ x: number; y: number }>> = cols.map((col, ci) =>
    col.map((_, ri) => ({ x: colX[Math.min(ci, colX.length - 1)], y: 545 + (ri - (col.length - 1) / 2) * rowGap }))
  );
  let order = 0;
  const nodeAt = (ci: number, ri: number) => 0.75 + order++ * 0.22;
  return (
    <>
      <Kicker text={s.kicker || ""} />
      <Headline text={s.headline} size={72} at={0.35} underline={false} />
      <div style={{ position: "absolute", left: 0, top: 305, width: 1920, height: 1, background: LINE, opacity: 0.9 }} />
      {cols.map((col, ci) => (
        <Fade key={`l${ci}`} at={0.6 + ci * 0.2} style={{ position: "absolute", left: colX[Math.min(ci, colX.length - 1)] - 40, top: 335 }}>
          <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 14, letterSpacing: "0.2em", color: MUTED }}>{s.colLabels?.[ci] || ""}</div>
        </Fade>
      ))}
      {/* connectors first in the DOM so chips sit on top */}
      {links.map(([c1, r1, c2, r2], i) => {
        const a = pos[c1][r1], b = pos[c2][r2];
        const x1 = a.x + 252, x2 = b.x - 14;
        const mid = (x1 + x2) / 2;
        const at = 1.6 + i * 0.12;
        return (
          <Fade key={`e${i}`} at={at}>
            <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0 }}>
              <path d={`M ${x1} ${a.y} C ${mid} ${a.y} ${mid} ${b.y} ${x2} ${b.y}`} fill="none" stroke="#CBD5E1" strokeWidth={2} />
            </svg>
          </Fade>
        );
      })}
      {cols.map((col, ci) =>
        col.map((node, ri) => {
          const p = pos[ci][ri];
          return (
            <Fade key={`n${ci}-${ri}`} at={nodeAt(ci, ri)} style={{ position: "absolute", left: p.x - 20, top: p.y - 28 }}>
              <Chip text={node.text} colour={c(node.colour)} w={240} />
            </Fade>
          );
        })
      )}
      {s.legend ? (
        <Fade at={2.6 + links.length * 0.1} style={{ position: "absolute", left: M, bottom: 90, display: "flex", gap: 26 }}>
          {(s.legend as any[]).map((l, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, fontFamily: SANS, fontSize: 16, color: MUTED }}>
              <span style={{ width: 12, height: 12, borderRadius: 3, background: c(l.colour) }} />
              {l.text}
            </div>
          ))}
        </Fade>
      ) : null}
    </>
  );
};

const STree: React.FC<{ s: any }> = ({ s }) => {
  const kids: Array<{ text: string; colour: string; note?: string }> = s.kids || [];
  const rootX = M + 40, rootY = 470;
  const kidX = 660;
  const step = 104;
  const top = rootY - ((kids.length - 1) * step) / 2;
  return (
    <>
      <Kicker text={s.kicker || ""} />
      <Headline text={s.headline} size={72} at={0.35} underline={false} />
      <Fade at={0.5} style={{ position: "absolute", left: rootX, top: rootY - 30 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 12, height: 60, padding: "0 26px", borderRadius: 30, background: INK, color: PAPER, fontFamily: SANS, fontWeight: 700, fontSize: 22 }}>{s.root}</div>
      </Fade>
      {/* trunk */}
      <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0 }}>
        <Fade at={0.9}>
          <path d={`M ${rootX + 150} ${rootY} L ${kidX - 46} ${rootY} M ${kidX - 46} ${top + 38} L ${kidX - 46} ${top + (kids.length - 1) * step + 38}`} stroke="#CBD5E1" strokeWidth={2} fill="none" />
          {kids.map((_, i) => (
            <path key={i} d={`M ${kidX - 46} ${top + i * step + 38} L ${kidX - 18} ${top + i * step + 38}`} stroke="#CBD5E1" strokeWidth={2} fill="none" />
          ))}
        </Fade>
      </svg>
      {kids.map((k, i) => (
        <Fade key={i} at={1.2 + i * 1.35} style={{ position: "absolute", left: kidX, top: top + i * step - 6 }}>
          <Card style={{ display: "flex", alignItems: "center", gap: 16, padding: "16px 22px", width: 700 }}>
            <span style={{ width: 34, height: 34, borderRadius: 9, background: c(k.colour), flex: "0 0 auto" }} />
            <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 26, color: INK }}>{k.text}</span>
            {k.note ? <span style={{ marginLeft: "auto", fontFamily: SANS, fontWeight: 600, fontSize: 15, color: MUTED }}>{k.note}</span> : null}
          </Card>
        </Fade>
      ))}
    </>
  );
};

const SMockup: React.FC<{ s: any }> = ({ s }) => (
  <>
    <Kicker text={s.kicker || ""} />
    <Headline text={s.headline} size={72} at={0.35} underline={false} />
    <Fade at={0.8} style={{ position: "absolute", left: 190, top: 330, width: 1540 }}>
      <Card style={{ overflow: "hidden", borderRadius: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "14px 18px", borderBottom: `1px solid ${LINE}`, background: SOFT }}>
          <span style={{ width: 11, height: 11, borderRadius: 6, background: "#FF5F57" }} />
          <span style={{ width: 11, height: 11, borderRadius: 6, background: "#FEBC2E" }} />
          <span style={{ width: 11, height: 11, borderRadius: 6, background: "#28C840" }} />
          <div style={{ marginLeft: 16, flex: 1, height: 30, borderRadius: 8, border: `1px solid ${LINE}`, background: PAPER, display: "flex", alignItems: "center", paddingLeft: 14, fontFamily: SANS, fontSize: 15, color: MUTED }}>
            {s.url || "app.example.com/login"}
          </div>
        </div>
        <div style={{ display: "flex", minHeight: 420 }}>
          <div style={{ width: 560, background: VIOLET, padding: "48px 44px", display: "flex", flexDirection: "column", justifyContent: "center", gap: 18 }}>
            <div style={{ width: 52, height: 52, borderRadius: 14, background: "rgba(255,255,255,0.18)" }} />
            <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 38, color: PAPER, lineHeight: 1.15 }}>{s.brand || "Welcome back"}</div>
            <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 18, color: "rgba(255,255,255,0.8)", lineHeight: 1.5 }}>{s.blurb || "Sign in to continue to your account."}</div>
          </div>
          <div style={{ flex: 1, padding: "52px 64px", display: "flex", flexDirection: "column", gap: 22 }}>
            {[
              { label: "Email", value: s.email || "you@example.com" },
              { label: "Password", value: s.password || "••••••••••" },
            ].map((fld, i) => (
              <Fade key={fld.label} at={1.2 + i * 0.35}>
                <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 15, color: MUTED, marginBottom: 8 }}>{fld.label}</div>
                <div style={{ height: 58, borderRadius: 10, border: `1px solid ${LINE}`, background: PAPER, display: "flex", alignItems: "center", padding: "0 18px", fontFamily: SANS, fontSize: 20, color: INK }}>{fld.value}</div>
              </Fade>
            ))}
            <Fade at={2.1}>
              <div style={{ height: 60, borderRadius: 10, background: VIOLET, color: PAPER, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SANS, fontWeight: 700, fontSize: 21 }}>{s.cta || "Log in"}</div>
            </Fade>
          </div>
        </div>
      </Card>
    </Fade>
  </>
);

const SCompare: React.FC<{ s: any }> = ({ s }) => {
  const col = (x: number, title: string, colour: string, rows: string[], at: number) => (
    <Fade at={at} style={{ position: "absolute", left: x, top: 350, width: 700 }}>
      <Card style={{ padding: "34px 38px", borderTop: `4px solid ${colour}` }}>
        <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 38, color: INK, marginBottom: 24 }}>{title}</div>
        {rows.map((r, i) => (
          <Fade key={i} at={at + 0.3 + i * 0.25}>
            <div style={{ display: "flex", gap: 12, marginBottom: 16, fontFamily: SANS, fontSize: 23, color: INK, lineHeight: 1.45 }}>
              <span style={{ width: 8, height: 8, borderRadius: 4, background: colour, marginTop: 11, flex: "0 0 auto" }} />
              {r}
            </div>
          </Fade>
        ))}
      </Card>
    </Fade>
  );
  return (
    <>
      <Kicker text={s.kicker || ""} />
      <Headline text={s.headline} size={72} at={0.35} underline={false} />
      {col(200, s.left?.title || "", c(s.left?.colour || "blue"), s.left?.rows || [], 0.7)}
      {col(1020, s.right?.title || "", c(s.right?.colour || "violet"), s.right?.rows || [], 0.95)}
    </>
  );
};

const SBars: React.FC<{ s: any }> = ({ s }) => {
  const bars: Array<{ label: string; v: number; colour: string }> = s.bars || [];
  const max = Math.max(...bars.map((b) => b.v), 1);
  return (
    <>
      <Kicker text={s.kicker || ""} />
      <Headline text={s.headline} size={64} at={0.35} underline={false} />
      <div style={{ position: "absolute", left: M + 40, top: 400, width: 1400 }}>
        {bars.map((b, i) => (
          <Fade key={i} at={0.8 + i * 0.3}>
            <div style={{ display: "flex", alignItems: "center", gap: 28, marginBottom: 26 }}>
              <div style={{ width: 280, textAlign: "right", fontFamily: SANS, fontWeight: 600, fontSize: 21, color: INK }}>{b.label}</div>
              <div style={{ flex: 1, height: 34, background: SOFT, borderRadius: 8, overflow: "hidden" }}>
                <div style={{ height: 34, width: `${(b.v / max) * 100}%`, background: c(b.colour), borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "flex-end", paddingRight: 12, fontFamily: SANS, fontWeight: 700, fontSize: 16, color: PAPER }}>{b.v}</div>
              </div>
            </div>
          </Fade>
        ))}
      </div>
    </>
  );
};

const SRecap: React.FC<{ s: any }> = ({ s }) => {
  const items: Array<{ text: string; colour: string }> = s.items || [];
  return (
    <>
      <Kicker text={s.kicker || ""} />
      <Headline text={s.headline} size={72} at={0.35} underline={false} />
      <div style={{ position: "absolute", left: M, top: 430, display: "flex", gap: 18, flexWrap: "wrap", width: 1728 }}>
        {items.map((it, i) => (
          <Fade key={i} at={0.8 + i * 0.35}>
            <Card style={{ display: "flex", alignItems: "center", gap: 14, padding: "18px 24px", width: 540 }}>
              <span style={{ width: 34, height: 34, borderRadius: 17, background: `${c(it.colour)}1a`, color: c(it.colour), fontFamily: SANS, fontWeight: 800, fontSize: 17, display: "flex", alignItems: "center", justifyContent: "center" }}>{i + 1}</span>
              <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 21, color: INK }}>{it.text}</span>
            </Card>
          </Fade>
        ))}
      </div>
    </>
  );
};

const SEnd: React.FC<{ s: any }> = ({ s }) => (
  <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
    <Fade at={0.2}>
      <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 96, color: INK, letterSpacing: "-0.02em" }}>{s.headline}</div>
    </Fade>
    <Fade at={0.9} style={{ marginTop: 26 }}>
      <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 28, color: MUTED }}>{s.sub}</div>
    </Fade>
    <Fade at={1.5} style={{ marginTop: 40 }}>
      <div style={{ width: 120, height: 10, borderRadius: 6, background: VIOLET }} />
    </Fade>
  </AbsoluteFill>
);

const RENDERERS: Record<string, React.FC<any>> = {
  title: STitle, map: SMap, tree: STree, mockup: SMockup,
  compare: SCompare, bars: SBars, recap: SRecap, end: SEnd,
};

/** Violet rounded-square mark, top right — the only chrome in the frame. */
const Mark: React.FC<{ at?: number }> = ({ at = 0 }) => (
  <Fade at={at} style={{ position: "absolute", right: 76, top: 58 }}>
    <div style={{ width: 64, height: 64, borderRadius: 18, background: VIOLET, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ width: 24, height: 24, borderRadius: 7, border: `3px solid ${PAPER}` }} />
    </div>
  </Fade>
);

export const CxbDeck: React.FC<any> = (props) => {
  loadFonts();
  const { fps } = useVideoConfig();
  const u = (s: number) => Math.round(s * fps);
  const scenes: any[] = props?.scenes || [];
  const starts: number[] = props?.starts || [];
  const durs: number[] = props?.durs || [];
  const audio: Array<string | null> = props?.audio || [];
  return (
    <AbsoluteFill style={{ background: PAPER }}>
      {scenes.map((s, i) => {
        const R = RENDERERS[s.t] || STitle;
        return (
          <Sequence key={`s${i}`} from={u(starts[i] || 0)} durationInFrames={u(durs[i] || 4)}>
            <R s={s} />
            <Mark at={0.2} />
          </Sequence>
        );
      })}
      {audio.map((a, i) =>
        a ? (
          <Sequence key={`a${i}`} from={u(starts[i] || 0)} durationInFrames={u(durs[i] || 4)}>
            <Audio src={staticFile(a)} />
          </Sequence>
        ) : null
      )}
    </AbsoluteFill>
  );
};
