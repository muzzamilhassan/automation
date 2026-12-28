// Storybook doc-lane adapter (spec docs/superpowers/specs/2026-11-04-storybook-doc-lane-spec.md)
// — the doc lane's STORYBOOK visual layer as pure, importable functions
// (yt-deepdive.mjs executes top-level code, so its logic lives in lib/ for the
// suite — the lib/doc-template.mjs / lib/doc-frames.mjs pattern).
//
// The owner's wanted look (research/storybook-doc-template-2026-11-04.md, the
// BFCa-bRy-3M reference) is ALREADY the DocV2 "vox" engine
// (explainer/remotion/longscenes2.tsx): cream paper, red letterspaced kicker,
// dashed progress track, ghost-numeral chapter dividers, alternating rounded
// photo cards with serif excerpts, salmon-box karaoke captions on real word
// timings. So there is NO new renderer here — this module plans the DOC JSON
// that yt-deepdive renders through `npx remotion render DocV2` when — and only
// when — the assigned template's story_structure declares
// `doc_render: 'storybook'` (template DATA; no-static-maps: any channel's
// template can opt in with zero code changes).
//
//   docRenderOf        the DATA read: 'storybook' or null (null = legacy
//                      b-roll lane, byte-identical)
//   docPresentation    brand/eyebrow/badge strings — the template's
//                      doc_presentation block wins, the kit label/eyebrow and
//                      the label initials fall back
//   edgeVoiceFor       a real Edge-TTS voice for edge_batch.py (the kit voice
//                      when Edge-shaped, else en-US-AndrewNeural — kokoro ids
//                      like bm_daniel are NOT edge voices and would fail every
//                      beat; karaoke needs edge_batch's REAL WordBoundary
//                      timings, which is also why narrate.py (per-call Kokoro
//                      reload, ESTIMATED word lengths) is never used here)
//   buildStorybookBeats  script {title,intro,chapters[],outro} -> DocV2 beats:
//                      hero -> per chapter a divider then one split slide per
//                      sentence -> end (the reference's structure)
//   timeBeats          make-longform's proven pacing (800ms lead-in, spoken
//                      beats max(spoken+600,3000), dividers 3500, end 4000,
//                      1500 tail) + per-beat audio binding + caption words
//                      {w,t0,t1} in ms
//   buildStorybookDoc  the DocV2 doc json (vox theme + presentation +
//                      progressParts = one dash per chapter)
//   storybookPhotoGate the #106 fail-closed doctrine for the photo lane: zero
//                      photos across the slides is systemic — refuse before
//                      render spend; partial coverage degrades to text-only
//                      slides and ships
//   photoQueryFor      portrait stock query: chapter subject + rotating kit
//                      niche words (cleaned, capped)
//   srtFromBeats       the episode SRT from the beat word timings through the
//                      shared cuesFromWords/toSrt (the clips-first lane parses
//                      the same format unchanged)
import { cuesFromWords, toSrt } from './srt.mjs';

const EDGE_VOICE_SHAPE = /^[a-z]{2}-[A-Z]{2}-[A-Za-z0-9]+Neural$/;
const EDGE_VOICE_FALLBACK = 'en-US-AndrewNeural'; // the voice make-longform proves on this exact engine

export function docRenderOf(meta) {
  const story = meta && typeof meta === 'object' && !Array.isArray(meta) ? meta.story_structure : null;
  const v = story && typeof story === 'object' && !Array.isArray(story) ? story.doc_render : null;
  // 'diagram' = the Living Diagram renderer (step 1, docs/qa/step1-mr-voice-moneyflow-qa.md D1)
  return v === 'storybook' || v === 'diagram' ? v : null;
}

