'use client';
// #132 Phase 4 (spec D9, EARS S4-14, S4-15) — the Analytics "Facebook & Instagram"
// card. Per channel, over the same 7/28/90 days as the leaderboard: YouTube views
// gained, Facebook plays gained, Instagram views gained and Reels posted.
// Reads /api/analytics/social (Neon only, filled nightly). Unknown reads "—",
// a channel with no linked Page reads "not linked", never 0. The owner sees
// "Stats need a reconnect" with the Reconnect button; others see "—".
import { useEffect, useState } from 'react';
import { Film, RefreshCw } from 'lucide-react';
import { Card, CardHead, Chip, BrandMark, EmptyState } from '@/components/ui';
import { fmtCount } from '@/lib/social/metrics.mjs';

const dayLabel = (iso) => {
  const d = iso ? new Date(`${iso}T00:00:00Z`) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : '';
};

function GainCell({ cell }) {
  if (!cell || !cell.linked) return <Chip>not linked</Chip>;
  return <span className="tnum">{fmtCount(cell.gained)}</span>;
}

export default function SocialAnalyticsCard({ days, sel = 'all', brand = {}, brandOf }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = () => {
    setErr(false);
    fetch('/api/analytics/social?days=' + days)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
      .then((d) => { if (d?.error && !d.rows) throw new Error(d.error); setData(d); })
      .catch(() => { setData(null); setErr(true); });
  };
  // deferred a tick: loaders set state, which must not run synchronously in an effect
  useEffect(() => {
    let alive = true;
    Promise.resolve().then(() => { if (alive) load(); });
    return () => { alive = false; };
  }, [days]); // eslint-disable-line react-hooks/exhaustive-deps

  async function reconnect(slug) {
    setBusy(true);
    setMsg('');
    try {
      const r = await fetch(`/api/social/meta/start?slug=${encodeURIComponent(slug || '')}`);
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.url) { window.location.assign(d.url); return; }
      setMsg(d.error || `Couldn't start the Facebook connect (HTTP ${r.status}).`);
    } catch (e) {
      setMsg(`Couldn't start the Facebook connect — ${e.message || 'network error'}.`);
    }
    setBusy(false);
  }

  const rows = (data?.rows || []).filter((r) => sel === 'all' || r.slug === sel);
  const sub = `${sel === 'all' ? 'All channels' : brand[sel]?.label || sel} · Saved nightly · views gained in ${days} days${data?.sinceLabel ? ` (${data.sinceLabel})` : ''}`;

  return (
    <Card className="mb-5 overflow-hidden">
      <CardHead
        title="Facebook & Instagram"
        sub={sub}
        icon={Film}
        right={err ? <Chip tone="bad">unavailable</Chip> : data?.available === false ? <Chip tone="warn">no data yet</Chip> : data ? <Chip tone="info" dot>saved nightly</Chip> : null}
      />
      <div className="px-5 pb-5">
        {data?.stats?.message ? (
          <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <Chip tone="warn">{data.stats.message}</Chip>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => reconnect(data.stats.reconnectSlug)} disabled={busy}>Reconnect Facebook</button>
            {msg ? <span className="t-12 text-ink" role="status">{msg}</span> : null}
          </div>
        ) : null}
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="data">
              <thead>
                <tr>
                  <th>Channel</th>
                  <th>YouTube views</th>
                  <th>Facebook plays</th>
                  <th>Instagram views</th>
                  <th>Reels posted</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.slug}>
                    <td>
                      <span className="flex items-center gap-2.5">
                        {brandOf ? <BrandMark short={brandOf(r.slug).short} accent={brandOf(r.slug).accent} size={24} /> : null}
                        <span className="font-semibold">{brand[r.slug]?.label || r.slug}</span>
                      </span>
                    </td>
                    <td className="tnum">{fmtCount(r.youtube)}</td>
                    <td><GainCell cell={r.facebook} /></td>
                    <td><GainCell cell={r.instagram} /></td>
                    <td className="tnum">{fmtCount(r.reelsPosted)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="t-11 text-faint mt-2">
              Gained = latest reading minus the reading at the start of the window; a Reel posted inside the window counts from 0.
              Facebook counts first plays (no replays). Instagram numbers can take up to 2 days to settle.
              {data?.youtubeThrough ? ` YouTube data through ${dayLabel(data.youtubeThrough)}.` : ''}
            </p>
          </div>
        ) : err ? (
          <EmptyState icon={Film} title="Can't load the Reel numbers right now" sub="The saved numbers weren't readable — this is not zero.">
            <button className="btn btn-outline btn-sm mt-3" onClick={load}><RefreshCw size={13} /> Retry</button>
          </EmptyState>
        ) : !data ? (
          <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-6" />)}</div>
        ) : (
          <EmptyState icon={Film} title="No Reel numbers yet" sub="The nightly stats job (05:17 UTC) fills this once it is switched on." />
        )}
      </div>
    </Card>
  );
}
