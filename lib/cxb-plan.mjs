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
};

/** Colour names the renderer understands. Anything else silently falls back to ink. */
export const COLOUR_NAMES = ['violet', 'blue', 'green', 'orange', 'fuchsia', 'red', 'ink', 'muted'];

/** Icon names the renderer ships. Unknown names fall back to a box. */
export const ICON_NAMES = ['browser', 'gateway', 'shield', 'database', 'mail', 'key', 'lock', 'cookie', 'clock', 'check', 'alert', 'user', 'box', 'zap', 'layers'];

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
