'use client';
// #132 public service, slice S8 (spec D11, SVC-36) — the creator's settings,
// /app/settings: who is signed in, and "Delete my account" (type DELETE,
// press the button → DELETE /api/svc/account → a confirmation code). Reads
// and writes only /api/svc/* (creator zone, import boundary D1.3).
// The link to this page from SvcShell's menu is added by slice S6.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, Trash2 } from 'lucide-react';
import SvcShell from '@/components/svc/SvcShell';

export default function CreatorSettings() {
  const [me, setMe] = useState(null);
  const [err, setErr] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);

  useEffect(() => {
    document.title = 'Settings · Quarry Studio';
    let alive = true;
    fetch('/api/svc/me', { cache: 'no-store' })
      .then(async (r) => {
        if (!alive) return;
        if (r.status === 401) {
          window.location.replace('/app/sign-in?next=%2Fapp%2Fsettings');
          return;
        }
        const d = await r.json().catch(() => ({}));
        if (r.ok) setMe(d);
        else setErr(d.error === 'account suspended' ? 'This account is suspended. To delete it, email support from the Data deletion page.' : d.error || 'Could not load your account.');
      })
      .catch(() => alive && setErr('Network error. Try again.'));
    return () => { alive = false; };
  }, []);

  const remove = async () => {
    if (typed !== 'DELETE') return;
    setBusy(true);
    setErr('');
    try {
      const r = await fetch('/api/svc/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: 'DELETE' }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.code) {
        setDone(d);
        return;
      }
      setErr(d.error || 'Your account could not be deleted. Try again in a minute.');
    } catch {
      setErr('Network error. Try again.');
    }
    setBusy(false);
  };

  if (done) {
    return (
      <SvcShell signedIn={false}>
        <div className="card p-5">
          <h1 className="font-display font-bold t-18 text-ink mb-2">Your account is being deleted</h1>
          <p className="t-13 text-muted leading-relaxed">
            You are signed out. {done.finished
              ? 'Your connected accounts, videos, captions and post records have been deleted.'
              : 'The last steps finish automatically, normally within 24 hours and always within 30 days.'}{' '}
            Posts already published stay on TikTok; delete them in the TikTok app.
          </p>
          <p className="overline mt-5">Confirmation code</p>
          <p className="font-mono t-16 text-ink mt-1 break-all">{done.code}</p>
          <p className="t-13 mt-4">
            <Link href={`/data-deletion/status/${done.code}`} className="underline underline-offset-2">What happens with this request</Link>
          </p>
        </div>
      </SvcShell>
    );
  }

  return (
    <SvcShell>
      <h1 className="font-display font-bold t-20 text-ink mb-5">Settings</h1>
      {!me && !err ? (
        <p className="t-13 text-faint flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Loading…</p>
      ) : null}
      {me ? (
        <div className="card p-5 mb-5">
          <p className="overline">Signed in as</p>
          <p className="t-14 text-ink mt-1">{me.name ? `${me.name} · ` : ''}{me.email}</p>
          {me.status === 'waitlisted' ? <p className="t-12 text-faint mt-1">Your account is on the waitlist.</p> : null}
        </div>
      ) : null}
      {me ? (
        <section className="card p-5" aria-labelledby="delete-title">
          <h2 id="delete-title" className="font-display font-bold t-16 text-ink mb-2">Delete my account</h2>
          <p className="t-13 text-muted leading-relaxed">
            This signs you out everywhere, removes Quarry Studio&apos;s access to your TikTok, cancels posts that have not gone out,
            and deletes your connected accounts, videos, captions, post records and account. It can&apos;t be undone.
            Posts already published stay on TikTok. <Link href="/data-deletion" className="underline underline-offset-2">How data deletion works</Link>
          </p>
          <label htmlFor="confirm-delete" className="block t-13 text-ink mt-4 mb-1.5">Type DELETE to confirm</label>
          <input
            id="confirm-delete"
            className="input h-10 w-full max-w-xs"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          <div className="mt-4">
            <button
              type="button"
              onClick={remove}
              disabled={busy || typed !== 'DELETE'}
              title={typed === 'DELETE' ? undefined : 'Type DELETE first'}
              className="btn btn-danger h-10 px-4 flex items-center gap-2"
            >
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
              {busy ? 'Deleting…' : 'Delete my account'}
            </button>
          </div>
        </section>
      ) : null}
      {err ? <p className="t-13 mt-4" role="alert" style={{ color: 'var(--bad)' }}>{err}</p> : null}
    </SvcShell>
  );
}