export function docPresentation(meta, kit) {
  const block = meta && typeof meta === 'object' && !Array.isArray(meta) ? meta.doc_presentation : null;
  const pick = (k, fb) => (block && typeof block === 'object' && String(block[k] || '').trim()) || String(fb || '').trim();
  const label = pick('brand', kit && kit.label);
  return {
    brand: label,
    eyebrow: pick('eyebrow', kit && kit.eyebrow),
    badge: pick('badge', String(label || '').split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 3).toUpperCase()),
    // step 3/5 seams: the named DocV2 palette, the sentence-slide layout
    // cycle, and the P4 voice/music mood ride the presentation block too.
    // Undefined = the defaults (vox / all-split / kit voice / channel pool) —
    // templates without the fields render byte-identically.
    theme: block && typeof block === 'object' && String(block.theme || '').trim() || undefined,
    docLayouts: block && typeof block === 'object' && Array.isArray(block.doc_layouts) ? block.doc_layouts.filter((x) => typeof x === 'string' && x) : undefined,
    voice: block && typeof block === 'object' && String(block.voice || '').trim() || undefined,
    musicMood: block && typeof block === 'object' && String(block.music_mood || '').trim() || undefined,
    // the template FAMILY (research/full-template-families-2026-11-09.md) —
    // names a scene system in explainer/remotion/families; undefined = the
    // original engine layout, byte-identically (default-inert)
    style: block && typeof block === 'object' && String(block.style || '').trim() || undefined,
    // 2026-12-28 (quiet documentary): a look that owns its accent colour. Key present ONLY when declared.
    ...(block && typeof block === 'object' && /^#[0-9A-Fa-f]{6}$/.test(String(block.accent || '')) ? { accent: block.accent } : {}),
    // T1a (spec 2026-12-20-motion-floor-t1a-editorial.md F2/F3): one sentence per deck scene + elements that keep
    // building on the voice. Key present ONLY when the template says 'sentence' — byte-identical otherwise.
    ...(block && typeof block === 'object' && block.scene_pacing === 'sentence' ? { scenePacing: 'sentence' } : {}),
    // T2 (spec 2026-12-23-distinct-looks-t2.md V6): the look's scene bias for the editorial planner. Key present ONLY
    // for 'charts' or 'history' — byte-identical otherwise.
    ...(block && typeof block === 'object' && (block.scene_bias === 'charts' || block.scene_bias === 'history') ? { sceneBias: block.scene_bias } : {}),
    // the three GSAP scenes (spec 2026-12-25-gsap-motion-scenes.md G1): the editorial planner may use fanout, bypass and
    // trend. Key present ONLY for the boolean true — byte-identical otherwise.
    ...(block && typeof block === 'object' && block.motion_scenes === true ? { motionScenes: true } : {}),
    // T1b (spec 2026-12-20-motion-floor-t1b-photos.md): a slow camera move on the photo cards. Key present ONLY
    // when the template says 'drift' — byte-identical otherwise.
    ...(block && typeof block === 'object' && block.photo_motion === 'drift' ? { photoMotion: 'drift' } : {}),
    // the opening in the video's own look, one beat per intro sentence (spec 2026-12-26-thumbnail-and-opening-match.md
    // OP1). Key present ONLY when the template says 'match' — byte-identical otherwise.
    ...(block && typeof block === 'object' && block.opening === 'match' ? { opening: 'match' } : {}),
    // CA1: word captions in the page's own ink, for a light page. Key present ONLY for 'ink' — byte-identical otherwise.
    ...(block && typeof block === 'object' && block.caption_style === 'ink' ? { captionStyle: 'ink' } : {}),
    // feedback r1 G: the channel's Full story / Chapters choice (kit DATA,
    // set in the template drawer). Present ONLY when the kit declares a
    // boolean — unset = no key, so existing renders are byte-identical. The
    // template's own story_structure.has_chapters is deliberately NOT read.
    ...(kit && typeof kit.hasChapters === 'boolean' ? { hasChapters: kit.hasChapters } : {}),
    // 2026-11-27 (owner, QQ): background: 'broll' = one stock video clip per
    // SHOT behind the whole runtime (yt-deepdive renderStorybookVisuals).
    // Template DATA, present ONLY when declared — absent = no key, so every
    // other template's presentation is byte-identical.
    ...(block && typeof block === 'object' && String(block.background || '').trim() ? { background: String(block.background).trim() } : {}),
    // P8 (doc-layouts-qa, template audit step 4): one held line per chapter instead of every
    // sentence as a quote, and words that disqualify a stock clip. Present ONLY when declared.
    ...(block && typeof block === 'object' && block.on_screen === 'held-line' ? { onScreen: 'held-line' } : {}),
    // D4 (spec 2026-12-23-qq-quote-only.md Q1): only the quote / one key line on screen, never the running
    // narration. Builds on the held line (quiet sentence slides, one held line per chapter). Present ONLY when declared.
    ...(block && typeof block === 'object' && block.text_cards === 'quote_only' ? { textCards: 'quote_only', onScreen: 'held-line' } : {}),
    ...(block && typeof block === 'object' && Array.isArray(block.footage_avoid) && block.footage_avoid.length
      ? { footageAvoid: block.footage_avoid.map((w) => String(w || '').trim().toLowerCase()).filter(Boolean) } : {}),
    // P9 (template audit step 5): the writer's per-chapter photo searches + words that disqualify a photo
    ...(block && typeof block === 'object' && block.photo_searches === true ? { photoSearches: true } : {}),
    ...(block && typeof block === 'object' && Array.isArray(block.photo_avoid) && block.photo_avoid.length
      ? { photoAvoid: block.photo_avoid.map((w) => String(w || '').trim().toLowerCase()).filter(Boolean) } : {}),
  };
}

// ---- P9: photos that match the sentence (docs/qa/doc-layouts-qa.md R20-R23) ----
// R20: the prompt addition — empty unless the template declares photo searches (R23).
export function photoSearchPrompt(pres) {
  if (!pres || pres.photoSearches !== true) return '';
  return 'PHOTOS: every sentence is shown next to a stock photo. In every chapter object add "photos": 4 to 6 items like {"for": "pause a purchase", "search": "woman returning item to shelf"}. "for" is 2-5 words copied from the sentence the photo illustrates; "search" is a 2-5 word photo search for a thing a camera can photograph that shows that sentence: people, hands, objects, places. Never signs, symbols, logos, crypto, maps or ideas.';
}

// the words two texts share: lower-case, letters only, no small/stop words, a light stem
// ("counted" = "counting" = "count"; "envelopes" = "envelope")
const MATCH_STOP = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'you', 'your', 'she', 'her', 'his', 'him', 'they', 'them', 'their', 'was', 'were', 'are', 'but', 'not', 'its', 'had', 'has', 'have', 'from', 'into', 'every', 'what', 'when', 'who', 'how', 'why', 'one', 'out', 'all', 'can', 'will', 'just', 'than', 'then', 'there', 'here']);
const stem = (w) => w.replace(/(ing|ed|s)$/, (m, _, i) => (i >= 3 ? '' : m));
export function matchWords(text) {
  return new Set(String(text || '').toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 3 && !MATCH_STOP.has(w)).map(stem));
}
export function sharedWords(a, b) {
  const x = matchWords(a);
  let n = 0;
  for (const w of matchWords(b)) if (x.has(w)) n++;
  return n;
}

