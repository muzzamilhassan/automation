// M2 visual QC, shadow — QC19 (docs/superpowers/specs/2026-12-23-m2-visual-qc-shadow.md): the channel's 30-day
// picture ledger, the repo-file stand-in for the plan's `asset_usage` table (§15; no table in M1–M5).
//
// One file per channel, yt-mcp/state/asset-usage/<slug>.json, written after a doc SHIPPED (channel-pipeline's staging
// step) and committed by the channel job's existing "Commit publishing state" step (`git add yt-mcp/state/`). Only that
// channel's job writes its file, so two jobs never edit the same file. The channel loaders read only the *.json files
// directly inside yt-mcp/state/, so this sub-folder is never taken for a channel.
//
// Never throws: a ledger that cannot be read is empty, one that cannot be written is logged and skipped.
import fs from 'node:fs';
import path from 'node:path';
import { placements, assetKey } from './visual-qc.mjs';

export const LEDGER_VERSION = 1;
export const LEDGER_DAYS = 30;
const DAY_MS = 86400000;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** The channel's ledger file. The slug is reduced to safe characters (never a path). */
export function ledgerFile(root, slug) {
  const safe = String(slug || 'unknown').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'unknown';
  return path.join(root, 'yt-mcp', 'state', 'asset-usage', `${safe}.json`);
}

/** The ledger's rows, or [] when the file is missing or broken. */
export function readLedger(file) {
  try {
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(j && j.entries) ? j.entries.filter(isObj) : [];
  } catch {
    return [];
  }
}

/** One row per stock placement of a (resolved) storyboard. */
export function usageFromStoryboard(sb, { date, videoId = null, title = null } = {}) {
  try {
    if (!isObj(sb) || !Array.isArray(sb.scenes)) return [];
    return placements(sb.scenes).map((p) => {
      const s = sb.scenes[p.scenes[0]];
      const a = s.asset;
      return {
        date, video_id: videoId || null, title: title ? String(title).slice(0, 120) : null, scene: s.id,
        key: assetKey(a), sha256: a.sha256 || null, phash: a.phash || null,
        kind: (isObj(s.visual) && s.visual.kind) || null, provider: a.provider || null, licence: a.licence || null,
      };
    }).filter((e) => e.key);
  } catch {
    return [];
  }
}

/** The rows kept: the last `days` days of the old ones, then the new ones a video does not already have. */
export function mergeUsage(old, add, { now = Date.now(), days = LEDGER_DAYS } = {}) {
  const fresh = (e) => isObj(e) && e.key && Number.isFinite(Date.parse(e.date)) && now - Date.parse(e.date) <= days * DAY_MS;
  const kept = (Array.isArray(old) ? old : []).filter(fresh);
  const id = (e) => `${e.video_id || `${e.date}|${e.title || ''}`}|${e.key}`;
  const have = new Set(kept.map(id));
  const out = [...kept];
  for (const e of Array.isArray(add) ? add : []) {
    if (!fresh(e) || have.has(id(e))) continue;
    have.add(id(e));
    out.push(e);
  }
  return out;
}

/** QC19: append a shipped video's pictures to the channel's ledger. Returns { added, kept, total }, or null on failure. */
export function recordUsage(file, sb, { videoId = null, title = null, now = Date.now(), log = console.log } = {}) {
  const say = (m) => { try { log(m); } catch { /* a failing log changes nothing */ } };
  try {
    const date = new Date(now).toISOString().slice(0, 10);
    const old = readLedger(file);
    const add = usageFromStoryboard(sb, { date, videoId, title });
    const entries = mergeUsage(old, add, { now });
    const kept = entries.length - entries.filter((e) => add.includes(e)).length;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, `${JSON.stringify({ version: LEDGER_VERSION, days: LEDGER_DAYS, entries }, null, 1)}\n`);
    fs.renameSync(tmp, file);
    const added = entries.length - kept;
    say(`[visual-qc] ledger: ${added} pictures of ${videoId || 'this video'} recorded, ${kept} from the last ${LEDGER_DAYS} days kept (${path.basename(file)})`);
    return { added, kept, total: entries.length };
  } catch (e) {
    try { fs.rmSync(`${file}.tmp-${process.pid}`, { force: true }); } catch { /* nothing to remove */ }
    say(`[visual-qc] ledger not written: ${String((e && e.message) || e).slice(0, 160)}`);
    return null;
  }
}
