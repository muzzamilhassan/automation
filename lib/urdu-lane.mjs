// The finished Urdu scripts in the shapes the two production lanes use (docs/superpowers/specs/2026-12-29-urdu-psychology-template.md UP5, UP10).
// Only the title travels through the review desk and the database; everything else is looked up in the bank again.
import { URDU_BANK } from './urdu-bank.mjs';
import { URDU_SHORTS } from './urdu-short-bank.mjs';
import { byTitle, describe, mixedTags, nextUnused, spoken } from './urdu-script.mjs';

export const URDU_LANGUAGE = 'ur';
/** The title and the first lines of the description are English (owner, 31 Dec 2026); the voice is Urdu. */
export const TEXT_LANGUAGE = 'en';
export const URDU_COMMENT = 'آپ نے اس بارے میں پہلے کیا سنا تھا؟ نیچے لکھیں۔ 👇';

/** The next unused long script, as lib/quiet-bank.mjs finishedScript and finishedPackaging read one. null = none left. */
export function nextUrduDoc(used = [], bank = URDU_BANK) {
  const b = nextUnused(bank, used);
  if (!b) return null;
  const said = b.scenes.map(spoken).filter(Boolean);
  return { title: b.title, intro: said[0], chapters: said.slice(1, -1).map((text, i) => ({ title: String(i + 1), text })), outro: said.at(-1), sources: b.links.map(([, url]) => url.replace(/\/$/, '')), topics: b.sources, thumb: [...(b.thumb.lines || []), b.thumb.ask, b.thumb.answer].filter(Boolean).join(' '), opening: b.about[0], who: '' };
}
/** What the upload of this long video says. null = not one of the finished scripts. */
export function urduDocMeta(title) { const b = byTitle(URDU_BANK, title); return b && { title: b.title, description: describe(b), tags: mixedTags(b), textLanguage: TEXT_LANGUAGE, language: URDU_LANGUAGE, captions: 'Urdu' }; }

export const findUrduShort = (script) => (script?.thumbHeadline ? byTitle(URDU_SHORTS, script.thumbHeadline) : null);
export function nextUrduShort(used = [], bank = URDU_SHORTS) {
  const b = nextUnused(bank, used);
  if (!b) return null;
  const said = b.scenes.map(spoken).filter(Boolean);
  return { look: 'urdu', hook: said[0], points: said.slice(1, -1).map((line) => ({ title: '', line })), closing: said.at(-1), thumbHeadline: b.title, source: 'urdu-bank' };
}
export const urduShortMeta = (b) => ({ title: b.title.slice(0, 95), description: describe(b), tags: mixedTags(b), format: 'script', textLanguage: TEXT_LANGUAGE, language: URDU_LANGUAGE, comment: URDU_COMMENT });

/** UP5: tells the owner once that the finished scripts are used up. Never throws. */
export async function tellBankEmpty(slug, kind, { store, log = console.log } = {}) {
  const what = kind === 'short' ? 'Shorts' : 'long videos';
  log(`[urdu] every finished script for ${what} is used: nothing is made until new ones are added`);
  try {
    const { emitWarning, getDefaultWarningsStore } = await import('./warnings-store.mjs');
    const ws = store || await getDefaultWarningsStore();
    if (ws) await emitWarning(ws, {
      channel_id: slug, severity: 'action_required', code: 'finished_scripts_used_up',
      title: `The finished Urdu scripts for ${what} are used up`,
      explanation: 'This channel only publishes scripts that were written and checked against their sources beforehand. There is none left, so its slots stay empty. No script is made up by the AI.',
      evidence: `${kind === 'short' ? 'lib/urdu-short-bank.mjs' : 'lib/urdu-bank.mjs'}: no unused entry`,
      recommended_action: 'Ask Claude to write and check new Urdu scripts for this channel.',
      auto_verifiable: false, dedupe_key: `${slug}:finished_scripts_used_up:${kind}`,
    });
  } catch (e) { log(`[urdu] the message was not sent (${String(e?.message || e).slice(0, 80)})`); }
}
