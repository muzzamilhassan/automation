// Reading, checking and comparing the finished Urdu scripts (docs/superpowers/specs/2026-12-29-urdu-psychology-template.md UP2, UP6, UP7).
// Ported unchanged from the approved studio kit (29 Dec 2026); the scene kinds after `outro`, the Shorts and the title helpers are new. Pure.
export const isUrduTemplate = (meta) => meta?.doc_presentation?.style === 'urdu';
export const hasUrduShorts = (meta) => meta?.short_presentation?.style === 'urdu';

export const CUES = { // scene kind -> cue marks it must have
  person: ['punch'], title: [], study: ['people'], origin: ['year', 'book', 'mirror', 'not'], compare: ['big', 'cap', 'flip', 'ref'], hundred: ['showA', 'a', 'showB', 'b', 'line', 'accent'],
  crowd: ['say', 'act'], probe: ['grid', 'gridEnd', 'a', 'b', 'join', 'result'], verdict: ['our', 'stamp'], steps: ['s0', 's1', 's2', 'warn', 'strong', 'note'], thought: ['away', 'word', 'strike', 'bubble'],
  calendar: ['fill', 'punch'], range: ['min', 'max', 'avg', 'myth'], streak: ['miss', 'ok'], loop: ['n0', 'n1', 'n2', 'center'], outro: [],
  brainten: ['ten', 'rest', 'punch'], letter: ['year', 'who', 'text', 'twist'], rings: ['a', 'b', 'line'], brainmap: ['p0', 'p1', 'p2', 'p3', 'all'], boil: ['hit', 'out', 'punch'], gauge: ['up', 'u0', 'u1', 'u2', 'flat', 'down', 'd0', 'd1', 'd2', 'fall'],
  methods: ['l', 'l0', 'l1', 'r', 'r0', 'r1'], desk: ['again', 'sure', 'gone', 'punch'], swap: ['g0', 'a0', 'b0', 'g1', 'a1', 'b1'], boast: ['sure', 'real', 'other'], street: ['fall', 'crowd', 'punch'], monitors: ['grid', 'p0', 'p1', 'p2', 'num', 'lit'], helpers: ['four', 'more', 'any'],
};
/** The upright scenes of the Shorts. */
export const TALL_CUES = {
  who: ['t0', 't1', 'punch'], source: ['n'], duel: ['a', 'b'], stamp: ['stamp'], tips: ['s0', 's1'], halves: ['l', 'r', 'both'], parts: ['x0', 'x1', 'x2'], cups: ['a', 'b', 'same'], share: ['n'], end: ['b'],
};
export const THEMES = ['archive', 'notebook', 'dusk'];
export const THUMB_KINDS = ['question', 'versus', 'thing'];
const MARK = /^((?:\{\w+\})+)/;
export const words = say => (say ?? '').split(/\s+/).filter(Boolean).map(tok => { const m = tok.match(MARK); return {w: tok.replace(MARK, ''), cues: m ? [...m[1].matchAll(/\{(\w+)\}/g)].map(x => x[1]) : []}; });
export const spoken = s => words(s.say).map(x => x.w).join(' ');

const DOCTOR = /میں (ایک )?(ڈاکٹر|ماہرِ? ?نفسیات|سائیکالوجسٹ) ہوں|بطور ڈاکٹر/;
const RESERVED = ['words', 'cues', 'start', 'end', 'audio'];
/** What is wrong with a script, in plain words; empty = usable. tall = a Short. */
export function problems(ep, { tall = !!ep.tall } = {}) {
  const out = [], kinds = tall ? TALL_CUES : CUES, types = ep.scenes.map(s => s.type);
  if (!THEMES.includes(ep.theme)) out.push(`unknown colour style "${ep.theme}"`);
  ep.scenes.forEach((s, i) => {
    if (!Object.hasOwn(kinds, s.type)) return out.push(`scene ${i + 1}: unknown type "${s.type}"`);
    for (const r of RESERVED) if (r in s) out.push(`scene ${i + 1} (${s.type}): the name "${r}" is reserved`);
    const have = words(s.say).flatMap(w => w.cues);
    for (const c of kinds[s.type]) if (!have.includes(c)) out.push(`scene ${i + 1} (${s.type}): cue {${c}} is missing`);
    if (/[{}]/.test(spoken(s))) out.push(`scene ${i + 1} (${s.type}): a cue mark inside a word would be read aloud`);
    if (!s.say && s.type !== 'outro') out.push(`scene ${i + 1} (${s.type}): nothing is said`);
  });
  if (new Set(types).size < 5) out.push('fewer than 5 different scene types');
  if (!tall) {
    const T = ep.thumb || {}, tw = [...(T.lines || []), T.ask || '', T.answer || ''].join(' ').split(/\s+/).filter(Boolean).length;
    if (!THUMB_KINDS.includes(T.kind) || !tw || tw > 6) out.push(`thumbnail needs one clear message: kind ${THUMB_KINDS.join(', ')}, at most 6 words`);
  }
  if (!ep.sources?.length || !ep.scenes.some(s => s.cite)) out.push('no source shown');
  if (DOCTOR.test(ep.scenes.map(spoken).join(' '))) out.push('the narrator claims to be a doctor or psychologist');
  return out;
}
const lcs = (a, b) => { let p = Array(b.length + 1).fill(0); for (const x of a) { const c = [0]; b.forEach((y, j) => c.push(x === y ? p[j] + 1 : Math.max(p[j + 1], c[j]))); p = c; } return p.at(-1); };
const phrases = ep => { const w = ep.scenes.map(spoken).join(' ').replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean); return new Set(w.slice(4).map((_, i) => w.slice(i, i + 5).join(' '))); };
export function similarity(a, b) {
  const t = e => e.scenes.map(s => s.type).filter(x => !['title', 'outro', 'end'].includes(x)), x = t(a), y = t(b), pa = phrases(a), pb = phrases(b);
  return {order: 2 * lcs(x, y) / (x.length + y.length), text: [...pa].filter(p => pb.has(p)).length / Math.max(1, pa.size)};
}
export function tooSimilar(ep, earlier) { // earlier = oldest first
  const out = [], prev = earlier.at(-1);
  if (prev && prev.scenes[0].type === ep.scenes[0].type) out.push(`opens like the previous video (${ep.scenes[0].type})`);
  if (prev && prev.theme === ep.theme) out.push(`same colour style as the previous video (${ep.theme})`);
  if (prev && prev.thumb && ep.thumb && prev.thumb.kind === ep.thumb.kind) out.push(`same kind of thumbnail as the previous video (${ep.thumb.kind})`);
  for (const e of earlier.slice(-5)) { const s = similarity(ep, e);
    if (s.order > 0.6) out.push(`scene order is ${Math.round(s.order * 100)}% like "${e.slug}"`);
    if (s.text > 0.08) out.push(`${Math.round(s.text * 100)}% of its phrases are also in "${e.slug}"`); }
  return out;
}

