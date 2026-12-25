// The seam that lets the white-editorial deck become a template.
//
// A deck is data: an ordered array of scenes, each with a type and the fields that type needs.
// Today this plan is hand-written (longvideo/demo/plan.json). When the template goes live, an
// LLM writes the same JSON from a script, and this validator is what stops a bad plan from
// reaching the renderer — a missing field becomes a message here, not a blank frame at 2 a.m.

/**
 * Every scene type the CxbDeck composition knows, with the fields it cannot do without.
 * Common optional fields: `accent` (the headline word(s) drawn violet; default the last word) and,
 * on any list element, `cue` (the spoken word it appears on; default the first content word of
 * its text). `kicker` is still accepted but no longer drawn: the reference has none.
 */
export const SCENE_TYPES = {
  title: { required: ['headline'], optional: ['accent', 'phrase', 'phraseAccent', 'sub'] },
  map: { required: ['headline', 'cols'], optional: ['accent', 'colLabels', 'links', 'legend'] },
  tree: { required: ['headline', 'root', 'kids'], optional: ['accent', 'panel', 'panelIcon'] },
  mockup: { required: ['headline'], optional: ['accent', 'url', 'brand', 'blurb', 'email', 'password', 'cta', 'ctaCue', 'ctaDone', 'result'] },
  compare: { required: ['headline', 'left', 'right'], optional: ['accent'] },
  bars: { required: ['headline', 'bars'], optional: ['accent', 'panel', 'unit'] },
  recap: { required: ['headline', 'items'], optional: ['accent'] },
  three: { required: ['headline', 'layers'], optional: ['accent', 'caption'] },
  stack: { required: ['headline', 'layers'], optional: ['accent', 'caption'] },
  end: { required: ['headline'], optional: ['sub'] },
  // the HOOK scene: big step cards, a token travelling card to card on the voice, an optional counter
  flow: { required: ['headline', 'steps'], optional: ['accent', 'token', 'counter'] },
  // E26: who pays whom — nodes placed by the renderer (hub or oval), curved arrows with labels, moving coins
  web: { required: ['headline', 'nodes', 'edges'], optional: ['accent'] },
  // E27: what one thing costs, line by line, on a paper receipt; optional total and payer
  receipt: { required: ['headline', 'title', 'lines'], optional: ['accent', 'total', 'payer'] },
  // E29: a share — a big number beside a grid of `of` dots, `count` of them filled on the voice
  dots: { required: ['headline', 'count', 'of', 'value', 'label'], optional: ['accent', 'source', 'colour'] },
  // E30: a person's exact words, appearing on the voice, with initials, name, year and source
  quote: { required: ['headline', 'quote', 'who'], optional: ['accent', 'role', 'year', 'source', 'accentWords'] },
  // E33: dated events on a line, each appearing on its spoken date
  timeline: { required: ['headline', 'events'], optional: ['accent'] },
  // E35: where an amount goes — a total bar, ribbons sized from each part's own stated value
  split: { required: ['headline', 'total', 'parts'], optional: ['accent'] },
  // E36: a reported sentence on a redrawn (never real-outlet) news page, highlighted on the voice
  news: { required: ['headline', 'sentence', 'source'], optional: ['accent', 'title', 'points'] },
  // E38: usage adding up — rows land in a terminal window while a meter counts to the stated total
  meter: { required: ['headline', 'title', 'rows', 'meter'], optional: ['accent', 'colour'] },
  // spec 2026-12-25-gsap-motion-scenes.md — planned only when a template asks (doc_presentation.motion_scenes)
  // something leaves one place and reaches 2–4 others
  fanout: { required: ['headline', 'origin', 'targets'], optional: ['accent', 'carries'] },
  // a route that bends around someone who gets nothing; optional return loop
  bypass: { required: ['headline', 'origin', 'skipped', 'target'], optional: ['accent', 'back', 'carries'] },
  // 1–2 lines that dip and rise, or only rise; always marked "Illustration" by the renderer
  trend: { required: ['headline', 'lines'], optional: ['accent'] },
};
/** The shapes a trend line can draw. */
export const TREND_SHAPES = ['dip-rise', 'rise'];

/** Colour names the renderer understands. Anything else silently falls back to ink. */
export const COLOUR_NAMES = ['violet', 'blue', 'green', 'orange', 'fuchsia', 'red', 'ink', 'muted'];

