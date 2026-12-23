// M3 — offline end to end (SP2, SP5, SP6, SP23, SP24): the REAL yt-deepdive.mjs, generate-only, spawned twice with the
// same mocked writer, store, fact pack and model — once with the channel's hookConcepts unset, once 'shadow'. The saved
// record and every writer prompt must be identical except the added story_plan; the off run makes no story-plan call
// and logs nothing. Then the resume of the stored record writes story-plan.json and renders the same chapters.
// Harness shape: tests/review-seams.test.mjs (module-loader redirects, sandbox cwd).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SLUG = 'quotequarry';
const TODAY = new Date().toISOString().slice(0, 10);
const NOT_TODAY_NAME = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][(new Date().getUTCDay() + 1) % 7];
const href = (p) => JSON.stringify(pathToFileURL(p).href);

const PACK = {
  sources: [{ url: 'https://en.wikipedia.org/wiki/TOTP', title: 'TOTP' }],
  facts: [
    { n: 1, text: 'TOTP derives the code from a shared secret and the current time.', source: 0 },
    { n: 2, text: 'The default time step is 30 seconds.', source: 0 },
    { n: 3, text: 'The default code length is 6 digits.', source: 0 },
  ],
  corpus: 'TOTP derives the code from a shared secret and the current time. The default time step is 30 seconds. Google Authenticator.',
};
const EPISODE = {
  title: 'The Code That Needs No Internet',
  intro: 'Your phone is offline. The code still works. Here is why.',
  chapters: Array.from({ length: 8 }, (_, i) => ({ title: `PART ${i + 1}`, text: `Chapter ${i + 1} narration about the shared secret and the current time, exactly the stored words.`, ...(i === 0 ? { key_line: 'the shared secret and the current time' } : {}) })),
  outro: 'Follow for more.',
};
const C = (technique, audio, over = {}) => ({ technique, audio, visual: { kind: 'stock_photo', scene_type: 'title', subject: 'a phone in airplane mode', must_show: ['airplane mode'] }, onscreen_text: { text: 'NO INTERNET', at_word: 'internet' }, promise: 'explain how the code works without internet', payoff: { fact_ids: ['F1', 'F2'], chapter: 1 }, title_angle: 'How the code works with no internet', thumb_text: 'NO INTERNET?', fact_ids: ['F1'], ...over });
const PLAN_REPLY = JSON.stringify({
  concepts: [
    C('contradiction', 'Your phone has no internet at all. You open the app, and a fresh code appears anyway. It still works.'),
    C('question', 'How does a code work when your phone has no internet? The answer is already inside the phone.'),
    C('mystery', 'No message and no signal reached the phone. So who sent this code?', { promise: 'reveal who makes the code', title_angle: 'Who sends the code?', thumb_text: 'WHO SENT IT?', onscreen_text: { text: 'WHO SENT IT?' }, payoff: { fact_ids: ['F9'], chapter: 1 } }),
    C('unexpected_fact', 'That code is just the time. The default time step is 30 seconds, so the code works with no internet.', { visual: { kind: 'ai_image_illustrative', scene_type: 'title', subject: 'x' } }),
  ],
  beats: [{ chapter: 0, purpose: 'hook_contradiction', kind_hint: 'stock_photo', fact_ids: ['F1'] }, { chapter: 1, purpose: 'payoff', question: 'who makes the code?', kind_hint: 'text_card', fact_ids: ['F1', 'F2'] }],
});
const JUDGE_REPLY = JSON.stringify({ ranking: ['h2', 'h1'], concepts: { h2: { quote: 'How does a code work', clear: 'yes', curious: 'yes', credible: 'yes', relevant: 'yes', picture: 'no' }, h1: { quote: 'It still works', clear: 'yes' } } });

