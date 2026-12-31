// The simple explainer, planning half (docs/superpowers/specs/2026-12-29-simple-explainer-template.md SE2–SE4). Pure.
// sentences + (optional) scene choices of the AI → scenes whose every part has the moment its word is spoken.
// A scene may only show words and numbers of the sentences spoken over it; anything else is thrown away here.
import { timedWords } from './word-motion.mjs';
import { ICONS, SMALL_WORDS, lookUp, plain } from './word-pictures.mjs';

export const isSimpleTemplate = (meta) => meta?.doc_presentation?.style === 'simple';
export const hasSimpleShorts = (meta) => meta?.short_presentation?.style === 'simple';

export const SIMPLE_ICONS = Object.freeze([...ICONS, 'user']);
export const SIMPLE_KINDS = Object.freeze(['flow', 'row', 'versus', 'bars', 'big', 'list', 'pile', 'chat', 'meter', 'say']);
const TONES = new Set(['blue', 'red', 'green']);
const COUNT = { flow: [2, 4], row: [2, 4], versus: [2, 2], bars: [2, 4], big: [1, 3], list: [2, 4], pile: [1, 3], chat: [2, 4], meter: [1, 2], say: [0, 0] };
export const SIMPLE = Object.freeze({ fps: 30, early: 0.06, maxSay: 4, quiet: 3, quietWritten: 3.8, maxEmpty: 1.6 });

