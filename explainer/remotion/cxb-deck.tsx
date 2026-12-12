import React, { useEffect, useRef } from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig, continueRender, delayRender, Easing } from "remotion";
import * as THREE from "three";

// ============ CXB DECK — white editorial explainer ============
// Reverse-engineered from Cloud X Berry's "System Design Architecture Patterns" (2 h course).
// Measured rules:
//   · paper is WHITE (#FFFFFF), 60-90% of the frame stays empty
//   · one violet accent (#7C3AED) for kickers, underlines and the headline's final clause
//   · motion is FADE ONLY — nothing slides, scales, bounces or zooms
//   · headline words arrive one at a time, every 0.45 s, over a ~0.3 s fade
//   · diagrams build nodes -> connectors -> labels -> legend
//   · scene changes are hard cuts on white
//
// Props: { scenes, starts, durs, audio }  (starts/durs in SECONDS)
// Scene types: title | map | tree | mockup | compare | bars | recap | three | end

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

const DISPLAY = "Manrope, Inter, Arial, sans-serif";   // headlines
const SANS = "Inter, Arial, sans-serif";              // everything else
const M = 96;
const HEAD = 88;
const WORD_STEP = 0.45;
const FADE = 0.3;

const COLOURS: Record<string, string> = { violet: VIOLET, blue: BLUE, green: GREEN, orange: ORANGE, fuchsia: FUCHSIA, red: RED, ink: INK, muted: MUTED };
const c = (name?: string) => COLOURS[name || "ink"] || INK;

const loadFonts = () => {
  useEffect(() => {
    const h = delayRender("cxb fonts");
    Promise.all([
      new Promise<void>((res) => {
        const f = new FontFace("Manrope", `url(${staticFile("fonts/manrope-var.ttf")})`, { weight: "200 800" });
        f.load().then((l) => { document.fonts.add(l); res(); }).catch(() => res());
      }),
      ...[600, 800, 900].map(
        (w) => new Promise<void>((res) => {
          const f = new FontFace("Inter", `url(${staticFile(`fonts/inter-${w}.ttf`)})`, { weight: String(w) });
          f.load().then((l) => { document.fonts.add(l); res(); }).catch(() => res());
        })
      ),
    ]).then(() => continueRender(h)).catch(() => continueRender(h));
  }, []);
};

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

/** Pure opacity fade — the only entrance this style uses. */
const Fade: React.FC<{ at: number; dur?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, dur = FADE, children, style }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = interpolate(f / fps, [at, at + dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.quad) });
  return <div style={{ opacity: p, ...style }}>{children}</div>;
};

const Kicker: React.FC<{ text: string; colour?: string; at?: number }> = ({ text, colour = VIOLET, at = 0.05 }) => (
  <Fade at={at}>
    <div style={{ position: "absolute", left: M, top: 64, fontFamily: SANS, fontWeight: 700, fontSize: 18, letterSpacing: "0.18em", textTransform: "uppercase", color: colour }}>{text}</div>
  </Fade>
);

const Headline: React.FC<{ text: string; accentFrom?: number; top?: number; size?: number; at?: number; underline?: boolean; sub?: string }> = ({ text, accentFrom, top = 108, size = HEAD, at = 0.35, underline = true, sub }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = f / fps;
  const words = String(text).split(" ");
  const firstEnd = words.findIndex((w) => /[,.;:]$/.test(w));
  const accentIdx = accentFrom ?? (firstEnd >= 0 ? firstEnd + 1 : -1);
  // 1728 px usable width; a heavy grotesque advances at roughly 0.56 em
  const fit = Math.min(size, Math.floor(1728 / (String(text).length * 0.56)));
  const uW = words[0].replace(/[^\p{L}\p{N}]/gu, "").length * fit * 0.56;
  return (
    <div style={{ position: "absolute", left: M, top, right: M }}>
      <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: fit, lineHeight: 1.1, color: INK, letterSpacing: "-0.025em" }}>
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

