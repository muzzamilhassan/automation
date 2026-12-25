// Human tone clean-up — ONE checked edit of the sentences that sound machine-written, AFTER the facts have passed.
// Spec: docs/superpowers/specs/2026-12-25-human-tone-edit.md (T1–T9). QA: docs/qa/human-tone-edit-qa.md.
//
// Writing rules in the writer's prompt were tried first (25 Dec 2026) and cost facts, so this edits finished text.
// Code finds the habits, the model sees only those sentences, code checks every reply. Test mode only: the record is
// stored, the original words are always what is published. Never throws. The habits are adapted from two MIT skills:
// github.com/blader/humanizer and github.com/Jakeschincariol/youtube-agent-skill.
import { sentences } from './fact-pack.mjs';
import { digitsOf, namesIn, checkScript } from './claim-check.mjs';
import { levelOf } from './plain-english.mjs';
import { parseJson } from './script-refine.mjs';
import { lintScript, sectionsFromDoc } from './script-lint.mjs';
import { partsOf, locate, norm, checkRewrittenSentence, applyRewrites } from './plain-english-rewrite.mjs';

export const HUMAN_TONE_VERSION = 1;
export const MAX_TONE_SENTENCES = 30;

// words after a comma that end in -ing but are not a tacked-on explanation
const NOT_A_TAIL = 'citing|saying|arguing|claiming|noting|warning|adding|telling|reporting|during|including|excluding|according|following|regarding|concerning|considering|depending|nothing|something|anything|everything|morning|evening|building|funding|spending|training|pricing|marketing|banking|housing|lending|trading|mining';
/** habit → { re, why }. `why` is what the editor is told; it must say what to do instead. */
export const HABITS = Object.freeze({
  ing_tail: { re: new RegExp(`,\\s+(?:\\w+ly\\s+)?(?!(?:${NOT_A_TAIL})\\b)[a-z]+ing\\b`), why: 'an explanation hangs on the end with "-ing". Say it as its own short sentence, or cut it' },
  you_aside: { re: /\byou(?:['’]ll| will)? (?:may|might|never|won['’]t|probably don['’]t) (?:even |not |also |never )?(?:notice|see|feel|realize|realise|know)\b|^for you,|^as an? (?:user|viewer|reader),/i, why: 'it stops to tell the listener what they may notice or never see. State the fact itself' },
  hidden: { re: /\bhidden\b/i, why: '"hidden" is overused in this script. Name the thing instead' },
  announce: { re: /^(?:but |and |so |now,? )?here(?:['’]s| is| are) (?:the |a |how |why |what |where |when )|\bas we(?:['’]ll| will) see\b|^(?:let['’]s|let us) (?:look|see|follow|trace|explore|unpack|break)\b|\bwhere (?:it|things) gets? interesting\b/i, why: 'it announces the next sentence. Just say the thing' },
  verdict: { re: /^(?:and |but )?(?:this|that) (?:is|was|changes|means) (?:the (?:real|whole|key|true)|everything|why (?:it|this|that) matters|where)\b|^the (?:result|lesson|consequence|takeaway)(?: is|:| was)/i, why: 'it is a verdict line. Give the fact, not the judgement' },
  not_just: { re: /\b(?:not|isn['’]t|wasn['’]t|aren['’]t|doesn['’]t) (?:just|merely|simply|only)\b/i, why: 'it knocks down something nobody claimed ("not just X"). Say directly what is true' },
  inflated: { re: /\b(?:serves? as|boasts?|underscores?|reshap(?:es?|ed|ing)|stands? as|showcas(?:es?|ed|ing)|testament)\b/i, why: 'an inflated verb. Use a plain one: is, has, pays, shows' },
});
/** Only these are sent for rewriting. In the 25 Dec 2026 trial, splitting an "-ing" ending changed who did what, and
 *  replacing "hidden" changed the claim; both stay in HABITS so that a reply cannot ADD one. */
export const SAFE_HABITS = ['you_aside', 'announce', 'verdict', 'not_just', 'inflated'];
/** The habits in one sentence. */
export const habitsIn = (s) => Object.keys(HABITS).filter((k) => HABITS[k].re.test(String(s ?? '').trim()));

/** T2: every sentence whose habits are all safe to rewrite, in script order. A chapter's held line is never touched. */
export function findHabits(script) {
  const out = [];
  for (const p of partsOf(script || {})) {
    const held = norm(p.keyLine); let prev = '';
    for (const loc of locate(p.text)) {
      const habits = habitsIn(loc.text);
      const safe = habits.length && habits.every((h) => SAFE_HABITS.includes(h));
      const isHeld = held && ` ${norm(loc.text)} `.includes(` ${held} `);
      if (safe && !isHeld) out.push({ at: p.at, ...loc, habits, prev });
      prev = loc.text;
    }
  }
  return out;
}

const countHabits = (list) => list.reduce((n, t) => n + t.habits.length, 0);

export function buildTonePrompt(targets) {
  return [
    'You are the line editor of a YouTube documentary. One calm voice reads it aloud. The sentences below sound machine-written.',
    'Rewrite each one so a careful person would say it. Change only what is named after "fix". Often that means fewer words.',
    'Rules:',
    '- Keep every fact, number, name and quote exactly as written. Add none.',
    '- Keep the strength of the claim: words like "may", "could", "about", "not" and "never" stay if they are part of the fact.',
    '- Use the words of the sentence itself. Never bring in a claim from the sentence before it or from anywhere else.',
    '- Keep speaking to the listener: "your brokerage statement" stays "your". Drop only the empty "for you" or the aside itself.',
    '- "Not just A but B" says that both are true: keep A and B.',
    '- One or two plain sentences. It must still follow on from the sentence before it.',
    '- Do not put a new habit in place of the old one: no "-ing" explanation at the end, no "you may notice", no "here is", no "not just", no verdict.',
    '- If the sentence says nothing beyond the habit (no fact is lost without it), return "" to cut it.',
    '',
    'SENTENCES:',
    ...targets.map((t) => `[${t.id}] before it: ${t.prev || '(start of the section)'}\n  rewrite: ${t.text}\n  fix: ${t.habits.map((h) => HABITS[h].why).join('; ')}`),
    '',
    `Answer for all ${targets.length} sentences. Return ONLY a JSON object: {"sentences":{${targets.map((t) => `"${t.id}":"new sentence"`).join(',')}}}`,
  ].join('\n');
}

const NEGATION = /\b(?:not|no|never|none|nobody|nothing|without|cannot|\w+n['’]t)\b/i;
const HEDGE = /\b(?:may|might|could|can|about|around|roughly|nearly|almost|likely|probably|estimated?|estimates|expected|reportedly|suggests?|planned|plans?|if)\b/gi;
const hedges = (s) => new Set((String(s).match(HEDGE) || []).map((w) => w.toLowerCase()));
/** namesIn skips a sentence's first word ("Microsoft pays…"): there, a capitalised word no word list knows is a name. */
const namesOf = (text) => sentences(text).flatMap((s) => {
  const first = (s.match(/^["“]?([A-Z][A-Za-z&-]+)/) || [])[1];
  return [...namesIn(s), ...(first && !levelOf(first.toLowerCase()) ? [first] : [])];
});
/** The words that carry the meaning, cut to a stem so "shrunk demand" and "demands" still match. */
const LITTLE = new Set('the and but for you your that this these those with from into onto than then when while where which who whom what have has had are was were been being will would can could may might not just only also even here there their they them its our his her about because more most some such very over each every'.split(' '));
const meaning = (text) => new Set((String(text).toLowerCase().match(/[a-z]{3,}/g) || []).filter((w) => !LITTLE.has(w)).map((w) => w.replace(/(?<=[a-z]{3})s$/, '').slice(0, 5)));
const share = (part, whole) => (part.size ? [...part].filter((w) => whole.has(w)).length / part.size : 1);
/** "You may not notice X": the "may" is about noticing, so it can go. In "you may notice X" it is doubt about X, so it stays. */
const DOUBT_ABOUT_NOTICING = /\byou (?:may|might) (?:even )?(?:not|never)\b/i;
const CUTTABLE = ['you_aside', 'announce', 'verdict'];

/** T4: why this reply cannot be used, or null. `text` = the original sentence with its habits. */
export function checkToneSentence(t, reply) {
  const v = String(reply ?? '').replace(/\s+/g, ' ').trim();
  if (!v) {
    if (!t.habits.some((h) => CUTTABLE.includes(h))) return 'cut, but the habit is not a removable line';
    if (digitsOf(t.text).length || namesOf(t.text).length) return 'cut, but it holds a number or a name';
    return null;
  }
  const why = checkRewrittenSentence(t.text, v);
  if (why && !(why.startsWith('length') && v.split(' ').length >= 4 && v.length < t.text.length)) return why;
  const low = v.toLowerCase();
  const lost = namesOf(t.text).find((n) => !low.includes(n.toLowerCase()));
  if (lost) return `dropped name "${lost}"`;
  const freed = t.habits.includes('you_aside');
  if (!t.habits.includes('not_just') && !freed && NEGATION.test(t.text) !== NEGATION.test(v)) return 'a "not" was added or dropped';
  if (NEGATION.test(v) && !NEGATION.test(t.text)) return 'a "not" was added or dropped';
  const now = hedges(v); const was = hedges(t.text);
  const softer = [...was].find((h) => !now.has(h) && !(freed && DOUBT_ABOUT_NOTICING.test(t.text) && (h === 'may' || h === 'might')));
  if (softer) return `dropped "${softer}"`;
  // the trial of 25 Dec 2026: one reply swapped the sentence for a different claim, one dropped half of a "not just"
  const [a, b] = [meaning(t.text), meaning(v)];
  if (share(b, a) < 0.6) return 'it says something new';
  if (share(a, b) < (t.habits.includes('not_just') && /\bbut\b/i.test(t.text) ? 0.95 : 0.5)) return 'it leaves out part of the sentence';
  // every habit in the reply must have been there already, and at least one must be gone
  const left = sentences(v).flatMap(habitsIn);
  const added = left.find((h) => !t.habits.includes(h) && h !== 'hidden');
  if (added) return `new habit ${added}`;
  if (left.filter((h) => t.habits.includes(h)).length >= t.habits.length) return 'the habit is still there';
  return null;
}

/**
 * T1–T8. `script` is never changed. mode: only 'shadow' runs (test mode); there is no live mode yet.
 * @returns {{ status: 'off'|'skipped'|'failed'|'reverted'|'kept', edited, calls, record }} edited = the cleaned script
 *   (the original when nothing was kept); record = what full_render_input.human_tone stores (null when off).
 */
export async function editHumanTone({ script, mode = 'off', pack = null, call, log = () => {} }) {
  if (mode !== 'shadow') return { status: 'off', edited: script, calls: 0, record: null };
  let calls = 0; let found = []; let targets = []; let accepted = []; const reverted = [];
  const finish = (status, reason = null, edited = script) => {
    const kept = status === 'kept' ? accepted : [];
    const record = {
      version: HUMAN_TONE_VERSION, mode, status, reason, calls,
      habits_before: countHabits(found), habits_after: status === 'kept' ? countHabits(findHabits(edited)) : countHabits(found),
      targets: targets.length, changed: kept.length, reverted,
      changes: kept.map((a) => ({ at: a.at, habits: a.habits, before: a.text, after: a.after })),
    };
    log(`[human-tone] ${mode}: ${status}${reason ? ` (${reason})` : ''}; ${kept.length}/${targets.length} sentences, habits ${record.habits_before} → ${record.habits_after}, ${calls} call(s) — original words publish`);
    return { status, edited, calls, record };
  };
  try {
    found = findHabits(script);
    targets = found.slice().sort((a, b) => b.habits.length - a.habits.length).slice(0, MAX_TONE_SENTENCES);
    targets = found.filter((t) => targets.includes(t)).map((t, i) => ({ id: `s${i + 1}`, ...t }));
    if (!targets.length) return finish('skipped', 'no_habits');
    let raw; calls = 1;
    try { raw = await call(buildTonePrompt(targets)); } catch (e) { return finish('failed', String(e?.message || e).slice(0, 160)); }
    const got = parseJson(raw)?.sentences;
    if (!got || typeof got !== 'object') return finish('failed', 'reply_not_json');
    const cutIn = new Set();
    for (const t of targets) {
      if (typeof got[t.id] !== 'string') { reverted.push({ id: t.id, reason: 'missing' }); continue; }
      const after = got[t.id].replace(/\s+/g, ' ').trim();
      if (after === t.text) continue;
      let why = checkToneSentence(t, after);
      if (!why && !after) { if (cutIn.has(t.at)) why = 'only one cut per section'; else cutIn.add(t.at); }
      if (why) { reverted.push({ id: t.id, reason: why, before: t.text, reply: after }); continue; }
      accepted.push({ ...t, after });
    }
    if (!accepted.length) return finish('reverted', 'no_change');
    const tidy = (s) => (typeof s === 'string' ? s.replace(/ {2,}/g, ' ').trim() : s);
    const edited = applyRewrites(script, accepted);
    const parts = new Set(accepted.map((a) => a.at));
    if (parts.has('intro')) edited.intro = tidy(edited.intro);
    if (parts.has('outro')) edited.outro = tidy(edited.outro);
    if (Array.isArray(edited.chapters)) edited.chapters = edited.chapters.map((c, i) => (parts.has(`ch${i + 1}`) ? { ...c, text: tidy(c.text) } : c));
    if (countHabits(findHabits(edited)) >= countHabits(found)) return finish('reverted', 'no_gain');
    const blocks = (s) => lintScript({ sections: sectionsFromDoc({ intro: s.intro, points: (s.chapters || []).map((c) => ({ title: c.title, line: c.text })), closing: s.outro }).sections }, { factMarkers: false }).issues.filter((i) => i.severity === 'block').length;
    if (blocks(edited) > blocks(script)) return finish('reverted', 'new_stock_phrase');
    // the facts are checked again on the edited words: one more problem than before = the original stays
    if (pack && checkScript(edited, pack).problems.length > checkScript(script, pack).problems.length) return finish('reverted', 'fact_check');
    return finish('kept', null, edited);
  } catch (e) {
    accepted = [];
    return finish('failed', String(e?.message || e).slice(0, 160));
  }
}
