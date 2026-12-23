'use client';
// #132 public service S7 — "My posts" on /app (spec D7.7, contracts): each
// post with its status in plain words, its time, a link once TikTok gives
// one, Continue for drafts and posts that need confirming, and Cancel for
// posts TikTok doesn't have yet. Reads only /api/svc/posts.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, Plus, ExternalLink, X } from 'lucide-react';
import { TEXT } from '@/lib/svc/svc-compose.mjs';

const fmt = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');

export default function PostList() {
  const [state, setState] = useState({ phase: 'loading', posts: [] });
  const [busy, setBusy] = useState('');

  const [tick, setTick] = useState(0);
  const load = () => setTick((t) => t + 1);
  useEffect(() => {
    let alive = true;
    fetch('/api/svc/posts', { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (alive) setState(r.ok ? { phase: 'ready', posts: d.posts || [] } : { phase: 'error', message: d.error || 'Could not load your posts.', posts: [] });
      })
      .catch(() => alive && setState({ phase: 'error', message: 'Network error. Try again.', posts: [] }));
    return () => { alive = false; };
  }, [tick]);

  async function cancel(id) {
    if (!window.confirm('Cancel this post? Nothing has been sent to TikTok yet.')) return;
    setBusy(id);
    try { await fetch(`/api/svc/posts/${encodeURIComponent(id)}`, { method: 'DELETE' }); } finally { setBusy(''); load(); }
  }

  const head = (
    <div className="flex items-center justify-between gap-3 mb-3">
      <h2 className="font-display font-bold t-16 text-ink">Posts</h2>
      <Link href="/app/new" className="btn btn-primary h-9 px-3 flex items-center gap-2"><Plus size={14} /> New post</Link>
    </div>
  );

  if (state.phase === 'loading') return <div className="card p-5">{head}<p className="t-13 text-faint flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Loading…</p></div>;
  if (state.phase === 'error') return <div className="card p-5">{head}<p className="t-13 text-faint">{state.message}</p></div>;
  if (!state.posts.length) {
    return (
      <div className="card p-5">
        {head}
        <p className="t-14 text-ink mb-1">No posts yet.</p>
        <p className="t-13 text-faint">Upload a video above, then press New post. Your scheduled and published posts show here.</p>
      </div>
    );
  }
  return (
    <div className="card p-5">
      {head}
      <ul className="flex flex-col divide-y divide-[var(--line)]">
        {state.posts.map((p) => (
          <li key={p.id} className="py-3 flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[12rem]">
              <p className="t-14 text-ink font-semibold">{p.label}</p>
              <p className="t-12 text-faint">
                TikTok{p.accountName ? ` · ${p.accountName}` : ''}{p.scheduledFor ? ` · ${fmt(p.scheduledFor)}` : ''}
              </p>
              {p.reason ? <p className="t-12 text-ink mt-0.5">{p.reason}</p> : null}
              {['queued', 'uploading', 'processing'].includes(p.status) ? <p className="t-12 text-faint mt-0.5">{TEXT.processing}</p> : null}
            </div>
            {p.permalink ? (
              <a href={p.permalink} target="_blank" rel="noopener noreferrer" className="btn h-9 px-3 flex items-center gap-2"><ExternalLink size={14} /> Open on TikTok</a>
            ) : null}
            {p.composable ? <Link href={`/app/compose/${p.id}`} className="btn h-9 px-3">Continue</Link> : null}
            {p.cancellable ? (
              <button type="button" onClick={() => cancel(p.id)} disabled={busy === p.id} className="btn h-9 px-3 flex items-center gap-2">
                {busy === p.id ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />} Cancel
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
