// The editorial deck's page palettes — shared by the renderer (cxb-deck.tsx applyPalette), the doc lane
// (lib/editorial-plan.mjs editorialTheme: the accent is made readable on the page it is drawn on) and the tests.
// Spec: docs/superpowers/specs/2026-12-23-distinct-looks-t2.md V1–V5 (light/dark moved here VERBATIM from
// cxb-deck.tsx, E47). Surfaces and ink only: accents, entity colours and WHITE never change per palette.
//
//   dark    true  = dark-page ghosts (30%, a waiting title word ghosts in its full colour; T1a F10)
//   serif   true  = Playfair Display (explainer/public/fonts, already bundled) for the display face
//   radius  the card corner, px
//
// Every dark-family page stays at limited-range luma ≤ 36, so an empty page (headline only) is still caught by
// the black-screen check (ffmpeg blackdetect pix_th 0.10 = luma 37.9; T1a F10).
export const DECK_PALETTES = Object.freeze({
  light: Object.freeze({ BG: '#FFFFFF', PAPER: '#FFFFFF', INK: '#0F172A', SLATE: '#94A3B8', LINE: '#E2E8F0', MUTED: '#64748B', SOFT: '#F8FAFC', PALE: '#CBD5E1', LABEL: '#475569', TERM: '#0F172A', dark: false, serif: false, radius: 16 }),
  // E47 (2026-12-16): the dark editorial deck
  dark: Object.freeze({ BG: '#0F1216', PAPER: '#181D24', INK: '#E8ECF1', SLATE: '#3A4453', LINE: '#262D37', MUTED: '#94A0B2', SOFT: '#141920', PALE: '#3A4453', LABEL: '#9AA6B8', TERM: '#07090C', dark: true, serif: false, radius: 16 }),
  // T2 V2: markets and numbers — a cool deep-navy page, blue-grey cards
  ledger: Object.freeze({ BG: '#0B1220', PAPER: '#131D2E', INK: '#E6EDF7', SLATE: '#34445E', LINE: '#1F2B3F', MUTED: '#8EA2BF', SOFT: '#0F1828', PALE: '#34445E', LABEL: '#9FB2CC', TERM: '#050A14', dark: true, serif: false, radius: 16 }),
  // T2 V3: history and doctrine — a warm sepia-ink page, parchment text, serif headlines, squarer printed cards
  archive: Object.freeze({ BG: '#1A130C', PAPER: '#241B12', INK: '#F1E6D0', SLATE: '#4E4030', LINE: '#33281C', MUTED: '#B8A684', SOFT: '#1F170F', PALE: '#4E4030', LABEL: '#C9B793', TERM: '#0D0905', dark: true, serif: true, radius: 6 }),
});

/** The palette a theme.mode names; anything else (missing, 'light', an unknown name) is the white deck, as today. */
export function paletteFor(mode) {
  return mode !== 'light' && Object.prototype.hasOwnProperty.call(DECK_PALETTES, mode) ? DECK_PALETTES[mode] : DECK_PALETTES.light;
}

/** A dark-family page a template's doc_presentation.theme names: { mode, bg } — null for the white deck. */
export function deckPage(theme) {
  const p = paletteFor(theme);
  return p.dark ? { mode: theme, bg: p.BG } : null;
}
