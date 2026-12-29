// The Money Page, planning half (docs/superpowers/specs/2026-12-29-money-page-template.md, MP14–MP18). Pure.
// sentences + scenes → scenes whose every part has the second its word is spoken. One function reads a scene for the check and for the
// film, so what passes the check is what is drawn. A number may be shown only when the script says it.
import { timedWords } from './word-motion.mjs';
import { ICONS, SMALL_WORDS } from './word-pictures.mjs';
import { iconFor, isSpoken, numbersIn } from './simple-plan.mjs';

export const isPageTemplate = (meta) => meta?.doc_presentation?.style === 'page';
export const hasPageShorts = (meta) => meta?.short_presentation?.style === 'page';
export const PAGE = Object.freeze({ fps: 30, early: 0.06, maxSay: 6, still: 4.5, film: 9 });
export const PAGE_KINDS = Object.freeze(['film', 'words', 'split', 'list', 'swap', 'page', 'sum', 'calc', 'piles', 'order', 'grow', 'bars', 'big', 'dates', 'ask']);
export const PAGE_ICONS = Object.freeze([...ICONS]);

const split = (s) => String(s ?? '').split(/\s+/).filter(Boolean);
const bare = (w) => String(w || '').toLowerCase().replace(/[’]/g, "'").replace(/^[^\p{L}\p{N}$]+|[^\p{L}\p{N}%]+$/gu, '');
const r2 = (x) => Math.round(x * 100) / 100;
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');

