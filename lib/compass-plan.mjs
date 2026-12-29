// Compass Drawings, planning half (docs/superpowers/specs/2026-12-29-compass-drawings-template.md CD3–CD6, CD11, CD13–CD15). Pure.
// sentences + written scenes → scenes whose every part has the second its word is spoken, counted from the start of its PART's film
// (each part is drawn as a film of its own). One function reads a scene for the check and for the film, so what passes the check is drawn.
// The text limits and the names of the times are those of manim/compass/LIMITS.md.
import { cueTime, dryLines, kindsOf, lineWords } from './page-plan.mjs';
import { isSpoken, numbersIn } from './simple-plan.mjs';
import { diagramSkeleton } from './diagram-plan.mjs';
import { speechTimeline } from './speech-reel.mjs';

export { dryLines, kindsOf };
export const isCompassTemplate = (meta) => meta?.doc_presentation?.style === 'compass';
export const hasCompassShorts = (meta) => meta?.short_presentation?.style === 'compass';
/** lead: seconds before the first word of a part, with a title card and without; tail: after its last word. */
export const COMPASS = Object.freeze({ fps: 30, width: 1920, height: 1080, early: 0.06, still: 4.5, late: 1, maxSay: 6, leadTitle: 1.75, lead: 0.25, card: 1.5, tail: 0.75, title: 40, shortMin: 30, shortMax: 55 });
export const COMPASS_KINDS = Object.freeze(['words', 'big', 'fall', 'falls', 'bars', 'recover', 'path', 'list', 'quote', 'paper', 'talk', 'years', 'share', 'many', 'picture']);
export const COMPASS_SHAPES = Object.freeze(['three-dips', 'climb', 'crash', 'slow-back', 'bubble', 'flat']);
export const COMPASS_DRAWINGS = Object.freeze(['house', 'bank', 'mill', 'man', 'woman', 'calendar', 'light', 'coins', 'rain', 'road', 'umbrella', 'scale', 'clock']);
/** What the AI may plan: a quote, a paper and a talk are words of somebody, so only a script checked by us may have them (CD6). */
export const COMPASS_AI_KINDS = Object.freeze(COMPASS_KINDS.filter((k) => !['quote', 'paper', 'talk'].includes(k)));
/** An upright film is narrower: the limits that are smaller there. */
const TALL = Object.freeze({ 'words a': 60, 'words b': 60, 'big value': 12, 'big start': 12, 'fall label': 40, 'falls label': 40, 'bars label': 40, 'list label': 40, 'list row': 44, 'quote text': 130, 'paper title': 24, 'paper row': 24, 'paper value': 10, 'talk say': 40, 'years big': 10 });
export const SKETCH = 'a sketch, not the exact price';
export const DRAWN = 'a drawing';

const split = (s) => String(s ?? '').split(/\s+/).filter(Boolean);
const bare = (w) => String(w || '').toLowerCase().replace(/[’]/g, "'").replace(/^[^\p{L}\p{N}$]+|[^\p{L}\p{N}%]+$/gu, '');
const r2 = (x) => Math.round(x * 100) / 100;
const cut = (s, max) => { const t = String(s || '').trim(); return t.length <= max ? t : t.slice(0, max + 1).replace(/\s+\S*$/, '').slice(0, max).replace(/[\s,;:]+$/, ''); };
/** The gain, in percent, that brings a loss of x percent back. */
export const gainFor = (loss) => (100 * loss) / (100 - loss);

