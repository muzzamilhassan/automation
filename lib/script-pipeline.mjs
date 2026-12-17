// Review-and-refine loop: lint → critic → refine the weak sections → re-check → critic … → decision.
// Spec: docs/superpowers/specs/2026-12-16-script-intelligence-design.md §5.1, §7, §9.4, §17 (C3–C7, O2).
//
// quality.mode:
//   off     — nothing runs, no call, the script is returned as is (the default for every template)
//   shadow  — everything runs and is reported, but `script` is the ORIGINAL (C5): the same words publish
//   enforce — `script` is the best-scoring version; below the bar after the last round → decision 'hold'
// A refine is kept only if the critic scores it at least as high and it adds no lint block.
// Pure apart from the injected `call(prompt) → raw reply`. Never throws.
import { lintScript } from './script-lint.mjs';
import { critiqueScript, decide } from './script-critic.mjs';
import { refineSections, REFINE_VERSION } from './script-refine.mjs';
import { DEFAULT_QUALITY } from './script-styles.mjs';
import { CRITIC_VERSION } from './script-critic.mjs';
import { LINT_VERSION } from './script-lint.mjs';

export const PIPELINE_VERSION = `lint ${LINT_VERSION} · critic ${CRITIC_VERSION} · refine ${REFINE_VERSION}`;
const MAX_CALLS = { doc: 7, short: 2 };

/** A doc-lane script {title, intro, chapters[{title,text}], outro} → lint sections. */
export function docToSections(doc) {
  const out = [];
  if (doc?.intro) out.push({ id: 'intro', role: 'intro', text: String(doc.intro) });
  (doc?.chapters || []).forEach((c, i) => out.push({ id: `ch${i + 1}`, role: 'chapter', text: String(c?.text || '') }));
  if (doc?.outro) out.push({ id: 'outro', role: 'outro', text: String(doc.outro) });
  return { sections: out };
}

/** Put section texts back into a doc-lane script. Titles and every other field are untouched. */
export function applySections(doc, secs) {
  const by = new Map(secs.sections.map((s) => [s.id, s.text]));
  return {
    ...doc,
    ...(by.has('intro') ? { intro: by.get('intro') } : {}),
    chapters: (doc.chapters || []).map((c, i) => (by.has(`ch${i + 1}`) ? { ...c, text: by.get(`ch${i + 1}`) } : c)),
    ...(by.has('outro') ? { outro: by.get('outro') } : {}),
  };
}

const notes = (lint) => lint.issues.filter((i) => i.severity === 'note');
const blockCount = (lint) => lint.issues.filter((i) => i.severity === 'block').length;

function pickTargets(state, q) {
  const byId = new Map();
  const add = (id, issue, score) => {
    if (!state.script.sections.some((s) => s.id === id)) return;
    const t = byId.get(id) || { id, issues: [], score: 5 };
    t.issues.push(issue); t.score = Math.min(t.score, score);
    byId.set(id, t);
  };
  for (const it of state.critic.ok ? state.critic.review.sections : []) {
    const floor = q.min_dimension?.[it.dimension] ?? 3;
    if (it.score < 3 || it.score < floor) add(it.id, `${it.dimension}: ${it.issue}${it.fix_hint ? ` — ${it.fix_hint}` : ''}`, it.score);
  }
  for (const i of state.lint.issues.filter((x) => x.severity === 'block')) {
    for (const id of String(i.section).split(',')) add(id, `${i.code}: ${i.excerpt}`, 1);
  }
  return [...byId.values()].sort((a, b) => a.score - b.score).slice(0, q.max_sections_per_round || 4);
}

/**
 * @param {{script:{sections:object[]}, lane?:'doc'|'short', quality?:object, style?:object, call:Function,
 *          channel?:string, audience?:string, lintOpts?:object, log?:Function}} args
 */
