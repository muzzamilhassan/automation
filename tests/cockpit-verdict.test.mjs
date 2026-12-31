// Phase 2 I4 — cockpit home. Behavioral tests for the pure verdict rules
// (studio/lib/cockpit-verdict.mjs) + source scans pinning the page wiring.
// Honesty rule under test: a source that failed is UNKNOWN — never zero,
// never "All good".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Fixed clock after every fixture slot (22:35 UTC): 'not run' is a real
// problem here, never the before-first-slot 'waiting' state.
const LATE = new Date('2026-11-19T23:30:00Z');
const ch = (slug, extra = {}) => ({ slug, label: slug.toUpperCase(), active: true, todayVideos: 2, slots: ['22:35'], yt: { subs: 1, error: null }, health: 'ok', ...extra });
const okWarn = { status: 'ok', rows: [] };
const okReview = { status: 'ok', count: 0 };

// ---- source scans: the page wiring (anchored to code shapes, not comments)
const page = fs.readFileSync('studio/app/page.js', 'utf8');
const code = page.replace(/\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

// feedback r1 (2026-11-19): home = verdict line → channel rows → views chart;
// the tabs and lifetime tiles moved off home (tests/home-simple.test.mjs)
// Integration (2026-11-19): no morning false alarm — before a channel's first
// slot of the day, "not run yet" is waiting, not a problem.
