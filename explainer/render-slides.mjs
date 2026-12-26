// Slide posts (SL4): draws the pictures. Lives here because Remotion is installed in explainer/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** posts: [{ slides (img = file name in dir), look, label, pal, out }] → writes <out>-1.jpg … ; → [[files]] */
export async function renderSlides({ dir, posts }) {
  const { bundle } = await import('@remotion/bundler');
  const { selectComposition, renderStill, openBrowser } = await import('@remotion/renderer');
  const fonts = path.join(dir, 'fonts');
  fs.mkdirSync(fonts, { recursive: true });
  for (const f of ['montserrat-var', 'playfair-display', 'anton']) fs.copyFileSync(path.join(HERE, 'public/fonts', `${f}.ttf`), path.join(fonts, `${f}.ttf`));
  for (const f of ['serif-i', 'instr-i', 'dmsans']) fs.copyFileSync(path.join(HERE, 'remotion/slides/fonts', `${f}.ttf`), path.join(fonts, `${f}.ttf`));
  const outDir = fs.mkdtempSync(path.join(dir, '..', 'slides-bundle-'));
  const cwd = process.cwd();
  process.chdir(HERE); // Remotion keeps its browser under the current folder's node_modules
  let browser = null;
  try {
    const serveUrl = await bundle({ entryPoint: path.join(HERE, 'remotion/slides/index.tsx'), publicDir: dir, outDir, enableCaching: false });
    browser = await openBrowser('chrome');
    const all = [];
    for (const { out, ...props } of posts) {
      const files = [];
      for (let only = 0; only < props.slides.length; only++) {
        const inputProps = { ...props, only };
        const composition = await selectComposition({ serveUrl, id: 'SlideCard', inputProps, puppeteerInstance: browser });
        const output = `${out}-${only + 1}.jpg`;
        await renderStill({ serveUrl, composition, inputProps, imageFormat: 'jpeg', jpegQuality: 92, output, puppeteerInstance: browser, timeoutInMilliseconds: 60_000 });
        files.push(output);
      }
      all.push(files);
    }
    return all;
  } finally {
    await browser?.close({ silent: true });
    process.chdir(cwd);
    fs.rmSync(outDir, { recursive: true, force: true });
  }
}
