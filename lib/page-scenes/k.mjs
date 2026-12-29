/** Short ways to write a scene. F: film (search words, chosen Pexels film). R: a row or tag that appears at a spoken word. */
export const F = (a, b, q, pin, x = {}) => ({ s: [a, b], kind: 'film', q, ...(pin ? { pin } : {}), ...x });
export const R = (on, text, icon, x = {}) => ({ on, text, ...(icon ? { icon } : {}), ...x });
export const K = (kind, a, b, x) => ({ s: [a, b], kind, ...x });
