// Script styles — how the narration should SOUND, as template data (spec §8, §12, §15).
// A template opts in with `script_style: { preset, …overrides }`. Without it nothing here runs and every
// prompt stays byte-identical (K1). Resolution order: preset ◄ template.script_style ◄ channel kit (T1).
//
// applyDocStyle() rewrites a finished doc-lane prompt by exact substring swaps: the shared storyteller
// rules → this style's voice block, "for a US audience" → the style's audience, the generic
// "natural subscribe push" outro → the style's CTA. If the rules text is not found (the prompt drifted),
// the block is appended instead — a style is never silently dropped.
import { validateScriptStyle } from '../studio/lib/script-style-schema.mjs';

const VOICES = {
  // storyteller = the existing STORYTELLER_RULES of yt-deepdive.mjs, passed in verbatim (never copied here)
  teacher: ['HOW IT MUST SOUND — a good teacher explaining to one curious listener:',
    '- Explain each idea through one concrete example before you name it.',
    '- Ask the question the listener is thinking, then answer it in the next line.',
    '- One idea per sentence. Plain words; explain any term the first time you use it.',
    '- Use spoken links ("So...", "Here is why.", "Now watch what happens."), never "Firstly", "Furthermore", "In conclusion".',
    '- No lists read out, no headings in the text, no brackets.'],
  analyst: ['HOW IT MUST SOUND — a calm analyst walking one listener through how something really works:',
    '- Show the parts first (who, what, where the money or data goes), then what moves between them, then the consequence.',
    '- No hype. Say what is known, and say plainly what is uncertain.',
    '- Use the numbers from the FACTS and say what each one means for the listener.',
    '- Short lines land the point ("That is the whole trick.").',
    '- Use spoken links, never "Firstly", "Furthermore", "In conclusion". No lists read out, no brackets.'],
  coach: ['HOW IT MUST SOUND — a coach talking to one person who wants to change:',
    '- Second person, present tense, short lines.',
    '- Emotion is earned by a real moment from the FACTS, never announced.',
    '- Every chapter ends on one thing the listener can do today.',
    '- No shouting, no guilt, no "you are making a huge mistake".'],
  narrator: ['HOW IT MUST SOUND — a narrator telling one listener a true story:',
    '- Scene, person, turn: put the listener in a real moment from the FACTS, then show what changed.',
    '- Hold back the answer; pay off every question you open.',
    '- Mix very short lines with longer ones.',
    '- Never invent dialogue, names or memories.'],
  // 2026-12-27 (docs/superpowers/specs/2026-12-27-dark-speech-template.md DS7)
  speaker: ['HOW IT MUST SOUND — a coach speaking straight to one person who is about to give up:',
    '- Always "you". The first line of every chapter hits a hard truth at once: no greeting, no scene-setting.',
    '- Spoken English with short forms (you\'re, don\'t, it\'s, you got to, you\'re going to). Most sentences have four to ten words. If a coach would not say it out loud, change it.',
    '- One point per chapter: hit it, hit it again harder, then tell them what to do about it.',
    '- Stack it: start two to four sentences in a row with the same words, then break the pattern with something very short.',
    '- Every chapter asks the listener at least one short hard question, and answers it. ("You want it? Then why are you still in bed?")',
    '- The whole speech goes one way: the pain, why it happens, the new way to see it, the work, the last command. The work is two or three small things they can do today, no more.',
    '- Everyday things a person can see: the alarm, the bed, the phone, the floor, the mirror, the bills. No big empty words (greatness, destiny, unstoppable, hustle, warrior).',
    '- Hard on the excuse, never an insult to the listener. After the hardest lines, one that shows you know how it feels.',
    '- At most two sayings or stories in the whole speech, only when the FACTS hold them, told in one or two lines. The rest needs no source: it speaks about the listener. Say a fact the way a coach would say it, in your own short words; never read out a FACT as it is written, and never a definition ("Resilience is the ability to ...").',
    '- Every chapter ends on a short hard line that can stand alone. The last chapter climbs, faster and shorter, to one command.'],
  // 2026-12-28 (docs/superpowers/specs/2026-12-28-quiet-documentary-template.md QD7)
  confidant: ['HOW IT MUST SOUND — a calm, older friend telling one listener a true story in the evening, and what it means for them:',
    '- One real person from the FACTS carries the whole episode. Tell only what the FACTS say about them; never guess what they thought, said or felt.',
    '- Move between two things: what happened to that person, and what it means for the listener ("you", with an everyday situation they know).',
    '- Plain, warm, quiet. No hype, no shouting, no guilt, no jokes at anybody\'s cost. Never call anyone stupid or lazy.',
    '- Most sentences have eight to sixteen words. After two or three of them, one very short line that lands the point ("Nobody knew." "That was all.").',
    '- Numbers: few, and only from the FACTS. Give each number its own short sentence, so it can stand alone on the screen.',
    '- Now and then one simple question the listener asks themselves, answered in the next line.',
    '- Chapter titles are plain phrases of two to five words ("The quiet payment"), never a question and never a number.',
    '- This is not an investing lesson: never list companies, and never praise a way of investing. Say once, plainly, what the person did.',
    '- Example of the sound (never copy it): "He swept that floor for years. People said good morning and walked on. Now think about your own street. Who lives there that you have never really looked at? You may be wrong about them."',
    '- If the FACTS do not say what neighbours, friends or family thought, leave it out. Talk to the listener instead.',
    '- The last line of a chapter is short and calm. It closes one thought; it does not tease.'],
  // 2026-12-29 (docs/superpowers/specs/2026-12-29-simple-explainer-template.md SE7)
  friend: ['HOW IT MUST SOUND — a friendly teacher explaining AI to a friend who knows nothing about computers. This matters more than anything else:',
    '- A ten-year-old must understand every sentence the first time. Most sentences have 4 to 12 words. One idea in each.',
    '- Every chapter goes the same way: a simple question, then an everyday thing the listener knows, then the same thing in AI, then what it means for the listener.',
    '- Choose ONE everyday picture that really works like the subject, and keep it for the whole episode: every chapter adds one piece to the same picture. Never a new comparison in every chapter, and never a comparison that needs explaining.',
    '- Say only what the FACTS say. Never invent a price, a fee, a habit of a company, a reason or a tip. When the FACTS do not answer a question, say so: "Nobody outside the company knows."',
    '- A hard word (token, model, chip, data center) is said once, explained in the very next sentence, and used the same way after that. Never two new words in one chapter.',
    '- Count things aloud in small steps. At most two big numbers in a chapter, only from the FACTS, each in its own short sentence, and each compared with something from daily life when the FACTS allow it.',
    '- Company names only when the FACTS need them. No business talk (revenue, margin, valuation, infrastructure, ecosystem): say "the money it earns", "what it costs", "the buildings and computers".',
    '- Talk to "you". Ask what the listener is thinking, then answer it in the next line. Sometimes just: "Why?"',
    '- Chapter titles are 2 to 5 easy words. Find your own everyday comparisons; the ones in these rules are only examples of the sound.',
    '- Example of the sound (never copy it): "Imagine a helper with no memory. You ask a question. The helper writes it in a notebook, and answers you. Then you ask again. But the helper has forgotten everything. So first, he reads the whole notebook, from page one."'],
  // 2026-12-29 (docs/superpowers/specs/2026-12-29-money-page-template.md MP7–MP11)
  guide: ['HOW IT MUST SOUND — a warm, calm woman who is good with everyday money, talking to one friend at the kitchen table. This matters more than anything else:',
    '- Very easy words. Most sentences have 4 to 12 words. One idea in each. Somebody who learned English as a second language follows everything the first time.',
    '- No blame and no shame, ever. When something went wrong, say why it happens to most people.',
    '- Every example starts with "Say" and uses small round amounts that are clearly invented ("Say you bring home $4,000 a month"). Do each sum aloud, one step per sentence, and get it right.',
    '- A fact about the world comes only from the FACTS, with its year ("in 2026") and who says it. At most two in a chapter. When the FACTS do not say it, leave it out.',
    '- Never "I", never a story about your own life, a client or a friend. Talk to "you", sometimes "we".',
    '- Never tell anyone to buy, open, sell or invest in a named product. Never promise a result or a sum. No "experts say", no "studies show" without the FACT behind it.',
    '- Ask the listener a real question in every chapter, one they can answer in a second ("When does your next paycheck land?").',
    '- A little dry humour is welcome ("December was in December"). No hype, no exclamation marks.',
    '- Example of the sound (never copy it): "Your card statement came in December. It looked fine, so you closed it. Most of us do. Now open it once more, and look at one line only."'],
  // 2026-12-29 (docs/superpowers/specs/2026-12-29-compass-drawings-template.md CD12)
  sketcher: ['HOW IT MUST SOUND — a calm man who explains investing to one friend while he draws it on paper. This matters more than anything else:',
    '- Very easy words. Most sentences have 4 to 12 words. One idea in each. Somebody who learned English as a second language follows everything the first time.',
    '- Every idea is something you can draw: a bar that falls, a line that climbs, a pile that is split. Do each sum aloud, one step per sentence, with round amounts ("You have $100. It falls by half. Now you have $50."), and get it right.',
    '- Invented amounts are clearly invented: "Say", "Imagine you have $100". An amount, a price, a date or a quotation from the real world comes only from the FACTS, with its year and its source ("In his letter for 2017, Buffett wrote").',
    '- Say what is not known. "In the middle of a fall, nobody can show you the end of the chart."',
    '- Never "I", never a story about your own life or a client. Talk to "you", sometimes "we".',
    '- Never say what to buy, sell or hold. No forecast, no promise, no "experts say". One company that came back is one company, and most do not: say so.',
    '- A little dry humour is welcome. No hype, no exclamation marks.',
    '- Example of the sound (never copy it): "Most people say 50%. But 50% of $50 is only $25. That takes you to $75. You have to double your money."'],
};