/** Icon names the renderer ships. Unknown names fall back to a box. */
export const ICON_NAMES = ['browser', 'gateway', 'shield', 'database', 'mail', 'key', 'lock', 'cookie', 'clock', 'check', 'alert', 'user', 'box', 'zap', 'layers', 'coin', 'bank'];

const isStr = (v) => typeof v === 'string' && v.trim().length > 0;

/**
 * Check a plan. Returns { ok, errors, warnings } — errors must stop the build.
 * @param {{scenes?: any[]}} plan
 */
export function validatePlan(plan) {
  const errors = [];
  const warnings = [];
  if (!plan || typeof plan !== 'object') return { ok: false, errors: ['plan is not an object'], warnings };
  const scenes = plan.scenes;
  if (!Array.isArray(scenes) || scenes.length === 0) {
    return { ok: false, errors: ['plan.scenes must be a non-empty array'], warnings };
  }

  scenes.forEach((s, i) => {
    const at = `scene ${i + 1}${s && s.t ? ` (${s.t})` : ''}`;
    if (!s || !s.t) { errors.push(`${at}: missing "t"`); return; }
    const spec = SCENE_TYPES[s.t];
    if (!spec) { errors.push(`${at}: unknown type "${s.t}" — use one of ${Object.keys(SCENE_TYPES).join(', ')}`); return; }

    for (const f of spec.required) {
      const v = s[f];
      if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) {
        errors.push(`${at}: missing required field "${f}"`);
      }
    }
    if (!isStr(s.line)) warnings.push(`${at}: no "line" — the scene will be silent`);
    const wordsOf = (txt) => String(txt).toLowerCase().split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
    if (s.accent && isStr(s.headline)) {
      const hw = wordsOf(s.headline);
      wordsOf(s.accent).forEach((w) => { if (!hw.includes(w)) warnings.push(`${at}: accent word "${w}" is not in the headline`); });
    }
    if (s.phrase && isStr(s.line)) {
      const lw = wordsOf(s.line);
      wordsOf(s.phrase).forEach((w) => { if (!lw.includes(w)) warnings.push(`${at}: phrase word "${w}" is never spoken — it lands on a fixed beat, not the voice`); });
    }

    // type-specific shape checks
    const colours = (list, where) => {
      if (!Array.isArray(list)) return;
      list.forEach((x, k) => {
        if (x && x.colour && !COLOUR_NAMES.includes(x.colour)) errors.push(`${at}: ${where}[${k}].colour "${x.colour}" is not one of ${COLOUR_NAMES.join(', ')}`);
        if (x && x.icon && !ICON_NAMES.includes(x.icon)) warnings.push(`${at}: ${where}[${k}].icon "${x.icon}" is unknown — a box will be drawn`);
      });
    };

    if (s.t === 'map') {
      const cols = Array.isArray(s.cols) ? s.cols : [];
      if (cols.length > 4) warnings.push(`${at}: ${cols.length} columns — the layout is built for 4`);
      cols.forEach((col, k) => colours(col, `cols[${k}]`));
      (s.links || []).forEach((l, k) => {
        if (!Array.isArray(l) || l.length !== 4) { errors.push(`${at}: links[${k}] must be [col,row,col,row]`); return; }
        const [c1, r1, c2, r2] = l;
        if (!cols[c1] || !cols[c1][r1]) errors.push(`${at}: links[${k}] points at a node that does not exist (${c1},${r1})`);
        if (!cols[c2] || !cols[c2][r2]) errors.push(`${at}: links[${k}] points at a node that does not exist (${c2},${r2})`);
      });
      colours(s.legend, 'legend');
    }
    if (s.t === 'tree') {
      const kids = Array.isArray(s.kids) ? s.kids : [];
      if (kids.length > 5) errors.push(`${at}: ${kids.length} children — the tree layout holds 5`);
      colours(kids, 'kids');
    }
    if (s.t === 'three' || s.t === 'stack') {
      const layers = Array.isArray(s.layers) ? s.layers : [];
      if (layers.length > 5) errors.push(`${at}: ${layers.length} layers — the 3D stack holds 5`);
      colours(layers, 'layers');
    }
    if (s.t === 'compare') colours([s.left, s.right], 'side');
    if (s.t === 'flow') {
      const steps = Array.isArray(s.steps) ? s.steps : [];
      if (steps.length < 3 || steps.length > 5) errors.push(`${at}: a flow shows 3–5 steps, got ${steps.length}`);
      steps.forEach((st, k) => { if (!isStr(st && st.text)) errors.push(`${at}: steps[${k}] needs "text"`); });
      colours(steps, 'steps');
      if (s.counter !== undefined) {
        if (!s.counter || !(Number(s.counter.v) > 0)) errors.push(`${at}: counter.v must be a positive number`);
        if (s.counter && !isStr(s.counter.label)) errors.push(`${at}: counter needs a "label"`);
      }
      if (s.token !== undefined && !(s.token && isStr(s.token.text))) errors.push(`${at}: token needs "text"`);
    }
    if (s.t === 'bars') {
      (s.bars || []).forEach((b, k) => {
        if (!(Number(b && b.v) > 0)) errors.push(`${at}: bars[${k}].v must be a positive number`);
      });
      colours(s.bars, 'bars');
    }
    if (s.t === 'web') {
      const nodes = Array.isArray(s.nodes) ? s.nodes : [];
      const edges = Array.isArray(s.edges) ? s.edges : [];
      if (nodes.length < 3 || nodes.length > 6) errors.push(`${at}: a web shows 3–6 nodes, got ${nodes.length}`);
      if (edges.length < 2 || edges.length > 7) errors.push(`${at}: a web shows 2–7 edges, got ${edges.length}`);
      nodes.forEach((nd, k) => { if (!isStr(nd && nd.text)) errors.push(`${at}: nodes[${k}] needs "text"`); });
      colours(nodes, 'nodes');
      edges.forEach((e, k) => {
        const ok = (v) => Number.isInteger(v) && v >= 0 && v < nodes.length;
        if (!e || !ok(e.from) || !ok(e.to)) errors.push(`${at}: edges[${k}] points at a missing node (nodes are numbered 0–${Math.max(0, nodes.length - 1)})`);
        else if (e.from === e.to) errors.push(`${at}: edges[${k}] goes from a node to itself`);
        if (!isStr(e && e.label)) errors.push(`${at}: edges[${k}] needs a "label" (what moves)`);
      });
    }
    if (s.t === 'receipt') {
      const lines = Array.isArray(s.lines) ? s.lines : [];
      if (lines.length < 2 || lines.length > 6) errors.push(`${at}: a receipt shows 2–6 lines, got ${lines.length}`);
      lines.forEach((l, k) => { if (!isStr(l && l.label) || !isStr(l && l.value)) errors.push(`${at}: lines[${k}] needs "label" and "value"`); });
      if (s.total !== undefined && !(s.total && isStr(s.total.label) && isStr(s.total.value))) errors.push(`${at}: total needs "label" and "value"`);
      if (s.payer !== undefined && !(s.payer && isStr(s.payer.text))) errors.push(`${at}: payer needs "text"`);
      if (s.payer) colours([s.payer], 'payer');
    }
    if (s.t === 'dots') {
      const count = Number(s.count), of = Number(s.of);
      if (!Number.isInteger(of) || of < 4 || of > 100) errors.push(`${at}: "of" must be a whole number from 4 to 100, got ${s.of}`);
      if (!Number.isInteger(count) || count < 1) errors.push(`${at}: "count" must be a whole number of at least 1, got ${s.count}`);
      else if (Number.isInteger(of) && count > of) errors.push(`${at}: "count" (${count}) is more than "of" (${of})`);
      if (s.colour && !COLOUR_NAMES.includes(s.colour)) errors.push(`${at}: colour "${s.colour}" is not one of ${COLOUR_NAMES.join(', ')}`);
    }
    if (s.t === 'meter') {
      const rows = Array.isArray(s.rows) ? s.rows : [];
      if (rows.length < 2 || rows.length > 6) errors.push(`${at}: a meter shows 2–6 rows, got ${rows.length}`);
      rows.forEach((r, k) => { if (!isStr(r && r.label) || !isStr(r && r.value)) errors.push(`${at}: rows[${k}] needs "label" and "value"`); });
      if (!(s.meter && isStr(s.meter.value) && isStr(s.meter.label))) errors.push(`${at}: meter needs "label" and "value" (the total said)`);
      if (s.colour && !COLOUR_NAMES.includes(s.colour)) errors.push(`${at}: colour "${s.colour}" is not one of ${COLOUR_NAMES.join(', ')}`);
    }
    if (s.t === 'split') {
      const parts = Array.isArray(s.parts) ? s.parts : [];
      if (parts.length < 2 || parts.length > 5) errors.push(`${at}: a split shows 2–5 parts, got ${parts.length}`);
      parts.forEach((p, k) => { if (!isStr(p && p.label) || !isStr(p && p.value)) errors.push(`${at}: parts[${k}] needs "label" and "value"`); });
      colours(parts, 'parts');
      if (!(s.total && isStr(s.total.value))) errors.push(`${at}: total needs a "value" (the amount said)`);
    }
    if (s.t === 'news') {
      const points = s.points === undefined ? [] : s.points;
      if (!Array.isArray(points) || points.length > 2) errors.push(`${at}: a news page shows 0–2 points`);
      else { points.forEach((p, k) => { if (!isStr(p && p.text)) errors.push(`${at}: points[${k}] needs "text"`); }); colours(points, 'points'); }
    }
    if (s.t === 'timeline') {
      const events = Array.isArray(s.events) ? s.events : [];
      if (events.length < 3 || events.length > 6) errors.push(`${at}: a timeline shows 3–6 events, got ${events.length}`);
      events.forEach((ev, k) => {
        if (!isStr(ev && ev.date)) errors.push(`${at}: events[${k}] needs a "date"`);
        if (!isStr(ev && ev.text)) errors.push(`${at}: events[${k}] needs "text"`);
      });
    }
    if (s.t === 'quote') {
      if (s.year !== undefined && !/^\d{4}$/.test(String(s.year))) errors.push(`${at}: "year" must be 4 digits`);
      if (s.accentWords !== undefined) {
        const qw = wordsOf(s.quote || '');
        if (!Array.isArray(s.accentWords) || s.accentWords.length > 3) errors.push(`${at}: "accentWords" is a list of at most 3 words`);
        else s.accentWords.forEach((w) => { if (!qw.includes(wordsOf(w)[0])) errors.push(`${at}: accent word "${w}" is not in the quote`); });
      }
    }
    // the motion scenes: every card needs its text, every colour must be known
    const card = (x, where) => { if (!isStr(x && x.text)) errors.push(`${at}: ${where} needs "text"`); };
    if (s.t === 'fanout') {
      const targets = Array.isArray(s.targets) ? s.targets : [];
      if (targets.length < 2 || targets.length > 4) errors.push(`${at}: a fanout shows 2–4 targets, got ${targets.length}`);
      targets.forEach((g, k) => card(g, `targets[${k}]`));
      card(s.origin, 'origin');
      colours(targets, 'targets');
      colours([s.origin], 'origin');
    }
    if (s.t === 'bypass') {
      for (const f of ['origin', 'skipped', 'target']) { card(s[f], f); colours([s[f]], f); }
      if (s.back != null) card(s.back, 'back');
    }
    if (s.t === 'trend') {
      const lines = Array.isArray(s.lines) ? s.lines : [];
      if (lines.length < 1 || lines.length > 2) errors.push(`${at}: a trend shows 1–2 lines, got ${lines.length}`);
      lines.forEach((l, k) => {
        card(l, `lines[${k}]`);
        if (l && !TREND_SHAPES.includes(l.shape)) errors.push(`${at}: lines[${k}].shape must be "dip-rise" or "rise"`);
        if (l && l.low != null && l.shape !== 'dip-rise') errors.push(`${at}: lines[${k}] has a "low" label — only a "dip-rise" line has a low point`);
      });
      colours(lines, 'lines');
    }
    if (s.t === 'recap') {
      if ((s.items || []).length > 8) warnings.push(`${at}: ${s.items.length} recap items — 6 reads best`);
      colours(s.items, 'items');
    }
  });

  return { ok: errors.length === 0, errors, warnings };
}

/** Fill in the small things a writer should not have to type. Returns a new plan. */
export function normalisePlan(plan) {
  const scenes = (plan.scenes || []).map((s) => ({ ...s }));
  return { ...plan, template: plan.template || 'cxb-deck', scenes };
}
