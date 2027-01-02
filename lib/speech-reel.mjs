// The speech style, planning half (docs/superpowers/specs/2026-12-27-dark-speech-template.md). Pure: no files, no network.
//   words of the script + the voice's own word timings -> captions (one spoken phrase at a time, DS3)
//   captions -> cuts (a new clip about every 2 s, never over 4 s, DS2) -> a stock search per cut (DS5)

export const SPEECH_LIMITS = Object.freeze({ minCut: 0.9, splitAt: 3.2, maxCut: 4, reuseGap: 12, maxSearches: 36, maxClips: 110 });
export const PHRASE_CHARS = Object.freeze({ short: 34, long: 48 });

export const isSpeechTemplate = (meta) => meta?.doc_presentation?.style === 'speech';
export const hasSpeechShorts = (meta) => meta?.short_presentation?.style === 'speech';

const squash = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const JOINERS = new Set('and but because that who when if while so or until with for from to into than as before after where in on at like about'.split(' '));
const NEVER_LAST = new Set('a an the of to my your his her their our and or but is are was were it its i you we they in on at for with from not no this that be been will can cannot'.split(' '));

/** One sentence as phrases of at most maxChars: every word once, in order; breaks at punctuation first. */
export function splitPhrases(sentence, maxChars = 34) {
  const t = String(sentence || '').split(/\s+/).filter(Boolean);
  if (!t.length) return [];
  const best = Array(t.length + 1).fill(Infinity);
  const from = Array(t.length + 1).fill(0);
  best[0] = 0;
  for (let j = 1; j <= t.length; j++) {
    for (let i = j - 1; i >= 0; i--) {
      const len = t.slice(i, j).join(' ').length;
      if (len > maxChars && j - i > 1) break;
      const last = t[j - 1];
      const end = j === t.length ? 0
        : /[,;:.!?…—–]["'”’)]*$/.test(last) ? 0.05
          : NEVER_LAST.has(squash(last)) || JOINERS.has(squash(last)) ? 2.5
            : JOINERS.has(squash(t[j])) ? 0.4 : 1.1;
      const tiny = j - i === 1 && t.length > 2 && len < 9 ? 0.8 : 0;
      const c = best[i] + 0.35 + end + tiny + ((maxChars * 0.7 - len) / maxChars) ** 2;
      if (c < best[j]) { best[j] = c; from[j] = i; }
    }
  }
  const out = [];
  for (let j = t.length; j > 0; j = from[j]) out.unshift(t.slice(from[j], j).join(' '));
  return out;
}

/** Seconds of silence after a line. Short lines are left to land; a part ends with a long breath. */
export function gapAfter(say, { lastOfPart = false, vertical = false } = {}) {
  if (lastOfPart) return vertical ? 0.6 : 1.5;
  const n = String(say || '').split(/\s+/).filter(Boolean).length;
  const g = /\?["'”’)]*$/.test(say) ? 0.7 : n <= 4 ? 0.42 : n <= 12 ? 0.52 : 0.68;
  return g * (vertical ? 0.6 : 1.1); // a long speech breathes more (test of 27 Dec: 1,145 words in 6.9 min was too quick)
}

/**
 * flat [{ si, say }] + the voice's measured words → lines on one clock. The gap is measured between SPOKEN words, so the
 * silence inside a voice file does not add to it. → { lines: [{ si, say, startMs, ms, words:[{w,t0,t1}] }], totalMs }
 */
export function speechTimeline(flat, durs, { vertical = false, gap = null } = {}) { // gap: another style's own pauses
  const by = new Map((durs || []).map((d) => [d.i, d]));
  let at = vertical ? 0.35 : 0.9;
  const lines = flat.map((f, i) => {
    const d = by.get(i);
    const raw = (d && d.words) || [];
    if (!raw.length) throw new Error(`speech: no word timings for line ${i + 1} ("${String(f.say).slice(0, 40)}")`);
    const w0 = raw[0].s;
    const last = raw[raw.length - 1];
    const endS = Math.max(last.s + last.d, w0 + 0.2);
    const line = {
      si: f.si, say: f.say, i, clipFrom: Math.max(0, w0 - 0.03), clipTo: endS + 0.1,
      startMs: Math.round(at * 1000), ms: Math.round((endS - w0) * 1000),
      words: raw.map((w) => ({ w: w.w, t0: Math.round((w.s - w0) * 1000), t1: Math.round((w.s + w.d - w0) * 1000) })),
    };
    const lastOfPart = i === flat.length - 1 || flat[i + 1].si !== f.si;
    at += endS - w0 + (gap ? gap(f.say, { lastOfPart, last: i === flat.length - 1, next: flat[i + 1] || null }) : gapAfter(f.say, { lastOfPart, vertical }));
    return line;
  });
  return { lines, totalMs: Math.round((at + (vertical ? 0.7 : 1.2)) * 1000) };
}

/** When each phrase starts inside its line, by letters: the voice may split or join words differently than the script. */
function phraseStarts(phrases, words) {
  const sum = (a) => a.reduce((n, x) => n + x, 0);
  const wl = words.map((w) => Math.max(1, squash(w.w).length));
  const pl = phrases.map((p) => Math.max(1, squash(p).length));
  const k = sum(pl) / sum(wl);
  let p = 0;
  return phrases.map((_, i) => {
    const target = sum(pl.slice(0, i));
    let c = sum(wl.slice(0, p)) * k;
    while (p < words.length - 1 && c + (wl[p] * k) / 2 < target) { c += wl[p] * k; p += 1; }
    return words[p].t0;
  });
}

/** [{ start, end, text }] in seconds: the phrase being spoken and nothing else. */
export function speechCaptions(lines, { maxChars = 34 } = {}) {
  const caps = [];
  for (const l of lines) {
    const ph = splitPhrases(l.say, maxChars);
    const st = phraseStarts(ph, l.words);
    ph.forEach((text, j) => {
      const start = (l.startMs + st[j]) / 1000;
      const end = j + 1 < ph.length ? (l.startMs + st[j + 1]) / 1000 : (l.startMs + l.ms) / 1000 + 0.2;
      caps.push({ start, end: Math.max(end, start + 0.4), text });
    });
  }
  for (let i = 1; i < caps.length; i++) if (caps[i - 1].end > caps[i].start) caps[i - 1].end = caps[i].start;
  return caps;
}

/** Cuts from the captions: a new picture as a phrase starts; short ones join, long ones split. Covers 0..total exactly. */
export function speechCuts(caps, total, L = SPEECH_LIMITS) {
  const starts = caps.map((c, i) => (i ? Math.max(0, c.start - 0.08) : 0));
  let cuts = caps.map((c, i) => ({ from: starts[i], to: i + 1 < caps.length ? starts[i + 1] : total, text: c.text }));
  for (let i = 0; i < cuts.length;) {
    if (cuts[i].to - cuts[i].from >= L.minCut || cuts.length === 1) { i += 1; continue; }
    const j = i ? i - 1 : i;
    cuts.splice(j, 2, { from: cuts[j].from, to: cuts[j + 1].to, text: `${cuts[j].text} ${cuts[j + 1].text}` });
    i = j;
  }
  cuts = cuts.flatMap((c) => {
    const d = c.to - c.from;
    const n = d > L.splitAt ? Math.ceil(d / 2.4) : 1;
    return Array.from({ length: n }, (_, k) => ({ from: c.from + (d * k) / n, to: c.from + (d * (k + 1)) / n, text: c.text, part: k }));
  });
  return cuts;
}

// DS5: what a phrase says -> what to search. First match wins, so the most concrete pictures come first.
const THEMES = [
  [/\b(mess|messy|clutter|your floor)\b/i, ['messy room dark', 'clothes on floor dark room']],
  [/\b(phone|scroll|screen|notification|likes\b|social media)/i, ['scrolling phone dark room', 'phone light face night']],
  [/\b(alarm|morning|sunrise|dawn|wake|woke)\b/i, ['sunrise mountains silhouette', 'man waking up dark bedroom']],
  [/\b(sleep|awake|bed|midnight|tired|exhausted|rest)\b/i, ['boxer sitting corner tired', 'man lying awake in bed night', 'tired man dark room']],
  [/\b(night|dark|darkness|shadows?)\b/i, ['man walking alone street night', 'dark forest fog', 'city night rain window']],
  [/\b(minutes?|hours?|clock|time|seconds?|waiting|wait|late)\b/i, ['clock ticking dark', 'hourglass sand dark']],
  [/\b(years?|days?|weeks?|months?|yesterday|past|memory|memories|remember|regret)\b/i, ['old photographs dark', 'man looking out window night', 'timelapse clouds dark sky']],
  [/\b(tomorrow|future|someday|one day)\b/i, ['road horizon dark clouds', 'man standing on mountain silhouette']],
  [/\b(fear|afraid|scared|terrif|panic|anxi|worry|worries|worried)/i, ['man breathing in dark', 'eye close up dark', 'dark corridor']],
  [/\b(pain|hurts?|broken|broke|wounds?|suffer|ache|heavy|weight|burden)/i, ['man sitting head down dark', 'rain on window dark', 'heavy barbell gym dark']],
  [/\b(cry|cried|tears?|grief|loss|lost|losing|funeral)\b/i, ['rain window dark', 'empty chair dark room', 'man alone bench night']],
  [/\b(alone|lonely|nobody|no one|silence|silent|quiet|empty)\b/i, ['man sitting alone silhouette', 'empty street night fog', 'man alone beach dark']],
  [/\b(people|they|them|crowd|everyone|everybody|others|friends?|opinions?)\b/i, ['crowd walking city slow motion', 'people walking blurred night', 'subway crowd']],
  [/\b(laugh|mock|lie|lies|lied|gossip|whisper|judge|insult)/i, ['crowd silhouettes night', 'men talking shadow dark', 'faces in the crowd dark']],
  [/\b(money|rich|cars?|bills?|rent|job|boss|office|work late)\b/i, ['man working late desk lamp', 'city skyline night fog', 'businessman walking dark']],
  [/\b(angry|anger|temper|rage|furious|revenge|hate)\b/i, ['clenched fist dark', 'fire flames slow motion dark', 'boxer punching bag dark']],
  [/\b(fight|fighting|battle|war|enemy|warrior|soldier|sword)\b/i, ['boxer training dark', 'boxing ring dark', 'soldier silhouette']],
  [/\b(train|training|gym|discipline|sweat|harder|reps?|push)\b/i, ['man training gym dark', 'man doing push ups dark', 'rope training dark']],
  [/\b(run|running|race|chase|finish|distance)\b/i, ['man running night', 'runner silhouette dawn', 'running stairs']],
  [/\b(walk|walking|steps?|road|path|forward|keep going|journey|move)\b/i, ['man walking alone fog', 'feet walking dark street', 'man walking tunnel silhouette']],
  [/\b(climb|mountain|higher|rise|rising|top|summit|stand up|get up|stand)\b/i, ['man climbing mountain', 'man standing on cliff', 'climber silhouette']],
  [/\b(fall|fell|falling|fail|failed|failure|collapse|down)\b/i, ['man kneeling ground dark', 'stormy sea waves dark', 'boxer sitting corner tired']],
  [/\b(storm|rain|thunder|lightning|wind|weather)\b/i, ['storm clouds lightning', 'heavy rain night', 'waves crashing rocks']],
  [/\b(calm|peace|breathe|breath|patience|patient|still)\b/i, ['man breathing cold air', 'calm lake fog', 'man meditating dark']],
  [/\b(mind|thoughts?|think|thinking|head|brain|imagination|imagine)\b/i, ['man thinking dark portrait', 'eye close up dark', 'smoke black background']],
  [/\b(eyes?|see|look|looking|watch|mirror|face)\b/i, ['man face close up dark', 'man looking mirror dark', 'eye macro']],
  [/\b(hands?|hold|grip|carry|build|building|made|make)\b/i, ['hands working dark workshop', 'rough hands close up', 'blacksmith hammer sparks']],
  [/\b(voice|words?|say|said|speak|tell|told|listen|hear|heard)\b/i, ['man talking silhouette', 'microphone dark', 'man looking down dark']],
  [/\b(heart|love|loved|family|mother|father|son|daughter|children|home)\b/i, ['house window light night', 'old man hands', 'man looking at sea']],
  [/\b(death|die|died|dying|grave|mortal|life is short)\b/i, ['autumn leaves falling dark', 'candle burning out', 'foggy old trees']],
  [/\b(god|soul|spirit|faith|prayer|pray|believe)\b/i, ['light rays dark clouds', 'candle flame dark', 'man looking up sky silhouette']],
  [/\b(door|leave|left|leaving|gone|goodbye|close)\b/i, ['door closing dark', 'man walking away silhouette', 'train leaving night']],
  [/\b(choose|choice|decide|decision|control)\b/i, ['chess pieces dark', 'man at crossroads', 'man determined face dark']],
  [/\b(write|wrote|letter|book|read|emperor|philosopher|ancient|rome|roman|stoic|seneca|aurelius|epictetus)\b/i, ['ancient roman statue', 'candle writing old paper', 'marble statue dark', 'old book pages']],
  [/\b(fire|burn|burning|flame|spark)\b/i, ['fire flames dark', 'embers sparks night']],
  [/\b(water|ocean|sea|river|waves?|drown)\b/i, ['ocean waves dark', 'underwater dark light']],
  [/\b(strong|strength|power|powerful|brave|courage|lion|wolf|king)\b/i, ['lion walking', 'wolf snow', 'eagle flying']],
  [/\b(world|earth|sky|stars?|universe)\b/i, ['stars night sky timelapse', 'clouds timelapse dark']],
  [/\b(begin|start|starting|first|again|new)\b/i, ['man tying shoes dark', 'sunrise silhouette man', 'opening door light dark room']],
  [/\b(stop|quit|give up|enough|excuses?)\b/i, ['man determined face dark', 'man standing rain night', 'clenched fist dark']],
];
export const NEUTRAL_SEARCHES = Object.freeze(['man silhouette dark', 'storm clouds dark', 'man walking alone street night', 'ocean waves dark', 'boxer training dark',
  'mountain fog dark', 'man face close up dark', 'dark forest fog', 'man running night', 'ancient roman statue', 'eagle flying', 'man looking down dark',
  'man doing push ups dark', 'rope training dark', 'running stairs night', 'man training gym dark']);

// DS20: a line with no picture of its own takes the mood the speech is in: still and closed for the pain, moving for the work
export const MOODS = Object.freeze({
  pain: [/\b(hurts?|pain|tired|alone|nobody|lost|lose|empty|broken?|stuck|trapped|afraid|scared|fail\w*|behind|cry|cried|regret|shame|heavy|worn|quit|waiting|never|doubt\w*|ashamed|numb|hide|hiding|pretend\w*)\b/i, ['man sitting head down dark', 'man alone dark room window', 'man face close up dark', 'rain on window dark', 'man sitting alone silhouette', 'empty chair dark room']],
  work: [/\b(get up|stand up|move|work|start|go|run|push|fight|train|build|again|rise|step|walk|earn|finish|do it|one more|now)\b/i, ['man running night', 'running stairs night', 'boxer training dark', 'rope training dark', 'man doing push ups dark', 'man training gym dark']],
});
export const moodOf = (t) => { const p = MOODS.pain[0].test(t), w = MOODS.work[0].test(t); return p === w ? null : p ? 'pain' : 'work'; };

// DS5: a clip whose own page address has one of these words is never used
export const CLIP_AVOID = Object.freeze(['bikini', 'lingerie', 'underwear', 'naked', 'nude', 'sexy', 'sensual', 'kissing', 'kiss', 'couple', 'gun', 'guns', 'pistol', 'rifle', 'shooting', 'blood', 'bloody', 'drug', 'drugs', 'syringe',
  'suicide', 'corpse', 'horror', 'zombie', 'halloween', 'child', 'children', 'kid', 'kids', 'boy', 'boys', 'girl', 'girls', 'baby', 'toddler', 'teen', 'teenager', 'school', 'pregnant', 'wedding', 'bride', 'christmas', 'santa',
  'party', 'disco', 'nightclub', 'dj', 'dancing', 'dancer', 'beer', 'wine', 'whiskey', 'alcohol', 'cocktail', 'drinking', 'smoking', 'cigarette', 'vape', 'food', 'cooking', 'chef', 'kitchen', 'coffee', 'cake', 'pizza', 'logo', 'text', 'sign', 'signage',
  'subscribe', 'green-screen', 'chroma', 'animation', 'animated', 'cartoon', '3d', 'render', 'template', 'mockup', 'christ', 'crucifix', 'cross', 'church', 'mosque', 'temple', 'flag', 'protest', 'police', 'mask', 'covid', 'clown', 'puppy', 'cat', 'kitten',
  'smiling', 'happy', 'laughing', 'cheerful', 'colorful', 'selfie', 'vlog', 'tiktok', 'makeup', 'fashion', 'model', 'yoga', 'crypto', 'bitcoin',
  'hotel', 'building', 'buildings', 'facade', 'store', 'shop', 'mall', 'neon', 'billboard', 'advertisement', 'parking', 'brand', 'restaurant', 'bar', 'sunglasses', 'microphone', 'microphones', 'recording', 'social', 'instagram', 'glitter', 'glitters', 'singing', 'singin',
  'hospital', 'patient', 'nurse', 'doctor', 'medical', 'massage', 'spa', 'wheelchair', 'elderly']);
const AVOID = new Set(CLIP_AVOID);

const FILLER = new Set('dark night close up slow motion man silhouette black background'.split(' '));
/** Words of a clip's page address ("/video/man-walking-in-the-rain-123/" → man, walking, …). */
export const clipWords = (url) => (String(url || '').toLowerCase().split('/').filter(Boolean).pop() || '').split(/[^a-z0-9]+/).filter((w) => w && !/^\d+$/.test(w));
export const clipAllowed = (url) => { const w = clipWords(url); const s = w.join('-'); return !w.some((x) => AVOID.has(x)) && !/green-screen|copy-space/.test(s); };
/** How many of the search's own words the clip's address has; the picture words count more than "dark" or "man". */
export function clipFit(url, query) {
  const w = new Set(clipWords(url).map((x) => x.slice(0, 5)));
  return String(query).toLowerCase().split(/\s+/).reduce((n, q) => n + (w.has(q.slice(0, 5)) ? (FILLER.has(q) ? 0.3 : 1) : 0), 0);
}

/** A search for every cut: its own theme, else the neutral moods in turn. Never the same search twice in a row. */
export function searchesFor(cuts, { seed = 0, maxSearches = SPEECH_LIMITS.maxSearches } = {}) {
  const turn = new Map();
  let neutral = seed;
  const next = (key, list) => { const n = turn.get(key) ?? seed; turn.set(key, n + 1); return list[n % list.length]; };
  let prev = '';
  let mood = null;
  let q = cuts.map((c) => {
    mood = moodOf(c.text) || mood;
    const hits = THEMES.filter(([re]) => re.test(c.text));
    let s = null;
    const pick = hits.length ? hits[(c.part || 0) % hits.length] : null;
    if (pick) s = next(pick[0].source, pick[1]);
    if (s && s === prev) s = next(pick[0].source, pick[1]);
    if (!s && mood) { s = next(mood, MOODS[mood][1]); if (s === prev) s = next(mood, MOODS[mood][1]); }
    if (!s || s === prev) { do { s = NEUTRAL_SEARCHES[neutral % NEUTRAL_SEARCHES.length]; neutral += 1; } while (s === prev); }
    prev = s;
    return s;
  });
  const count = new Map();
  q.forEach((s) => count.set(s, (count.get(s) || 0) + 1));
  if (count.size > maxSearches) {
    const keep = new Set([...count].sort((a, b) => b[1] - a[1]).slice(0, maxSearches).map(([s]) => s));
    const kept = [...keep];
    q = q.map((s, i) => (keep.has(s) ? s : kept[(i + seed) % kept.length]));
  }
  return q;
}

/**
 * A clip for every cut. pools: Map(search → [clip {id}] best first). A clip is new as long as there are new ones (and
 * fewer than maxClips are in use); after that an old one may return, never within reuseGap cuts (DS2).
 * bad = clips that turned out unusable. → [clip|null] in cut order.
 */
export function assignClips(searches, pools, { bad = new Set(), limits = SPEECH_LIMITS, keep = [] } = {}) {
  const lastAt = new Map();
  const out = searches.map((_, i) => (keep[i] && !bad.has(keep[i].id) ? keep[i] : null));
  out.forEach((c, i) => { if (c) lastAt.set(c.id, i); });
  const everything = [...pools.values()].flat();
  const near = (id, i) => { for (let k = Math.max(0, i - limits.reuseGap + 1); k < Math.min(out.length, i + limits.reuseGap); k++) if (k !== i && out[k] && out[k].id === id) return true; return false; };
  searches.forEach((s, i) => {
    if (out[i]) return;
    const own = (pools.get(s) || []).filter((c) => !bad.has(c.id));
    const fresh = (list) => list.find((c) => !lastAt.has(c.id));
    const old = (list) => list.filter((c) => lastAt.has(c.id) && !near(c.id, i)).sort((a, b) => lastAt.get(a.id) - lastAt.get(b.id))[0];
    const rest = everything.filter((c) => !bad.has(c.id));
    const room = lastAt.size < limits.maxClips;
    const c = (room && fresh(own)) || old(own) || (room && fresh(rest)) || old(rest) || null;
    if (c) { out[i] = c; lastAt.set(c.id, i); }
  });
  return out;
}

const stamp = (s) => { const c = Math.max(0, Math.round(s * 100)); return `${Math.floor(c / 360000)}:${String(Math.floor(c / 6000) % 60).padStart(2, '0')}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };
const plain = (s) => String(s || '').replace(/[{}\\]/g, '').replace(/\s+/g, ' ').trim();
/** The words on the screen: small, white, centred, soft shadow; the channel name faint behind them (DS3). */
export function speechAss(caps, { total, label = '', vertical = false }) {
  const [W, H] = vertical ? [1080, 1920] : [1920, 1080];
  const mark = plain(label).toUpperCase();
  return [
    '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${W}`, `PlayResY: ${H}`, 'WrapStyle: 0', '',
    '[V4+ Styles]', 'Format: Name,Fontname,Fontsize,PrimaryColour,OutlineColour,BackColour,Bold,Italic,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Spacing',
    `Style: C,Roboto,${vertical ? 66 : 60},&H00FFFFFF,&H08000000,&H80000000,0,0,1,4.6,0,5,110,110,0,0.4`,
    `Style: W,Roboto,${vertical ? 26 : 24},&HA0FFFFFF,&HFF000000,&HFF000000,0,0,1,0,0,${vertical ? 5 : 2},0,0,54,9`, '',
    '[Events]', 'Format: Layer,Start,End,Style,Text',
    ...(mark ? [`Dialogue: 0,${stamp(0)},${stamp(total)},W,${vertical ? `{\\pos(${W / 2},${H / 2 + 190})}` : ''}${mark}`] : []),
    ...caps.map((c) => `Dialogue: 1,${stamp(c.start)},${stamp(c.end)},C,{\\fad(60,60)\\blur3.5}${plain(c.text)}`), '',
  ].join('\n');
}