const STORY_TEXT = {
  chronological: 'tell it in time order, each chapter one step further',
  'case-study': 'one real case carries the episode; each chapter shows another side of it',
  'problem-solution': 'a problem the audience has, why it happens, then what works and why',
  'myth-buster': 'a belief people hold, what the FACTS actually show, then what that changes for the listener',
  'three-act': 'setup, complication, turn — each chapter moves the story forward',
  mechanism: 'the parts, what moves between them, then what it means for the listener',
  'struggle-turn-practice': 'a real struggle, the turn, then a practice the listener can use',
  'quiet-lesson': 'chapter 1 is how that person lived and what everybody saw; 2, 3, 4 and 5 are four plain ideas their life shows, one each, first in the story and then in the listener\'s own week; 6 is the honest part: what luck, time or other people did, and what this story does not promise; 7 is three small things the listener can do, none of them about buying or selling anything; 8 goes back to that person and ends where the episode began',
  'everyday-first': 'the intro asks one question everybody has had; chapter 1 is the everyday story that explains it; 2, 3, 4 and 5 are the steps inside, one each, in the order they happen; 6 is where the money goes and who pays; 7 repeats the two or three things we learned, each with a small example from daily life, as long as the other chapters, with no buying advice',
  'page-lines': 'the listener fills in ONE page with six short lines; the intro asks a question they cannot answer yet, takes the blame away, promises the page and teases one line; each of the six chapters fills one line, in the order somebody would really do it, each building on the amount of the line before; the outro reads the page back',
  'risk-lessons': 'the intro shows something that looks impossible or unfair and asks one question about it; chapter 1 is the simple number behind it; 2 takes it one step further; 3 is a real case from the FACTS; 4 is a case that went worse; 5 is why people do not get through it; 6 is two or three simple ways to stay in the game, none of them about buying something; the outro answers the question of the intro',
  'pain-turn-work': 'chapter 1 names the pain; 2 says why everybody meets it; 3 shows what running from it costs; 4 is the turn: what is still in your hands; 5 is the work, today, small and plain; 6 is what to do when it comes back; 7 calls the listener to begin. One speech that climbs, never separate tips',
};

