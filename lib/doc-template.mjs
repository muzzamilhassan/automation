// P5-T2e (spec D15, Ruling 3, AC-P5-15/16) — the doc lane's template reads.
//
// yt-deepdive.mjs IS the weekly episode builder and executes top-level code,
// so the doc lane's template logic lives here as pure, importable functions:
//   - docStoryPlan / docStoryPlanLines — the assigned doc template's
//     story_structure (sections[] + chapter_min_words) parsed into the ONE
//     prompt directive line, clamped ONTO the immutable episode contract
//     (validEpisode: >=5 chapters x >=70 words — the template's plan writes
//     toward the contract and can only tighten it, never dip below the floor).
//   - foreignDocFormat / skipForeignDocFormat — the loud skip: an active
//     template whose formats exclude 'long' is NEVER rendered as a
//     documentary (one Action-required warning row + one log line, zero
//     production).
//
// Registry meta shape (studio/lib/template-registry.data.js): sections[]
// entries are strings per the D2 example ('cold_open', 'chapters:8',
// 'exhibits', 'outro'), chapter_min_words is a number. The sections
// vocabulary is template DATA — the plan line renders the entries VERBATIM,
// never a code map (no-static-maps owner directive).
import { emitWarning } from './warnings-store.mjs';

// The episode contract floors (validEpisode, yt-deepdive.mjs) — mirrored here
// as the clamp the template plan maps onto; the contract literals themselves
// are pinned byte-identical by tests/doc-template.test.mjs and never move.
export const MIN_EPISODE_CHAPTERS = 5;
export const MIN_CHAPTER_WORDS = 70;

const CHAPTERS_ENTRY = /^chapters:(\d+)$/i;

/**
 * The doc template's section plan, or null when this template declares no
 * doc plan (the lane then keeps the hardcoded shape directive — fail-safe to
 * today's episode shape; the per-template QA gate catches an underdeclared
 * block, not a silent wrong shape).
 */
export function docStoryPlan(meta) {
  const story = meta && typeof meta === 'object' ? meta.story_structure : null;
  if (!story || typeof story !== 'object' || Array.isArray(story)) return null;
  if (!Array.isArray(story.sections)) return null;
  const sections = story.sections.map((s) => String(s ?? '').trim()).filter(Boolean);
  const chaptersEntry = sections.find((s) => CHAPTERS_ENTRY.test(s));
  if (!chaptersEntry) return null; // no chapter count declared — nothing to write toward
  const declared = parseInt(chaptersEntry.match(CHAPTERS_ENTRY)[1], 10);
  const minWords = Number(story.chapter_min_words);
  const hook = docHookOf(story);
  return {
    sections,
    chapters: Math.max(MIN_EPISODE_CHAPTERS, declared),
    chapterMinWords: Math.max(MIN_CHAPTER_WORDS, Number.isFinite(minWords) && minWords > 0 ? Math.round(minWords) : MIN_CHAPTER_WORDS),
    // 2026-12-13 (owner: "the 30 second hook is not added"): a template MAY declare a timed hook
    // (story_structure.hook = { seconds }). Present ONLY when declared — default-inert, every other
    // template's plan is byte-identical.
    ...(hook ? { hook } : {}),
    // E25 (editorial-deck spec): a diagram-only template opens on what a diagram can draw.
    // Present ONLY when declared — every other template's plan is byte-identical.
    ...(story.opening === 'concrete' ? { opening: 'concrete' } : {}),
    // E44: a chapter word RANGE (longer flagship episodes) — only when declared and above the floor
    ...(Number.isFinite(Number(story.chapter_max_words)) && Math.round(Number(story.chapter_max_words)) > Math.max(MIN_CHAPTER_WORDS, Number.isFinite(minWords) && minWords > 0 ? Math.round(minWords) : MIN_CHAPTER_WORDS)
      ? { chapterMaxWords: Math.round(Number(story.chapter_max_words)) } : {}),
    // E41: proven title shapes — only when the template's packaging asks for them
    ...(story.packaging && story.packaging.title_shapes === true && Array.isArray(story.title_patterns) && story.title_patterns.length
      ? { titleShapes: story.title_patterns.map((p) => String(p)) } : {}),
  };
}

/** story_structure.hook -> { seconds, minWords, maxWords } (spoken at ~150 wpm), or null. */
export function docHookOf(story) {
  const h = story && typeof story === 'object' ? story.hook : null;
  const seconds = Number(h && h.seconds);
  if (!Number.isFinite(seconds) || seconds < 10 || seconds > 90) return null;
  return { seconds: Math.round(seconds), minWords: Math.round(seconds * 2.3), maxWords: Math.round(seconds * 2.8) };
}

/**
 * The script's "intro" field spec when the template declares a hook (null = the lane keeps its own
 * "2 sentence cold-open" text byte-identically). No double quotes: it is placed inside a JSON example.
 */
export function docHookSpec(plan) {
  const h = plan && plan.hook;
  if (!h) return null;
  return `a ${h.minWords}-${h.maxWords} word HOOK, about ${h.seconds} seconds read aloud: open on the most surprising concrete fact, number or moment of the episode; then show the whole journey in 3-5 short concrete steps the viewer can picture (name the real parts: people, companies, apps, places, amounts); end with the promise of what the video will reveal. No greeting, no channel name, no 'in this video'. Every number written as digits.`;
}

