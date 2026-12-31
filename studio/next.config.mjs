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
      { source: '/keys', destination: '/', permanent: false },
      // 31 Dec 2026: the panel keeps only what the owner uses. An old link or
      // bookmark goes to the closest page that stayed (307, so any of them can
      // come back later). The restore point is the tag before-panel-core-2026-12-31.
      ...[
        ['/calendar', '/'], ['/tasks', '/'], ['/runs', '/'], ['/videos', '/'], ['/analytics', '/'], ['/thumbs', '/'], ['/templates', '/'], ['/templates/:rest*', '/'],
        ['/channels', '/'], ['/warnings', '/'], ['/studio', '/review'], ['/topics', '/'], ['/create', '/'], ['/styles', '/'], ['/production', '/'], ['/operations', '/'],
        ['/logs', '/'], ['/social', '/'], ['/music', '/'], ['/content', '/'], ['/network', '/'], ['/client', '/'], ['/proof', '/'],
        ['/channels/add', '/accounts'], ['/settings', '/accounts'], ['/users', '/accounts'], ['/sessions', '/accounts'], ['/providers', '/accounts'], ['/usage', '/accounts'],
      ].map(([source, destination]) => ({ source, destination, permanent: false })),
    ];
  },
};

export default nextConfig;
