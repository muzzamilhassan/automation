'use client';
// #132 Phase 1 (spec D8, EARS S1-9) — read-only "Distribution" list for one
// channel: where its videos are queued to go (Facebook / Instagram / TikTok)
// and what happened. Phase 1 is shadow mode, so rows say "Shadow — not
// posted" honestly. No buttons until Phase 2.
import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Chip } from '@/components/ui';

const YT_ID = /^[A-Za-z0-9_-]{6,20}$/;
const KIND = { short: 'Short', doc: 'Documentary', clip: 'Clip' };
const fmtWhen = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export default function DistributionPanel({ slug }) {
  const [state, setState] = useState({ phase: 'loading', rows: [], note: '' });
  useEffect(() => {
    let live = true;
    fetch(`/api/social/publications?slug=${encodeURIComponent(slug)}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
        if (!live) return;
        const note = d.available === false ? (d.error || "Distribution records aren't available on this server.") : '';
        setState({ phase: 'done', rows: Array.isArray(d.publications) ? d.publications : [], note });
      })
      .catch(() => { if (live) setState({ phase: 'done', rows: [], note: "Couldn't load distribution records right now." }); });
    return () => { live = false; };
  }, [slug]);

  if (state.phase === 'loading') return <p className="t-12 text-muted">Loading distribution…</p>;
  return (
    <div className="space-y-2">
      {state.note ? <p className="t-12 text-muted">{state.note}</p> : null}
      {state.rows.length ? (
        <ul className="divide-y divide-[var(--line)]">
          {state.rows.map((p) => (
            <li key={p.id} className="py-2 flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
              <Chip tone={p.tone}>{p.statusLabel}</Chip>
              <span className="t-12 text-ink shrink-0">{p.platformLabel}</span>
              <span className="t-11 text-faint shrink-0">{KIND[p.sourceKind] || 'Video'}</span>
              {p.permalink ? (
                <a href={p.permalink} target="_blank" rel="noreferrer" className="t-13 text-ink break-words min-w-0 flex-1 hover:underline">
                  {p.title || p.sourceVideoId} <ExternalLink size={11} className="inline text-faint" aria-hidden />
                </a>
              ) : YT_ID.test(p.sourceVideoId) ? (
                <a href={`https://www.youtube.com/watch?v=${p.sourceVideoId}`} target="_blank" rel="noreferrer" className="t-13 text-ink break-words min-w-0 flex-1 hover:underline" title="The YouTube video this came from">
                  {p.title || p.sourceVideoId} <ExternalLink size={11} className="inline text-faint" aria-hidden />
                </a>
              ) : (
                <span className="t-13 text-ink break-words min-w-0 flex-1">{p.title || p.sourceVideoId}</span>
              )}
              <span className="t-11 text-faint tnum shrink-0">{fmtWhen(p.createdAt)}</span>
            </li>
          ))}
        </ul>
      ) : !state.note ? (
        <p className="t-12 text-muted">Nothing queued for other platforms yet. When distribution is switched on, each new video shows here with where it was sent.</p>
      ) : null}
    </div>
  );
}
