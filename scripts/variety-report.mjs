// Plain report: which long videos look too much like the ones before them. Reads only.
//   node scripts/variety-report.mjs        needs DATABASE_URL (from the environment, or DOTENV=<path to .env>)
import fs from 'node:fs';
import postgres from 'postgres';
import { compareVideo, repeatedLines } from '../lib/variety.mjs';

const url = process.env.DATABASE_URL || (process.env.DOTENV ? fs.readFileSync(process.env.DOTENV, 'utf8').match(/^DATABASE_URL=(.*)$/m)?.[1].trim().replace(/^["']|["']$/g, '') : '');
if (!url) { console.error('no DATABASE_URL'); process.exit(1); }
const sql = postgres(url, { max: 3, connect_timeout: 20, connection: { default_transaction_read_only: true } });
const out = ['# Repetition report', '', 'Report only: nothing is blocked or changed.', ''];
const feed = async (c) => {
  try {
    let id = c.channel_id;
    if (!id && c.handle) id = (await (await fetch(`https://www.youtube.com/${c.handle}`, { headers: { 'accept-language': 'en' } })).text()).match(/"externalId":"(UC[\w-]{22})"/)?.[1];
    const xml = await (await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`)).text();
    return [...xml.matchAll(/<media:description>([\s\S]*?)<\/media:description>/g)].map((m) => m[1]);
  } catch { return []; }
};
try {
  const channels = await sql`select slug, label, handle, channel_id from channels where autopilot order by slug`;
  const parts = await Promise.all(channels.map(async (c) => {
    const rows = await sql`select title, text, video_id, status, created_at from scripts where channel_id = ${c.slug} and kind = 'doc' and length(text) > 500 and status not in ('rejected', 'failed') order by created_at desc limit 25`;
    // the saved text starts with the title line
    const vids = rows.map((r) => ({ title: r.title, text: r.text.startsWith(r.title) ? r.text.slice(r.title.length).trim() : r.text, day: r.created_at.toISOString().slice(0, 10), live: !!r.video_id }));
    const lines = [`## ${c.label}`, ''];
    let hits = 0;
    vids.slice(0, 5).forEach((v, i) => {
      const f = compareVideo(v, vids.slice(i + 1));
      if (f.length) hits++;
      const enough = vids.length - i - 1 >= 3;
      lines.push(`- ${f.length ? '⚠️' : enough ? '✅' : '➖'} ${v.day} **${v.title}**${v.live ? '' : ' (not on YouTube)'}${enough ? '' : ' (too few older videos to compare)'}`);
      for (const x of f) lines.push(`  - ${x.sign}: ${x.pattern}${x.sign === 'wording' ? '' : `, like ${x.same} of the last ${x.of}`}`);
    });
    const desc = await feed(c);
    if (!desc.length) lines.push('- descriptions: could not be read');
    for (const r of repeatedLines(desc)) lines.push(`- same description line in ${r.count} of ${r.of} uploads: "${r.line.slice(0, 70)}"`);
    return { text: [...lines, ''], hits, label: c.label };
  }));
  out.push(...parts.flatMap((p) => p.text));
  console.log(out.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${out.join('\n')}\n`);
} finally { await sql.end(); }
