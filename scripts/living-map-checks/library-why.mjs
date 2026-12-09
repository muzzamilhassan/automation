// Why does the picture finder take or refuse a picture? Shows the candidates of the
// finder's FIRST step (the pictures inside the articles on the subject) in the exact
// order the finder asks about them, with the reason for each, and what it would pick.
// Live Wikipedia API, research only, no download.
// Usage: node scripts/living-map-checks/library-why.mjs "<query>" [art|place]
//   e.g. node scripts/living-map-checks/library-why.mjs "Emperor Wu of Han" art
import { pictureAllowed, pickPicture, queryTerms, relevance, rowsFromImageInfo, scorePicture, WIKI_UA } from '../../lib/scene-media.mjs';

const q = process.argv[2];
const want = process.argv[3] || 'place';
if (!q) { console.error('usage: library-why.mjs "<query>" [art|place]'); process.exit(1); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const call = async (params, host = 'https://en.wikipedia.org') => {
  await sleep(1100);
  const r = await fetch(`${host}/w/api.php?${new URLSearchParams({ format: 'json', ...params })}`, { headers: { 'User-Agent': WIKI_UA } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};
const terms = queryTerms(q);
const s = await call({ action: 'query', list: 'search', srsearch: q, srlimit: 6 });
const found = (((s.query || {}).search) || []).filter((h) => h.ns === 0).map((h) => h.title);
const named = found.filter((t) => { const r = relevance({ title: t }, terms); return r.hit >= r.need; });
const titles = (named.length ? named : found).slice(0, 4);
console.log(`terms: ${terms.join(', ')} | want ${want} | articles: ${titles.join(' | ')}`);
const p = await call({ action: 'query', titles: titles.join('|'), redirects: 1, prop: 'pageimages|images', piprop: 'name|original', imlimit: 60 });
const lead = []; const files = []; const of = {};
for (const pg of Object.values((p.query || {}).pages || {})) {
  if (pg.pageimage) { lead.push(`File:${pg.pageimage}`); of[`File:${pg.pageimage}`] = pg.title; }
  for (const im of pg.images || []) { if (/\.(jpe?g|png|webp)$/i.test(im.title) && !files.includes(im.title)) files.push(im.title); of[im.title] = pg.title; }
}
const onTopic = (t) => relevance({ title: t.replace(/^File:/, '') }, terms).hit > 0;
const asks = [...new Set([...lead, ...files.filter(onTopic), ...files])].slice(0, 24);
console.log(`files listed ${files.length}, named after the search words ${files.filter(onTopic).length}, asked about ${asks.length}`);
const ii = await call({ action: 'query', titles: asks.join('|'), prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: 1600 });
const rows = rowsFromImageInfo(ii, { lead, of });
for (const r of rows) {
  const al = pictureAllowed(r); const rel = relevance(r, terms);
  console.log(`  ${r.lead ? 'LEAD ' : '     '}${r.title.slice(0, 80)} | ${al.ok ? 'ok' : al.why} | ${rel.hit}/${rel.need}${rel.ok ? ' REL' : ' off'} | ${r.width}x${r.height} | ${r.licence} | score ${scorePicture(r).toFixed(1)}`);
}
const pick = pickPicture(rows, want, terms, new Set());
console.log(`PICK from these: ${pick ? pick.title : 'none (the finder goes on to the full file search)'}`);
