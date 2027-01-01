import { sentences } from './doc-storybook.mjs';
import { cuesFromWords, toSrt } from './srt.mjs';

export function diagramSkeleton(script) {
  const out = [];
  const intro = sentences(script && script.intro);
  if (intro.length) out.push({ key: 'intro', title: String(script.title || 'Intro').slice(0, 48), sentences: intro });
  (Array.isArray(script && script.chapters) ? script.chapters : []).forEach((c, i) => {
    const s = sentences(c && c.text);
    if (s.length) out.push({ key: `ch${i + 1}`, title: String((c && c.title) || `Part ${i + 1}`).slice(0, 48), sentences: s });
  });
  const outro = sentences(script && script.outro);
  if (outro.length) out.push({ key: 'outro', title: 'The takeaway', sentences: outro });
  return out;
}

export function diagramSrt(lines) {
  const cues = [];
  for (const l of lines) {
    if (!l.words || !l.words.length) continue;
    cues.push(...cuesFromWords(l.words.map((w) => ({ w: w.w, s: w.t0 / 1000, d: (w.t1 - w.t0) / 1000 })), l.startMs / 1000));
  }
  return toSrt(cues);
}

export function diagramChapterLines(skeleton, lines, { leadMs = 1000 } = {}) {
  let k = 0;
  return skeleton.map((sk) => {
    const first = lines[k];
    k += sk.sentences.length;
    const t = Math.max(0, ((first && first.startMs) || 0) - leadMs) / 1000;
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')} ${sk.title}`;
  });
}
