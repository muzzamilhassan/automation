// E47: the readable text/glyph colour to put ON a filled shape. Near-black on a light fill (a beige
// accent, light ink on the dark deck), white otherwise. On the white deck every accent is darkened
// to read on white first, so its fills keep white text exactly as before.
export const ON_LIGHT = '#0F1216';
export const ON_DARK = '#FFFFFF';

export function luminance(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return null;
  const [r, g, b] = [0, 2, 4]
    .map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function onColour(fill) {
  const l = luminance(fill);
  return l != null && l > 0.45 ? ON_LIGHT : ON_DARK;
}
