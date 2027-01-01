// A number on screen must be in the narration (docs/qa/facts-first-qa.md F7). The
// visual planner is an LLM: the 2026-11-25 test video showed "$1", "2,000,000 kWh"
// and "$10mo" that nobody said. Pure.

const UNITS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const SCALES = { hundred: 1e2, thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 };
const SHORT = { k: 1e3, m: 1e6, mn: 1e6, b: 1e9, bn: 1e9, t: 1e12, tn: 1e12 };
const round = (n) => Number(n.toPrecision(12));

/** Every number value in a text, written ("$1.5 million", "415", "100,000", "2M") or spelled out. */
function numbersIn(text) {
  const out = new Set();
  const t = String(text ?? '').toLowerCase().replace(/[’‘]/g, "'");
  for (const m of t.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(hundred|thousand|million|billion|trillion|[kmbt]n?\b)?/g)) {
    const n = Number(m[1].replace(/,/g, ''));
    if (!Number.isFinite(n)) continue;
    out.add(round(n));
    const scale = m[2] ? SCALES[m[2]] || SHORT[m[2]] : null;
    if (scale) out.add(round(n * scale));
  }
  // spelled out: runs of number words
  const toks = t.replace(/-/g, ' ').split(/[^a-z']+/).filter(Boolean);
  for (let i = 0; i < toks.length; i++) {
    if (!(toks[i] in UNITS) && !(toks[i] in TENS) && !(toks[i] === 'a' && toks[i + 1] in SCALES)) continue;
    let total = 0;
    let cur = 0;
    const parts = []; // "twenty thirty" = 2030, "nineteen eighty four" = 1984
    let j = i;
    let point = null;
    for (; j < toks.length; j++) {
      const w = toks[j];
      if (w === 'point' && toks[j + 1] in UNITS && point === null) { point = ''; continue; }
      if (point !== null) { if (w in UNITS && UNITS[w] < 10) { point += UNITS[w]; continue; } break; }
      if (w in UNITS || w in TENS) {
        const v = w in UNITS ? UNITS[w] : TENS[w];
        if (cur && !(cur % 100 === 0 && v < 100) && !(cur % 10 === 0 && cur % 100 >= 20 && v < 10)) { parts.push(cur); cur = v; } else cur += v;
      } else if (w === 'a' && toks[j + 1] in SCALES) cur = 1;
      else if (w in SCALES) { if (w === 'hundred') cur = (cur || 1) * 100; else { total += (cur || 1) * SCALES[w]; cur = 0; } }
      else if (w === 'and' && j > i && (toks[j + 1] in UNITS || toks[j + 1] in TENS)) continue;
      else if (w === 'and' && toks[j + 1] === 'a' && toks[j + 2] === 'half') { cur += 0.5; j += 2; }
      else break;
    }
    const whole = total + cur;
    out.add(round(point ? Number(`${whole}.${point}`) : whole));
    if (parts.length === 1 && parts[0] >= 10 && parts[0] <= 99 && cur <= 99) out.add(parts[0] * 100 + cur);
    parts.forEach((p) => out.add(p));
    i = Math.max(i, j - 1);
  }
  return out;
}

// ---- a number AS STATED (#127): its value and the unit it is stated with ----
// A claim is sourced only when a source sentence states the same number with the same
// unit: 15% is not "15 countries", $420,000 is not "420,000 people".
const UNIT_SCALE = { hundred: 'hundred', thousand: 'thousand', k: 'thousand', million: 'million', m: 'million', mn: 'million', billion: 'billion', b: 'billion', bn: 'billion', trillion: 'trillion', t: 'trillion', tn: 'trillion' };
const UNIT_MONEY = { $: 'dollar', '€': 'euro', '£': 'pound', dollar: 'dollar', usd: 'dollar', euro: 'euro', pound: 'pound', gbp: 'pound', sterling: 'pound', cent: 'cent' };
const UNIT_COUNT = new Set('percent time year month week day hour minute second point family household person people user company tonne ton gram ounce watt kilowatt megawatt gigawatt terawatt byte meter metre mile kilometre degree litre gallon acre hectare job death case'.split(' '));
const NUM_WORD = '(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|trillion|point|and|a|half)';
const NUM_RUN_RE = new RegExp(`\\b(${NUM_WORD}(?:[ -]${NUM_WORD})*)(?:[ -]([a-z]+))?`, 'g');
const NUM_NEEDS_RE = /\b(?:eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|trillion|point)\b/;
const unitWord = (w) => String(w || '').toLowerCase().replace(/ies$/, 'y').replace(/s$/, '');
const flatText = (t) => String(t ?? '').toLowerCase().replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\u00a0/g, ' ');
const moneyOf = (w) => UNIT_MONEY[unitWord(w)] || null;
const scaleOf = (w) => UNIT_SCALE[String(w || '').toLowerCase()] || null;
const countOf = (w) => (UNIT_COUNT.has(unitWord(w)) ? unitWord(w) : null);

/**
 * Every number in a text with the unit it is stated with.
 * @returns {Array<{ values: Set<number>, unit: string|null }>}
 */
export function numberClaims(text) {
  const t = flatText(text);
  const out = [];
  // written: "15%", "$3,500", "2,300 family meetings", "48-hour", "$12 million", "12 million dollars"
  for (const m of t.matchAll(/([$€£])?\s?(\d[\d,]*(?:\.\d+)?)(\s?-?\s?(?:per cent|percent|[%×]|[a-z]+))?/g)) {
    const w = String(m[3] || '').trim().toLowerCase();
    let unit = null;
    if (w === '%' || w === 'percent' || w === 'per cent') unit = 'percent';
    else if (w === '×' || w === 'x') unit = 'time';
    else if (scaleOf(w)) { // a scale is money only when the next word or a currency sign says so
      const next = t.slice(m.index + m[0].length).match(/^\s+([a-z]+)/);
      const money = moneyOf(next && next[1]) || (m[1] ? UNIT_MONEY[m[1]] : null);
      unit = money ? `${money}-${scaleOf(w)}` : scaleOf(w);
    } else if (w) unit = moneyOf(w) || countOf(w);
    if (!unit && m[1]) unit = UNIT_MONEY[m[1]];
    out.push({ values: new Set([Number(m[2].replace(/,/g, ''))]), unit });
  }
  // spelled out: "forty five percent", "five years", "three times", "two million dollars"
  // (the scale is already inside the value: "one hundred thousand" is 100000)
  for (const m of t.matchAll(NUM_RUN_RE)) {
    const values = numbersIn(m[1]);
    if (!values.size) continue;
    const scale = scaleOf([...m[1].matchAll(/\b(hundred|thousand|million|billion|trillion)\b/g)].pop()?.[1]);
    const money = moneyOf(m[2]);
    const unit = scale && money ? `${money}-${scale}` : money || countOf(m[2]);
    if (unit || NUM_NEEDS_RE.test(m[1])) out.push({ values, unit }); // a small bare number ("two friends") is not a statistic
  }
  return out;
}

/** Does occurrence `u` state claim `c`: every value, and the same unit when the claim has one? */
export const statesClaim = (u, c) => [...c.values].every((v) => u.values.has(v)) && (!c.unit || u.unit === c.unit);

