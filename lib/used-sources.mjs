// Which sources a speech's description may list (docs/superpowers/specs/2026-12-27-dark-speech-template.md DS16). Pure.
// The writer gets a menu of facts from many pages; a page counts only when a checked sentence of the finished script uses
// it AND that sentence names what the page is about. "Each day has 24 hours" never lists a page about time zones.
import { inSet, words } from './fact-pack.mjs';

/** sources [{ url, title }], claims [{ claim, sourceIdx, verification }] → the sources the script really used. */
export function usedSources(sources = [], claims = []) {
  return (sources || []).filter((s, i) => {
    const about = [...new Set(words(String(s?.title || '').replace(/\s[—|-]\s*Wikipedia.*$/i, '').replace(/\([^)]*\)/g, ' ').replace(/[-–—]/g, ' ')))];
    return about.length > 0 && (claims || []).some((c) => {
      if (c?.sourceIdx !== i || c.verification !== 'verified') return false;
      const said = new Set(words(String(c.claim || '').replace(/[-–—]/g, ' ')));
      return about.filter((w) => inSet(w, said)).length * 2 > about.length;
    });
  });
}