// R20/R21: the writer's items -> [{ search, cue }]: a plain string is a search with no cue; the
// search must pass validFootage (2-5 words, letters, <= 40 chars, no avoided word)
export function validPhotoItems(list, avoid = []) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const it of list) {
    const raw = it && typeof it === 'object' ? it.search : it;
    const [search] = validFootage([raw], avoid);
    if (search) out.push({ search, cue: it && typeof it === 'object' ? String(it.for || '').trim() : '' });
  }
  return out;
}

// R21: the item whose cue (x2) + search share most words with the sentence; ties -> the next item in
// turn from slide k. Plain strings are accepted as items with no cue.
export function photoSearchFor(sentence, items, k = 0) {
  if (!Array.isArray(items) || !items.length) return null;
  const list = items.map((x) => (typeof x === 'string' ? { search: x, cue: '' } : x));
  const len = list.length;
  const scored = list.map((x, i) => ({ q: x.search, i, n: 2 * sharedWords(sentence, x.cue) + sharedWords(sentence, x.search) }));
  const best = Math.max(...scored.map((x) => x.n));
  return scored.filter((x) => x.n === best).sort((a, b) => ((a.i - k) % len + len) % len - ((b.i - k) % len + len) % len)[0].q;
}

// ---- P8: the held line (docs/qa/doc-layouts-qa.md R13-R18) ----
// R13: the prompt addition — empty unless the template asks for a held line (R19).
export function heldLinePrompt(pres) {
  if (!pres || pres.onScreen !== 'held-line') return '';
  return 'ON SCREEN: this template shows only ONE line per chapter; the rest of the time the viewer sees footage and captions. In every chapter object add two fields:\n'
    + '- "key_line": the one line a viewer should remember, at most 12 words, copied word for word from that chapter\'s text. Not a question.\n'
    + '- "footage": 2 or 3 stock-footage searches of 2-4 words each, for things a camera can film that match the chapter: places, objects, gestures, nature (e.g. "ancient stone gate", "candle on wooden desk"). Never screens, phones, computers, offices, brands or logos.'
    // D4 Q3: a quote-only template shows nothing else, so a real quote is the best line to hold
    + (pres.textCards === 'quote_only' ? '\n- When a chapter quotes a person\'s words, its "key_line" should be those quoted words (still at most 12 words, word for word).' : '');
}

// ---- D4 Q4: who said the held line (docs/superpowers/specs/2026-12-23-qq-quote-only.md) ----
// The speaker's name only when the sentence says it plainly: the held line sits inside a quotation AND a capitalised
// name of 1-4 words stands right before a speech verb next to that quotation (Seneca wrote, "..." / "...," Seneca
// wrote / As Epictetus put it, "..."). Anything less = null (never a guess).
const SPEECH = '(?:once\\s+)?(?:wrote|said|warned|taught|observed|noted|asked|advised|argued|insisted|remarked|declared|believed|put it)';
const NAME = "([A-Z][\\w'’-]*(?:\\s+(?:(?:of|de|von|van|the)\\s+)?[A-Z][\\w'’-]*){0,3})";
const NAME_LEAD = new Set(['as', 'and', 'but', 'then', 'so', 'later', 'once', 'when', 'here', 'there', 'yet', 'still', 'even', 'now', 'in', 'on', 'at', 'the']);
const NOT_NAME = new Set(['he', 'she', 'they', 'we', 'you', 'i', 'it', 'one', 'someone', 'everyone', 'people', 'this', 'that', 'who', 'which']);
const QUOTE_SPAN = /“([^”]+)”|"([^"]+)"|‘([^’]+)’|(?:^|(?<=[\s(—-]))'([^']+)'(?=[\s,.;:!?)—-]|$)/g;
const PRE_SPEAKER = new RegExp(`${NAME}\\s+${SPEECH}\\s*[,:]?\\s*$`);
const POST_SPEAKER = new RegExp(`^\\s*,?\\s*${NAME}\\s+${SPEECH}\\b`);
const POST_SPEAKER_INV = new RegExp(`^\\s*,?\\s*${SPEECH}\\s+${NAME}`);
const cleanName = (raw) => {
  const w = String(raw || '').trim().split(/\s+/).filter(Boolean);
  while (w.length && NAME_LEAD.has(w[0].toLowerCase())) w.shift();
  if (!w.length || NOT_NAME.has(w[0].toLowerCase()) || !/^[A-Z]/.test(w[0])) return null;
  return w.join(' ').toUpperCase();
};
export function heldAttribution(sentence, heldText) {
  const s = String(sentence || '');
  const hn = norm(heldText);
  if (!s || !hn) return null;
  for (const m of s.matchAll(QUOTE_SPAN)) {
    const inner = m[1] || m[2] || m[3] || m[4] || '';
    if (!` ${norm(inner)} `.includes(` ${hn} `)) continue;
    const pre = s.slice(0, m.index).match(PRE_SPEAKER);
    const after = s.slice(m.index + m[0].length);
    const post = after.match(POST_SPEAKER) || after.match(POST_SPEAKER_INV);
    const name = cleanName(pre && pre[1]) || cleanName(post && post[1]);
    if (name) return name;
  }
  return null;
}

const wordsOf = (t) => String(t || '').trim().split(/\s+/).filter(Boolean);
const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

