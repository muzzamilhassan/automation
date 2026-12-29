// Runs a command with a time limit (UP14). If it hangs or fails, its whole process tree is stopped and it is tried once more.
import { spawn, spawnSync } from 'node:child_process';
const win = process.platform === 'win32';
const stop = (c) => { if (win) spawnSync('taskkill', ['/PID', String(c.pid), '/T', '/F']); else try { process.kill(-c.pid, 'SIGKILL'); } catch { } };
const once = (cmd, args, ms, opts) => new Promise((ok, bad) => {
  const c = spawn(cmd, args, { stdio: 'inherit', detached: !win, ...opts });
  let late = false; const timer = setTimeout(() => { late = true; stop(c); }, ms);
  c.on('error', (e) => { clearTimeout(timer); bad(e); });
  c.on('exit', (code) => { clearTimeout(timer); late ? bad(new Error(`stopped: no result after ${Math.round(ms / 1000)} s`)) : code === 0 ? ok() : bad(new Error(`failed with code ${code}`)); });
});
export async function guarded(cmd, args, ms, { tries = 2, log = console.log, ...opts } = {}) {
  for (let i = 1; ; i++) try { return await once(cmd, args, ms, opts); } catch (e) { log(`[render] try ${i} of ${tries}: ${e.message}`); if (i >= tries) throw e; }
}
