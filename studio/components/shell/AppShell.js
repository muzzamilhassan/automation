'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { Menu, X, Sun, Moon, ChevronsLeft, ChevronsRight, ChevronRight, LogOut } from 'lucide-react';
import { UserSwitch } from '@phosphor-icons/react';
import { NAV, ALL_NAV_ITEMS, MENU_ITEMS, navSectionFor } from './nav';
import PocketBar from './PocketBar';
import NavProgress from './NavProgress';
import { ConfirmProvider } from '@/components/ConfirmDialog';
import { useBrands } from '@/components/use-brands';
import { useMe, initialsOf } from '@/components/use-me';
import { cn } from '@/lib/utils';
import { buildBreadcrumbs, notFoundCrumbs, phoneCrumbs, tabTitle } from '@/lib/breadcrumbs.mjs';
// Live fix wave C1 (T1-28): one display rule for channel names + initials.
import { channelDisplayName, displayChannel } from '@/lib/channel-display.mjs';
import { usePageMissing, useHydrated } from './page-missing';
import { isBarePath, signedOutLoginUrl } from '@/lib/safe-next.mjs';
import { placePopover } from '@/lib/popover-place.mjs';
import { ButtonUtility } from '@/components/untitledui/base/buttons/button-utility';
import { BrandMark } from '@/components/ui';
import QuarryMark from './QuarryMark';

function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // stay on the SSR default until mounted so server and first client render match
  const dark = !mounted || theme !== 'light';
  return (
    <ButtonUtility
      size="sm"
      color="tertiary"
      tooltip={dark ? 'Light theme' : 'Dark theme'}
      icon={mounted && !dark ? Sun : Moon}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
    />
  );
}

// Live fix wave B3 (T1-04/T1-05): the topbar's popovers render in a portal on
// document.body. Inline, their `fixed inset-0` click-away layer was trapped
// inside the header (backdrop-filter makes it the containing block for fixed
// children), so it covered only the 57px bar: outside clicks and Escape did
// nothing. Here the layer covers the whole screen, Escape closes and puts
// focus back on the trigger, and the panel is placed from the trigger's
// rect and clamped inside the viewport (lib/popover-place.mjs).
function HeaderPopover({ open, anchorRef, onClose, width, label, children }) {
  const [rect, setRect] = useState(null);
  const panelRef = useRef(null);
  // the latest onClose without re-running the open effect on every render
  // (a re-run would re-focus the panel and steal focus from its buttons)
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    if (!open) return undefined;
    const measure = () => {
      const r = anchorRef.current?.getBoundingClientRect();
      if (r) setRect({ right: r.right, bottom: r.bottom, vw: window.innerWidth });
    };
    const id = requestAnimationFrame(() => {
      measure();
      panelRef.current?.focus({ preventScroll: true });
    });
    const trigger = () => {
      const el = anchorRef.current;
      return el?.matches?.('button') ? el : el?.querySelector?.('button');
    };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      closeRef.current();
      trigger()?.focus();
    };
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', measure);
    };
  }, [open, anchorRef]);
  if (!open || typeof document === 'undefined') return null;
  const place = rect ? placePopover({ anchor: rect, width, viewportWidth: rect.vw }) : null;
  return createPortal(
    <>
      <div className="fixed inset-0 z-[90]" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-label={label}
        tabIndex={-1}
        className="fixed z-[91] rounded-lg border border-border-secondary bg-bg-primary shadow-xl overflow-hidden pop-in outline-none"
        style={place ? { top: place.top, left: place.left, width: place.width } : { visibility: 'hidden', top: 0, left: 0, width }}
      >
        {children}
      </div>
    </>,
    document.body
  );
}

/* 10-15 DREAMS CONVERSION: dark sidebar with custom links (replaces the UUI
   NavList so the always-dark palette is fully controlled). */
