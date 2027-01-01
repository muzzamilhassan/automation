

// the brain-reply shape check for EVERY Living Diagram planner: the node planner
// (tile/glow) answers { nodes, lines }, the paper planner answers { beats }. Callers
// (doc lane + dry run) share this so a paper reply is never rejected as "invalid JSON".
export function isDiagramPlanReply(p) {
  if (!p || typeof p !== 'object') return false;
  // the editorial planner (style 'editorial', CxbDeck) answers { scenes }
  return (Array.isArray(p.nodes) && Array.isArray(p.lines)) || Array.isArray(p.beats) || Array.isArray(p.scenes) || Array.isArray(p.cues); // { cues }: Word by Word
}

export async function renderDiagramEpisode({ root, slug, kit, script, pres = {}, call, pickMusic = async () => null, workDir, log = console.log, python = 'python', port = 3493, voiceRetryMs = 90000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  // 2026-12-29 (owner): the simple explainer draws light pages in its own film — its own maker, same result (SE1)
  {
    const { renderSimpleEpisode } = await import('./simple-render.mjs');
    return renderSimpleEpisode({ kit, script, pres, call, workDir, log, python, voiceRetryMs });
  }

}
