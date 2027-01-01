// Server-side data loaders for the Quarry Studio command center.
// Works in TWO modes automatically:
//  - LOCAL:  running on the PC (repo files exist) — reads yt-mcp/ + fb-outbox/ + .env
//  - CLOUD:  running on Vercel — reads state files from the GitHub repo API
//            using GITHUB_TOKEN, and everything else from environment vars.
// Set FORCE_GITHUB=1 to test cloud mode locally.
import fs from 'node:fs';
import path from 'node:path';

// Next dev runs with cwd = studio/. ROOT = the repo root (studio/..).
const ROOT = path.resolve(process.cwd(), '..');
const LIB = path.resolve(process.cwd(), 'lib');

// process.env first (Vercel injects there), .env file overlaid (local dev keeps old behavior).
const envFromFile = (() => {
  try {
    return Object.fromEntries(
      [...fs.readFileSync(path.resolve(ROOT, '.env'), 'utf8').matchAll(/^([A-Z_0-9]+)=(.*)$/gm)].map((m) => [m[1], m[2].trim()])
    );
  } catch {
    return {};
  }
})();
export const ENV = { ...process.env, ...envFromFile };

// ---------- GitHub file access (cloud mode) ----------

// ---------- shared loaders ----------

// 10-08 CHANNEL FACTORY: one token source for any slug — Vercel env (legacy 4)
// → local gitignored token file (local dev) → encrypted registry token (wizard
// channels; AES-GCM with the STUDIO_PASSWORD key, private repo only).
// The server's YT_TOKEN_* values are older than any sign-in made in the panel
// from this day on, so a newer panel sign-in wins ("Sign in again" must help).
const PANEL_SIGN_IN_WINS_FROM = Date.parse('2026-12-31T00:00:00Z');