function NavGroups({ collapsed, onNavigate, channels, role }) {
  const pathname = usePathname();
  // Gmail accounts is the owner's page (the server refuses anyone else)
  const groups = NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.ownerOnly || role !== 'staff') }));
  return (
    <nav className="flex-1 overflow-y-auto pb-4 px-2.5">
      {groups.map((g) => (
        <div key={g.group} className="mb-2">
          {collapsed ? (
            <div className="mx-2 my-2 h-px bg-white/10" />
          ) : null}
          <div className={cn('space-y-0.5', collapsed && 'qs-rail')}>
            {g.items.map((i) => {
              const active = navSectionFor(pathname)?.href === i.href;
              const Icon = i.icon;
              return (
                <Link
                  key={i.href}
                  href={i.href}
                  onClick={onNavigate}
                  title={collapsed ? i.label : undefined}
                  className={cn('qs-side-link', active && 'active')}
                >
                  <Icon weight={active ? 'fill' : 'duotone'} aria-hidden />
                  {!collapsed ? <span className="truncate flex-1">{i.label}</span> : null}
                </Link>
              );
            })}
          </div>
        </div>
      ))}

      {/* Channels Section — live from /api/brands (#125 S-11) */}
      <div className="mt-3 pt-3 border-t border-white/10">
        {!collapsed ? (
          <div className="qs-side-group">Channels</div>
        ) : null}
        <div className={cn('space-y-1', collapsed && 'flex flex-col items-center gap-1.5')}>
          {channels.map((p) => (
            <Link
              key={p.slug}
              href={`/channels/${p.slug}`}
              onClick={onNavigate}
              title={`${p.label} (${p.short})`}
              className={cn(
                'flex items-center gap-2.5 px-2.5 py-1 rounded-lg t-12 text-[#b5c7ca] hover:text-white hover:bg-white/5 transition-colors',
                collapsed && 'px-1 py-1'
              )}
            >
              <BrandMark short={p.short} accent={p.accent} size={24} />
              {!collapsed ? (
                <span className="truncate font-medium">{p.label}</span>
              ) : null}
            </Link>
          ))}
        </div>
      </div>

    </nav>
  );
}

function Brand({ collapsed }) {
  return (
    <Link href="/" className={cn('flex items-center gap-3 h-[64px] shrink-0', collapsed ? 'justify-center' : 'px-5')}>
      <QuarryMark size={30} />
      {!collapsed ? <span className="font-title text-[19px] font-semibold tracking-tight text-white leading-none">Quarry Studio</span> : null}
    </Link>
  );
}

// The shell's live data (alerts, inbox count, identity, channels) must load
// WITH the session. AppShell used to stay mounted across the /login → app
// client navigation, so those fetches ran once on the login screen (401) and
// never again — after every sign-in the bell said "owner/staff surface", the
// Inbox badge was empty and the avatar showed '··' until a manual reload.
// Bare pages now render without the frame; the frame mounts fresh (and
// fetches with the cookie) the moment a real page opens.
export default function AppShell({ children }) {
  const pathname = usePathname();
  if (isBarePath(pathname)) return <ConfirmProvider>{children}</ConfirmProvider>;
  return <ShellFrame>{children}</ShellFrame>;
}

