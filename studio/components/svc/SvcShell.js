'use client';
// Public service S1 (spec 2026-12-23, D2) — the creator zone's own frame.
// Creator pages never mount the panel AppShell (lib/safe-next isBarePath), so
// nothing here fetches a panel API: only /api/svc/*. Import boundary D1.3
// (tests/svc-boundary.test.mjs): react, next/*, lucide-react, lib/svc only.
//
//   SvcShell         header (brand, creator nav Home / Accounts / Settings,
//                    sign out) + legal footer
//   SvcGoogleSignIn  the creator sign-in card body (accept Terms → Google)
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Pickaxe, LogOut, Loader2 } from 'lucide-react';

// The creator nav (slice S6 owns it; S8 builds /app/settings).
export const CREATOR_NAV = Object.freeze([
  { href: '/app', label: 'Home' },
  { href: '/app/accounts', label: 'Accounts' },
  { href: '/app/settings', label: 'Settings' },
]);

const FOOTER_LINKS = [
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
  { href: '/data-deletion', label: 'Data deletion' },
];

export function SvcBrand() {
  return (
    <span className="flex items-center gap-3">
      <span
        className="flex items-center justify-center w-9 h-9 rounded-xl shrink-0"
        style={{ background: 'linear-gradient(135deg, var(--accent), color-mix(in srgb, var(--accent) 55%, #22d3ee))' }}
      >
        <Pickaxe size={16} color="var(--accent-ink)" strokeWidth={2.4} />
      </span>
      <span className="font-display font-bold t-16 tracking-tight text-ink leading-none">Quarry Studio</span>
    </span>
  );
}

export function SvcFooter() {
  return (
    <footer className="mt-10 pb-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 t-12 text-faint">
      {FOOTER_LINKS.map((l) => (
        <Link key={l.href} href={l.href} className="underline underline-offset-2 hover:text-ink">
          {l.label}
        </Link>
      ))}
    </footer>
  );
}

export default function SvcShell({ children, signedIn = true }) {
  const [leaving, setLeaving] = useState(false);
  const pathname = usePathname() || '';
  const signOut = async () => {
    setLeaving(true);
    try {
      await fetch('/api/svc/logout', { method: 'POST' });
    } catch { }
    window.location.assign('/app/sign-in');
  };
  return (
    <div className="min-h-screen bg-bg flex flex-col">
      <header className="border-b border-line">
        <div className="max-w-3xl mx-auto px-4 min-h-16 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Link href="/app" aria-label="Quarry Studio, home"><SvcBrand /></Link>
          {signedIn ? (
            <nav className="flex flex-wrap items-center gap-x-4 gap-y-2 t-13" aria-label="Creator">
              {CREATOR_NAV.map((l) => {
                const here = l.href === '/app' ? pathname === '/app' : pathname === l.href || pathname.startsWith(l.href + '/');
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    aria-current={here ? 'page' : undefined}
                    className={`hover:underline underline-offset-2 ${here ? 'text-ink font-semibold' : 'text-faint'}`}
                  >
                    {l.label}
                  </Link>
                );
              })}
              <button type="button" onClick={signOut} disabled={leaving} className="btn h-9 px-3 flex items-center gap-2">
                {leaving ? <Loader2 size={14} className="animate-spin" /> : <LogOut size={14} />}
                Sign out
              </button>
            </nav>
          ) : null}
        </div>
      </header>
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-8">{children}</main>
      <SvcFooter />
    </div>
  );
}

// The creator's sign-in: tick "I agree" (the CURRENT legal version is sent
// and stored), then Google. Already signed in → straight on to `next`.
export function SvcGoogleSignIn({ next = '/app', legalVersion, open = false, error = '' }) {
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(error);

  useEffect(() => {
    let alive = true;
    fetch('/api/svc/me', { cache: 'no-store' })
      .then((r) => { if (alive && r.ok) window.location.replace(next); })
      .catch(() => {});
    return () => { alive = false; };
  }, [next]);

  const go = async () => {
    if (!agreed) return;
    setBusy(true);
    setMsg('');
    try {
      const q = new URLSearchParams({ accept: legalVersion, next });
      const r = await fetch(`/api/svc/auth/google/start?${q}`, { cache: 'no-store' });
      const d = await r.json().catch(() => ({}));
      if (r.ok && typeof d.url === 'string' && d.url.startsWith('https://accounts.google.com/')) {
        window.location.assign(d.url);
        return; // stay busy while the browser leaves
      }
      setMsg(typeof d.error === 'string' ? d.error : 'Google sign-in is not available right now. Try again later.');
    } catch {
      setMsg('Network error. Try again.');
    }
    setBusy(false);
  };

  return (
    <div>
      {!open ? (
        <p className="t-13 mb-4 px-3 py-2 rounded-lg border border-line bg-surface-2 text-ink">
          Sign-up is closed for now. New accounts join the waitlist, and we&apos;ll open yours when a spot is free.
        </p>
      ) : null}
      <label className="flex items-start gap-2 t-13 text-ink mb-4">
        <input type="checkbox" className="mt-1" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>
          I agree to the <Link href="/terms" className="underline underline-offset-2">Terms</Link> and the{' '}
          <Link href="/privacy" className="underline underline-offset-2">Privacy Policy</Link>.
        </span>
      </label>
      <button
        type="button"
        onClick={go}
        disabled={busy || !agreed}
        title={agreed ? undefined : 'Tick the box to agree to the Terms and the Privacy Policy first'}
        className="btn btn-primary w-full h-11 flex items-center justify-center gap-2"
        style={{ background: '#ffffff', color: '#17171c', border: '1px solid var(--line-strong)' }}
      >
        {busy ? <Loader2 size={15} className="animate-spin" /> : (
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.06H2.18A10.97 10.97 0 0 0 1 12c0 1.77.43 3.45 1.18 4.94l3.66-2.84z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
          </svg>
        )}
        {busy ? 'Opening Google…' : 'Continue with Google'}
      </button>
      {msg ? <p className="t-12 mt-3 px-1" role="alert" style={{ color: 'var(--bad)' }}>{msg}</p> : null}
    </div>
  );
}