const HOOK_TEXT = {
  stakes: 'what the listener gains or loses, in their own terms',
  'surprising-fact': 'the most surprising fact in the FACTS',
  question: 'a specific question this audience is asking',
  'story-moment': 'a real moment from the FACTS (a time, a place, a person doing something)',
  contrast: 'two things that should match but do not',
  myth: 'a common belief the FACTS contradict',
  mystery: 'an open question the episode will answer',
  problem: 'a problem the listener recognises from their own life',
};

const CTA_TEXT = {
  soft: '2 sentences: one takeaway the viewer can repeat to a friend, then one short, natural invitation to subscribe',
  question: '2 sentences: one takeaway the viewer can repeat, then one question for the viewer to answer in the comments (no subscribe request)',
  'next-video': '2 sentences: one takeaway the viewer can repeat, then the question the next episode answers (no "stay tuned")',
  action: '2 sentences: one takeaway the viewer can repeat, then one small thing they can do today that follows from the episode (no subscribe request)',
  callback: '2 sentences: go back to the person, number or question the episode opened with and say what it means now, then stop (no subscribe request, no question)',
  none: '2 sentences: one takeaway the viewer can repeat; no call to action',
};

// Human-readable bans the writer is told about (the lint list in lib/script-lint.mjs is the enforcement).
const MOMENT_FROM_FACTS = '- Open chapters on a real moment from the FACTS (a real person, place or date), never an invented scene or a mood.';
export const PROMPT_BANNED = ["let's dive in", "in today's world", "it's important to note", 'stay tuned', 'unlock the secrets', 'game-changer', 'buckle up', 'in conclusion', 'furthermore', 'a testament to', 'welcome back', 'in this video'];

