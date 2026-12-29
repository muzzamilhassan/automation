// MP18 (docs/superpowers/specs/2026-12-29-money-page-template.md): after the finished scripts the AI writes, in two turns: in one turn the
// backup writer loses its breath and the last chapters come back too short. ask(prompt, isValid) → parsed JSON or throws.
import { simpleHalfOk } from './simple-write.mjs';
const count = (t) => String(t || '').split(/\s+/).filter(Boolean).length;
const LONG = `SHORT sentences, but every chapter is 18 to 24 sentences and 170 to 210 words; the last chapter is as long as the first.
Check every chapter before you answer:
1. It is ONE line of the listener's money page; its title is that line in 2 to 5 easy words.
2. It goes: a blunt true sentence; an everyday example that starts with "Say"; one small sum said step by step, and the sum is right; a question the listener asks themselves; one thing to do today; a last sentence that opens the next chapter.
3. The amounts of an example are round and clearly invented. A fact about the world is only from the FACTS and is said with its year.
4. Nobody is blamed. You have no life story, no clients, no interviews.
5. No product is recommended and no result is promised.`;
export const pageTurn = (prompt, first = null) => (first
  ? `${prompt}\n\nThis episode is written in two turns. The first part is done:\n${JSON.stringify(first)}\nNow write ONLY chapters 4, 5 and 6 and the outro. The outro reads the six lines of the page back in short sentences and ends with one question the listener wants to answer. Same voice. Never repeat a point, an example or a sentence from the first part. ${LONG}\nReturn {"chapters":[three chapters with "title" and "text"],"outro":"..."} and nothing else.`
  : `${prompt}\n\nThis episode is written in two turns. Now write ONLY the title, the intro and chapters 1, 2 and 3. ${LONG} Keep some FACTS for the second part.\nReturn {"title":"...","intro":"...","chapters":[three chapters with "title" and "text"]} and nothing else.`);
export async function pageWrite(prompt, ask, { log = () => {} } = {}) {
  const turn = async (p, first) => {
    try { return await ask(p, simpleHalfOk(3, { first, min: 135 })); } catch { log(`[page] the ${first ? 'first' : 'second'} part came back short, once more`); }
    return ask(p, simpleHalfOk(3, { first, min: 90 }));
  };
  const a = await turn(pageTurn(prompt), true); const one = { title: a.title, intro: a.intro, chapters: a.chapters };
  const b = await turn(pageTurn(prompt, one), false);
  const script = { ...one, chapters: [...a.chapters, ...b.chapters], outro: b.outro, provider: b.provider || a.provider };
  log(`[page] script: ${script.chapters.map((c) => count(c.text)).join(', ')} words in ${script.chapters.length} chapters`); return script;
}