/**
 * The ONE directive line the plan renders to, replacing the hardcoded
 * "Exactly 8 chapters. Every chapter text MUST be 120-150 words." when (and
 * only when) a doc plan is assigned. Null plan -> null (caller keeps the
 * hardcoded line byte-identically). A plan with `opening: 'concrete'` (E25) adds its rule after it.
 */
export function docStoryPlanLines(plan) {
  if (!plan) return null;
  const beats = (plan.sections || []).filter((s) => !CHAPTERS_ENTRY.test(s));
  // E44: a declared range replaces "at least N" AND the JSON example's 120-150 (which would pull
  // longer chapters back down); without the key the line stays byte-identical
  const words = plan.chapterMaxWords
    ? `${plan.chapterMinWords}–${plan.chapterMaxWords} words (this replaces the 120-150 words in the JSON example above)`
    : `at least ${plan.chapterMinWords} words`;
  const line = `Episode section plan: ${beats.length ? beats.join(' -> ') + '; ' : ''}exactly ${plan.chapters} chapters. Every chapter text MUST be ${words}.`;
  const out = [line];
  if (plan.opening === 'concrete') out.push(CONCRETE_OPENING);
  // E41: the episode title follows one of the template's proven shapes, in the writer's own words
  if (Array.isArray(plan.titleShapes) && plan.titleShapes.length) {
    out.push(`TITLE: the episode "title" must follow ONE of these proven shapes, in your own words about this episode's subject, at most 60 characters, every word true to the episode: ${plan.titleShapes.join('; ')}.`);
  }
  return out.join('\n');
}

/**
 * E25: the rule for templates that draw every sentence as a diagram. It replaces the storyteller
 * rule "open chapters on a moment" (yt-deepdive STORYTELLER_RULES), which wrote "Imagine…" and
 * "Before dawn…" scenes that the planner could only show as text screens. No digits in the text.
 */
const CONCRETE_OPENING = 'THIS TEMPLATE DRAWS EVERY SENTENCE AS A DIAGRAM, so the storyteller rule about opening chapters on a moment does not apply here. Open the hook and every chapter on something a diagram can draw: the real parts (companies, people, places, machines), what moves between them (money, power, data, orders), or a number said aloud. Never open on an imagined scene or a mood: no "Imagine...", no "Picture...", no "Now picture...", no time of day, weather, room or crowd described for atmosphere ("Before dawn, a humming aisle of servers..."). Never say the story structure aloud: no "the tension builds", no "the payoff". Keep the rest of the storyteller voice: talk to "you", ask a question and answer it, mix short and long lines.';

/**
 * The foreign-format detector (D15): the doc lane renders 'long' — an active
 * template whose formats exclude it would put a shorts-shaped structure on a
 * documentary, so the lane must skip the slot LOUDLY instead. Missing/empty
 * formats is a validator concern (upstream), not this gate: null.
 */
export function foreignDocFormat(meta) {
  if (!meta || !Array.isArray(meta.formats) || meta.formats.length === 0) return null;
  if (meta.formats.includes('long')) return null;
  return { formats: meta.formats.map(String) };
}

/**
 * The loud skip itself: ONE Action-required log line + one Action-required
 * warning row (the /warnings surface — the condition must be visible on the
 * dashboard, not just in logs; the same rationale as review-gate's drift
 * row). Never throws, never parks production (blocks_publishing stays false
 * — the skip IS the absence of production); a dark warnings store degrades
 * to log-only (AC-P4-5 posture). The row dedupes per channel+code while
 * open, so a misassignment warns once per episode on /warnings and every
 * failed doc day re-prints the log line.
 */
export async function skipForeignDocFormat({ slug, templateId, foreign, store = null, log = () => {}, sendAlert = null }) {
  const formats = ((foreign && foreign.formats) || []).join(', ');
  log(`[long] ACTION REQUIRED: ${slug}'s assigned template "${templateId}" declares formats [${formats}] — no 'long' format, so the doc lane will NOT render a shorts-shaped template as a documentary (D15); doc slot skipped, nothing produced. Reassign a doc/long-format template at Studio > Templates.`);
  if (!store) return { ok: false, error: 'warnings_store_unavailable' };
  return emitWarning(store, {
    channel_id: slug,
    severity: 'action_required',
    code: 'doc_template_foreign_format',
    title: `Doc slot skipped: template "${templateId}" has no long format`,
    explanation: `The doc lane resolved active template "${templateId}", whose formats [${formats}] exclude 'long'. A shorts-shaped template is never rendered as a documentary (Phase 5 D15) — the slot produces nothing until the assignment is fixed.`,
    evidence: `yt-deepdive doc run: templateId=${templateId} formats=[${formats}]`,
    recommended_action: `Assign a doc/long-format template to ${slug} at Studio > Templates (assign = swap).`,
    auto_verifiable: false,
    blocks_publishing: false,
  }, sendAlert ? { sendAlert } : {});
}
