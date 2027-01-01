// Long titles of the speech style in turn (docs/superpowers/specs/2026-12-27-dark-speech-template.md DS19). Pure.
// Patterns that other channels' most watched speeches share (owner's list, 1 Jan 2027). Never a speaker's name we do not
// have, never a promise; a number of minutes is the video's real length, put in after it is made.
import { findDup } from './dup-gate.mjs';

const count = (s) => String(s || '').split(/\s+/).filter(Boolean).length;
export const TITLE_PATTERNS = Object.freeze({
  command: null, // the short title of before ("Stop Waiting For Them")
  find: { ask: 'It tells the viewer this video came at the right moment, and names the exact feeling they are in. 6 to 12 words. It must hold the words "Will Find You". Form (never copy it): "When You Are Ready To Start Again, This Will Find You".', ok: (t) => /\bwill find you\b/i.test(t) && count(t) >= 6 && count(t) <= 12 && !/\d/.test(t) },
  shift: { ask: 'It names the one change the speech gives and how to get there. 4 to 10 words, no number. Form (never copy it): "Rebuild Your Mind By Doing Hard Things".', ok: (t) => count(t) >= 4 && count(t) <= 10 && !/\d/.test(t) },
  minutes: { ask: 'It says the speech is worth its 10 minutes and for which moment. 6 to 12 words. It must hold "10 Minutes" and no other number. Form (never copy it): "The 10 Minutes You Need Before You Quit".', ok: (t) => /\b10 minutes\b/i.test(t) && (t.match(/\d+/g) || []).length === 1 && count(t) >= 6 && count(t) <= 12 },
});
const ORDER = ['find', 'command', 'minutes', 'shift'];
/** Two long videos a week (Wednesday, Saturday): each takes the next pattern, so one returns after two weeks. */
export function titlePattern(now = Date.now()) {
  const d = Math.floor(now / 86400000) + 3; // day 0 was a Thursday: + 3 makes weeks start on Monday
  return ORDER[(Math.floor(d / 7) * 2 + (d % 7 >= 4 ? 1 : 0)) % ORDER.length];
}
const NAMES = /\b(goggins|huberman|rohn|robbins|thomas|jocko|willink|les brown|jim carrey|denzel|peterson|kobe|jordan|aurelius|seneca|motiversity|lionel)\b/i;
const PROMISE = /\b(guarantee\w*|percent|rich|millionaire|secrets?|overnight|instantly|scientists?|proven|everyone|cure\w*|heal(?:s|ed)?|depression|anxiety)\b/i;
export function titleProblems(title, pattern, { recentTitles = [] } = {}) {
  const t = String(title || '').trim(); const p = TITLE_PATTERNS[pattern]; const out = [];
  if (!p || !t) return ['no title'];
  if (!p.ok(t)) out.push(`does not follow the form "${pattern}"`);
  if (t.length > 74) out.push('longer than 74 characters');
  if (/["“”|#@%$:*_]/.test(t)) out.push('a symbol');
  if (NAMES.test(t)) out.push('a speaker who is not in the video');
  if (PROMISE.test(t)) out.push('a promise or a claim');
  if (findDup(t, recentTitles)) out.push('already used');
  return out;
}
export const titlePrompt = ({ pattern, script, recentTitles = [] }) => `You write the title of a motivational speech on YouTube.
The speech: ${[script.intro, ...(script.chapters || []).map((c) => c.title), script.outro].filter(Boolean).join(' / ').slice(0, 2400)}
The form of today's title: ${TITLE_PATTERNS[pattern].ask}
Plain spoken words. It must be true of THIS speech. No name of any person, no promise of success or money, no quotes, no symbols.
Not one of these used titles: ${recentTitles.slice(0, 30).map((t) => String(t).split(/\s[-|]\s/)[0]).join('; ') || 'none'}.
Also give "thumb": 2 to 4 strong plain words for the picture, no number.
Return ONLY JSON: {"options":[{"title":"...","thumb":"..."},{"title":"...","thumb":"..."},{"title":"...","thumb":"..."}]}`;

/** → { title, thumb, pattern } or null (= keep the short title). ask(prompt) returns the AI's text. Never throws. */
export async function patternTitle({ script, recentTitles = [], ask, pattern = titlePattern(), log = () => {} }) {
  if (!TITLE_PATTERNS[pattern]) return null;
  for (let round = 1; round <= 2; round++) {
    try {
      const j = JSON.parse(String(await ask(titlePrompt({ pattern, script, recentTitles }))).replace(/^[^{]*/, '').replace(/[^}]*$/, ''));
      for (const o of j.options || []) {
        const bad = titleProblems(o?.title, pattern, { recentTitles }); const thumb = String(o?.thumb || '').trim();
        if (!bad.length && count(thumb) >= 2 && count(thumb) <= 5 && thumb.length <= 32 && !/\d/.test(thumb) && !NAMES.test(thumb)) return { title: String(o.title).trim(), thumb, pattern };
        log(`[long] title "${String(o?.title).slice(0, 80)}" refused: ${bad.join('; ') || 'its picture words do not fit'}`);
      }
    } catch (e) { log(`[long] title writer: ${String(e.message).slice(0, 80)}`); }
  }
  return null;
}
/** The number of minutes in a speech title becomes the finished video's own length. Any other title is unchanged. */
export const realMinutes = (title, seconds) => String(title || '').replace(/\b\d{1,2}(?= minutes\b)/i, String(Math.max(1, Math.round(seconds / 60))));
