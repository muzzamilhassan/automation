// Minimal stand-in for 'next/server' used by tests/fixtures/studio-proxy-hooks.mjs.
// Only the NextResponse surface studio/proxy.js uses; headers mirror what
// Next itself sets so a test can tell pass / rewrite / redirect / JSON apart.
export class NextResponse extends Response {
  static next() {
    return new Response(null, { status: 200, headers: { 'x-middleware-next': '1' } });
  }
  static rewrite(url) {
    return new Response(null, { status: 200, headers: { 'x-middleware-rewrite': String(url) } });
  }
  static redirect(url, status = 307) {
    return new Response(null, { status, headers: { location: String(url) } });
  }
  static json(body, init = {}) {
    return Response.json(body, init);
  }
}