// Urdu number words, because the speech checker writes digits
const N = 'صفر ایک دو تین چار پانچ چھ سات آٹھ نو دس گیارہ بارہ تیرہ چودہ پندرہ سولہ سترہ اٹھارہ انیس بیس اکیس بائیس تئیس چوبیس پچیس چھبیس ستائیس اٹھائیس انتیس تیس اکتیس بتیس تینتیس چونتیس پینتیس چھتیس سینتیس اڑتیس انتالیس چالیس اکتالیس بیالیس تینتالیس چوالیس پینتالیس چھیالیس سینتالیس اڑتالیس انچاس پچاس اکیاون باون ترپن چون پچپن چھپن ستاون اٹھاون انسٹھ ساٹھ اکسٹھ باسٹھ تریسٹھ چونسٹھ پینسٹھ چھیاسٹھ سڑسٹھ اڑسٹھ انہتر ستر اکہتر بہتر تہتر چوہتر پچہتر چھہتر ستتر اٹھہتر اناسی اسی اکیاسی بیاسی تراسی چوراسی پچاسی چھیاسی ستاسی اٹھاسی نواسی نوے اکانوے بانوے ترانوے چورانوے پچانوے چھیانوے ستانوے اٹھانوے ننانوے'.split(' ');
export const urduNumber = n => n < 100 ? N[n] : n < 1000 || (n >= 1100 && n < 2000 && n % 1000) ? N[Math.floor(n / 100)] + 'سو' + (n % 100 ? N[n % 100] : '') : n < 100000 ? N[Math.floor(n / 1000)] + 'ہزار' + (n % 1000 ? urduNumber(n % 1000) : '') : String(n);
export const key = s => s.normalize('NFC').replace(/,/g, '').replace(/\d+/g, d => urduNumber(+d)).replace(/%/g, 'فیصد').replace(/[\u064B-\u065F\u0670]/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ۂ/g, 'ہ').replace(/[^\p{L}\p{N}]/gu, '');

// ---- titles: the shared duplicate check only knows Latin letters, so the Urdu bank compares its own ----
export const titleKey = t => key(String(t ?? '').split('|')[0].replace(/#\S+/g, '')).toLowerCase();
/** Both names of a finished script: the English title and the earlier Urdu one. */
const names = b => [b.title, b.old].filter(Boolean).map(titleKey);
/** The next finished script whose title the channel has not used. null = none left (UP5: nobody writes one). */
export function nextUnused(bank, used = []) {
  const seen = new Set(used.map(titleKey).filter(Boolean));
  return bank.find(b => !b.published && !names(b).some(n => seen.has(n))) || null;
}
export const byTitle = (bank, title) => { const k = titleKey(title); return (k && bank.find(b => names(b).includes(k))) || null; };
export const wordCount = ep => ep.scenes.reduce((n, s) => n + words(s.say).length, 0);
/** The upload text (UT2): English first, the same in Urdu, then every source with its link and the fixed notes. */
export const describe = b => [...b.aboutEn, '', ...b.about, '', 'حوالے / Sources:', ...b.links.map(([name, url]) => `${name}${url ? `: ${url}` : ''}`), '', 'For education only, not treatment or diagnosis. صرف تعلیم کے لیے، علاج یا تشخیص کے لیے نہیں۔ Animations and voice are made with the help of AI tools.', '', b.hashtags].join('\n');
/** UT3: English and Urdu search words together. */
export const mixedTags = b => [...new Set([...b.tags, 'psychology in urdu', 'نفسیات', 'اردو', 'Psychology Tested'])];
