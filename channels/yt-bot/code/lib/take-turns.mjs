// Titles, openings and endings take turns, so two long videos in a row are not built the same way (TT1 to TT6).
// Spec: docs/superpowers/specs/2026-12-30-take-turns.md
import { docDaysOf, mostRecentDocDay } from './doc-days.mjs';

const ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY = 86400000;

/** The number of this video day: one higher than the video day before. A day made up later keeps its own number. */
export function turnFor(kit, now = new Date()) {
  const day = mostRecentDocDay(kit, now);
  if (!day) return Math.floor(now.getTime() / DAY);
  const n = Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY) + 3; // 1 Jan 1970 was a Thursday; + 3 makes every week start on Monday
  const days = ORDER.filter((d) => docDaysOf(kit).includes(d));
  return Math.floor(n / 7) * days.length + days.indexOf(ORDER[n % 7]);
}
const pick = (list, turn) => list[((turn % list.length) + list.length) % list.length];

/** A template's title shapes, only when it switched them on. */
export const titleShapesOf = (story) => (story?.packaging?.title_shapes === true && Array.isArray(story.title_patterns) ? story.title_patterns.map(String) : []);
export const shapeForTurn = (shapes, turn) => (shapes?.length ? [pick(shapes, turn)] : []);

const ENDINGS = ['question', 'action', 'callback', 'soft'];
/** The resolved style with the ONE opening and the ONE ending of this turn. `fixedCta`: the channel chose its ending. */
export function styleForTurn(style, turn, { fixedCta = false } = {}) {
  if (!style) return style;
  const out = { ...style };
  if (style.hook_styles?.length > 1) out.hook_styles = [pick(style.hook_styles, turn)];
  if (!fixedCta && style.cta?.style && style.cta.style !== 'none') out.cta = { ...style.cta, style: pick(ENDINGS, turn) };
  return out;
}
