/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: { ignoreBuildErrors: true },
  turbopack: {
    root: '.',
  },
  // lib/data.mjs reads brands.json at runtime — make sure it ships in the
  // serverless bundle when this deploys to Vercel.
  outputFileTracingIncludes: {
    '/api/overview': ['./lib/brands.json'],
    '/api/action': ['./lib/brands.json'],
    '/api/thumbs/preview': ['./lib/fonts/**'],
  },
  async redirects() {
    // #103 — /keys retired; key operations live inline on /channels now.
    const tab = (value) => [{ type: 'query', key: 'tab', value }];
    return [
      { source: '/keys', destination: '/channels', permanent: true },
      // 31 Dec 2026: the panel keeps only what the owner uses. An old link or
      // bookmark goes to the closest page that stayed (307, so any of them can
      // come back later). The restore point is the tag before-panel-trim-2026-12-31.
      ...[
        ['/studio', '/review'], ['/topics', '/channels'], ['/create', '/calendar'],
        ['/styles', '/templates'], ['/templates/registry', '/templates'], ['/templates/registry/detail', '/templates'], ['/templates/drafts', '/templates'],
        ['/production', '/runs'], ['/operations', '/runs'], ['/logs', '/videos'], ['/social', '/analytics'], ['/music', '/channels'], ['/content', '/videos'],
        ['/usage', '/providers'], ['/network', '/channels'], ['/users', '/settings'], ['/sessions', '/settings'], ['/client', '/'], ['/proof', '/'],
      ].map(([source, destination]) => ({ source, destination, permanent: false })),
    ];
  },
};

export default nextConfig;
