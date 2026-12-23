// Number scale — a number on screen at the scale the voice says it ("seven hundred million" -> "700M", never "700").
// Spec: docs/superpowers/specs/2026-12-23-number-scale-hint.md (N2–N5). Pure.
//
// CI dry runs 51239915882 / 51327186074 (yt-bot): the planner's AI wrote "700" for "seven hundred million people" and
// the facts check rejected the scene. This module reads what the narration says (each number with its scale, percent
// and currency) and appends the missing suffix to digits already on screen. It never invents, rounds or changes digits.
import { numbersIn } from './shown-numbers.mjs';

const BIG = { thousand: ['K', 1e3], million: ['M', 1e6], billion: ['B', 1e9], trillion: ['T', 1e12] };
const SHORT = { k: 'thousand', m: 'million', mn: 'million', b: 'billion', bn: 'billion', t: 'trillion', tn: 'trillion' };
const MONEY = { dollar: '$', dollars: '$', bucks: '$', euro: '€', euros: '€', pound: '£', pounds: '£' };
const UNITS = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const STARTS = new Set([...UNITS, ...TENS]);
const IN_RUN = new Set([...UNITS, ...TENS, 'hundred', ...Object.keys(BIG), 'point', 'and', 'a', 'half']);
const round = (n) => Number(n.toPrecision(12));

/**
 * Every number a narration says: `base` (the digits before any scale), `suffix` ('' bare, 'K' 'M' 'B' 'T', '%', or
 * '?' when it cannot be read as one of those), `sign` (the currency it is said in: '$' '€' '£' or '').
 * A spelled run that reads more than one way ("twenty twenty-five") gives one bare reading per value.
 */
export function scaleReadings(text) {
  const t = String(text ?? '').toLowerCase().replace(/[’‘]/g, "'");
  const out = [];
  // written: "$1.2 billion", "700M", "30%", "12 million dollars", "700 servers"
  const re = /([$€£])?\s?(\d[\d,]*(?:\.\d+)?)(?:\s*(thousand|million|billion|trillion|bn|mn|tn|k|m|b|t)\b)?(\s*(?:%|percent\b|per cent\b))?(?:\s+(dollars?|bucks|euros?|pounds?)\b)?/g;
  for (const m of t.matchAll(re)) {
    const base = Number(m[2].replace(/,/g, ''));
    if (!Number.isFinite(base)) continue;
    const scale = m[3] ? BIG[SHORT[m[3]] || m[3]][0] : '';
    const suffix = m[4] ? (scale ? '?' : '%') : scale;
    out.push({ base: round(base), suffix, sign: m[1] || (m[5] ? MONEY[m[5]] : '') });
  }
  // spelled: runs of number words, ending at punctuation or at the first other word
  const toks = t.replace(/-/g, ' ').split(/\s+/).filter(Boolean);
  for (let i = 0; i < toks.length; i++) {
    const w0 = toks[i].replace(/[^a-z']/g, '');
    const next0 = String(toks[i + 1] || '').replace(/[^a-z]/g, '');
    if (/\d/.test(toks[i]) || !(STARTS.has(w0) || (w0 === 'a' && next0 in BIG))) continue;
    const run = [];
    let j = i;
    for (; j < toks.length; j++) {
      const w = toks[j].replace(/[^a-z']/g, '');
      if (/\d/.test(toks[j]) || !IN_RUN.has(w)) break;
      run.push(w);
      if (/[.,;:!?)"”]$/.test(toks[j])) { j++; break; } // the clause ends here
    }
    while (run.length && (run[run.length - 1] === 'and' || run[run.length - 1] === 'a')) run.pop();
    const after = j < toks.length && !/[.,;:!?)"”]$/.test(toks[j - 1] || '') ? toks.slice(j, j + 2).map((x) => x.replace(/[^a-z]/g, '')) : [];
    const percent = after[0] === 'percent' || (after[0] === 'per' && after[1] === 'cent');
    const sign = MONEY[after[0]] || '';
    const bigAt = run.map((w, k) => (w in BIG ? k : -1)).filter((k) => k >= 0);
    if (bigAt.length === 1 && bigAt[0] === run.length - 1) {
      // "seven hundred million", "one point two billion", "a million": one scale word, at the end
      const before = run.slice(0, -1);
      const vals = before.length === 1 && before[0] === 'a' ? new Set([1]) : numbersIn(before.join(' '));
      if (vals.size === 1) out.push({ base: round([...vals][0]), suffix: percent ? '?' : BIG[run[run.length - 1]][0], sign });
      else vals.forEach((v) => out.push({ base: round(v), suffix: '?', sign }));
    } else {
      // no scale word ("thirty", "zero point two four"), or several ("two million five hundred thousand"): read as is
      const vals = numbersIn(run.join(' '));
      vals.forEach((v) => out.push({ base: round(v), suffix: bigAt.length ? '?' : percent ? '%' : '', sign }));
    }
    i = Math.max(i, j - 1);
  }
  return out;
}

const SCALE_OF = { K: 1e3, M: 1e6, B: 1e9, T: 1e12 };
/** N3: the values a narration says with a scale (base x scale), all and as money — what `numbersIn` can miss. */
export function scaledValues(text) {
  const all = new Set();
  const money = new Set();
  for (const r of scaleReadings(text)) {
    if (!SCALE_OF[r.suffix]) continue;
    const v = round(r.base * SCALE_OF[r.suffix]);
    all.add(v);
    if (r.sign) money.add(v);
  }
  return { all, money };
}

/**
 * N2/N4/N5: append the spoken scale to every bare number in `text` that the narration (its `readings`) says only
 * with one scale or as a percentage: "700" -> "700M", "1.2" -> "$1.2B", "30" -> "30%". Anything unclear stays as is.
 * Each change is pushed to `changes` as { from: "700", to: "700M" }. `wider` (the chapter's readings) is used for a
 * number the scene's own narration does not say at all.
 */
export function rescaleText(text, readings, changes = [], wider = null) {
  const s = String(text ?? '');
  if (!/\d/.test(s) || !((readings && readings.length) || (wider && wider.length))) return s;
  return s.replace(/([$€£]?)(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?=([^]*))/g, (whole, sign, digits, rest, at) => {
    const prev = s[at - 1] || '';
    if (/[\p{L}\d.,]/u.test(prev)) return whole; // part of a word or a longer number ("GPT4", "v1.2")
    const tail = rest.toLowerCase();
    if (/^(?:[\p{L}\d%]|\s*(?:%|percent\b|per cent\b|thousand\b|million\b|billion\b|trillion\b|bn\b|mn\b|tn\b|[kmbt]\b))/u.test(tail)) return whole; // already has a unit or scale
    const n = round(Number(digits.replace(/,/g, '')));
    // the scene's own narration first; a number it does not say at all is looked up in the chapter (the facts check's scope)
    let hits = (readings || []).filter((r) => r.base === n);
    if (!hits.length && wider) hits = wider.filter((r) => r.base === n);
    if (!hits.length || hits.some((r) => r.suffix === '' || r.suffix === '?')) return whole;
    const kinds = new Set(hits.map((r) => `${r.suffix}|${r.sign}`));
    if (kinds.size !== 1) return whole; // said at two scales, or as two kinds
    const { suffix, sign: said } = hits[0];
    if (sign && sign !== said) return whole; // another currency than the narration's
    const currencyWord = /^\s+(?:dollars?|bucks|euros?|pounds?)\b/.test(tail);
    const lead = sign || (said && !currencyWord ? said : '');
    const to = `${lead}${digits}${suffix}`;
    changes.push({ from: whole, to });
    return to;
  });
}
