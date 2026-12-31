import { CalendarDots, GoogleLogo, SealCheck, UsersThree } from '@phosphor-icons/react';
import { menuSectionFor } from '../../lib/breadcrumbs.mjs';

// Owner order 31 Dec 2026: the panel keeps the scheduler, the channels and the
// Gmail accounts. The channels themselves are listed under these two.
export const NAV = [
  {
    group: 'Panel',
    items: [
      { href: '/', label: 'Calendar', icon: CalendarDots },
      { href: '/accounts', label: 'Gmail accounts', icon: GoogleLogo, ownerOnly: true },
    ],
  },
];

// Screens that are opened from another page, never from the menu.
const SCREENS = [
  // a waiting script on the calendar opens here
  { href: '/review', label: 'Script approvals', icon: SealCheck, group: 'Calendar' },
  // #132 S8 (spec D14): the TikTok app's operator console (owner only, route-roles)
  { href: '/svc-admin', label: 'Quarry Studio creators', icon: UsersThree, group: 'Gmail accounts' },
];

export const ALL_NAV_ITEMS = [...NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group }))), ...SCREENS];

// The sidebar menu items, flat (breadcrumbs file a screen under one of these).
export const MENU_ITEMS = NAV.flatMap((g) => g.items);

// Title and icon lookup: exact match first, then the longest href that
// prefixes the path.
export function navItemFor(pathname) {
  if (!pathname) return null;
  const exact = ALL_NAV_ITEMS.find((i) => i.href === pathname);
  if (exact) return exact;
  let best = null;
  for (const i of ALL_NAV_ITEMS) {
    if (i.href !== '/' && pathname.startsWith(i.href + '/') && (!best || i.href.length > best.href.length)) best = i;
  }
  return best;
}

// The sidebar item that owns a path (its active state): the same rule the
// breadcrumb starts with (lib/breadcrumbs.mjs).
export function navSectionFor(pathname) {
  return menuSectionFor(pathname, { items: ALL_NAV_ITEMS, menu: MENU_ITEMS });
}
