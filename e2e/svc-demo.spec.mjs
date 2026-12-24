// The TikTok app-review DEMO for Quarry Studio (issue #132, slice S10).
// Records one video of the full reviewer flow on the real site:
//   /welcome + its legal links → creator sign-in (Google, by the human) → Accounts →
//   Connect TikTok (TikTok login + consent, by the human) → upload a video → the composer
//   with every Content Sharing Guidelines item visible → Post now → My posts status →
//   Disconnect → Settings → Delete account.
//
// OPT-IN ONLY. Skipped unless SVC_DEMO=1. It lives outside e2e/tests/, so the normal
// e2e projects never match it, and it is not a *.test.mjs file, so `npm test` never runs it.
// Run it with its own config (env names are listed there):
//   SVC_DEMO=1 npx playwright test -c e2e/svc-demo.config.mjs
// Runbook: docs/runbooks/tiktok-app-quarry-studio.md, step T2.
//
// Passwords are NEVER typed by this script. Google and TikTok logins wait (up to
// SVC_DEMO_LOGIN_MIN minutes) for the human to finish them in the window.
//
// SVC_DEMO_REHEARSAL=1 is a local dry run for checking the script itself: localhost only,
// creator APIs answered with fake data, a red "REHEARSAL" banner on every page, and the
// steps that need real TikTok/Blob are skipped. Never submit a rehearsal video.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(HERE);
const DEMO_DIR = path.join(HERE, '.demo');

const env = process.env;
const DEMO = env.SVC_DEMO === '1';
const REHEARSAL = env.SVC_DEMO_REHEARSAL === '1';
const BASE = String(env.SVC_DEMO_URL || 'https://quarry-studio.vercel.app').replace(/\/+$/, '');
const minutes = (v, d) => { const n = Number(v); return (Number.isFinite(n) && n >= 0 ? n : d) * 60_000; };
const LOGIN_MS = minutes(env.SVC_DEMO_LOGIN_MIN, 10);
const WAIT_POSTED_MS = minutes(env.SVC_DEMO_WAIT_POSTED_MIN, 0);
const SLOWMO = Number.isFinite(Number(env.SVC_DEMO_SLOWMO)) && env.SVC_DEMO_SLOWMO !== '' ? Number(env.SVC_DEMO_SLOWMO) : 400;
const IS_LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE);

// Shared with the composer (one source of TikTok's exact sentences).
const { TEXT, LINKS } = await import(pathToFileURL(path.join(ROOT, 'studio/lib/svc/svc-compose.mjs')).href);

/** The step list, in order. Exported so the kit test can check the flow covers every reviewer item. */
export const DEMO_STEPS = Object.freeze([
  'Public site: /welcome and its visible legal links',
  'Sign in with Google',
  'Accounts',
  'Connect TikTok',
  'Upload a video',
  'New post: pick the video and the account',
  'Composer: every TikTok disclosure',
  'Post now',
  'My posts: status',
  'Disconnect TikTok',
  'Settings: delete account',
]);

test.skip(!DEMO, 'opt-in: set SVC_DEMO=1 to record the TikTok review demo (docs/runbooks/tiktok-app-quarry-studio.md, T2)');

const log = (s) => console.log(`[svc-demo] ${s}`);