// R14: the writer's key_line when it is 3-12 words and spoken inside one of the chapter's
// sentences; else the chapter's LAST sentence of 4-12 words that is not a question, has no digits
// and does not open on "Imagine"/"Picture"; else null. -> { text, sentence } (sentence index).
export function pickHeldLine(ch) {
  const list = sentences(ch && ch.text);
  const key = String((ch && ch.key_line) || '').trim();
  const kn = norm(key);
  const kw = wordsOf(key).length;
  if (kn && kw >= 3 && kw <= 12) {
    const at = list.findIndex((x) => ` ${norm(x)} `.includes(` ${kn} `));
    if (at >= 0) return { text: key, sentence: at };
  }
  for (let k = list.length - 1; k >= 0; k--) {
    const x = list[k];
    const n = wordsOf(x).length;
    if (n < 4 || n > 12 || /\?["'”’)]*$/.test(x) || /\d/.test(x) || /^(imagine|picture)\b/i.test(x)) continue;
    return { text: x, sentence: k };
  }
  return null;
}

// R17: a footage search is 2-5 words, letters and spaces only, at most 40 chars, no avoided word.
export function validFootage(list, avoid = []) {
  if (!Array.isArray(list)) return [];
  const bad = new Set((avoid || []).map((w) => String(w).toLowerCase()));
  return list
    .map((q) => String(q || '').trim().toLowerCase().replace(/\s+/g, ' '))
    .filter((q) => q.length <= 40 && /^[a-z ]+$/.test(q) && wordsOf(q).length >= 2 && wordsOf(q).length <= 5 && !wordsOf(q).some((w) => bad.has(w)));
}

export function edgeVoiceFor(voice) {
  const v = String(voice || '').trim();
  return EDGE_VOICE_SHAPE.test(v) ? v : EDGE_VOICE_FALLBACK;
}

// The sentence splitter — the same boundary rule make-longform plans beats with.
export function sentences(text) {
  // an initial is not the end of a sentence ("J. C. Penney", "Harry S. Truman"; 2026-12-28)
  return String(text || '').split(/(?<=[.!?])(?<!(?:^|[\s(“"])[A-Z]\.)\s+/).map((x) => x.trim()).filter(Boolean);
}

export function buildStorybookBeats(script, opts = {}) {
  const followLine = opts.followLine || 'Follow for more stories.';
  // R3 (doc-layouts-qa): opts.docLayouts rotates the sentence slides through a
  // declared cycle (template DATA). Structural layouts (hero/chapter/end) are
  // excluded from the cycle. Absent = every sentence slide is a plain split,
  // byte-identically.
  const cycle = (Array.isArray(opts.docLayouts) ? opts.docLayouts : [])
    .filter((x) => typeof x === 'string' && x && !['hero', 'chapter', 'end'].includes(x));
  const layoutFor = (k) => (cycle.length ? cycle[k % cycle.length] : 'split');
  const beats = [];
  const push = (b) => { b.i = beats.length; beats.push(b); };
  const intro = String(script.intro || '').trim();
  const held = opts.heldLine === true; // P8: absent/false = every field below exactly as before (R19)
  const chapters = Array.isArray(script.chapters) ? script.chapters : [];
  if (opts.opening === 'match' && intro) {
    // OP2: the title says the first sentence; every other intro sentence is a normal slide of this template
    const [first, ...rest] = sentences(intro);
    const foot = held ? [...new Set(chapters.map((c) => validFootage(c.footage, opts.footageAvoid)[0]).filter(Boolean))] : [];
    const items = opts.photoSearches === true ? chapters.flatMap((c) => validPhotoItems(c.photos, opts.photoAvoid)) : [];
    const extra = (snt, k) => ({ opening: true, ...(foot.length ? { footage: foot } : {}), ...(items.length ? { photoQuery: photoSearchFor(snt, items, k) } : {}) });
    push({ layout: 'hero', kicker: '', headline: String(script.title || '').trim(), sub: '', text: first, ...extra(first, 0) });
    rest.forEach((snt, k) => push({ layout: 'split', chapterTitle: '', headline: snt, text: snt, ...(held ? { quiet: true } : {}), ...extra(snt, k + 1) }));
  } else push({ layout: 'hero', kicker: '', headline: String(script.title || '').trim(), sub: held ? '' : sentences(intro)[0] || '', text: intro });
  const hasChapters = opts.hasChapters !== false && opts.chapterDividers !== false && opts.showChapterDividers !== false && script.has_chapters !== false && script.hasChapters !== false;
  (Array.isArray(script.chapters) ? script.chapters : []).forEach((ch, ci) => {
    const pick = held ? pickHeldLine(ch) : null;
    const footage = held ? validFootage(ch.footage, opts.footageAvoid) : [];
    const photoQs = opts.photoSearches === true ? validPhotoItems(ch.photos, opts.photoAvoid) : []; // P9 R21
    if (hasChapters) {
      // the divider opens its chapter's shot, so it carries the chapter's footage searches too (R17)
      push({ layout: 'chapter', n: ci + 1, chapterTitle: String(ch.title || '').trim(), kicker: ch.kicker || undefined, text: '', ...(footage.length ? { footage } : {}) });
    }
    let k = 0;
    sentences(ch.text).forEach((snt, si) => {
      const b = { layout: layoutFor(k++), n: ci + 1, chapterTitle: String(ch.title || '').trim(), kicker: ch.kicker || undefined, headline: snt, text: snt };
      if (held) {
        if (pick && pick.sentence === si) {
          Object.assign(b, { hold: true, heldText: pick.text });
          // D4 Q4: a quote-only held quote shows who said it (the family draws `sub` under the line)
          const by = opts.quoteOnly === true ? heldAttribution(snt, pick.text) : null;
          if (by) b.sub = `— ${by}`;
        }
        else b.quiet = true;
        if (footage.length) b.footage = footage;
      }
      if (photoQs.length) b.photoQuery = photoSearchFor(snt, photoQs, si);
      push(b);
    });
  });
  push({ layout: 'end', headline: followLine, text: String(script.outro || '').trim() });
  return beats;
}

// durs: iterable of {i, ms, words:[{w,s,d}]} (edge_batch's tts-durations.json);
// audioFor: (i) => public-relative mp3 path or null (existence checked by the
// caller — this stays pure). Mutates beats with ms/startMs/audio/words and
// returns { beats, totalMs }.
// Pacing (2026-11-27 owner complaint, QQ storybook: "every quote feels like a
// new video"): the old max(spoken+600, 3000) made the narration stop-start.
// Same-chapter sentences now follow each other after a short breath; the
// longer pause lives ONLY at a chapter boundary (hero -> ch1, chN -> chN+1,
// last sentence -> divider/end); a 1.2 s floor keeps short lines readable.
// 2026-11-28 (owner: "it feels like reading, not storytelling"): a fixed 180 ms
// gap ran every sentence into the next. A storyteller breathes by how the line
// ends — a question waits for the listener, "..." holds, a short punch line lands
// before the next one — so the pause now follows the sentence (storyPauseMs).
export const BEAT_PAD_MS = 380;
export const CHAPTER_PAD_MS = 900;
export const BEAT_FLOOR_MS = 1200;
export const HOLD_PAD_MS = 2400; // P8 R15: the held line stays up after the voice ends
const STORY_PAUSE = { '...': 750, '?': 560, '!': 440, ':': 460, '.': BEAT_PAD_MS };
export function storyPauseMs(text) {
  const s = String(text || '').trim().replace(/["'”’)\]]+$/, '');
  const end = /(\.\.\.|…)$/.test(s) ? '...' : s.slice(-1);
  const base = STORY_PAUSE[end] ?? BEAT_PAD_MS;
  const words = s.split(/\s+/).filter(Boolean).length;
  return base + (words > 0 && words <= 5 ? 220 : 0); // a short line lands before the next
}

const isChapterBoundary = (b, next) => !next || (b.layout === 'hero' && !next.opening) || // OP3: the opening goes on after the title
  next.layout === 'chapter' || next.layout === 'end' || next.n !== b.n;

export function timeBeats(beats, durs, audioFor) {
  const durByI = new Map((durs || []).map((d) => [d.i, d]));
  const buildWords = (ws) => (ws || []).map((w) => ({ w: w.w, t0: Math.round(w.s * 1000), t1: Math.round((w.s + w.d) * 1000) }));
  let cursor = 800;
  for (let k = 0; k < beats.length; k++) {
    const b = beats[k];
    const d = durByI.get(b.i);
    const spokenMs = d ? Math.max(d.ms || 0, 0) : 0;
    const pad0 = isChapterBoundary(b, beats[k + 1]) ? CHAPTER_PAD_MS : storyPauseMs(b.text);
    const pad = b.hold ? Math.max(pad0, HOLD_PAD_MS) : pad0; // R15: the longer pause wins, never the sum
    b.ms = b.layout === 'end' ? 4000 : b.layout === 'chapter' ? 3500 : Math.max(Math.round(spokenMs) + pad, BEAT_FLOOR_MS);
    b.startMs = Math.round(cursor);
    b.audio = audioFor ? audioFor(b.i) : null;
    b.words = buildWords(d && d.words);
    cursor += b.ms;
  }
  return { beats, totalMs: Math.round(cursor + 1500) };
}

export function buildStorybookDoc({ title, presentation, beats, totalMs, music = null, progressParts = 0 }) {
  return {
    title: String(title || '').trim(),
    // The look is template DATA: doc_presentation.theme names a DocV2 palette
    // ('vox' | 'history' | 'wisdom' | 'science' — longscenes2 THEMES). Absent =
    // 'vox', the original storybook palette (cream/red/Playfair) — templates
    // without the field render byte-identically (default-inert).
    theme: presentation.theme || 'vox',
    style: presentation.style, // the template FAMILY — undefined = engine layouts (default-inert)
    brand: presentation.brand,
    eyebrow: presentation.eyebrow,
    badge: presentation.badge,
    progressParts,
    ...(presentation.photoMotion === 'drift' ? { photoMotion: 'drift' } : {}), // T1b: absent = still photos (byte-identical)
    // D4 Q5: quote-only burns no word-by-word captions (DocV2 honours captions:false); absent = no key
    ...(presentation.textCards === 'quote_only' ? { captions: false } : {}),
    ...(presentation.captionStyle === 'ink' ? { captionStyle: 'ink' } : {}), // CA1: absent = white words with a shadow, as before
    ...(music ? { music } : {}), // no track = no key (DocV2 renders the silent bed)
    width: 1920,
    height: 1080,
    fps: 24,
    beats,
    totalMs,
  };
}

// ---- step 4: the word-timed stat directives (the Hassan planner, v1) ----
// Deterministic v1 (docs/qa/storybook-directives-qa.md): every number the
// narration SPEAKS is a number the viewer should SEE. A beat whose spoken
// words contain a stat token ($65 billion, 70%, 1920, 3,000,000, 1.5 million)
// gets `pop = { kind: 'stat', text, w }` — w = the word index, so the DocV2
// chip fires at that word's exact timing — and the word is flagged key. The
// LLM enrichment seam (entities/logos/keyphrases beyond numbers) is a later
// slice; numbers need no model.
const STAT_RE = /(?:[$€£]\s?\d[\d,.]*|\d[\d,.]*\s?%|\b\d{4}\b|\b\d{1,3}(?:,\d{3})+\b|\b\d+(?:[.,]\d+)?\s?(?:billion|million|trillion|thousand)\b)/i;

export function planStoryDirectives(beats) {
  let pops = 0;
  for (const b of beats) {
    const words = Array.isArray(b.words) ? b.words : [];
    if (!words.length) continue;
    const idx = words.findIndex((w) => STAT_RE.test(String(w.w || '')));
    if (idx < 0) continue;
    b.pop = { kind: 'stat', text: String(words[idx].w).replace(/[,.;:!?]+$/, ''), w: idx }; // OP7
    words[idx].key = true;
    pops++;
  }
  return { beats, pops };
}

// ---- step 5: entity pops — the name fires on the word it's spoken on ----
// Deterministic v1: proper-noun detection (capitalized token groups, never
// sentence-initial, ≥3 letters, not acronyms-of-1). Fills beats the stat pass
// left open (R7: stat wins). The LLM + brand-logo-domain upgrade is a later
// slice; a name chip needs no model and no network.
const NOT_ENTITY = new Set(['The', 'A', 'An', 'And', 'But', 'For', 'Its', "It's", 'His', 'Her', 'Their', 'This', 'That', 'These', 'Those', 'When', 'Where', 'What', 'How', 'Why', 'Who', 'By', 'On', 'In', 'At', 'To', 'As', 'Part']);

export function planEntityDirectives(beats) {
  let pops = 0;
  for (const b of beats) {
    if (b.pop) continue; // R7: the stat pop wins
    const words = Array.isArray(b.words) ? b.words : [];
    if (words.length < 2) continue;
    let run = null, best = null;
    const close = (nextLower) => {
      // a lone capitalized token only counts when a lowercase word follows it
      // ("Happens MR" — a title fragment — is not a name; "Madoff, who..." is)
      if (run && (run.toks.length >= 2 || nextLower) && (!best || run.toks.length > best.toks.length)) best = run;
    };
    for (let i = 0; i < words.length; i++) {
      const w = String(words[i].w || '');
      const prev = String(words[i - 1]?.w || '');
      // a capital right after a function word is a VERB ("When It Happens"),
      // never a name
      const prevIsFn = NOT_ENTITY.has(prev);
      const isCap = /^[A-Z][a-z]{2,}/.test(w);
      const sentenceStart = i === 0 || /[.!?]$/.test(prev);
      const eligible = isCap && !sentenceStart && !NOT_ENTITY.has(w) && !prevIsFn;
      if (eligible) {
        if (run) run.toks.push(w); else run = { start: i, toks: [w] };
      } else {
        close(/^[a-z]/.test(w));
        run = null;
      }
    }
    close(true);
    if (best) {
      b.pop = { kind: 'entity', text: best.toks.join(' '), w: best.start };
      pops++;
    }
  }
  return { beats, pops };
}

// ---- step 6: entity LOGOS — the name fires its brand's mark ----
// Curated brand→domain DATA (deterministic v1; the LLM domain-extraction
// seam stays a later upgrade). At render time the lane fetches
// https://logo.clearbit.com/<domain> (free, no key) and attaches pop.logo;
// the DocV2 chip renders the mark on a white plate. No mapping / fetch fail
// = the name-text chip (R11, fail-soft). lib-level DATA, never per-channel
// code (no-static-maps).
export const BRAND_DOMAINS = {
  wordpress: 'wordpress.com', facebook: 'facebook.com', meta: 'meta.com',
  wikipedia: 'wikipedia.org', google: 'google.com', youtube: 'youtube.com',
  amazon: 'amazon.com', netflix: 'netflix.com', apple: 'apple.com',
  microsoft: 'microsoft.com', tesla: 'tesla.com', spacex: 'spacex.com',
  instagram: 'instagram.com', whatsapp: 'whatsapp.com', paypal: 'paypal.com',
  stripe: 'stripe.com', shopify: 'shopify.com', visa: 'visa.com',
  mastercard: 'mastercard.com', coinbase: 'coinbase.com', binance: 'binance.com',
  robinhood: 'robinhood.com', goldman: 'goldmansachs.com', jpmorgan: 'jpmorgan.com',
  chase: 'chase.com', berkshire: 'berkshirehathaway.com', uber: 'uber.com',
  airbnb: 'airbnb.com', spotify: 'spotify.com', dropbox: 'dropbox.com',
  slack: 'slack.com', zoom: 'zoom.us', salesforce: 'salesforce.com',
  ibm: 'ibm.com', intel: 'intel.com', nvidia: 'nvidia.com',
  cisco: 'cisco.com', oracle: 'oracle.com', adobe: 'adobe.com',
  samsung: 'samsung.com', nokia: 'nokia.com', sony: 'sony.com',
  toyota: 'toyota.com', ferrari: 'ferrari.com', walmart: 'walmart.com',
  target: 'target.com', starbucks: 'starbucks.com', mcdonald: 'mcdonalds.com',
  coca: 'coca-colacompany.com', pepsi: 'pepsi.com', nike: 'nike.com',
  disney: 'thewaltdisneycompany.com', warner: 'wbd.com',
};

// "Goldman Sachs" → goldman; "WordPress" → wordpress. Exact lowercase text
// first, then the strongest token (longest key wins so "Coca Cola" hits coca).
export function entityDomainFor(text) {
  const t = String(text || '').trim().toLowerCase();
  if (!t) return null;
  if (BRAND_DOMAINS[t]) return BRAND_DOMAINS[t];
  const toks = t.split(/[^a-z0-9]+/).filter(Boolean);
  const hits = toks.map((tk) => (BRAND_DOMAINS[tk] ? [tk, BRAND_DOMAINS[tk]] : null)).filter(Boolean);
  if (!hits.length) return null;
  hits.sort((a, b) => b[0].length - a[0].length);
  return hits[0][1];
}

export function storybookPhotoGate(totalSlides, slidesWithPhotos) {
  const total = Number(totalSlides) || 0;
  const withPhotos = Number(slidesWithPhotos) || 0;
  if (total < 1 || withPhotos > 0) return { ok: true, total, withPhotos };
  return {
    ok: false,
    total,
    withPhotos,
    reason: `0/${total} story slides carry a photo — every fetch failed or returned nothing, so the episode would ship as bare text on paper; refusing before the render spend`,
  };
}

const cleanQ = (t) => String(t || '').replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 4).join(' ');

export function photoQueryFor(chapterTitle, nicheWords, idx, titleWords = []) {
  // P5 premium queries: the chapter's subject + the episode's subject + a
  // niche word — "too much related to the video", not generic stock.
  const words = Array.isArray(nicheWords) && nicheWords.length ? nicheWords : ['story'];
  const t = Array.isArray(titleWords) ? titleWords.filter(Boolean) : [];
  const q = [cleanQ(chapterTitle), t.slice(0, 2).join(' '), String(words[idx % words.length] || '').trim()].filter(Boolean).join(' ').trim();
  return q.slice(0, 60);
}

// The opening clip's search for a template without `opening: "match"`: a few subjects by keyword, else the title's
// own words. Whole words only (OP6): "ai" once matched "drain" and opened a habits video on computer code.
const HERO_QUERIES = [
  [/\b(receipts?|grocer(y|ies)|audit(s|ed|ing)?|costs?)\b/i, 'grocery supermarket receipt shopping'],
  [/\b(sleep(ing)?|circadian|insomnia|memory)\b/i, 'deep sleep night bedroom alarm clock'],
  [/\b(old money|luxury|wealth(y)?)\b/i, 'bespoke luxury suit tailoring quiet luxury'],
  [/\b(gym|workouts?|lift(ing|ers?)?|strength)\b/i, 'barbell gym strength workout athlete'],
  [/\b(ai|tech(nology)?|silicon|algorithms?)\b/i, 'data center server artificial intelligence coding'],
  [/\b(tax(es)?|bakery|business(es)?)\b/i, 'bakery kitchen commercial bakery accounting'],
  [/\b(stoics?|stoicism|seneca|marcus)\b/i, 'ancient roman statue marble library'],
  [/\b(focus(ed)?|pomodoro|productivity)\b/i, 'deep work focus desk stopwatch typing'],
  [/\b(savings|funds?|piggy|cash)\b/i, 'piggy bank cash savings budgeting money'],
];
export function heroQueryFor(title, intro, niches, fallback) {
  const words = [title, intro, ...(niches || [])].join(' ');
  const hit = HERO_QUERIES.find(([re]) => re.test(words));
  return hit ? hit[1] : fallback;
}

// ---- continuous flow: SHOTS (2026-11-27 owner complaint, QQ storybook) ----
// The background belongs to a SHOT, never to a sentence: consecutive beats of
// one chapter group into shots of ~15-30 s (a long chapter splits into
// equal-length shots); the hero is its own shot (its hook clip stays its own);
// a chapter divider opens its chapter's shot; the end card joins the last
// shot so the footage runs into the outro. Beats must be timed (timeBeats).
// Mutates beats with b.shot = shot index; returns
// [{ k, n, startMs, ms, beats: [beat array indexes] }].
export const SHOT_MIN_MS = 15000;
export const SHOT_MAX_MS = 30000;
export const OPENING_SHOT_MS = 8000; // OP5: the opening changes its picture sooner

export function planShots(beats, { maxMs = SHOT_MAX_MS } = {}) {
  const shots = [];
  const open = (n, startMs) => { const s = { k: shots.length, n, startMs, ms: 0, beats: [] }; shots.push(s); return s; };
  const add = (s, idx) => {
    const b = beats[idx];
    b.shot = s.k;
    s.beats.push(idx);
    s.ms = (Number(b.startMs) || 0) + (Number(b.ms) || 0) - s.startMs;
  };
  let k = 0;
  while (k < beats.length) {
    const b = beats[k];
    if (b.layout === 'hero') { add(open(undefined, Number(b.startMs) || 0), k); k++; continue; }
    if (b.layout === 'end') {
      const last = shots[shots.length - 1];
      add(last && last.beats.every((x) => beats[x].layout !== 'hero') ? last : open(undefined, Number(b.startMs) || 0), k);
      k++;
      continue;
    }
    // one chapter run: same n, a divider only at its head, stops before hero/end
    let z = k + 1;
    while (z < beats.length && beats[z].n === b.n && !['hero', 'end', 'chapter'].includes(beats[z].layout)) z++;
    const start = Number(b.startMs) || 0;
    const last = beats[z - 1];
    const len = (Number(last.startMs) || 0) + (Number(last.ms) || 0) - start;
    const m = Math.max(1, Math.ceil(len / (b.opening ? OPENING_SHOT_MS : maxMs)));
    const target = len / m;
    const runShots = [];
    for (let x = k; x < z; x++) {
      const bx = beats[x];
      const mid = (Number(bx.startMs) || 0) + (Number(bx.ms) || 0) / 2 - start;
      const j = Math.min(m - 1, target > 0 ? Math.floor(mid / target) : 0);
      while (runShots.length <= j) runShots.push(open(b.n, Number(bx.startMs) || 0));
      add(runShots[j], x);
    }
    k = z;
  }
  return shots;
}

// Stock video queries for one shot, best first: the chapter subject (or, with
// no title, the shot's strongest sentence words) + a niche word, then simpler
// retries. Same cleaning/cap as photoQueryFor.
const QUERY_STOP = new Set(['about', 'after', 'again', 'because', 'before', 'being', 'could', 'every', 'never', 'other', 'their', 'there', 'these', 'thing', 'things', 'those', 'through', 'under', 'until', 'where', 'which', 'while', 'would', 'should', 'himself', 'herself', 'themselves', 'yourself', 'people', 'still', 'always', 'something', 'nothing', 'everything']);

function shotKeywords(texts, max = 3) {
  const seen = new Set();
  const out = [];
  for (const t of texts) {
    for (const w of String(t || '').toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/)) {
      if (w.length < 5 || QUERY_STOP.has(w) || seen.has(w)) continue;
      seen.add(w);
      out.push(w);
      if (out.length >= max) return out;
    }
  }
  return out;
}

export function shotQueriesFor(shot, beats, nicheWords, k = 0) {
  const members = (shot.beats || []).map((x) => beats[x]).filter(Boolean);
  const title = members.map((b) => String(b.chapterTitle || '').trim()).find(Boolean) || '';
  const kw = shotKeywords(members.map((b) => b.text || b.headline));
  const words = Array.isArray(nicheWords) && nicheWords.length ? nicheWords : ['story'];
  const niche = String(words[k % words.length] || '').trim();
  // P8 R17: the chapter's own footage searches first, rotating so its shots start on different ones
  const foot = members.map((b) => b.footage).find((a) => Array.isArray(a) && a.length) || [];
  const rot = foot.length ? [...foot.slice(shot.k % foot.length), ...foot.slice(0, shot.k % foot.length)] : [];
  const qs = [
    ...rot,
    title ? [cleanQ(title), niche].filter(Boolean).join(' ') : [kw.slice(0, 2).join(' '), niche].filter(Boolean).join(' '),
    kw.slice(0, 2).join(' '),
    title ? cleanQ(title) : kw.slice(0, 1).join(' '),
    niche,
  ].map((q) => q.trim().slice(0, 60)).filter(Boolean);
  return [...new Set(qs)];
}

// One video clip per shot, no repeats across the episode (the shared
// excludeUrls set — the hero hook clip's url rides it too). A shot whose
// member already carries a clip (the hero hook) keeps it. Every beat of the
// shot gets the clip as b.broll. A shot no query could fill keeps its photo
// fallback (the render pans it; no photo = the family gradient — never black).
// fetchBroll is injected (explainer/broll-fetch.mjs fetchBestBroll in the
// lane) so this stays testable; any throw is a miss, never a crash.
export async function assignShotClips({ shots, beats, fetchBroll, used = new Set(), outPathFor, relOf, queriesFor, log = () => {} }) {
  let withVideo = 0;
  for (const shot of shots) {
    const members = shot.beats.map((x) => beats[x]).filter(Boolean);
    const own = members.find((b) => b.broll || b.video);
    if (own) {
      const f = own.broll || own.video;
      for (const m of members) if (!m.broll && !m.video) m.broll = f;
      withVideo++;
      continue;
    }
    let r = null;
    for (const q of queriesFor(shot, members)) {
      try {
        r = await fetchBroll({ query: q, outPath: outPathFor(shot), minDurationSec: Math.max(Math.ceil((Number(shot.ms) || 0) / 1000), 6), excludeUrls: used });
      } catch (e) {
        log(`shot ${shot.k}: fetch error (${String(e && e.message).slice(0, 60)})`);
        r = null;
      }
      if (r) { log(`shot ${shot.k}: clip "${q}" (${r.provider || 'stock'})`); break; }
    }
    if (!r) { log(`shot ${shot.k}: no clip — photo/gradient fallback`); continue; }
    if (r.url) used.add(r.url);
    const rel = relOf(r.file);
    for (const m of members) m.broll = rel;
    withVideo++;
  }
  return { withVideo, total: shots.length };
}

// A broll template promises footage behind the whole runtime: under half the
// shots carrying video is a degraded episode — the caller WARNS loudly (log +
// owner alert) and still ships (photo/gradient fallbacks cover the rest).
export function storybookBrollGate(totalShots, shotsWithVideo) {
  const total = Number(totalShots) || 0;
  const withVideo = Number(shotsWithVideo) || 0;
  if (total < 1 || withVideo * 2 >= total) return { ok: true, total, withVideo };
  return {
    ok: false,
    total,
    withVideo,
    reason: `only ${withVideo}/${total} shots carry a background video clip (<50%) on a broll template — the rest fall back to photo pans/gradients; check PEXELS/PIXABAY keys and quota`,
  };
}

// The episode SRT: each beat's edge_batch words [{w,s,d}] shifted onto the
// episode timeline (beat.startMs), through the SAME cuesFromWords/toSrt the
// legacy lane feeds — parseSrt (tiktok-clips) reads it back untouched.
export function srtFromBeats(beats, durs) {
  const durByI = new Map((durs || []).map((d) => [d.i, d]));
  const cues = [];
  for (const b of beats) {
    const d = durByI.get(b.i);
    if (!d || !Array.isArray(d.words) || !d.words.length) continue;
    cues.push(...cuesFromWords(d.words, b.startMs / 1000));
  }
  return toSrt(cues);
}
