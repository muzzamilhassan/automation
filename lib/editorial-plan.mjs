// Editorial Deck planner — the white editorial look (CxbDeck) as a doc-lane style.
// Spec: docs/superpowers/specs/2026-12-13-editorial-deck-template-design.md (E3–E8, E10, E11, E18).
//
// approved skeleton -> short scenes (1–2 sentences, words VERBATIM) -> one brain call per chapter
// that only picks a scene type + visual fields -> every scene checked by validatePlan() and the
// facts rule (a number on screen must be said in the chapter) -> any bad scene becomes a safe
// title scene. Nothing here knows any channel: brand comes from the kit at render time.
import { validatePlan, SCENE_TYPES, COLOUR_NAMES, ICON_NAMES } from './cxb-plan.mjs';

/** Scene types the planner may use. `three` is slow WebGL; `mockup` is a login form; `end` is ours. */
export const PLANNER_TYPES = ['title', 'map', 'tree', 'compare', 'bars', 'recap', 'stack'];

/** Gaps between scenes. The reference cuts every 4–5 s with ~0.5 s pauses (CORRECTIONS box). */
export const EDITORIAL_PACING = { leadMs: 350, padMs: 420, sceneTailMs: 300, endMs: 2200 };

const MAX_WORDS = 32;     // E4: one scene never carries more than this
const PAIR_WORDS = 22;    // two sentences share a scene only when they are this short together
const wc = (s) => String(s || '').split(/\s+/).filter(Boolean).length;

/** E3/E4: group a chapter's sentences into scenes, in order, words unchanged. */
export function groupSentences(sentences) {
  const groups = [];
  let cur = [];
  for (const s of sentences || []) {
    const words = wc(s);
    const curWords = cur.reduce((n, x) => n + wc(x), 0);
    const fits = cur.length === 1 && curWords + words <= PAIR_WORDS && curWords + words <= MAX_WORDS;
    if (cur.length && !fits) { groups.push(cur); cur = []; }
    cur.push(s);
  }
  if (cur.length) groups.push(cur);
  return groups;
}

// ---------------------------------------------------------------- facts + safety

