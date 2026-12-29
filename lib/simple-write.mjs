// SE7b (docs/superpowers/specs/2026-12-29-simple-explainer-template.md): the long script is written in two turns. In one turn the
// backup writer started with 190 words in chapter 1 and ended with 35 in chapter 7 (measured 29 Dec 2026), and the episode check
// refuses a chapter under 70 words. ask(prompt, isValid) → parsed JSON or throws.
const count = (t) => String(t || '').split(/\s+/).filter(Boolean).length;
const TURNS = [{ n: 4, first: true }, { n: 3, first: false }];
export const simpleHalfOk = (n, { first, min }) => (p) => Array.isArray(p?.chapters) && p.chapters.length === n && p.chapters.every((c) => c?.title && count(c.text) >= min) && !!(first ? p.title && p.intro : p.outro);
const LONG = `SHORT sentences, but every chapter is 22 to 28 sentences and 160 to 190 words; the last chapter is as long as the first.
Check every chapter before you answer:
1. Its first sentence is a short question a normal person would ask.
2. A ten-year-old understands every word. Leave out chemicals, technical units (megawatt, kilowatt, TWh), laws, contracts, project names and kinds of companies, even when they are in the FACTS. Use only the few FACTS a friend would tell you at dinner, and say them in daily words.
3. It stays in the ONE everyday picture of the episode, and says in one sentence what stands for what ("The kitchen is the data center. The gas is the electricity.").
4. It ends with what this means for the listener.
5. Nothing is invented: no price, fee, tip, reason or habit of a company that is not in the FACTS.`;
export const simpleTurn = (prompt, first = null) => (first
  ? `${prompt}\n\nThis episode is written in two turns. The first part is done:\n${JSON.stringify(first)}\nNow write ONLY chapters 5, 6 and 7 and the outro. Same voice. Never repeat a point, a number, a comparison or a sentence from the first part. ${LONG}\nReturn {"chapters":[three chapters with "title" and "text"],"outro":"..."} and nothing else.`
  : `${prompt}\n\nThis episode is written in two turns. Now write ONLY the title, the intro and chapters 1, 2, 3 and 4. ${LONG} Keep some FACTS for the second part.\nReturn {"title":"...","intro":"...","chapters":[four chapters with "title" and "text"]} and nothing else.`);
export async function simpleWrite(prompt, ask, { log = () => {} } = {}) {
  const turn = async (p, { n, first }) => {
    try { return await ask(p, simpleHalfOk(n, { first, min: 125 })); } catch { log(`[simple] the ${first ? 'first' : 'second'} part came back short — once more`); }
    return ask(p, simpleHalfOk(n, { first, min: 80 }));
  };
  const a = await turn(simpleTurn(prompt), TURNS[0]);
  const one = { title: a.title, intro: a.intro, chapters: a.chapters };
  const b = await turn(simpleTurn(prompt, one), TURNS[1]);
  const script = { ...one, chapters: [...a.chapters, ...b.chapters], outro: b.outro, provider: b.provider || a.provider };
  log(`[simple] script: ${script.chapters.map((c) => count(c.text)).join(', ')} words in ${script.chapters.length} chapters`);
  return script;
}