/** Entity chip: small solid orb + label — the atom of every diagram in this style. */
const Chip: React.FC<{ text: string; colour: string; icon?: string; w?: number; h?: number; size?: number }> = ({ text, colour, icon, w, h = 64, size = 23 }) => (
  <div style={{ display: "inline-flex", alignItems: "center", gap: 12, height: h, padding: "0 18px 0 12px", width: w, boxSizing: "border-box", background: PAPER, border: `1px solid ${LINE}`, borderRadius: 999, boxShadow: "0 6px 18px rgba(16,24,40,.07)" }}>
    <span style={{ width: h * 0.56, height: h * 0.56, borderRadius: 999, background: colour, display: "flex", alignItems: "center", justifyContent: "center", flex: "0 0 auto", boxShadow: `0 6px 14px ${colour}33` }}>
      <Icon name={icon || "box"} size={Math.round(h * 0.3)} color={PAPER} stroke={2.2} />
    </span>
    <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: size, color: INK, whiteSpace: "nowrap" }}>{text}</span>
  </div>
);

const Card: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ background: PAPER, border: `1px solid ${LINE}`, borderRadius: 16, boxShadow: "0 1px 3px rgba(16,24,40,.07)", ...style }}>{children}</div>
);

const Badge: React.FC<{ icon?: string; colour: string; size?: number; r?: number }> = ({ icon, colour, size = 40, r = 12 }) => (
  <span style={{ width: size, height: size, borderRadius: r, background: `${colour}14`, display: "flex", alignItems: "center", justifyContent: "center", flex: "0 0 auto" }}>
    <Icon name={icon || "box"} size={Math.round(size * 0.5)} color={colour} />
  </span>
);

/** Big solid circular badge with a coloured glow — the reference's signature, not a small square. */
const Orb: React.FC<{ icon?: string; colour: string; size?: number }> = ({ icon, colour, size = 84 }) => (
  <span style={{ width: size, height: size, borderRadius: size / 2, background: colour, display: "flex", alignItems: "center", justifyContent: "center", flex: "0 0 auto", boxShadow: `0 12px 26px ${colour}33` }}>
    <Icon name={icon || "box"} size={Math.round(size * 0.42)} color={PAPER} stroke={2.1} />
  </span>
);

/**
 * The card language from the reference: a soft TINTED BAND (no border), a big solid orb,
 * a heavy title with a small tracked label under it, and a white data panel on the right
 * carrying real values plus a status pill. This is what reads as "premium" rather than a
 * thin bordered box.
 */
const Band: React.FC<{
  colour: string; icon?: string; title: string; label?: string;
  fields?: Array<{ k: string; v: string }>; status?: string; width?: number;
}> = ({ colour, icon, title, label, fields, status, width = 1180 }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 24, width, background: `${colour}0D`, borderRadius: 24, padding: "17px 24px" }}>
    <Orb icon={icon} colour={colour} size={76} />
    <div style={{ minWidth: 250 }}>
      <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 32, color: INK, letterSpacing: "-0.02em", lineHeight: 1.1 }}>{title}</div>
      {label ? <div style={{ marginTop: 6, fontFamily: SANS, fontWeight: 700, fontSize: 13, letterSpacing: "0.16em", color: colour }}>{label.toUpperCase()}</div> : null}
    </div>
    {fields && fields.length ? (
      <div style={{ display: "flex", alignItems: "center", gap: 30, marginLeft: "auto", background: PAPER, borderRadius: 16, padding: "12px 20px", boxShadow: "0 1px 2px rgba(16,24,40,.05)" }}>
        {fields.map((f, i) => (
          <div key={i}>
            <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 11, letterSpacing: "0.14em", color: MUTED }}>{f.k}</div>
            <div style={{ marginTop: 5, fontFamily: SANS, fontWeight: 700, fontSize: 19, color: INK, whiteSpace: "nowrap" }}>{f.v}</div>
          </div>
        ))}
        {status ? <div style={{ marginLeft: 8, padding: "9px 16px", borderRadius: 999, background: `${colour}16`, color: colour, fontFamily: SANS, fontWeight: 800, fontSize: 12, letterSpacing: "0.12em" }}>{status}</div> : null}
      </div>
    ) : null}
  </div>
);

// ------------------------------------------------------------------ scenes

const STitle: React.FC<{ s: any }> = ({ s }) => (
  <>
    <Kicker text={s.kicker || ""} />
    <Headline text={s.headline} top={128} size={100} at={0.6} underline sub={s.sub} />
  </>
);