const REC = "import { appendFileSync } from 'node:fs'; const LOG = process.env.PIPELINE_SPY_LOG; function rec(mod, fn, args) { try { appendFileSync(LOG, JSON.stringify({ mod, fn, args }) + '\\n'); } catch {} }";
const SPIES = {
  'spy-engine.mjs': [REC,
    "export async function callScriptBrain(o = {}) { rec('engine', 'callScriptBrain', { prompt: o.prompt }); if (/web-search phrases/.test(o.prompt)) return { ok: false, error: 'no queries' }; return { ok: true, provider: 'spy', walk: 1, parsed: JSON.parse(process.env.E2E_EPISODE_JSON) }; }",
    'export async function fetchBrainContext() { return null; }', 'export function brainContextSection() { return ""; }',
    'export function registryThresholds() { return { variation: 0.82, crossChannel: 0.9, financeGated: false }; }',
    'export async function renderYouTubeThumbnail() { rec("engine", "renderYouTubeThumbnail", {}); return Buffer.from("thumb"); }',
    'export async function resolveTemplateId() { return null; }', 'export function thumbDesignFor() { return null; }',
    "export function scriptGenRouting() { return { async resolveCapability() { return [{ providerId: 'gemini' }, { providerId: 'groq' }]; } }; }",
    'export default callScriptBrain;'].join('\n'),
  'spy-ai.mjs': [REC,
    'export async function routeAndCall(cap, o = {}) {',
    '  const routes = o.injected && o.injected.routing ? (await o.injected.routing.resolveCapability(cap, o.slug)).map((r) => r.providerId) : null;',
    "  rec('ai', 'routeAndCall', { cap, jobId: o.jobId, timeoutMs: o.timeoutMs, routes });",
    "  if (/:plan$/.test(o.jobId)) return { ok: true, content: process.env.E2E_PLAN_REPLY, usage: { provider: 'gemini', model: 'g' }, attempts: [{ provider: 'gemini', ok: true }] };",
    "  if (/:judge$/.test(o.jobId)) return { ok: true, content: process.env.E2E_JUDGE_REPLY, usage: { provider: routes ? routes[0] : 'gemini', model: 'j' }, attempts: [] };",
    "  return { ok: false, error: 'unexpected call ' + o.jobId, attempts: [] };",
    '}', 'export default routeAndCall;'].join('\n'),
  // a calm, readable usage ledger (E2E_LEDGER=tight → Groq's day is used up); the scripts history is empty
  'spy-db.mjs': [REC, 'export const db = { async unsafe(text, params) { rec("db", "unsafe", { text: String(text).slice(0, 40), params }); if (/usage_events/.test(text)) return [{ recent_fails: 0, groq_today: process.env.E2E_LEDGER === "tight" ? 95 : 5 }]; return []; } };',
    'export const dbReady = true; export async function closeDb() { return false; } export function dbUnavailable() { return null; }'].join('\n'),
  'spy-factpack.mjs': `export * from ${href(path.join(ROOT, 'lib', 'fact-pack.mjs'))};\nexport async function buildFactPack() { return JSON.parse(process.env.E2E_PACK_JSON); }`,
  'spy-store-gen.mjs': [REC, `import { makeScriptStore } from ${href(path.join(ROOT, 'studio', 'lib', 'script-store.mjs'))};`,
    'const client = async (sql, params) => { const s = String(sql).replace(/\\s+/g, " ").trim(); if (/^(CREATE|ALTER) /.test(s)) return []; if (s.startsWith("INSERT INTO scripts ")) return [{ id: params[0] }]; if (s.startsWith("INSERT INTO script_")) return [{ id: 1 }]; return []; };',
    'const real = makeScriptStore({ dbClient: client });',
    "const store = { async saveScript(f) { rec('store', 'saveScript', f); return real.saveScript(f); }, async latestApprovedForJob() { return { ok: true, script: null }; }, async latestApproved() { return { ok: true, script: null }; }, async markConsumed() { return { ok: true }; } };",
    'export async function getScriptStore() { return store; } export default getScriptStore;'].join('\n'),
  'spy-store-resume.mjs': [REC,
    "const ROW = { id: 'doc-1', status: 'approved', channel_id: 'quotequarry', job_id: 'held-1', kind: 'doc', slot_idx: 0, slot_date: '2026-10-30', title: 'Stored', full_render_input: JSON.parse(process.env.E2E_STORED_JSON) };",
    "const store = { async saveScript() { throw new Error('SAVE FORBIDDEN'); }, async latestApprovedForJob(j) { return { ok: true, script: j === 'held-1' ? ROW : null }; }, async latestForJob() { return { ok: true, script: null }; }, async latestApproved() { return { ok: true, script: ROW }; }, async markConsumed(id, v) { rec('store', 'markConsumed', { id, v }); return { ok: true, id }; } };",
    'export async function getScriptStore() { return store; } export default getScriptStore;'].join('\n'),
  'spy-music.mjs': 'export async function pickApprovedTrack() { return null; } export async function pickMusicTrack() { return null; }',
  'spy-trend.mjs': 'export async function researchTrend() { return { videos: [{ title: "wave-doc-seed", views: 12345, tags: ["quotes"] }], hotKeywords: ["kw"] }; } export default researchTrend;',
  'spy-dup.mjs': 'export async function recentUploadTitles() { return []; } export function findDup() { return null; }',
  'spy-intents.mjs': [REC,
    "export async function uploadWithIntent(o = {}) { rec('intents', 'uploadWithIntent', { title: o.title }); return process.env.E2E_RESUME ? { ok: true, videoId: 'vid-1' } : (() => { throw new Error('UPLOAD FORBIDDEN'); })(); }",
    'export async function getUploadIntentStore() { return process.env.E2E_RESUME ? {} : null; } export async function recoverOpenIntents() { return { outcomes: [] }; }',
    'export function makeFindByTitle() { return async () => null; } export async function oauthAccessToken() { return "t"; } export function slotISOOnDate() { return null; }',
    `export { nextFutureSlotISO } from ${href(path.join(ROOT, 'lib', 'upload-intents.mjs'))};`, 'export default uploadWithIntent;'].join('\n'),
  'spy-google.mjs': 'export const google = { auth: { OAuth2: class { setCredentials() {} } }, youtube() { return { thumbnails: { set: async () => { throw new Error("offline"); } }, commentThreads: { insert: async () => { throw new Error("offline"); } } }; } }; export default google;',
  'spy-cp.mjs': [REC, "import { readFileSync } from 'node:fs'; import * as real from 'node:child_process';",
    'export function execFileSync(cmd, args = [], opts = {}) { let txt = null; try { if (String(args[1] || "").endsWith(".txt")) txt = readFileSync(String(args[1]), "utf8"); } catch {} rec("cp", "execFileSync", { txt }); return (opts && opts.encoding) === "utf8" ? "5.0" : ""; }',
    'export const spawnSync = real.spawnSync; export default { execFileSync, spawnSync };'].join('\n'),
  'spy-clips.mjs': 'export async function getTopicClip() { return { file: "stub-clip.mp4", start: 0, maxDur: 12, id: 1 }; } export default getTopicClip;',
};
const BASENAME = { 'youtube-engine.mjs': 'spy-engine.mjs', 'ai-adapter.mjs': 'spy-ai.mjs', 'db.mjs': 'spy-db.mjs', 'fact-pack.mjs': 'spy-factpack.mjs', 'script-store.mjs': 'STORE', 'music-engine.mjs': 'spy-music.mjs', 'trend-research.mjs': 'spy-trend.mjs', 'dup-gate.mjs': 'spy-dup.mjs', 'upload-intents.mjs': 'spy-intents.mjs', 'youtube-clips.mjs': 'spy-clips.mjs' };

