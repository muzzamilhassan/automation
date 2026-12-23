// #132 public service, slice S10 (the TikTok review kit): keeps the kit honest.
//   - docs/qa/svc-public-service-qa.md has exactly one row per SVC-1..40, a valid status, a
//     summary that matches the rows, and every test file / test name it cites really exists;
//   - e2e/svc-demo.spec.mjs is opt-in (SVC_DEMO=1), outside the default e2e projects and
//     `npm test`, never types a password, and walks the reviewer flow with S7's selectors;
//   - docs/runbooks/tiktok-app-quarry-studio.md names the exact TikTok settings, lists every
//     SVC_* setting the code reads, and holds no secrets or email addresses (the repo is public).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const QA = read('docs/qa/svc-public-service-qa.md');
const DEMO = read('e2e/svc-demo.spec.mjs');
const DEMO_CONFIG = read('e2e/svc-demo.config.mjs');
const E2E_CONFIG = read('e2e/playwright.config.mjs');
const RUNBOOK = read('docs/runbooks/tiktok-app-quarry-studio.md');
const STATUSES = new Set(['PASS', 'PENDING-OWNER', 'GAP']);

function rows() {
  const out = new Map();
  const section = QA.slice(QA.indexOf('## Rows'), QA.indexOf('## S10 additions'));
  for (const line of section.split(/\r?\n/)) {
    const m = /^\| (SVC-\d+) \|/.exec(line);
    if (!m) continue;
    const cells = line.split(' | ');
    const status = cells[cells.length - 1].replace(/\s*\|\s*$/, '').trim();
    assert.ok(!out.has(m[1]), `${m[1]} has one row only`);
    out.set(m[1], { line, status });
  }
  return out;
}

test('S10 QA: exactly one row per SVC-1..40, each with PASS, PENDING-OWNER or GAP', () => {
  const r = rows();
  for (let i = 1; i <= 40; i++) {
    const row = r.get(`SVC-${i}`);
    assert.ok(row, `SVC-${i} has a row`);
    assert.ok(STATUSES.has(row.status), `SVC-${i} status "${row.status}" is one of ${[...STATUSES].join(', ')}`);
  }
  assert.equal(r.size, 40, 'no rows for criteria that do not exist');
});

test('S10 QA: the summary counts match the rows, and every GAP is named in the summary', () => {
  const r = rows();
  const count = (s) => [...r.values()].filter((x) => x.status === s).length;
  for (const s of STATUSES) {
    const m = new RegExp(`^\\| ${s} \\| (\\d+) \\|`, 'm').exec(QA);
    assert.ok(m, `summary has a ${s} line`);
    assert.equal(Number(m[1]), count(s), `summary ${s} count`);
  }
  const summary = QA.slice(QA.indexOf('## Summary'), QA.indexOf('## Rows'));
  for (const [id, row] of r) if (row.status !== 'PASS') assert.ok(new RegExp(`${id}\\b`).test(summary), `${id} (${row.status}) is named in the summary`);
});

