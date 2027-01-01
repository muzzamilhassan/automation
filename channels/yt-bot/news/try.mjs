// Look at the news by hand. Uploads nothing, and the daily job does not know this file (NW12).
//   node channels/yt-bot/news/try.mjs list [--hours=72]           the stories of now, best first, and what was left out
//   node channels/yt-bot/news/try.mjs write <out.json> [--n=1]    write a Short from story number n (or the first one that works)
//   node channels/yt-bot/news/try.mjs film <script.json> <dir> [--stills]
import fs from 'node:fs';
import { readSites } from './sources.mjs';
import { pickStories, chooseStories } from './pick.mjs';
import { storyFacts } from './facts.mjs';
import { writeNewsShort, sourceLines, thumbScenes } from './write.mjs';
import { loadEnv } from '../code/lib/env.mjs';

const args = process.argv.slice(2); const [what, a, b] = args.filter((x) => !x.startsWith('--')); const opt = (k) => (args.find((x) => x.startsWith(`--${k}=`)) || '').split('=')[1];
const list = async () => { const r = await readSites(); console.log('Stories read:', JSON.stringify(r.sites)); return pickStories(r.items, { hours: Number(opt('hours') || 72) }); };
const brain = async (ok) => { loadEnv(); const { callScriptBrain } = await import('../code/youtube-engine.mjs'); return async (prompt) => { const r = await callScriptBrain({ slug: 'yt-bot', jobId: 'news-try', prompt, isValidJson: ok, maxAttempts: 2, suffix: '\nReply with the raw JSON object ONLY.' }); return r.ok ? r.parsed : null; }; };

if (what === 'list') {
  const { stories, out } = await list();
  for (const [i, s] of stories.slice(0, 25).entries()) console.log(`${i + 1}. [${s.pillar} ${s.score}] ${s.title} (${s.links.length} link${s.links.length > 1 ? 's' : ''})`);
  const fresh = out.filter((x) => x.why !== 'too old'); console.log(`\nLeft out (${fresh.length}, without the old ones):`); for (const x of fresh) console.log(`- ${x.why}: ${x.title}`);
} else if (what === 'write') {
  const { stories } = await list(); const ask = await brain((p) => !!p?.title && Array.isArray(p.says)); const choose = await brain((p) => Array.isArray(p?.best)); const n = Number(opt('n') || 0);
  for (const s of n ? [stories[n - 1]] : (await chooseStories(stories, choose)).slice(0, 5)) {
    const pack = await storyFacts(s, { log: console.log }); console.log(`[news] ${s.title}: ${pack.facts.length} facts from ${pack.hosts.join(', ') || 'nowhere'}`);
    const script = pack.facts.length >= 5 ? await writeNewsShort(s, pack, ask, { log: console.log, check: await brain((p) => Array.isArray(p?.wrong)) }) : null;
    if (script) { fs.writeFileSync(a, JSON.stringify({ story: s, pack, script }, null, 1)); console.log([script.thumbHeadline, script.hook, ...script.points.map((p) => p.line), script.closing, '', sourceLines(script)].join('\n')); process.exit(0); }
  }
  console.log('No story passed. The channel would use a finished script.');
} else if (what === 'film') {
  const { renderSimpleShort, renderSimpleThumb } = await import('../code/lib/simple-render.mjs'); const { isDiagramPlanReply } = await import('../code/lib/diagram-episode.mjs');
  const { script } = JSON.parse(fs.readFileSync(a, 'utf8'));
  const r = await renderSimpleShort({ kit: { label: 'Behind The AI Bill' }, script, workDir: b, call: await brain(isDiagramPlanReply), frames: args.includes('--stills') ? (p) => p.scenes.map((s) => Math.max(0, s.f1 - 12)) : null }); console.log(r.file || r.total);
  const plan = JSON.parse(fs.readFileSync(`${b}/simple-plan.json`, 'utf8')); const ts = thumbScenes(script.thumbHeadline, plan.props.scenes); if (ts) fs.writeFileSync(`${b}/thumb.jpg`, await renderSimpleThumb(script.thumbHeadline, { scenes: ts }));
} else console.log('list | write <out.json> | film <script.json> <dir>');