function loaderSource(sandboxHref, store) {
  const map = Object.fromEntries(Object.entries(BASENAME).map(([k, v]) => [k, `${sandboxHref}/${v === 'STORE' ? store : v}`]));
  return [
    "import { registerHooks } from 'node:module';",
    `const MAP = ${JSON.stringify(map)};`,
    `const GOOGLE = ${JSON.stringify(`${sandboxHref}/spy-google.mjs`)}; const CP = ${JSON.stringify(`${sandboxHref}/spy-cp.mjs`)};`,
    'registerHooks({ resolve(specifier, context, next) {',
    '  const parent = String((context && context.parentURL) || "");',
    '  if (specifier === "node:child_process") return /\\/yt-deepdive\\.mjs$/.test(parent) ? { url: CP, shortCircuit: true } : next(specifier, context);',
    '  if (specifier === "googleapis") return { url: GOOGLE, shortCircuit: true };',
    '  if (/^file:/.test(specifier) || /\\/spy-[a-z-]+\\.mjs$/.test(parent)) return next(specifier, context);',
    '  const base = specifier.split("/").pop();',
    // the story plan's own seams from any parent; everything else only from the lane itself (like review-seams)
    '  const any = ["ai-adapter.mjs", "db.mjs", "fact-pack.mjs", "youtube-engine.mjs"].includes(base);',
    '  if (MAP[base] && specifier.startsWith(".") && (any || /\\/yt-deepdive\\.mjs$/.test(parent))) return { url: MAP[base], shortCircuit: true };',
    '  return next(specifier, context);',
    '} });',
  ].join('\n');
}

