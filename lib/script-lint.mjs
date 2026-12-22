// Deterministic script lint — no LLM, no network, pure.
// Spec: docs/superpowers/specs/2026-12-16-script-intelligence-design.md §9.1 (L1/L2).
// QA:   docs/qa/script-intelligence-qa.md
//
// Input is a normalised script: { sections: [{ id, role, text }] } where role is
// hook | intro | chapter | outro | point | closing. Use sectionsFromDoc / sectionsFromShort
// to build it from the two lanes' saved shapes. Output: { version, issues[], stats }.
// Each issue: { code, severity: 'block'|'note', section, excerpt }.
// [F#] fact markers are stripped before every check except unsupported_authority.
import { sentences } from './fact-pack.mjs';
import { stripMarkers } from './claim-check.mjs';

export const LINT_VERSION = '0.2.0'; // 0.2.0 (2026-12-22): narrated structure words ("the payoff", "the tension builds")

// Stock phrases that mark text as machine-written or as a generic YouTube script. Blocked.
export const AI_PHRASES = [
  String.raw`\bdelv(?:e|es|ed|ing)\b`,
  String.raw`\btapestr(?:y|ies)\b`,
  String.raw`\bin today's (?:fast-paced|digital|modern|ever-changing|busy) world\b`,
  String.raw`\bever-(?:evolving|changing) (?:world|landscape)\b`,
  String.raw`\blet's dive (?:in|into|deeper)\b`,
  String.raw`\bdive deep(?:er)? into\b`,
  String.raw`\bbuckle up\b`,
  String.raw`\bgame[- ]changer\b`,
  String.raw`\bunlock(?:s|ing|ed)? (?:the |a |another |your )?(?:secrets?|power|potential|layer|door)\b`,
  String.raw`\bit's (?:important|worth|crucial|essential) to (?:note|remember|mention|understand)\b`,
  String.raw`\bit is (?:important|worth|crucial|essential) to (?:note|remember|mention|understand)\b`,
  String.raw`\bin conclusion\b`,
  String.raw`\bin summary\b`,
  String.raw`\bto sum (?:it )?up\b`,
  String.raw`\bfurthermore\b`,
  String.raw`\bmoreover\b`,
  String.raw`\badditionally,`,
  String.raw`\ba testament to\b`,
  String.raw`\bnavigat(?:e|es|ing) the (?:complexities|complex|landscape|maze|world)\b`,
  String.raw`\bwithout further ado\b`,
  String.raw`\bwelcome back\b`,
  String.raw`\bin (?:this|today's) (?:video|episode)\b`,
  String.raw`\bsmash (?:that|the) like\b`,
  String.raw`\bstay tuned\b`,
  String.raw`\bembark(?:s|ing)? on (?:a|this|the|your) journey\b`,
  String.raw`\bin the realm of\b`,
  String.raw`\bharness(?:es|ing)? the power\b`,
  String.raw`\bsupercharg(?:e|es|ed|ing)\b`,
  String.raw`\bparadigm shift\b`,
  String.raw`\bplays? a (?:crucial|pivotal|vital|key) role\b`,
  String.raw`\bmultifaceted\b`,
  String.raw`\bsymphony of\b`,
  String.raw`\bbeacon of\b`,
  String.raw`\bwhispers? of\b`,
  String.raw`\bmind-blowing\b`,
  String.raw`\byou won't believe\b`,
  String.raw`\bwhat if i told you\b`,
  String.raw`\blittle did (?:he|she|they|we|i) know\b`,
  String.raw`\bunleash(?:es|ed|ing)?\b`,
  String.raw`\belevate (?:your|the)\b`,
  String.raw`\bseamless(?:ly)?\b`,
  String.raw`\bcutting-edge\b`,
  String.raw`\brevolutioniz(?:e|es|ed|ing)\b`,
  String.raw`\bholy grail\b`,
  String.raw`\bsecret sauce\b`,
  // the script narrating its own structure (editorial-deck 1.3.0 bans it in the prompt; still in 3 of 10 scripts on
  // 2026-12-22). One pattern so "The payoff:" counts once; a loan's "payoff period/amount/…" is left alone.
  String.raw`\b(?:(?:here's )?the payoff\b(?!\s+(?:period|amount|date|schedule|balance|quote|letter|figure|term)s?\b)|payoff\s*:)`,
  String.raw`\bthe tension builds\b`,
];

