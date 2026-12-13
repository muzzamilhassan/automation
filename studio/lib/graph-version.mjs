// #132 Phase 0 — the ONE place the Meta Graph API version is spelled.
//
// Before this module, 22 literals in 9 files pinned v20.0 (expired
// 2026-09-24) and v21.0 (expires 2027-01-21). Every FB/IG call now builds its
// URL from GRAPH_BASE / GRAPH_VERSION; tests/graph-version.test.mjs fails if a
// versioned Graph URL or a '/vNN.0/' request path appears anywhere else.
//
// Pure constants, no imports: Studio's client components can read it too,
// and the repo root re-exports it from lib/social/graph-version.mjs (the
// artifact-store shim pattern — imports reaching outside studio/ break
// `next build`).
//
// Bumping: pick a version from
// https://developers.facebook.com/docs/graph-api/changelog/versions/ whose
// published expiry is at least 12 months away, update both constants, run
// the read-only me/accounts check from the QA file.

export const GRAPH_VERSION = 'v25.0';

// Published expiry of GRAPH_VERSION (versions table, read 2026-12-12).
export const GRAPH_VERSION_EXPIRES = '2028-07-29';

export const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;
