// FULL PANEL AUDIT (owner, 2026-12-13): every page like a real user — 3 sizes x 2 themes — with
// accessibility (axe), console/page errors, failed + slow requests, phone overflow, tap targets and a
// design-consistency count; then real clicks (tabs, menus, drawers, palette, theme, sidebar).
// READ-ONLY BY CONSTRUCTION: every non-GET request to the panel is ABORTED and logged.
//   npm run e2e:audit       (results + screenshots -> C:\Users\hp\Documents\panel-audit, outside the public repo)
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.env.AUDIT_OUT || 'C:/Users/hp/Documents/panel-audit';
const ROUTES = ['/', '/tasks', '/calendar', '/channels', '/channels/yt-bot', '/channels/add', '/runs', '/videos', '/analytics',
  '/studio', '/settings', '/review', '/topics', '/templates', '/templates/drafts', '/templates/registry',
  '/templates/registry/detail?id=editorial-deck', '/warnings', '/production', '/logs', '/social', '/music', '/create', '/thumbs',
  '/styles', '/providers', '/usage', '/users', '/sessions', '/content', '/network', '/operations', '/proof', '/client'];
const SIZES = { desktop: { width: 1440, height: 900 }, tablet: { width: 768, height: 1024 }, phone: { width: 390, height: 844 } };
const THEMES = ['dark', 'light'];
const slug = (r) => (r === '/' ? 'home' : r.replace(/^\//, '').replace(/[^a-z0-9]+/gi, '_'));
fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
const save = (name, data) => fs.writeFileSync(path.join(OUT, name), JSON.stringify(data, null, 2));

/** Read-only guard + collectors for one page. */
function watch(page) {
  const log = { consoleErrors: [], pageErrors: [], failed: [], slow: [], blockedWrites: [] };
  page.on('console', (m) => { if (m.type() === 'error') log.consoleErrors.push(m.text().slice(0, 240)); });
  page.on('pageerror', (e) => log.pageErrors.push(String(e.message).slice(0, 240)));
  // ERR_ABORTED = a prefetch/navigation the browser itself cancelled (or our write lock) — not a failure
  page.on('requestfailed', (r) => { if (!/ERR_ABORTED|BLOCKED_BY_CLIENT/.test(r.failure()?.errorText || '')) log.failed.push(`${r.failure()?.errorText} ${r.url().slice(0, 160)}`); });
  page.on('response', async (r) => {
    const u = new URL(r.url());
    if (u.hostname.includes('quarry-studio') && r.status() >= 400) log.failed.push(`${r.status()} ${r.request().method()} ${u.pathname}${u.search.slice(0, 60)}`);
    const t = r.request().timing();
    if (u.pathname.startsWith('/api/') && t && t.responseEnd > 2500) log.slow.push(`${Math.round(t.responseEnd)}ms ${u.pathname}${u.search.slice(0, 60)}`);
  });
  return log;
}
async function guard(page, log) {
  await page.route('**/*', (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (u.hostname.includes('quarry-studio') && !['GET', 'HEAD', 'OPTIONS'].includes(req.method())) {
      log.blockedWrites.push(`${req.method()} ${u.pathname}`);
      return route.abort('blockedbyclient');
    }
    return route.continue();
  });
}

/** Layout + design measurements in the page. */
async function measure(page, phone) {
  return page.evaluate((isPhone) => {
    const doc = document.documentElement;
    const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const interactive = [...document.querySelectorAll('a[href], button, input, select, textarea, [role="button"], [role="tab"], [role="link"], [tabindex]:not([tabindex="-1"])')].filter(vis);
    const small = interactive.filter((el) => { const r = el.getBoundingClientRect(); return r.width < 24 || r.height < 24; })
      .map((el) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)}" ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`);
    const overflowers = isPhone ? [...document.querySelectorAll('body *')].filter((el) => { const r = el.getBoundingClientRect(); return vis(el) && r.right > window.innerWidth + 2 && getComputedStyle(el).position !== 'fixed'; })
      .slice(0, 12).map((el) => `${el.tagName.toLowerCase()}.${String(el.className || '').split(' ').slice(0, 2).join('.')} right=${Math.round(el.getBoundingClientRect().right)}`) : [];
    const texts = [...document.querySelectorAll('body *')].filter((el) => vis(el) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
    const sizes = {}; const colors = {}; const weights = {}; const families = {};
    for (const el of texts) { const s = getComputedStyle(el); sizes[s.fontSize] = (sizes[s.fontSize] || 0) + 1; colors[s.color] = (colors[s.color] || 0) + 1; weights[s.fontWeight] = (weights[s.fontWeight] || 0) + 1; families[s.fontFamily.split(',')[0]] = (families[s.fontFamily.split(',')[0]] || 0) + 1; }
    const tinyText = texts.filter((el) => parseFloat(getComputedStyle(el).fontSize) < 12).length;
    return {
      horizontalScroll: doc.scrollWidth > doc.clientWidth + 2, scrollWidth: doc.scrollWidth, pageHeight: doc.scrollHeight,
      h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim().slice(0, 60)),
      interactiveCount: interactive.length, smallTargets: small.length, smallTargetSamples: small.slice(0, 10), overflowers,
      textNodes: texts.length, tinyText, fontSizes: sizes, textColors: colors, fontWeights: weights, fontFamilies: families,
      emptyStates: [...document.querySelectorAll('body *')].filter((el) => vis(el) && /no (data|results|items|videos)|nothing (here|yet)|couldn.t load|failed to load|error/i.test(el.textContent || '') && el.children.length === 0).slice(0, 8).map((el) => el.textContent.trim().slice(0, 90)),
    };
  }, phone);
}

for (const theme of THEMES) {
  for (const [sizeName, viewport] of Object.entries(SIZES)) {
    test.describe(`${theme} · ${sizeName}`, () => {
      test.use({ viewport, colorScheme: theme });
      for (const route of ROUTES) {
        test(`${route}`, async ({ page }) => {
          test.setTimeout(90_000);
          await page.addInitScript((t) => { try { localStorage.setItem('theme', t); } catch {} }, theme);
          const log = watch(page);
          await guard(page, log);
          const t0 = Date.now();
          const res = await page.goto(route, { waitUntil: 'domcontentloaded' });
          const domMs = Date.now() - t0;
          await page.waitForLoadState('networkidle', { timeout: 25_000 }).catch(() => {});
          await page.waitForTimeout(800);
          const settledMs = Date.now() - t0;
          const m = await measure(page, sizeName === 'phone');
          let axe = null;
          if (sizeName !== 'tablet') {
            const a = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze().catch((e) => ({ error: String(e.message).slice(0, 120) }));
            axe = a.error ? a : a.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, samples: v.nodes.slice(0, 3).map((n) => ({ target: n.target.join(' '), summary: (n.failureSummary || '').slice(0, 220) })) }));
          }
          const shot = `shots/${theme}-${sizeName}-${slug(route)}.png`;
          await page.screenshot({ path: path.join(OUT, shot), fullPage: true });
          save(`page-${theme}-${sizeName}-${slug(route)}.json`, { route, theme, size: sizeName, status: res?.status(), finalUrl: page.url(), domMs, settledMs, ...log, ...m, axe, shot });
          expect(res?.status() ?? 0).toBeLessThan(500);
        });
      }
    });
  }
}

