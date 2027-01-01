// The quiet documentary, planning half (docs/superpowers/specs/2026-12-28-quiet-documentary-template.md): spoken lines with
// their word times → what is on the screen, every few seconds: dim film, or a charcoal card. Pure; no network, no files.
// Everything shown is copied from the sentence being spoken. The AI only suggests film searches and which two amounts to
// compare; without it the rules here plan the whole video (QD6).

export const isQuietTemplate = (meta) => meta?.doc_presentation?.style === 'quiet';
export const hasQuietShorts = (meta) => meta?.short_presentation?.style === 'quiet';
export const QUIET = Object.freeze({ fps: 30, chapterCard: 2.7, endCard: 3.4, film: 6.4, minShot: 1.7, calm: 4, joined: 7.5, rowChars: 36, maxCards: 3, maxLines: 2, maxFilm: 3 });

const squash = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const tokensOf = (s) => String(s || '').split(/\s+/).filter(Boolean);
const tidy = (s) => String(s || '').replace(/\s+/g, ' ').replace(/^[\s,;:—–-]+|[\s,;:.!—–-]+$/g, '').trim();
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** Silence after a line: people need a moment after a thought; a new chapter gets its card (QD3). */
export function quietGap(say, { lastOfPart = false, toChapter = false, last = false } = {}) {
  if (last) return QUIET.endCard - 1;
  if (lastOfPart) return toChapter ? QUIET.chapterCard + 0.5 : 1.1;
  const n = tokensOf(say).length;
  return /\?["”’]?$/.test(say) ? 0.8 : n <= 4 ? 0.6 : n <= 12 ? 0.55 : 0.7;
}

/** When every written word starts inside its line (ms). The voice may split or join words; gaps are filled evenly. */
export function wordStarts(say, words) {
  const toks = tokensOf(say).map(squash);
  const vs = (words || []).map((w) => squash(w.w));
  const t = toks.map(() => null);
  let p = 0;
  toks.forEach((s, k) => {
    if (!s) return;
    for (let q = p; q < Math.min(vs.length, p + 5); q++) {
      if (vs[q] && (vs[q] === s || (vs[q].length > 2 && s.startsWith(vs[q])) || (s.length > 2 && vs[q].startsWith(s)))) { t[k] = words[q].t0; p = q + 1; return; }
    }
  });
  const end = words && words.length ? words[words.length - 1].t1 : 0;
  for (let k = 0; k < t.length; k++) {
    if (t[k] !== null) continue;
    const a = k ? t[k - 1] : 0;
    let j = k; while (j < t.length && t[j] === null) j += 1;
    const b = j < t.length ? t[j] : end;
    t[k] = Math.round(k ? a + (b - a) / (j - k + 1) : a);
  }
  return t;
}

// ---- numbers: only as the sentence writes them (QD5) ----
const NUM = /([$£€])?\b(\d[\d,]*(?:\.\d+)?)(?:[ -]?(million|billion|trillion|thousand)\b)?(?: ?(%|percent\b|per cent\b))?(?: (dollars|pounds|cents|years?|months?|weeks?|days?|hours?|minutes?|people|times|acres|miles)\b)?/g;
const SCALE = { thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 };
export function numbersSaid(say) {
  const out = [];
  for (const m of String(say).matchAll(NUM)) {
    const [text, cur, digits, scale, pct, noun] = m;
    const n = Number(digits.replace(/,/g, '')) * (SCALE[scale] || 1);
    const year = !cur && !scale && !pct && !noun && /^(1[4-9]|20)\d\d$/.test(digits);
    const unit = cur || /^(dollars|pounds)$/.test(noun || '') ? 'money' : pct ? 'pct' : noun ? noun.replace(/s$/, '') : year ? 'year' : 'count';
    // "85-year-old", "3rd", "1950s": not amounts
    if (/^(?:-|st\b|nd\b|rd\b|th\b|s\b)/.test(String(say).slice(m.index + text.length))) { if (!year || !/^s\b/.test(String(say).slice(m.index + text.length))) continue; }
    out.push({ text: tidy(text).replace(/ ?(percent|per cent)$/, '%'), n, unit, at: m.index, end: m.index + text.length });
  }
  return out;
}
const tokenAt = (say, idx) => tokensOf(String(say).slice(0, idx + 1)).length - 1;

const BAD = /\b(debts?|owed?|owing|lost|lose|losing|losses|fees?|interest|broke|bankrupt\w*|failed|failure|creditors?|ruin\w*|collapsed?)\b/i;
export const toneOf = (s) => (BAD.test(s) ? 'red' : 'lime');

const WEAK_START = /^(and|but|so|that|which|who|when|because|then|or|with|to|of|for|in|on|at|by|from|as|if|while|it|was|were|is|are|had|has)\b\s*/i;
const STOP_END = /\s+(a|an|the|of|to|and|or|but|that|which|his|her|their|with|for|in|on|at|by|from|as|its)$/i;
/** The words around a number: at most n of them, from the number's own clause. */
function aroundNumber(say, num) {
  const before = tidy(say.slice(0, num.at).split(/[,;:—–]|[.!?]\s/).pop());
  const after = tidy(say.slice(num.end).split(/[,;:.!?—–]/)[0]);
  const b = tokensOf(before);
  if (b.length >= 2) return { small: cap(tidy((b.length > 7 ? b.slice(-6).join(' ') : b.join(' ')).replace(b.length > 7 ? WEAK_START : /^(and|but|so|because)\s+/i, ''))), below: '' };
  const a = tokensOf(after);
  let below = a.slice(0, 7).join(' ');
  while (STOP_END.test(below)) below = below.replace(STOP_END, '');
  return { small: '', below };
}

/** Two balanced rows, broken where a reader would breathe. */
export function twoRows(text) {
  const t = tokensOf(tidy(text));
  if (t.length < 4) return [t.join(' ')];
  let best = null;
  for (let i = 1; i < t.length; i++) {
    const a = t.slice(0, i).join(' ');
    const b = t.slice(i).join(' ');
    const score = Math.abs(a.length - b.length) + (STOP_END.test(` ${a}`) ? 14 : 0) - (/[,;:.]$/.test(a) ? 9 : 0) + (i === 1 || i === t.length - 1 ? 6 : 0);
    if (!best || score < best.score) best = { score, rows: [a, b] };
  }
  return best.rows;
}

const MONTHS = 'January February March April May June July August September October November December Monday Tuesday Wednesday Thursday Friday Saturday Sunday'.split(' ');
const NOT_NAME = new Set([...MONTHS, 'The', 'A', 'An', 'He', 'She', 'It', 'They', 'You', 'We', 'I', 'In', 'On', 'At', 'And', 'But', 'So', 'When', 'His', 'Her', 'That', 'This', 'If', 'Not', 'No', 'Then', 'Now', 'Imagine', 'What', 'Why', 'How', 'Every', 'By', 'After', 'Before', 'Even', 'For', 'With', 'African', 'Wall', 'Street', 'American', 'English', 'Mr', 'Mrs']);
/** A full name (two to four capitalised words in a row) not shown before. */
export function newName(say, seen) {
  for (const m of say.matchAll(/\b[A-Z][a-z’']+(?:[A-Z][a-z]+)?(?: (?:[A-Z]\.|[A-Z][a-z’']+(?:[A-Z][a-z]+)?)){1,3}(?: and (?:Company|Electric|Sons))?/g)) {
    let parts = m[0].replace(/[’']s$/, '').split(' ');
    let skip = 0;
    while (parts.length && NOT_NAME.has(parts[0])) { skip += parts[0].length + 1; parts = parts.slice(1); }
    const name = parts.join(' ');
    if (parts.length < 2 || parts.some((p) => MONTHS.includes(p)) || seen.has(name)) continue;
    // "in New York" is a place, not somebody (the film label shows places)
    if (/\b(in|from|at|near|outside|of|to)\s$/i.test(say.slice(0, m.index + skip))) continue;
    return { name, at: m.index + skip };
  }
  return null;
}
export function newPlace(say, seen) {
  const m = say.match(/\b(?:[Ii]n|[Nn]ear|[Oo]utside|[Ff]rom) ((?:[A-Z][a-z]+)(?:,? [A-Z][a-z]+){0,3})/);
  if (!m) return null;
  const name = m[1].replace(/,? (?:He|She|It|They|The|But|And)$/, '');
  if (name.length < 4 || name.split(/,? /).some((p) => NOT_NAME.has(p)) || seen.has(name)) return null;
  if (/^ and (?:Company|Electric|Sons)\b/.test(say.slice(m.index + m[0].length))) return null; // a firm, cut in half
  return { name, at: m.index + m[0].length - m[1].length };
}

const listOf = (say) => {
  const m = say.match(/^(.{4,60}?), ([^,]{3,30})(?:, ([^,]{3,30}))?,? (?:and|or) ([^,.!?]{3,34})[.!?]?$/);
  if (!m) return null;
  const items = [tidy(m[1].split(/[:—–]/).pop()), m[2], m[3], m[4]].filter(Boolean).map(tidy);
  return items.length >= 3 && items.every((x) => tokensOf(x).length <= 5 && x.length <= 30) ? items : null;
};

/** The best card for a sentence, or null (then it is film). All text is the sentence's own. */
export function cardFor(say, { names = new Set(), choice = null } = {}) {
  const nums = numbersSaid(say);
  const tone = toneOf(say);
  const q = say.match(/[“"]([^”"]{12,120})[”"]/);
  if (q) return { kind: 'quote', text: tidy(q[1]), at: q.index };
  const share = say.match(/\b(\d{1,2}|100)(?: ?%| percent| per cent) of\b/) || say.match(/\b(\d{1,2}) (?:out of|in) (?:every )?100\b/);
  if (share && Number(share[1]) > 0) return { kind: 'dots', n: Number(share[1]), text: `${share[1]} in 100`, c: tone, at: share.index };
  const strong = nums.filter((x) => x.unit !== 'year' && x.unit !== 'count');
  const chg = say.match(/\bfrom\b[^;]*?\bto\b/i);
  if (chg && strong.length >= 2) {
    const [a, b] = strong.filter((x) => x.at > chg.index);
    if (a && b && a.unit === b.unit && a.n !== b.n && /\bto\b/i.test(say.slice(a.end, b.at)) && b.at - a.end < 40) return { kind: 'rise', a: { text: a.text, n: a.n }, b: { text: b.text, n: b.n }, at: a.at, at2: b.at };
  }
  if (choice?.compare) return { kind: 'bars', rows: choice.compare, at: choice.compare[0].pos };
  if (strong.length) {
    const top = strong.find((x) => x.unit === 'money') || strong[0];
    return { kind: 'big', num: top.text, ...aroundNumber(say, top), c: tone, at: top.at };
  }
  const list = listOf(say);
  if (list) return { kind: 'list', rows: list.map(cap), at: 0 };
  const nm = newName(say, names);
  if (nm) return { kind: 'name', name: nm.name, at: nm.at };
  const n = tokensOf(say).length;
  if (n >= 2 && n <= 10 && say.length <= 62) return { kind: 'lines', rows: twoRows(say), c: tone, at: 0 };
  return null;
}

/** A key phrase for a sentence that is too long for a card: its last short clause. */
export function clauseCard(say) {
  const parts = String(say).split(/(?<=[,;:—–])\s+/);
  for (let k = parts.length - 1, at = say.length; k >= 0; k--) {
    at = say.lastIndexOf(parts[k], at);
    const t = tidy(parts[k].replace(/^(and|but|so|because|which|who|that)\s+/i, ''));
    const n = tokensOf(t).length;
    if (parts.length > 1 && !/^(until|although|if|when|while|after|before|unless|whether)\b/i.test(t) && n >= 3 && n <= 9 && t.length <= 58) return { kind: 'lines', rows: twoRows(cap(t)), c: toneOf(t), at };
  }
  return null;
}

// ---- film searches ----
const FILM = [
  [/\b(credit cards?|card)\b/i, ['credit card payment hand', 'person holding credit card']],
  [/\b(debts?|owed?|bills?|payments?|creditors?|loans?)\b/i, ['paying bills at table', 'unpaid bills envelope', 'person calculating bills night']],
  [/\b(stocks?|shares|invest\w*|market|dividends?|broker)\b/i, ['reading newspaper table', 'stock exchange building columns', 'old newspaper hands']],
  [/\b(bank|banker|savings|account)\b/i, ['bank building columns', 'coins in hand', 'old bank vault']],
  [/\b(house|home|houses|rent|mortgage|neighbou?rs?|street)\b/i, ['quiet suburban street', 'house window light evening', 'front door old house']],
  [/\b(cars?|truck|drove|garage|mechanic|gas station)\b/i, ['old car driving road', 'mechanic hands garage', 'old pickup truck']],
  [/\b(work\w*|job|office|secretary|clerk|desk)\b/i, ['typewriter desk hands', 'person working desk lamp', 'office corridor empty']],
  [/\b(factory|business|company|shop|store|partners?)\b/i, ['old workshop hands', 'warehouse worker walking', 'small shop window street']],
  [/\b(clothes|coat|shoes|suit|dress|watch|luxury|expensive|rich)\b/i, ['old coat hanging', 'polished shoes walking', 'luxury car night street']],
  [/\b(food|meal|breakfast|coffee|lunch|dinner|kitchen|table)\b/i, ['coffee cup window morning', 'kitchen table morning light']],
  [/\b(died|death|funeral|will|estate|lawyer)\b/i, ['signing document pen', 'empty chair window light', 'autumn leaves path']],
  [/\b(hospital|library|school|college|university|charity|gave|donat\w*)\b/i, ['library shelves', 'old university building', 'hands holding hands']],
  [/\b(war|army|soldiers?|served)\b/i, ['old letters photographs', 'soldier silhouette walking']],
  [/\b(book|write|wrote|read|letter|newspaper|paper|ledger)\b/i, ['writing in notebook hand', 'old book pages', 'reading newspaper table']],
  [/\b(years?|decades?|time|slow\w*|wait\w*|patien\w*|every (?:day|week|month))\b/i, ['clock ticking wall', 'trees wind time lapse', 'snow falling street']],
  [/\b(quiet\w*|silen\w*|nobody|no one|alone|secret\w*)\b/i, ['empty street evening', 'person looking out window', 'lake morning mist']],
  [/\b(family|wife|husband|father|mother|friends?)\b/i, ['old hands table', 'house window light evening', 'people walking park autumn']],
  [/\b(buy\w*|bought|spend\w*|spent|shopping|price|sale)\b/i, ['shopping street people walking', 'counting dollar bills', 'wallet on table']],
  [/\b(money|cash|dollars?|wealth\w*|fortune)\b/i, ['counting dollar bills', 'dollar bills table', 'coins jar table']],
];
export const QUIET_NEUTRAL = Object.freeze(['lake morning mist', 'person walking autumn path', 'small town street', 'rain on window', 'person looking out window', 'quiet street evening', 'hands writing notebook', 'old wooden house', 'train window landscape', 'empty road trees']);
const AVOID = new Set(('bikini lingerie underwear naked nude sexy sensual kissing kiss gun guns pistol rifle shooting blood bloody drug drugs syringe suicide corpse horror zombie halloween child children kid kids boy boys girl girls baby toddler teen teenager pregnant '
  + 'wedding bride christmas santa party disco nightclub dj dancing dancer beer wine whiskey alcohol cocktail smoking cigarette vape logo text subscribe green chroma animation animated cartoon 3d render template mockup christ crucifix church mosque temple flag protest police mask covid clown '
  + 'puppy cat kitten selfie vlog tiktok makeup fashion model yoga crypto bitcoin cryptocurrency billboard advertisement advertising brand sunglasses signs signboard supermarket nightlife restaurant tshirt lira rubles zloty yen yuan pesos social instagram glitter neon casino poker gambling drone vr robot euro euros rupee rupees pound pounds sterling british pride rainbow lgbt lgbtq islamic arabic quran muslim prayer praying octopus toy plush playing playful band concert energetic creepy scary fire burning flames proud vote votes voting voter voters election elections campaign badge badges skateboard skateboards skateboarder').split(' '));
const slugWords = (url) => (String(url || '').toLowerCase().split('/').filter(Boolean).pop() || '').split(/[^a-z0-9]+/).filter((w) => w && !/^\d{3,}$/.test(w));
// Words of a search that only say where or how: a clip that shares nothing but these does not show what was meant
// (28 Dec: "receipt on countertop" got a dessert on a countertop, "name engraved on wall" got carvings on a wall).
const PLACE_WORDS = new Set(('a an and at being beside by for from her his in into its near next of off on onto out over the their to under up with without '
  + 'table wall shelf desk countertop counter floor room door window corner inside interior outside background closeup close view scene shot pan camera light lights lighting dark darkness '
  + 'old new small large big tiny quiet empty closed open slow simple single plain personal unused steady warm soft cold bright calm modest ordinary unseen vintage dusty '
  + 'person people man woman men women hand hands someone holding putting taking looking morning evening night day sunrise sunset time').split(' '));
const ALIKE = ['cash money dollar bills banknotes currency coins paycheck wages counting', 'wood firewood firewoods logs axe', 'car cars vehicle vehicles automobile truck', 'street road avenue sidewalk town', 'house home cottage cabin houses homes farmhouse',
  'book books library reading', 'letter letters paper papers document documents certificate envelope receipt contract signing', 'note notes notebook journal diary writing', 'coffee tea cup mug', 'desk office workplace', 'phone smartphone telephone', 'clock watch stopwatch hourglass', 'coat jacket coats clothes'].map((l) => l.split(' '));
const stem = (w) => w.slice(0, 5);
/** Does the clip's own address name what the search is about? (a search made of place words only always fits) */
export function quietClipFits(url, search) {
  const core = String(search || '').toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 1 && !PLACE_WORDS.has(w));
  if (!core.length) return true;
  const has = new Set(slugWords(url).map(stem));
  return core.some((w) => [w, ...ALIKE.filter((l) => l.includes(w)).flat()].some((x) => has.has(stem(x))));
}
// clips seen in the private tests of 28 Dec that no word gives away: foreign banknotes, brand boxes, slogans on shirts, foreign labels; of 1 Jan 2027: a jacket with pride pins, a VOTE badge
const SEEN_BAD = new Set(['34579090', '34579097', '4201548', '9029219', '6353297', '10503923', '7501211', '36655087', '5849643',
  '10503761', '4669317', '4669329']);
const clipNo = (url) => (String(url || '').match(/(\d{5,})\/?$/) || [])[1];
export const quietClipAllowed = (url, search = '') => !SEEN_BAD.has(clipNo(url)) && !slugWords(url).some((w) => AVOID.has(w)) && quietClipFits(url, search);

/** An AI film search is used only when it is short, plain and names nobody from the story (stock film never shows them). */
export function cleanSearch(q, names = new Set()) {
  const nm = new Set([...names].flatMap((n) => tokensOf(n).map(squash)));
  const w = String(q || '').toLowerCase().replace(/[^a-z\s-]/g, ' ').split(/[\s-]+/).filter((x) => x.length > 1 && !nm.has(x));
  return w.length >= 2 && w.length <= 7 && !w.some((x) => AVOID.has(x)) ? w.slice(0, 5).join(' ') : null;
}

/** All full names in the script: they are never searched, and each gets one name card. */
export function namesIn(says) {
  const seen = new Set();
  for (const s of says) for (let n = newName(s, seen); n; n = newName(s, seen)) seen.add(n.name);
  return seen;
}

// ---- the AI's part: small, and checked word by word ----
export function quietPrompt(sentences, { title = '', brand = '' } = {}) {
  return `You pick the pictures for a calm documentary${brand ? ` by "${brand}"` : ''}. Part: "${title}".
For EVERY numbered sentence give "film": 2 to 5 plain English words to search a stock film library. Something a camera can film that fits what is said: a place, hands, an object, a street, a room. No names, no numbers, no feelings, no text or screens.
Only when one sentence says two amounts of the same kind that should be compared, add "compare": two rows, "label" (1 to 3 words copied from the sentence) and "value" (the amount exactly as written).
Sentences:
${sentences.map((s, i) => `${i + 1}. ${s}`).join('\n')}
Return ONLY JSON: {"cues":[{"n":1,"film":"old farmhouse winter road"},{"n":2,"film":"paying bills at table","compare":[{"label":"Daniel","value":"$150"},{"label":"Ruth","value":"$250"}]}]}`;
}
export function readQuietChoices(raw, sentences, names = new Set()) {
  const out = sentences.map(() => ({}));
  let kept = 0;
  for (const c of Array.isArray(raw?.cues) ? raw.cues : []) {
    const k = Number(c?.n) - 1;
    if (!out[k]) continue;
    const film = cleanSearch(c.film, names);
    if (film) { out[k].film = film; kept += 1; }
    const say = sentences[k];
    const said = numbersSaid(say);
    const rows = (Array.isArray(c.compare) ? c.compare : []).map((r) => {
      const v = numbersSaid(String(r?.value || ''))[0];
      const hit = v && said.find((x) => x.n === v.n && x.unit !== 'year');
      const label = tidy(String(r?.label || '')).slice(0, 24);
      const ok = hit && label && tokensOf(label).length <= 4 && tokensOf(label).every((w) => tokensOf(say).some((s) => squash(s) === squash(w)));
      return ok ? { label: cap(label), v: hit.n, text: hit.text, unit: hit.unit, pos: hit.at } : null;
    }).filter(Boolean);
    if (rows.length === 2 && rows[0].unit === rows[1].unit && rows[0].v !== rows[1].v && rows[0].label !== rows[1].label && Math.min(rows[0].v, rows[1].v) > 0) out[k].compare = rows.sort((a, b) => a.pos - b.pos);
  }
  return { choices: out, kept };
}

/** One small call per part. Two parts without an answer = an outage: the rules do the rest (QD6). */
export async function askQuiet(parts, { call = null, brand = '', names = new Set(), log = () => {}, gapMs = 6000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const out = [];
  let silent = 0;
  let kept = 0;
  for (const [i, p] of parts.entries()) {
    let got = null;
    if (call && silent < 2) {
      if (i && gapMs) await sleep(gapMs);
      try { const raw = await call(quietPrompt(p.says, { title: p.title, brand })); if (raw && Array.isArray(raw.cues)) got = readQuietChoices(raw, p.says, names); } catch { got = null; }
      silent = got ? 0 : silent + 1;
    }
    kept += got ? got.kept : 0;
    out.push(...(got ? got.choices : p.says.map(() => ({}))));
  }
  log(`[quiet] film searches: ${kept} from the AI, the rest from the built-in list`);
  return out;
}

/**
 * lines (speechTimeline) + parts → shots covering 0..total without a gap:
 * { kind, from, to, …card data, search? (film), say }. Row times (`at`) are seconds inside the shot.
 */
export function quietShots(lines, parts, total, { choices = [], brand = '', seed = 0, pace = null } = {}) { // pace: a Short's own rhythm
  const L = { ...QUIET, ...pace };
  const shots = [];
  const names = new Set();
  const labels = new Set();
  const turn = new Map();
  let neutral = seed;
  let lastSearch = '';
  let cards = 0, films = 0, lastKind = '';
  const ruleSearch = (say) => {
    const hits = FILM.filter(([re]) => re.test(say));
    for (const [re, list] of hits) { const n = turn.get(re) ?? seed; turn.set(re, n + 1); const s = list[n % list.length]; if (s !== lastSearch) return s; }
    let s; do { s = QUIET_NEUTRAL[neutral % QUIET_NEUTRAL.length]; neutral += 1; } while (s === lastSearch);
    return s;
  };
  const film = (from, to, say, i, label = null, starts = null, lineStart = 0) => {
    const n = Math.max(1, Math.round((to - from) / L.film));
    let a = from;
    for (let k = 0; k < n; k++) {
      let b = k === n - 1 ? to : from + ((to - from) * (k + 1)) / n;
      if (k < n - 1 && starts) { // change on a word, not in the middle of one
        const near = starts.map((t) => lineStart + t / 1000 - 0.05).filter((t) => t - a >= L.minShot && to - t >= L.minShot).sort((x, y) => Math.abs(x - b) - Math.abs(y - b))[0];
        if (near) b = near;
      }
      const own = (k === 0 && choices[i]?.film !== lastSearch) || L.openOnFilm ? choices[i]?.film || null : null; // a Short's long line shows two clips of the same thing
      const alt = ruleSearch(say); // used when no clip shows what the AI asked for
      const s = own || alt;
      lastSearch = s;
      const lab = label && label.t >= a - 0.01 && label.t < b ? { label: label.text, at: Math.max(0.05, label.t - a) } : {};
      shots.push({ kind: 'film', from: a, to: b, search: s, ...(own && alt !== own ? { alt } : {}), say, ...lab });
      a = b;
    }
  };
  lines.forEach((l, i) => {
    const start = l.startMs / 1000;
    const end = start + l.ms / 1000;
    const next = lines[i + 1];
    const newPart = next && next.si !== l.si;
    const chapter = newPart && parts[next.si].no;
    const from = i ? shots[shots.length - 1].to : 0;
    const to = !next ? Math.min(total, end + 0.35) : chapter ? end + 0.35 : next.startMs / 1000 - 0.05;
    const starts = wordStarts(l.say, l.words);
    const tAt = (idx) => start + (starts[Math.max(0, tokenAt(l.say, idx))] || 0) / 1000;
    const inShot = (idx, a) => Math.max(0.05, Math.round((tAt(idx) - a - 0.05) * 100) / 100);
    let c = cardFor(l.say, { names, choice: choices[i] });
    // a rhythm, never a slideshow of text and never a minute of film
    if (c && L.openOnFilm && !i) c = null;
    if (c && !(L.openOnFilm && c.kind === 'name' && cards < 2) && (cards >= L.maxCards || (c.kind === lastKind && (c.kind === 'lines' || cards >= 2)) || (c.kind === 'lines' && cards >= L.maxLines))) c = null;
    if (!c && films >= L.maxFilm && !(L.openOnFilm && !i)) c = clauseCard(l.say);
    if (c && to - from < L.minShot && c.kind !== 'lines') c = null;
    // calm (QD2): short sentences share a picture. Two of them stand on one card, or the film simply runs on.
    const prev = shots[shots.length - 1];
    const samePart = i && lines[i - 1].si === l.si;
    const short = tidy(l.say);
    if (samePart && prev.kind === 'lines' && !prev.shared && short.length <= L.rowChars && tidy(prev.say).length <= L.rowChars && (!c || c.kind === 'lines')) {
      prev.rows = [{ text: tidy(prev.say), at: 0.1 }, { text: short, at: Math.round((start - prev.from) * 100) / 100 }];
      Object.assign(prev, { to, shared: true, say: `${prev.say} ${l.say}`, c: toneOf(l.say) });
    } else if (samePart && prev.kind === 'film' && !(c && c.kind !== 'lines') && (c ? prev.to - prev.from < L.calm : to - from < L.calm) && to - prev.from <= L.joined) {
      prev.to = to; prev.say += ` ${l.say}`;
    } else
    if (!c) {
      const y = numbersSaid(l.say).find((x) => x.unit === 'year');
      const pl = newPlace(l.say, labels);
      const lab = pl ? { text: pl.name, t: tAt(pl.at) } : y && !labels.has(y.text) ? { text: y.text, t: tAt(y.at) } : null;
      if (lab) labels.add(lab.text);
      film(from, to, l.say, i, lab, starts, start);
      cards = 0; films += 1; lastKind = 'film';
    } else {
      let a = from;
      const anchor = tAt(c.at);
      if (anchor - from > 3 && to - anchor >= L.minShot + 0.4) { a = anchor - 0.25; film(from, a, l.say, i, null, starts, start); }
      const s = { ...c, from: a, to, say: l.say };
      delete s.at;
      if (c.kind === 'name') names.add(c.name);
      // each row comes in on its own first word
      let pos = c.at || 0;
      const rowAt = (text) => { const k = l.say.toLowerCase().indexOf(String(text).toLowerCase(), pos); if (k >= 0) { pos = k + 1; return inShot(k, a); } return 0.1; };
      if (c.kind === 'lines' || c.kind === 'list') s.rows = c.rows.map((text) => ({ text, at: rowAt(text) }));
      else if (c.kind === 'bars') s.rows = c.rows.map((r) => ({ label: r.label, v: r.v, text: r.text, at: inShot(r.pos, a) }));
      else if (c.kind === 'rise') { s.t1 = inShot(c.at, a); s.t2 = inShot(c.at2, a); delete s.at2; }
      else s.t = inShot(c.at, a);
      // a card that has said everything gives way to film
      const lastAt = Math.max(s.t || 0, s.t2 || 0, ...(s.rows || []).map((r) => r.at || 0));
      if (to - a > 8 && to - (a + lastAt + 3.4) >= 2.2) { s.to = a + lastAt + 3.4; shots.push(s); film(s.to, to, l.say, i, null, starts, start); cards = 0; films = 1; lastKind = 'film'; }
      else { shots.push(s); cards += 1; films = 0; lastKind = c.kind; }
    }
    if (chapter) { shots.push({ kind: 'chapter', from: to, to: next.startMs / 1000 - 0.05, no: parts[next.si].no, text: parts[next.si].title }); cards = 1; films = 0; lastKind = 'chapter'; }
  });
  const tail = shots[shots.length - 1].to;
  if (total - tail > 0.5) shots.push({ kind: 'end', from: tail, to: total, text: brand, search: QUIET_NEUTRAL[seed % QUIET_NEUTRAL.length] });
  else shots[shots.length - 1].to = total;
  return shots.map((s) => ({ ...s, f0: Math.round(s.from * L.fps), f1: Math.round(s.to * L.fps) })).filter((s) => s.f1 > s.f0);
}

/** The thumbnail's 1–4 rows of capitals, the last one in colour (QD9). A long title keeps its first clause. */
export function quietThumbRows(text, { width = 640, max = 150 } = {}) {
  let t = String(text || '').replace(/[|—–].*$/, '').replace(/["“”]/g, '').replace(/[’`]/g, "'").toUpperCase().trim();
  if (tokensOf(t).length > 6 && /[:,]/.test(t)) t = t.split(/[:,]/).map(tidy).filter((x) => tokensOf(x).length >= 2).sort((a, b) => tokensOf(a).length - tokensOf(b).length)[0] || t;
  const w = tokensOf(t.replace(/[.:,;]+$/, ''));
  if (!w.length) return [];
  let best = null;
  for (let m = 0; m < 1 << Math.min(w.length - 1, 10); m++) {
    const rows = [[w[0]]];
    w.slice(1).forEach((x, i) => { if (m & (1 << i)) rows.push([x]); else rows[rows.length - 1].push(x); });
    if (rows.length > 4) continue;
    const txt = rows.map((r) => r.join(' '));
    const long = Math.max(...txt.map((x) => x.length));
    const size = Math.min(max, width / (0.76 * long), 560 / (rows.length * 1.08));
    const score = size - (txt.some((x) => /^(A|AN|THE|OF|TO|IT|IS|AND|IN|ON|FOR|OR)$/.test(x)) ? 25 : 0) - rows.length * 0.5;
    if (!best || score > best.score) best = { score, rows: txt, size: Math.floor(size) };
  }
  return best.rows.map((x, i) => ({ text: x, size: best.size, ...(i === best.rows.length - 1 && (best.rows.length > 1) ? { c: toneOf(text) } : {}) }));
}

/** The thumbnail's words: the checked short text when there is one (2–4 words), else the title itself ('' ). */
export const quietThumbText = (pkg) => (pkg?.thumbnails || []).map((t) => String(t?.text || '').trim()).find((t) => tokensOf(t).length >= 2) || '';
/** The words a thumbnail photo is searched with: never the person's name, or a stranger would stand in for them. */
export function quietPhotoTitle(script) {
  const nm = new Set([...namesIn([script.intro, ...(script.chapters || []).flatMap((c) => String(c.text || '').split(/(?<=[.!?])\s+/))].map(String))].flatMap((n) => tokensOf(n).map(squash)));
  return tokensOf(script.title).filter((w) => !nm.has(squash(w.replace(/[’']s$/, '')))).join(' ');
}

/** A Short's captions: the spoken words, over the film only (a card already shows its words). */
export function quietShortCaptions(caps, shots) {
  return caps.flatMap((c) => {
    const s = shots.filter((x) => x.search && Math.min(c.end, x.to) - Math.max(c.start, x.from) > 0);
    if (!s.length) return [];
    const start = Math.max(c.start, s[0].from);
    const end = Math.min(c.end, s[s.length - 1].to);
    return end - start >= 0.3 ? [{ text: c.text, start, end }] : [];
  });
}
const stamp = (t) => { const c = Math.max(0, Math.round(t * 100)); return `${Math.floor(c / 360000)}:${String(Math.floor(c / 6000) % 60).padStart(2, '0')}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };
const plainAss = (s) => String(s || '').replace(/[{}\\]/g, '').replace(/\s+/g, ' ').trim();
export function quietShortAss(caps, { total, label = '' }) {
  return [
    '[Script Info]', 'ScriptType: v4.00+', 'PlayResX: 1080', 'PlayResY: 1920', 'WrapStyle: 0', '',
    '[V4+ Styles]', 'Format: Name,Fontname,Fontsize,PrimaryColour,OutlineColour,BackColour,Bold,Italic,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Spacing',
    'Style: C,Inter SemiBold,84,&H00FFFFFF,&H30000000,&H80000000,0,0,1,4,0,5,90,90,0,-0.5',
    'Style: W,Inter SemiBold,34,&H5AFFFFFF,&HFF000000,&HFF000000,0,0,1,0,0,8,0,0,190,1', '',
    '[Events]', 'Format: Layer,Start,End,Style,Text',
    ...(label ? [`Dialogue: 0,${stamp(0)},${stamp(total)},W,${plainAss(label)}`] : []),
    ...caps.map((c) => `Dialogue: 1,${stamp(c.start)},${stamp(c.end)},C,{\\pos(540,1180)\\fad(80,60)\\blur1.5}${plainAss(c.text)}`), '',
  ].join('\n');
}
