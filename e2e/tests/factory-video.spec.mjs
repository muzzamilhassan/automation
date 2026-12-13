// ACTION (starts a real run): ask the panel's "Ask the factory" box for one video — Studio page ->
// type the sentence -> Plan it -> check the plan (channel, Documentary, topic) -> Start -> confirm.
// The script still waits for the owner's OK at Review on a gated channel.
//   FACTORY_TEXT="Make a Behind The AI Bill documentary about …" FACTORY_EXPECT_CHANNEL=yt-bot npm run e2e:factory              # rehearsal: plans, stops before Start
//   … FACTORY_CONFIRM=1 npm run e2e:factory                                                                                    # starts it
import { test, expect } from '@playwright/test';

const TEXT = process.env.FACTORY_TEXT || '';
const CHANNEL = process.env.FACTORY_EXPECT_CHANNEL || '';
const CONFIRM = process.env.FACTORY_CONFIRM === '1';

test.use({ video: 'on', trace: 'on' });

test(`ask the factory for one video${CONFIRM ? '' : ' (rehearsal)'}`, async ({ page }, info) => {
  test.skip(!TEXT || !CHANNEL, 'set FACTORY_TEXT and FACTORY_EXPECT_CHANNEL to run this action');
  const shot = async (label) => info.attach(label, { body: await page.screenshot({ fullPage: false }), contentType: 'image/png' });

  await page.goto('/studio');
  const box = page.locator('#factory-text');
  await expect(box).toBeVisible();
  await box.fill(TEXT);
  await shot('1-sentence.png');

  // the plan the server makes — nothing runs yet
  const planResp = page.waitForResponse((r) => r.url().includes('/api/factory/plan'));
  await page.getByRole('button', { name: /Plan it/ }).click();
  const plan = (await (await planResp).json()).plan;
  await info.attach('plan.json', { body: JSON.stringify(plan, null, 2), contentType: 'application/json' });
  const planBox = page.getByRole('region', { name: 'The plan' });
  await expect(planBox).toBeVisible();
  await shot('2-plan.png');
  console.log(`[factory] plan: ${plan.channelLabel} (${plan.channel}) · ${plan.lane} · "${plan.topic}" · review ${plan.reviewGate === false ? 'off' : 'on'}`);
  expect(plan.channel, 'the plan picked the right channel').toBe(CHANNEL);
  expect(plan.lane, 'a documentary (long video)').toBe('doc');

  if (!CONFIRM) { console.log('[factory] rehearsal OK — stopped before Start. Nothing ran.'); return; }

  const startResp = page.waitForResponse((r) => r.url().includes('/api/factory/start'));
  await planBox.getByRole('button', { name: /^Start$/ }).click();
  // the panel's confirm box ("Start this video?") — its role is dialog or alertdialog depending on the kit
  const modal = page.locator('[role="dialog"], [role="alertdialog"]').filter({ hasText: 'Start this video?' }).first();
  await expect(modal).toBeVisible();
  await shot('3-confirm.png');
  await modal.getByRole('button', { name: /^Start$/ }).click();
  const started = await (await startResp).json();
  await info.attach('started.json', { body: JSON.stringify(started, null, 2), contentType: 'application/json' });
  await expect(page.getByText(/Started for/)).toBeVisible({ timeout: 30_000 });
  await shot('4-started.png');
  console.log(`[factory] started: ${started.runUrl || '(no run url)'}`);
});