const readJsonl = (p) => { try { return fs.readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };

function runLane({ hookConcepts, resume = false, stored = null, env = {} } = {}) {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'm3-e2e-'));
  const spyLog = path.join(sandbox, 'spy.jsonl');
  try {
    const runDir = path.join(sandbox, 'run');
    fs.mkdirSync(path.join(runDir, 'yt-mcp', 'state'), { recursive: true });
    fs.writeFileSync(path.join(runDir, 'yt-mcp', 'state', `${SLUG}.json`), JSON.stringify({ [SLUG]: { titleHistory: [{ v: 'x', t: 'An older episode title' }] } }));
    fs.writeFileSync(path.join(runDir, 'yt-mcp', 'cadence.json'), JSON.stringify({ [SLUG]: { docDays: [NOT_TODAY_NAME] } }));
    // the same registry row both runs; only the kit switch differs
    fs.writeFileSync(path.join(runDir, 'yt-mcp', 'studio-channels.json'), JSON.stringify({ channels: [{ slug: SLUG, label: 'Quote Quarry', niche: 'quotes', active: true, kit: { longSlot: '14:30', ...(hookConcepts ? { hookConcepts } : {}) } }] }));
    fs.mkdirSync(path.join(runDir, 'demos', `deepdive-${SLUG}`), { recursive: true });
    fs.writeFileSync(path.join(runDir, 'demos', `deepdive-${SLUG}`, 'joined.mp4'), Buffer.from('fake'));
    fs.symlinkSync(ROOT, path.join(sandbox, 'repo'), 'junction');
    for (const [name, src] of Object.entries(SPIES)) fs.writeFileSync(path.join(sandbox, name), src);
    const loader = path.join(sandbox, 'loader.mjs');
    fs.writeFileSync(loader, loaderSource(pathToFileURL(sandbox).href, resume ? 'spy-store-resume.mjs' : 'spy-store-gen.mjs'));
    const r = spawnSync(process.execPath, [path.join(sandbox, 'repo', 'yt-deepdive.mjs'), SLUG], {
      cwd: runDir,
      env: {
        PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PIPELINE_SPY_LOG: spyLog,
        NODE_OPTIONS: `--import ${pathToFileURL(loader).href}`,
        YOUTUBE_CLIENT_ID: 'dummy', YOUTUBE_CLIENT_SECRET: 'dummy', YT_TOKEN_QUOTEQUARRY: JSON.stringify({ refresh_token: 'dummy' }),
        E2E_EPISODE_JSON: JSON.stringify(EPISODE), E2E_PACK_JSON: JSON.stringify(PACK), E2E_PLAN_REPLY: PLAN_REPLY, E2E_JUDGE_REPLY: JUDGE_REPLY,
        ...env,
        ...(resume ? { PIPELINE_RESUME_JOB_ID: 'held-1', E2E_RESUME: '1', E2E_STORED_JSON: JSON.stringify(stored) } : { REVIEW_GENERATE_ONLY: '1', REVIEW_SCRIPT_SLOT_DATE: TODAY, PIPELINE_JOB_ID: 'job-1' }),
      },
      encoding: 'utf8', timeout: 180000,
    });
    const planFile = path.join(runDir, 'demos', `deepdive-${SLUG}`, 'story-plan.json');
    return { status: r.status, out: `${r.stdout || ''}${r.stderr || ''}`, spy: readJsonl(spyLog), planFile: fs.existsSync(planFile) ? JSON.parse(fs.readFileSync(planFile, 'utf8')) : null };
  } finally {
    try { fs.rmSync(sandbox, { recursive: true, force: true }); } catch { /* temp */ }
  }
}

const strip = (f) => {
  const { fullRenderInput, ...rest } = JSON.parse(JSON.stringify(f));
  const { story_plan: _sp, factCheck, ...fri } = fullRenderInput;
  const { checkedAt: _c, ...fc } = factCheck || {};
  return { ...rest, fullRenderInput: { ...fri, factCheck: fc } };
};

let OFF; let SHADOW;
test('SP2/SP6 the real lane, switch off vs shadow: identical record and writer prompts except story_plan; off makes no call and logs nothing', () => {
  OFF = runLane({});
  SHADOW = runLane({ hookConcepts: 'shadow' });
  if (process.env.M3_E2E_SHOW) console.log(`--- off run ---\n${OFF.out}\n--- shadow run ---\n${SHADOW.out}`); // QA evidence
  assert.equal(OFF.status, 0, OFF.out);
  assert.equal(SHADOW.status, 0, SHADOW.out);
  const saveOff = OFF.spy.filter((c) => c.fn === 'saveScript');
  const saveSh = SHADOW.spy.filter((c) => c.fn === 'saveScript');
  assert.equal(saveOff.length, 1); assert.equal(saveSh.length, 1);
  // off: nothing at all
  assert.ok(!('story_plan' in saveOff[0].args.fullRenderInput));
  assert.equal(OFF.spy.filter((c) => c.mod === 'ai').length, 0, 'no story-plan call when off');
  assert.ok(!/\[story-plan\]/.test(OFF.out), 'no log line when off');
  // shadow: only the key is added; the writer saw exactly the same prompts
  assert.deepEqual(strip(saveSh[0].args), strip(saveOff[0].args));
  const prompts = (r) => r.spy.filter((c) => c.fn === 'callScriptBrain').map((c) => c.args.prompt);
  assert.ok(prompts(OFF).length >= 1);
  assert.deepEqual(prompts(SHADOW), prompts(OFF), 'byte-identical writer prompts');
  assert.deepEqual(saveSh[0].args.fullRenderInput.points, EPISODE.chapters.map((c) => ({ title: c.title, line: c.text, ...(c.key_line ? { key_line: c.key_line } : {}) })));
  assert.equal(saveSh[0].args.title, EPISODE.title);
  // zero render spend either way
  for (const r of [OFF, SHADOW]) assert.equal(r.spy.filter((c) => c.mod === 'cp').length, 0);
});

