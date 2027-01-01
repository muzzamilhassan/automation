import fs from 'node:fs';
import path from 'node:path';

const fontDir = path.resolve('image-tools/fonts');

function getFontB64(filename) {
  try {
    const full = path.join(fontDir, filename);
    if (fs.existsSync(full)) {
      return fs.readFileSync(full).toString('base64');
    }
  } catch (err) {
    console.warn(`Font load error for ${filename}:`, err.message);
  }
  return '';
}

// Base64 fonts (WOFF)
const anton400B64 = getFontB64('Anton-normal-400.woff') || getFontB64('Anton-Regular.ttf');
const archivo400B64 = getFontB64('ArchivoBlack-normal-400.woff') || getFontB64('ArchivoBlack-Regular.ttf');

const oswald200B64 = getFontB64('Oswald-200.woff');
const oswald400B64 = getFontB64('Oswald-400.woff');
const oswald500B64 = getFontB64('Oswald-500.woff');
const oswald700B64 = getFontB64('Oswald-700.woff');

const playfair400B64 = getFontB64('PlayfairDisplay-normal-400.woff') || getFontB64('PlayfairDisplay-Regular.ttf');
const playfair700B64 = getFontB64('PlayfairDisplay-normal-700.woff') || getFontB64('PlayfairDisplay-Bold.ttf');
const playfair900B64 = getFontB64('PlayfairDisplay-normal-900.woff') || getFontB64('PlayfairDisplay-ExtraBold.ttf');
const playfairItalic400B64 = getFontB64('PlayfairDisplay-italic-400.woff') || getFontB64('PlayfairDisplay-MediumItalic.ttf');
const playfairItalic900B64 = getFontB64('PlayfairDisplay-italic-900.woff') || getFontB64('PlayfairDisplay-BoldItalic.ttf');

const inter400B64 = getFontB64('Inter-normal-400.woff') || getFontB64('Inter-Regular.ttf');
const inter600B64 = getFontB64('Inter-normal-600.woff') || getFontB64('Inter-SemiBold.ttf');
const inter800B64 = getFontB64('Inter-normal-800.woff') || getFontB64('Inter-ExtraBold.ttf');

export const EMBEDDED_FONTS_CSS = `
  @font-face {
    font-family: 'Anton';
    font-weight: 400;
    font-style: normal;
    src: url('data:font/woff;charset=utf-8;base64,${anton400B64}') format('woff');
  }
  @font-face {
    font-family: 'Archivo Black';
    font-weight: 400;
    font-style: normal;
    src: url('data:font/woff;charset=utf-8;base64,${archivo400B64}') format('woff');
  }
  @font-face {
    font-family: 'Oswald';
    font-weight: 200;
    font-style: normal;
    src: url('data:font/woff;charset=utf-8;base64,${oswald200B64}') format('woff');
  }
  @font-face {
    font-family: 'Oswald';
    font-weight: 400;
    font-style: normal;
    src: url('data:font/woff;charset=utf-8;base64,${oswald400B64}') format('woff');
  }
  @font-face {
    font-family: 'Oswald';
    font-weight: 500;
    font-style: normal;
    src: url('data:font/woff;charset=utf-8;base64,${oswald500B64}') format('woff');
  }
  @font-face {
    font-family: 'Oswald';
    font-weight: 700;
    font-style: normal;
    src: url('data:font/woff;charset=utf-8;base64,${oswald700B64}') format('woff');
  }
  @font-face {
    font-family: 'Playfair Display';
    font-weight: 400;
    font-style: normal;
    src: url('data:font/woff;charset=utf-8;base64,${playfair400B64}') format('woff');
  }
  @font-face {
    font-family: 'Playfair Display';
    font-weight: 700;
    font-style: normal;
    src: url('data:font/woff;charset=utf-8;base64,${playfair700B64}') format('woff');
  }
  @font-face {
    font-family: 'Playfair Display';
    font-weight: 900;
    font-style: normal;
    src: url('data:font/woff;charset=utf-8;base64,${playfair900B64}') format('woff');
  }
  @font-face {
    font-family: 'Playfair Display';
    font-weight: 400;
    font-style: italic;
    src: url('data:font/woff;charset=utf-8;base64,${playfairItalic400B64}') format('woff');
  }
  @font-face {
    font-family: 'Playfair Display';
    font-weight: 900;
    font-style: italic;
    src: url('data:font/woff;charset=utf-8;base64,${playfairItalic900B64}') format('woff');
  }
  @font-face {
    font-family: 'Inter';
    font-weight: 400;
    font-style: normal;
    src: url('data:font/woff;charset=utf-8;base64,${inter400B64}') format('woff');
  }
  @font-face {
    font-family: 'Inter';
    font-weight: 600;
    font-style: normal;
    src: url('data:font/woff;charset=utf-8;base64,${inter600B64}') format('woff');
  }
  @font-face {
    font-family: 'Inter';
    font-weight: 800;
    font-style: normal;
    src: url('data:font/woff;charset=utf-8;base64,${inter800B64}') format('woff');
  }
`;

