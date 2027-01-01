

/** lf-meta for a staged doc: title + keyword, plus captionsBurnt when the render reported it. */
export function stagedDocMeta({ title, keyword, render = null }) {
  return { title, keyword, ...(render && typeof render.captionsBurnt === 'boolean' ? { captionsBurnt: render.captionsBurnt } : {}) };
}

