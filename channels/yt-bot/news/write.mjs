// The news Short: one story, very easy words, what it means for you (NW5, NW7, NW8, NW11). Pure.
import { simpleShortProblems, simpleShortPrompt, readSimpleShort, simpleShortScript } from '../code/lib/simple-short.mjs';

const flat = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
export const COPY_MAX = 10;
/** The first run of more than `max` words that stands in a source, or null. */
export function copied(text, facts, max = COPY_MAX) {
  const w = flat(text); const src = facts.map((f) => ` ${flat(f.text).join(' ')} `);
  for (let i = 0; i + max < w.length; i++) { const run = w.slice(i, i + max + 1).join(' '); if (src.some((s) => s.includes(` ${run} `))) return run; }
  return null;
}
const WHEN = /\b(today|yesterday|tomorrow|tonight|breaking|just now|this (week|morning|month)|last (week|night|month)|hours ago|days ago)\b/i;
const SAYS = /\b(says?|said|told|reports?|reported|according to|announced|wrote|claims?)\b/i;
export const noteOf = ({ facts }) => facts.map((f) => f.text).join(' ');

/** What is wrong with a news Short, in plain words; empty = usable. */
export function newsShortProblems(p, story, pack, { told = [] } = {}) {
  const says = Array.isArray(p?.says) ? p.says : []; const all = says.join(' ');
  // "according to" is wanted here, so the explainer's "a claim that needs a source" does not count: the source is named
  const out = simpleShortProblems(p, { recentTitles: told, note: noteOf(pack) }).filter((x) => x !== 'a claim that needs a source');
  const c = copied(all, pack.facts); if (c) out.push(`copied from the article: "${c}"`);
  if (WHEN.test(`${p?.title} ${all}`)) out.push('says when (today, yesterday, breaking); the video is seen later too');
  if (pack.hosts.length < 2 && !SAYS.test(all)) out.push(`only one source: say who says it${story.own ? ` ("${story.own} says")` : ''}`);
  return out;
}

export function newsShortPrompt(story, pack, { told = [] } = {}) {
  const base = simpleShortPrompt({ topic: story.title, note: pack.facts.map((f) => `\n- (${f.host}) ${f.text}`).join(''), recentTitles: told });
  return base
    .replace(/^You explain AI to people/, 'You explain one piece of tech news to people')
    .replace(/The way it goes:[^\n]*/, `The way it goes: 1. What happened, in one short surprising sentence or question. 2. "Imagine…" or "Think of…": ONE picture from daily life. Finish the picture, so that it fits the news. 3. What really happened, in the right order, with the two or three facts that matter most. 4. What this means for you, with one thing you can do or watch. Only say what the FACTS support. 5. One short last line that stays in the head.
This is news, so: tell only this one story. ${pack.hosts.length < 2 ? `There is only one source, so say once who says it${story.own ? ` ("${story.own} says")` : ''}. ` : ''}Never say today, yesterday, this week or breaking. If something is not known yet, say that it is not known. Never make it sound worse or better than the FACTS. Use your own words: never more than ${COPY_MAX} words in a row from the FACTS.`);
}

/** A second look, sentence by sentence: what the facts do not carry, or what sounds stronger than they do. No answer = not checked = not used. */
export async function unsupported(p, pack, ask) {
  const r = await ask(`You check a news script before it is spoken. Be strict.
FACTS:${pack.facts.map((f) => `\n- ${f.text}`).join('')}
SCRIPT:
${p.says.map((s, i) => `${i + 1}. ${s}`).join('\n')}
List every sentence that states something about the news which the FACTS do not support, mixes up who did what or when, or sounds more certain or worse than the FACTS ("may" told as "does"). Comparisons with daily life and plain advice are allowed. Also list a comparison that gives a wrong idea of the news.
Return ONLY valid JSON: {"wrong":[{"n":1,"why":"short reason"}]}. An empty list if all is right.`).catch(() => null);
  if (!Array.isArray(r?.wrong)) return ['the fact check did not answer'];
  return r.wrong.filter((w) => p.says[Number(w?.n) - 1]).map((w) => `"${p.says[Number(w.n) - 1]}" (${String(w.why || 'not in the facts').slice(0, 160)})`);
}

/** → a script in the shape every Shorts step carries, or null after `rounds` tries (NW10). ask and check: (prompt) → parsed JSON or null. */
export async function writeNewsShort(story, pack, ask, { told = [], rounds = 4, check = ask, log = () => {} } = {}) {
  if (!pack.facts.length) return null;
  const prompt = newsShortPrompt(story, pack, { told }); let why = [];
  for (let i = 1; i <= rounds; i++) {
    const r = await ask(why.length ? `${prompt}\n\nYour last version was refused: ${why.join('; ')}. Write a new one that fixes this.` : prompt); if (!r) return null;
    const p = readSimpleShort({ ...r, scenes: undefined }); why = newsShortProblems(p, story, pack, { told });
    if (!why.length) why = await unsupported(p, pack, check);
    if (!why.length) return { ...simpleShortScript(p, 'news'), sources: pack.sources, pillar: story.pillar };
    log(`[news] try ${i} refused: ${why.join('; ')}`);
  }
  return null;
}
/** NW11 */
export const sourceLines = (script) => ['Sources:', ...(script.sources || []).map((s) => `${s.host}: ${s.url}`)].join('\n');
/**
 * The pictures a news thumbnail may be drawn from: only the Short's opening picture, never the comparison from daily life and never the
 * row of AI logos (they would name companies that have nothing to do with the story). null = no own thumbnail.
 */
export function thumbScenes(title, scenes) {
  const s = (scenes || [])[0]; const items = (s?.items || []).filter((x) => x.label && x.icon && x.label.length <= 24);
  if (items.length < 2 || new Set(items.map((x) => x.icon)).size < items.length) return null;
  return [{ kind: items.length === 2 ? 'versus' : 'flow', head: title, items: items.slice(0, 5) }];
}
