// MAP planner for the doc lane (issue #128): the Living Map look, and since
// 2026-12-05 the MIXED documentary the owner asked for: each beat fills the screen
// with one scene kind (a real old picture, a drawing, a paper note, a chart, moving
// footage) and the map stays on as a small live picture. For each APPROVED chapter
// the LLM only chooses where its SHORT BEATS start and end (one or two consecutive
// sentence ranges), each beat's short headline (one *accent* word), its `show` block (checked
// by lib/scene-show.mjs) and word-anchored cues that name place IDS — never
// coordinates, never places the chapter's words do not mention (the candidate ids
// come from lib/geo-places.mjs). The spoken words are the approved sentences,
// verbatim. Map state lives per chapter (a beat's `module`), so the renderer keeps
// what the chapter drew. Pure apart from the injected `call` (the script brain in
// production).
import { validatePlan, findAnchor, MOODS, MAP_VERBS } from './diagram-cues.mjs';
import { groundScene, numbersIn } from './shown-numbers.mjs';
import { findPlaces, placeLine, placeById } from './geo-places.mjs';
import { showOf, sameKindRun, rotateDrawStyles, SHOW_KINDS } from './scene-show.mjs';

export const MAP_MAX_PLACES = 24; // candidates per chapter shown to the planner, first-mentioned first
const MAP_KINDS = new Set(MAP_VERBS);
// what follows a number when it is a quantity, not a year ("1500 soldiers")
const COUNT_NEXT = /^(?:people|person|men|women|children|percent|per|km|m|mi|miles?|metres?|meters?|feet|ft|yards?|km²|sq|hectares?|acres?|dollars?|euros?|pounds?|francs?|marks?|rupees?|yuan|pesos?|times|years?|months?|weeks?|days?|hours?|degrees?|tonnes?|tons?|degrees)\b/i;
const YEAR_CONTEXT = /(?:\b(?:in|by|around|about|since|until|till|from|after|before|between|year|circa|early|late|mid|to|or|and|the|of)\s*)$/i;
// words that end in "s" but are not plural nouns ("1351 was", "1347 across")
const NOT_PLURAL = new Set(['is', 'as', 'its', 'was', 'has', 'this', 'us', 'his', 'thus', 'across', 'besides', 'always', 'perhaps', 'yes', 'towards', 'versus', 'whereas', 'unless', 'whereas', 'nonetheless', 'nonetheless']);
// a link word between two numbers ("1349 or 1350")
const LINK = /(?:\b(?:to|or|and)\s*)$/i;

