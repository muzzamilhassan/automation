

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (v === null || v === undefined ? '' : String(v));
const isStock = (s) => isObj(s) && isObj(s.asset) && !!s.asset.file && s.asset.provider !== 'template';

// ---------------------------------------------------------------- small pure helpers (exported for tests and the I/O side)

/** The key one picture is known by: provider:id, else its bytes, else its file. Null for a drawn picture. */
export function assetKey(a) {
  if (!isObj(a) || a.provider === 'template') return null;
  if (str(a.provider) && str(a.provider) !== 'stock' && str(a.id)) return `${a.provider}:${a.id}`;
  if (/^[0-9a-f]{64}$/.test(str(a.sha256))) return `sha256:${a.sha256}`;
  return a.file ? `file:${a.file}` : null;
}

/** Runs of consecutive scenes showing the same file (one storybook shot = one clip behind several beats = one use). */
export function placements(scenes) {
  const out = [];
  (scenes || []).forEach((s, i) => {
    if (!isStock(s)) return;
    const last = out[out.length - 1];
    if (last && last.file === s.asset.file && last.scenes[last.scenes.length - 1] === i - 1) last.scenes.push(i);
    else out.push({ file: s.asset.file, scenes: [i] });
  });
  return out;
}

// ---------------------------------------------------------------- credits

// ---------------------------------------------------------------- the checks

