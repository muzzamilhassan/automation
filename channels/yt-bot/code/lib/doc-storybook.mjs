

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

// The sentence splitter — the same boundary rule make-longform plans beats with.
export function sentences(text) {
  // an initial is not the end of a sentence ("J. C. Penney", "Harry S. Truman"; 2026-12-28)
  return String(text || '').split(/(?<=[.!?])(?<!(?:^|[\s(“"])[A-Z]\.)\s+/).map((x) => x.trim()).filter(Boolean);
}

