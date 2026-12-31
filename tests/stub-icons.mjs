// The menu imports the panel's icon package, which is installed only inside
// studio/. The root test machine doesn't have it, and a menu test never draws
// an icon: any icon it asks for is an empty component.
import { registerHooks } from 'node:module';
import fs from 'node:fs';

const names = new Set();
for (const m of fs.readFileSync(new URL('../studio/components/shell/nav.js', import.meta.url), 'utf8').matchAll(/import\s*\{([^}]*)\}\s*from\s*'@phosphor-icons\/react'/g)) {
  for (const n of m[1].split(',')) if (n.trim()) names.add(n.trim());
}
const url = `data:text/javascript,${encodeURIComponent([...names].map((n) => `export const ${n} = () => null;`).join('\n'))}`;
registerHooks({ resolve: (spec, ctx, next) => (spec === '@phosphor-icons/react' ? { url, shortCircuit: true } : next(spec, ctx)) });
