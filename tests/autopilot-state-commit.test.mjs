// Clips lane refills itself (2026-12-22), R6-R7 — spec + QA: docs/qa/clips-refill-qa.md.
// 14 Dec (run 49213404634): a produce job waited 17 min in the channel queue,
// checked out the run's stale commit, its state rebase conflicted and
// `git pull --rebase … || true` hid it — DFD's new clip queue was lost.
// The commit step's own shell is run here against throwaway git repos.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { load as yamlLoad } from 'js-yaml';

const wf = yamlLoad(fs.readFileSync(new URL('../.github/workflows/channel-autopilot.yml', import.meta.url), 'utf8'));
const produce = wf.jobs.produce;
const commitStep = produce.steps.find((s) => (s.name || '').includes('Commit publishing state'));

const hasBash = spawnSync('bash', ['-c', 'git --version'], { encoding: 'utf8' }).status === 0;
const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

function sh(cwd, cmd, env = {}) {
  const r = spawnSync('bash', ['-c', cmd], { cwd, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...env } });
  return { status: r.status, out: `${r.stdout || ''}${r.stderr || ''}` };
}
const ok = (cwd, cmd) => { const r = sh(cwd, cmd); assert.equal(r.status, 0, `${cmd}\n${r.out}`); return r.out; };
const writeState = (dir, slug, obj) => {
  fs.mkdirSync(path.join(dir, 'yt-mcp', 'state'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'yt-mcp', 'state', `${slug}.json`), JSON.stringify(obj, null, 2) + '\n');
};

// origin (bare) + "runner" clone at the run's commit + "other" clone that
// pushes something newer to main while the runner works.
function sandbox() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'state-commit-'));
  dirs.push(root);
  const id = 'git -c user.name=t -c user.email=t@t';
  ok(root, 'git init -q --bare -b main origin.git && git clone -q origin.git seed');
  const seed = path.join(root, 'seed');
  writeState(seed, 'debt-free-doctrine', { clipQueue: { lastRunId: 'old', clips: [] } });
  writeState(seed, 'quotequarry', { n: 1 });
  // the step's `git add` names these too — a missing pathspec would stage nothing
  fs.writeFileSync(path.join(seed, 'yt-mcp', 'schedule-state.json'), '{}\n');
  fs.writeFileSync(path.join(seed, 'yt-mcp', 'studio-channels.json'), '{"channels":[]}\n');
  ok(seed, `git add -A && ${id} commit -qm init && git push -q origin HEAD:main`);
  ok(root, 'git clone -q origin.git runner && git clone -q origin.git other');
  return { root, id, runner: path.join(root, 'runner'), other: path.join(root, 'other') };
}
// GitHub runs an unshelled `run:` as `bash -e {0}` — so does this test
const runStep = (cwd) => sh(cwd, `set -e\n${commitStep.run}`, { SLUG: 'debt-free-doctrine', STATE_PUSH_BACKOFF_S: '0' });
const originHas = (root, file) => sh(root, `git --git-dir=origin.git show main:${file}`).out;

describe('R6: a queued produce job starts from the newest committed state', () => {
  test('WHEN a produce job starts THEN it checks out its branch tip, not the commit that started the run', () => {
    const co = produce.steps.find((s) => String(s.uses || '').startsWith('actions/checkout'));
    assert.equal(co.with?.ref, '${{ github.ref }}');
  });
});

describe('R7: the state commit never hides a lost push', () => {
  test('the step never settles a conflict on its own (no ours/theirs — studio-channels.json is the registry)', () => {
    assert.ok(commitStep, 'commit step present');
    assert.doesNotMatch(commitStep.run, /--ours|--theirs|-X\s*ours|-X\s*theirs|strategy-option/);
    assert.doesNotMatch(commitStep.run, /git pull --rebase[^\n]*\|\| true/, 'a failed rebase is no longer swallowed');
    assert.match(commitStep.run, /git rebase --abort/);
    assert.match(commitStep.run, /::error::/);
  });

  test('WHEN another job pushed unrelated state meanwhile THEN the state is rebased and pushed', { skip: !hasBash && 'bash/git unavailable' }, () => {
    const s = sandbox();
    writeState(s.other, 'quotequarry', { n: 2 });
    ok(s.other, `git add -A && ${s.id} commit -qm other && git push -q origin HEAD:main`);
    writeState(s.runner, 'debt-free-doctrine', { clipQueue: { lastRunId: 'new', clips: [{ part: 1 }] } });
    const r = runStep(s.runner);
    assert.equal(r.status, 0, r.out);
    assert.doesNotMatch(r.out, /::error::/);
    assert.match(originHas(s.root, 'yt-mcp/state/debt-free-doctrine.json'), /"new"/);
    assert.match(originHas(s.root, 'yt-mcp/state/quotequarry.json'), /"n": 2/);
  });

  test('WHEN the rebase conflicts THEN it is aborted (no half-rebased tree), retried once, and an ::error:: names the files', { skip: !hasBash && 'bash/git unavailable' }, () => {
    const s = sandbox();
    writeState(s.other, 'debt-free-doctrine', { clipQueue: { lastRunId: 'theirs', clips: [] } });
    ok(s.other, `git add -A && ${s.id} commit -qm other && git push -q origin HEAD:main`);
    writeState(s.runner, 'debt-free-doctrine', { clipQueue: { lastRunId: 'mine', clips: [{ part: 1 }] } });
    const r = runStep(s.runner);
    assert.equal(r.status, 0, 'the step itself stays fail-soft');
    assert.match(r.out, /::error::state push failed for debt-free-doctrine/);
    assert.match(r.out, /yt-mcp\/state\/debt-free-doctrine\.json/);
    assert.equal((r.out.match(/stopped on a conflict/g) || []).length, 2, 'one retry, then stop');
    assert.equal(fs.existsSync(path.join(s.runner, '.git', 'rebase-merge')), false, 'rebase aborted');
    assert.match(fs.readFileSync(path.join(s.runner, 'yt-mcp/state/debt-free-doctrine.json'), 'utf8'), /"mine"/, "the run's own state is kept on the runner");
    assert.match(originHas(s.root, 'yt-mcp/state/debt-free-doctrine.json'), /"theirs"/, 'origin untouched — nothing was auto-resolved');
  });

  test('WHEN there is nothing to commit THEN the step is a quiet no-op', { skip: !hasBash && 'bash/git unavailable' }, () => {
    const s = sandbox();
    const r = runStep(s.runner);
    assert.equal(r.status, 0, r.out);
    assert.doesNotMatch(r.out, /::error::|::warning::/);
  });
});
