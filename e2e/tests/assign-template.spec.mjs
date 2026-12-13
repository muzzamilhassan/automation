// ACTION (changes a live channel): switch a channel's video template THROUGH THE ADMIN PANEL,
// clicking exactly what the owner clicks — channel page -> Templates -> the template card ->
// "Assign & pin". Runs only when asked:
//   ASSIGN_CHANNEL=yt-bot ASSIGN_TEMPLATE="Editorial Deck" npm run e2e:assign          # rehearsal: stops before the final click
//   ASSIGN_CHANNEL=yt-bot ASSIGN_TEMPLATE="Editorial Deck" ASSIGN_CONFIRM=1 npm run e2e:assign   # does it
// Every step is screenshotted and the run is recorded on video (npm run e2e:report).
import { test, expect } from '@playwright/test';

const SLUG = process.env.ASSIGN_CHANNEL || '';
const NAME = process.env.ASSIGN_TEMPLATE || '';
const CONFIRM = process.env.ASSIGN_CONFIRM === '1';

test.use({ video: 'on', trace: 'on' });

test(`switch ${SLUG || '<channel>'} to "${NAME || '<template>'}" in the panel${CONFIRM ? '' : ' (rehearsal)'}`, async ({ page }, info) => {
  test.skip(!SLUG || !NAME, 'set ASSIGN_CHANNEL and ASSIGN_TEMPLATE to run this action');
  const shot = async (label) => info.attach(label, { body: await page.screenshot({ fullPage: false }), contentType: 'image/png' });

  // the template's id + where the channel stands before (read only)
  const list = await (await page.request.get('/api/templates')).json();
  const tpl = (list.templates || []).find((t) => t.name === NAME || t.templateId === NAME);
  expect(tpl, `"${NAME}" is in the live template list (is the panel deployed with it?)`).toBeTruthy();
  const before = await (await page.request.get(`/api/templates?channel=${encodeURIComponent(SLUG)}`)).json();
  await info.attach('assignment-before.json', { body: JSON.stringify(before, null, 2), contentType: 'application/json' });

  // 1. the channel page
  await page.goto(`/channels/${SLUG}`);
  await expect(page).toHaveURL(new RegExp(`/channels/${SLUG}`));
  await shot('1-channel-page.png');

  // 2. open its Templates drawer
  await page.getByRole('button', { name: /^Templates\b/ }).first().click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByText('Video template').first()).toBeVisible();
  await expect(drawer.getByRole('button', { name: new RegExp(tpl.name) }).first()).toBeVisible({ timeout: 30_000 });
  await shot('2-templates-drawer.png');

  // 3. pick the template card
  const card = drawer.locator('button[aria-pressed]').filter({ hasText: tpl.name }).first();
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  const assignBtn = drawer.getByRole('button', { name: /Assign & pin/ });
  await expect(assignBtn).toBeEnabled();
  await shot('3-picked.png');

  if (!CONFIRM) {
    console.log(`[assign] rehearsal OK: "${tpl.name}" picked for ${SLUG}; "Assign & pin" is ready. Nothing changed (set ASSIGN_CONFIRM=1 to do it).`);
    return;
  }

  // 4. Assign & pin — the panel's own confirmation message is the proof
  await assignBtn.click();
  await expect(drawer.getByText(new RegExp(`Assigned ${tpl.name}\\. The next long video uses v`))).toBeVisible({ timeout: 30_000 });
  await shot('4-assigned.png');

  // 5. read back: the channel's active template, and its readiness is still complete
  const after = await (await page.request.get(`/api/templates?channel=${encodeURIComponent(SLUG)}`)).json();
  await info.attach('assignment-after.json', { body: JSON.stringify(after, null, 2), contentType: 'application/json' });
  expect(JSON.stringify(after)).toContain(tpl.templateId);
  const rd = await (await page.request.get(`/api/channels/readiness?slug=${encodeURIComponent(SLUG)}`)).json();
  const done = (rd.readiness?.items || []).filter((i) => i.ok).length;
  console.log(`[assign] ${SLUG} now on "${tpl.name}" (${tpl.templateId}); readiness ${done}/${(rd.readiness?.items || []).length}`);
  expect(rd.readiness?.ready, 'the channel is still ready to publish').toBeTruthy();
});