test('SP5/SP18/SP23/SP24 shadow run: one summary line, plan + judge (another provider first), the stored record', () => {
  const lines = SHADOW.out.split('\n').filter((l) => l.startsWith('[story-plan]'));
  assert.equal(lines.length, 1, SHADOW.out);
  assert.match(lines[0], /^\[story-plan\] shadow: 4 concepts, 2\/4 pass gates \(fails: .*\); judge groq h2>h1; chosen h2 \(question\); 2 call\(s\)/);
  const ai = SHADOW.spy.filter((c) => c.mod === 'ai');
  assert.deepEqual(ai.map((c) => c.args.jobId), [`story-plan:${SLUG}:${TODAY}:plan`, `story-plan:${SLUG}:${TODAY}:judge`]);
  assert.equal(ai[0].args.routes, null, 'H1 uses the normal routing');
  assert.deepEqual(ai[1].args.routes, ['groq', 'gemini'], 'the judge puts the plan\'s provider (gemini) last');
  assert.ok(ai[0].args.timeoutMs > 0 && ai[0].args.timeoutMs <= 90000);
  const sp = SHADOW.spy.find((c) => c.fn === 'saveScript').args.fullRenderInput.story_plan;
  assert.equal(sp.status, 'ok');
  assert.equal(sp.family, 'engine');
  assert.equal(sp.chosen, 'h2');
  assert.equal(sp.judge.provider, 'groq');
  assert.deepEqual(sp.concepts.map((c) => c.pass), [true, true, false, false]);
  assert.match(sp.concepts[2].reasons.join(';'), /payoff: fact F9 is not in the fact pack/);
  assert.match(sp.concepts[3].reasons.join(';'), /generated imagery is not allowed/);
  assert.equal(sp.inputs.facts, 3);
  assert.deepEqual(sp.pressure, { readable: true, recent_fails: 0, groq_today: 5, tight: false });
  const reads = SHADOW.spy.filter((c) => c.mod === 'db');
  assert.equal(reads.length, 2, 'two read-only reads: the ledger and the channel history');
  assert.deepEqual(reads[1].args.params, [SLUG]);
});

test('SP22 a tight day (Groq\'s calls used up): the plan and the judge leave Groq out, no repair', () => {
  const r = runLane({ hookConcepts: 'shadow', env: { E2E_LEDGER: 'tight' } });
  assert.equal(r.status, 0, r.out);
  const ai = r.spy.filter((c) => c.mod === 'ai');
  assert.deepEqual(ai.map((c) => c.args.routes), [['gemini'], ['gemini']]);
  const sp = r.spy.find((c) => c.fn === 'saveScript').args.fullRenderInput.story_plan;
  assert.equal(sp.pressure.tight, true);
  assert.equal(sp.calls.repair, 0);
});

test('SP24 resume of the stored record: story-plan.json beside the storyboard, the approved words rendered, zero generation calls', () => {
  const stored = SHADOW.spy.find((c) => c.fn === 'saveScript').args.fullRenderInput;
  const r = runLane({ hookConcepts: 'shadow', resume: true, stored });
  assert.equal(r.spy.filter((c) => c.fn === 'callScriptBrain').length, 0, 'the resume never generates');
  assert.equal(r.spy.filter((c) => c.mod === 'ai').length, 0, 'the resume never runs the story plan');
  assert.deepEqual(r.planFile, stored.story_plan, `story-plan.json is the stored plan\n${r.out.slice(-1500)}`);
  const said = r.spy.filter((c) => c.mod === 'cp' && c.args.txt).map((c) => c.args.txt).join('\n');
  for (const ch of EPISODE.chapters) assert.ok(said.includes(ch.text), `chapter voiced as approved: ${ch.title}`);
});
