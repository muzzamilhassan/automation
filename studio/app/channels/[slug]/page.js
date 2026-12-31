'use client';
// One channel: its numbers on every platform, its own calendar, its upload
// times, and what was posted on the other platforms.
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Clock, Pause, Play, WarningCircle } from '@phosphor-icons/react';
import { Card, CardHead, Chip, EmptyState, PageSkeleton, BrandMark } from '@/components/ui';
import { useConfirm } from '@/components/ConfirmDialog';
import { useMe } from '@/components/use-me';
import { PageMissingMark } from '@/components/shell/page-missing';
import PlatformCards from '@/components/PlatformCards';
import VideoCalendar from '@/components/calendar/VideoCalendar';
import UploadTimes from '@/components/UploadTimes';
import DistributionPanel from '@/components/DistributionPanel';
import { channelDisplayName, channelInitials } from '@/lib/channel-display.mjs';

const json = async (url) => {
  const r = await fetch(url);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `The server answered ${r.status}.`);
  return d;
};

export default function ChannelPage() {
  const slug = decodeURIComponent(String(useParams()?.slug || ''));
  const confirm = useConfirm();
  const me = useMe();
  const [data, setData] = useState(null); // null · { err } · { channel }
  const [gained, setGained] = useState(null);
  const [tiktok, setTiktok] = useState(null);
  const [places, setPlaces] = useState([]);
  const [times, setTimes] = useState(false);
  const [msg, setMsg] = useState(null);
  const closeTimes = useCallback(() => setTimes(false), []);

  const load = useCallback(() => json('/api/overview')
    .then((d) => setData({ channel: (d.channels || []).find((c) => c.slug === slug) || null, down: d.degraded || [] }))
    .catch((e) => setData({ err: e.message })), [slug]);

  useEffect(() => {
    let alive = true;
    Promise.resolve().then(() => { if (alive) load(); });
    json('/api/analytics/social?days=28').then((d) => { if (alive) setGained((d.rows || []).find((r) => r.slug === slug) || null); }).catch(() => {});
    json(`/api/social/publications?slug=${encodeURIComponent(slug)}`).then((d) => { if (alive) setPlaces(d.destinations || []); }).catch(() => {});
    json(`/api/social/destinations?slug=${encodeURIComponent(slug)}`)
      .then((d) => { if (alive) setTiktok(d.enabled ? (d.accounts || []).find((a) => a.id === d.selectedId) || null : null); }).catch(() => {});
    return () => { alive = false; };
  }, [load, slug]);

  if (!data) return <PageSkeleton />;
  if (data.err) {
    return (
      <Card className="p-6">
        <EmptyState icon={WarningCircle} title="This channel can't load right now" sub={data.err}>
          <button type="button" className="btn btn-outline mt-3" onClick={() => { setData(null); load(); }}>Try again</button>
        </EmptyState>
      </Card>
    );
  }
  const c = data.channel;
  if (!c) {
    return (
      <Card className="p-6">
        <PageMissingMark />
        <EmptyState icon={WarningCircle} title="Channel not found" sub="It may have been removed or renamed." />
      </Card>
    );
  }

  const label = channelDisplayName(c.label, slug);
  const canManage = me?.role === 'owner' || me?.role === 'staff';
  const setFlow = async (on) => {
    const ok = await confirm(on
      ? { title: `Start ${label} again?`, body: 'The next daily run makes and uploads videos again.', confirmLabel: 'Start uploads', tone: 'primary' }
      : { title: `Pause ${label}?`, body: 'No new videos will be made. Videos already scheduled on YouTube still go public.', confirmLabel: 'Pause uploads', tone: 'danger' });
    if (!ok) return;
    setMsg(null);
    const r = await fetch('/api/channels/flow', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug, on }) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    setMsg(r?.ok ? { ok: true, text: on ? 'Uploads are on again.' : 'Uploads are paused.' } : { text: d?.error || 'That didn’t work. Try again.' });
    load();
  };

  return (
    <div className="min-w-0">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3 mb-5">
        <BrandMark short={channelInitials(c.label, slug)} accent={c.accent} size={52} />
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="font-title t-28 font-semibold text-ink leading-tight break-words">{label}</h1>
          <p className="t-13 text-muted mt-1 flex flex-wrap items-center gap-2">
            {c.yt?.handle || c.handle} {c.flowPaused ? <Chip tone="warn">Uploads paused</Chip> : <Chip tone="ok">Uploads on</Chip>}
          </p>
        </div>
        {canManage ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={() => setTimes(true)}><Clock size={17} weight="bold" aria-hidden /> Upload times</button>
            <button type="button" className="btn btn-outline" onClick={() => setFlow(Boolean(c.flowPaused))}>
              {c.flowPaused ? <><Play size={16} weight="bold" aria-hidden /> Start uploads</> : <><Pause size={16} weight="bold" aria-hidden /> Pause uploads</>}
            </button>
          </div>
        ) : null}
      </header>
      {msg ? <p role="status" className="t-13 mb-4" style={{ color: msg.ok ? 'var(--ok-ink)' : 'var(--bad-ink)' }}>{msg.text}</p> : null}

      <PlatformCards channel={c} gained={gained} tiktok={tiktok} places={places} down={data.down} />
      <VideoCalendar slug={slug} />

      <Card className="mt-8">
        <CardHead title="Posts on other platforms" />
        <div className="px-5 pb-5"><DistributionPanel slug={slug} /></div>
      </Card>
      <UploadTimes slug={slug} label={label} open={times} onClose={closeTimes} />
    </div>
  );
}