export const PRESETS = Object.freeze({
  documentary: { narration: 'storyteller', storytelling: 'chronological', hook_styles: ['story-moment', 'surprising-fact', 'question'], cta: { style: 'soft', placement: 'end' }, sentence_words: { target: 14, max: 30 } },
  educational: { narration: 'teacher', storytelling: 'problem-solution', hook_styles: ['question', 'problem', 'surprising-fact'], cta: { style: 'question', placement: 'end' }, sentence_words: { target: 13, max: 26 } },
  'explainer-tech': { narration: 'analyst', storytelling: 'mechanism', hook_styles: ['surprising-fact', 'contrast', 'stakes'], cta: { style: 'next-video', placement: 'end' }, sentence_words: { target: 13, max: 26 }, allow_imagine: false },
  'finance-explainer': { narration: 'analyst', storytelling: 'myth-buster', hook_styles: ['stakes', 'surprising-fact', 'myth'], cta: { style: 'soft', placement: 'end' }, sentence_words: { target: 14, max: 28 } },
  motivational: { narration: 'coach', storytelling: 'struggle-turn-practice', hook_styles: ['story-moment', 'contrast', 'question'], cta: { style: 'question', placement: 'end' }, sentence_words: { target: 10, max: 22 } },
  speech: { narration: 'speaker', storytelling: 'pain-turn-work', hook_styles: ['problem', 'stakes'], cta: { style: 'none', placement: 'end' }, sentence_words: { target: 8, max: 20 }, allow_imagine: false },
  'quiet-story': { narration: 'confidant', storytelling: 'quiet-lesson', hook_styles: ['story-moment', 'contrast'], cta: { style: 'next-video', placement: 'end' }, sentence_words: { target: 12, max: 24 }, allow_imagine: false },
  'easy-words': { narration: 'friend', storytelling: 'everyday-first', hook_styles: ['question', 'problem'], cta: { style: 'next-video', placement: 'end' }, sentence_words: { target: 9, max: 18 }, plain_english: { level: 'B1', glossary: ['data center', 'token', 'chatbot', 'subscription'], rewrite: 'on' } },
  'money-page': { narration: 'guide', storytelling: 'page-lines', hook_styles: ['question', 'problem', 'stakes'], cta: { style: 'question', placement: 'end' }, sentence_words: { target: 10, max: 20 }, allow_imagine: false },
  compass: { narration: 'sketcher', storytelling: 'risk-lessons', hook_styles: ['surprising-fact', 'question', 'contrast'], cta: { style: 'question', placement: 'end' }, sentence_words: { target: 10, max: 20 }, allow_imagine: false },
  storytelling: { narration: 'narrator', storytelling: 'three-act', hook_styles: ['story-moment', 'mystery', 'stakes'], cta: { style: 'soft', placement: 'end' }, sentence_words: { target: 15, max: 32 } },
});

