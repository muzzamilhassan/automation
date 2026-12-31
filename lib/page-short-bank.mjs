// The finished Shorts of the Money Page (MP12, MP17): habits and new-year subjects take turns, so two in a row never feel alike. The later ones follow in their own order.
import habits from './page-shorts-a.mjs';
import newYear from './page-shorts-b.mjs';
import january from './page-shorts-c.mjs';

export const PAGE_SHORTS = Object.freeze([...Array.from({ length: Math.max(habits.length, newYear.length) }, (_, i) => [habits[i], newYear[i]]).flat().filter(Boolean), ...january]);