// Softer tics: fine once, tiring when they pile up. Notes for the critic.
export const AI_TICS = [
  String.raw`\b(?:but )?here's the (?:thing|kicker|twist|catch)\b`,
  String.raw`\bat the end of the day\b`,
  String.raw`\bthe truth is\b`,
  String.raw`\bmake no mistake\b`,
  String.raw`\blet that sink in\b`,
  String.raw`\bthink about (?:it|that) for a (?:second|moment)\b`,
  String.raw`\bin a world where\b`,
  String.raw`\bbustling\b`,
  String.raw`\bhums? with\b`,
  String.raw`\bmastery\b`,
  String.raw`\bpivotal\b`,
  String.raw`\bunderscor(?:e|es|ed|ing)\b`,
  String.raw`\bshowcas(?:e|es|ed|ing)\b`,
  String.raw`\bfoster(?:s|ed|ing)?\b`,
  String.raw`\bvibrant\b`,
  String.raw`\bintricate\b`,
];

const STOP = new Set(('a an the and or but if then so of to in on at by for with from as is are was were be been being it its this that these those '
  + 'you your yours we our us they them their he she his her i me my not no do does did have has had will would can could should may might '
  + 'there here what which who whom when where why how than too very just also only into over under about up down out more most such').split(/\s+/));