/** Made-up times for a check without a voice: about the pace of the real one. */
export function dryLines(says, { start = 0.9 } = {}) {
  let at = start * 1000;
  return says.map((say, i) => {
    let t = 0; const words = split(say).filter((x) => /[\p{L}\p{N}&]/u.test(x)).map((w) => { const d = 170 + 32 * w.length + (/\d/.test(w) ? 260 : 0); const x = { w, t0: t, t1: t + d - 30 }; t += d + (/[,;:]$/.test(w) ? 160 : 0); return x; });
    const line = { si: 0, i, say, startMs: Math.round(at), ms: t, words }; at += t + (/\?["”]?$/.test(say) ? 500 : 340); return line;
  });
}
export const lineWords = (lines) => lines.map((l) => timedWords(l.say, l.words, l.startMs));

/** The moment a cue is spoken: "phrase", or "3:phrase" for sentence 3 of the part. Exact words only; null = not spoken there. */
export function cueTime(cue, sent, a, b, after = -1) {
  const m = /^(\d+):(.*)$/s.exec(String(cue ?? '')); const want = split(m ? m[2] : cue).map(bare).filter(Boolean);
  const from = m ? Number(m[1]) - 1 : a; const to = m ? from : b;
  if (from < a || to > b) return null;
  if (!want.length) return m ? sent[from][0].t : null;
  const toks = sent.slice(from, to + 1).flat(); let first = null;
  for (let i = 0; i + want.length <= toks.length; i++) if (want.every((w, k) => bare(toks[i + k].w) === w)) { if (toks[i].t >= after - 0.001) return toks[i].t; first ??= toks[i].t; }
  return m ? first : null;
}

const LIMIT = { tag: 26, row: 30, label: 26, swap: 34, stamp: 16, big: 26, head: 18, order: 14, dates: 24, calc: 16, sum: 22 };
/**
 * One scene → { scene, why }. raw.s = [first, last] sentence of the part (from 1). ctx: { sent, says, script (all sentences), lines (the page),
 * filled (Map of page lines already filled) }. trusted: written and read by us; otherwise every word shown must be spoken in its sentences.
 */
export function readPageScene(raw, ctx, { trusted = false } = {}) {
  const why = []; const no = (x) => { why.push(x); return undefined; };
  const a = Number(raw?.s?.[0]) - 1; const b = Number(raw?.s?.[1] ?? raw?.s?.[0]) - 1; const { sent, says } = ctx;
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < a || b >= says.length) return { scene: null, why: ['its sentences do not exist'] };
  if (!PAGE_KINDS.includes(raw.kind)) return { scene: null, why: [`unknown kind ${raw.kind}`] };
  if (b - a + 1 > PAGE.maxSay) no(`more than ${PAGE.maxSay} sentences`);
  const mine = says.slice(a, b + 1); const known = numbersIn(split((ctx.script || says).join(' ')));
  let last = -1;
  const at = (cue, name, { free = false } = {}) => { const t = cueTime(cue, sent, a, b, free ? -1 : last); if (t === null) { no(`${name}: "${cue}" is not spoken there${free ? '' : ' (or comes too early)'}`); return 0; } if (!free) last = t; return r2(Math.max(0, t - PAGE.early)); };
  const text = (x, max, name) => {
    const s = String(x ?? '').replace(/\s+/g, ' ').trim();
    if (!s) { no(`${name}: no text`); return ''; }
    if (s.length > max) no(`${name}: "${s}" is longer than ${max} letters`);
    if (/[<>{}[\]|_#*]/.test(s)) no(`${name}: "${s}" has a sign that is not allowed`);
    for (const x2 of numbersIn(split(s))) if (!(trusted && x2.n === 0) && !known.some((y) => y.n === x2.n && (!x2.unit || !y.unit || x2.unit === y.unit))) no(`${name}: the number in "${s}" is never spoken`);
    if (!trusted && !isSpoken(s, mine)) no(`${name}: "${s}" is not spoken there`);
    return s;
  };
  const num = (n, name) => { if (!Number.isFinite(n)) no(`${name}: needs a number`); else if (!known.some((y) => y.n === Math.abs(n))) no(`${name}: ${n} is never spoken`); return n; };
  const icon = (x, name) => { if (x === undefined) return undefined; if (!PAGE_ICONS.includes(x)) { if (trusted) no(`${name}: icon "${x}" does not exist`); return undefined; } return x; };
  const rows = (list, [lo, hi], max, name, more = () => ({}), opt = {}) => { const l = Array.isArray(list) ? list : []; if (l.length < lo || l.length > hi) no(`${name}: ${lo} to ${hi} needed, ${l.length} given`); return l.slice(0, hi).map((r, k) => ({ text: text(r?.text, max, `${name} ${k + 1}`), t: at(r?.on, `${name} ${k + 1}`, opt), ...(icon(r?.icon, `${name} ${k + 1}`) ? { icon: r.icon } : {}), ...(r?.hl ? { hl: true } : {}), ...more(r, k) })); };
  const label = (max = LIMIT.label) => (raw.label ? { label: text(raw.label, max, 'label'), lt: at(raw.on ?? `${a + 1}:`, 'label') } : {});
  const stamp = () => (raw.stamp ? { note: { text: text(raw.stamp.text, LIMIT.stamp, 'stamp'), t: at(raw.stamp.on, 'stamp') } } : {});
  // the spoken sentence in big letters; `say` = its number in the part, `skip` = leave out its first words
  const words = () => { const n = Number(raw.say) - 1; if (!(n >= a && n <= b)) { no('say: that sentence is not in this scene'); return {}; } const w = sent[n].slice(raw.skip || 0).map((x, k) => ({ w: k ? x.w : x.w.replace(/^\p{Ll}/u, (c) => c.toUpperCase()), t: r2(x.t) })); if (w.length < 1 || w.length > 18) no(`say: ${w.length} words (1 to 18 fit)`); const hot = raw.hot ? bare(raw.hot) : ''; if (hot && !w.some((x) => bare(x.w) === hot)) no(`hot: "${raw.hot}" is not in that sentence`); return { words: w, ...(hot ? { hot } : {}) }; };
  const film = () => { const q = String(raw.q || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim(); if (split(q).length < 2 || split(q).length > 6) no('q: 2 to 6 plain words for the film search'); return { q, ...(raw.pin ? { pin: Number(raw.pin) } : {}) }; };
  const s = { kind: raw.kind, a, b };
  switch (raw.kind) {
    case 'film': Object.assign(s, film(), raw.say ? words() : {}); last = -1; if (raw.tags) s.tags = rows(raw.tags, [1, 3], LIMIT.tag, 'tag'); if (!trusted && !s.words && !s.tags) no('a film needs words or tags'); break;
    case 'words': Object.assign(s, label(), words()); break;
    case 'split': Object.assign(s, film(), label()); s.rows = rows(raw.rows, [1, 4], LIMIT.row, 'row'); break;
    case 'list': Object.assign(s, label()); s.rows = rows(raw.rows, [2, 5], LIMIT.row, 'row'); break;
    case 'ask': Object.assign(s, label()); s.rows = rows(raw.rows, [1, 4], LIMIT.row, 'row'); break;
    case 'swap': s.old = text(raw.old, LIMIT.swap, 'old'); s.ot = at(raw.on, 'old'); s.xt = at(raw.cross, 'cross'); s.now = text(raw.now, LIMIT.swap, 'now'); s.nt = at(raw.nowOn, 'now'); break;
    case 'piles': s.tags = rows(raw.heads, [2, 2], LIMIT.head, 'head', undefined, { free: true }); s.rows = rows(raw.rows, [1, 8], LIMIT.head, 'row', (r) => ({ n: r?.n === 1 ? 1 : 0 }), { free: true }); for (const k of [0, 1]) if (s.rows.filter((r) => r.n === k).length > 4) no('a pile holds 4 rows'); break;
    case 'sum': {
      s.rows = rows(raw.rows, [2, 6], LIMIT.sum, 'row', (r, k) => ({ n: num(Number(r?.n), `row ${k + 1}`) })); s.unit = raw.unit === '' ? '' : raw.unit === '%' ? '%' : '$';
      const n = s.rows.map((r) => r.n); const left = n.slice(0, -1).reduce((x, y) => x + y, 0); if (Math.abs(left - n.at(-1)) > 0.011) no(`the sum is wrong: ${n.slice(0, -1).join(' + ')} is ${r2(left)}, not ${n.at(-1)}`);
      Object.assign(s, stamp()); break;
    }
    case 'calc': { // [{ value, text?, on }] with `ops` between them; the last one is the result
      const list = Array.isArray(raw.rows) ? raw.rows : []; const ops = Array.isArray(raw.ops) ? raw.ops : [];
      if (list.length < 3 || list.length > 4 || ops.length !== list.length - 2 || ops.some((o) => !['×', '÷', '+', '−'].includes(o))) no('calc: 3 or 4 rows, one of × ÷ + − between all but the last');
      s.ops = ops; s.rows = list.map((r, k) => ({ value: text(r?.value, 12, `value ${k + 1}`), t: at(r?.on, `value ${k + 1}`), ...(r?.text ? { text: text(r.text, LIMIT.calc, `row ${k + 1}`) } : {}) }));
      const v = s.rows.map((r) => { const x = numbersIn(split(r.value))[0]; return x ? (x.unit === '%' ? x.n / 100 : x.n) : /^(one|1)$/i.test(r.value) ? 1 : NaN; });
      const got = ops.reduce((x, o, k) => (o === '×' ? x * v[k + 1] : o === '÷' ? x / v[k + 1] : o === '+' ? x + v[k + 1] : x - v[k + 1]), v[0]); const res = v.at(-1);
      if (!Number.isFinite(got) || Math.abs(got - res) > Math.max(raw.about ? Math.abs(res) * 0.03 : 0, 0.011)) no(`calc: ${r2(got)}, not ${res}${raw.about ? '' : ' (about: true allows 3%)'}`); if (raw.about) s.about = true; break;
    }
    case 'order': Object.assign(s, label()); s.rows = rows(raw.rows, [2, 4], LIMIT.order, 'row', (r) => (r?.fill ? { fill: { text: text(r.fill.text, 8, 'fill'), t: at(r.fill.on, 'fill', { free: true }) } } : {}), { free: true }); if (raw.move) s.mt = at(raw.move, 'move', { free: true }); break;
    case 'grow': s.each = num(Number(raw.each), 'each'); s.times = num(Number(raw.times), 'times'); num(s.each * s.times, 'result'); if (!(s.times >= 2 && s.times <= 60 && Number.isInteger(s.times))) no('times: 2 to 60'); s.unit = text(raw.unit, 10, 'unit'); s.t0 = at(raw.on, 'start'); s.t1 = at(raw.run, 'run'); s.t2 = at(raw.end, 'end'); break;
    case 'bars': Object.assign(s, label()); s.rows = rows(raw.rows, [2, 4], LIMIT.big, 'row', (r, k) => ({ n: num(Number(r?.n), `row ${k + 1}`) })); s.unit = ['$', '%'].includes(raw.unit) ? raw.unit : ''; if (s.rows.some((r) => !(r.n >= 0))) no('bars: no amounts under zero'); break;
    case 'big': s.rows = rows(raw.rows, [1, 2], LIMIT.big, 'row', (r, k) => ({ value: text(r?.value, 12, `value ${k + 1}`) })); Object.assign(s, stamp()); break;
    case 'dates': Object.assign(s, label()); s.rows = rows(raw.rows, [1, 4], LIMIT.dates, 'row', (r, k) => { const m = String(r?.month || '').toLowerCase().slice(0, 3); const d = Number(r?.day); if (!MONTHS.includes(m)) no(`row ${k + 1}: month`); else if (!(ctx.script || says).join(' ').toLowerCase().split(/[^a-z]+/).some((w) => w.startsWith(m) && w.length > 2)) no(`row ${k + 1}: ${m} is never spoken`); if (r?.day !== undefined && (!(d >= 1 && d <= 31) || !new RegExp(`\\b${d}(st|nd|rd|th)?\\b`).test((ctx.script || says).join(' ')))) no(`row ${k + 1}: day ${r?.day} is never spoken`); return { month: m.toUpperCase(), ...(r?.day !== undefined ? { day: d } : {}) }; }); break;
    case 'page': {
      const L = ctx.lines || []; const f = ctx.filled || new Map(); if (!L.length) no('this script has no page');
      const n = raw.line === undefined ? undefined : Number(raw.line) - 1; if (n !== undefined && !L[n]) no(`the page has no line ${raw.line}`);
      if (raw.write) { const t = at(raw.write, 'write'); s.rows = L.map((_, k) => ({ text: '', t: r2(t + k * 0.24) })); }
      if (n !== undefined && raw.on) { s.focus = n; s.ft = at(raw.on, 'line'); }
      if (raw.tour) { if (raw.tour.length !== L.length) no(`tour: ${L.length} cues needed`); s.tour = raw.tour.map((c, k) => at(c, `tour ${k + 1}`)); }
      s.fill = Object.fromEntries([...f].map(([k, x]) => [k, { text: x, t: -9 }]));
      if (raw.fill) { if (n === undefined) no('fill: which line?'); else { s.fill[n] = { text: L[n]?.fill || '', t: at(raw.fill, 'fill') }; } }
      Object.assign(s, stamp()); if (!raw.write && s.focus === undefined && !raw.fill && !raw.stamp && !raw.tour) no('page: nothing happens on it (write, on, fill, stamp or tour)'); break;
    }
    default: break;
  }
  if (why.length) return { scene: null, why };
  s.from = r2(Math.max(0, sent[a][0].t - 0.12)); return { scene: s, why };
}

/** Every moment something changes in a scene; a film moves by itself. */
const BARE = new Set(['words', 'list', 'ask', 'swap', 'sum', 'calc', 'grow', 'bars', 'big', 'dates']);
export const eventsOf = (s) => [s.lt, s.ot, s.xt, s.nt, s.ft, s.mt, s.t0, s.t1, s.t2, s.note?.t, ...(s.tour || []), ...(s.words || []).map((w) => w.t), ...(s.rows || []).flatMap((r) => [r.t, r.fill?.t]), ...(s.tags || []).map((r) => r.t), ...Object.values(s.fill || {}).map((f) => f.t)].filter((t) => Number.isFinite(t) && t >= 0);

const SEARCH = [[/\b(rent|home|house|mortgage)\b/i, 'house keys hand'], [/\b(car|insurance|gas)\b/i, 'woman driving car'], [/\b(card|debt|owe|interest)\b/i, 'credit card laptop'], [/\b(bill|bills|letter|envelope)\b/i, 'opening mail table'], [/\b(food|grocer\w+|shop\w*|store|price\w*)\b/i, 'grocery store shopping'], [/\b(retire\w*|ira|401|age|older)\b/i, 'older couple kitchen table'], [/\b(tax|taxes|irs|refund)\b/i, 'paperwork calculator desk'], [/\b(save|saves|saving|savings|cushion|bank)\b/i, 'piggy bank coins'], [/\b(pay|paid|payday|paycheck|job|work\w*)\b/i, 'person working office'], [/\b(app|phone|online)\b/i, 'person using phone'], [/\b(plan|page|list|write|goal\w*)\b/i, 'writing notebook table']];
const SPARE = ['person using phone', 'writing notebook table', 'woman kitchen morning', 'counting money hands', 'city street people walking', 'coffee cup table'];
/** A scene for sentences nobody planned: the amount that is said, else film with the words. */
export function rulePageScene(says, i, turn = 0) {
  const w = split(says[i]); const x = numbersIn(w).find((n) => n.unit && !n.year); const q = SEARCH.find(([re]) => re.test(says[i]))?.[1] || SPARE[turn % SPARE.length];
  if (x && w.length <= 9 && turn % 2) { const next = w.slice(x.end).map(bare).filter((y) => y && !SMALL_WORDS.has(y)).slice(0, 2).join(' '); if (next && next.length <= LIMIT.big) return { s: [i + 1, i + 1], kind: 'big', rows: [{ value: x.text, text: next, on: w.slice(x.i, x.end).join(' ') }] }; }
  if (w.length > 18) return { s: [i + 1, i + 1], kind: 'film', q };
  return { s: [i + 1, i + 1], kind: turn % 3 === 2 && w.length <= 14 ? 'words' : 'film', ...(turn % 3 === 2 && w.length <= 14 ? {} : { q }), say: i + 1 };
}

/**
 * parts [{ key, title, says }] + scenes per part + the timed lines → { scenes, problems }. Written scenes (trusted) must cover every sentence;
 * for the AI's the bad ones are left out and the rules fill the holes.
 */
export function planPage(parts, choices, lines, total, { page = [], trusted = false } = {}) {
  const problems = []; const out = []; const filled = new Map(); const script = parts.flatMap((p) => p.says); let k = 0; let turn = 0;
  for (const [pi, part] of parts.entries()) {
    const sent = lineWords(lines.slice(k, k + part.says.length)); k += part.says.length;
    const ctx = { sent, says: part.says, script, lines: page, filled }; const list = choices[pi] || []; let next = 0;
    const put = (raw, ok) => { const r = readPageScene(raw, ctx, { trusted: ok }); if (!r.scene) return r.why; if (raw.kind === 'page' && raw.fill) filled.set(Number(raw.line) - 1, page[Number(raw.line) - 1].fill); out.push({ ...r.scene, part: pi }); return null; };
    const hole = (to) => { for (; next < to; next++) { if (trusted) problems.push(`${part.key} sentence ${next + 1}: no scene`); put(rulePageScene(part.says, next, turn++), true); } };
    for (const raw of list) {
      const a = Number(raw?.s?.[0]) - 1; const b = Number(raw?.s?.[1] ?? raw?.s?.[0]) - 1;
      if (!(a >= next && b >= a && b < part.says.length)) { problems.push(`${part.key} ${JSON.stringify(raw?.s)} ${raw?.kind}: its sentences are taken or do not exist`); continue; }
      const saved = out.length; hole(a); const why = put(raw, trusted);
      if (why) { problems.push(...why.map((w) => `${part.key} ${a + 1}-${b + 1} ${raw.kind}: ${w}`)); if (trusted) next = b + 1; else if (saved) turn++; continue; }
      next = b + 1;
    }
    hole(part.says.length);
  }
  // never an empty sheet: a scene that starts with nothing on it waits, and the picture before it stays until its first word (MP20)
  out.forEach((s, i) => { s.from = i ? s.from : 0; if (i && BARE.has(s.kind)) { const first = Math.min(...eventsOf(s)); if (first - s.from > 0.35) { s.wait = r2(first - 0.15 - s.from); s.from = r2(first - 0.15); } } if (i) out[i - 1].to = s.from; }); if (out.length) out.at(-1).to = r2(total);
  return { scenes: out, problems, filled: filled.size };
}

/** What makes a plan dull: a still moment, a film that is too long, the same kind twice, the same film twice. */
export function pageFaults(scenes, { tall = false } = {}) {
  const f = []; const seen = new Map(); const name = (s) => `part ${s.part + 1}, sentences ${s.a + 1}-${s.b + 1} (${s.kind})`;
  scenes.forEach((s, i) => {
    const len = s.to - s.from; const prev = scenes[i - 1];
    if (s.kind === 'film') { if (len > PAGE.film) f.push(`${name(s)}: ${r2(len)} s of one film`); } else { const e = [s.from, ...eventsOf(s).sort((x, y) => x - y), s.to]; for (let j = 1; j < e.length; j++) if (e[j] - e[j - 1] > PAGE.still) { f.push(`${name(s)}: nothing changes for ${r2(e[j] - e[j - 1])} s`); break; } }
    if (s.wait > 2) f.push(`${name(s)}: its first word comes ${s.wait} s late, the picture before it stays`);
    if (len < 0.9) f.push(`${name(s)}: only ${r2(len)} s`);
    if (prev && prev.kind === s.kind && s.kind !== 'film' && !(tall && s.kind === 'order')) f.push(`${name(s)}: the same kind twice in a row`);
    if (s.q) { const key = s.pin || s.q; if (seen.has(key)) f.push(`${name(s)}: the same film as ${seen.get(key)}`); seen.set(key, name(s)); }
  });
  return f;
}
export const kindsOf = (scenes) => scenes.reduce((m, s) => ({ ...m, [s.kind]: (m[s.kind] || 0) + 1 }), {});

/** The spoken words at the foot of a Short: at most five, cut where the voice pauses. */
export function pageCaptions(lines, max = 5) {
  const caps = [];
  for (const words of lineWords(lines)) { let g = []; const flush = () => { const n = Math.ceil(g.length / max); for (let q = 0; q < n; q++) { const c = g.slice(Math.round((q * g.length) / n), Math.round(((q + 1) * g.length) / n)); if (c.length) caps.push({ t: r2(c[0].t), words: c.map((x) => ({ w: x.w, t: r2(x.t) })) }); } g = []; }; for (const w of words) { g.push(w); if (/[.?!:,]["”’)]*$/.test(w.w) && g.length > 1) flush(); } if (g.length) flush(); }
  return caps;
}

// ---------------------------------------------------------------- the AI's part (scripts after the finished ones)
export function pagePrompt(part, { index = 0, total = 1, brand = '' } = {}) {
  return `You plan the pictures of a calm video about everyday money${brand ? ` by "${brand}"` : ''}. Part ${index + 1} of ${total}: "${part.title}". The narration is fixed:
${part.says.map((s, i) => `${i + 1}: ${s}`).join('\n')}

Divide ALL sentences, in order, into scenes of 1 to 3 sentences ("s":[first,last]). Kinds:
- "film": real footage. "q": 2 to 5 plain words of something a camera can film (people, hands, rooms, streets; no names, no text). Add "say": the number of the one sentence whose words appear big, or "tags": 1-3 {"text","on"}.
- "split": film beside a list: "q", "label", "on", "rows": 1-4 {"text","on","icon"}.
- "list": "label","on","rows": 2-5 {"text","on","icon"}.
- "swap": a wrong idea crossed out and the better one: "old","on","cross","now","nowOn".
- "bars": 2-4 amounts of the same kind: "unit" "$" or "%", "rows" {"text","on","n"}.
- "big": 1-2 important numbers: "rows" {"value","text","on"}.
- "words": "say": a short strong sentence shown alone in big letters.
"on", "cross", "nowOn" = one to three words copied exactly from those sentences, at which the thing appears, in the order they are spoken.
STRICT: every word and every number shown must be spoken in that scene's own sentences. Texts are at most 24 letters.
Use at least four kinds; about half are film; never the same kind twice in a row except film; never the same "q" twice.
Icons: ${PAGE_ICONS.join(', ')}
Reply with JSON only: {"scenes":[{"s":[1,1],"kind":"film","q":"woman checking phone kitchen","say":1},{"s":[2,3],"kind":"list","label":"Must pay","on":"must","rows":[{"text":"Rent","on":"rent","icon":"home"},{"text":"Food","on":"food","icon":"apple"}]}]}`;
}
const inTime = (p, ms) => { let h; return Promise.race([p, new Promise((r) => { h = setTimeout(() => r(null), ms); })]).finally(() => clearTimeout(h)); };
/** One request per part. Never throws, never holds: a silent AI leaves the part to the rules. */
export async function askPage(parts, { call = null, brand = '', log = () => {}, gapMs = 0, budgetMs = 20 * 60000, callMs = 4 * 60000, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const t0 = now(); let silent = 0; const out = [];
  for (const [i, part] of parts.entries()) {
    let scenes = [];
    if (call && silent < 2 && now() - t0 < budgetMs) {
      if (i && gapMs) await sleep(gapMs);
      let raw = null; try { raw = await inTime(call(pagePrompt(part, { index: i, total: parts.length, brand })), callMs); } catch { raw = null; }
      silent = Array.isArray(raw?.scenes) ? 0 : silent + 1; scenes = (Array.isArray(raw?.scenes) ? raw.scenes : []).filter((x) => x && !['page', 'sum', 'calc'].includes(x.kind));
      for (const s of scenes) for (const r of Array.isArray(s.rows) ? s.rows : []) if (r && !PAGE_ICONS.includes(r.icon)) { const g = split(r.text).map(iconFor).find(Boolean); if (g) r.icon = g; else delete r.icon; }
    }
    out.push(scenes); log(`[page] part ${i + 1}: ${scenes.length} scenes from the AI`);
  }
  return out;
}
/** A script without a page of its own: its chapters are the lines, ticked off one by one. */
export const pageOf = (script) => (script.page?.length ? script.page.map((l) => ({ line: l.line, fill: l.fill })) : (script.chapters || []).slice(0, 7).map((c) => ({ line: String(c.title || '').replace(/^[^:]{1,12}:\s*/, '').slice(0, 30).replace(/\s+\S*$/, (m) => (String(c.title || '').length > 30 ? '' : m)), fill: '' })));