export async function reviewAndRefine({ script, lane = 'doc', quality = {}, style = null, call, channel = '', audience = '', lintOpts = {}, log = () => {} }) {
  const q = { ...DEFAULT_QUALITY, ...quality, min_dimension: { ...DEFAULT_QUALITY.min_dimension, ...(quality.min_dimension || {}) } };
  if (q.mode === 'off') return { mode: 'off', decision: 'off', script, refinedScript: script, rounds: [], calls: 0, version: PIPELINE_VERSION };

  const budget = MAX_CALLS[lane] || MAX_CALLS.doc;
  let calls = 0;
  const counted = async (p) => {
    if (calls >= budget) throw new Error('call budget spent');
    calls += 1;
    return call(p);
  };
  const lintOf = (s) => lintScript(s, { style: style || {}, channelName: channel, ...lintOpts });
  const criticOf = (s, l) => critiqueScript({ script: s, lane, channel, audience: audience || style?.audience || '', lintIssues: notes(l), call: counted });
  const summary = (kind, c, l, extra = {}) => ({ kind, overall: c?.ok ? c.overall : null, scores: c?.ok ? c.review.scores : null, weak: c?.ok ? c.review.sections : [], lint: l ? l.issues : [], ...extra });

  const lint0 = lintOf(script);
  const critic0 = await criticOf(script, lint0);
  const rounds = [summary('critic', critic0, lint0, { error: critic0.ok ? undefined : critic0.error })];
  let best = { script, critic: critic0, lint: lint0 };
  const maxRounds = lane === 'short' ? Math.min(1, q.max_refine_rounds) : q.max_refine_rounds;

  for (let r = 1; r <= maxRounds && critic0.ok; r += 1) {
    if (decide({ critic: best.critic, lintIssues: best.lint.issues, mode: 'enforce', quality: q }) === 'pass') break;
    const targets = pickTargets(best, q);
    if (!targets.length || budget - calls < 2) break;
    let ref;
    try { ref = await refineSections({ script: best.script, targets, call: counted, lane, style, lintOpts: { channelName: channel, ...lintOpts } }); } catch (e) { break; }
    rounds.push({ kind: 'refine', targets: targets.map((t) => t.id), changed: ref.changed, reverted: ref.reverted });
    if (!ref.changed.length) break;
    const lintN = lintOf(ref.script);
    const criticN = await criticOf(ref.script, lintN);
    rounds.push(summary('critic', criticN, lintN));
    const better = criticN.ok && criticN.overall >= best.critic.overall && blockCount(lintN) <= blockCount(best.lint);
    if (!better) { log(`[quality] round ${r}: refine not kept (${criticN.ok ? `${criticN.overall} < ${best.critic.overall}` : 'critic failed'})`); break; }
    best = { script: ref.script, critic: criticN, lint: lintN };
  }

  const decision = decide({ critic: best.critic, lintIssues: best.lint.issues, mode: q.mode, quality: q });
  const result = {
    mode: q.mode,
    decision,
    script: q.mode === 'enforce' ? best.script : script,
    refinedScript: best.script,
    changedSections: best.script === script ? [] : best.script.sections.filter((s, i) => s.text !== script.sections[i]?.text).map((s) => s.id),
    first: { overall: critic0.ok ? critic0.overall : null, blocks: blockCount(lint0) },
    final: { overall: best.critic.ok ? best.critic.overall : null, blocks: blockCount(best.lint) },
    rounds,
    calls,
    version: PIPELINE_VERSION,
  };
  log(`[quality] ${q.mode}: ${decision} — overall ${result.first.overall ?? '-'} → ${result.final.overall ?? '-'}, lint blocks ${result.first.blocks} → ${result.final.blocks}, ${calls} call(s)${result.changedSections.length ? `, rewrote ${result.changedSections.join(',')}` : ''}`);
  return result;
}

/** The compact verdict stored with the script (full_render_input.quality) — read by auto-approve (C6) and Review. */
export function qualityRecord(review) {
  if (!review || review.mode === 'off') return null;
  return {
    mode: review.mode, decision: review.decision, version: review.version, calls: review.calls,
    first: review.first, final: review.final, changedSections: review.changedSections,
    rounds: review.rounds.map((r) => ({
      kind: r.kind,
      ...(r.kind === 'critic' ? { overall: r.overall, scores: r.scores, weak: (r.weak || []).slice(0, 6), lint: (r.lint || []).slice(0, 30), ...(r.error ? { error: r.error } : {}) } : {}),
      ...(r.kind === 'refine' ? { targets: r.targets, changed: r.changed, reverted: r.reverted } : {}),
    })),
    reviewedAt: new Date().toISOString(),
  };
}
