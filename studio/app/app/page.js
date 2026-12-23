'use client';
// Public service S1 (spec 2026-12-23) — the creator's home, /app ("My posts").
// S1 shows who is signed in, the account state (waitlisted / suspended) and
// an empty posts list; connecting TikTok, uploads and the composer arrive in
// later slices. Reads only /api/svc/me — never a panel API.
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import SvcShell from '@/components/svc/SvcShell';
import UploadBox from '@/components/svc/UploadBox'; // S4: shown to active creators only
import { SVC_BETA_BANNER } from '@/lib/svc/svc-legal.mjs';

export default function CreatorHome() {
  const [state, setState] = useState({ phase: 'loading' });

  useEffect(() => {
    document.title = 'My posts · Quarry Studio';
    let alive = true;
    fetch('/api/svc/me', { cache: 'no-store' })
      .then(async (r) => {
        if (!alive) return;
        if (r.status === 401) {
          window.location.replace('/app/sign-in?next=%2Fapp');
          return;
        }
        const d = await r.json().catch(() => ({}));
        if (r.ok) setState({ phase: 'ready', me: d });
        else setState({ phase: 'error', status: r.status, message: d.error || 'Something went wrong.' });
      })
      .catch(() => alive && setState({ phase: 'error', status: 0, message: 'Network error. Try again.' }));
    return () => { alive = false; };
  }, []);

  if (state.phase === 'loading') {
    return (
      <SvcShell>
        <p className="t-13 text-faint flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Loading…</p>
      </SvcShell>
    );
  }

  if (state.phase === 'error') {
    const suspended = state.status === 403 && state.message === 'account suspended';
    return (
      <SvcShell>
        <div className="card p-5">
          <h1 className="font-display font-bold t-18 text-ink mb-2">{suspended ? 'Account suspended' : 'Could not load your account'}</h1>
          <p className="t-13 text-faint">
            {suspended
              ? 'This account has been suspended, so nothing can be posted from it. Contact support if you think this is a mistake.'
              : state.message}
          </p>
        </div>
      </SvcShell>
    );
  }

  const { me } = state;
  return (
    <SvcShell>
      {!me.tiktokAudited ? (
        <p className="t-13 mb-5 px-3 py-2 rounded-lg border border-line bg-surface-2 text-ink" role="note">{SVC_BETA_BANNER}</p>
      ) : null}
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <h1 className="font-display font-bold t-20 text-ink">My posts</h1>
        <span className="t-12 text-faint truncate">
          {me.name || me.email}{me.isOperator ? ' · operator' : ''}
        </span>
      </div>
      {me.status === 'waitlisted' ? (
        <div className="card p-5">
          <h2 className="font-display font-bold t-16 text-ink mb-2">You&apos;re on the waitlist</h2>
          <p className="t-13 text-faint leading-relaxed">
            The free beta is full or not open yet. We&apos;ll open your account when a spot is free. Until then you
            can&apos;t connect accounts, upload or post.
          </p>
        </div>
      ) : (
        <>
        <UploadBox />
        <div className="card p-5">
          <p className="t-14 text-ink mb-1">No posts yet.</p>
          <p className="t-13 text-faint">Your scheduled and published posts will show here.</p>
        </div>
        </>
      )}
    </SvcShell>
  );
}
