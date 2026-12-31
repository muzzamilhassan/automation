// The programme strip on Today: a 24-hour rail per channel, from a few hours
// ago to later today/tomorrow, in the viewer's own time. Pure functions only
// (plain `node --test` loads them). Spec: docs/superpowers/specs/2026-12-31-premium-panel.md
const HOUR = 3600000;
export const BACK_HOURS = 6;
export const RAIL_HOURS = 24;
const KINDS = new Set(['published', 'scheduled', 'free']);

// Starts on a whole hour so the hour ticks sit on the grid.
export function railWindow(now = Date.now()) {
  const d = new Date(+now);
  d.setMinutes(0, 0, 0);
  const start = +d - BACK_HOURS * HOUR;
  return { start, end: start + RAIL_HOURS * HOUR, now: +now };
}

// The calendar API takes UTC days; the window can touch two or three of them.
export function railQuery(win) {
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  return `/api/calendar?from=${day(win.start)}&to=${day(win.end)}`;
}

export const railPct = (ms, win) => ((ms - win.start) / (win.end - win.start)) * 100;

export function railTicks(win, every = 3) {
  const out = [];
  for (let ms = win.start; ms < win.end; ms += HOUR) {
    const h = new Date(ms).getHours();
    if (h % every === 0) out.push({ ms, hour: h, midnight: h === 0, pct: railPct(ms, win) });
  }
  return out;
}

// One channel's marks inside the window, in time order.
// Two marks closer than `room` percent would cover each other, so they are
// stacked: line -1 above the middle, line 1 below it.
export function railMarks(items, slug, win, room = 11) {
  const marks = (Array.isArray(items) ? items : [])
    .filter((i) => i && i.channel === slug && KINDS.has(i.kind))
    .map((i) => ({ ...i, ms: Date.parse(i.at) }))
    .filter((i) => i.ms >= win.start && i.ms < win.end)
    .sort((a, b) => a.ms - b.ms)
    .map((i) => ({ ...i, pct: railPct(i.ms, win), line: 0 }));
  marks.forEach((m, i) => {
    const before = marks[i - 1];
    if (!before || m.pct - before.pct >= room) return;
    if (!before.line) before.line = -1;
    m.line = -before.line;
  });
  return marks;
}

// The next thing this channel puts out: a real upload or a slot to be filled.
export function nextUp(items, slug, now = Date.now()) {
  return (Array.isArray(items) ? items : [])
    .filter((i) => i && i.channel === slug && i.kind !== 'published' && KINDS.has(i.kind) && Date.parse(i.at) >= +now)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0] || null;
}

const two = (n) => String(n).padStart(2, '0');
export function clock(ms) {
  const d = new Date(+ms);
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
}

export function markLabel(m) {
  const lane = m.lane === 'long' ? 'Long video' : 'Short';
  const word = m.kind === 'published' ? 'published' : m.kind === 'scheduled' ? 'scheduled' : 'open slot';
  return `${clock(m.ms ?? Date.parse(m.at))}, ${lane}, ${word}${m.title ? `: ${m.title}` : ''}`;
}
