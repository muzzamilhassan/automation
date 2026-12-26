// #132 Phase 4 — Reel stats store (spec D2, D3; EARS S4-1, S4-5, S4-6). Two tables:
//
//   social_metrics          one row per (publication × UTC day): Meta's lifetime
//                           numbers under Meta's names; absent = unknown (never 0)
//   social_insights_probe   one row per Meta account: may the nightly job read stats?
//
// A separate module from social-store.mjs on purpose (spec D3): Phase 3 edits
// that file. This one only READS publications / channel_destinations /
// social_accounts — it never writes them (S4-8).
//
// House pattern (social-store.mjs): ensure-schema on first use, injected
// dbClient (`(sqlText, params) -> Promise<rows>`, $1..$n placeholders), every
// method returns { ok, ... } and NEVER throws, one warning per error class.
// `ensure:false` skips the DDL (the weekly report reads inside a READ ONLY
// transaction and checks the table exists itself).
//
// Canonical inside studio/ (the Studio read routes import it); root scripts
// use the shim lib/social/social-metrics-store.mjs.
import { redactSecrets } from './social-store.mjs';

export const READING_OUTCOMES = ['ok', 'partial', 'empty', 'gone'];
export const PROBE_OUTCOMES = ['ok', 'needs_permission', 'token_unreadable', 'token_invalid', 'rate_limited', 'error'];
const PLATFORMS = ['facebook', 'instagram'];
const NAME_RE = /^[a-z0-9_]{1,64}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const SCHEMA_DDL = [
  `CREATE TABLE IF NOT EXISTS social_metrics (
    publication_id uuid NOT NULL,
    captured_on date NOT NULL,
    platform text NOT NULL,
    channel_slug text NOT NULL,
    age_days integer NOT NULL,
    metrics jsonb NOT NULL DEFAULT '{}',
    unavailable text[] NOT NULL DEFAULT '{}',
    outcome text NOT NULL DEFAULT 'ok' CHECK (outcome IN ('ok','partial','empty','gone')),
    captured_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (publication_id, captured_on)
  )`,
  `CREATE INDEX IF NOT EXISTS social_metrics_channel_idx ON social_metrics (channel_slug, platform, captured_on DESC)`,
  `CREATE TABLE IF NOT EXISTS social_insights_probe (
    social_account_id uuid PRIMARY KEY,
    platform text NOT NULL,
    checked_at timestamptz NOT NULL,
    outcome text NOT NULL CHECK (outcome IN ('ok','needs_permission','token_unreadable','token_invalid','rate_limited','error')),
    detail text
  )`,
];

// Every column read for a reading; captured_on as text so no driver turns it into a local-time Date.
const READING_COLS = `publication_id, channel_slug, platform, captured_on::text AS captured_on, age_days, metrics`;
const HAS_MAIN = `(metrics ? 'blue_reels_play_count' OR metrics ? 'views')`;

function errorClass(e) {
  const msg = String(e && e.message ? e.message : e);
  if (/duplicate key|unique constraint|violates|conflict/i.test(msg)) return 'constraint';
  if (/econn(refused|reset|aborted)|etimedout|enotfound|eai_again|connection|timeout|timed out|terminated|too many (clients|connections)/i.test(msg)) return 'connection';
  return 'other';
}

const isStr = (v) => typeof v === 'string' && v.length > 0;

/** Only Meta-style names with number / {name: number} values are stored (a stray value never lands in a row). */
function cleanMetrics(m) {
  const out = {};
  for (const [k, v] of Object.entries(m && typeof m === 'object' ? m : {})) {
    if (!NAME_RE.test(k)) continue;
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (v && typeof v === 'object' && !Array.isArray(v)) {
      const o = {};
      for (const [kk, vv] of Object.entries(v)) if (/^[A-Za-z0-9_]{1,64}$/.test(kk) && typeof vv === 'number' && Number.isFinite(vv)) o[kk] = vv;
      out[k] = o;
    }
  }
  return out;
}