const SMap: React.FC<{ s: any }> = ({ s }) => {
  const cols: Array<Array<{ text: string; colour: string; icon?: string }>> = s.cols || [];
  const links: number[][] = s.links || [];
  const colX = [M + 40, 700, 1140, 1580];
  const rowGap = 112;
  const pos: Array<Array<{ x: number; y: number }>> = cols.map((col, ci) =>
    col.map((_, ri) => ({ x: colX[Math.min(ci, colX.length - 1)], y: 545 + (ri - (col.length - 1) / 2) * rowGap }))
  );
  let order = 0;
  const nodeAt = () => 0.75 + order++ * 0.22;
  return (
    <>
      <Kicker text={s.kicker || ""} />
      <Headline text={s.headline} size={72} at={0.35} underline={false} />
      <div style={{ position: "absolute", left: 0, top: 305, width: 1920, height: 1, background: LINE }} />
      {cols.map((col, ci) => (
        <Fade key={`l${ci}`} at={0.6 + ci * 0.2} style={{ position: "absolute", left: colX[Math.min(ci, colX.length - 1)] - 40, top: 335 }}>
          <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 14, letterSpacing: "0.2em", color: MUTED }}>{s.colLabels?.[ci] || ""}</div>
        </Fade>
      ))}
      {links.map(([c1, r1, c2, r2], i) => {
        const a = pos[c1][r1], b = pos[c2][r2];
        const x1 = a.x + 252, x2 = b.x - 14;
        const mid = (x1 + x2) / 2;
        return (
          <Fade key={`e${i}`} at={1.6 + i * 0.12}>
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
            <Fade key={`n${ci}-${ri}`} at={nodeAt()} style={{ position: "absolute", left: p.x - 20, top: p.y - 32 }}>
              <Chip text={node.text} colour={c(node.colour)} icon={node.icon} w={240} />
            </Fade>
          );
        })
      )}
      {s.legend ? (
        <Fade at={2.4} style={{ position: "absolute", left: M, bottom: 90, display: "flex", gap: 26 }}>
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
  const kids: Array<{
    text: string; colour: string; icon?: string; label?: string;
    fields?: Array<{ k: string; v: string }>; status?: string;
  }> = s.kids || [];
  const n = kids.length;
  const rootX = M, rootY = 640;
  const bandX = 400;
  const step = 126;
  const top = 322;
  return (
    <>
      <Kicker text={s.kicker || ""} />
      <Headline text={s.headline} size={64} at={0.35} underline={false} />
      <Fade at={0.5} style={{ position: "absolute", left: rootX, top: rootY - 32 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 12, height: 64, padding: "0 28px", borderRadius: 32, background: INK, color: PAPER, fontFamily: DISPLAY, fontWeight: 800, fontSize: 24, boxShadow: "0 12px 26px rgba(15,23,42,.28)" }}>{s.root}</div>
      </Fade>
      <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0 }}>
        <Fade at={0.9}>
          <path d={`M ${rootX + 150} ${rootY} L ${bandX - 44} ${rootY} M ${bandX - 44} ${top + 60} L ${bandX - 44} ${top + (n - 1) * step + 60}`} stroke="#D8DEE8" strokeWidth={2.5} fill="none" />
          {kids.map((_, i) => (
            <path key={i} d={`M ${bandX - 44} ${top + i * step + 60} L ${bandX - 12} ${top + i * step + 60}`} stroke="#D8DEE8" strokeWidth={2.5} fill="none" />
          ))}
        </Fade>
      </svg>
      {kids.map((k, i) => (
        <Fade key={i} at={1.2 + i * 1.3} style={{ position: "absolute", left: bandX, top: top + i * step }}>
          <Band
            colour={c(k.colour)}
            icon={k.icon}
            title={k.text}
            label={k.label}
            fields={k.fields}
            status={k.status}
          />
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
          <div style={{ marginLeft: 16, flex: 1, height: 30, borderRadius: 8, border: `1px solid ${LINE}`, background: PAPER, display: "flex", alignItems: "center", gap: 10, paddingLeft: 14, fontFamily: SANS, fontSize: 15, color: MUTED }}>
            <Icon name="lock" size={14} color={GREEN} />
            {s.url || "app.example.com/login"}
          </div>
        </div>
        <div style={{ display: "flex", minHeight: 430 }}>
          <div style={{ width: 580, background: VIOLET, padding: "48px 44px", display: "flex", flexDirection: "column", justifyContent: "center", gap: 18 }}>
            <div style={{ width: 52, height: 52, borderRadius: 14, background: "rgba(255,255,255,0.18)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Icon name="shield" size={26} color={PAPER} />
            </div>
            <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 38, color: PAPER, lineHeight: 1.15, letterSpacing: "-0.02em" }}>{s.brand || "Welcome back"}</div>
            <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 18, color: "rgba(255,255,255,0.82)", lineHeight: 1.5 }}>{s.blurb || "Sign in to continue to your account."}</div>
          </div>
          <div style={{ flex: 1, padding: "52px 64px", display: "flex", flexDirection: "column", gap: 22 }}>
            {[
              { label: "Email", value: s.email || "you@example.com", icon: "mail" },
              { label: "Password", value: s.password || "••••••••••", icon: "lock" },
            ].map((fld, i) => (
              <Fade key={fld.label} at={1.2 + i * 0.35}>
                <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 15, color: MUTED, marginBottom: 8 }}>{fld.label}</div>
                <div style={{ height: 58, borderRadius: 10, border: `1px solid ${LINE}`, background: PAPER, display: "flex", alignItems: "center", gap: 12, padding: "0 18px", fontFamily: SANS, fontSize: 20, color: INK }}>
                  <Icon name={fld.icon} size={18} color={MUTED} />
                  {fld.value}
                </div>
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
  const col = (x: number, side: any, at: number, fallback: string) => {
    const colour = c(side?.colour || fallback);
    return (
      <Fade at={at} style={{ position: "absolute", left: x, top: 348, width: 700 }}>
        <div style={{ background: `${colour}0D`, borderRadius: 24, padding: "26px 30px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 20 }}>
            <Orb icon={side?.icon} colour={colour} size={64} />
            <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 34, color: INK, letterSpacing: "-0.02em" }}>{side?.title || ""}</div>
          </div>
          {(side?.rows || []).map((r: string, i: number) => (
            <Fade key={i} at={at + 0.3 + i * 0.25}>
              <div style={{ display: "flex", gap: 12, marginBottom: 14, fontFamily: SANS, fontWeight: 500, fontSize: 22, color: INK, lineHeight: 1.45 }}>
                <span style={{ width: 7, height: 7, borderRadius: 4, background: colour, marginTop: 12, flex: "0 0 auto" }} />
                {r}
              </div>
            </Fade>
          ))}
        </div>
      </Fade>
    );
  };
  return (
    <>
      <Kicker text={s.kicker || ""} />
      <Headline text={s.headline} size={64} at={0.35} underline={false} />
      {col(180, s.left, 0.7, "blue")}
      {col(1030, s.right, 0.95, "violet")}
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
      <div style={{ position: "absolute", left: M + 40, top: 420, width: 1500 }}>
        {bars.map((b, i) => (
          <Fade key={i} at={0.8 + i * 0.3}>
            <div style={{ display: "flex", alignItems: "center", gap: 28, marginBottom: 28 }}>
              <div style={{ width: 280, textAlign: "right", fontFamily: SANS, fontWeight: 600, fontSize: 22, color: INK }}>{b.label}</div>
              <div style={{ flex: 1, height: 36, background: SOFT, borderRadius: 8, overflow: "hidden" }}>
                <div style={{ height: 36, width: `${(b.v / max) * 100}%`, background: c(b.colour), borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "flex-end", paddingRight: 12, fontFamily: SANS, fontWeight: 700, fontSize: 16, color: PAPER }}>{b.v}</div>
              </div>
            </div>
          </Fade>
        ))}
      </div>
    </>
  );
};

const SRecap: React.FC<{ s: any }> = ({ s }) => {
  const items: Array<{ text: string; colour: string; icon?: string }> = s.items || [];
  return (
    <>
      <Kicker text={s.kicker || ""} />
      <Headline text={s.headline} size={64} at={0.35} underline={false} />
      <div style={{ position: "absolute", left: M, top: 400, display: "flex", gap: 20, flexWrap: "wrap", width: 1728 }}>
        {items.map((it, i) => (
          <Fade key={i} at={0.8 + i * 0.3}>
            <div style={{ display: "flex", alignItems: "center", gap: 18, width: 560, background: `${c(it.colour)}0D`, borderRadius: 20, padding: "14px 20px" }}>
              <Orb icon={it.icon} colour={c(it.colour)} size={60} />
              <div>
                <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 25, color: INK, letterSpacing: "-0.01em" }}>{it.text}</div>
                <div style={{ marginTop: 4, fontFamily: SANS, fontWeight: 700, fontSize: 12, letterSpacing: "0.18em", color: c(it.colour) }}>{String(i + 1).padStart(2, "0")}</div>
              </div>
            </div>
          </Fade>
        ))}
      </div>
    </>
  );
};