// ---------------------------------------------------------------- the clock
/** The parts of a script as the film counts them: [{ key, title, says, number, card }]; a chapter has a title card, the opening and the end have none. */
export const compassParts = (script) => diagramSkeleton(script).map((p) => { const n = Number(/^ch(\d+)$/.exec(p.key)?.[1]) || null; return { key: p.key, title: p.key === 'intro' ? String(script.title || p.title) : p.title, says: p.sentences, number: n, card: n ? cut(p.title, COMPASS.title) : null }; });
const leadOf = (part) => (part.number || /^ch\d+$/.test(part.key || '') ? COMPASS.leadTitle : COMPASS.lead);
const pause = (tall) => (say, o) => (o.lastOfPart ? 0 : /\?["”]?$/.test(say) ? (tall ? 0.4 : 0.48) : tall ? 0.26 : 0.34);
/** Made-up voice times, in the shape of voice-durations.json: for a check without a voice. */
export const dryDurs = (says) => dryLines(says).map((l) => ({ i: l.i, ms: l.ms, words: l.words.map((w) => ({ w: w.w, s: w.t0 / 1000, d: (w.t1 - w.t0) / 1000 })) }));
/** Voice times → { lines (seconds of the whole video), parts: [{ at, dur }], total }. A part's film is a whole number of pictures long. */
export function compassTimeline(parts, durs = dryDurs(parts.flatMap((p) => p.says)), { fps = COMPASS.fps, tall = false } = {}) {
  const by = new Map(durs.map((d) => [d.i, d])); const lines = []; const clock = []; let k = 0; let frames = 0;
  parts.forEach((part, si) => {
    const at = frames / fps; const first = k; const own = part.says.map((_, j) => ({ ...by.get(first + j), i: j }));
    const t = speechTimeline(part.says.map((say) => ({ si, say })), own, { gap: pause(tall) }); const move = (at + leadOf(part)) * 1000 - t.lines[0].startMs;
    for (const l of t.lines) lines.push({ ...l, i: first + l.i, startMs: Math.round(l.startMs + move) });
    k += part.says.length; const end = lines.at(-1); const n = Math.ceil(((end.startMs + end.ms) / 1000 + COMPASS.tail - at) * fps - 1e-6);
    clock.push({ at, dur: n / fps }); frames += n;
  });
  return { lines, parts: clock, total: frames / fps };
}

// ---------------------------------------------------------------- numbers (CD4)
// a word that means a number: "it falls by half" may be drawn as 50%
const MEANS = [[/^(half|halved|halves)$/, 50, '%'], [/^(doubles?|doubled|doubling|twice)$/, 100, '%'], [/^(quarter|quarters)$/, 25, '%'], [/^(zero|nothing)$/, 0, '']];
const saidNumbers = (says) => { const w = split(says.join(' ')); return [...numbersIn(w), ...w.map(bare).flatMap((x) => MEANS.filter(([re]) => re.test(x)).map(([, n, unit]) => ({ n, unit })))]; };
const isKnown = (x, known) => known.some((y) => y.n === x.n && (!x.unit || !y.unit || x.unit === y.unit));
const decimals = (s) => (/\d\.(\d+)/.exec(s)?.[1].length || 0);
/** Is this percent what the amounts give, to the rounding it is shown with? "half", "over 800%" and "about 145%" mean what they say. */
export function percentFits(text, real) {
  const s = String(text || ''); const m = /(\d[\d,]*(?:\.\d+)?)/.exec(s);
  if (!m) return /half/i.test(s) ? Math.abs(real - 50) <= 5 : /doubl|twice/i.test(s) ? Math.abs(real - 100) <= 5 : false;
  const n = Number(m[1].replace(/,/g, ''));
  if (/\b(over|above|more than)\b/i.test(s) || /\d%?\s*\+/.test(s)) return real >= n && real <= n * 1.15;
  if (/\b(about|almost|nearly|around)\b|~/i.test(s)) return Math.abs(real - n) <= Math.max(0.5, n * 0.03);
  return Math.abs(real - n) <= 0.5 / 10 ** decimals(m[1]) + 1e-9;
}
const amountIn = (text) => numbersIn(split(text))[0]?.n;

// ---------------------------------------------------------------- one scene
/**
 * One scene → { scene, why }. raw.s = [first, last] sentence of the part (from 1). ctx: { sent, says, script (all sentences), at (when the
 * part's film starts), tall (a Short) }. trusted: written and read by us; otherwise every word shown must be spoken in its sentences.
 * rule: made here out of the sentence itself; its cues may be seconds.
 */
export function readCompassScene(raw, ctx, { trusted = false, rule = false } = {}) {
  const why = []; const no = (x) => { why.push(x); };
  const a = Number(raw?.s?.[0]) - 1; const b = Number(raw?.s?.[1] ?? raw?.s?.[0]) - 1; const { sent, says } = ctx; const zero = ctx.at || 0;
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < a || b >= says.length) return { scene: null, why: ['its sentences do not exist'] };
  if (!COMPASS_KINDS.includes(raw.kind)) return { scene: null, why: [`unknown kind ${raw.kind}`] };
  if (!trusted && !COMPASS_AI_KINDS.includes(raw.kind)) return { scene: null, why: [`${raw.kind}: only a finished script may show somebody's words`] };
  if (b - a + 1 > COMPASS.maxSay) no(`more than ${COMPASS.maxSay} sentences`);
  const mine = says.slice(a, b + 1); const known = saidNumbers(ctx.script || says); const spokenRaw = new Set((ctx.script || says).flatMap(split).map(bare));
  let last = -1; // a word that is said twice: the one after the cue before it, else the first
  const at = (cue, name) => {
    const t = rule && Number.isFinite(cue) ? cue : (cueTime(cue, sent, a, b, last) ?? cueTime(cue, sent, a, b));
    if (t === null || !String(cue ?? '').trim()) { no(`${name}: "${cue ?? ''}" is not spoken there`); return 0; }
    last = Math.max(last, t); return r2(Math.max(0, t - zero - COMPASS.early));
  };
  const text = (x, max, name) => {
    const s = String(x ?? '').replace(/\s+/g, ' ').trim(); if (!s) { no(`${name}: no text`); return ''; }
    if (ctx.tall) max = TALL[`${raw.kind} ${name.replace(/ \d+$/, '')}`] || max;
    if (s.length > max) no(`${name}: "${s}" is longer than ${max} letters`);
    if (rule) return s;
    if (/[<>{}[\]|_#*\\]/.test(s)) no(`${name}: "${s}" has a sign that is not allowed`);
    const w = split(s); const found = numbersIn(w); const inside = new Set(found.flatMap((y) => Array.from({ length: y.end - y.i }, (_, k) => y.i + k)));
    if (found.some((y) => !isKnown(y, known)) || w.some((y, k) => /\d/.test(y) && !inside.has(k) && !spokenRaw.has(bare(y)))) no(`${name}: the number in "${s}" is never spoken`);
    if (!trusted && !isSpoken(s, mine) && !(found.length && w.every((y, k) => inside.has(k)))) no(`${name}: "${s}" is not spoken there`);
    return s;
  };
  const opt = (x, max, name, key) => (x === undefined || x === null || x === '' ? {} : { [key]: text(x, max, name) });
  const tone = (x, list, name) => { if (x === undefined) return {}; if (!list.includes(x)) { if (trusted) no(`${name}: tone "${x}" does not exist`); return {}; } return { tone: x }; };
  const list = (x, [lo, hi], name) => { const l = Array.isArray(x) ? x : []; if (l.length < lo || l.length > hi) no(`${name}: ${lo} to ${hi} needed, ${l.length} given`); return l.slice(0, hi); };
  const label = (max) => opt(raw.label, max, 'label', 'label');
  const cueOf = (x, name) => (x === undefined ? {} : { t: at(x, name) });
  // an amount and its number: a drawn length must be the number that is written on it
  const amount = (x, max, name) => { const n = Number(x?.n); const s = text(x?.text, max, name); const w = amountIn(s); if (!(Number.isFinite(n) && n >= 0)) no(`${name}: needs a number`); else if (w === undefined ? !isKnown({ n }, known) : Math.abs(w - n) > Math.abs(n) * 0.005 + 1e-9) no(`${name}: "${s}" is not ${n}`); return { n, text: s, t: at(x?.on, name) }; };
  const drop = (x, L, name) => {
    const hi = amount(x?.hi, L.amount, `${name}hi`); const lo = amount(x?.lo, L.amount, `${name}lo`); const o = { hi, lo };
    if (!(hi.n > lo.n)) no(`${name}fall: ${hi.n} to ${lo.n} is no fall`);
    if (x?.pct) { const real = (100 * (hi.n - lo.n)) / hi.n; o.pct = { text: text(x.pct.text, L.pct, `${name}pct`), t: at(x.pct.on, `${name}pct`) }; if (!percentFits(o.pct.text, real)) no(`${name}pct: from ${hi.n} to ${lo.n} is ${r2(real)}%, not "${o.pct.text}"`); }
    if (x?.back) { const real = lo.n > 0 ? (100 * (hi.n - lo.n)) / lo.n : Infinity; o.back = { text: text(x.back.text, L.back, `${name}back`), t: at(x.back.on, `${name}back`) }; if (!percentFits(o.back.text, real)) no(`${name}back: the way back is ${r2(real)}%, not "${o.back.text}"`); }
    return o;
  };
  const s = { kind: raw.kind, first: a, last: b };
  switch (raw.kind) {
    case 'words': s.a = text(raw.a, 80, 'a'); s.t = at(raw.on, 'a'); if (raw.b) { s.b = text(raw.b, 80, 'b'); s.tB = at(raw.onB, 'b'); Object.assign(s, tone(raw.tone, ['gold', 'red'], 'b')); } break;
    case 'big': if (raw.start !== undefined && raw.start !== '') { s.start = text(raw.start, 14, 'start'); s.startT = at(raw.startOn, 'start'); if (!/\d/.test(s.start) || !/\d/.test(String(raw.value))) no('start: a count needs a number at both ends'); } s.value = text(raw.value, 14, 'value'); s.t = at(raw.on, 'value'); if (s.startT > s.t) no('start: it comes after the value'); Object.assign(s, label(46), opt(raw.endLabel, 46, 'endLabel', 'endLabel'), tone(raw.tone, ['gold', 'red'], 'value')); break;
    case 'fall': Object.assign(s, drop(raw, { amount: 12, pct: 8, back: 22 }, ''), label(44)); break;
    case 'falls': s.rows = list(raw.rows, [2, 4], 'rows').map((r, k) => ({ label: text(r?.label, 16, `row ${k + 1}`), ...(r?.pct ? {} : no(`row ${k + 1}: no pct`)), ...drop(r, { amount: 10, pct: 7, back: 12 }, `row ${k + 1} `) })); Object.assign(s, label(44)); break;
    case 'bars': Object.assign(s, label(44), cueOf(raw.on, 'label')); s.rows = list(raw.rows, [2, 4], 'rows').map((r, k) => { const x = amount({ n: r?.n, text: r?.value, on: r?.on }, 12, `value ${k + 1}`); return { text: text(r?.text, 26, `row ${k + 1}`), value: x.text, n: x.n, t: x.t, ...(r?.hl ? { hl: true } : {}) }; }); if (!s.rows.some((r) => r.n > 0)) no('bars: every amount is zero'); break;
    case 'recover': {
      s.points = list(raw.points, [1, 4], 'points').map((p, k) => { const loss = Number(p?.loss); const gain = gainFor(loss); if (!(loss >= 1 && loss <= 95)) no(`point ${k + 1}: a loss of 1 to 95`); else if (!isKnown({ n: loss, unit: '%' }, known)) no(`point ${k + 1}: a loss of ${loss}% is never spoken`); else if (!known.some((x) => x.unit !== '$' && !x.year && Math.abs(x.n - gain) <= 0.5) && !known.some((x) => x.unit === '%' && gain > x.n && gain <= x.n * 1.05)) no(`point ${k + 1}: the gain after ${loss}% is ${r2(gain)}%, and that is never spoken`); return { loss, t: at(p?.on, `point ${k + 1}`), gainT: at(p?.gainOn, `gain ${k + 1}`) }; });
      const by = s.points.map((p) => p.loss).sort((x, y) => x - y); const gap = ctx.tall ? 15 : 8; if (by.some((x, k) => k && x - by[k - 1] < gap)) no(`points: at least ${gap} apart`);
      if (raw.run) { const to = Number(raw.run.to); if (!(to >= 5 && to <= 95)) no('run: to a loss of 5 to 95'); s.run = { t: at(raw.run.on, 'run'), to }; } break;
    }
    case 'path': if (!COMPASS_SHAPES.includes(raw.shape)) no(`unknown shape ${raw.shape}`); s.shape = raw.shape; s.marks = list(raw.marks ?? [], [0, 4], 'marks').map((m, k) => { const p = Number(m?.at); if (!(p >= 0 && p <= 1)) no(`mark ${k + 1}: at 0 to 1`); return { text: text(m?.text, 18, `mark ${k + 1}`), t: at(m?.on, `mark ${k + 1}`), at: p, ...tone(m?.tone, ['gold', 'red', 'ink'], `mark ${k + 1}`) }; }); { const by = s.marks.map((m) => m.at).sort((x, y) => x - y); if (by.some((x, k) => k && x - by[k - 1] < 0.15 - 1e-9)) no('marks: at least 0.15 apart'); } break;
    case 'list': Object.assign(s, label(44), cueOf(raw.on, 'label')); s.rows = list(raw.rows, [2, 5], 'rows').map((r, k) => ({ text: text(r?.text, 52, `row ${k + 1}`), t: at(r?.on, `row ${k + 1}`), ...(r?.hl ? { hl: true } : {}) })); break;
    case 'quote': { s.text = text(raw.text, 170, 'text'); s.by = text(raw.by, 64, 'by'); s.t = at(raw.on, 'text'); const said = ` ${mine.flatMap(split).map(bare).filter(Boolean).join(' ')} `; if (!said.includes(` ${split(s.text).map(bare).filter(Boolean).join(' ')} `)) no('text: a quote is word for word what the voice reads'); if (raw.hot) { s.hot = text(raw.hot, 40, 'hot'); if (!s.text.includes(s.hot)) no(`hot: "${s.hot}" is not in the quote`); s.hotT = at(raw.hotOn, 'hot'); if (raw.tone !== undefined) { if (!['gold', 'red'].includes(raw.tone)) no(`tone "${raw.tone}"`); s.tone = raw.tone; } } break; }
    case 'paper': if (!['letter', 'newspaper'].includes(raw.look)) no(`unknown look ${raw.look}`); s.look = raw.look; s.title = text(raw.title, 28, 'title'); s.t = at(raw.on, 'title'); s.rows = list(raw.rows ?? [], [0, 5], 'rows').map((r, k) => ({ text: text(r?.text, 30, `row ${k + 1}`), ...opt(r?.value, 12, `value ${k + 1}`, 'value'), t: at(r?.on, `row ${k + 1}`) })); break;
    case 'talk': s.people = list(raw.people, [1, 3], 'people').map((p, k) => { const mood = Number(p?.mood ?? 0); if (!(mood >= -1 && mood <= 1)) no(`person ${k + 1}: mood -1 to 1`); if (p?.hair !== undefined && !/^(#[0-9a-f]{6}|dark|brown|fair|grey|red)$/i.test(p.hair)) no(`person ${k + 1}: hair "${p.hair}"`); return { mood, ...(p?.hair ? { hair: p.hair } : {}), ...(p?.hat ? { hat: true } : {}), ...(p?.woman ? { woman: true } : {}) }; }); s.t = at(raw.on, 'people'); s.say = list(raw.say, [1, 3], 'say').map((l, k) => { const who = Number(l?.who); if (!(Number.isInteger(who) && who >= 0 && who < s.people.length)) no(`say ${k + 1}: nobody has number ${l?.who}`); return { who, text: text(l?.text, 44, `say ${k + 1}`), t: at(l?.on, `say ${k + 1}`) }; }); break;
    case 'years': s.fromYear = Number(raw.from); s.toYear = Number(raw.to); for (const y of [s.fromYear, s.toYear]) if (!Number.isInteger(y) || !isKnown({ n: y }, known)) no(`years: ${y} is never spoken`); if (!(s.toYear >= s.fromYear && s.toYear - s.fromYear <= 30)) no('years: at most 30, in order'); s.t = at(raw.on, 'years'); if (raw.big) { s.big = text(raw.big, 14, 'big'); s.bigT = at(raw.bigOn, 'big'); } break;
    case 'share': {
      s.parts = list(raw.parts, [2, 3], 'parts').map((p, k) => { const pct = Number(p?.pct); if (!(pct >= 5 && pct <= 95)) no(`part ${k + 1}: 5 to 95 percent`); return { text: text(p?.text, 24, `part ${k + 1}`), pct, t: at(p?.on, `part ${k + 1}`), ...tone(p?.tone, ['gold', 'blue', 'red', 'dim'], `part ${k + 1}`) }; });
      if (Math.abs(s.parts.reduce((n, p) => n + p.pct, 0) - 100) > 0.01) no('parts: together they are not 100'); const open = s.parts.filter((p) => !isKnown({ n: p.pct, unit: '%' }, known)); if (open.length > 1) no(`parts: ${open.map((p) => `${p.pct}%`).join(' and ')} are never spoken`); // the rest of one spoken part follows from it
      if (raw.loss) { const pct = Number(raw.loss.pct); if (!(pct >= 1 && pct <= 100 && isKnown({ n: pct, unit: '%' }, known))) no(`loss: ${raw.loss.pct}% is never spoken`); s.loss = { pct, text: text(raw.loss.text, 30, 'loss'), t: at(raw.loss.on, 'loss') }; } break;
    }
    case 'many': s.count = Number(raw.count); if (!(Number.isInteger(s.count) && s.count >= 4 && s.count <= 12)) no('count: 4 to 12'); s.t = at(raw.on, 'bars'); if (raw.one) s.one = { text: text(raw.one.text, 24, 'one'), t: at(raw.one.on, 'one') }; if (raw.all) s.all = { text: text(raw.all.text, 30, 'all'), t: at(raw.all.on, 'all') }; break;
    case 'picture': s.items = list(raw.items, [1, 3], 'items').map((x, k) => { if (!COMPASS_DRAWINGS.includes(x?.draw)) no(`item ${k + 1}: there is no drawing "${x?.draw}"`); return { draw: x?.draw, ...opt(x?.label, 22, `item ${k + 1}`, 'label'), t: at(x?.on, `item ${k + 1}`) }; }); break;
    default: break;
  }
  // CD6: a sketch says that it is one, whatever else the note says; the AI writes no notes
  const must = raw.kind === 'path' ? SKETCH : raw.kind === 'paper' ? DRAWN : ''; const own = trusted && raw.note ? String(raw.note).replace(/\s+/g, ' ').trim() : '';
  const note = !must || own.toLowerCase().includes(must) ? own : own ? `${own} · ${must}` : must; if (note.length > 110) no(`note: "${note}" is longer than 110 letters`); if (note) s.note = note;
  if (why.length) return { scene: null, why };
  s.from = r2(Math.max(0, sent[a][0].t - zero - 0.12)); return { scene: s, why };
}

/** Every moment something new appears: the times of the scene itself and of its parts. */
const TIMES = new Set(['t', 'tB', 'startT', 'gainT', 'hotT', 'bigT']);
export const eventsOf = (scene) => { const out = []; const walk = (x) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) if (TIMES.has(k) && Number.isFinite(v)) out.push(v); else walk(v); }; walk(scene); return out.sort((x, y) => x - y); };

// ---------------------------------------------------------------- built-in rules (CD11)
/** A sentence in pieces of about seven words, cut where the voice pauses; never more than `max` pieces. */
function pieces(words, max = 5) {
  const size = Math.max(7, Math.ceil(words.length / max)); const out = []; let from = 0;
  words.forEach((w, i) => { const n = i + 1 - from; const left = words.length - i - 1; if (left >= 3 && (n >= size || (n >= 4 && /[,;:]["”’)]*$/.test(w)))) { out.push([from, i + 1]); from = i + 1; } });
  out.push([from, words.length]);
  while (out.length > max) { let k = 0; for (let i = 1; i + 1 < out.length; i++) if (out[i + 1][1] - out[i][0] < out[k + 1][1] - out[k][0]) k = i; out.splice(k, 2, [out[k][0], out[k + 1][1]]); }
  return out;
}
const tidy = (w) => w.join(' ').replace(/[,;:]$/, '').replace(/^\p{Ll}/u, (c) => c.toUpperCase());
/** The picture for sentences nobody planned, out of their own words: the amount, one or two lines, or a list. → { s, kind, ... } with cues in seconds. */
export function ruleCompassScene(ctx, i, end = i + 1) {
  const w = split(ctx.says[i]); const spoken = ctx.sent[i]; const when = (k) => spoken[Math.min(spoken.length - 1, Math.round((k * spoken.length) / w.length))].t; const s = [i + 1, i + 1]; const most = ctx.tall ? 60 : 80;
  const x = numbersIn(w).find((n) => n.unit && !n.year); const whole = ctx.says[i].trim();
  if (x && whole.length <= 46 && x.text.length <= (ctx.tall ? 12 : 14) && when(x.i) - spoken[0].t <= 0.9) return { s, kind: 'big', value: x.text, on: when(x.i), label: whole.replace(/[.,;:]$/, '') };
  const p = pieces(w);
  if (p.length === 1) { // two short sentences share a picture
    const next = i + 1 < end ? split(ctx.says[i + 1]) : []; if (next.length && next.length <= 7) return { s: [i + 1, i + 2], kind: 'words', a: cut(tidy(w), most), on: when(0), b: cut(tidy(next), most), onB: ctx.sent[i + 1][0].t };
    return { s, kind: 'words', a: cut(tidy(w), most), on: when(0) };
  }
  if (p.length === 2) return { s, kind: 'words', a: cut(tidy(w.slice(...p[0])), most), on: when(0), b: cut(w.slice(...p[1]).join(' '), most), onB: when(p[1][0]) };
  return { s, kind: 'list', rows: p.map((q) => ({ text: cut(tidy(w.slice(...q)), ctx.tall ? 44 : 52), on: when(q[0]) })) };
}

// ---------------------------------------------------------------- the whole video
/**
 * parts [{ key, title, says }] (compassParts) + written scenes per part + the timed lines of the whole video → { scenes, parts, problems }.
 * scenes: all in order, with `part` (index); every time in them counts from the start of that part's film. parts: [{ at, dur }].
 * Written scenes (trusted) must cover every sentence; the AI's bad ones are left out and the rules fill the holes.
 */
export function planCompass(parts, choices, lines, { trusted = false, tall = false, fps = COMPASS.fps } = {}) {
  const problems = []; const out = []; const clock = []; const script = parts.flatMap((p) => p.says); let k = 0;
  for (const [pi, part] of parts.entries()) {
    const mine = lines.slice(k, k + part.says.length); k += part.says.length; const lead = leadOf(part); const end = mine.at(-1);
    const at = mine[0].startMs / 1000 - lead; const dur = Math.ceil(((end.startMs + end.ms) / 1000 + COMPASS.tail - at) * fps - 0.05) / fps; clock.push({ at: r2(at), dur });
    const ctx = { sent: lineWords(mine), says: part.says, script, at, tall }; const own = []; let next = 0;
    const put = (raw, how) => { const r = readCompassScene(raw, ctx, how); if (r.scene) own.push({ ...r.scene, part: pi }); return r.scene ? null : r.why; };
    const hole = (to) => { while (next < to) { if (trusted) problems.push(`${part.key} sentence ${next + 1}: no scene`); const raw = ruleCompassScene(ctx, next, to); const why = put(raw, { trusted: true, rule: true }); if (why) problems.push(`${part.key} sentence ${next + 1}: no rule fits (${why[0]})`); next = raw.s[1]; } };
    for (const raw of choices?.[pi] || []) {
      const a = Number(raw?.s?.[0]) - 1; const b = Number(raw?.s?.[1] ?? raw?.s?.[0]) - 1;
      if (!(Number.isInteger(a) && Number.isInteger(b) && a >= next && b >= a && b < part.says.length)) { problems.push(`${part.key} ${JSON.stringify(raw?.s)} ${raw?.kind}: its sentences are taken or do not exist`); continue; }
      hole(a); const why = put(raw, { trusted });
      if (why) { problems.push(...why.map((w) => `${part.key} ${a + 1}-${b + 1} ${raw.kind}: ${w}`)); hole(b + 1); } else next = b + 1;
    }
    hole(part.says.length);
    // the first picture follows the title card; a later one that would start empty waits, and the picture before it stays (CD5)
    own.forEach((s, i) => { const first = eventsOf(s)[0]; if (!i) s.from = lead === COMPASS.leadTitle ? COMPASS.card : 0; else if (first - s.from > 0.35) { s.wait = r2(first - 0.15 - s.from); s.from = r2(first - 0.15); } if (i) own[i - 1].to = s.from; });
    if (own.length) own.at(-1).to = Math.floor(dur * 100) / 100; out.push(...own);
  }
  return { scenes: out, parts: clock, problems };
}

/** What CD5 forbids: a drawing that stands still, a scene that starts empty; and a scene too short to see. */
export function compassFaults(scenes) {
  const f = []; const name = (s) => `part ${s.part + 1}, sentences ${s.first + 1}-${s.last + 1} (${s.kind})`;
  for (const s of scenes) {
    const e = eventsOf(s); const all = [...e, s.to]; const late = Math.max(s.wait || 0, e[0] - s.from);
    if (late > COMPASS.late) f.push(`${name(s)}: it starts empty for ${r2(late)} s`);
    for (let i = 1; i < all.length; i++) if (all[i] - all[i - 1] > COMPASS.still) { f.push(`${name(s)}: nothing changes for ${r2(all[i] - all[i - 1])} s`); break; }
    if (s.to - s.from < 0.9) f.push(`${name(s)}: only ${r2(s.to - s.from)} s`);
  }
  return f;
}

/** The spoken words of a Short for the line under the drawing (CD15), in seconds from its start. */
export const compassWords = (lines) => lineWords(lines).flatMap((l, i) => l.map((w, k) => ({ w: w.w, t0: r2(w.t), t1: r2(Math.max(w.t + 0.05, Math.min(w.e ?? Infinity, l[k + 1]?.t ?? (lines[i].startMs + lines[i].ms) / 1000))) })));

/** The job that manim/compass/film.py draws, one part at a time. tall: a Short, with its `title` on top and its `words` under the drawing. */
export function compassJob({ id, brand, fonts, out, parts, plan, tall = false, title = '', words = [], fps = COMPASS.fps, width = tall ? COMPASS.height : COMPASS.width, height = tall ? COMPASS.width : COMPASS.height }) {
  const clean = ({ part, first, last, wait, ...rest }) => rest; // the planner's own notes stay here
  return { id, fps, width, height, brand: cut(brand, 26), fonts, out, ...(tall ? { tall: true, title, words } : {}), parts: parts.map((p, i) => ({ key: p.key, number: p.number || null, title: p.card || null, dur: Math.round(plan.parts[i].dur * 1e4) / 1e4, scenes: plan.scenes.filter((s) => s.part === i).map(clean) })) };
}

/** The written scenes of a finished script, found by its sentences: { intro: [], ch1: [], ..., outro: [] } in the bank's `scenes`. null = plan it as usual. */
export function finishedCompass(parts, bank = [], log = () => {}) {
  const b = bank.find((x) => { const k = diagramSkeleton(x); return k.length === parts.length && k.every((p, n) => p.sentences.length === parts[n].says.length && p.sentences.every((s, i) => s === parts[n].says[i])); });
  if (!b) return null; if (!b.scenes) { log(`[compass] "${b.title}" has no written scenes`); return null; }
  return parts.map((p) => b.scenes[p.key] || []);
}

// ---------------------------------------------------------------- the AI's part (scripts after the finished ones)
export function compassPrompt(part, { index = 0, total = 1, brand = '' } = {}) {
  return `You plan the drawings of a calm video about investing${brand ? ` by "${brand}"` : ''}. Part ${index + 1} of ${total}: "${part.title}". The narration is fixed:
${part.says.map((s, i) => `${i + 1}: ${s}`).join('\n')}

Divide ALL sentences, in order, into scenes of 1 to 3 sentences ("s":[first,last]). Kinds, each with its fields:
- "words": one or two strong lines: "a","on","b","onB".
- "big": one important number: "value","on","label".
- "fall": one bar that falls: "hi":{"n","text","on"},"lo":{"n","text","on"},"pct":{"text","on"},"back":{"text","on"} (the gain needed to get back). Only when both amounts are spoken.
- "bars": 2 to 4 amounts to compare: "label","rows":[{"text","value","n","on"}].
- "recover": the curve of a loss against the gain it needs: "points":[{"loss","on","gainOn"}]. Only when both percents are spoken.
- "path": a price line that is only a sketch: "shape" (${COMPASS_SHAPES.join(', ')}), "marks":[{"text","on","at","tone"}] with "at" from 0 to 1, left to right, at least 0.15 apart.
- "list": 2 to 5 short lines: "label","rows":[{"text","on"}].
- "years": "from","to" (two spoken years),"on","big","bigOn".
- "share": a bar cut in 2 or 3 parts that make 100: "parts":[{"text","pct","on"}].
- "many": 4 to 12 small bars, one falls or all fall: "count","on","one":{"on","text"},"all":{"on","text"}.
- "picture": 1 to 3 simple drawings: "items":[{"draw","label","on"}]; "draw" is one of ${COMPASS_DRAWINGS.join(', ')}.
"on" and every other cue ("onB", "gainOn", "bigOn") = one to three words copied exactly from those sentences; the thing appears when they are spoken.
STRICT: every word and every number shown must be spoken in that scene's own sentences. A percent must follow from its two amounts. Something new appears at least every 4 seconds, and the first thing within the first second. Texts are at most 26 letters, "value" at most 12, marks at most 18.
Use at least four kinds; never the same kind twice in a row.
Reply with JSON only: {"scenes":[{"s":[1,1],"kind":"words","a":"It fell by half","on":"fell"},{"s":[2,3],"kind":"fall","hi":{"n":100,"text":"$100","on":"$100"},"lo":{"n":50,"text":"$50","on":"$50"},"pct":{"text":"50%","on":"half"}}]}`;
}
const inTime = (p, ms) => { let h; return Promise.race([p, new Promise((r) => { h = setTimeout(() => r(null), ms); })]).finally(() => clearTimeout(h)); };
/** One request per part. Never throws, never holds: a silent AI leaves the part to the rules. */
export async function askCompass(parts, { call = null, brand = '', log = () => {}, gapMs = 0, budgetMs = 15 * 60000, callMs = 4 * 60000, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const t0 = now(); let silent = 0; const out = [];
  for (const [i, part] of parts.entries()) {
    let scenes = [];
    if (call && silent < 2 && now() - t0 < budgetMs) {
      if (i && gapMs) await sleep(gapMs);
      let raw = null; try { raw = await inTime(call(compassPrompt(part, { index: i, total: parts.length, brand })), callMs); } catch { raw = null; }
      silent = Array.isArray(raw?.scenes) ? 0 : silent + 1; scenes = (Array.isArray(raw?.scenes) ? raw.scenes : []).filter((x) => x && typeof x === 'object');
    }
    out.push(scenes); log(`[compass] part ${i + 1}: ${scenes.length} scenes from the AI`);
  }
  return out;
}

// ---------------------------------------------------------------- the thumbnail's words
const SMALL = /^(a|an|the|of|to|it|is|and|in|on|for|or|at|with|that|but|so|by|from)$/i;
/** → { rows: 2 or 3 lines, 2 to 5 words together, falls: is it about a loss? } */
export function compassThumbWords(title, text = '') {
  const clean = (s) => split(String(s || '').split(/\s[-|–—]\s/)[0].replace(/["“”*!?:;()]|[.,](?!\d)/g, ' ')); let w = clean(text);
  if (w.length < 2 || w.length > 5) { w = clean(title); if (w.length > 5) { const strong = w.filter((x) => !SMALL.test(x)); w = strong.length >= 2 ? strong.slice(0, 5) : w.slice(0, 5); } }
  if (w.length < 2) w = [...w, 'Read', 'this'].slice(-2);
  const cuts = (l, k) => (k === 1 ? [[l.join(' ')]] : l.slice(0, l.length - k + 1).flatMap((_, i) => cuts(l.slice(i + 1), k - 1).map((x) => [l.slice(0, i + 1).join(' '), ...x])));
  const wide = (x) => Math.max(...x.map((y) => y.length)) + (x.slice(0, -1).some((y) => /\d$/.test(y)) ? 9 : 0); const rows = cuts(w, w.length > 3 ? 3 : 2).reduce((x, y) => (wide(y) < wide(x) ? y : x)); // lines of about the same width, so every word is big; a number stays with its word
  return { rows, falls: /\b(fell|falls?|falling|crash\w*|los[et]s?|losers?|loss\w*|down|half|drop\w*|sank|zero|bust|broke|ruin\w*|worst|nothing|less|disappoint\w*|collapse\w*|wiped?)\b/i.test(text || title) }; // the thumbnail's own words decide which way the arrow goes
}