export function makeSocialMetricsStore(deps) {
  const dbClient = deps?.dbClient;
  if (typeof dbClient !== 'function') {
    throw new TypeError('makeSocialMetricsStore: deps.dbClient must be a function (sqlText, params) -> Promise<rows>');
  }
  const warn = typeof deps.warn === 'function' ? deps.warn : console.warn;
  const now = typeof deps.now === 'function' ? deps.now : () => new Date();
  let schemaReady = deps.ensure === false;
  const warned = new Set();
  const degrade = (e) => {
    const cls = errorClass(e);
    if (!warned.has(cls)) {
      warned.add(cls);
      warn(`[social-metrics-store] degraded (${cls}) — stats skipped, posting unaffected (${redactSecrets(e, 200)})`);
    }
    return { ok: false, error: redactSecrets(e, 200) };
  };

  async function ensureSchema() {
    if (schemaReady) return { ok: true };
    try {
      for (const ddl of SCHEMA_DDL) await dbClient(ddl, []);
      schemaReady = true;
      return { ok: true };
    } catch (e) {
      return degrade(e);
    }
  }

  const guarded = async (fn) => {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      return await fn();
    } catch (e) {
      return degrade(e);
    }
  };

  /** S4-5: one row per (publication, UTC day); a re-run the same day updates it in place. */
  function upsertReading({ publicationId, capturedOn, platform, channelSlug, ageDays, metrics = {}, unavailable = [], outcome = 'ok' } = {}) {
    return guarded(async () => {
      if (!isStr(publicationId) || !isStr(channelSlug)) return { ok: false, error: 'publication_and_channel_required' };
      if (!PLATFORMS.includes(platform)) return { ok: false, error: 'invalid_platform' };
      if (!DAY_RE.test(String(capturedOn || ''))) return { ok: false, error: 'invalid_day' };
      if (!Number.isInteger(ageDays) || ageDays < 0) return { ok: false, error: 'invalid_age' };
      if (!READING_OUTCOMES.includes(outcome)) return { ok: false, error: 'invalid_outcome' };
      const names = (Array.isArray(unavailable) ? unavailable : []).map(String).filter((n) => NAME_RE.test(n));
      const rows = await dbClient(
        `INSERT INTO social_metrics (publication_id, captured_on, platform, channel_slug, age_days, metrics, unavailable, outcome, captured_at)
         VALUES ($1, $2::date, $3, $4, $5, $6, string_to_array($7::text, ','), $8, $9)
         ON CONFLICT (publication_id, captured_on) DO UPDATE SET
           platform = EXCLUDED.platform, channel_slug = EXCLUDED.channel_slug, age_days = EXCLUDED.age_days,
           metrics = EXCLUDED.metrics, unavailable = EXCLUDED.unavailable, outcome = EXCLUDED.outcome,
           captured_at = EXCLUDED.captured_at
         RETURNING publication_id`,
        [publicationId, capturedOn, platform, channelSlug, ageDays, cleanMetrics(metrics), names.join(','), outcome, now()],
      );
      return rows.length ? { ok: true } : { ok: false, error: 'reading_upsert_failed' };
    });
  }

  /** D3 / D6: may the nightly job read stats for this account? Latest wins; detail is redacted. */
  function recordProbe({ socialAccountId, platform, outcome, detail = null } = {}) {
    return guarded(async () => {
      if (!isStr(socialAccountId)) return { ok: false, error: 'account_required' };
      if (!PLATFORMS.includes(platform)) return { ok: false, error: 'invalid_platform' };
      if (!PROBE_OUTCOMES.includes(outcome)) return { ok: false, error: 'invalid_outcome' };
      await dbClient(
        `INSERT INTO social_insights_probe (social_account_id, platform, checked_at, outcome, detail)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (social_account_id) DO UPDATE SET
           platform = EXCLUDED.platform, checked_at = EXCLUDED.checked_at, outcome = EXCLUDED.outcome, detail = EXCLUDED.detail
         RETURNING social_account_id`,
        [socialAccountId, platform, now(), outcome, detail ? redactSecrets(detail, 160) : null],
      );
      return { ok: true };
    });
  }

  /** S4-1 / S4-6: published, real Reels with a Meta ID, posted since `since`, never a gone one. The age filter is pure (metrics.isDue). */
  function dueReels({ since } = {}) {
    return guarded(async () => {
      const rows = await dbClient(
        `SELECT p.id, p.channel_slug, p.platform, p.social_account_id, p.external_post_id, p.published_at FROM publications p
         WHERE p.status = 'published' AND p.external_post_id IS NOT NULL AND p.published_at IS NOT NULL
           AND p.platform IN ('facebook', 'instagram') AND p.published_at >= $1
           AND p.options->>'shadow' = 'false' AND p.source_kind <> 'slides'
           AND NOT EXISTS (SELECT 1 FROM social_metrics m WHERE m.publication_id = p.id AND m.outcome = 'gone')
         ORDER BY p.social_account_id, p.published_at`,
        [since],
      );
      return { ok: true, reels: rows };
    });
  }

  /** Owner decision 2: past day 90, keep only the readings nearest day 2, 7, 28, 90 and the last one. */
  function prune({ today } = {}) {
    return guarded(async () => {
      if (!DAY_RE.test(String(today || ''))) return { ok: false, error: 'invalid_day' };
      const rows = await dbClient(
        `WITH old AS (
           SELECT publication_id FROM social_metrics GROUP BY publication_id
           HAVING min(captured_on - age_days) < $1::date - 90
         ), ranked AS (
           SELECT m.publication_id, m.captured_on,
             row_number() OVER (PARTITION BY m.publication_id ORDER BY m.captured_on DESC) AS rn_last,
             row_number() OVER (PARTITION BY m.publication_id ORDER BY abs(m.age_days - 2), m.captured_on) AS rn2,
             row_number() OVER (PARTITION BY m.publication_id ORDER BY abs(m.age_days - 7), m.captured_on) AS rn7,
             row_number() OVER (PARTITION BY m.publication_id ORDER BY abs(m.age_days - 28), m.captured_on) AS rn28,
             row_number() OVER (PARTITION BY m.publication_id ORDER BY abs(m.age_days - 90), m.captured_on) AS rn90
           FROM social_metrics m JOIN old ON old.publication_id = m.publication_id
         )
         DELETE FROM social_metrics s USING ranked r
         WHERE s.publication_id = r.publication_id AND s.captured_on = r.captured_on
           AND r.rn_last > 1 AND r.rn2 > 1 AND r.rn7 > 1 AND r.rn28 > 1 AND r.rn90 > 1
         RETURNING s.publication_id`,
        [today],
      );
      return { ok: true, pruned: rows.length };
    });
  }

  /** D8: a channel's readings since a day (the Distribution card's numbers and per-day line). */
  function readingsForChannel(channelSlug, { since } = {}) {
    return guarded(async () => {
      if (!isStr(channelSlug)) return { ok: false, error: 'channel_required' };
      const rows = await dbClient(
        `SELECT publication_id, captured_on::text AS captured_on, platform, age_days, metrics, unavailable, outcome
         FROM social_metrics WHERE channel_slug = $1 AND captured_on >= $2::date
         ORDER BY publication_id, captured_on`,
        [channelSlug, DAY_RE.test(String(since || '')) ? since : '1970-01-01'],
      );
      return { ok: true, readings: rows };
    });
  }

  /** D6 / S4-14: each Facebook/Instagram destination with its account's saved scopes and latest probe (no token). */
  function insightsStates({ channelSlug = null } = {}) {
    return guarded(async () => {
      const rows = await dbClient(
        `SELECT d.channel_slug, d.platform, d.social_account_id, a.scopes, a.status AS account_status,
                a.display_name, a.handle, p.outcome, p.checked_at, p.detail
         FROM channel_destinations d
         LEFT JOIN social_accounts a ON a.id = d.social_account_id
         LEFT JOIN social_insights_probe p ON p.social_account_id = d.social_account_id
         WHERE d.platform IN ('facebook', 'instagram') AND ($1::text IS NULL OR d.channel_slug = $1)
         ORDER BY d.channel_slug, d.platform`,
        [channelSlug],
      );
      return { ok: true, states: rows };
    });
  }

  /** D9: per Reel, the latest reading in the window, the last one on/before its start, and the first ever. */
  function windowData({ windowStart } = {}) {
    return guarded(async () => {
      if (!DAY_RE.test(String(windowStart || ''))) return { ok: false, error: 'invalid_day' };
      const latest = await dbClient(
        `SELECT DISTINCT ON (publication_id) ${READING_COLS} FROM social_metrics
         WHERE outcome <> 'gone' AND ${HAS_MAIN} AND captured_on >= $1::date
         ORDER BY publication_id, captured_on DESC`,
        [windowStart],
      );
      const baseline = await dbClient(
        `SELECT DISTINCT ON (publication_id) ${READING_COLS} FROM social_metrics
         WHERE outcome <> 'gone' AND ${HAS_MAIN} AND captured_on <= $1::date
         ORDER BY publication_id, captured_on DESC`,
        [windowStart],
      );
      const earliest = await dbClient(
        `SELECT DISTINCT ON (publication_id) ${READING_COLS} FROM social_metrics
         WHERE outcome <> 'gone' AND ${HAS_MAIN}
         ORDER BY publication_id, captured_on ASC`,
        [],
      );
      return { ok: true, latest, baseline, earliest };
    });
  }

  /** D9 / D10: real Reels published since a time (Reels posted, best Reel, reach check). */
  function reelsSince({ since } = {}) {
    return guarded(async () => {
      const rows = await dbClient(
        `SELECT id, channel_slug, platform, title, permalink, published_at FROM publications
         WHERE status = 'published' AND external_post_id IS NOT NULL AND published_at >= $1
           AND platform IN ('facebook', 'instagram') AND options->>'shadow' = 'false' AND source_kind <> 'slides'
         ORDER BY published_at DESC`,
        [since],
      );
      return { ok: true, reels: rows };
    });
  }

  /** D10: the day-2 readings (the reach check's settled number) captured since a day. */
  function dayTwoReadings({ since } = {}) {
    return guarded(async () => {
      if (!DAY_RE.test(String(since || ''))) return { ok: false, error: 'invalid_day' };
      const rows = await dbClient(
        `SELECT ${READING_COLS} FROM social_metrics
         WHERE age_days = 2 AND outcome <> 'gone' AND captured_on >= $1::date`,
        [since],
      );
      return { ok: true, readings: rows };
    });
  }

  return { ensureSchema, upsertReading, recordProbe, dueReels, prune, readingsForChannel, insightsStates, windowData, reelsSince, dayTwoReadings };
}

/** Production entry: lazy DB import; null when Neon is not configured. */
export async function getSocialMetricsStore({ warn } = {}) {
  try {
    const { db, dbReady } = await import('../db.mjs');
    if (!dbReady || !db) return null;
    const { adaptPostgres } = await import('../provider-routing.js');
    return makeSocialMetricsStore({ dbClient: adaptPostgres(db), warn });
  } catch {
    return null;
  }
}