test.describe('real-user interactions (dark · desktop)', () => {
  test.use({ viewport: SIZES.desktop, colorScheme: 'dark' });
  const results = [];
  test.afterAll(() => save('interactions.json', results));

  for (const route of ROUTES) {
    test(`clicks on ${route}`, async ({ page }) => {
      test.setTimeout(150_000);
      const log = watch(page);
      await guard(page, log);
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
      const steps = [];
      const errsBefore = () => log.pageErrors.length + log.consoleErrors.length;
      const step = async (label, fn) => {
        const e0 = errsBefore();
        const w0 = log.blockedWrites.length;
        let ok = true; let note = '';
        try { await fn(); } catch (e) { ok = false; note = String(e.message).split('\n')[0].slice(0, 160); }
        await page.waitForTimeout(400);
        steps.push({ label, ok, note, newErrors: errsBefore() - e0, wouldWrite: log.blockedWrites.slice(w0) });
      };
      // tabs
      const tabs = page.getByRole('tab');
      for (let i = 0; i < Math.min(await tabs.count(), 12); i++) {
        const name = ((await tabs.nth(i).textContent()) || '').trim().slice(0, 30);
        await step(`tab "${name}"`, () => tabs.nth(i).click({ timeout: 4000 }));
      }
      // menus / disclosures
      const toggles = page.locator('[aria-expanded="false"]:visible');
      for (let i = 0; i < Math.min(await toggles.count(), 10); i++) {
        const el = toggles.nth(i);
        const name = ((await el.getAttribute('aria-label')) || (await el.textContent()) || '').trim().slice(0, 30);
        await step(`open "${name}"`, async () => { await el.click({ timeout: 4000 }); await page.keyboard.press('Escape'); });
      }
      if (route === '/') {
        await step('command palette (Ctrl+K) + search "yt"', async () => {
          await page.keyboard.press('Control+k');
          await page.getByRole('dialog').first().waitFor({ timeout: 4000 });
          await page.keyboard.type('yt');
          await page.waitForTimeout(500);
          await page.keyboard.press('Escape');
        });
        await step('theme toggle', async () => { await page.getByRole('button', { name: /theme|dark|light/i }).first().click({ timeout: 4000 }); await page.waitForTimeout(300); await page.getByRole('button', { name: /theme|dark|light/i }).first().click({ timeout: 4000 }); });
        await step('keyboard: Tab x15 shows a visible focus ring', async () => {
          const rings = [];
          for (let k = 0; k < 15; k++) {
            await page.keyboard.press('Tab');
            rings.push(await page.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return 'body'; const s = getComputedStyle(a); return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none' ? 'ring' : `NO RING ${a.tagName.toLowerCase()} "${(a.textContent || '').trim().slice(0, 20)}"`; }));
          }
          const missing = rings.filter((r) => r.startsWith('NO RING'));
          if (missing.length) throw new Error(`${missing.length}/15 focused elements had no visible ring: ${missing.slice(0, 4).join(' | ')}`);
        });
      }
      if (route === '/channels/yt-bot') {
        for (const name of ['Edit channel', 'Schedule', 'Templates', 'Thumbnails', 'Voice', 'API keys', 'AI routing']) {
          await step(`drawer "${name}"`, async () => {
            await page.getByRole('button', { name: new RegExp(`^${name}\\b`) }).first().click({ timeout: 5000 });
            await page.getByRole('dialog').first().waitFor({ timeout: 8000 });
            await page.waitForTimeout(1200);
            await page.screenshot({ path: path.join(OUT, `shots/drawer-${name.replace(/\W+/g, '_')}.png`) });
            await page.keyboard.press('Escape');
            await page.waitForTimeout(400);
          });
        }
      }
      await page.screenshot({ path: path.join(OUT, `shots/after-clicks-${slug(route)}.png`), fullPage: true });
      results.push({ route, steps, pageErrors: log.pageErrors, consoleErrors: log.consoleErrors.slice(0, 10), failed: log.failed.slice(0, 10), blockedWrites: log.blockedWrites });
    });
  }
});