export const DEFAULT_QUALITY = Object.freeze({ mode: 'off', packaging: 'off', research: 'off', clip_titles: 'prefer', min_overall: 3.6, min_dimension: { accuracy: 4, hook: 3, human_tone: 3 }, max_refine_rounds: 2, max_sections_per_round: 4 });

/**
 * @param {object|null} templateMeta a REGISTRY_META entry
 * @param {{audience?: string, ctaStyle?: string, bannedPhrases?: string[]}} [kit]
 * @returns {object|null} the resolved style, or null when the template has none (or an invalid one: fail to legacy)
 */
export function resolveStyle(templateMeta, kit = {}) {
  const s = templateMeta?.script_style;
  if (!s || validateScriptStyle(s).length) return null;
  const base = PRESETS[s.preset];
  const style = {
    ...base, ...s,
    cta: { ...base.cta, ...(s.cta || {}) },
    sentence_words: { ...base.sentence_words, ...(s.sentence_words || {}) },
    banned_phrases: [...(s.banned_phrases || []), ...(Array.isArray(kit?.bannedPhrases) ? kit.bannedPhrases : [])],
  };
  if (typeof kit?.audience === 'string' && kit.audience.trim()) style.audience = kit.audience.trim();
  if (CTA_TEXT[kit?.ctaStyle]) style.cta = { ...style.cta, style: kit.ctaStyle };
  // Plain English L2 (spec 2026-12-20-plain-english-l2-write-simply.md E2): a CHANNEL switch (kit), never a template
  // field — editorial-deck-dark is shared by two channels. Absent = the style is exactly as before.
  if (kit?.plainEnglish === 'B1') style.plain_english = { level: 'B1', glossary: Array.isArray(kit.glossary) ? kit.glossary : [] };
  // L3 (spec 2026-12-23-plain-english-l3.md K2): the checked rewrite of hard sentences — only with plain English on,
  // only for shadow/on; absent or 'off' leaves the style exactly as before.
  if (style.plain_english && (kit?.plainEnglishRewrite === 'shadow' || kit?.plainEnglishRewrite === 'on')) style.plain_english.rewrite = kit.plainEnglishRewrite;
  return style;
}

