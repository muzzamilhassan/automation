import {
  CalendarDots,
  ChartLineUp,
  FilmSlate,
  FilmStrip,
  GearSix,
  ImageSquare,
  Plugs,
  Pulse,
  SealCheck,
  SunHorizon,
  Television,
  Tray,
  UserPlus,
  UsersThree,
  WarningCircle,
} from '@phosphor-icons/react';
import { menuSectionFor } from '../../lib/breadcrumbs.mjs';

// Phase 2 (decision #3): the menu is named after the owner's jobs, not our
// internal hubs. No menu item carries a count badge: owner rule (feedback
// round 1) — real problems show ONLY in the topbar bell and on the Inbox page.
// `keywords` keep the retired names searchable in the command palette.
export const NAV = [
  {
    group: 'Every day',
    items: [
      { href: '/', label: 'Today', icon: SunHorizon, desc: 'Did today run? What needs you, channel by channel', keywords: ['overview', 'home', 'dashboard', 'pulse'] },
      { href: '/tasks', label: 'Inbox', icon: Tray, desc: 'Scripts to approve and open alerts, in one queue', keywords: ['tasks', 'approvals', 'review', 'warnings', 'alerts'] },
      { href: '/calendar', label: 'Calendar', icon: CalendarDots, desc: 'Every channel on one calendar: published, scheduled, waiting, free slots', keywords: ['schedule', 'month', 'slots', 'upcoming', 'agenda'] },
      { href: '/channels', label: 'Channels', icon: Television, desc: 'Every channel, its health and its settings', keywords: ['network', 'portfolio', 'brands'] },
      { href: '/runs', label: 'Runs', icon: Pulse, desc: "Today's pipeline runs: started, finished, failed", keywords: ['operations', 'pipelines', 'production', 'logs'] },
      { href: '/videos', label: 'Library', icon: FilmStrip, desc: 'Every video made and published', keywords: ['content', 'videos', 'published'] },
      { href: '/analytics', label: 'Analytics', icon: ChartLineUp, desc: 'Views, watch time, retention and leaderboards', keywords: ['stats', 'retention', 'growth'] },
    ],
  },
  {
    group: 'Make',
    items: [
      { href: '/thumbs', label: 'Thumbnails', icon: ImageSquare, desc: 'Design a thumbnail and put it on a video', keywords: ['create', 'thumbnail studio'] },
      { href: '/templates', label: 'Templates', icon: FilmSlate, desc: 'Every video look, with its demo', keywords: ['video templates', 'styles'] },
    ],
  },
  {
    group: 'System',
    items: [
      { href: '/settings', label: 'Settings', icon: GearSix, desc: 'Look, team, sign-ins and AI keys', keywords: ['preferences', 'account'] },
    ],
  },
];

// Every screen that still exists stays findable from ⌘K, filed under the
// menu section it now belongs to. Retired hubs (/content, /operations,
// /network) are redirects in next.config.mjs, so they are not listed.
// `crumb` is the short breadcrumb label when the screen sits under a parent
// URL (/templates/drafts → "Templates › Drafts"; see lib/breadcrumbs.mjs).
const SCREENS = [
  { href: '/review', label: 'Script approvals', icon: SealCheck, group: 'Inbox', desc: 'Approve or reject scripts before they render', keywords: ['review queue'] },
  { href: '/warnings', label: 'Alerts', icon: WarningCircle, group: 'Inbox', desc: 'Every alert: what broke and what to do', keywords: ['warnings', 'triage'] },
  { href: '/channels/add', label: 'Add channel', icon: UserPlus, group: 'Channels', desc: 'Connect a new YouTube channel', keywords: ['wizard', 'new channel'] },
  { href: '/providers', label: 'AI services', icon: Plugs, group: 'Settings', desc: 'Your own AI keys and which provider runs what', keywords: ['providers', 'byok', 'keys'] },
  // #132 S8 (spec D14): the public service's operator console (owner only, route-roles)
  { href: '/svc-admin', label: 'Quarry Studio creators', icon: UsersThree, group: 'Settings', desc: 'Creators using the public posting service: approve, suspend, reactivate', keywords: ['svc', 'creators', 'operator', 'suspend', 'waitlist'] },
];

export const ALL_NAV_ITEMS = [
  ...NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group }))),
  ...SCREENS,
];

// The sidebar menu items, flat (breadcrumbs file a screen under one of these).
export const MENU_ITEMS = NAV.flatMap((g) => g.items);

// Breadcrumb/title lookup: exact match first, then the longest href that
// prefixes the path (so /channels/add → "Add channel", /templates/x → "Templates").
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

// The sidebar item that owns a path (its active state). Live fix wave C1
// (T1-12): the SAME rule the breadcrumb starts with (lib/breadcrumbs.mjs), so
// /templates/drafts lights Create — the trail's "Create › Templates › Drafts".
export function navSectionFor(pathname) {
  return menuSectionFor(pathname, { items: ALL_NAV_ITEMS, menu: MENU_ITEMS });
}
