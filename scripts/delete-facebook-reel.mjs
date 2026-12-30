// Delete posts of ours from Facebook, by hand only (owner request 2026-12-30: Reels with missing sound).
//   node scripts/delete-facebook-reel.mjs <publication id,publication id,...> [--apply]
// Only a published Facebook row of our own pipeline is touched, and only when the live post still carries its title.
// Without --apply it only reads. Runs on GitHub (workflow delete-facebook-reel.yml): only there can the saved Page keys be read.
// Instagram is refused: deleting there needs the permission instagram_manage_contents, which our sign-in does not have.
// The log never shows a key or a raw Meta answer. QA: docs/qa/delete-facebook-reel-qa.md
import { pathToFileURL } from 'node:url';
import { GRAPH_BASE } from '../lib/social/graph-version.mjs';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export function idsOf(text) {
  const ids = String(text || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!ids.length || ids.length > 10 || ids.some((i) => !UUID.test(i)) || new Set(ids).size !== ids.length) throw new Error('give 1 to 10 different publication ids, separated by commas');
  return ids;
}
/** Why this row must not be deleted, or null. */
export function refusal(row) {
  if (!row) return 'no such post in our records';
  if (row.platform !== 'facebook') return `${row.platform} posts cannot be deleted with our permissions`;
  if (row.origin !== 'pipeline') return "a creator's post is never touched";
  if (row.status !== 'published' || !/^\d+(_\d+)?$/.test(row.external_post_id || '')) return 'not a published post';
  if (!row.title) return 'our record has no title to compare';
  return null;
}
const plain = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const samePost = (row, live) => plain(live?.description).startsWith(plain(row.title)) || plain(live?.title) === plain(row.title);

/** One post: → 'would delete' | 'deleted' | throws. `gone(id)` marks our record. */
export async function removeOne(row, { token, apply, fetchFn = fetch, gone, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const why = refusal(row); if (why) throw new Error(why);
  const headers = { authorization: `Bearer ${token}` };
  const read = async () => { const r = await fetchFn(`${GRAPH_BASE}/${row.external_post_id}?fields=id,title,description`, { headers }); const j = await r.json().catch(() => ({})); return { ok: r.ok && !j.error, code: j.error?.code, j }; };
  const live = await read();
  if (!live.ok) throw new Error(`Facebook does not show this post (error ${live.code ?? 'unknown'})`);
  if (!samePost(row, live.j)) throw new Error('the live post has another text than our record');
  if (!apply) return 'would delete';
  const r = await fetchFn(`${GRAPH_BASE}/${row.external_post_id}`, { method: 'DELETE', headers });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.success !== true) throw new Error(`Facebook refused (error ${j.error?.code ?? r.status})`);
  await gone(row.id);
  await sleep(4000);
  return (await read()).ok ? 'deleted (Facebook still shows it for a moment)' : 'deleted';
}

async function main([list, flag]) {
  const ids = idsOf(list);
  const { getSocialStore } = await import('../lib/social/social-store.mjs');
  const { decryptToken } = await import('../lib/social/social-vault.mjs');
  const { db, closeDb } = await import('../studio/lib/db.mjs');
  const store = await getSocialStore();
  let failed = 0;
  for (const id of ids) {
    const [row] = await db`select id, platform, origin, status, title, external_post_id, social_account_id from publications where id = ${id}`;
    try {
      const why = refusal(row); if (why) throw new Error(why);
      const a = await store.getAccountToken(row.social_account_id);
      if (!a.ok || a.account.status !== 'connected') throw new Error('the Page is not connected');
      const token = decryptToken(a.account.token_enc)?.access_token;
      if (!token) throw new Error('the saved key could not be read (this runs on GitHub only)');
      const did = await removeOne(row, { token, apply: flag === '--apply', gone: (x) => db`update publications set status = 'cancelled', last_error = 'deleted from Facebook by the owner', updated_at = now() where id = ${x} and status = 'published'` });
      console.log(`::notice::"${row.title}": ${did}`);
    } catch (e) { failed++; console.log(`::error::${id.slice(0, 8)} "${row?.title || ''}": ${String(e.message || e).slice(0, 160)}`); }
  }
  await closeDb();
  if (failed) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2)).catch((e) => { console.error(`::error::${String(e.message || e).slice(0, 200)}`); process.exit(1); });
