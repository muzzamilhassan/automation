// Two long videos a week and one Short a day, for every channel (docs/superpowers/specs/2027-01-02-week-rules.md). Pure.
const DAY = 86400000;
const PKT = 5 * 3600000; // Pakistan has no summer time

/** Monday 00:00 Pakistan time of the week that holds `t`, in ms; week 1 = the next one. */
export function weekStart(t, week = 0) {
  const day = Math.floor((new Date(t).getTime() + PKT) / DAY); // 1 Jan 1970 was a Thursday
  return (day - ((day + 3) % 7) + 7 * week) * DAY - PKT;
}
// 'private' and 'missed' videos are not part of the plan: nobody can watch them
const HAVE = new Set(['published', 'scheduled']);
const COMING = new Set(['planned', 'waiting']);

/** items of the panel calendar → one channel's week. `long`/`short` = { have, coming }. */
export function countWeek(items, slug, { now = Date.now(), week = 0, rules = { longPerWeek: 2, shortsPerDay: 1 } } = {}) {
  const from = weekStart(now, week), to = from + 7 * DAY;
  const mine = items.filter((i) => { const t = Date.parse(i.at); return i.channel === slug && t >= from && t < to && (HAVE.has(i.kind) || (COMING.has(i.kind) && t >= now)); });
  const of = (lane) => ({ have: mine.filter((i) => i.lane === lane && HAVE.has(i.kind)), coming: mine.filter((i) => i.lane === lane && COMING.has(i.kind)) });
  const long = of('long'), short = of('short'); const n = long.have.length + long.coming.length;
  return { from, to, long, short, longFull: n >= rules.longPerWeek, longLeft: Math.max(0, rules.longPerWeek - n), shortsWanted: 7 * rules.shortsPerDay };
}

/** What in the upload days breaks the rule: [text]. */
export function cadenceProblems(cadence, slugs, rules) {
  return slugs.flatMap((s) => {
    const c = cadence[s] || {}; const out = [];
    if (new Set(c.docDays || []).size !== rules.longPerWeek) out.push(`${s}: ${new Set(c.docDays || []).size} long-video days, the rule is ${rules.longPerWeek}`);
    if (new Set(c.shortDays || []).size !== 7) out.push(`${s}: Shorts on ${new Set(c.shortDays || []).size} days, the rule is every day`);
    return out;
  });
}
