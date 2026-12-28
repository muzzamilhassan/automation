// The quiet documentary's script is asked for in two halves (QD7b, 2026-12-28): one call came back half as long as the
// template needs (737 words of about 1,700). Each half is short work for the free writers, and the second one is given
// the first, so nothing is said twice. The result is the normal episode JSON; every later check runs as before.
import { inSet, sentences, words } from './fact-pack.mjs';
import { namesIn } from './quiet-plan.mjs';

const count = (t) => String(t || '').split(/\s+/).filter(Boolean).length;
const cap = (s) => { const t = String(s || '').trim(); return t && t[0].toUpperCase() + t.slice(1); };
const SMALL = new Set('a an the of to in on at by for from and or but with'.split(' '));
const titleCase = (s) => (/[A-Z]/.test(s) ? String(s).trim() : String(s || '').trim().split(/\s+/).map((w, i) => (i && SMALL.has(w) ? w : cap(w))).join(' '));

export const halfOk = (n, { first, min }) => (p) => Boolean(p && Array.isArray(p.chapters) && p.chapters.length === n
  && p.chapters.every((c) => c && c.title && count(c.text) >= min) && (first ? p.title && count(p.intro) >= 30 : count(p.outro) >= 8));

export function halfPrompts(prompt, first = null) {
  const long = 'Each of these four chapters has 185 to 215 words, that is 15 to 18 sentences. Count them: shorter chapters are sent back.';
  return first
    ? `${prompt}\n\nThis episode is written in two turns. The first half is done:\n${JSON.stringify(first)}\nNow write ONLY chapters 5, 6, 7 and 8 and the outro. Go on in the same voice and never repeat a point, a fact or a sentence from the first half. ${long}\nReturn {"chapters":[four chapters with "title" and "text"],"outro":"..."} and nothing else.`
    : `${prompt}\n\nThis episode is written in two turns. Now write ONLY the title, the intro and chapters 1, 2, 3 and 4. ${long} Leave some facts about the person's last years for the second half.\nReturn {"title":"...","intro":"...","chapters":[four chapters with "title" and "text"]} and nothing else.`;
}

/** ask(prompt, isValid) → parsed JSON or throws. A half that stays short is asked for once more with a lower bar. */
export async function quietWrite(prompt, ask, { log = () => {} } = {}) {
  const half = async (p, first) => {
    try { return await ask(p, halfOk(4, { first, min: 140 })); } catch { log(`[quiet] the ${first ? 'first' : 'second'} half came back short — once more`); }
    return ask(p, halfOk(4, { first, min: 70 }));
  };
  const a = await half(halfPrompts(prompt), true);
  const one = { title: titleCase(a.title), intro: a.intro, chapters: a.chapters.map((c) => ({ ...c, title: cap(c.title) })) };
  const b = await half(halfPrompts(prompt, one), false);
  const script = { ...one, chapters: [...one.chapters, ...b.chapters.map((c) => ({ ...c, title: cap(c.title) }))], outro: b.outro, provider: b.provider || a.provider };
  log(`[quiet] script: ${script.chapters.length} chapters, ${count([script.intro, ...script.chapters.map((c) => c.text), script.outro].join(' '))} words`);
  return script;
}

// ---- QD7c: nothing is said about the real person that the collected facts do not say ----
// lib/claim-check.mjs catches invented numbers, names and quotations; a plain invented sentence ("Neighbours described him
// as modest") passes it. Here a sentence about the person must share at least half of its content words with the facts.
const LIGHT = new Set(('life year years time times day days week month people man woman person story simply never always still again only even later early after before while during through without quiet quietly small little large long short simple plain ordinary steady '
  + 'one two three first last next every each many much more most less few some other same very almost about around whole did does made make makes took take takes gave give gives kept keep keeps went goes came come comes became become left found had has was were got get').split(' '));