/** The years a sentence states, in order, as numbers (BC negative): "1347", "476 BC", "AD 800", "in 814". */
export function yearsIn(say) {
  const t = String(say || '').replace(/[’‘]/g, "'");
  const out = [];
  // what follows the number when it is a quantity: a unit, or a plural noun ("1351 deaths")
  const countNext = (after) => {
    if (COUNT_NEXT.test(after)) return true;
    const next = (after.match(/^[A-Za-z']+/) || [''])[0].toLowerCase().replace(/'s$/, '');
    return next.endsWith('s') && !next.endsWith('ss') && !NOT_PLURAL.has(next);
  };
  // "AD 800": the era word comes first
  for (const m of t.matchAll(/\b(?:AD|CE)\s(\d{1,4})\b/gi)) if (+m[1] > 0) out.push({ year: +m[1], on: m[1], at: m.index });
  // a range is a quantity when its second number is one ("from 400 to 800 homes");
  // "In 800 or 801 the raiders came" is a range of years
  const rangeIsCount = (after) => { const m = /^(?:to|or|and)\s(\d{1,4})(?!\d|,\d)(.*)$/is.exec(after); return !!m && countNext(m[2].trimStart()); };
  let lastEnd = -99; // where the previous year of this sentence ended
  for (const m of t.matchAll(/(?<![\d,.])(\d{1,4})(?!\d|,\d)(?:\s?(BC|BCE|AD|CE))?\b/gi)) {
    const n = Number(m[1]);
    const era = String(m[2] || '').toUpperCase();
    const before = t.slice(0, m.index).trimEnd();
    const after = t.slice(m.index + m[0].length).trimStart();
    let y = null;
    if (era === 'BC' || era === 'BCE') { if (n > 0) y = -n; }
    else if (era === 'AD' || era === 'CE') y = n;
    else if (n >= 1000 && n <= 2100 && !countNext(after) && !rangeIsCount(after)) y = n;
    else if (n >= 100 && n < 1000 && YEAR_CONTEXT.test(before) && !countNext(after) && !rangeIsCount(after)) {
      // a 3-digit year after a link word counts only when a year sits right before it
      // ("1349 or 1350" is a range; "from 75 million to 200 million" is a quantity)
      if (!LINK.test(before) || m.index - lastEnd <= 6) y = n;
    }
    if (y !== null) { out.push({ year: y, on: m[1], at: m.index }); lastEnd = m.index + m[0].length; }
  }
  return out.sort((a, b) => a.at - b.at).map(({ year, on }) => ({ year, on })); // story order
}

/** The places a sentence names, as the planner sees them (id + the written word to anchor on). */
export function sentencePlaces(say, placesOf = findPlaces) {
  return placesOf(String(say || ''));
}

/** The places a chapter offers the planner: every place its sentences name, first mention
 * first, at most `cap`. A name shared by towns in several countries counts once — the one
 * whose country is named in its OWN sentence ("London, Canada"), else the best-ranked one —
 * so "Barcelona, Venezuela" never pushes a real place off the list. */
export function chapterCandidates(sentences, placesOf = findPlaces, cap = MAP_MAX_PLACES) {
  const all = [];
  const seen = new Set();
  for (const s of sentences || []) {
    const found = placesOf(String(s || ''));
    const sccs = new Set(found.filter((c) => c.kind === 'country' && c.cc).map((c) => c.cc));
    for (const c of found) if (!seen.has(c.id)) { seen.add(c.id); all.push({ ...c, sccs }); }
  }
  const groups = new Map();
  for (const c of all) {
    const k = String(c.name).toLowerCase();
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(c);
  }
  const picked = new Set();
  const out = [];
  for (const c of all) {
    const g = groups.get(String(c.name).toLowerCase());
    const best = g.length > 1 ? g.find((x) => x.cc && x.sccs.has(x.cc)) || g[0] : c;
    if (picked.has(best.id)) continue;
    picked.add(best.id);
    out.push({ id: best.id, name: best.name, cc: best.cc, kind: best.kind, country: best.country, at: best.at, surface: best.surface });
  }
  return out.slice(0, cap);
}

export function mapChapterPrompt(sk, { index = 0, total = 1, brand = '', niche = '', errors = [], placesOf = findPlaces, used = '' } = {}) {
  const n = sk.sentences.length;
  const cand = chapterCandidates(sk.sentences, placesOf);
  const candIds = new Set(cand.map((c) => c.id));
  const per = sk.sentences.map((s) => sentencePlaces(s, placesOf).filter((c) => candIds.has(c.id)).slice(0, 6));
  const list = cand.map((c) => { const p = placeById(c.id); return p ? `- ${placeLine(p)}` : null; }).filter(Boolean).join('\n');
  const lines = sk.sentences.map((s, k) => `${k + 1}. ${s}${per[k].length ? `\n   places here: ${per[k].map((c) => `${c.id} ("${c.surface}")`).join(', ')}` : ''}`).join('\n');
  return `You design the VISUALS for ONE chapter of a mixed map-history video for "${brand}" (niche: ${niche}).
The narration is FIXED and approved — never rewrite it. The video changes scene from beat to beat: each beat fills the screen with ONE scene kind (a map, a real old picture, a drawing, a paper note, a chart or moving footage), and the map stays on screen as a small live picture. You decide the scene kind of every beat, what is marked on the map, where the camera looks, and which spoken WORD triggers each change.

Chapter ${index + 1} of ${total}: "${sk.title}"
Narration sentences:
${lines}

Places named in this chapter (the ONLY ids you may use — copy an id exactly):
${list || '(none: this chapter names no place from the list, so use title cues only and invent no id)'}

Rules:
- Split sentences 1-${n} into SHORT beats of ONE or TWO consecutive sentences ("from","to" inclusive) — two only when they tell one thought — covering 1..${n} exactly once, in order. A beat is on screen for about 4-8 seconds; a long beat looks frozen, so the more beats the better.
- Each beat: a headline of 3-6 words with exactly one *accent* word, written as a clean chapter heading in natural English — a complete phrase with the right plurals and verb forms, only the first word and real names capitalised, no apostrophes (a real name that has one keeps it, like Chang’an). Keep the small words that natural English needs (a, an, the, of): a headline is a phrase a person would say, not a newspaper telegram. Good: "The *silk* reaches Rome", "Rome *craves* silk", "Birth of *quarantine*", "A *strange* truth about the road". Bad: "The *horses* discovery", "Legend *Leizu* and Silk", "Silk *Origins* in China", "Strange *truth* about road", "Secret envoy *dispatched*". The map keeps what the chapter drew earlier; a new beat only changes the headline.
- Cues go in the sentence that names the place and fire on ONE EXACT word of THAT sentence ("on" — for a place, the word shown after it above). Cues:
  place(id) → pin the place · route(from, to, tone?: good|bad) → draw a path between two placed or named places · region(id) → light up the modern country holding a city/region id ·
  year(to) → move the year counter, ONLY a number that same sentence says (negative for BC) · zoom(id, k?) → camera to a place (k = 2-6, default 3) · world → camera back to the whole map ·
  label(id, text) → a short tag beside a place · title(text) → a big statement over the map (a short, complete sentence in natural English) · clear → wipe pins and routes.
- A place the chapter mentions is pinned when its name is spoken. seas ([sea]) and areas without a country can be zoomed to, never lit up.
- A map beat ({"kind":"map"}) must react in its FIRST sentence — a place, a route or a land right at the start. A map with nothing on it is never shown.
- A word inside a PERSON's name (a ruler, a pope, a saint, a scholar) is never a place: if a listed place appears only as part of a person's name in that sentence, do not pin it.
- A people's name (the English, the Chinese, the Mongols) lights up its country only when the sentence is about that land; when it describes people in ANOTHER place ("English merchants in Venice"), pin the place they are in, not their country.
- Every beat picks exactly ONE "show" — what fills the screen while it is spoken:
  {"kind":"map"} → the map alone (travel, spread, borders, position); such a beat needs a route, place or region cue;
  {"kind":"archive","find":"<the exact name an encyclopedia uses for a famous artwork, person, building or place, 2-6 words: "Triumph of Death Bruegel", "Plague doctor", "Great Wall of China">","want":"art|place","caption":"<up to 7 words, true to the narration>"} → a real old painting or engraving; with "want":"place" a photograph of the place as it stands today. A picture is found only when every word of "find" is part of its name, so name the thing itself, never a description of it and never a map (the video draws its own maps: the last word of "find" must be the thing shown);
  {"kind":"draw","draw":"<one concrete scene, 4-16 words>","style":"engraving|flat|paper","caption":"<up to 7 words>"} → a made illustration (daily life, a reconstruction, something no painting shows); the video uses all three styles, so never repeat the style of the drawing before;
  {"kind":"paper","title":"<up to 5 words>","lines":["<up to 8 words>","<up to 8 words>"],"number":"<a number with its unit, exactly as a sentence says it>"} → a paper note for facts, a list or one key number (lines 1-3, number optional);
  {"kind":"graphic","steps":["<up to 3 words>","<up to 3 words>","<up to 3 words>"]} → arrows between 2-4 steps of a process; or {"kind":"graphic","bars":[{"label":"<up to 2 words>","value":<a number a sentence says>,"unit":"<the word after it, or %>"}]} → 2-3 bars of a comparison;
  {"kind":"clip","find":"<1-3 plain words a stock video has: "camel caravan desert", "ocean waves", "city walls", "rain">","caption":"<up to 7 words>"} → real moving footage of nature, animals or landscapes, never people of the past. Its caption names only what such footage can show (the animals, the weather, the land): never a place, a people or a season it cannot show.
- Vary the kind from beat to beat: never the same non-map kind three beats in a row, and a chapter with five or more beats uses at least three different kinds besides map. Prefer map for movement, archive and draw for people and events, paper for numbers and quotes, graphic for a process or comparison, clip for landscapes. Keep pinning the places every beat names (they appear on the small map).${used ? ` Kinds shown so far in this video: ${used}. The whole video must use many kinds: when the sentences of a beat allow a kind that was not used yet, choose that one (a number or a plain fact → paper; a process with steps or a comparison → graphic; a famous picture or a place → archive; nature or animals → clip).\n` : ''}
- Every number inside a show text (caption, line, number, step, bar) must be a number that the SAME beat's sentences say.
- Every beat has at least one map cue or a non-map show; every sentence gets a mood (${MOODS.join('|')}); pauseMs 0-1200.
- Numbers on screen (year, label, title) must be said in the narration. No ids, places or years that are not listed or spoken.
${errors.length ? `\nYour previous answer was rejected. Fix exactly these problems:\n- ${errors.slice(0, 12).join('\n- ')}\n` : ''}
Reply with ONE raw JSON object only, like:
{"beats":[{"title":"The *plague* reaches Europe","from":1,"to":2,"show":{"kind":"archive","find":"Triumph of Death Bruegel","caption":"Death took rich and poor"},"lines":[
  {"n":1,"mood":"serious","cues":[{"on":"Caffa","do":"place","id":"caffa"},{"on":"Messina","do":"route","from":"caffa","to":"messina","tone":"bad"}]},
  {"n":2,"mood":"tense","cues":[{"on":"Constantinople","do":"place","id":"constantinople"}]}]},
  {"title":"Nobody is *spared*","from":3,"to":4,"show":{"kind":"paper","title":"The toll","lines":["Whole towns emptied","Fields left untended"]},"lines":[
  {"n":3,"mood":"somber","cues":[{"on":"plague","do":"title","text":"One ship was enough"}]}]}]}`;
}

// normalise a cue the LLM wrote; unknown verbs are dropped here
function mapCue(c) {
  if (!c || typeof c !== 'object' || !MAP_KINDS.has(c.do)) return null;
  const out = { on: String(c.on || ''), do: c.do };
  if (c.nth !== undefined) out.nth = Number(c.nth);
  if (c.afterMs !== undefined) out.afterMs = Number(c.afterMs);
  if (c.id !== undefined) out.id = String(c.id);
  if (c.from !== undefined) out.from = String(c.from);
  if (c.to !== undefined) out.to = c.do === 'year' ? Number(c.to) : String(c.to);
  if (c.tone !== undefined) out.tone = String(c.tone);
  if (c.text !== undefined) out.text = String(c.text).slice(0, c.do === 'title' ? 90 : 40);
  if (c.k !== undefined) out.k = Math.min(6, Math.max(1, Math.round(Number(c.k)) || 3));
  return out.on ? out : null;
}

// LLM beats + approved sentences -> scenes. Returns { scenes, errors } (range errors fail the attempt).
export function assembleMapChapter(sk, raw, { chapter = 1, places = [] } = {}) {
  const n = sk.sentences.length;
  const beats = raw && Array.isArray(raw.beats) ? raw.beats : [];
  const errors = [];
  let expect = 1;
  const scenes = [];
  beats.forEach((b, bi) => {
    const from = Number(b && b.from), to = Number(b && b.to);
    if (!Number.isInteger(from) || !Number.isInteger(to) || from !== expect || to < from || to > n) {
      errors.push(`beat ${bi + 1}: from/to must be consecutive integer sentence numbers continuing at ${expect} (got ${b && b.from}-${b && b.to})`);
      return;
    }
    expect = to + 1;
    const byN = new Map((Array.isArray(b.lines) ? b.lines : []).map((l) => [Number(l && l.n), l]));
    const says = sk.sentences.slice(from - 1, to);
    // what fills the screen: checked against the beat's OWN sentences (numbers, lengths);
    // an unusable block simply leaves the beat a map beat
    const show = showOf(b.show, says);
    scenes.push({
      title: String(b.title || sk.title).slice(0, 60),
      ...(scenes.length === 0 ? { badge: String(chapter).padStart(2, '0') } : {}),
      module: chapter,
      places: [...places],
      nodes: [], edges: [], widgets: [],
      ...(show ? { show } : {}),
      lines: says.map((say, k) => {
        const l = byN.get(from + k) || {};
        return {
          say,
          ...(l.mood !== undefined && MOODS.includes(l.mood) ? { mood: l.mood } : {}),
          ...(Number.isFinite(+l.pauseMs) && +l.pauseMs >= 0 && +l.pauseMs <= 5000 && l.pauseMs !== undefined ? { pauseMs: +l.pauseMs } : {}),
          cues: (Array.isArray(l.cues) ? l.cues : []).map(mapCue).filter(Boolean),
        };
      }),
    });
  });
  if (!beats.length) errors.push('no beats returned');
  else if (!errors.length && expect !== n + 1) errors.push(`beats cover sentences 1-${expect - 1} but the chapter has ${n} — cover every sentence once`);
  return { scenes, errors };
}

// a year the narration states but the planner forgot: the counter must follow the spoken years
export function injectYears(scenes) {
  const s = structuredClone(scenes);
  let added = 0;
  for (const sc of s) {
    for (const ln of sc.lines) {
      if ((ln.cues || []).some((c) => c.do === 'year')) continue;
      for (const y of yearsIn(ln.say).slice(0, 2)) {
        ln.cues = ln.cues || [];
        ln.cues.push({ on: y.on, do: 'year', to: y.year });
        added++;
      }
    }
  }
  return { scenes: s, added };
}

export function mapSceneErrors(scenes, { candidates = true, sameKind = true } = {}) {
  const errs = validatePlan({ scenes }).map((e) => e.replace(/^scene (\d+)/, 'beat $1'));
  scenes.forEach((sc, i) => {
    const B = `beat ${i + 1}`;
    if (!/\*[^*]+\*/.test(sc.title)) errs.push(`${B} headline "${sc.title}" needs exactly one *accent* word`);
    // a headline is read for the whole beat: "The horses' discovery" and a rambling one go back to the
    // planner; an apostrophe stays only inside a real name that has one ("The *silk* leaves Chang’an")
    const flat = String(sc.title).replace(/[’‘]/g, "'").toLowerCase();
    const named = (sc.places || []).some((id) => { const p = placeById(id); if (!p) return false; const nm = String(p.name).replace(/[’‘]/g, "'").toLowerCase(); return nm.includes("'") && flat.includes(nm); });
    if (/['’‘]/.test(sc.title) && !named) errs.push(`${B} headline "${sc.title}" must not use apostrophes — write the plural ("beliefs") or the "of" form ("the discovery of the *horses*"); only a real name that has one keeps it`);
    const words = sc.title.replace(/\*/g, '').trim().split(/\s+/).filter(Boolean).length;
    if (words < 3 || words > 7) errs.push(`${B} headline "${sc.title}" must be 3-7 words (it has ${words})`);
    // a beat shows something on the map or fills the screen with another scene kind
    if (candidates && !sc.lines.some((l) => (l.cues || []).length) && !(sc.show && sc.show.kind)) errs.push(`${B} has no cue — the map must react to the narration, or the beat needs a show`);
    // … and a map beat reacts at once: it must never open on an empty map
    if (candidates && !(sc.show && sc.show.kind) && sc.lines.length && !(sc.lines[0].cues || []).length) errs.push(`${B} is a map beat but nothing happens in its first sentence — pin a place, draw a route or light up a land there, or give the beat a show`);
    sc.lines.forEach((ln, li) => {
      const toks = String(ln.say).split(/\s+/).map((w) => ({ w }));
      const said = numbersIn(ln.say);
      (ln.cues || []).forEach((c, ci) => {
        const C = `${B} line ${li + 1} cue ${ci + 1}`;
        if (c.on && findAnchor(toks, c.on, c.nth || 1) < 0) errs.push(`${C}: anchor "${c.on}" is not a word of that sentence ("${ln.say}")`);
        if (c.do === 'year' && !said.has(Math.abs(+c.to))) errs.push(`${C}: year ${c.to} is not a number that sentence says`);
        if (c.do === 'region' && !(placeById(c.id) || {}).cc) errs.push(`${C}: region "${c.id}" has no single country to light up`);
      });
    });
  });
  // the map look keeps varying between kinds; the image-led look is pictures all the way (sameKind=false)
  const run = sameKind ? sameKindRun(scenes) : -1;
  if (run >= 0) errs.push(`beats ${run + 1}-${run + 3} all show "${scenes[run].show.kind}" — never the same non-map kind three beats in a row`);
  return errs;
}

// drop only broken cues — the same "repair what is safe, never invent" contract as repairScene
export function repairMapScenes(scenes) {
  const s = structuredClone(scenes);
  for (let pass = 0; pass < 4; pass++) {
    const bad = new Set();
    for (const e of mapSceneErrors(s)) {
      const m = /^beat (\d+) line (\d+) cue (\d+)/.exec(e);
      if (m) bad.add(`${+m[1] - 1}:${+m[2] - 1}:${+m[3] - 1}`);
    }
    if (!bad.size) break;
    s.forEach((sc, bi) => sc.lines.forEach((ln, li) => { ln.cues = ln.cues.filter((_, ci) => !bad.has(`${bi}:${li}:${ci}`)); }));
  }
  // a beat with nothing to show on the map and no scene of its own joins the previous
  // beat: nothing new is invented, words stay verbatim
  const out = [];
  for (const sc of s) {
    if (sc.lines.some((l) => (l.cues || []).length) || (sc.show && sc.show.kind)) { out.push(sc); continue; }
    const prev = out[out.length - 1];
    if (prev) { prev.lines.push(...sc.lines); continue; }
    out.push(sc); // first beat with nothing to show: left for the re-ask to fix
  }
  return out;
}

// Three beats in a row with the same non-map kind: every third one gives up its show and stays
// a map beat when its first sentence has a cue. Nothing new is invented — the planner is asked
// again only when that beat has no cue to open on.
export function repairKindRuns(scenes) {
  const s = structuredClone(scenes);
  let run = 0;
  let kind = null;
  for (const sc of s) {
    const k = sc.show && sc.show.kind ? sc.show.kind : null;
    if (k && k === kind) run++;
    else { kind = k; run = k ? 1 : 0; }
    if (k && run >= 3 && sc.lines.length && (sc.lines[0].cues || []).length) { delete sc.show; kind = null; run = 0; }
  }
  return s;
}

// A headline of one or two words gets its "The"; a rambling one is cut after seven words, but
// only while the accent word stays inside. The planner is asked again for everything else.
export function repairHeadlines(scenes) {
  const s = structuredClone(scenes);
  for (const sc of s) {
    const words = String(sc.title).trim().split(/\s+/).filter(Boolean);
    if (words.length && words.length < 3 && !/^(a|an|the)\b/i.test(words[0])) sc.title = `The ${String(sc.title).trim()}`;
    else if (words.length > 7 && words.slice(0, 7).some((w) => /\*[^*]+\*/.test(w))) sc.title = words.slice(0, 7).join(' ');
  }
  return s;
}

// how many minutes without an answer one chapter waits out before it gives up
const MAX_BLANKS = 4;

export async function planMap(skeleton, { call, brand = '', niche = '', attempts = 4, log = () => {}, sceneGapMs = 0, outageWaitMs = 0, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), placesOf = findPlaces } = {}) {
  const scenes = [];
  // facts first (F7): a number on screen must be in the narration
  const narration = skeleton.flatMap((x) => [x.title, ...x.sentences]).join(' ');
  for (let i = 0; i < skeleton.length; i++) {
    const sk = skeleton[i];
    if (i > 0 && sceneGapMs) await sleep(sceneGapMs);
    const places = chapterCandidates(sk.sentences, placesOf).map((c) => c.id);
    // what the video has shown so far: later chapters prefer the kinds not used yet
    const kinds = {};
    for (const sc of scenes) { const k = sc.show ? sc.show.kind : 'map'; kinds[k] = (kinds[k] || 0) + 1; }
    const unused = [...SHOW_KINDS, 'map'].filter((k) => !kinds[k]);
    const used = i === 0 ? '' : `${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', ')} — not used yet: ${unused.join(', ') || 'none'}`;
    let errors = [];
    let ok = null;
    // an answer that fails the checks costs one attempt; a minute in which no provider answers
    // (the free services' rate limits) costs none — it only waits. On 5 Dec 2026 a sample died
    // with two of each: the two blank minutes had used half of the four attempts.
    for (let a = 1, blanks = 0; a <= attempts && !ok;) {
      let raw = null;
      try { raw = await call(mapChapterPrompt(sk, { index: i, total: skeleton.length, brand, niche, errors, placesOf, used })); } catch { raw = null; }
      if (!raw) {
        errors = ['no usable JSON returned'];
        if (blanks >= MAX_BLANKS) break;
        blanks++;
        if (outageWaitMs) { log(`[map] chapter ${i + 1}: no provider answered — waiting ${Math.round((outageWaitMs * blanks) / 1000)}s`); await sleep(outageWaitMs * blanks); }
        continue;
      }
      a++;
      const built = assembleMapChapter(sk, raw, { chapter: i + 1, places });
      if (built.errors.length) { errors = built.errors; log(`[map] chapter ${i + 1} attempt ${a - 1}: ${errors[0]}`); continue; }
      const grounded = built.scenes.map((sc) => groundScene(sc, narration).scene);
      const withYears = injectYears(grounded);
      const fixed = repairHeadlines(repairKindRuns(repairMapScenes(withYears.scenes)));
      errors = mapSceneErrors(fixed, { candidates: places.length > 0 });
      if (!errors.length) {
        ok = fixed;
        if (withYears.added) log(`[map] chapter ${i + 1}: added ${withYears.added} spoken year(s) the plan left out`);
      } else log(`[map] chapter ${i + 1} attempt ${a - 1}: ${errors.length} problem(s) — ${errors[0]}`);
    }
    if (!ok) throw new Error(`chapter ${i + 1} ("${sk.title}") failed after ${attempts} attempts: ${errors.slice(0, 3).join('; ')}`);
    rotateDrawStyles(ok);
    log(`[map] chapter ${i + 1}: ${ok.map((sc) => (sc.show ? sc.show.kind : 'map')).join(', ')}`);
    scenes.push(...ok);
  }
  return { scenes };
}

// the places a finished plan uses -> what the renderer draws (name + real coordinates)
export function placesFor(scenes) {
  const out = [];
  const seen = new Set();
  for (const sc of scenes) {
    for (const ln of sc.lines || []) {
      for (const c of ln.cues || []) {
        for (const id of [c.id, c.from, c.to]) {
          if (!id || seen.has(id)) continue;
          const p = placeById(id);
          if (!p) continue;
          seen.add(id);
          out.push({ id: p.id, name: p.name, lat: p.lat, lon: p.lon, cc: p.cc || null, kind: p.kind, ...(p.n3 ? { n3: p.n3 } : {}) });
        }
      }
    }
  }
  return out;
}
