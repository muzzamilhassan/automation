// Test-only module hooks so plain `node --test` can import the REAL
// studio/proxy.js (house pattern elsewhere is a source scan; the creator-zone
// isolation proof needs the real decision code, not its text):
//   - '@/x'          → studio/x(.js|.mjs) (the jsconfig alias)
//   - 'next/server'  → a tiny NextResponse stub (CI installs no studio deps)
// Used by tests/svc-proxy.test.mjs and tests/svc-route-isolation.test.mjs.
import { registerHooks } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const STUDIO = path.join(ROOT, 'studio');
const STUDIO_URL = pathToFileURL(STUDIO).href + '/';
const STUB = pathToFileURL(path.join(ROOT, 'tests', 'fixtures', 'next-server-stub.mjs')).href;

function aliasTarget(rest) {
  const base = path.join(STUDIO, rest);
  for (const ext of ['', '.js', '.mjs']) {
    const f = base + ext;
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return pathToFileURL(f).href;
  }
  return null;
}

// Specifiers resolved to a local stub instead of a package (CI installs no
// studio deps); tests/root-manifest-imports.test.mjs reads this list.
export const STUBBED_SPECIFIERS = new Set(['next/server']);

let registered = false;
export function registerStudioProxyHooks() {
  if (registered) return;
  registered = true;
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (STUBBED_SPECIFIERS.has(specifier)) return { url: STUB, shortCircuit: true };
      if (specifier.startsWith('@/')) {
        const url = aliasTarget(specifier.slice(2));
        if (url) return { url, format: 'module', shortCircuit: true };
      }
      const r = nextResolve(specifier, context);
      // studio/*.js is ESM (Next compiles it); say so instead of letting Node guess
      if (r.url.startsWith(STUDIO_URL) && r.url.endsWith('.js')) return { ...r, format: 'module' };
      return r;
    },
  });
}

// A NextRequest look-alike: what proxy.js reads (nextUrl, cookies.get, url).
export function fakeRequest(pathname, cookies = {}, origin = 'https://quarry-studio.vercel.app') {
  const url = new URL(pathname, origin);
  const nextUrl = new URL(url.href);
  nextUrl.clone = () => {
    const c = new URL(nextUrl.href);
    c.clone = nextUrl.clone;
    return c;
  };
  return {
    url: url.href,
    nextUrl,
    cookies: { get: (name) => (name in cookies ? { name, value: cookies[name] } : undefined) },
  };
}

// The proxy's answer reduced to what matters for access control.
export async function outcome(res) {
  if (res.headers.get('x-middleware-next') === '1') return { kind: 'next' };
  const rewrite = res.headers.get('x-middleware-rewrite');
  if (rewrite) return { kind: 'rewrite', to: new URL(rewrite).pathname };
  const loc = res.headers.get('location');
  if (loc) {
    const u = new URL(loc);
    return { kind: 'redirect', status: res.status, to: u.pathname, next: u.searchParams.get('next') };
  }
  let body = null;
  try { body = await res.clone().json(); } catch { }
  return { kind: 'json', status: res.status, error: body?.error ?? null };
}