// what the neighbours or the family thought is a claim about the person too
const about = (s, who) => /\b(he|she|his|her|hers|him|himself|herself|neighbou?rs|townspeople|residents|coworkers|colleagues)\b/i.test(s) || new RegExp(`\\b${who.split(' ').pop().replace(/[^A-Za-z]/g, '')}\\b`, 'i').test(s);
const digits = (t) => (String(t).match(/\d[\d,]*(?:\.\d+)?/g) || []).map((n) => n.replace(/,/g, ''));
export function supported(sentence, facts, who) {
  const s = String(sentence);
  // never advice: a line that is not the story says nothing about buying, holding or choosing investments
  if (!about(s, who) && /\b(dividends?|stocks?|shares?|invest(?:ing|ments?|or|ors|ed)?|portfolios?|bonds?|funds?|crypto)\b/i.test(s)) return false;
  if (!about(s, who) || /\?["”’]?$/.test(s.trim())) return true;
  const said = facts.join(' ');
  if (digits(s).some((n) => !digits(said).includes(n))) return false;
  const known = new Set(words(said));
  const mine = new Set(words(who));
  const w = [...new Set(words(s))].filter((x) => !mine.has(x) && !LIGHT.has(x) && !/^\d/.test(x) && !/^(you|your|yours)$/.test(x));
  if (w.length < 2) return true;
  return w.filter((x) => inSet(x, known) || (x.length >= 6 && [...known].some((k) => k.length >= 6 && k.slice(0, 5) === x.slice(0, 5)))).length / w.length >= 0.5;
}
const PARTS_OF = (script) => [['intro', script, 'intro'], ...script.chapters.map((c, i) => [`chapter ${i + 1}`, c, 'text']), ['outro', script, 'outro']];

/**
 * Finds those sentences, asks once for better ones (a fact, or a line to the listener), checks the answers the same way,
 * and drops what is still not in the facts. → { script, found, fixed, dropped }
 */
export async function keepToFacts(script, { facts, who, ask = null, log = () => {} }) {
  const out = { ...script, chapters: script.chapters.map((c) => ({ ...c })) };
  const found = [];
  const split = new Map();
  for (const [name, obj, key] of PARTS_OF(out)) {
    const list = sentences(obj[key]);
    split.set(name, list);
    list.forEach((s, k) => { if (!supported(s, facts, who)) found.push({ name, k, s }); });
  }
  if (!found.length) return { script: out, found: [], fixed: 0, dropped: 0 };
  const better = new Map();
  if (ask) {
    try {
      const some = found.slice(0, 24);
      const r = await ask(`A calm documentary tells the true story of ${who}. These sentences say things about ${who} that the FACTS do not say. Write a replacement for each: either one plain sentence that says only what a FACT says, or one plain sentence spoken to the listener ("you") that says nothing about ${who}. Eight to eighteen words each, no numbers that are not in the FACTS.
FACTS:
${facts.map((f) => `- ${f}`).join('\n')}
SENTENCES:
${some.map((f, i) => `${i + 1}. ${f.s}`).join('\n')}
Return ONLY JSON: {"fixes":[{"n":1,"text":"..."}]}`);
      const used = new Set();
      for (const f of Array.isArray(r?.fixes) ? r.fixes : []) {
        const t = String(f?.text || '').replace(/\s+/g, ' ').trim();
        const src = some[Number(f?.n) - 1];
        if (!src || count(t) < 4 || count(t) > 26 || !/[.!?]["”’]?$/.test(t) || sentences(t).length !== 1 || used.has(t.toLowerCase())) continue;
        if (!supported(t, facts, who) || digits(t).some((n) => !digits(facts.join(' ')).includes(n)) || [...namesIn([t])].some((n) => !`${who} ${facts.join(' ')}`.includes(n))) continue;
        used.add(t.toLowerCase());
        better.set(src, t);
      }
    } catch (e) { log(`[quiet] no better sentences (${String(e.message).slice(0, 60)}) — they are removed`); }
  }
  for (const [name, obj, key] of PARTS_OF(out)) {
    const bad = new Map(found.filter((f) => f.name === name).map((f) => [f.k, better.get(f) || null]));
    if (bad.size) obj[key] = split.get(name).map((s, k) => (bad.has(k) ? bad.get(k) : s)).filter(Boolean).join(' ');
  }
  const dropped = found.length - better.size;
  log(`[quiet] ${found.length} sentence(s) about ${who} were not in the facts: ${better.size} rewritten, ${dropped} removed`);
  return { script: out, found: found.map((f) => f.s), fixed: better.size, dropped };
}