const CTA_RE = /\b(?:subscribe|hit the bell|turn on notifications|like (?:this|the) video|smash (?:that|the) like|follow (?:us|for|me)|comment below|let (?:me|us) know in the comments|share this|drop a comment)\b/i;
const AUTH_RE = /\b(?:experts? (?:say|agree|warn|believe)|studies (?:show|suggest|prove|have shown)|research (?:shows|proves|suggests|has shown)|scientists (?:say|agree)|according to experts)\b/i;
const MEMORY_RE = /\b(?:when i (?:was|lost|started|first|quit|got)|my (?:grandmother|grandfather|grandma|grandpa|dad|mom|father|mother|friend|wife|husband|boss) (?:told|said|used to|once)|i remember (?:when|the day))\b/i;
const FEAR_RE = /\b(?:before it's too late|you're making a (?:huge|big|massive|costly) mistake|they don't want you to know|nobody (?:is )?talk(?:s|ing) about (?:this|it)|what (?:banks|they|the rich) (?:don't|won't) tell you)\b/i;
const IMAGINE_RE = /^(?:imagine|picture|now picture|picture this)\b/i;
const MOOD_RE = /^(?:before dawn|at dawn|at midnight|late (?:at night|one night)|it was (?:a|an|the) \w+ (?:night|morning|evening|day)|the (?:room|air|office|street|city) (?:is|was|hums|smells)|in a (?:small|quiet|dusty|modest|cramped|crowded|dimly)|(?:rain|snow|fog|the sun|the wind) )|\bhums? with\b|\bglow of\b/i;
const GREET_RE = /^(?:hi|hello|hey|welcome|what's up)\b/i;
const META_RE = /^(?:in (?:this|today's) (?:video|episode)|today,? (?:we|i)\b)/i;
const DEF_RE = /^[\w'-]+(?:\s+[\w'-]+){0,4}\s+(?:is|are)\s+(?:a|an|the)\s+(?:way|type|form|kind|method|process|term|concept|strategy|practice)\s+(?:of|that|in which|to)\b/i;
const NOT_X_RES = [/\b(?:it's|this is|that's|it was) not (?:just )?[^.?!,;]{1,40}[,;—–-]\s*(?:it's|it was|but)\b/i, /\bnot just [^.?!]{1,40},? but\b/i];
const TTS_RES = [/\d+(?:\.\d+)?\s?%/g, /\$\d[\d,.]*\s?(?:k|m|b|bn|mn)\b/gi, /\b(?:e\.g|i\.e|etc|vs)\./gi, /https?:\/\/\S+|www\.\S+/g, /\p{Extended_Pictographic}/gu, /[()[\]{}]/g, /\b[A-Z]{6,}\b/g];

const norm = (t) => String(t ?? '').replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
const clean = (t) => norm(stripMarkers(t));
const wordsOf = (t) => (String(t).match(/[A-Za-z0-9][A-Za-z0-9'’-]*/g) || []);
const tokens = (t) => wordsOf(t).map((w) => w.toLowerCase().replace(/’/g, "'"));
const firstWord = (s) => (tokens(s)[0] || '');
const clip = (s, n = 90) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const compile = (list) => list.map((src) => new RegExp(src, 'gi'));
const isOpenerRole = (role) => role === 'hook' || role === 'intro' || role === 'chapter';

/** The saved doc render input (scripts.full_render_input) → lint sections. `hook` there is the title: not narrated. */
export function sectionsFromDoc(fri = {}) {
  const chapters = Array.isArray(fri.points) ? fri.points : (Array.isArray(fri.chapters) ? fri.chapters : []);
  const out = [];
  if (fri.intro) out.push({ id: 'intro', role: 'intro', text: String(fri.intro) });
  chapters.forEach((c, i) => out.push({ id: `ch${i + 1}`, role: 'chapter', text: String(c?.line ?? c?.text ?? '') }));
  const outro = fri.closing ?? fri.outro;
  if (outro) out.push({ id: 'outro', role: 'outro', text: String(outro) });
  return { sections: out };
}

/** A Shorts script ({hook, points[{title,line}], closing}) → lint sections. Point titles are on-screen, not narrated. */
export function sectionsFromShort(s = {}) {
  const out = [];
  if (s.hook) out.push({ id: 'hook', role: 'hook', text: String(s.hook) });
  (Array.isArray(s.points) ? s.points : []).forEach((p, i) => out.push({ id: `p${i + 1}`, role: 'point', text: String(p?.line ?? p ?? '') }));
  if (s.closing) out.push({ id: 'closing', role: 'closing', text: String(s.closing) });
  return { sections: out };
}

/**
 * @param {{sections: {id:string, role:string, text:string}[]}} script
 * @param {{style?: object, channelName?: string, factMarkers?: boolean}} [opts] factMarkers:false = the text has
 *   no [F#] markers (a saved script), so unsupported_authority can only be a note.
 */
export function lintScript(script, { style = {}, channelName = '', factMarkers = true } = {}) {
  const issues = [];
  const add = (code, severity, section, excerpt) => issues.push({ code, severity, section, excerpt: clip(String(excerpt)) });
  const max = Number(style?.sentence_words?.max) || 30;
  const target = Number(style?.sentence_words?.target) || 14;
  const phraseRes = compile([...AI_PHRASES, ...(style?.banned_phrases || []).map((p) => String(p).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))]);
  const ticRes = compile(AI_TICS);
  const sections = (script?.sections || []).filter((s) => s && String(s.text || '').trim());
  const first = sections[0];

  const allSentenceWords = [];
  let questions = 0;
  let ctaSentences = 0;
  let notXCount = 0;
  let notXExample = '';
  const chapterOpeners = new Map();
  const grams = new Map();
  const chapterSets = [];

  for (const sec of sections) {
    const raw = norm(sec.text);
    const text = clean(sec.text);
    const sents = sentences(text);
    const rawSents = sentences(raw);
    const words = wordsOf(text).length;

    for (const re of phraseRes) for (const m of text.matchAll(re)) add('ai_phrase', 'block', sec.id, m[0]);
    for (const re of ticRes) for (const m of text.matchAll(re)) add('ai_tic', 'note', sec.id, m[0]);
    for (const re of TTS_RES) for (const m of text.matchAll(re)) add('tts_hazard', 'note', sec.id, m[0]);
    if ((text.match(/—/g) || []).length > 3) add('tts_hazard', 'note', sec.id, '— (more than 3 dashes)');

    sents.forEach((s) => {
      const n = wordsOf(s).length;
      allSentenceWords.push(n);
      if (n > max + 10) add('long_sentence', 'block', sec.id, `${s} (${n} words)`);
      else if (n > max) add('long_sentence', 'note', sec.id, `${s} (${n} words)`);
      if (CTA_RE.test(s)) {
        ctaSentences += 1;
        if (sec === first) add('cta_count', 'block', sec.id, `CTA in the opening: ${s}`);
      }
      if (MEMORY_RE.test(s)) add('false_memory', 'block', sec.id, s);
      if (FEAR_RE.test(s)) add('fear_urgency', 'note', sec.id, s);
      if (NOT_X_RES.some((re) => re.test(s))) { notXCount += 1; notXExample ||= s; }
    });
    // Saved scripts have their [F#] markers stripped (factMarkers:false): the claim then can't be
    // judged here, so it is only a note. In the pipeline, lint runs before markers are removed.
    rawSents.forEach((s) => { if (AUTH_RE.test(s) && !/\[F\d+\]/.test(s)) add('unsupported_authority', factMarkers ? 'block' : 'note', sec.id, stripMarkers(s)); });

    const q = (text.match(/\?/g) || []).length;
    questions += q;
    if (q >= 2 && (q / Math.max(words, 1)) * 50 > 1) add('question_density', 'note', sec.id, `${q} questions in ${words} words`);

    // openings
    const lead = sents[0] || '';
    if (sec === first && (sec.role === 'hook' || sec.role === 'intro')) {
      if (GREET_RE.test(lead) || META_RE.test(lead) || DEF_RE.test(lead)) add('hook_shape', 'block', sec.id, lead);
      else if (channelName && lead.toLowerCase().includes(String(channelName).toLowerCase())) add('hook_shape', 'block', sec.id, lead);
      else if (Number(style?.hook_max_words) && wordsOf(lead).length > Number(style.hook_max_words)) add('hook_shape', 'block', sec.id, `${lead} (${wordsOf(lead).length} words)`);
    }
    if (isOpenerRole(sec.role) && IMAGINE_RE.test(lead)) add('imagine_open', style?.allow_imagine === false ? 'block' : 'note', sec.id, lead);
    if ((sec.role === 'intro' || sec.role === 'chapter') && MOOD_RE.test(lead)) add('mood_open', 'note', sec.id, lead);

    // rhythm
    for (let i = 2; i < sents.length; i += 1) {
      const w = firstWord(sents[i]);
      if (w && w === firstWord(sents[i - 1]) && w === firstWord(sents[i - 2])) { add('opener_run', 'note', sec.id, `3 sentences in a row open with "${w}"`); break; }
    }
    if (sec.role === 'chapter') {
      const w = firstWord(lead);
      if (w) chapterOpeners.set(w, (chapterOpeners.get(w) || 0) + 1);
      if (sents.length >= 6) {
        const lens = sents.map((s) => wordsOf(s).length);
        const short = lens.filter((n) => n <= 6).length / lens.length;
        const avg = lens.reduce((a, b) => a + b, 0) / lens.length;
        if (short < 0.15) add('sentence_rhythm', 'note', sec.id, `only ${Math.round(short * 100)}% short lines`);
        if (avg > target * 1.4) add('sentence_rhythm', 'note', sec.id, `average ${avg.toFixed(1)} words per sentence (target ${target})`);
      }
      chapterSets.push({ id: sec.id, set: new Set(tokens(text).filter((t) => !STOP.has(t) && t.length > 2)) });
    }

    // 5-grams for cross-section repetition
    const tk = tokens(text);
    for (let i = 0; i + 5 <= tk.length; i += 1) {
      const g = tk.slice(i, i + 5);
      if (g.filter((t) => STOP.has(t)).length >= 3) continue;
      const key = g.join(' ');
      if (!grams.has(key)) grams.set(key, new Set());
      grams.get(key).add(sec.id);
    }
  }

  if (ctaSentences > 1) add('cta_count', 'block', 'script', `${ctaSentences} call-to-action sentences`);
  if (notXCount > 2) add('not_x_but_y', 'note', 'script', `${notXCount}× e.g. "${notXExample}"`);
  for (const [w, n] of chapterOpeners) if (n >= 3) add('opener_run', 'note', 'chapters', `${n} chapters open with "${w}"`);

  let gramIssues = 0;
  for (const [g, ids] of grams) {
    if (ids.size < 2 || gramIssues >= 10) continue;
    gramIssues += 1;
    add('ngram_repeat', ids.size >= 3 ? 'block' : 'note', [...ids].join(','), g);
  }
  for (let i = 0; i < chapterSets.length; i += 1) {
    for (let j = i + 1; j < chapterSets.length; j += 1) {
      const a = chapterSets[i].set; const b = chapterSets[j].set;
      if (!a.size || !b.size) continue;
      let inter = 0; for (const t of a) if (b.has(t)) inter += 1;
      const jac = inter / (a.size + b.size - inter);
      if (jac >= 0.45) add('chapter_overlap', 'block', `${chapterSets[i].id},${chapterSets[j].id}`, `word overlap ${Math.round(jac * 100)}%`);
    }
  }

  const sorted = [...allSentenceWords].sort((a, b) => a - b);
  const total = allSentenceWords.reduce((a, b) => a + b, 0);
  const stats = {
    sections: sections.length,
    words: total,
    sentences: allSentenceWords.length,
    avg_sentence_words: allSentenceWords.length ? +(total / allSentenceWords.length).toFixed(1) : 0,
    p90_sentence_words: sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))] : 0,
    short_line_share: allSentenceWords.length ? +(allSentenceWords.filter((n) => n <= 6).length / allSentenceWords.length).toFixed(2) : 0,
    questions,
    cta_sentences: ctaSentences,
  };
  return { version: LINT_VERSION, issues, stats };
}