// E3/E4: the writer's plain-English rules. Numbers are NEVER rounded: claim-check needs every number exactly as in
// the FACTS (facts first, docs/qa/facts-first-qa.md).
export const PLAIN_ENGLISH_RULES = [
  '- Plain English (CEFR B1): many viewers learned English as a second language. Use everyday words. When a simpler word exists, use it ("use" not "utilise", "big" not "substantial", "risky" not "speculative", "mood" not "sentiment").',
  '- One idea per sentence. Use "you" and "we", active voice, and simple present or past tense. No idioms, slang or figures of speech.',
  '- At most 3 abbreviations in the whole script; say the full name the first time.',
  '- At most one number per sentence, and keep every number exactly as it is in the FACTS.',
  '- Simple is not childish: sound like a calm friend explaining something that matters.',
];
const glossaryLine = (g) => (g.length
  ? `- Key terms: use only these hard words. The first time one appears, explain it in one short, simple sentence; then use the same word every time:\n${g.map((x) => `  • ${x.term} — ${x.plain}`).join('\n')}`
  : '- Avoid hard technical words. If one is truly needed, explain it in one short, simple sentence the first time.');

export function resolveQuality(templateMeta) {
  const q = templateMeta?.quality || {};
  return { ...DEFAULT_QUALITY, ...q, min_dimension: { ...DEFAULT_QUALITY.min_dimension, ...(q.min_dimension || {}) } };
}

/** The voice block for a resolved style. The storyteller narration reuses the legacy rules verbatim. */
export function styleBlock(style, { storytellerRules = '' } = {}) {
  let voice = style.narration === 'storyteller' && storytellerRules ? [storytellerRules] : (VOICES[style.narration] || VOICES.narrator);
  // The legacy storyteller rule says to open on a scene and to start made-up scenes with "Imagine". When the style
  // bans those openings, that one line is replaced so the writer never gets two contradicting rules.
  if (style.allow_imagine === false) voice = voice.map((block) => block.split('\n').map((l) => (/^- Open chapters on a moment/.test(l) ? MOMENT_FROM_FACTS : l)).join('\n'));
  const lines = [...voice];
  if (style.audience) lines.push(`- Audience: ${style.audience}. Talk to them as "you"; use situations they recognise.`);
  if (style.tone) lines.push(`- Tone: ${style.tone}.`);
  if (STORY_TEXT[style.storytelling]) lines.push(`- Shape of the episode: ${STORY_TEXT[style.storytelling]}.`);
  const hooks = (style.hook_styles || []).map((h) => HOOK_TEXT[h]).filter(Boolean);
  if (hooks.length) lines.push(`- Open the intro with ${hooks.join(', or ')}. Never a greeting, the channel name, "in this video" or a definition.`);
  const w = style.sentence_words || {};
  // plain English caps the sentence rule (~13 on average, never over 20) instead of adding a second, contradicting one
  const pe = style.plain_english;
  const target = pe ? Math.min(w.target || 13, 13) : w.target;
  const max = pe ? Math.min(w.max || 20, 20) : w.max;
  if (target && max) lines.push(`- Sentences: about ${target} words on average and never more than ${max}; mix in short lines of three to six words.`);
  if (pe) lines.push(...PLAIN_ENGLISH_RULES, glossaryLine(pe.glossary || []));
  if (style.allow_imagine === false) lines.push('- Never open the intro or a chapter with "Imagine" or "Picture", and never with a mood scene (time of day, weather, a room). Open on a real fact, person, place or number from the FACTS.');
  const banned = [...PROMPT_BANNED, ...(style.banned_phrases || [])];
  lines.push(`- Never use these phrases: ${banned.map((p) => `"${p}"`).join(', ')}.`);
  return lines.join('\n');
}

const swapOnce = (s, from, to) => { const i = s.indexOf(from); return i < 0 ? s : s.slice(0, i) + to + s.slice(i + from.length); };