const norm = (w) => String(w || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const FILLER = new Set(['a', 'an', 'the', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'at', 'for', 'with', 'by', 'from', 'that', 'it', 'is', 'are', 'was', 'be']);
/** Every number written in a text, as plain digits ("1,200" -> "1200", "3.5" stays). */
export function numbersIn(text) {
  return (String(text || '').match(/\d[\d,]*(?:\.\d+)?/g) || []).map((n) => n.replace(/,/g, ''));
}
/** All the strings a scene will show (never its `line`/`words`). */
function shownStrings(sc) {
  const out = [];
  const walk = (v, k) => {
    if (k === 'line' || k === 'words' || k === 't' || k === 'colour' || k === 'icon' || k === 'cue' || k === 'links') return;
    if (typeof v === 'string') out.push(v);
    else if (typeof v === 'number' && k !== 'n') out.push(String(v));
    else if (Array.isArray(v)) v.forEach((x) => walk(x, ''));
    else if (v && typeof v === 'object') Object.entries(v).forEach(([kk, vv]) => walk(vv, kk));
  };
  walk(sc, '');
  return out;
}

// caps that keep every scene inside the frame at 1920×1080 (layouts in cxb-deck.tsx)
const CAP = { headline: 46, node: 22, kid: 30, field: 16, row: 42, item: 24, layer: 26, phrase: 40, label: 26 };
const tooLong = (s, n) => typeof s === 'string' && s.length > n;

/** Problems that would put a scene on screen wrong. Empty = safe. */
export function sceneProblems(sc, spoken) {
  const errs = [];
  if (!PLANNER_TYPES.includes(sc.t)) errs.push(`type "${sc.t}" is not allowed`);
  const { errors, warnings } = validatePlan({ scenes: [sc] });
  errs.push(...errors);
  // a warning about an accent/phrase word means the screen and the voice disagree: not safe here
  errs.push(...warnings.filter((w) => /accent word|phrase word/.test(w)));
  if (tooLong(sc.headline, CAP.headline)) errs.push(`headline longer than ${CAP.headline} characters`);
  if (tooLong(sc.phrase, CAP.phrase)) errs.push(`phrase longer than ${CAP.phrase} characters`);
  if (sc.phrase && wc(sc.phrase) > 6) errs.push('phrase longer than 6 words');
  (sc.cols || []).flat().forEach((n) => { if (tooLong(n && n.text, CAP.node)) errs.push(`map node "${n.text}" too long`); });
  if (Array.isArray(sc.cols) && sc.cols.some((col) => !Array.isArray(col) || col.length > 3)) errs.push('a map column must be a list of at most 3 nodes');
  (sc.kids || []).forEach((k) => {
    if (tooLong(k && k.text, CAP.kid)) errs.push(`tree row "${k.text}" too long`);
    if ((k && k.fields || []).length > 2) errs.push('a tree row shows at most 2 fields');
    (k && k.fields || []).forEach((f) => { if (tooLong(f && f.v, CAP.field) || tooLong(f && f.k, CAP.field)) errs.push('a tree field is too long'); });
  });
  [sc.left, sc.right].forEach((side) => {
    if (!side) return;
    if (tooLong(side.title, CAP.label)) errs.push('a compare title is too long');
    if ((side.rows || []).length > 4) errs.push('a compare side shows at most 4 rows');
    (side.rows || []).forEach((r) => { if (tooLong(r, CAP.row)) errs.push('a compare row is too long'); });
  });
  if ((sc.bars || []).length > 6) errs.push('at most 6 bars');
  (sc.bars || []).forEach((b) => { if (tooLong(b && b.label, CAP.label)) errs.push('a bar label is too long'); });
  if ((sc.items || []).length > 6) errs.push('at most 6 recap items');
  (sc.items || []).forEach((it) => { if (tooLong(it && it.text, CAP.item)) errs.push('a recap item is too long'); });
  (sc.layers || []).forEach((L) => { if (tooLong(L && L.text, CAP.layer)) errs.push('a layer label is too long'); });
  // E18: a number on screen must be said in the chapter
  const said = new Set(numbersIn(spoken));
  for (const s of shownStrings(sc)) for (const n of numbersIn(s)) if (!said.has(n)) errs.push(`shows ${n}, which the narration never says`);
  return [...new Set(errs)];
}

/** E6: the safe scene: chapter title on top, the opening words of the line said word by word. */
export function fallbackScene(chapterTitle, line) {
  const firstClause = String(line || '').split(/[,;:.!?—–]/)[0];
  // the END of the clause carries its point ("…press send"), so a long clause keeps its last
  // words, never a cut-off start; a fragment never opens on a filler word
  let words = firstClause.split(/\s+/).filter(Boolean);
  if (words.length > 6) words = words.slice(-6);
  while (words.length > 2 && (FILLER.has(norm(words[0])) || words.join(' ').length > CAP.phrase)) words.shift();
  const headline = String(chapterTitle || '').slice(0, CAP.headline).trim() || 'Next';
  const scene = { t: 'title', headline };
  if (words.length) scene.phrase = words.join(' ').replace(/["“”]/g, '');
  return scene;
}

/** Keep only fields the renderer knows for the type; drop anything the brain wrote as narration. */
export function sanitiseScene(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const t = String(r.t || r.type || '');
  const spec = SCENE_TYPES[t];
  if (!spec) return { t };
  const out = { t };
  for (const k of [...spec.required, ...spec.optional]) if (r[k] !== undefined && k !== 'kicker') out[k] = r[k];
  return out;
}

// ---------------------------------------------------------------- the brain prompt

export function editorialChapterPrompt(sk, groups, { index = 0, total = 1, brand = '', niche = '', errors = [] } = {}) {
  const list = groups.map((g, i) => `S${i + 1}: ${g.join(' ')}`).join('\n');
  return `You design the visuals for a white, editorial explainer video${brand ? ` for the channel "${brand}"` : ''}${niche ? ` (${niche})` : ''}.
Chapter ${index + 1} of ${total}: "${sk.title}".
The narration is FIXED. Below, each scene S<n> is what the voice says while that scene is on screen. Never rewrite it.

${list}

For EVERY scene pick ONE type and fill its fields. Types:
- title: { "headline", "accent"?, "phrase"? } — a statement. "phrase" = 2–6 words copied EXACTLY, in order, from that scene's narration; they appear word by word on the voice.
- map: { "headline", "accent"?, "colLabels"?: [4 short], "cols": [[node]...] (2–4 columns, 1–3 nodes each), "links": [[col,row,col,row]...] } — parts and how something travels between them. node = { "text" (≤22 chars), "colour", "icon" }.
- tree: { "headline", "accent"?, "root" (≤14 chars), "panel" (≤24 chars), "kids": [ { "text" (≤30), "colour", "icon", "cue"?, "fields"?: [{"k","v"}] (≤2, short), "status"? (one word) } ] (2–5) } — steps or parts inside one thing.
- compare: { "headline", "accent"?, "left": side, "right": side } — two options. side = { "title" (≤26), "colour", "icon", "cue"? (a word said when it should appear), "rows": [2–4 short rows ≤42 chars] }.
- bars: { "headline", "accent"?, "panel" (≤34), "unit"? ("ms","%","$bn"...), "bars": [ { "label" (≤26), "v" (number), "colour" } ] (2–6) } — ONLY when the narration says these numbers.
- recap: { "headline", "accent"?, "items": [ { "text" (≤24), "colour", "icon" } ] (3–6) } — a list of points.
- stack: { "headline", "accent"?, "layers": [ { "text" (≤26), "colour", "icon" } ] (2–5), "caption"? } — layers on top of each other.

Rules:
- headline: 2–6 words, sentence case, ≤46 characters. "accent" = the 1–2 key words of the headline (copied exactly from it).
- Use concrete, specific labels (real names, real quantities from the narration). NEVER show a number the narration does not say.
- Show ONLY what the narration says. Never invent an opposite, a "bad" version, an extra option, step or part the voice does not mention: a compare needs both sides SAID; a tree lists only the steps SAID.
- Mix types across the chapter; do not use the same type more than twice in a row. Prefer diagrams (map/tree/compare/bars/stack) over title.
- "cue" must be a word spoken in that scene.
- colour: one of ${COLOUR_NAMES.filter((c) => c !== 'muted').join(', ')}. icon: one of ${ICON_NAMES.join(', ')}.
${errors.length ? `\nYour previous answer had these problems — fix them:\n- ${errors.slice(0, 8).join('\n- ')}\n` : ''}
Reply with JSON only: { "scenes": [ { "n": 1, "t": "...", ...fields }, ... ] } — one entry per scene, n = 1..${groups.length}.`;
}

// ---------------------------------------------------------------- the planner

/**
 * Plan an episode. Returns { scenes: [{ title, chapter, deck, lines: [{ say }] }] } — `lines` is
 * what the shared voice step reads; `deck` is the CxbDeck scene (its `line` = the words, verbatim).
 * Never throws for a chapter: a scene that cannot be made safe becomes the fallback (E6/E7).
 */
export async function planEditorial(skeleton, { call, brand = '', niche = '', attempts = 2, log = () => {}, sceneGapMs = 0, outageWaitMs = 0, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const scenes = [];
  let fallbacks = 0;
  for (let i = 0; i < skeleton.length; i++) {
    const sk = skeleton[i];
    if (i > 0 && sceneGapMs) await sleep(sceneGapMs);
    const groups = groupSentences(sk.sentences);
    const spoken = [sk.title, ...sk.sentences].join(' ');
    let best = null; // { built, bad }
    let errors = [];
    for (let a = 1, blanks = 0; a <= attempts && !(best && best.bad === 0);) {
      let raw = null;
      try { raw = await call(editorialChapterPrompt(sk, groups, { index: i, total: skeleton.length, brand, niche, errors })); } catch { raw = null; }
      if (!raw || !Array.isArray(raw.scenes)) {
        if (blanks >= 2) break;
        blanks++;
        if (outageWaitMs) { log(`[editorial] chapter ${i + 1}: no provider answered — waiting ${Math.round((outageWaitMs * blanks) / 1000)}s`); await sleep(outageWaitMs * blanks); }
        continue;
      }
      a++;
      const byN = new Map(raw.scenes.map((s, k) => [Number.isFinite(+(s && s.n)) ? +s.n : k + 1, s]));
      errors = [];
      const built = groups.map((g, k) => {
        const line = g.join(' ');
        const sc = { ...sanitiseScene(byN.get(k + 1)), line };
        const probs = sceneProblems(sc, spoken);
        if (probs.length) { errors.push(`S${k + 1}: ${probs[0]}`); return { sc: { ...fallbackScene(sk.title, line), line }, ok: false }; }
        return { sc, ok: true };
      });
      const bad = built.filter((b) => !b.ok).length;
      if (!best || bad < best.bad) best = { built, bad };
      if (bad) log(`[editorial] chapter ${i + 1} attempt ${a - 1}: ${bad}/${groups.length} scene(s) unusable — ${errors[0]}`);
    }
    const final = best ? best.built.map((b) => b.sc) : groups.map((g) => ({ ...fallbackScene(sk.title, g.join(' ')), line: g.join(' ') }));
    const nFall = best ? best.bad : groups.length;
    fallbacks += nFall;
    if (!best) log(`[editorial] chapter ${i + 1}: no answer from the brain — ${groups.length} safe title scene(s)`);
    log(`[editorial] chapter ${i + 1}: ${final.map((s) => s.t).join(', ')}${nFall ? ` (${nFall} fallback)` : ''}`);
    groups.forEach((g, k) => scenes.push({ title: sk.title, chapter: i, deck: final[k], lines: g.map((say) => ({ say })) }));
  }
  return { scenes, fallbacks };
}

// ---------------------------------------------------------------- props for the renderer

/** WCAG relative luminance of #RRGGBB. */
function lum(hex) {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
export function contrast(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
/** E11: the channel's accent, darkened step by step until it reads on white (≥ min:1). */
export function readableAccent(hex, { bg = '#FFFFFF', min = 4.5, fallback = '#7C3AED' } = {}) {
  const ok = /^#[0-9a-fA-F]{6}$/.test(String(hex || ''));
  let cur = ok ? String(hex).toUpperCase() : fallback;
  for (let k = 0; k < 60 && contrast(cur, bg) < min; k++) {
    cur = '#' + [1, 3, 5].map((i) => Math.max(0, Math.round(parseInt(cur.slice(i, i + 2), 16) * 0.94)).toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  return cur;
}

/**
 * E10/E15: the CxbDeck props from a plan and its voiced timeline.
 * `lines` are buildDiagramTimeline's lines in plan order (one per `say`).
 */
export function editorialDeckProps(plan, lines, { totalMs, theme = {}, music = null, leadMs = EDITORIAL_PACING.leadMs, fps = 30 } = {}) {
  const scenes = [];
  const startsMs = [];
  let k = 0;
  for (const sc of plan.scenes) {
    const own = lines.slice(k, k + sc.lines.length);
    k += sc.lines.length;
    const startMs = Math.max(0, (own[0] ? own[0].startMs : 0) - leadMs);
    startsMs.push(startMs);
    const words = own.flatMap((l) => (l.words || []).map((w) => ({ w: w.w, t0: w.t0 + l.startMs - startMs, t1: w.t1 + l.startMs - startMs })));
    const { line, ...visual } = sc.deck;
    scenes.push({ ...visual, words });
  }
  const starts = startsMs.map((ms) => ms / 1000);
  const durs = startsMs.map((ms, i) => ((i + 1 < startsMs.length ? startsMs[i + 1] : totalMs) - ms) / 1000);
  return {
    template: 'editorial-deck', fps, scenes, starts, durs,
    lines: lines.map((l) => ({ startMs: l.startMs, ms: l.ms, audio: l.audio })),
    music, theme,
  };
}