// the drawn pictures of Word by Word → the line icon that means the same
const PIC = { worker: 'user', people: 'users', crowd: 'users', boss: 'tie', city: 'building-skyscraper', bank: 'building-bank', house: 'home', factory: 'building-factory', store: 'building-store', rack: 'server', datacenter: 'server', pylon: 'bolt', plant: 'leaf', coin: 'coins', bill: 'receipt-tax', paper: 'file-text', chart: 'chart-bar', bars: 'chart-bar', phone: 'device-mobile', laptop: 'device-laptop', chip: 'cpu', globe: 'world', box: 'package', meter: 'gauge', balance: 'scale', signal: 'wifi' };
// everyday words the dictionary has no picture for
const EXTRA = { ai: 'robot', message: 'message-2', messages: 'message-2', chatbot: 'robot', chip: 'cpu', chips: 'cpu', remember: 'brain', forget: 'brain', forgets: 'brain', memory: 'brain', limit: 'gauge', limits: 'gauge', power: 'bolt', model: 'cpu', token: 'puzzle', tokens: 'puzzle', notebook: 'notebook', taxi: 'car', library: 'books', teacher: 'school', student: 'school', cook: 'tools-kitchen-2', kitchen: 'tools-kitchen-2', restaurant: 'tools-kitchen-2', price: 'tag', cost: 'cash', costs: 'cash', pay: 'cash', page: 'file-text', pages: 'file-text', friend: 'mood-smile', you: 'user', screen: 'device-desktop', letter: 'mail', guess: 'dice', rent: 'home', tv: 'device-desktop', write: 'pencil', writes: 'pencil', writing: 'pencil', written: 'pencil', read: 'book', reads: 'book', reading: 'book', answer: 'message-2', answers: 'message-2', question: 'question-mark', questions: 'question-mark', word: 'language', words: 'language', send: 'send', type: 'keyboard', slice: 'bread', slices: 'bread', baker: 'user' };
export function iconFor(word) {
  const w = plain(word).replace(/['’]s$/, '');
  if (EXTRA[w]) return EXTRA[w];
  const p = lookUp(w, { thing: true })?.pic;
  const id = p ? PIC[p] || p : null;
  return id && SIMPLE_ICONS.includes(id) ? id : null;
}

// ---------------------------------------------------------------- numbers
const UNIT = Object.fromEntries('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').map((w, i) => [w, i]));
const TENS = Object.fromEntries('twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').map((w, i) => [w, (i + 2) * 10]));
const SCALE = { hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 };
const bare = (w) => String(w || '').toLowerCase().replace(/^[^\p{L}\p{N}$]+|[^\p{L}\p{N}%]+$/gu, '');
const isNumberWord = (w) => { const b = w.split('-'); return b.length <= 2 && b.every((x) => x in UNIT || x in TENS); };
const wordValue = (w) => w.split('-').reduce((a, b) => a + (UNIT[b] ?? TENS[b]), 0);
/** The numbers in a list of words: [{ i, end, n, unit: '$' | '%' | '', text, year? }], "fifty-five" and "55" alike. Two numbers side by side stay two. */
export function numbersIn(words) {
  const out = [];
  for (let i = 0; i < words.length; i++) {
    let j = i; let n = null; let cur = 0; let unit = ''; let sum = 0; let digits = false; let year = false;
    const stops = () => j > i && /[.,;:!?…]["”’')]*$/.test(words[j - 1]);
    const said = (k) => bare(words[k]); // a word of the same sentence
    for (; j < words.length && !stops(); j++) {
      const w = bare(words[j]);
      const d = w.match(/^(\$?)(\d[\d,]*(?:\.\d+)?)(%?)$/);
      if (d) { if (n !== null) break; cur = Number(d[2].replace(/,/g, '')); unit = d[1] || d[3]; n = 0; digits = true; year = !unit && /^(19|20)\d\d$/.test(d[2]); continue; }
      if (w in SCALE) { if (n === null || year) break; if (w === 'hundred') cur = (cur || 1) * 100; else { sum += (cur || 1) * SCALE[w]; cur = 0; } continue; }
      if (isNumberWord(w)) {
        const v = wordValue(w);
        // "nineteen ninety-five", "twenty twenty-six": a year
        if (n !== null && !digits && !sum && j === i + 1 && (cur === 19 || cur === 20) && v >= 10) { cur = cur * 100 + v; year = true; j++; break; }
        // after digits, or a full number, the next number word is a new number ("December 2026 three models")
        if (n !== null && (digits || (cur && !((cur >= 100 && cur % 100 === 0) || (cur >= 20 && cur < 100 && cur % 10 === 0 && v < 10))))) break;
        if (n !== null && !cur && sum && v < 10 && said(j - 1) !== 'and' && !(said(j + 1) in SCALE)) break;
        cur += v; n = 0; continue;
      }
      if (w === 'and' && n !== null && !digits && (cur >= 100 || sum) && words[j + 1] && isNumberWord(said(j + 1)) && said(j + 2) !== 'hundred') continue;
      break;
    }
    if (n === null) continue;
    n = sum + cur;
    const next = stops() ? '' : bare(words[j] || '');
    if (/^(dollars?|percent)$/.test(next)) year = false;
    if (!unit && /^dollars?$/.test(next)) { unit = '$'; j++; } else if (!unit && next === 'percent') { unit = '%'; j++; }
    // "one" is usually no number ("one of them", "this one")
    if (!(n === 1 && !unit && j === i + 1)) out.push({ i, end: j, n, unit, text: year ? String(n) : showNumber(n, unit), ...(year ? { year } : {}) });
    i = j - 1;
  }
  return out;
}
export function showNumber(n, unit = '') {
  const big = n >= 1e12 ? [1e12, ' trillion'] : n >= 1e9 ? [1e9, ' billion'] : n >= 1e6 ? [1e6, ' million'] : [1, ''];
  const v = Math.round((n / big[0]) * 100) / 100;
  return `${unit === '$' ? '$' : ''}${v.toLocaleString('en-US')}${big[1]}${unit === '%' ? '%' : ''}`;
}

// ---------------------------------------------------------------- only what is spoken may be shown
const FREE = new Set('a an the of to in on for and or at by is are it your you ai vs per'.split(' '));
const split = (s) => String(s || '').split(/\s+/).filter(Boolean);
const stem = (w) => w.replace(/['’]s$/, '').replace(/(ies)$/, 'y').replace(/(ing|ed|es|s|ly)$/, '');
const alike = (a, b) => a === b || (a.length > 2 && b.length > 2 && stem(a) === stem(b)) || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5) && Math.abs(a.length - b.length) <= 3);
/** Is every word and number of this label in the spoken sentences? */
export function isSpoken(label, says) {
  const all = says.flatMap(split);
  const have = all.map(bare).flatMap((w) => [w, ...w.split('-')]);
  const nums = numbersIn(all);
  const mine = split(label);
  const found = numbersIn(mine);
  if (found.some((x) => !nums.some((y) => y.n === x.n && (!x.unit || !y.unit || x.unit === y.unit)))) return false;
  const inNumber = new Set(found.flatMap((x) => Array.from({ length: x.end - x.i }, (_, k) => x.i + k)));
  return mine.every((w, i) => { const b = bare(w); return inNumber.has(i) || !b || FREE.has(b) || have.some((h) => alike(h, b)) || b.split('-').every((x) => have.some((h) => alike(h, x))); });
}
// words that say nothing on a card of their own
const WEAK = new Set('said say says tell tells told part kind sort thing things way look looks looked wins get gets got make makes made made take takes took put puts come comes came goes going know knows think thinks thought mean means want wants need needs use used uses like same very also only even just still again always never every each other another really simply about around because between while maybe really much many more most less good bad true hard easy long short small big new old first second last next right wrong whole let lets see sees sit sits keep keeps find finds give gives work works done does did hear able sure enough often sometimes today itself something anything nothing everything everybody nobody somebody'.split(' '));
// a verb is fine on a small card, but it is no thing to draw as a picture of its own
const NOT_A_THING = new Set([...WEAK, ...'happen happens happened call calls called time times day days ask asks asked start starts started stop stops stopped here there back away again one two three back sell sells sold pay pays paid sleep write writes read reads count counts cool hot stay sound sounds'.split(' ')]);
/** The part of a label that is spoken: "Cheap reading" → "reading". */
const spokenPart = (label, says) => { const w = split(label); const keep = w.filter((x) => isSpoken(x, says)); while (keep.length && FREE.has(bare(keep[0])) && !['you', 'ai'].includes(bare(keep[0]))) keep.shift(); while (keep.length && FREE.has(bare(keep.at(-1))) && !['you', 'ai'].includes(bare(keep.at(-1)))) keep.pop(); return keep.some((x) => !WEAK.has(bare(x)) && (!SMALL_WORDS.has(bare(x)) || ['you', 'ai'].includes(bare(x)))) ? keep.join(' ') : ''; };
// red and green mean bad and good: only where the sentences say so
const JUDGE = /\b(cheap|cheaper|cheapest|expensive|good|bad|better|best|worse|worst|right|wrong|true|false|real|fake|safe|danger|dangerous|risk|fast|faster|slow|slower|win|wins|lose|loses|lost|waste|wasted|save|saves|bigger bill|smaller bill|costs? (more|less)|easy|hard|mistakes?|forgets?|free|paid|full|empty)\b/i;
const tidy = (s, max) => { const t = String(s ?? '').replace(/[*!_#`<>{}[\]|"“”]/g, '').replace(/\s+/g, ' ').trim(); return t && t.length <= max ? t : ''; };
/** A headline may put things in its own words, but it adds no number and no name, and most of it is spoken in this part. */
export function headOk(head, says, partSays = says) {
  const t = String(head || '').replace(/\s+/g, ' ').trim();
  const clean = t.replace(/[*!]/g, '');
  if (clean.length < 4 || clean.length > 38 || /[<>{}[\]|_#"“”]/.test(t) || (t.match(/\*/g) || []).length % 2 || ((t.match(/!/g) || []).length % 2)) return '';
  const all = partSays.flatMap(split);
  const have = all.map(bare);
  if (numbersIn(split(clean)).some((x) => !numbersIn(says.flatMap(split)).some((y) => y.n === x.n))) return '';
  if (split(clean).slice(1).some((w) => /^[A-Z]/.test(w) && bare(w) !== 'ai' && !have.includes(bare(w)))) return '';
  const w = split(clean).map(bare).filter((x) => x && !SMALL_WORDS.has(x) && !FREE.has(x));
  return w.length && w.filter((x) => have.some((h) => alike(h, x))).length / w.length >= 0.5 ? t : '';
}

/** One scene of the reply → the same scene with only allowed content, or null. `says` = all sentences of the part. */
export function checkScene(raw, says, { maxSay = SIMPLE.maxSay, from = 0, trusted = false, why = [] } = {}) {
  const span = Array.isArray(raw?.s) ? raw.s.map(Number) : [Number(raw?.s), Number(raw?.s)];
  const a = Math.max(from, span[0] - 1); let b = Math.min(says.length - 1, (span[1] ?? span[0]) - 1);
  const no = (reason) => { why.push(`scene ${JSON.stringify(raw?.s)} ${raw?.kind}: ${reason}`); return null; };
  if (!Number.isInteger(a) || !Number.isInteger(b) || b < a) return no('its sentences are already taken or do not exist');
  if (!SIMPLE_KINDS.includes(raw.kind)) return no('unknown kind');
  if (b - a + 1 > maxSay) { if (trusted) return null; b = a + maxSay - 1; }
  const mine = says.slice(a, b + 1);
  const [min, hi] = COUNT[raw.kind]; const lo = trusted && raw.kind === 'chat' ? 1 : min;
  const items = [];
  for (const x of Array.isArray(raw.items) ? raw.items : []) {
    if (!x || typeof x !== 'object') continue;
    const label = tidy(x.label, raw.kind === 'chat' ? 90 : 26);
    const on0 = tidy(x.on, 26);
    const it = { label: label && isSpoken(label, mine) ? label : trusted || raw.kind === 'chat' ? '' : spokenPart(label, mine) || (split(on0).length <= 3 ? spokenPart(on0, mine) : '') };
    if (!it.label) { why.push(`"${label || x.label}" is not spoken in sentences ${a + 1}-${b + 1}`); if (raw.kind !== 'big' && raw.kind !== 'pile') continue; }
    if (it.label && raw.kind !== 'chat' && items.some((y) => y.label.toLowerCase() === it.label.toLowerCase())) { why.push(`two items are called "${it.label}"`); continue; }
    const sub = tidy(x.sub, 34); if (sub && isSpoken(sub, mine)) it.sub = sub;
    if (TONES.has(x.tone)) it.tone = x.tone;
    if (SIMPLE_ICONS.includes(x.icon)) it.icon = x.icon; else { const g = [...split(it.label).reverse(), ...split(x.sub), ...split(x.on)].map(iconFor).find(Boolean); if (g) it.icon = g; }
    if (raw.kind === 'chat') it.who = x.who === 'ai' ? 'ai' : 'you';
    const via = tidy(x.via, 16); if (via && raw.kind === 'flow' && isSpoken(via, mine)) it.via = via;
    if (['big', 'bars', 'pile'].includes(raw.kind)) {
      const v = numbersIn(split(String(x.value ?? '').replace(/(\d)\s*(k|m|b)\b/i, (_, d, s) => `${d} ${{ k: 'thousand', m: 'million', b: 'billion' }[s.toLowerCase()]}`)))[0]
        || (String(x.value ?? '').trim() !== '' && Number.isFinite(Number(x.value)) ? { n: Number(x.value), unit: '' } : null);
      const said = v && (numbersIn(mine.flatMap(split)).find((y) => y.n === v.n && (!v.unit || !y.unit || y.unit === v.unit)) || (v.n === 1 && /\b(one|single|first)\b/i.test(mine.join(' ')) ? { n: 1, unit: '', text: '1' } : null));
      if (!said) { why.push(`the value "${x.value}" is not spoken there`); continue; }
      if (raw.kind === 'big' && !trusted && said.n === 1 && !said.unit) continue;
      it.n = said.n; it.unit = said.unit; it.value = said.text;
      if (raw.kind === 'pile' && (said.n < 1 || said.n > 120 || !Number.isInteger(said.n))) continue;
    }
    const on = tidy(x.on, 40);
    it.on = on || it.value || it.label;
    items.push(it);
    if (items.length === hi) break;
  }
  if (items.length < lo) return no(`only ${items.length} good items, it needs ${lo}`);
  if (raw.kind === 'bars' && new Set(items.map((x) => x.unit)).size > 1) return no('the amounts are of different kinds');
  if (raw.kind === 'say' && !trusted && b > a) b = a;
  if (!trusted) {
    const names = items.map((x) => x.label.toLowerCase());
    for (const x of items) { if (x.via && names.includes(x.via.toLowerCase())) delete x.via; if (x.sub && x.sub.toLowerCase() === x.label.toLowerCase()) delete x.sub; if (x.tone !== 'blue' && raw.kind !== 'chat' && !JUDGE.test(mine.join(' '))) delete x.tone; }
    // a picture on one card and none on the next looks broken
    if (['flow', 'row', 'versus', 'list'].includes(raw.kind) && items.some((x) => x.icon) && items.some((x) => !x.icon)) items.forEach((x) => { x.icon ||= 'sparkles'; });
  }
  const scene = { a, b, kind: raw.kind, head: trusted ? String(raw.head || '') : headOk(raw.head, mine, says), items } /* trusted: a headline written and read by us */;
  const tag = tidy(raw.tag, 24); if (tag && isSpoken(tag, says)) scene.tag = tag;
  if (raw.kind === 'flow' && items.length === 2 && raw.back && isSpoken(tidy(raw.back.label, 16), mine) && tidy(raw.back.label, 16)) scene.back = { label: tidy(raw.back.label, 16), on: tidy(raw.back.on, 40) || tidy(raw.back.label, 16) };
  if (scene.back && !trusted && items.some((x) => x.label.toLowerCase() === scene.back.label.toLowerCase())) delete scene.back;
  if (raw.kind === 'say') { const icon = SIMPLE_ICONS.includes(raw.icon) ? raw.icon : null; if (icon) scene.icon = icon; }
  return scene;
}
/** The reply for one part → { scenes, bad } in order, never overlapping. */
export function readScenes(raw, says, opts = {}) {
  const scenes = []; let from = 0; let bad = 0; const why = [];
  for (const r of Array.isArray(raw?.scenes) ? raw.scenes : []) {
    const s = checkScene(r, says, { ...opts, from, why });
    if (!s) { bad++; continue; }
    scenes.push(s); from = s.b + 1;
  }
  return { scenes, bad, why };
}

/** SE4b: scenes written by us for a finished script → { scenes, problems }. Nothing is dropped in silence: every fault is named. */
export function writtenScenes(list, says) {
  const problems = []; const scenes = []; let next = 1;
  for (const raw of Array.isArray(list) ? list : []) {
    const [a, b] = raw.s; const at = `sentences ${a}-${b} (${raw.kind})`; const why = [];
    if (a !== next) problems.push(`sentence ${Math.min(a, next)} has no scene or two of them`);
    next = b + 1;
    const x = b > says.length ? null : checkScene(raw, says, { maxSay: 8, trusted: true, why });
    problems.push(...why.map((w) => `${at}: ${w}`));
    if (!x) { problems.push(`${at}: refused`); continue; }
    const mine = says.slice(a - 1, b); const items = raw.items || [];
    if (x.items.length !== items.length) problems.push(`${at}: an item is refused`);
    else items.forEach((r, k) => { for (const f of ['label', 'sub', 'via', 'icon', 'tone']) if (r[f] && x.items[k][f] !== r[f]) problems.push(`${at}: ${f} "${r[f]}" is refused`); if (r.on && !isSpoken(r.on, mine)) problems.push(`${at}: "${r.on}" is not spoken there`); });
    if (raw.back && !x.back) problems.push(`${at}: back "${raw.back.label}" is refused`);
    if (raw.icon && x.icon !== raw.icon) problems.push(`${at}: icon "${raw.icon}" does not exist`);
    if (raw.kind !== 'say' && !x.head) problems.push(`${at}: no headline`);
    const spoken = numbersIn(mine.flatMap(split)); const odd = numbersIn(split(x.head.replace(/[*!]/g, ''))).find((h) => !spoken.some((y) => y.n === h.n)); if (odd) problems.push(`${at}: the headline number ${odd.text} is not spoken there`);
    scenes.push({ ...x, written: true });
  }
  if (next !== says.length + 1) problems.push(`sentence ${Math.min(next, says.length)} to the end: no scene`);
  return { scenes, problems };
}

// ---------------------------------------------------------------- the built-in rules: a plan without the AI
const nounAfter = (words, end) => { const o = []; for (const w of words.slice(end, end + 3)) { const b = bare(w); if (!b || (SMALL_WORDS.has(b) && o.length)) break; if (SMALL_WORDS.has(b)) break; o.push(b); if (/[.,;:!?]$/.test(w)) break; } return o.join(' '); };
const MONTH = /^(january|february|march|april|may|june|july|august|september|october|november|december)$/;
export function ruleScene(says, a, b) {
  const mine = says.slice(a, b + 1); const words = mine.flatMap(split);
  // a date is no amount, and a number without its thing says nothing
  const nums = numbersIn(words).filter((x) => !x.year && !MONTH.test(bare(words[x.i - 1])) && !MONTH.test(bare(words[x.end])) && (x.unit || (x.n >= 10 && !/[.,;:!?]$/.test(words[x.end - 1]) && nounAfter(words, x.end)))).slice(0, 3);
  const short = mine.filter((x) => x.length <= 38).sort((x, y) => y.length - x.length)[0]; const head = short ? markTitle(short.replace(/[.,;:]+$/, '')) : '';
  if (nums.length) return { a, b, kind: 'big', head, items: nums.map((x) => ({ label: nounAfter(words, x.end).slice(0, 26), n: x.n, unit: x.unit, value: x.text, on: words.slice(x.i, x.end).join(' ') })) };
  const things = [];
  for (const w of words) { const p = bare(w); const icon = p.length > 2 && !SMALL_WORDS.has(p) && !NOT_A_THING.has(p) ? iconFor(p) : null; if (icon && !things.some((t) => t.icon === icon || alike(t.label, p))) things.push({ label: p, icon, on: p }); }
  if (things.length >= 2 && mine.length > 1 && head) return { a, b, kind: 'row', head, items: things.slice(0, 4) };
  return { a, b, kind: 'say', head: '', items: [], ...(things[0] ? { icon: things[0].icon } : {}) };
}
const len = (s) => split(s).length;
/** Every sentence gets a scene: the AI's where it is good, the rules' elsewhere (one or two sentences each). */
export function coverAll(says, scenes) {
  const out = []; let i = 0;
  for (const s of [...scenes, null]) {
    const stop = s ? s.a : says.length;
    while (i < stop) { const two = i + 1 < stop && len(says[i]) + len(says[i + 1]) <= 24; out.push(ruleScene(says, i, two ? i + 1 : i)); i += two ? 2 : 1; }
    if (s) { out.push(s); i = s.b + 1; }
  }
  return out;
}

// ---------------------------------------------------------------- the clock
/** When a phrase is spoken: the time of its first word among the tokens, or null. `after`: not before this moment. */
export function whenSaid(phrase, tokens, after = -1) {
  const want = split(phrase).map(bare).filter(Boolean);
  if (!want.length) return null;
  const have = tokens.map((t) => bare(t.w));
  const seq = (from) => { for (let i = from; i + want.length <= have.length; i++) if (want.every((w, k) => alike(have[i + k], w))) return i; return -1; };
  const start = Math.max(0, tokens.findIndex((t) => t.t > after));
  let at = seq(start); if (at < 0) at = seq(0);
  if (at >= 0) return tokens[at].t;
  const nums = numbersIn(split(phrase)); const num = nums.length ? numbersIn(tokens.map((t) => t.w)).find((x) => x.n === nums[0].n) : null;
  if (num) return tokens[num.i].t;
  for (const w of [...want].filter((x) => !FREE.has(x) && !SMALL_WORDS.has(x)).sort((a, b) => b.length - a.length)) { const i = have.findIndex((h) => alike(h, w)); if (i >= 0) return tokens[i].t; }
  return null;
}
const r2 = (x) => Math.round(x * 100) / 100;
/**
 * parts [{ key, title, says }], lines (timed), choices per part ([{ scenes }]) → scenes with seconds.
 * Items keep the order in which they are spoken; a long still moment gets a small card with the word being said.
 */
export function timeScenes(parts, lines, choices, total) {
  const out = []; let k = 0;
  for (const [pi, part] of parts.entries()) {
    const ls = lines.slice(k, k + part.says.length); k += part.says.length;
    const list = coverAll(part.says, choices[pi] || []);
    for (const [si, s] of list.entries()) {
      const mine = ls.slice(s.a, s.b + 1);
      const tokens = mine.flatMap((l) => timedWords(l.say, l.words, l.startMs));
      const from = out.length ? Math.max(0, tokens[0].t - (si ? 0.2 : 0.55)) : 0;
      const scene = { ...s, part: pi, first: si === 0, from: r2(from), toks: tokens.map((t) => ({ w: t.w, t: r2(t.t), e: r2(t.e) })) };
      if (out.length) out.at(-1).to = scene.from;
      let last = -1; const items = [];
      for (const it of s.items || []) {
        let t = whenSaid(it.on, tokens, ['flow', 'list', 'chat', 'bars', 'big', 'pile'].includes(s.kind) ? last : -1);
        if (t === null) t = whenSaid(it.label, tokens) ?? tokens[0].t;
        t = Math.max(from, t - SIMPLE.early); last = t;
        const x = { ...it, t: r2(t) };
        if (it.sub) x.subT = r2(Math.max(t, (whenSaid(it.sub, tokens, t) ?? t) - SIMPLE.early));
        const key = split(it.label).map(bare).filter((w) => w && !FREE.has(w) && !SMALL_WORDS.has(w)).sort((a, b) => b.length - a.length)[0];
        x.hits = key ? tokens.filter((q) => alike(bare(q.w), key) && q.t > t + 0.7).map((q) => r2(q.t)) : [];
        delete x.on; items.push(x);
      }
      // things in a row are shown in the order they are said
      scene.items = ['row', 'list', 'chat', 'big', 'pile'].includes(s.kind) ? items.sort((x, y) => x.t - y.t) : items;
      if (s.back) scene.back = { label: s.back.label, t: r2((whenSaid(s.back.on, tokens, items.at(-1).t) ?? items.at(-1).t + 1) - SIMPLE.early) };
      out.push(scene);
    }
  }
  if (out.length) out.at(-1).to = r2(total);
  for (const s of out) { s.chips = chipsFor(s); s.f0 = Math.round(s.from * SIMPLE.fps); s.f1 = Math.round(s.to * SIMPLE.fps); }
  return out;
}
/** SE8b: whole sentences spoken before a picture has anything to show become a picture of their own: the sentence, word by word, under
 * the same headline. choices of one part → the same choices, with those sentences split off. */
export function leadIn(part, lines, choices, total) {
  const list = coverAll(part.says, choices || []);
  return timeScenes([part], lines, [list], total).flatMap((s, i) => {
    const c = list[i];
    if (!s.items.length || ['meter', 'chat'].includes(s.kind)) return [c];
    const first = Math.min(...s.items.map((x) => x.t)) + SIMPLE.early + 0.02;
    if (first - s.from <= SIMPLE.maxEmpty) return [c];
    let k = c.a; while (k < c.b && lines[k + 1].startMs / 1000 <= first) k++; // the sentence that names the first thing
    if (k === c.a) return [c];
    const icon = part.says.slice(c.a, k).flatMap(split).filter((w) => !SMALL_WORDS.has(bare(w)) && !NOT_A_THING.has(bare(w))).map(iconFor).find(Boolean) || c.items.map((x) => x.icon).find(Boolean);
    return [{ a: c.a, b: k - 1, kind: 'say', head: c.head, items: [], ...(c.tag ? { tag: c.tag } : {}), ...(icon ? { icon } : {}) }, { ...c, a: k }];
  });
}
/** SE2: small cards at the foot of the picture, only where nothing else changes for a while. */
export function chipsFor(s) {
  if (s.kind === 'say') return [];
  const quiet = s.written ? SIMPLE.quietWritten : SIMPLE.quiet; // a picture written by hand needs no filler word before that
  const at = [s.from, ...s.items.flatMap((x) => [x.t, x.subT ?? x.t, ...x.hits]), ...(s.back ? [s.back.t] : []), s.to].sort((x, y) => x - y);
  const used = new Set(s.items.flatMap((x) => [...split(x.label), ...split(x.sub)]).map(bare)); const chips = [];
  for (let i = 0; i + 1 < at.length; i++) {
    let a = at[i];
    while (at[i + 1] - a > quiet) {
      const free = s.toks.filter((t) => t.t > a + 0.8 && t.t < at[i + 1] - 0.4 && !used.has(bare(t.w)) && !SMALL_WORDS.has(bare(t.w)) && !WEAK.has(bare(t.w)) && bare(t.w).length > 2 && !/['’]/.test(t.w));
      const room = free.filter((t) => t.t < a + SIMPLE.quiet + 1.2);
      const pick = room.find((t) => iconFor(t.w)) || [...room].sort((x, y) => bare(y.w).length - bare(x.w).length)[0] || free[0];
      if (!pick) { a += SIMPLE.quiet; continue; }
      used.add(bare(pick.w)); chips.push({ label: bare(pick.w), icon: iconFor(pick.w), t: r2(pick.t - SIMPLE.early) }); a = pick.t;
    }
  }
  return chips;
}
/** How still the plan is: the longest time without a change, and the share of scenes the rules made. */
export function planReport(scenes) {
  let worst = 0;
  for (const s of scenes) {
    if (s.kind === 'meter') continue; // the bar fills from its word to the end of the scene
    const at = [s.from, ...s.items.flatMap((x) => [x.t, x.subT ?? x.t, ...x.hits]), ...(s.back ? [s.back.t] : []), ...s.chips.map((c) => c.t), ...(s.kind === 'say' ? s.toks.map((t) => t.t) : []), s.to].sort((a, b) => a - b);
    for (let i = 0; i + 1 < at.length; i++) worst = Math.max(worst, at[i + 1] - at[i]);
  }
  return { scenes: scenes.length, worst: r2(worst), kinds: scenes.reduce((m, s) => ({ ...m, [s.kind]: (m[s.kind] || 0) + 1 }), {}) };
}
/** The spoken words under the picture of a Short: at most five at a time, cut at the end of a sentence first. */
export function captionGroups(scenes, max = 5) {
  const toks = scenes.flatMap((s) => s.toks); const g = [[]];
  toks.forEach((w, i) => { g.at(-1).push(w); if (/[.?!]["”’)]*$/.test(w.w) && i < toks.length - 1) g.push([]); });
  const keys = new Set(scenes.flatMap((s) => [...s.items.flatMap((x) => split(x.label)), ...(s.head.match(/[*!]([^*!]+)[*!]/g) || []).flatMap(split)]).map(bare).filter((w) => w.length > 2 && !SMALL_WORDS.has(w) && !FREE.has(w)));
  return g.flatMap((s) => { const n = Math.ceil(s.length / max); return Array.from({ length: n }, (_, k) => s.slice(Math.round((k * s.length) / n), Math.round(((k + 1) * s.length) / n))); })
    .filter((x) => x.length).map((x) => { const k = x.map((w, i) => [i, bare(w.w)]).filter(([, w]) => keys.has(w)).sort((p, q) => q[1].length - p[1].length)[0]; return { t: x[0].t, words: x.map((w) => w.w), key: k ? k[0] : -1 }; });
}

// ---------------------------------------------------------------- the AI's part
export function scenePrompt(part, { index = 0, total = 1, brand = '' } = {}) {
  return `You plan simple pictures for an explainer video${brand ? ` by "${brand}"` : ''} that a person who knows nothing about computers must understand.
Part ${index + 1} of ${total}: "${part.title}". The narration is fixed:
${part.says.map((s, i) => `${i + 1}: ${s}`).join('\n')}

Divide ALL sentences, in order, into scenes of 1 to 4 sentences. For each scene choose the ONE kind that explains it best:
- "flow": 2-4 things, something goes from one to the next (arrows are drawn). An item may have "via": the thing that travels to it. With exactly 2 items you may add "back": {"label","on"} for what comes back.
- "versus": exactly 2 things compared. Good one tone "green", bad one "red".
- "bars": 2-4 amounts of the SAME kind, each with "value".
- "big": 1-3 important numbers, each with "value" and a "label" that says what it counts.
- "pile": 1-3 small amounts drawn as little squares, each with "value" (a whole number up to 120).
- "list": 2-4 steps, rules or reasons.
- "chat": 2-4 messages, "who" is "you" or "ai".
- "meter": 1-2 things that run full or run out. - "row": 2-4 things that belong together, no arrows.
- "say": no picture, the sentence itself in big letters; only for one short strong sentence. Add "icon".
Item fields: "on" = the one to three words, copied exactly, at which it appears; "label" = 1 to 3 words; "sub" = up to 5 words (optional); "icon"; "tone" = "blue", "red" (bad, expensive) or "green" (good, cheap), optional.
STRICT: every word and every number in "label", "sub", "via" and "value" must be spoken in that scene's own sentences. Nothing else may be shown.
"head": a headline of 2 to 6 very easy words for the scene, with its key part between *stars* (or between !marks! when it is bad news). "tag": 1 to 3 words from the narration naming what we look at.
A viewer without sound must understand the picture: labels are things or full short phrases ("Cheap" alone is weak, "Reading is cheap" is good). Use "flow" only when something really goes from the first to the second, "versus" only for two things that are compared.
Use at least four different kinds. Never the same kind three times in a row.
Icons: ${SIMPLE_ICONS.join(', ')}
Reply with JSON only: {"scenes":[{"s":[1,3],"kind":"flow","head":"A helper with *no memory*","tag":"helper","items":[{"on":"ask","label":"You","icon":"user"},{"on":"helper","label":"Helper","icon":"mood-smile","via":"question","tone":"blue"}],"back":{"on":"answers","label":"answer"}}]}`;
}
const inTime = (promise, ms) => { let h; return Promise.race([promise, new Promise((r) => { h = setTimeout(() => r(null), ms); })]).finally(() => clearTimeout(h)); };
/** One request per part; a part with scenes of its own (ready) is not asked for. Never throws, never holds: a silent AI leaves the part to the rules (SE4). */
export async function askScenes(parts, { ready = [], call, brand = '', log = () => {}, gapMs = 0, budgetMs = 24 * 60000, callMs = 4 * 60000, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const t0 = now(); let silent = 0; const out = [];
  for (const [i, part] of parts.entries()) {
    if (ready[i]) { out.push(ready[i]); log(`[simple] part ${i + 1}: ${ready[i].length} finished scenes`); continue; }
    let best = null; let why = [];
    for (let a = 0; call && silent < 2 && a < 2 && now() - t0 < budgetMs; a++) {
      if ((i || a) && gapMs) await sleep(gapMs);
      let raw = null; try { raw = await inTime(call(scenePrompt(part, { index: i, total: parts.length, brand }) + (why.length ? `\nYour last plan had these mistakes, do not repeat them:\n- ${why.slice(0, 8).join('\n- ')}` : '')), callMs); } catch { raw = null; }
      const got = raw ? readScenes(raw, part.says) : null;
      if (got) got.share = got.scenes.reduce((n, x) => n + x.b - x.a + 1, 0) / part.says.length;
      if (got && (!best || got.share > best.share)) best = got;
      if (got && got.share >= 0.75) break; // the rules fill the rest
      why = got ? [...got.why, 'every sentence must belong to a scene'] : [];
    }
    silent = best && best.scenes.length ? 0 : silent + 1;
    out.push(best ? best.scenes : []);
    log(best ? `[simple] part ${i + 1}: ${best.scenes.length} scenes from the AI for ${Math.round(best.share * 100)}% of the sentences, ${best.bad} thrown away${best.why.length ? ` (${best.why.slice(0, 4).join('; ')})` : ''}` : `[simple] part ${i + 1}: no answer from the AI, the built-in rules draw it`);
  }
  return out;
}

// ---------------------------------------------------------------- headlines and the thumbnail
const longest = (s) => { const w = split(s); let k = -1; w.forEach((x, i) => { const b = bare(x); if (!SMALL_WORDS.has(b) && !FREE.has(b) && (k < 0 || b.length >= bare(w[k]).length)) k = i; }); return k; };
/** "What happens when you press Send" → its strongest word in blue. */
export function markTitle(s) { const t = String(s || '').replace(/[*!]/g, '').trim(); const k = longest(t); return split(t).map((w, i) => (i === k ? w.replace(/^(["“(]?)(.*?)([.,;:?"”)]*)$/, '$1*$2*$3') : w)).join(' '); }
/** Every scene has a headline (own: it is new here): its own, or the one before it in the same part, or the title of the part. */
export function withHeads(scenes, parts) {
  let last = ''; let part = -1;
  return scenes.map((s) => { if (s.part !== part) { part = s.part; last = ''; } const own = Boolean(s.head) && s.head !== last; const head = s.head || last || markTitle(parts[s.part].title); last = head; return { ...s, head, own }; });
}
withHeads.mark = markTitle;
const RED = /\b(cost|costs|bill|pay|pays|price|expensive|lose|loses|lost|wrong|lie|lies|fake|risk|danger|limit|stop|never|broke|crash|debt|steal|secret|waste|makes things up|forgets)\b/i;
export const THUMB_TOOLS = ['chatgpt', 'gemini', 'claude', 'copilot', 'perplexity', 'metaai', 'grok']; // not DeepSeek: its logo is a whale (owner: no animals)
const THUMB_NAMES = { chatgpt: /chat ?gpt|openai/i, gemini: /gemini/i, claude: /claude|anthropic/i, copilot: /copilot/i, perplexity: /perplexity/i, metaai: /\bmeta\b/i, grok: /\bgrok\b/i };
/** SE10: words that say the topic (the video's own words "plain | boxed", or its title) under a row of four AI tool icons. */
export function thumbFor(title, own = '') {
  const clean = (s) => String(s || '').replace(/[*!"“”]/g, '').split(/\s[-–—]\s/)[0].trim();
  let lines = String(own || '').split('|').map(clean).filter(Boolean);
  if (lines.length < 2) {
    let t = clean(title).replace(/[.]$/, ''); if (t.length > 44) { const head = t.split(/[,:;]\s/)[0]; if (split(head).length >= 4) t = head; }
    const w = split(t); const rows = Math.min(w.length, t.length > 40 ? 3 : 2); lines = [];
    for (let left = rows, i = 0; left > 0; left--) { // even lines; no line ends on a small word
      const rest = w.slice(i); let best = rest.length; let score = Infinity; const goal = rest.join(' ').length / left;
      if (left > 1) for (let n = 1; n <= rest.length - left + 1; n++) { const v = Math.abs(rest.slice(0, n).join(' ').length - goal) + (SMALL_WORDS.has(bare(rest[n - 1])) ? 4 : 0); if (v < score) { score = v; best = n; } }
      lines.push(rest.slice(0, best).join(' ')); i += best;
    }
  }
  const all = `${title} ${own}`; const named = THUMB_TOOLS.filter((k) => THUMB_NAMES[k].test(all)); const rest = THUMB_TOOLS.slice(2); const at = [...clean(title)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % rest.length;
  const tools = [...new Set([...named, 'chatgpt', 'gemini', ...rest.slice(at), ...rest])].slice(0, 4); // the tools change from video to video
  return { lines, tools, tone: RED.test(all) ? 'red' : 'navy' };
}
