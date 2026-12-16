// E47 (editorial-deck spec): text and glyphs ON an accent-filled shape stay readable on the dark deck,
// and the white deck keeps its white-on-accent text exactly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { onColour, ON_LIGHT, ON_DARK } from '../explainer/remotion/on-colour.mjs';
import { readableAccent, contrast } from '../lib/editorial-plan.mjs';

const DARK_BG = '#0F1216';

test('E47: the two dark-deck channels get dark text on their light accents, readable at 4.5:1 or more', () => {
  for (const [ch, hex] of [['debt-free-doctrine', '#D9C7A7'], ['investors-compass', '#E8C15A']]) {
    const accent = readableAccent(hex, { bg: DARK_BG });
    assert.equal(onColour(accent), ON_LIGHT, `${ch}: dark text on ${accent}`);
    assert.ok(contrast(ON_LIGHT, accent) >= 4.5, `${ch}: ${contrast(ON_LIGHT, accent).toFixed(2)}:1`);
    assert.ok(contrast(ON_DARK, accent) < 4.5, `${ch}: white on ${accent} would NOT read (${contrast(ON_DARK, accent).toFixed(2)}:1) — the reason for E47`);
  }
});

test('E47: on the white deck every accent keeps white text (no visual change)', () => {
  for (const hex of ['#1F74A6', '#7C3AED', '#2E2A26', '#D9C7A7', '#E8C15A', '#4FD1C5', '#F97316', '#16A34A']) {
    const accent = readableAccent(hex); // what the white deck actually paints
    assert.equal(onColour(accent), ON_DARK, `${hex} -> ${accent} keeps white text`);
  }
});

test('E47: only clearly light fills flip to dark text; mid and dark fills keep white (today\'s tile look)', () => {
  for (const fill of ['#FFFFFF', '#E8ECF1', '#D9C7A7', '#E8C15A']) assert.equal(onColour(fill), ON_LIGHT, fill);
  // mid tones such as the orange and green tiles keep white glyphs on both decks, exactly as approved
  for (const fill of ['#94A0B2', '#F97316', '#16A34A', '#7C3AED', '#0F172A', '#DC2626']) assert.equal(onColour(fill), ON_DARK, fill);
  assert.equal(onColour(''), ON_DARK);
  assert.equal(onColour('red'), ON_DARK);
});

test('E47: every accent-filled shape in the deck takes its text colour from onColour, not a fixed white', () => {
  const src = fs.readFileSync(new URL('../explainer/remotion/cxb-deck.tsx', import.meta.url), 'utf8');
  assert.match(src, /import \{ onColour \} from "\.\/on-colour\.mjs";/);
  // chapter badge, mockup button + tick, flow token, quote year pill, mark text + border, tile glyph
  assert.ok((src.match(/onColour\(/g) || []).length >= 8, 'all 8 on-fill uses go through onColour');
  assert.doesNotMatch(src, /background: A, color: WHITE/, 'no accent fill keeps a hard-coded white text');
  assert.match(src, /applyPalette\(theme\.mode\)/, 'the deck switches palette from theme.mode');
});
