// CD11, CD12 (docs/superpowers/specs/2026-12-29-compass-drawings-template.md): the finished scripts first; after them the AI writes, in two
// turns: in one turn the backup writer loses its breath and the last chapters come back too short. ask(prompt, isValid) → parsed JSON or throws.
import { simpleHalfOk } from './simple-write.mjs';
const count = (t) => String(t || '').split(/\s+/).filter(Boolean).length;

/** The finished long scripts; [] while there are none. A bank that is there but broken is an error, not an empty bank. */
export async function compassBank() {
  try { const { COMPASS_SCENES } = await import('./compass-scenes/index.mjs'); return ((await import('./compass-long-bank.mjs')).COMPASS_LONG_BANK || []).map((b, i) => ({ ...b, scenes: COMPASS_SCENES[i], sources: (b.sources || []).map((s) => s?.url || s) })); } catch (e) { if (e?.code === 'ERR_MODULE_NOT_FOUND' && /compass-long-bank\.mjs/.test(String(e.message).split(' imported from ')[0])) return []; throw e; }
}

const LONG = `SHORT sentences. Every chapter is 11 to 15 sentences and 110 to 135 words; the last chapter is as long as the first. The whole episode is 750 to 950 words.
Check every chapter before you answer:
1. It has ONE idea about risk, time or behaviour, and its title says it in 2 to 6 easy words.
2. It goes: a short sentence that surprises; one example with round amounts that starts with "Say" or "You have $100", done step by step, or one real case from the FACTS with its year; a question the listener asks themselves; what it means; a last sentence that opens the next chapter.
3. Every sum is right. After a loss, the gain needed is loss divided by what is left: after 50% it is 100%, after 20% it is 25%.
4. A fact about the world is only from the FACTS and is said with its year and who says it. A quotation is word for word from the FACTS.
5. Never say what to buy, sell or hold, never a forecast, never a promise.`;
export const compassTurn = (prompt, first = null) => (first
  ? `${prompt}\n\nThis episode is written in two turns. The first part is done:\n${JSON.stringify(first)}\nNow write ONLY chapters 4, 5 and 6 and the outro. The outro is 45 to 70 words: it answers the question of the opening, says "This is for learning, not financial advice.", and ends with ONE question for the comments. Same voice. Never repeat a point, an example or a sentence from the first part. ${LONG}\nReturn {"chapters":[three chapters with "title" and "text"],"outro":"..."} and nothing else.`
  : `${prompt}\n\nThis episode is written in two turns. Now write ONLY the title, the intro (50 to 80 words) and chapters 1, 2 and 3. ${LONG} Keep some FACTS for the second part.\nReturn {"title":"...","intro":"...","chapters":[three chapters with "title" and "text"]} and nothing else.`);
/** CD12: these two sentences are never left to the writer. */
export function compassOutro(outro) {
  let o = String(outro || '').replace(/\s+/g, ' ').trim(); const said = /not (financial|investment) advice/i.test(o);
  if (!/\?["”]?$/.test(o)) o = `${o} What would you do?`;
  if (said) return o; const cut = o.split(/(?<=[.!?])\s+/); return [...cut.slice(0, -1), 'This is for learning, not financial advice.', cut.at(-1)].join(' ');
}
export async function compassWrite(prompt, ask, { log = () => {} } = {}) {
  const turn = async (p, first) => {
    try { return await ask(p, simpleHalfOk(3, { first, min: 95 })); } catch { log(`[compass] the ${first ? 'first' : 'second'} part came back short, once more`); }
    return ask(p, simpleHalfOk(3, { first, min: 75 }));
  };
  const a = await turn(compassTurn(prompt), true); const one = { title: a.title, intro: a.intro, chapters: a.chapters };
  const b = await turn(compassTurn(prompt, one), false);
  const script = { ...one, chapters: [...a.chapters, ...b.chapters], outro: compassOutro(b.outro), provider: b.provider || a.provider };
  log(`[compass] script: ${script.chapters.map((c) => count(c.text)).join(', ')} words in ${script.chapters.length} chapters`); return script;
}