/** One plate of the CSS-3D stack. Opacity must live on the SAME element as the transform:
 *  an opacity wrapper flattens `preserve-3d` and collapses the whole stack into one plate. */
const Plate: React.FC<{ at: number; z: number; colour: string; i: number }> = ({ at, z, colour, i }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = interpolate(f / fps, [at, at + FADE], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{
      position: "absolute", left: 250, top: 150, width: 560, height: 380,
      transform: `translateZ(${z}px)`, opacity: p,
      background: `${colour}12`, border: `2px solid ${colour}66`, borderRadius: 28,
      boxShadow: `0 26px 50px rgba(16,24,40,${0.05 + i * 0.015})`,
    }} />
  );
};

/** CSS-3D stack: the same "layers" idea as the WebGL scene, drawn in the DOM.
 *  Far faster to render and it keeps the white editorial palette, which the grey WebGL
 *  plates did not. The Three.js version stays available as scene type "three". */
const SStack: React.FC<{ s: any }> = ({ s }) => {
  const layers: Array<{ text: string; colour: string; icon?: string }> = s.layers || [];
  const n = layers.length;
  return (
    <>
      <Kicker text={s.kicker || ""} />
      <Headline text={s.headline} size={64} at={0.35} underline={false} />
      <div style={{ position: "absolute", left: 700, top: 270, width: 1120, height: 700, perspective: 1900 }}>
        <div style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d", transform: "rotateX(56deg) rotateZ(-40deg)" }}>
          {layers.map((L, i) => (
            <Plate key={i} at={0.7 + i * 0.26} z={(n - 1 - i) * 66} colour={c(L.colour)} i={i} />
          ))}
        </div>
      </div>
      <div style={{ position: "absolute", left: M, top: 430 }}>
        {layers.map((L, i) => (
          <Fade key={i} at={0.9 + i * 0.26} style={{ marginBottom: 20 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <Orb icon={L.icon || "layers"} colour={c(L.colour)} size={44} />
              <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 23, color: INK }}>{L.text}</span>
            </div>
          </Fade>
        ))}
        {s.caption ? (
          <Fade at={2.2} style={{ marginTop: 16 }}>
            <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 19, color: MUTED, maxWidth: 470, lineHeight: 1.5 }}>{s.caption}</div>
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
  return (
    <>
      <Kicker text={s.kicker || ""} />
      <Headline text={s.headline} size={64} at={0.35} underline={false} />
      <ThreeStack s={s} />
      <div style={{ position: "absolute", left: M, top: 430 }}>
        {layers.map((L, i) => (
          <Fade key={i} at={0.8 + i * 0.3} style={{ marginBottom: 22 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <Badge icon={L.icon || "layers"} colour={c(L.colour)} size={40} r={12} />
              <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 24, color: INK }}>{L.text}</span>
            </div>
          </Fade>
        ))}
        {s.caption ? (
          <Fade at={2.4} style={{ marginTop: 18 }}>
            <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 19, color: MUTED, maxWidth: 470, lineHeight: 1.5 }}>{s.caption}</div>
          </Fade>
        ) : null}
      </div>
    </>
  );
};

const SEnd: React.FC<{ s: any }> = ({ s }) => (
  <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
    <Fade at={0.2}>
      <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 96, color: INK, letterSpacing: "-0.03em" }}>{s.headline}</div>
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
  compare: SCompare, bars: SBars, recap: SRecap, three: SThree, stack: SStack, end: SEnd,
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
