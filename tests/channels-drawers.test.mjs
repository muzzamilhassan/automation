// Round 2 (2026-11-19) — Channels page: every per-channel feature opens in a
// Drawer instead of expanding inline inside the card. Source scans pin the
// wiring (pages use @/ aliases that plain `node --test` cannot resolve).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const SLUG = read('studio/app/channels/[slug]/page.js');

// ---- Feedback round 1 (D): no warning text on cards, red dot for REAL problems only ----

// ---- Feedback round 1 (H): "Open channel" opens a large drawer on the list ----

// ---- Feedback round 1 (E + Thumbnails drawer) ----

