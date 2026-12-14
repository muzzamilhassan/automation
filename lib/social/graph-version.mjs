// #132 Phase 0 — repo-root shim. The canonical module lives inside the
// Next.js root (studio/lib/graph-version.mjs) so Studio can import it without
// reaching outside studio/; root scripts import it from here.
export * from '../../studio/lib/graph-version.mjs';
