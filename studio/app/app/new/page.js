'use client';
// #132 public service S7 — /app/new: pick one of your uploaded videos and a
// connected TikTok account → a draft post → the composer (spec D7). Making a
// draft sends nothing to TikTok. Reads only /api/svc/*.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, ArrowRight } from 'lucide-react';
import SvcShell from '@/components/svc/SvcShell';

const fmtSize = (b) => (b ? `${(Number(b) / 1_048_576).toFixed(1)} MB` : '');

export default function NewPostPage() {
  const [state, setState] = useState({ phase: 'loading' });
  const [mediaId, setMediaId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();

  useEffect(() => {
    document.title = 'New post · Quarry Studio';
    let alive = true;
    Promise.all([fetch('/api/svc/media', { cache: 'no-store' }), fetch('/api/svc/tiktok/accounts', { cache: 'no-store' })])
      .then(async ([m, a]) => {
        if (!alive) return;
        if (m.status === 401 || a.status === 401) { window.location.replace('/app/sign-in?next=%2Fapp%2Fnew'); return; }
        const md = await m.json().catch(() => ({}));
        const ad = await a.json().catch(() => ({}));
        if (!m.ok || !a.ok) { setState({ phase: 'error', message: md.error || ad.error || 'Could not load your videos and accounts.' }); return; }
        const media = (md.media || []).filter((x) => x.status === 'ready');
        const accounts = (ad.accounts || []).filter((x) => x.status === 'connected' && !x.needsReconnect);
        setState({ phase: 'ready', media, accounts, configured: ad.configured !== false });
        if (media.length === 1) setMediaId(media[0].id);
        if (accounts.length === 1) setAccountId(accounts[0].id);
      })
      .catch(() => alive && setState({ phase: 'error', message: 'Network error. Try again.' }));
    return () => { alive = false; };
  }, []);

  async function next() {
    if (!mediaId || !accountId || busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/svc/posts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mediaId, accountId }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok || (r.status === 409 && d.id)) { router.push(`/app/compose/${encodeURIComponent(d.id)}`); return; }
      setError(d.error || 'Could not start the post.');
    } catch {
      setError('Network error. Try again.');
    } finally {
      setBusy(false);
    }
  }

  let content;
  if (state.phase === 'loading') content = <p className="t-13 text-faint flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Loading…</p>;
  else if (state.phase === 'error') content = <div className="card p-5"><p className="t-13 text-faint">{state.message}</p></div>;
  else {
    const { media, accounts, configured } = state;
    content = (
      <div className="flex flex-col gap-5">
        <fieldset className="card p-4">
          <legend className="t-13 font-semibold text-ink px-1">1. Video</legend>
          {media.length === 0 ? (
            <p className="t-13 text-faint">No uploaded video yet. <Link href="/app" className="underline underline-offset-2">Upload one first</Link>.</p>
          ) : (
            <ul className="flex flex-col gap-2 mt-1">
              {media.map((m) => (
                <li key={m.id}>
                  <label className="flex items-center gap-2 t-13 text-ink">
                    <input type="radio" name="media" value={m.id} checked={mediaId === m.id} onChange={() => setMediaId(m.id)} />
                    Video from {new Date(m.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                    <span className="text-faint">{[m.durationS ? `${Math.round(m.durationS)} s` : '', fmtSize(m.bytes)].filter(Boolean).join(' · ')}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        <fieldset className="card p-4">
          <legend className="t-13 font-semibold text-ink px-1">2. TikTok account</legend>
          {accounts.length === 0 ? (
            <p className="t-13 text-faint">
              {configured ? <>No TikTok account connected. <Link href="/app/accounts" className="underline underline-offset-2">Connect TikTok</Link>.</> : 'TikTok isn\u2019t set up yet. Posting will be possible soon.'}
            </p>
          ) : (
            <ul className="flex flex-col gap-2 mt-1">
              {accounts.map((a) => (
                <li key={a.id}>
                  <label className="flex items-center gap-2 t-13 text-ink">
                    <input type="radio" name="account" value={a.id} checked={accountId === a.id} onChange={() => setAccountId(a.id)} />
                    {a.displayName}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        {error ? <p className="t-13" role="alert" style={{ color: 'var(--bad)' }}>{error}</p> : null}
        <div>
          <button type="button" onClick={next} disabled={!mediaId || !accountId || busy} className="btn btn-primary h-11 px-4 flex items-center gap-2">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <ArrowRight size={15} />} Continue to the post settings
          </button>
          <p className="t-12 text-faint mt-2">Nothing is sent to TikTok yet. You choose the settings on the next screen.</p>
        </div>
      </div>
    );
  }

  return (
    <SvcShell>
      <h1 className="font-display font-bold t-20 text-ink mb-4">New post</h1>
      {content}
    </SvcShell>
  );
}
