// READ-ONLY health check of the live panel: every main page opens, signed in, with no crash and
// no failed API call, and every channel's 7-item readiness is reported. Changes nothing.
import { test, expect } from '@playwright/test';

const PAGES = ['/', '/accounts', '/review', '/svc-admin'];

for (const p of PAGES) {
  test(`page ${p} opens signed in, without errors`, async ({ page }, info) => {
    const crashes = [];
    const failedApi = [];
    page.on('pageerror', (e) => crashes.push(String(e.message).slice(0, 200)));
    page.on('response', (r) => {
      const u = new URL(r.url());
      if (u.pathname.startsWith('/api/') && r.status() >= 500) failedApi.push(`${r.status()} ${u.pathname}`);
    });
    const res = await page.goto(p, { waitUntil: 'domcontentloaded' });
    expect(res && res.status(), `${p} answered`).toBeLessThan(400);
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
    expect(new URL(page.url()).pathname, 'still signed in (not sent to /login)').not.toMatch(/^\/login/);
    await info.attach(`${p.replace(/\W+/g, '_') || 'home'}.png`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
    expect(crashes, `page errors on ${p}`).toEqual([]);
    expect(failedApi, `server errors on ${p}`).toEqual([]);
  });
}

test('every channel: the 7 things it needs before it may publish', async ({ page }, info) => {
  const r = await page.request.get('/api/channels/readiness');
  expect(r.ok(), 'readiness API').toBeTruthy();
  const { channels } = await r.json();
  const rows = Object.entries(channels || {}).map(([slug, rd]) => ({
    slug,
    done: (rd.items || []).filter((i) => i.ok).length,
    total: (rd.items || []).length,
    ready: !!rd.ready,
    missing: (rd.items || []).filter((i) => !i.ok).map((i) => i.label),
  }));
  const report = rows.map((x) => `${x.ready ? 'READY    ' : 'NOT READY'} ${x.slug.padEnd(20)} ${x.done}/${x.total}${x.missing.length ? '  missing: ' + x.missing.join('; ') : ''}`).join('\n');
  console.log(`\n${report}\n`);
  await info.attach('readiness.txt', { body: report, contentType: 'text/plain' });
  await info.attach('readiness.json', { body: JSON.stringify(channels, null, 2), contentType: 'application/json' });
  expect(rows.length, 'at least one channel').toBeGreaterThan(0);
});

test('the calendar shows every channel, straight from YouTube', async ({ page }) => {
  const cal = await (await page.request.get('/api/calendar')).json();
  const kinds = {};
  for (const it of cal.items || []) kinds[it.kind] = (kinds[it.kind] || 0) + 1;
  console.log(`[calendar] ${cal.channels?.length} channels, ${JSON.stringify(kinds)}, YouTube silent for: ${(cal.offline || []).join(', ') || 'none'}`);
  expect(cal.channels?.length, 'channels').toBeGreaterThan(0);
  expect(cal.offline || [], 'channels YouTube did not answer for').toEqual([]);
  expect((cal.items || []).filter((i) => i.kind === 'published').every((i) => i.url && i.studioUrl), 'every video has its links').toBeTruthy();
});

test('every channel page opens with its platforms, calendar and upload times', async ({ page }) => {
  test.setTimeout(150_000);
  const { channels } = await (await page.request.get('/api/calendar')).json();
  for (const c of channels) {
    await page.goto(`/channels/${c.slug}`);
    await expect(page.getByRole('list', { name: 'Platforms' }).getByRole('listitem'), c.slug).toHaveCount(5, { timeout: 30_000 });
    await expect(page.getByRole('button', { name: /^Today/ }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Upload times' })).toBeVisible();
  }
});

test('old addresses land on a page that stayed', async ({ page }) => {
  for (const [from, to] of [['/calendar', '/'], ['/channels', '/'], ['/videos', '/'], ['/settings', '/accounts'], ['/channels/add', '/accounts'], ['/studio', '/review']]) {
    await page.goto(from, { waitUntil: 'domcontentloaded' });
    expect(new URL(page.url()).pathname, from).toBe(to);
  }
});

test('the daily status never says "Waiting for your OK" unless a script really waits at Review', async ({ page }, info) => {
  const st = await (await page.request.get('/api/stations')).json();
  const review = await (await page.request.get('/api/review')).json();
  const waiting = new Set((review.scripts || []).map((s) => s.channel_id));
  const rows = Object.entries(st.channels || {}).map(([slug, c]) => `${slug.padEnd(20)} ${c.summary}`);
  console.log(`\n${rows.join('\n')}\n(scripts awaiting review: ${waiting.size ? [...waiting].join(', ') : 'none'})\n`);
  await info.attach('today-strips.txt', { body: rows.join('\n'), contentType: 'text/plain' });
  for (const [slug, c] of Object.entries(st.channels || {})) {
    if (/Waiting for your OK/.test(c.summary || '')) expect(waiting.has(slug), `${slug} says "Waiting for your OK" but Review has nothing for it`).toBeTruthy();
  }
});
