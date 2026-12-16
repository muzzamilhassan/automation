// READ-ONLY check of the template catalogue as the live panel serves it (template audit step 6,
// docs/qa/template-catalogue-tidy-qa.md row 5). Every non-GET request is aborted.
//   npx playwright test -c e2e/playwright.config.mjs --project=chromium tests/catalogue
import { test, expect } from '@playwright/test';

const RETIRED = ['old-banners-storybook'];
const KEPT = ['living-images', 'cashflow-challenge-storybook', 'silicon-pulse-storybook', 'systems-diagram', 'living-map-atlas', 'money-flow-diagram', 'mr-case-files-storybook', 'paper-trail-storybook', 'editorial-deck', 'editorial-deck-dark', 'red-flags-explained', 'old-verses-storybook'];

test('the template list hides old-banners and keeps the rest (read-only)', async ({ page }, info) => {
  await page.route('**/*', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  const list = await (await page.request.get('/api/templates')).json();
  // the API lists every template; a retired one carries registry.deprecated (as the 23 Nov ones do)
  // and the panel page hides it
  const byId = Object.fromEntries((list.templates || []).map((t) => [t.templateId, t]));
  const ids = Object.keys(byId);
  for (const id of RETIRED) expect(byId[id] && byId[id].registry.deprecated, `${id} is retired`).toBe(true);
  for (const id of KEPT) expect(byId[id] && byId[id].registry.deprecated, `${id} is kept`).toBe(false);
  const ver = Object.fromEntries((list.templates || []).map((t) => [t.templateId, t.registry && t.registry.version]));
  expect(ver['red-flags-explained']).toBe('1.3.0');
  expect(ver['old-verses-storybook']).toBe('1.2.0');
  await page.goto('/templates');
  // the page really rendered the list (so the absence below means something)
  await expect(page.getByText(byId['living-images'].name).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(byId['red-flags-explained'].name).first()).toBeVisible();
  await expect(page.getByText(byId['old-banners-storybook'].name)).toHaveCount(0);
  await info.attach('templates.png', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
  console.log(`[catalogue] ${ids.length} templates listed; retired: ${RETIRED.join(', ')}; kept: ${KEPT.length}; red-flags-explained ${ver['red-flags-explained']}, old-verses ${ver['old-verses-storybook']}`);
});