// On-screen captions (and the rehearsal banner) on our own pages only. The caption text is
// kept in sessionStorage so it survives page loads on our origin; Google/TikTok pages show none.
function overlayScript({ rehearsal }) {
  const draw = () => {
    if (!/quarry-studio\.vercel\.app$|^localhost$|^127\.0\.0\.1$/.test(location.hostname)) return;
    const put = (id, text, css) => {
      let el = document.getElementById(id);
      if (!el) { el = document.createElement('div'); el.id = id; el.setAttribute('aria-hidden', 'true'); document.documentElement.appendChild(el); }
      el.textContent = text;
      el.style.cssText = `position:fixed;left:0;right:0;z-index:2147483647;pointer-events:none;font:600 14px/1.4 system-ui,sans-serif;text-align:center;padding:6px 12px;${css}`;
    };
    const cap = sessionStorage.getItem('svc-demo-caption');
    if (cap) put('svc-demo-caption', cap, 'bottom:0;background:rgba(17,17,22,.82);color:#fff;');
    if (rehearsal) put('svc-demo-rehearsal', 'REHEARSAL — fake data, not for TikTok', 'top:0;background:#b00020;color:#fff;');
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', draw); else draw();
  window.__svcDemoDraw = draw;
}

async function caption(page, text) {
  try {
    await page.evaluate((t) => { sessionStorage.setItem('svc-demo-caption', t); window.__svcDemoDraw && window.__svcDemoDraw(); }, text);
  } catch { /* another origin (Google / TikTok): no caption */ }
}

const onOurSite = (u) => u.origin === new URL(BASE).origin;
const linger = (page, ms = 1500) => page.waitForTimeout(REHEARSAL ? 200 : ms);

// ---------------------------------------------------------------------------
// Rehearsal only: fake creator APIs (the local server has no database and no TikTok keys).
// ---------------------------------------------------------------------------
async function rehearsalRoutes(context) {
  const C = '11111111-1111-4111-8111-111111111111';
  const POST = '33333333-3333-4333-8333-333333333333';
  const MEDIA = '44444444-4444-4444-8444-444444444444';
  const ACC = '55555555-5555-4555-8555-555555555555';
  const st = { signedIn: false, connected: false, posted: false };
  const info = { nickname: 'demo_creator', avatarUrl: '', privacyOptions: ['SELF_ONLY'], commentDisabled: false, duetDisabled: false, stitchDisabled: false, maxDurationSec: 600, canPost: true, tiktokAudited: false };
  await context.route('**/api/svc/**', async (route) => {
    const u = new URL(route.request().url());
    const m = route.request().method();
    const json = (b, s = 200) => route.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(b) });
    if (u.pathname.startsWith('/api/svc/auth/')) return route.continue(); // the real server's answer
    if (u.pathname === '/api/svc/me' && !st.signedIn) return json({ error: 'sign in at /app/sign-in' }, 401);
    if (u.pathname === '/api/svc/me') return json({ id: C, name: 'Demo Creator', email: 'creator@example.com', status: 'active', isOperator: false, limits: { media: 10, uploads30d: 30 }, tiktokAudited: false });
    if (u.pathname === '/api/svc/tiktok/accounts') {
      return st.connected
        ? json({ accounts: [{ id: ACC, platform: 'tiktok', displayName: 'demo_creator', avatarUrl: '', status: 'connected', needsReconnect: false }], configured: true, audited: false })
        : json({ accounts: [], configured: false, audited: false, notice: 'TikTok isn\u2019t set up yet' }); // the body S6 serves while the keys are unset
    }
    if (u.pathname === '/api/svc/tiktok/disconnect') { st.connected = false; return json({ ok: true, revokedAtTikTok: true, cancelledPosts: 0 }); }
    if (u.pathname === '/api/svc/tiktok/creator-info') return json(info);
    if (u.pathname === '/api/svc/media') return json({ media: [{ id: MEDIA, status: 'ready', bytes: 12_000_000, durationS: 24, createdAt: new Date().toISOString() }] });
    if (u.pathname === '/api/svc/posts' && m === 'GET') {
      return json({ posts: [{ id: POST, platform: 'tiktok', accountName: 'demo_creator', status: st.posted ? 'queued' : 'draft', label: st.posted ? 'Waiting to post' : 'Draft — not sent', reason: null, scheduledFor: st.posted ? new Date().toISOString() : null, permalink: null, composable: !st.posted, cancellable: true }] });
    }
    if (u.pathname === '/api/svc/posts' && m === 'POST') return json({ id: POST, status: 'draft' });
    if (u.pathname === `/api/svc/posts/${POST}` && m === 'GET') return json({ post: { id: POST, platform: 'tiktok', status: 'draft', label: 'Draft — not sent', reason: null, origin: 'svc', accountId: ACC, mediaId: MEDIA, hasPreview: false, durationS: 24, caption: '', scheduledFor: null, consentedAt: null, permalink: null, composable: true } });
    if (u.pathname === `/api/svc/posts/${POST}` && m === 'PATCH') { st.posted = true; return json({ ok: true, status: 'queued', scheduledFor: new Date().toISOString(), dispatched: false, notice: '' }); }
    if (u.pathname === '/api/svc/account' && m === 'DELETE') return json({ ok: true, code: 'REHEARSAL0000CODE', finished: true });
    return json({ error: 'not faked in the rehearsal' }, 404);
  });
  return st;
}

