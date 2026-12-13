// ACTION (decides a script): approve or reject ONE script THROUGH THE REVIEW PAGE —
// /review?id=<script> -> review note -> "Approve + resume run" or "Reject" (+ its confirm).
// Approve dispatches the held run (the video renders and uploads). Rehearsal unless REVIEW_CONFIRM=1.
//   REVIEW_SCRIPT_ID=<uuid> REVIEW_ACTION=reject REVIEW_NOTE="why" npm run e2e:review
//   … REVIEW_CONFIRM=1 npm run e2e:review
import { test, expect } from '@playwright/test';

const ID = process.env.REVIEW_SCRIPT_ID || '';
const ACTION = process.env.REVIEW_ACTION || '';
const NOTE = process.env.REVIEW_NOTE || '';
const CONFIRM = process.env.REVIEW_CONFIRM === '1';

test.use({ video: 'on', trace: 'on' });

test(`${ACTION || '<approve|reject>'} script ${ID.slice(0, 8) || '<id>'} in Review${CONFIRM ? '' : ' (rehearsal)'}`, async ({ page }, info) => {
  test.skip(!ID || !['approve', 'reject'].includes(ACTION), 'set REVIEW_SCRIPT_ID and REVIEW_ACTION=approve|reject');
  const shot = async (label) => info.attach(label, { body: await page.screenshot({ fullPage: false }), contentType: 'image/png' });

  const before = await (await page.request.get(`/api/review?id=${encodeURIComponent(ID)}`)).json();
  const title = before?.script?.title || '';
  expect(before?.script?.status, 'the script is waiting for a decision').toBe('awaiting_review');
  await page.goto(`/review?id=${encodeURIComponent(ID)}`);
  await expect(page.getByText(title).first()).toBeVisible({ timeout: 30_000 });
  if (NOTE) await page.getByRole('textbox', { name: 'Review note' }).fill(NOTE);
  const button = page.getByRole('button', { name: ACTION === 'approve' ? /Approve \+ resume run/ : /^Reject$/ });
  await expect(button).toBeEnabled();
  await shot('1-script-open.png');
  if (!CONFIRM) { console.log(`[review] rehearsal OK: "${title}" open, "${ACTION}" ready. Nothing decided.`); return; }

  const resp = page.waitForResponse((r) => r.url().includes('/api/review') && r.request().method() === 'POST');
  await button.click();
  if (ACTION === 'reject') {
    const modal = page.locator('[role="dialog"], [role="alertdialog"]').filter({ hasText: /Reject this script/ }).first();
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: /Reject|Confirm|OK/ }).last().click();
  }
  const r = await resp;
  const body = await r.json().catch(() => ({}));
  await info.attach('decision.json', { body: JSON.stringify(body, null, 2), contentType: 'application/json' });
  expect(r.ok(), `review answered ${r.status()}: ${JSON.stringify(body).slice(0, 200)}`).toBeTruthy();
  await shot('2-decided.png');
  const after = await (await page.request.get(`/api/review?id=${encodeURIComponent(ID)}`)).json();
  console.log(`[review] "${title}" is now ${after?.script?.status}`);
  expect(after?.script?.status).toBe(ACTION === 'approve' ? 'approved' : 'rejected');
});
