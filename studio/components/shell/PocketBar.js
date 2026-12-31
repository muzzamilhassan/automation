'use client';
// Phone-only bottom bar: the calendar, the Gmail accounts, and the channel
// list (which opens the menu drawer).
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Television } from '@phosphor-icons/react';
import { MENU_ITEMS } from './nav';

const tabClass = 'relative flex flex-col items-center justify-center gap-1 min-h-[56px] min-w-[44px] t-11 font-semibold transition-colors';

export default function PocketBar({ onMore, role }) {
  const pathname = usePathname() || '/';
  const tabs = MENU_ITEMS.filter((t) => !t.ownerOnly || role !== 'staff');
  const inChannel = pathname.startsWith('/channels/');
  return (
    <nav
      aria-label="Pocket navigation"
      className="md:hidden fixed inset-x-0 bottom-0 z-40 border-t"
      style={{ background: 'var(--surface)', borderColor: 'var(--line)', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="flex [&>*]:flex-1">
        {tabs.map((t) => {
          const active = pathname === t.href;
          const Icon = t.icon;
          return (
            <Link key={t.href} href={t.href} aria-current={active ? 'page' : undefined} className={tabClass} style={{ color: active ? 'var(--accent)' : 'var(--muted)' }}>
              <Icon size={23} weight={active ? 'fill' : 'duotone'} aria-hidden />
              <span>{t.label}</span>
            </Link>
          );
        })}
        <button type="button" onClick={() => onMore?.()} className={`${tabClass} cursor-pointer`} style={{ color: inChannel ? 'var(--accent)' : 'var(--muted)' }} aria-label="Channels: open the list">
          <Television size={23} weight={inChannel ? 'fill' : 'duotone'} aria-hidden />
          <span>Channels</span>
        </button>
      </div>
    </nav>
  );
}
