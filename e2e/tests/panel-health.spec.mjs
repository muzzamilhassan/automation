// READ-ONLY health check of the live panel: every main page opens, signed in, with no crash and
// no failed API call, and every channel's 7-item readiness is reported. Changes nothing.
import { test, expect } from '@playwright/test';

const PAGES = ['/', '/channels', '/templates', '/review', '/warnings', '/videos', '/calendar', '/thumbs', '/analytics', '/tasks', '/runs', '/providers', '/settings'];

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

test('the template list offers Editorial Deck (deployed + synced)', async ({ page }, info) => {
  const r = await page.request.get('/api/templates');
  expect(r.ok(), 'templates API').toBeTruthy();
  const body = await r.json();
  const list = JSON.stringify(body);
  await info.attach('templates.json', { body: JSON.stringify(body, null, 2).slice(0, 200_000), contentType: 'application/json' });
  expect(list, 'editorial-deck is in the live template list').toContain('editorial-deck');
  await page.goto('/templates');
  await expect(page.getByText('Editorial Deck').first()).toBeVisible();
  await info.attach('templates-page.png', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
});

test('Editorial Deck has its gallery preview (poster + video)', async ({ page }, info) => {
  const r = await page.request.get('/api/template-previews');
  expect(r.ok(), 'previews API').toBeTruthy();
  const body = JSON.stringify(await r.json());
  expect(body, 'a stored preview for editorial-deck').toContain('editorial-deck');
  await page.goto('/channels/yt-bot');
  await page.getByRole('button', { name: /^Templates\b/ }).first().click();
  const card = page.getByRole('dialog').locator('article').filter({ hasText: 'Editorial Deck' }).first();
  await expect(card).toBeVisible({ timeout: 30_000 });
  await expect(card.getByText('Preview not rendered yet')).toHaveCount(0);
  await expect(card.locator('img, video').first()).toBeVisible();
  await info.attach('editorial-card.png', { body: await card.screenshot(), contentType: 'image/png' });
});

test('Today never says "Waiting for your OK" unless a script really waits at Review', async ({ page }, info) => {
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
