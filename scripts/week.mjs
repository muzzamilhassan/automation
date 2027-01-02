#!/usr/bin/env node
// How many videos every channel has this week and next week (reads only).
// Run it BEFORE making a long video by hand: "FULL" = do not make another one, tell the owner (docs/superpowers/specs/2027-01-02-week-rules.md).
// node scripts/week.mjs [slug] [--week=0|1]   needs the panel sign-in the e2e tests save (e2e/.auth/studio.json)
import fs from 'node:fs';
import { countWeek, weekStart } from '../lib/week-rules.mjs';

const args = process.argv.slice(2); const only = args.find((a) => !a.startsWith('--')); const weeks = args.some((a) => a.startsWith('--week=')) ? [Number(args.find((a) => a.startsWith('--week=')).slice(7))] : [0, 1];
const json = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const rules = json('yt-mcp/week-rules.json'); const channels = json('yt-mcp/studio-channels.json').channels.filter((c) => !only || c.slug === only);
if (!channels.length) { console.error(`no channel "${only}"`); process.exit(1); }
const auth = ['e2e/.auth/studio.json', '.claude/worktrees/channel-reset/e2e/.auth/studio.json'].find((f) => fs.existsSync(f));
if (!auth) { console.error('no panel sign-in on this computer: nothing was counted'); process.exit(1); }
const day = (t) => new Date(t + 5 * 3600000).toISOString().slice(0, 10); const now = Date.now();
const r = await fetch(`https://quarry-studio.vercel.app/api/calendar?from=${day(weekStart(now) - 86400000)}&to=${day(weekStart(now, 2) + 86400000)}`, { headers: { cookie: json(auth).cookies.map((c) => `${c.name}=${c.value}`).join('; ') }, redirect: 'manual' });
const d = r.ok ? await r.json().catch(() => null) : null;
if (!Array.isArray(d?.items)) { console.error(`the panel did not answer (${r.status}): nothing was counted`); process.exit(1); }
if (d.offline || d.partial?.length) console.log(`CAREFUL, the count can be too low: ${JSON.stringify(d.offline || d.partial)}`);
for (const w of weeks) {
  console.log(`\n${w ? 'NEXT' : 'THIS'} WEEK, ${day(weekStart(now, w))} to ${day(weekStart(now, w + 1) - 1)}`);
  for (const c of channels) {
    const k = countWeek(d.items, c.slug, { now, week: w, rules });
    console.log(`${(c.label || c.slug).padEnd(22)} long ${k.long.have.length} ready + ${k.long.coming.length} coming of ${rules.longPerWeek}${k.longFull ? ' FULL' : ` (${k.longLeft} missing)`} | Shorts ${k.short.have.length} ready + ${k.short.coming.length} coming of ${k.shortsWanted}`);
    for (const i of [...k.long.have, ...k.long.coming]) console.log(`    ${new Date(Date.parse(i.at) + 5 * 3600000).toISOString().slice(0, 16).replace('T', ' ')} ${i.kind}: ${i.title || 'topic on the day'}`);
  }
}
