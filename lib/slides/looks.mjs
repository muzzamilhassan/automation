// Slide posts (docs/superpowers/specs/2026-12-26-slide-posts.md SL1, SL4): styles, colours and the on/off list. DATA + pure helpers.
export const LOOKS = Object.freeze(['magazine', 'thread', 'mix']);
export const lookFor = (nth) => LOOKS[((Math.trunc(Number(nth)) || 0) % LOOKS.length + LOOKS.length) % LOOKS.length];

// dark / paper = the two backgrounds; hiDark / hiPaper = the stressed word on each; line = the thread across magazine slides
const DEFAULT = { dark: '#16202B', paper: '#F5F2EA', ink: '#141A20', hiDark: '#F2C14E', hiPaper: '#9A4A12', line: '#8FA3B5' };
const PALETTES = Object.freeze({
  'money-rulebook': { dark: '#0F3D2E', paper: '#F6F1E4', ink: '#10241C', hiDark: '#F2C14E', hiPaper: '#0E7A50', line: '#3DAA78' },
  quotequarry: { dark: '#14130F', paper: '#F4F0E6', ink: '#14130F', hiDark: '#F5E31C', hiPaper: '#8A5A00', line: '#B9A423' },
  'investors-compass': { dark: '#0A1F44', paper: '#F3F1EA', ink: '#0A1128', hiDark: '#E8C15A', hiPaper: '#1F4FA3', line: '#C79F3E' },
  'debt-free-doctrine': { dark: '#33241A', paper: '#F5EFE3', ink: '#241A12', hiDark: '#E6B873', hiPaper: '#8A4B1F', line: '#B08A57' },
});
export const paletteFor = (slug) => ({ ...DEFAULT, ...(PALETTES[slug] || {}) });

const MONEY = new Set(['money-rulebook', 'investors-compass', 'debt-free-doctrine']);
export const noteFor = (slug) => (MONEY.has(slug) ? 'For general education only, not financial advice.' : '');

/** SLIDE_POSTS = "off" (default) or channel slugs separated by commas. */
export function slideChannels(env = process.env) {
  const v = String(env.SLIDE_POSTS || 'off').trim().toLowerCase();
  if (!v || v === 'off') return [];
  return [...new Set(v.split(',').map((s) => s.trim()).filter((s) => /^[a-z0-9-]{2,60}$/.test(s) && s !== 'off'))];
}