function ShellFrame({ children }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const me = useMe();
  // #125 (S-11): the sidebar's channel list is LIVE — /api/brands replaces
  // the old hardcoded list; nothing renders until it loads. The same names
  // feed the breadcrumb (/channels/<slug> → the channel's display name).
  const { channels: liveChannels, bySlug } = useBrands();
  // Live fix wave C1 (T1-28): ALL CAPS labels read in Title Case; initials
  // from the significant words (MR, not TH). The stored label is unchanged.
  const sideChannels = liveChannels.map(displayChannel);
  // Live fix wave C1 (T1-15, T1-23): the 404 page marks itself; guessed
  // crumbs wait for hydration (the static 404 is prerendered as /_not-found).
  const pageMissing = usePageMissing();
  const hydrated = useHydrated();
  const [userOpen, setUserOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  // Live fix wave B3: triggers the popovers anchor to + where focus returns
  const avatarRef = useRef(null);
  const menuBtnRef = useRef(null);
  const drawerRef = useRef(null);
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem('qs-sidebar') === '1');
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem('qs-sidebar', collapsed ? '1' : '0');
    } catch {}
  }, [collapsed]);
  useEffect(() => setMobileOpen(false), [pathname]);

  // Live fix wave B3 (T1-21): Escape closes the phone menu and focus goes back
  // to ☰ (or whatever opened it, e.g. the pocket bar's More).
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const opener = document.activeElement;
    const id = requestAnimationFrame(() => drawerRef.current?.querySelector('button[aria-label="Close menu"]')?.focus({ preventScroll: true }));
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      setMobileOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener('keydown', onKey);
      const back = opener instanceof HTMLElement && opener !== document.body && document.contains(opener) && opener.offsetParent !== null ? opener : menuBtnRef.current;
      back?.focus({ preventScroll: true });
    };
  }, [mobileOpen]);

  // Live fix wave A1 (T1-10): the proxy checks only the cookie's signature, so
  // a REVOKED session still gets the frame — with every call failing 401.
  // /api/me checks the live session row; a 401 there means this device is
  // signed out → back to /login (remembering the page) with a plain reason.
  // Bare pages never mount this frame, and isBarePath guards a redirect loop.
  useEffect(() => {
    let alive = true;
    fetch('/api/me')
      .then((r) => {
        if (!alive || r.status !== 401 || isBarePath(window.location.pathname)) return;
        window.location.replace(signedOutLoginUrl(window.location.pathname + window.location.search));
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // Bare pages — no sidebar, no topbar: login, the public /proof sales page,
  // and the DFY client workspace (it has its own minimal chrome).

  // Another Gmail in the same panel (PC6): Google's own account chooser.
  const switchGmail = async () => {
    const d = await fetch('/api/auth/google/start').then((r) => r.json()).catch(() => null);
    if (d?.url) window.location.assign(d.url);
  };

  const logout = async () => {
    setLoggingOut(true);
    try {
      await fetch('/api/logout', { method: 'POST' });
    } catch {}
    router.replace('/login');
  };

  // Feedback round 1 (C): full, clickable trail on every page at every width.
  const channelNames = Object.fromEntries(Object.entries(bySlug).map(([slug, c]) => [slug, channelDisplayName(c.label, slug)]));
  const crumbs = pageMissing ? notFoundCrumbs() : buildBreadcrumbs(pathname, { items: ALL_NAV_ITEMS, menu: MENU_ITEMS, channelNames })
    // a channel page sits under the calendar: there is no list page any more
    .map((c) => (c.href === '/channels' ? { label: 'Calendar', href: '/', current: false } : c));
  const showCrumbs = hydrated || !crumbs.some((c) => c.guessed);
  // Live fix wave C1 (T1-25): every page its own tab title, from its crumb.
  const tabLabel = tabTitle(crumbs);
  useEffect(() => {
    document.title = tabLabel;
    // Next streams the root metadata <title> AFTER this effect on dynamic
    // pages and overwrites it (live check 2026-11-20: 25/27 tabs read the
    // default). Re-apply whenever the head title changes away from ours.
    const head = document.head;
    if (!head || typeof MutationObserver === 'undefined') return undefined;
    const obs = new MutationObserver(() => {
      if (document.title !== tabLabel) document.title = tabLabel;
    });
    obs.observe(head, { subtree: true, childList: true, characterData: true });
    return () => obs.disconnect();
  }, [tabLabel]);

  const sidebarInner = (collapsedState, isMobile = false) => (
    <>
      <Brand collapsed={collapsedState && !isMobile} />
      <NavGroups collapsed={collapsedState && !isMobile} onNavigate={() => setMobileOpen(false)} channels={sideChannels} role={me?.role} />
      <div className={cn('qs-side-foot p-3 shrink-0', collapsedState && !isMobile ? 'flex flex-col items-center gap-2' : 'flex items-center justify-between')}>

        {!isMobile ? (
          <button
            className="qs-side-collapse"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsedState ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsedState ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsedState ? <ChevronsRight size={14} /> : <ChevronsLeft size={14} />}
          </button>
        ) : null}
      </div>
    </>
  );

  return (
    <ConfirmProvider>
    <NavProgress />
    <div className="qs-panel min-h-screen flex bg-bg">
      {/* desktop sidebar */}
      <aside
        className="hidden lg:flex flex-col sticky top-0 h-screen shrink-0 z-30 qs-side transition-[width] duration-200 ease-out"
        style={{ width: collapsed ? 64 : 248 }}
      >
        {sidebarInner(collapsed)}
      </aside>

      {/* mobile drawer */}
      {mobileOpen ? (
        <div className="lg:hidden fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
          <aside ref={drawerRef} className="absolute inset-y-0 left-0 w-[250px] qs-side flex flex-col pop-in">
            <button className="absolute top-2 right-2 z-10 w-11 h-11 flex items-center justify-center rounded-lg text-[#98a2a7] hover:text-white transition-colors" onClick={() => setMobileOpen(false)} aria-label="Close menu">
              <X size={16} />
            </button>
            {sidebarInner(false, true)}
          </aside>
        </div>
      ) : null}

      {/* main column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-40 h-[64px] border-b border-line bg-bg">
          <div className="h-full px-4 md:px-6 flex items-center gap-2 md:gap-3">
            <button ref={menuBtnRef} className="lg:hidden icon-btn shrink-0" onClick={() => setMobileOpen(true)} aria-label="Open menu" aria-expanded={mobileOpen}>
              <Menu size={16} />
            </button>

            {/* One line at every width: earlier crumbs truncate, the current page keeps most of the room.
                Phones (T1-27): a deep trail collapses to "… › parent › page". */}
            <nav aria-label="Breadcrumb" className="flex-1 min-w-0">
              <ol className="flex items-center min-w-0 overflow-hidden whitespace-nowrap t-13">
                {showCrumbs ? phoneCrumbs(crumbs).map((c, idx) => (
                  <li key={`${idx}-${c.label}`} className={cn('flex items-center min-w-0', c.current && 'shrink-0 max-w-[65%] md:max-w-none md:shrink', c.only === 'phone' && 'md:hidden', c.only === 'desk' && 'hidden md:flex')}>
                    {c.sep ? <ChevronRight size={13} aria-hidden="true" className="shrink-0 mx-1 text-faint" /> : null}
                    {c.current ? (
                      <span aria-current="page" className="min-w-0 truncate font-semibold text-ink">{c.label}</span>
                    ) : c.ellipsis ? (
                      <Link href={c.href} title={c.title} aria-label={c.title} className="shrink-0 px-0.5 text-faint hover:text-ink transition-colors">…</Link>
                    ) : (
                      <Link href={c.href} className="min-w-0 max-w-[96px] md:max-w-[220px] truncate text-faint hover:text-ink transition-colors">{c.label}</Link>
                    )}
                  </li>
                )) : null}
              </ol>
            </nav>

            <div className="shrink-0">
              <ThemeToggle />
            </div>

            <div className="relative shrink-0">
              <button
                ref={avatarRef}
                className="flex items-center justify-center w-8 h-8 rounded-full font-display font-bold t-12 shrink-0 cursor-pointer relative before:absolute before:-inset-1 before:content-[''] transition-transform duration-100 ease-out hover:scale-105 active:scale-[0.96]"
                style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}
                onClick={() => setUserOpen((o) => !o)}
                aria-label="Account menu"
                aria-expanded={userOpen}
                title={me ? `${me.name || me.email}` : "Account menu"}
              >
                {me ? initialsOf(me.name, me.email) : '··'}
              </button>
              <HeaderPopover open={userOpen} anchorRef={avatarRef} onClose={() => setUserOpen(false)} width={220} label="Account">
                <div className="px-4 py-3 border-b border-border-tertiary">
                  <p className="t-12 font-semibold text-fg-primary break-words">{me?.name || me?.email || 'Signed in'}</p>
                  <p className="t-11 text-fg-quaternary mt-0.5 break-words">{me?.email || ''}</p>
                </div>
                <button onClick={switchGmail} className="w-full flex items-center gap-2.5 px-4 py-2.5 t-12 font-semibold text-ink transition-colors hover:bg-bg-secondary">
                  <UserSwitch size={15} weight="bold" aria-hidden /> Switch Gmail
                </button>
                <button
                  onClick={logout}
                  disabled={loggingOut}
                  className="w-full flex items-center gap-2.5 px-4 py-2.5 t-12 font-semibold transition-colors hover:bg-bg-secondary disabled:opacity-50 text-error-primary"
                >
                  <LogOut size={14} />
                  {loggingOut ? 'Signing out…' : 'Log out'}
                </button>
              </HeaderPopover>
            </div>
          </div>
        </header>

        <main className="relative w-full px-4 md:px-6 pt-5 pb-[calc(88px+env(safe-area-inset-bottom))] md:py-7 max-w-[1320px] mx-auto">
          <div key={pathname} className="fade-up">
            {children}
          </div>
          <footer className="mt-14 pb-6 flex items-center justify-between gap-3 t-11 text-fg-quaternary">
            <span>Quarry Studio. Your videos are made in the cloud, so this computer can be off.</span>
          </footer>
        </main>
      </div>

      <PocketBar onMore={() => setMobileOpen(true)} role={me?.role} />
    </div>
    </ConfirmProvider>
  );
}