async function rehearsalCookie(context) {
  if (!env.MASTER_KEY) throw new Error('rehearsal needs MASTER_KEY = the local server\u2019s throwaway key');
  const { signSvcCookie, newSvcToken } = await import(pathToFileURL(path.join(ROOT, 'studio/lib/svc/svc-session.mjs')).href);
  const value = await signSvcCookie({ t: newSvcToken(), c: '11111111-1111-4111-8111-111111111111', x: Date.now() + 3_600_000 });
  await context.addCookies([{ name: 'qs_svc', value, url: BASE }]);
}

// ---------------------------------------------------------------------------

test('TikTok review demo: the full creator flow on Quarry Studio', async ({ playwright }, testInfo) => {
  if (REHEARSAL) expect(IS_LOCAL, 'SVC_DEMO_REHEARSAL=1 runs only against localhost (never the real site)').toBe(true);
  fs.mkdirSync(DEMO_DIR, { recursive: true });

  // A plain chrome.exe over CDP (Google refuses sign-in in a Playwright-launched browser), or a
  // Playwright Chromium for the rehearsal. Either way the demo gets its own fresh, recorded context.
  const viaCdp = Boolean(env.SVC_DEMO_CDP);
  const browser = viaCdp
    ? await playwright.chromium.connectOverCDP(env.SVC_DEMO_CDP, { slowMo: SLOWMO })
    : await playwright.chromium.launch({ headless: env.SVC_DEMO_HEADLESS === '1', slowMo: SLOWMO });
  const videoDir = testInfo.outputPath('video');
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: videoDir, size: { width: 1280, height: 720 } } });
  await context.addInitScript(overlayScript, { rehearsal: REHEARSAL });
  const fake = REHEARSAL ? await rehearsalRoutes(context) : null;
  const page = await context.newPage();
  const go = (p) => page.goto(BASE + p);
  let n = 0;
  const step = (name, fn) => test.step(name, async () => {
    n += 1;
    log(`step ${n}/${DEMO_STEPS.length}: ${name}`);
    await fn();
  });
  const skipped = [];

  try {
    // 1 ─ the product site a signed-out visitor sees, with Privacy / Terms / Data deletion visible (no menu)
    await step(DEMO_STEPS[0], async () => {
      await go('/welcome');
      await caption(page, 'Quarry Studio — the public product site (signed out)');
      await expect(page.getByText('TikTok posts are private until TikTok completes its review of Quarry Studio.').first()).toBeVisible();
      await linger(page, 2500);
      await page.mouse.wheel(0, 900); await linger(page);
      for (const [name, url] of [['Privacy', '/privacy'], ['Terms', '/terms'], ['Data deletion', '/data-deletion']]) {
        const link = page.locator('footer').getByRole('link', { name, exact: true }).first();
        await expect(link, `footer link ${name} is visible without a menu`).toBeVisible();
        await link.click();
        await page.waitForURL((u) => u.pathname === url);
        await caption(page, `${name} page, linked from the footer of every public page`);
        await linger(page, 2000);
        await page.goBack();
      }
    });

    // 2 ─ creator sign-in: tick Terms/Privacy, Continue with Google; the human signs in
    await step(DEMO_STEPS[1], async () => {
      await go('/app/sign-in');
      await caption(page, 'Sign in: agree to the Terms and Privacy Policy, then Google');
      const box = page.getByRole('checkbox');
      await box.check();
      await linger(page);
      await page.getByRole('button', { name: /Continue with Google/ }).click();
      if (REHEARSAL) {
        // the local server has no Google client: its real answer is shown, then a signed test cookie stands in
        await expect(page.locator('p[role="alert"]')).toBeVisible();
        await linger(page);
        await rehearsalCookie(context);
        fake.signedIn = true;
        await go('/app');
      } else {
        log(`sign in with Google in the window now (up to ${LOGIN_MS / 60_000} min) — the script never types a password`);
        await page.waitForURL((u) => onOurSite(u) && u.pathname.startsWith('/app') && !u.pathname.startsWith('/app/sign-in'), { timeout: LOGIN_MS });
      }
      await expect(page.getByRole('heading', { name: 'Posts', exact: true })).toBeVisible();
      await caption(page, 'Signed in: the creator\u2019s home (My posts)');
      await linger(page, 2000);
    });

    // 3 ─ Accounts
    await step(DEMO_STEPS[2], async () => {
      await page.getByRole('link', { name: 'Accounts', exact: true }).first().click();
      await page.waitForURL((u) => u.pathname === '/app/accounts');
      await caption(page, 'Accounts: connect your own TikTok account');
      await expect(page.getByRole('heading', { name: 'Accounts', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: /Connect TikTok/ })).toBeVisible();
      await linger(page, 2000);
    });

    // 4 ─ Connect TikTok: TikTok's own login and consent screen (exactly user.info.basic + video.publish)
    await step(DEMO_STEPS[3], async () => {
      const connect = page.getByRole('button', { name: /Connect TikTok/ });
      if (REHEARSAL) {
        await expect(page.getByText(/TikTok isn.t set up yet/).first()).toBeVisible();
        await expect(connect).toBeDisabled();
        log('rehearsal: reached the "TikTok isn\u2019t set up yet" state; Connect is off (no real TikTok here)');
        skipped.push(DEMO_STEPS[3]);
        fake.connected = true; // the later rehearsal steps use a pretend connected account
        await page.reload();
        return;
      }
      await expect(connect, 'Connect TikTok is on (SVC_TIKTOK_CLIENT_KEY/SECRET set on the site)').toBeEnabled();
      await connect.click();
      // first wait until the browser has really left for TikTok — the page is still on /app/accounts for a
      // moment after the click, so waiting for "back on /app/accounts" straight away returned at once (25 Dec run)
      await page.waitForURL((u) => !onOurSite(u), { timeout: 60_000 });
      log(`log in to TikTok and press Authorize in the window now (up to ${LOGIN_MS / 60_000} min). Show the consent screen with its 2 permissions for a moment.`);
      await page.waitForURL((u) => onOurSite(u) && u.pathname === '/app/accounts', { timeout: LOGIN_MS });
      await expect(page.getByRole('button', { name: 'Disconnect' }).first()).toBeVisible();
      await caption(page, 'TikTok connected: name and avatar from user.info.basic');
      await linger(page, 2500);
    });

    // 5 ─ upload a video the creator made
    await step(DEMO_STEPS[4], async () => {
      await page.getByRole('link', { name: 'Home', exact: true }).first().click();
      await page.waitForURL((u) => u.pathname === '/app');
      await caption(page, 'Upload a video you made (MP4/MOV, up to 100 MB)');
      if (REHEARSAL) { skipped.push(DEMO_STEPS[4]); await linger(page); return; } // a real upload needs the private Blob store
      const ready = page.getByText(/^Ready/);
      const before = await ready.count();
      const file = env.SVC_DEMO_VIDEO;
      if (file) {
        expect(fs.existsSync(file), `SVC_DEMO_VIDEO exists: ${file}`).toBe(true);
        await page.locator('input[type="file"][aria-label="Choose a video to upload"]').setInputFiles(file);
      } else {
        log(`press "Choose a video" and pick a video in the window (up to ${LOGIN_MS / 60_000} min)`);
      }
      await expect.poll(() => ready.count(), { timeout: LOGIN_MS, intervals: [2000] }).toBeGreaterThan(before);
      await linger(page, 2000);
    });

    // 6 ─ New post: pick the video and the TikTok account (nothing is sent to TikTok yet)
    await step(DEMO_STEPS[5], async () => {
      await page.getByRole('link', { name: 'New post' }).click();
      await page.waitForURL((u) => u.pathname === '/app/new');
      await caption(page, 'New post: choose the video and the TikTok account — nothing is sent yet');
      const media = page.locator('input[type="radio"][name="media"]');
      await expect(media.first()).toBeVisible();
      if (!(await media.first().isChecked())) await media.first().check();
      const acc = page.locator('input[type="radio"][name="account"]');
      await expect(acc.first()).toBeVisible();
      if (!(await acc.first().isChecked())) await acc.first().check();
      await linger(page);
      await page.getByRole('button', { name: /Continue to the post settings/ }).click();
      await page.waitForURL((u) => /^\/app\/compose\/[^/]+$/.test(u.pathname));
    });

    // 7 ─ the composer: every Content Sharing Guidelines item, shown one by one
    await step(DEMO_STEPS[6], async () => {
      await expect(page.getByText('Posting to TikTok as')).toBeVisible();
      await caption(page, 'Composer: posting as the TikTok nickname from creator_info (asked on every open)');
      await linger(page, 2500);
      const preview = page.getByRole('button', { name: 'Show the video' });
      if (await preview.count()) {
        await caption(page, 'Preview of the video that will be posted');
        await preview.click();
        await linger(page, 3000);
      }
      const privacy = page.locator('#tt-privacy');
      await expect(privacy, 'privacy has no default').toHaveValue('');
      await caption(page, 'Who can see this video: no default; only the options TikTok returns');
      await privacy.focus();
      await linger(page, 2000);
      for (const id of ['#tt-comment', '#tt-duet', '#tt-stitch']) await expect(page.locator(id), `${id} starts unchecked`).not.toBeChecked();
      await caption(page, 'Allow comment / Duet / Stitch: all off until the creator turns them on');
      await linger(page, 2000);
      const postBtn = page.getByRole('button', { name: 'Post now' });
      await expect(postBtn, 'Post is off until privacy is chosen').toBeDisabled();

      await caption(page, 'Commercial content disclosure: off by default');
      await expect(page.locator('#tt-commercial')).not.toBeChecked();
      await page.locator('#tt-commercial').check();
      await expect(postBtn).toHaveAttribute('title', TEXT.noneSelected);
      await caption(page, 'On with nothing ticked: Post is disabled — "' + TEXT.noneSelected + '"');
      await postBtn.hover();
      await linger(page, 2500);
      await page.locator('#tt-yourbrand').check();
      await expect(page.getByText(TEXT.labelPromotional)).toBeVisible();
      await caption(page, 'Your brand → ' + TEXT.labelPromotional);
      await linger(page, 2500);
      await page.locator('#tt-branded').check();
      await expect(page.getByText(TEXT.labelPaidPartnership)).toBeVisible();
      await expect(page.getByTestId('consent')).toHaveText(TEXT.consentBranded);
      await expect(page.getByText(TEXT.brandedPrivate).first()).toBeVisible();
      await caption(page, 'Branded content → Paid partnership; "Only me" is blocked; Branded Content Policy consent');
      await linger(page, 3500);
      await page.locator('#tt-branded').uncheck();
      await page.locator('#tt-yourbrand').uncheck();
      await page.locator('#tt-commercial').uncheck();

      await expect(page.locator('#tt-aigc')).not.toBeChecked();
      await caption(page, 'AI-generated content label: off by default');
      await page.locator('#tt-aigc').scrollIntoViewIfNeeded();
      await linger(page, 2000);

      await caption(page, 'Caption: always editable (up to 2,200 characters)');
      await page.locator('#tt-caption').fill('Posted from Quarry Studio (TikTok app review demo) #demo');
      await linger(page);

      const want = env.SVC_DEMO_PRIVACY || 'SELF_ONLY';
      await privacy.selectOption(want);
      await caption(page, 'The creator chooses who can see it (before the audit TikTok allows only "Only me")');
      await linger(page, 2000);
      const comment = page.locator('#tt-comment');
      if (await comment.isEnabled()) await comment.check();

      await caption(page, 'Scheduling is shown openly: the creator picks the time and consents now');
      await page.getByLabel('Schedule').check();
      await expect(page.locator('input[type="datetime-local"]')).toBeVisible();
      await linger(page, 2500);
      await page.getByLabel('Post now').check();

      await expect(page.getByTestId('consent')).toHaveText(TEXT.consentMusic);
      await expect(page.getByTestId('consent').locator(`a[href="${LINKS.musicUsage}"]`)).toHaveCount(1);
      await caption(page, 'Consent above the button: "' + TEXT.consentMusic + '"');
      await page.getByTestId('consent').scrollIntoViewIfNeeded();
      await linger(page, 3000);
      await expect(postBtn).toBeEnabled();
    });

    // 8 ─ Post now: the only moment anything is sent; then TikTok's processing notice
    await step(DEMO_STEPS[7], async () => {
      await caption(page, 'Nothing is sent to TikTok until the creator presses Post now');
      await page.getByRole('button', { name: 'Post now' }).click();
      await expect(page.getByText(TEXT.processing).first()).toBeVisible();
      await caption(page, 'Sent: "' + TEXT.processing + '"');
      await linger(page, 3500);
    });

    // 9 ─ My posts shows the status (the publisher polls TikTok's status/fetch)
    await step(DEMO_STEPS[8], async () => {
      await go('/app');
      await caption(page, 'My posts: each post\u2019s status in plain words');
      await expect(page.getByRole('heading', { name: 'Posts', exact: true })).toBeVisible();
      await linger(page, 2500);
      if (!REHEARSAL && WAIT_POSTED_MS > 0) {
        log(`waiting up to ${WAIT_POSTED_MS / 60_000} min for "Posted" (the publisher runs every 20 min, or at once with the dispatch token)`);
        const until = Date.now() + WAIT_POSTED_MS;
        while (Date.now() < until && !(await page.getByText('Posted', { exact: true }).count())) {
          await page.waitForTimeout(60_000);
          await page.reload();
        }
        await caption(page, (await page.getByText('Posted', { exact: true }).count()) ? 'Posted to TikTok (private: "Only me")' : 'Still waiting for TikTok');
        await linger(page, 3000);
      }
    });

    // 10 ─ Disconnect TikTok (revokes our access at TikTok)
    await step(DEMO_STEPS[9], async () => {
      await page.getByRole('link', { name: 'Accounts', exact: true }).first().click();
      await page.waitForURL((u) => u.pathname === '/app/accounts');
      await caption(page, 'Disconnect: Quarry Studio revokes its TikTok access and forgets the account');
      await linger(page, 2000);
      page.once('dialog', (d) => d.accept());
      await page.getByRole('button', { name: 'Disconnect' }).first().click();
      await expect(page.getByText(/is disconnected\./)).toBeVisible();
      await linger(page, 3000);
    });

    // 11 ─ Settings → Delete my account (type DELETE)
    await step(DEMO_STEPS[10], async () => {
      await page.getByRole('link', { name: 'Settings', exact: true }).first().click();
      await page.waitForURL((u) => u.pathname === '/app/settings');
      await caption(page, 'Settings: delete the account and every piece of data');
      await expect(page.getByRole('heading', { name: 'Delete my account' })).toBeVisible();
      await page.locator('#confirm-delete').fill('DELETE');
      await linger(page, 2000);
      if (REHEARSAL || env.SVC_DEMO_DELETE === '1') {
        await page.getByRole('button', { name: 'Delete my account' }).click();
        await expect(page.getByText('Your account is being deleted')).toBeVisible();
        await caption(page, 'Deleted: signed out, with a confirmation code and its status page');
        await linger(page, 3500);
      } else {
        log('SVC_DEMO_DELETE is not 1: the delete button was not pressed (use a test account and set it for the real video)');
        skipped.push('pressing Delete my account');
      }
    });
  } finally {
    const video = page.video();
    await context.close(); // finishes the video file
    if (video) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const dest = path.join(DEMO_DIR, `${REHEARSAL ? 'REHEARSAL-' : ''}quarry-studio-demo-${stamp}.webm`);
      try {
        await video.saveAs(dest);
        const mb = fs.statSync(dest).size / 1_048_576;
        log(`video: ${dest} (${mb.toFixed(1)} MB${mb > 50 ? ' — over TikTok\u2019s 50 MB: convert or trim it, see the runbook' : ''})`);
      } catch (e) {
        log(`could not save the video: ${e.message}`);
      }
    }
    if (skipped.length) log(`skipped: ${skipped.join('; ')}`);
    if (!viaCdp) await browser.close(); // over CDP: leave the human's Chrome alone (it is closed by hand)
  }
});
