// GitHub archive helpers: renders are stored as Release assets named
// <videoId>.mp4 under tags archive-YYYY-MM so nothing ever needs to be
// re-downloaded from YouTube. (The recycle flow itself was REMOVED 09-18 —
// re-uploads read as reused content to YouTube and caused channel-wide
// view suppression. Fresh production only; a skipped slot is free.)
import fs from 'node:fs';

function ghRepo() { return process.env.GH_REPO || 'muzzamilhassan/automation'; }
function ghToken() { return process.env.GH_TOKEN || process.env.GITHUB_PAT || ''; }

async function ghApi(pathname) {
  const r = await fetch(`https://api.github.com/repos/${ghRepo()}/${pathname}`, {
    headers: { Authorization: `Bearer ${ghToken()}`, Accept: 'application/vnd.github+json', 'User-Agent': 'quarry-archive' },
  });
  if (!r.ok) throw new Error(`gh api ${pathname}: HTTP ${r.status}`);
  return r.json();
}

// Attach a file to this month's archive release (creates the release if missing).
export async function archiveUpload(videoId, filePath, log = () => {}) {
  const tag = 'archive-' + new Date().toISOString().slice(0, 7);
  let rel = null;
  // lookup can fail transiently (rate limits) — retry once before creating
  for (let attempt = 0; attempt < 2 && !rel; attempt++) {
    try { rel = await ghApi(`releases/tags/${tag}`); } catch { await new Promise(r => setTimeout(r, 1500)); }
  }
  if (!rel || !rel.id) {
    const res = await fetch(`https://api.github.com/repos/${ghRepo()}/releases`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ghToken()}`, Accept: 'application/vnd.github+json', 'User-Agent': 'quarry-archive', 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag_name: tag, name: 'Video archive ' + tag.slice(8), body: 'Monthly render archive (auto-generated).' }),
    });
    if (res.status === 422) {
      rel = await ghApi(`releases/tags/${tag}`);
    } else if (!res.ok) {
      throw new Error(`release create HTTP ${res.status}`);
    } else {
      rel = await res.json();
    }
  }
  const up = await fetch(`https://uploads.github.com/repos/${ghRepo()}/releases/${rel.id}/assets?name=${videoId}.mp4`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ghToken()}`, 'User-Agent': 'quarry-archive', 'Content-Type': 'application/octet-stream' },
    body: fs.readFileSync(filePath),
  });
  if (!up.ok) throw new Error(`archive asset upload HTTP ${up.status}`);
  log(`archive: stored ${videoId}.mp4 in ${tag}`);
}
