// ACTION (changes a live channel): switch a channel's video template, signed in as the owner,
// through the panel's own route (the Templates drawer was removed on 31 Dec 2026).
//   ASSIGN_CHANNEL=yt-bot ASSIGN_TEMPLATE=word-by-word npm run e2e:assign                    # rehearsal: changes nothing
//   ASSIGN_CHANNEL=yt-bot ASSIGN_TEMPLATE=word-by-word ASSIGN_CONFIRM=1 npm run e2e:assign   # does it
import { test, expect } from '@playwright/test';

const { ASSIGN_CHANNEL: SLUG = '', ASSIGN_TEMPLATE: NAME = '' } = process.env;
const CONFIRM = process.env.ASSIGN_CONFIRM === '1';

test(`switch ${SLUG || '<channel>'} to "${NAME || '<template>'}"${CONFIRM ? '' : ' (rehearsal)'}`, async ({ page }, info) => {
  test.skip(!SLUG || !NAME, 'set ASSIGN_CHANNEL and ASSIGN_TEMPLATE to run this action');
  const q = encodeURIComponent(SLUG);
  const now = async () => (await page.request.get(`/api/templates?channel=${q}`)).json();
  const list = await (await page.request.get('/api/templates')).json();
  const tpl = (list.templates || []).find((t) => t.name === NAME || t.templateId === NAME);
  expect(tpl, `"${NAME}" is in the live template list (is the panel deployed with it?)`).toBeTruthy();
  const pinnedMajor = parseInt(tpl.registry?.version, 10);
  expect(Number.isInteger(pinnedMajor), 'the template has a version').toBeTruthy();
  await info.attach('assignment-before.json', { body: JSON.stringify(await now(), null, 2), contentType: 'application/json' });
  if (!CONFIRM) {
    console.log(`[assign] rehearsal OK: "${tpl.name}" (version ${pinnedMajor}) is ready for ${SLUG}. Nothing changed (set ASSIGN_CONFIRM=1 to do it).`);
    return;
  }
  const r = await page.request.post('/api/templates/assign', { data: { channelId: SLUG, templateId: tpl.templateId, pinnedMajor } });
  const d = await r.json().catch(() => ({}));
  expect(r.ok(), `assign answered ${r.status()}: ${JSON.stringify(d.reasons || d.error || '')}`).toBeTruthy();
  if (d.warning) console.log(`[assign] warning: ${d.warning}`);

  const after = await now();
  await info.attach('assignment-after.json', { body: JSON.stringify(after, null, 2), contentType: 'application/json' });
  expect(JSON.stringify(after.assignments ?? after)).toContain(tpl.templateId);
  const rd = await (await page.request.get(`/api/channels/readiness?slug=${q}`)).json();
  const items = rd.readiness?.items || [];
  console.log(`[assign] ${SLUG} now on "${tpl.name}" (${tpl.templateId}); readiness ${items.filter((i) => i.ok).length}/${items.length}`);
  expect(rd.readiness?.ready, 'the channel is still ready to publish').toBeTruthy();
});