test('S10 QA: every cited test file exists and every quoted test name is in that file', () => {
  const cite = /`(tests\/[\w.-]+\.test\.mjs)`((?:\s*"[^"]+")*)/g;
  let files = 0;
  let names = 0;
  for (const m of QA.matchAll(cite)) {
    const file = path.join(ROOT, m[1]);
    assert.ok(fs.existsSync(file), `${m[1]} exists`);
    files++;
    const src = fs.readFileSync(file, 'utf8');
    for (const q of m[2].matchAll(/"([^"]+)"/g)) {
      assert.ok(src.includes(q[1]), `${m[1]} has a test named like "${q[1]}"`);
      names++;
    }
  }
  assert.ok(files >= 60 && names >= 80, `the QA file cites real tests (files ${files}, names ${names})`);
  for (const [id, row] of rows()) {
    if (row.status === 'PASS' && id !== 'SVC-40') assert.match(row.line, /`tests\/[\w.-]+\.test\.mjs` "/, `${id} is PASS, so it cites at least one named test`);
  }
});

test('S10 demo: opt-in only — skipped without SVC_DEMO=1, outside the default e2e projects and npm test', () => {
  assert.match(DEMO, /const DEMO = env\.SVC_DEMO === '1';/);
  assert.match(DEMO, /test\.skip\(!DEMO, /);
  const demoPath = path.join(ROOT, 'e2e', 'svc-demo.spec.mjs').split(path.sep).join('/');
  const matches = [...E2E_CONFIG.matchAll(/testMatch:\s*\/((?:\\\/|[^/])+)\//g)].map((m) => new RegExp(m[1]));
  assert.ok(matches.length >= 2, 'the default config has project testMatch rules');
  for (const re of matches) assert.ok(!re.test(demoPath), `default project ${re} does not pick up the demo`);
  assert.ok(!/testMatch:\s*\/[^/]*svc-demo/.test(E2E_CONFIG), 'the default config never names the demo');
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts.test, 'node --test "tests/**/*.test.mjs"', 'npm test only runs tests/**/*.test.mjs');
  assert.ok(!/\.test\.mjs$/.test(demoPath) && !demoPath.includes('/tests/'), 'the demo is not an npm test file');
  for (const [name, cmd] of Object.entries(pkg.scripts)) assert.ok(!/svc-demo/.test(cmd), `npm script ${name} does not run the demo`);
  assert.match(DEMO_CONFIG, /testMatch: \/svc-demo\\\.spec\\\.mjs\$\//, 'the demo has its own config matching only the demo');
  assert.match(DEMO_CONFIG, /video: \{ mode: 'on'/, 'the demo config records video');
  assert.match(DEMO, /recordVideo: \{ dir: videoDir/, 'the demo records its own context');
  assert.match(DEMO_CONFIG, /retries: 0/, 'a real login or post is never replayed');
});

test('S10 demo: never types a password; Google and TikTok wait for the human', () => {
  assert.ok(!/(?:fill|type|press|pressSequentially|locator|getBy\w+)\([^)]*password/i.test(DEMO), 'no password field is touched');
  assert.ok(!/PASSWORD/.test(DEMO), 'reads no *PASSWORD env');
  assert.ok(!/accounts\.google\.com[^'"]*['"]\)\.fill|tiktok\.com[^'"]*['"]\)\.fill/.test(DEMO), 'fills nothing on Google or TikTok');
  const waits = DEMO.match(/waitForURL\([^;]*timeout: LOGIN_MS/g) || [];
  assert.equal(waits.length, 2, 'two human waits: Google sign-in and TikTok consent');
  assert.match(DEMO, /expect\(IS_LOCAL, 'SVC_DEMO_REHEARSAL=1 runs only against localhost/, 'the fake-data rehearsal can never run on the real site');
  assert.match(DEMO, /REHEARSAL — fake data, not for TikTok/, 'rehearsal videos are visibly marked');
  assert.match(DEMO, /env\.SVC_DEMO_DELETE === '1'/, 'the real delete needs its own switch');
});

test('S10 demo: walks the whole reviewer flow with S7\'s stable selectors and TikTok\'s exact texts', () => {
  for (const step of ['/welcome', 'Sign in with Google', 'Accounts', 'Connect TikTok', 'Upload a video', 'Composer', 'Post now', 'My posts', 'Disconnect TikTok', 'delete account']) {
    assert.ok(DEMO.includes(step), `the demo has the step "${step}"`);
  }
  for (const sel of ['#tt-privacy', '#tt-comment', '#tt-duet', '#tt-stitch', '#tt-commercial', '#tt-yourbrand', '#tt-branded', '#tt-aigc', '#tt-caption', "getByTestId('consent')", "name: 'Post now'", "getByLabel('Schedule')", '#confirm-delete']) {
    assert.ok(DEMO.includes(sel), `the demo uses ${sel}`);
  }
  for (const t of ['TEXT.noneSelected', 'TEXT.labelPromotional', 'TEXT.labelPaidPartnership', 'TEXT.brandedPrivate', 'TEXT.consentBranded', 'TEXT.consentMusic', 'TEXT.processing', 'LINKS.musicUsage']) {
    assert.ok(DEMO.includes(t), `the demo checks ${t} from svc-compose.mjs`);
  }
  // the selectors exist in the product
  const ui = read('studio/components/svc/TikTokOptions.js') + read('studio/components/svc/Composer.js') + read('studio/app/app/settings/page.js');
  for (const id of ['tt-privacy', 'tt-comment', 'tt-duet', 'tt-stitch', 'tt-commercial', 'tt-yourbrand', 'tt-branded', 'tt-aigc', 'tt-caption', 'data-testid="consent"', 'confirm-delete']) {
    assert.ok(ui.includes(id), `the product still has ${id}`);
  }
});

test('S10 runbook: the exact TikTok settings, the doc sources, and the support-email TODO', () => {
  for (const s of [
    'https://quarry-studio.vercel.app/api/svc/tiktok/callback',
    'https://quarry-studio.vercel.app/api/svc/tiktok/webhook',
    '`user.info.basic`', '`video.publish`', 'authorization.removed',
    'SVC_TIKTOK_ENV', '`sandbox`', 'SVC_TIKTOK_PKCE', 'SVC_TIKTOK_AUDITED', 'SVC_VERIFY_FILES',
    'https://developers.tiktok.com/doc/app-review-guidelines',
    'https://developers.tiktok.com/doc/content-sharing-guidelines',
    'https://developers.tiktok.com/doc/add-a-sandbox',
    'https://developers.tiktok.com/doc/content-posting-api-reference-direct-post',
    'read 2026-12-23',
    'TODO (owner)',
    'e2e/svc-demo.spec.mjs',
  ]) assert.ok(RUNBOOK.includes(s), `runbook mentions ${s}`);
  // the code's redirect is the one the runbook gives
  assert.ok(read('studio/lib/svc/tiktok-api.mjs').includes("'https://quarry-studio.vercel.app/api/svc/tiktok/callback'"));
});

test('S10 runbook: every SVC_* setting the code reads is in the settings table', () => {
  const files = [
    ...fs.readdirSync(path.join(ROOT, 'studio/lib/svc')).filter((f) => f.endsWith('.mjs')).map((f) => `studio/lib/svc/${f}`),
    'studio/proxy.js', 'lib/social/svc-publish.mjs', 'scripts/svc-cleanup.mjs',
    '.github/workflows/social-publish.yml', '.github/workflows/svc-cleanup.yml',
  ];
  const names = new Set();
  for (const f of files) for (const m of read(f).matchAll(/(?:env\??\.|vars\.|secrets\.)(SVC_[A-Z0-9_]+)/g)) names.add(m[1]);
  assert.ok(names.size >= 20, `found the svc settings (${names.size})`);
  const table = RUNBOOK.slice(RUNBOOK.indexOf('## 9.'), RUNBOOK.indexOf('## 10.'));
  for (const n of names) assert.ok(table.includes(`\`${n}\``), `${n} is in the runbook's settings table`);
});

test('S10 runbook and QA file: no secrets and no email addresses (the repo is public)', () => {
  for (const [name, text] of [['runbook', RUNBOOK], ['QA file', QA], ['demo spec', DEMO], ['demo config', DEMO_CONFIG]]) {
    const emails = (text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/g) || []).filter((e) => !/@example\.com$/.test(e));
    assert.deepEqual(emails, [], `${name} has no email address`);
    assert.ok(!/vercel_blob_rw_[A-Za-z0-9]|ghp_[A-Za-z0-9]{10}|github_pat_|sk-[A-Za-z0-9]{10}|AIza[0-9A-Za-z_-]{20}/.test(text), `${name} has no token`);
  }
});
