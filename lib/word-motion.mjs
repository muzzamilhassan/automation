// Word by Word planner (spec docs/superpowers/specs/2026-12-26-word-by-word-template.md).
//
// planWords()     approved sentences (never changed) + the AI's picture choices from a fixed list, chapter by chapter
// wordMotionProps() after the voice: every meaningful word becomes a beat at its own time; beats become shots
//
// Nothing here knows a channel. All text on screen is the voice's own words, taken from the script (WW5).
import { PICTURES, ICONS, LINKS, ACTS, NEGATIVES, SMALL_WORDS, lookUp, plain } from './word-pictures.mjs';
import { LAYOUTS, MAX_SLOTS } from '../explainer/remotion/word-layout.mjs';

export const WORD_PACING = { leadMs: 250, padMs: 420, sceneTailMs: 300, endMs: 900, wordGapMs: 420, sceneWordGapMs: 650 };
export const EARLY = 0.05;      // a change starts a touch before its word, so it lands on it
export const SOFT_SHOT_S = 3.2; // after this a new picture starts a new shot
export const MIN_SHOT_S = 1.1;
const LABEL_MAX = 22;

// two spoken words that are one thing
const PHRASES = { 'data center': 'datacenter', 'data centre': 'datacenter', 'wall street': 'chart', 'silicon valley': 'chip', 'balance sheet': 'report-money', 'supply chain': 'truck', 'interest rate': 'percentage', 'stock price': 'chart', 'stock market': 'chart', 'share price': 'chart', 'press release': 'news', 'power plant': 'plant', 'power grid': 'pylon', 'power line': 'pylon', 'electric grid': 'pylon', 'electricity bill': 'bill', 'power bill': 'bill', 'utility bill': 'bill', 'artificial intelligence': 'brain', 'credit card': 'credit-card', 'hedge fund': 'umbrella', 'venture capital': 'coins', 'job market': 'briefcase', 'labor market': 'people', 'machine learning': 'robot', 'language model': 'binary-tree', 'natural gas': 'flame', 'small town': 'house', 'cash flow': 'cash', 'human resources': 'people' };
const SCALES = { thousand: 'thousand', million: 'million', billion: 'billion', trillion: 'trillion', hundred: 'hundred', percent: '%', dollar: 'dollars', cent: 'cents', gigawatt: 'gigawatts', megawatt: 'megawatts', kilowatt: 'kilowatts', twh: 'TWh', kwh: 'kWh', gw: 'GW', mw: 'MW', kw: 'kW', time: 'times', fold: 'fold' };
const NUMBER_WORDS = Object.fromEntries('two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ').map((w, i) => [w, i + 2]));
Object.assign(NUMBER_WORDS, { thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 });
const ORDINALS = { first: 1, firstly: 1, second: 2, secondly: 2, third: 3, thirdly: 3, fourth: 4, fifth: 5 };
const NUM_RE = /^(US)?(\$|€|£)?(\d[\d,]*(?:\.\d+)?)(%|x|[kKmMbBtT]n?)?$/;
const YEAR_RE = /^(19|20)\d\d$/;
const ENDS = /[.,;:!?—–]["”’)]*$/;

// ---------------------------------------------------------------- words on their times

/**
 * The spoken words with times (seconds), spelled as in the approved sentence. A voice that times a phrase as ONE piece
 * ("between 1990 and 2006") is split by length, so every word has its own time.
 */
export function timedWords(say, words, startMs = 0) {
  const parts = [];
  for (const w of words || []) {
    const bits = String(w.w).trim().split(/\s+/).filter(Boolean);
    const total = bits.reduce((n, b) => n + weight(b), 0) || 1;
    let t = w.t0;
    for (const b of bits) { const d = ((w.t1 - w.t0) * weight(b)) / total; parts.push({ w: b, t0: t, t1: t + d }); t += d; }
  }
  const script = String(say || '').split(/\s+/).filter((x) => /[\p{L}\p{N}&]/u.test(x));
  const same = script.length === parts.length;
  let k = 0;
  return parts.map((p, i) => {
    let text = p.w;
    if (same) text = script[i];
    else { const at = script.slice(k, k + 4).findIndex((s) => plain(s) === plain(p.w)); if (at >= 0) { text = script[k + at]; k += at + 1; } }
    return { w: text, t: (startMs + p.t0) / 1000, e: (startMs + p.t1) / 1000 };
  });
}
// how long a word takes to say, roughly: a figure is read out ("1990" is four beats long)
function weight(b) { const d = (b.match(/\d/g) || []).length; return Math.max(2, b.length + d * 2.5); }

// ---------------------------------------------------------------- beats

const allowed = new Set([...PICTURES, ...ICONS, ...LINKS, ...ACTS]);
const isThing = (id) => !LINKS.includes(id) && !ACTS.includes(id);
const DETERMINERS = new Set("a an the of its their his her your our this these those my each every some any no in on for by with from per of".split(' '));
const DOES_TO = new Set("a an the its their his her your our this these those my each every some any more fewer less".split(' '));
const show = (w) => String(w).replace(/^[("“‘']+|[)"”.,;:!?]+$/g, '').replace(/['’]s$|(?<=s)['’]$/, '');

/** The AI's answer for a chapter, reduced to what it may decide: { sentence index -> Map(word -> id) } (WW5, WW6). */
export function readChoices(raw, sentences) {
  const out = sentences.map(() => new Map());
  let kept = 0;
  for (const c of raw && Array.isArray(raw.cues) ? raw.cues : []) {
    const s = Number(c && c.s) - 1;
    const id = String((c && c.show) || '').trim();
    const w = plain(c && c.w);
    if (!out[s] || !w || !allowed.has(id) || id === 'up' || id === 'down') continue; // up and down are facts: the voice decides
    if (/\d/.test(w) || NEGATIVES.has(w) || SMALL_WORDS.has(w)) continue;
    if (!sentences[s].split(/\s+/).some((x) => plain(x) === w)) continue;
    out[s].set(w, id); kept++;
  }
  return { choices: out, kept };
}

/**
 * One sentence -> beats in spoken order. A beat is one of
 *   { t, slot: { kind: 'pic'|'num'|'year'|'ord'|'name'|'text', ... } }   something new on screen
 *   { t, pre: 'word', mark? }                                            a word said just before its thing
 *   { t, act } / { t, link }                                             an action on the picture that is there
 *   { t, unit }                                                          the unit of the number before it
 */
export function beatsFor(tokens, choices = new Map()) {
  const beats = [];
  const n = tokens.length;
  const low = tokens.map((x) => plain(x.w));
  const endsAt = (i) => ENDS.test(tokens[i].w);
  for (let i = 0; i < n; i++) {
    const { w, t, e } = tokens[i];
    const l = low[i];
    const next = i + 1 < n && !endsAt(i) ? low[i + 1] : '';
    const add = (b) => beats.push({ i, t: Math.max(0, t - EARLY), e, end: endsAt(i), ...b });
    if (!l) continue;
    if (NEGATIVES.has(l)) { if (!['only', 'just', 'surprisingly', 'longer', 'doubt'].includes(next)) add({ pre: show(w), mark: 'cross' }); continue; }
    if (i === 0 && ORDINALS[l] && (endsAt(0) || low[1] === 'the')) { add({ slot: { kind: 'ord', n: ORDINALS[l] } }); continue; }
    // numbers: only what the voice says, with its own sign and unit
    const range = l.match(/^((?:19|20)\d\d)-((?:19|20)?\d\d)$/);
    if (range) { add({ slot: { kind: 'year', text: `${range[1]}–${range[2]}` } }); continue; }
    const m = show(w).replace(/[‐‑]/g, '-').match(NUM_RE);
    if (m) {
      // "S&P 100", "GPT 5": a number right after a name is part of the name, never a count (WW5)
      const before = beats[beats.length - 1];
      if (before && before.i === i - 1 && !before.end && before.slot && before.slot.kind === 'name' && !m[2] && !m[4] && !YEAR_RE.test(m[3]) && !SCALES[next.replace(/s$/, '')]) {
        before.slot.more = [...(before.slot.more || []), { t: Math.max(0, t - EARLY), w: show(w) }]; before.slot.text += ` ${show(w)}`; before.i = i; before.e = e; before.end = endsAt(i); continue;
      }
      if (YEAR_RE.test(m[3]) && !m[2] && !m[4] && !SCALES[next.replace(/s$/, '')]) add({ slot: { kind: 'year', text: m[3] } });
      else add({ slot: { kind: 'num', pre: m[2] || '', n: m[3], suf: m[4] || '' } });
      continue;
    }
    const prev = beats[beats.length - 1];
    const unit = SCALES[l.replace(/s$/, '')] || SCALES[l];
    if (unit && prev && prev.i === i - 1 && !prev.end && ((prev.slot && prev.slot.kind === 'num') || prev.unit)) { add({ unit }); continue; }
    if (NUMBER_WORDS[l]) { add({ slot: { kind: 'num', pre: '', n: String(NUMBER_WORDS[l]), suf: '' } }); continue; }
    // two words that are one thing
    if (next) {
      const two = `${l} ${next}`;
      const id = PHRASES[two] || PHRASES[two.replace(/s$/, '')];
      if (id) { add({ slot: { kind: 'pic', id, label: `${show(w)} ${show(tokens[i + 1].w)}` } }); beats.push({ i: i + 1, t: Math.max(0, tokens[i + 1].t - EARLY), e: tokens[i + 1].e, end: endsAt(i + 1), act: 'focus' }); i++; continue; }
    }
    if (SMALL_WORDS.has(l)) continue;
    const thing = i > 0 && (DETERMINERS.has(low[i - 1]) || (prev && prev.i === i - 1 && Boolean(prev.pre))) && !endsAt(i - 1);
    const known = lookUp(w, { thing });
    // a name in the middle of a sentence is a name, unless the dictionary knows the word
    const cap = /^["“‘(]?[A-Z]/.test(w) || /[a-z][A-Z]/.test(w);
    const isName = cap && !known && (i > 0 || /[a-z][A-Z]|^[A-Z]{2,}/.test(show(w)));
    if (isName) {
      if (prev && prev.i === i - 1 && !prev.end && prev.slot && prev.slot.kind === 'name' && `${prev.slot.text} ${show(w)}`.length <= LABEL_MAX) { prev.slot.more = [...(prev.slot.more || []), { t: Math.max(0, t - EARLY), w: show(w) }]; prev.i = i; prev.e = e; prev.end = endsAt(i); prev.slot.text += ` ${show(w)}`; continue; }
      add({ slot: { kind: 'name', text: show(w) } }); continue;
    }
    if (known && known.pre && next && !choices.has(l)) { add({ pre: show(w), mark: known.pre }); continue; }
    // "a dip", "the surge", "announce cuts": the rise or fall itself is the thing on screen
    const noun = thing || (prev && prev.i === i - 1 && !prev.end && (prev.verb || prev.link || prev.act || (!next && /s$/.test(l))));
    if (known && known.act && noun && !next.match(/^(the|a|an|its|their|your)$/)) {
      const a = known.act;
      add({ slot: a === 'up' || a === 'down' ? { kind: 'pic', id: 'chart', label: show(w), mark: a } : { kind: 'pic', id: ACT_TOKEN[a], label: show(w) } }); continue;
    }
    // "improve margins", "trim staff": what follows is what changes, never the picture before (WW6)
    if (known && known.act && known.act !== 'leave' && next && !/\d/.test(next) && !NUMBER_WORDS[next] && (DOES_TO.has(next) || !SMALL_WORDS.has(next)) && !NEGATIVES.has(next)) {
      add({ pre: show(w), mark: known.act, verb: true, icon: ACT_TOKEN[known.act] }); continue;
    }
    const chosen = choices.get(l);
    let id = known ? known.pic || known.act || known.link || known.pre : null;
    // the AI may pick a better picture, never turn an up or down word into something else (WW6)
    if (chosen && id !== 'up' && id !== 'down') id = chosen;
    if (!id) { // no picture: the word itself; if its thing follows, it becomes that thing's label
      if (next && !SMALL_WORDS.has(next) && !NEGATIVES.has(next)) add({ pre: show(w) }); else add({ slot: { kind: 'text', text: show(w) } });
      continue;
    }
    if (isThing(id) && prev && prev.i === i - 1 && !prev.end && prev.slot && prev.slot.kind === 'pic' && prev.slot.id === id && `${prev.slot.label} ${show(w)}`.length <= LABEL_MAX) { prev.slot.label += ` ${show(w)}`; add({ act: 'focus' }); }
    else if (isThing(id)) add({ slot: { kind: 'pic', id, label: show(w) } });
    else if (LINKS.includes(id)) add({ link: id, word: show(w) });
    else add({ act: id, word: show(w) });
  }
  return beats;
}

const ACT_ICON = { up: 'trending-up', down: 'trending-down', cut: 'scissors', break: 'bomb', hide: 'eraser', show: 'search', shake: 'alert-triangle', spin: 'refresh', hit: 'bolt', stop: 'hand-stop', start: 'player-play', hold: 'lock', ok: 'circle', focus: 'focus-2', many: 'stack-2', burn: 'flame', leave: 'door-exit', big: 'maximize', small: 'minimize', cross: 'x', flow: 'coins', send: 'arrow-right', make: 'settings', join: 'link' };
const ACT_TOKEN = { ...ACT_ICON, ok: 'check' };
const asSlot = (b) => ({ kind: 'pic', id: ACT_TOKEN[b.act || b.link], label: b.word || '', ...(b.act === 'up' || b.act === 'down' ? { tone: b.act } : {}) });

/** Words said before their thing join it; what is left alone becomes a picture or a word card of its own. */
export function settle(beats) {
  const out = [];
  let wait = [];
  const flush = () => { for (const p of wait) if (p.mark && p.mark !== 'cross') out.push({ t: p.t, i: p.i, e: p.e, end: p.end, act: p.mark, word: p.pre }); else out.push({ ...p, pre: undefined, mark: undefined, slot: { kind: 'text', text: p.pre, ...(p.mark === 'cross' ? { cross: true } : {}) } }); wait = []; };
  for (const b of beats) {
    if (b.pre) {
      const last = wait[wait.length - 1];
      if (last && (last.end || b.t - last.e > 0.6 || wait.length >= 2)) flush();
      wait.push(b); continue;
    }
    if (!wait.length) { out.push(b); continue; }
    const last = wait[wait.length - 1];
    const near = !last.end && b.t - last.e <= (last.verb ? 0.75 : 0.6);
    const neg = wait.find((p) => p.mark === 'cross');
    if (near && b.slot) {
      const mark = [...wait].reverse().find((p) => p.mark && p.mark !== 'cross');
      out.push({ ...b, slot: { ...b.slot, words: wait.map((p) => ({ t: p.t, w: p.pre, ...(p.mark === 'cross' ? { tone: 'cross' } : {}), ...(p.icon ? { icon: p.icon } : {}) })), ...(neg ? { cross: true } : {}), ...(mark && !b.slot.mark ? { mark: mark.mark } : {}) }, from: wait[0].t });
      wait = []; continue;
    }
    if (near && neg && (b.act || b.link)) { // "does not stay", "cannot sustain": the ACTION is crossed out, never the thing before it
      wait = wait.filter((p) => p !== neg); flush();
      out.push({ ...b, act: undefined, link: undefined, from: neg.t, slot: { ...asSlot({ ...b, act: b.act || b.link }), tone: undefined, cross: true, words: [{ t: neg.t, w: neg.pre, tone: 'cross' }] } }); continue;
    }
    flush(); out.push(b);
  }
  flush();
  return out.sort((a, b) => (a.from ?? a.t) - (b.from ?? b.t));
}

// ---------------------------------------------------------------- shots

const startOf = (b) => b.from ?? b.t;
const TONES = 7;

/** Beats of one sentence -> shots of at most MAX_SLOTS pictures. Times are absolute seconds. */
export function shotsFor(beats) {
  const shots = [];
  let cur = null;
  const open = (t) => { cur = { t, slots: [], acts: [], steps: [] }; shots.push(cur); };
  const put = (slot, t) => { cur.slots.push({ ...slot, t }); cur.steps.push({ t: slot.words && slot.words.length ? slot.words[0].t : t, k: cur.slots.length }); };
  let link = null;
  beats.forEach((b, j) => {
    const t = startOf(b);
    if (!cur) open(t);
    const last = cur.slots.length - 1;
    if (b.slot || ((b.act || b.link) && last < 0)) {
      const slot = b.slot || asSlot(b);
      const prevEnd = j > 0 && beats[j - 1].end;
      const old = t - cur.t;
      const full = cur.slots.length >= MAX_SLOTS || (last >= 0 && old > SOFT_SHOT_S) || (prevEnd && cur.slots.length >= 2 && old >= 1.6);
      if (full && old >= MIN_SHOT_S || cur.slots.length >= MAX_SLOTS) {
        const carry = link ? cur.slots[last] : null;
        const from = link ? Math.max(cur.t + 0.4, link.t) : t;
        if (carry) cur.acts = cur.acts.filter((a) => a !== link);
        open(from);
        if (carry) { cur.slots.push({ ...carry, words: undefined, t: from - 1, carried: true }); cur.steps.push({ t: from - 1, k: 1 }); link = { ...link, on: 0 }; cur.acts.push(link); }
      }
      put(slot, b.t);
      if (link) { link.to = cur.slots.length - 1; link = null; }
      return;
    }
    if (b.unit) { const s = cur.slots[last]; if (s && s.kind === 'num') (s.units = s.units || []).push({ t: b.t, w: b.unit }); else cur.acts.push({ t: b.t, a: 'focus', on: last }); return; }
    if (b.link) {
      // the arrow is drawn to the next picture; with none coming soon it is an action on this one
      const nxt = beats.slice(j + 1).find((x) => x.slot);
      if (nxt && startOf(nxt) - b.t < 2.4) { link = { t: b.t, a: b.link, on: last, w: b.word }; cur.acts.push(link); if (cur.slots.length < MAX_SLOTS) cur.steps.push({ t: b.t, k: cur.slots.length + 1 }); }
      else cur.acts.push({ t: b.t, a: b.link, on: last });
      return;
    }
    if (b.t - cur.t > SOFT_SHOT_S + 0.6 && last >= 0) { // the shot is old: carry the picture into a new one, alone and large
      const carry = cur.slots[last]; open(b.t); cur.slots.push({ ...carry, words: undefined, t: b.t - 1, carried: true }); cur.steps.push({ t: b.t - 1, k: 1 });
      cur.acts.push({ t: b.t, a: b.act, on: 0 }); link = null; return;
    }
    cur.acts.push({ t: b.t, a: b.act, on: last });
  });
  return shots;
}

/** What a finished plan looks like, for the log and the tests. */
export function wordReport(props) {
  const d = props.durs.filter(Number.isFinite).sort((a, b) => a - b);
  const slots = props.scenes.flatMap((s) => s.slots.filter((x) => !x.carried));
  return { shots: d.length, medianS: d.length ? Math.round(d[d.length >> 1] * 10) / 10 : null, longestS: d.length ? Math.round(d[d.length - 1] * 10) / 10 : null, pictures: slots.filter((s) => s.kind !== 'text').length, wordCards: slots.filter((s) => s.kind === 'text').length, ai: props.aiChoices || 0 };
}

/** The renderer's props from the plan and the voiced lines (buildDiagramTimeline order). */
export function wordMotionProps(plan, lines, { totalMs, theme = {}, music = null } = {}) {
  const scenes = [];
  const captions = [];
  const keys = [...new Set(plan.scenes.map((s) => s.key).filter((k) => /^ch\d+$/.test(String(k || ''))))];
  let k = 0;
  let seen = null;
  for (const sc of plan.scenes) {
    for (const ln of sc.lines) {
      const voice = lines[k++];
      if (!voice) continue;
      const tokens = timedWords(ln.say, voice.words, voice.startMs);
      if (!tokens.length) continue;
      captions.push(...phrases(tokens));
      const beats = settle(beatsFor(tokens, new Map(ln.choices || [])));
      const own = shotsFor(beats.length ? beats : [{ t: tokens[0].t, i: 0, e: tokens[0].e, slot: { kind: 'text', text: show(tokens[tokens.length - 1].w) } }]);
      own.forEach((s, j) => {
        if (j === 0) s.t = Math.max(0, tokens[0].t - 0.12);
        const chapterNo = keys.indexOf(sc.key) + 1;
        const fresh = chapterNo > 0 && sc.key !== seen;
        scenes.push({ ...s, ...(fresh ? { chapter: { no: chapterNo, title: sc.title } } : {}) });
        if (fresh) seen = sc.key;
      });
    }
  }
  if (scenes.length) { // the first picture is there from the first frame, never an empty page
    const s0 = scenes[0];
    s0.t = 0;
    const said = s0.steps[0].t; // …and it still moves on its own word
    if (said > 0.1) s0.acts.unshift({ t: said, a: 'focus', on: 0 });
    if (s0.slots[0].words && s0.slots[0].words.length) s0.slots[0].words[0].t = 0; else s0.slots[0].t = 0;
    s0.steps[0].t = 0;
  }
  // very short shots join the one before when it has room (a cut every second is noise, not motion)
  const joined = [];
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    const p = joined[joined.length - 1];
    const dur = (scenes[i + 1] ? scenes[i + 1].t : totalMs / 1000) - s.t;
    if (p && dur < MIN_SHOT_S && !s.chapter && !s.slots.some((x) => x.carried) && p.slots.length + s.slots.length <= MAX_SLOTS && s.t + dur - p.t <= 5.2) {
      const off = p.slots.length;
      s.slots.forEach((x) => p.slots.push(x));
      s.steps.forEach((x) => p.steps.push({ t: x.t, k: x.k + off }));
      s.acts.forEach((a) => p.acts.push({ ...a, on: a.on + off, ...(a.to !== undefined ? { to: a.to + off } : {}) }));
      continue;
    }
    joined.push(s);
  }
  joined.forEach((s, i) => {
    s.steps.sort((a, b) => a.t - b.t || a.k - b.k);
    s.tone = i % TONES;
    const standing = s.slots.some((x) => ['building', 'city', 'bank', 'house', 'factory', 'store', 'rack', 'datacenter', 'pylon', 'plant', 'people', 'crowd', 'worker', 'boss'].includes(x.id));
    s.layout = standing && i % 2 === 0 ? 'stage' : LAYOUTS[[0, 3, 1, 0, 3][i % 5]];
    s.t = r3(s.t);
    s.type = 'words';
  });
  const starts = joined.map((s) => s.t);
  const durs = starts.map((t, i) => r3((i + 1 < starts.length ? starts[i + 1] : totalMs / 1000) - t));
  return {
    template: 'word-by-word', fps: 30, totalMs, scenes: joined, starts, durs, captions, chapterCount: keys.length, aiChoices: plan.aiChoices || 0,
    lines: lines.map((l) => ({ startMs: l.startMs, ms: l.ms, audio: l.audio })), music, theme,
  };
}
const r3 = (x) => Math.round(x * 1000) / 1000;

/** The caption line: at most 44 characters, broken at pauses, then into even parts (never one word left alone). */
export function phrases(tokens) {
  const groups = [];
  tokens.forEach((x, i) => {
    const prev = tokens[i - 1];
    const g = groups[groups.length - 1];
    if (!g || x.t - prev.e > 0.7 || (ENDS.test(prev.w) && g.length >= 3 && tokens.length - i >= 3)) groups.push([x]); else g.push(x);
  });
  const text = (g) => g.map((x) => x.w).join(' ').length;
  const out = [];
  for (const g of groups) {
    let rest = g;
    while (rest.length) {
      const parts = Math.ceil(text(rest) / 44);
      let n = rest.length;
      if (parts > 1) { const aim = text(rest) / parts; n = 1; while (n < rest.length - 1 && text(rest.slice(0, n + 1)) <= Math.min(44, aim + 4)) n++; }
      out.push({ words: rest.slice(0, n).map((x) => ({ w: x.w, t: r3(x.t), e: r3(x.e) })) });
      rest = rest.slice(n);
    }
  }
  return out;
}

// ---------------------------------------------------------------- the AI's part: pictures from a fixed list

export function wordPrompt(sk, { index = 0, total = 1, brand = '', niche = '' } = {}) {
  const list = sk.sentences.map((s, i) => `${i + 1}: ${s}`).join('\n');
  const gaps = sk.sentences.map((s, i) => {
    const toks = s.split(/\s+/).map((w) => ({ w, t: 0, e: 0 }));
    const words = beatsFor(toks).filter((b) => (b.slot && b.slot.kind === 'text') || (b.pre && !b.mark)).map((b) => (b.pre || b.slot.text));
    return words.length ? `${i + 1}: ${[...new Set(words)].join(', ')}` : null;
  }).filter(Boolean).join('\n');
  return `You choose pictures for an explainer video${brand ? ` by "${brand}"` : ''}${niche ? ` (${niche})` : ''}. A picture or an action appears on each spoken word.
Part ${index + 1} of ${total}: "${sk.title}". The narration is fixed:
${list}

These words have NO picture yet:
${gaps || '(none)'}

For each of them, choose the ONE id that shows its meaning IN THIS SENTENCE most plainly to an ordinary viewer. Skip a word when nothing fits well: a wrong picture is worse than none. You may also correct up to 6 other words whose obvious picture would be wrong here (a word with two meanings).

Pictures: ${[...PICTURES, ...ICONS].join(', ')}
Actions on the picture before the word: ${ACTS.filter((a) => a !== 'up' && a !== 'down').join(', ')}
Arrows from the picture before to the next one: ${LINKS.join(', ')}

Rules: "w" is one single word copied exactly from that sentence; "show" is one id from the lists above. Never a number, a name of a person or company, or a joining word. No other text.
Reply with JSON only: { "cues": [ { "s": 1, "w": "word", "show": "id" } ] }`;
}

/**
 * How long the AI may help (WW9). A documentary run stops at 100 minutes; voice and rendering take about 3.6 minutes per
 * minute of video on GitHub (26 Dec 2026: 17.0 min of video = 60.4 min), and thumbnail, Shorts and upload need the rest.
 */
export function aiBudgetMs(skeleton) {
  const words = skeleton.reduce((n, s) => n + s.sentences.join(' ').split(/\s+/).length, 0);
  return Math.round(Math.max(6, Math.min(24, 80 - 3.6 * (words / 140))) * 60000);
}

/** Plan an episode. The lines are the approved sentences; `choices` are the AI's pictures. Never throws, never holds (WW9). */
export async function planWords(skeleton, { call, brand = '', niche = '', log = () => {}, sceneGapMs = 0, outageWaitMs = 0, budgetMs = aiBudgetMs(skeleton), now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const t0 = now();
  const inTime = () => now() - t0 < budgetMs;
  let late = false;
  const scenes = [];
  let aiChoices = 0;
  let silent = 0;
  for (let i = 0; i < skeleton.length; i++) {
    const sk = skeleton[i];
    if (call && !late && !inTime()) { late = true; log(`[words] the AI is slow today: its ${Math.round(budgetMs / 60000)} minutes are used, the built-in dictionary does the rest`); }
    if (i > 0 && sceneGapMs && silent < 2 && !late) await sleep(sceneGapMs);
    let got = null;
    // two chapters in a row without an answer = an outage: the dictionary does the rest without more waiting
    for (let a = 0; call && silent < 2 && !got && a < 2 && inTime(); a++) {
      if (a && outageWaitMs) await sleep(outageWaitMs);
      let raw = null;
      try { raw = await call(wordPrompt(sk, { index: i, total: skeleton.length, brand, niche })); } catch { raw = null; }
      if (raw && Array.isArray(raw.cues)) got = readChoices(raw, sk.sentences);
    }
    silent = got ? 0 : silent + 1;
    aiChoices += got ? got.kept : 0;
    log(got ? `[words] chapter ${i + 1}: ${got.kept} pictures chosen by the AI` : `[words] chapter ${i + 1}: no answer from the AI — built-in dictionary only`);
    scenes.push({ title: sk.title, chapter: i, key: sk.key, lines: sk.sentences.map((say, k) => ({ say, choices: got ? [...got.choices[k]] : [] })) });
  }
  return { scenes, fallbacks: 0, aiChoices };
}