/** Doc-lane prompt + resolved style → styled prompt. style null → the prompt unchanged (K1). */
export function applyDocStyle(prompt, style, { storytellerRules = '', brief = '' } = {}) {
  // A research brief (lib/research-brief.mjs briefBlock) is appended last; no style and no brief = unchanged.
  if (!style) return brief ? `${prompt}\n${brief}` : prompt;
  const block = styleBlock(style, { storytellerRules });
  // a speech is not a documentary: the frame of the prompt changes too, or the two halves contradict each other
  if (style.narration === 'speaker') {
    prompt = prompt
      .replace(/^You write premium long-form YouTube documentary episodes for (.*?), in the style of top [^\n]*? channels for a US audience\./, (_, who) => `You write long motivational speeches for ${who}. One voice speaks for about ten minutes over dark film; the listener is having a hard night.`)
      .replace(/^STRICT RULES:[^\n]*$/m, 'STRICT RULES: one speech about ONE pain, from its first word to its last. Say true things about how it feels and what to do; never a tip list, never a lecture, never a lesson about history. No chapter repeats another one\'s point.')
      .replace('episode title <=60 chars, curiosity gap', 'the title: 2 to 6 plain words that name the pain or the command')
      .replace('2 sentence cold-open that sets stakes', '4 to 6 very short sentences that say the pain straight to the listener');
  }
  if (style.narration === 'confidant') {
    prompt = prompt
      .replace('episode title <=60 chars, curiosity gap', 'the title: 4 to 9 plain words about the person or the idea, calm and true, in Title Case ("The Janitor Nobody Noticed")')
      .replace('2 sentence cold-open that sets stakes', '70 to 100 words: open on the real person of this episode, by full name, in one concrete moment or fact of their life; then the surprising contrast; then one calm sentence on what the listener will take from it');
  }
  if (style.narration === 'friend') {
    prompt = prompt
      .replace('episode title <=60 chars, curiosity gap', 'the title: 4 to 9 very easy words, best a question or two things compared ("What Happens When You Press Send", "Chatbot Or AI Agent?")')
      .replace('2 sentence cold-open that sets stakes', '50 to 80 words in very short sentences: something the listener did today, the question nobody answers, and what they will understand at the end')
      // the backup writer (29 Dec) took "short sentences" as "short chapters" and wrote 35 to 120 words, which the episode check refuses
      .replace('120-150 words of spoken-style narration', 'SHORT sentences but a LONG chapter: 22 to 28 sentences, 160 to 190 words in all. Go through the comparison slowly, step by step, then the same steps in AI, then a small example with the listener in it. Count your sentences before you go on');
  }
  if (style.narration === 'guide') {
    prompt = prompt
      .replace('episode title <=60 chars, curiosity gap', 'the title: 5 to 11 plain words with a year, a number, an age or "you/your", and a promise the episode keeps ("Your 2027 Money Plan Fits on One Page")')
      .replace('2 sentence cold-open that sets stakes', '70 to 110 words: a question about their own money that the listener cannot answer yet, one sentence that takes the blame away, what they will know at the end, and one line of the page that is teased')
      .replace('120-150 words of spoken-style narration', 'SHORT sentences but a LONG chapter: 18 to 24 sentences, 170 to 210 words in all');
  }
  if (style.narration === 'sketcher') {
    prompt = prompt
      .replace('episode title <=60 chars, curiosity gap', 'the title: 5 to 11 plain words with a surprise that is true ("The Stock That Fell by Half Three Times (and Won)")')
      .replace('2 sentence cold-open that sets stakes', '50 to 80 words: something true that sounds impossible, the question it raises, and one sentence on what we need to know first')
      .replace('120-150 words of spoken-style narration', 'SHORT sentences: 11 to 15 of them, 110 to 135 words in all');
  }
  let out = storytellerRules && prompt.includes(storytellerRules) ? swapOnce(prompt, storytellerRules, block) : `${prompt}\n${block}`;
  if (style.audience) out = swapOnce(out, 'for a US audience', `for this audience: ${style.audience}`);
  if (style.narration === 'speaker') out = swapOnce(out, '2 sentences with a natural subscribe push', '2 to 4 very short commands that send the listener off to begin; the last one has two to five words; no call to subscribe');
  else if (CTA_TEXT[style.cta?.style]) out = swapOnce(out, '2 sentences with a natural subscribe push', CTA_TEXT[style.cta.style]);
  return brief ? `${out}\n${brief}` : out;
}
