'use client';
// The scheduler's calendar (PC1 to PC3): one month and the chosen day beside
// it. With `slug` it is one channel's own calendar; without it, every channel.
// Days and times are on the viewer's own clock.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { CaretLeft, CaretRight, ArrowClockwise, FilmStrip, DeviceMobile } from '@phosphor-icons/react';
import { Card, Skeleton } from '@/components/ui';
import apiFetch from '@/components/shell/api-fetch';
import { channelDisplayName, channelInitials } from '@/lib/channel-display.mjs';
import { viewRange, shiftAnchor, groupByDay, localDayOf } from '@/lib/calendar-view.mjs';
import { cn } from '@/lib/utils';
import DayAgenda from './DayAgenda';
import ScriptDrawer from './ScriptDrawer';
import ScriptsReady from './ScriptsReady';
import { StepDots, StepKey } from './StepDots';
import { laneWord, stateOf, titleOf } from './item-state';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const KINDS = [['all', 'All'], ['published', 'Published'], ['scheduled', 'Scheduled'], ['private', 'Private'], ['planned', 'Planned']];
const MAX_IN_CELL = 3;

const noSubscribe = () => () => {};
const todayLocal = () => { const d = new Date(); return localDayOf(d.toISOString(), -d.getTimezoneOffset()); };
const dayKey = (it) => (it.at ? localDayOf(it.at, -new Date(it.at).getTimezoneOffset()) : it.date);
const fmt = (d, opts) => new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', ...opts }).format(new Date(`${d}T12:00:00Z`));
const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function Cell({ d, inMonth, isToday, chosen, items, brand, oneChannel, onPick }) {
  const real = items.filter((it) => it.kind !== 'free');
  const more = real.length - MAX_IN_CELL;
  const words = real.length ? `${real.length} ${real.length === 1 ? 'video' : 'videos'}` : 'nothing';
  return (
    <button
      type="button"
      data-kit="tile"
      className={cn('cal-cell', !inMonth && 'is-out', isToday && 'is-today', chosen && 'is-chosen')}
      aria-pressed={chosen}
      aria-label={`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}: ${words}`}
      onClick={() => onPick(d)}
    >
      <span className="cal-num tnum">{Number(d.slice(8))}</span>
      <span className="cal-dots" aria-hidden>
        {real.slice(0, 4).map((it, i) => <i key={i} style={{ background: brand(it.channel).accent }} data-kind={it.kind} />)}
      </span>
      <span className="cal-chips" aria-hidden>
        {real.slice(0, MAX_IN_CELL).map((it, i) => {
          const s = stateOf(it);
          const ahead = it.kind === 'planned';
          const Icon = ahead ? (it.lane === 'long' ? FilmStrip : DeviceMobile) : s.icon;
          return (
            <span key={i} className="cal-chip" data-kind={it.kind} data-plan={it.plan} style={{ '--ch': brand(it.channel).accent }}>
              <Icon size={12} weight="bold" style={{ color: ahead ? 'inherit' : s.ink }} />
              <b className="tnum">{it.at ? clock.format(new Date(it.at)) : '--:--'}</b>
              <span className="truncate">{oneChannel ? titleOf(it) : brand(it.channel).short}</span>
              {ahead || it.kind === 'waiting' ? <StepDots steps={it.steps} /> : null}
            </span>
          );
        })}
        {more > 0 ? <span className="cal-more">{more} more</span> : null}
      </span>
    </button>
  );
}

export default function VideoCalendar({ slug = null }) {
  const today = useSyncExternalStore(noSubscribe, todayLocal, () => null);
  const [pickedMonth, setMonth] = useState(null);
  const [pickedDay, setDay] = useState(null);
  const [channel, setChannel] = useState('all');
  const [kind, setKind] = useState('all');
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState(null);
  const [reading, setReading] = useState(null);

  const anchor = pickedMonth || today;
  const chosen = pickedDay || today;
  const range = useMemo(() => (anchor ? viewRange('month', anchor) : null), [anchor]);
  const key = range ? `${range.from}|${range.to}|${slug || ''}|${nonce}` : null;

  useEffect(() => {
    if (!key) return undefined;
    let alive = true;
    const [from, to] = key.split('|');
    apiFetch(`/api/calendar?from=${from}&to=${to}${slug ? `&channel=${encodeURIComponent(slug)}` : ''}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d.ok === false) throw new Error(d.error || `The server answered ${r.status}.`);
        if (alive) setResult({ key, data: d });
      })
      .catch((e) => { if (alive) setResult({ key, err: e.message || 'No connection.' }); });
    return () => { alive = false; };
  }, [key, slug]);

  const current = result?.key === key ? result : null;
  const data = current?.data || null;
  const brands = useMemo(() => Object.fromEntries((data?.channels || []).map((c) => [
    c.slug, { ...c, name: channelDisplayName(c.name, c.slug), short: channelInitials(c.name, c.slug) },
  ])), [data]);
  const brand = (s) => brands[s] || { name: s, accent: 'var(--muted)', short: '' };

  const month = anchor ? anchor.slice(0, 7) : '';
  const ofChannel = useMemo(() => (data?.items || []).filter((it) => channel === 'all' || it.channel === channel), [data, channel]);
  const counts = useMemo(() => {
    const c = { all: 0 };
    for (const it of ofChannel) {
      if (it.kind === 'free' || !String(dayKey(it)).startsWith(month)) continue;
      c.all += 1;
      c[it.kind] = (c[it.kind] || 0) + 1;
    }
    return c;
  }, [ofChannel, month]);
  const byDay = useMemo(() => groupByDay(ofChannel.filter((it) => kind === 'all' || it.kind === kind), dayKey), [ofChannel, kind]);

  const go = (dir) => {
    const next = shiftAnchor('month', anchor, dir);
    setMonth(next);
    setDay(next.slice(0, 7) === today.slice(0, 7) ? today : next);
  };
  const names = (list) => list.map((s) => brand(s).name).join(', ');

  return (
    <div className="cal">
      <ScriptsReady stock={data?.stock} brand={brand} only={channel === 'all' ? null : channel} />
      <div className="cal-bar">
        <h2 className="font-title t-20 font-semibold text-ink min-w-[9.5rem]">{anchor ? fmt(anchor, { month: 'long', year: 'numeric' }) : ' '}</h2>
        <div className="flex items-center gap-1">
          <button type="button" className="icon-btn" aria-label="Month before" onClick={() => go(-1)} disabled={!anchor}><CaretLeft size={16} weight="bold" aria-hidden /></button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => { setMonth(null); setDay(null); }}>Today</button>
          <button type="button" className="icon-btn" aria-label="Month after" onClick={() => go(1)} disabled={!anchor}><CaretRight size={16} weight="bold" aria-hidden /></button>
        </div>
        <div className="cal-kinds" role="group" aria-label="Show videos">
          {KINDS.map(([k, word]) => (
            <button key={k} type="button" data-kit="toggle" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {word}{data ? <span className="tnum">{counts[k] || 0}</span> : null}
            </button>
          ))}
        </div>
      </div>

      {!slug && data ? (
        <div className="cal-channels" role="group" aria-label="Show channel">
          <button type="button" data-kit="toggle" aria-pressed={channel === 'all'} onClick={() => setChannel('all')}>All channels</button>
          {Object.values(brands).map((b) => (
            <button key={b.slug} type="button" data-kit="toggle" aria-pressed={channel === b.slug} onClick={() => setChannel(b.slug)}>
              <i style={{ background: b.accent }} aria-hidden /> {b.name}
            </button>
          ))}
        </div>
      ) : null}

      {data?.offline?.length ? (
        <p className="t-13 mb-3" role="status" style={{ color: 'var(--warn-ink)' }}>
          YouTube didn&apos;t answer for {names(data.offline)}. Showing our own upload records there, so private videos may be missing.
        </p>
      ) : null}

      {current?.err ? (
        <Card className="p-8 text-center">
          <p className="t-15 font-semibold text-ink">The calendar can&apos;t load right now</p>
          <p className="t-13 text-muted mt-1">{current.err}</p>
          <button type="button" className="btn btn-outline mt-4" onClick={() => setNonce((n) => n + 1)}><ArrowClockwise size={15} weight="bold" aria-hidden /> Try again</button>
        </Card>
      ) : (
        <div className="cal-body">
          <div className="min-w-0">
          <div className="cal-grid" aria-busy={!data}>
            {WEEKDAYS.map((w) => <span key={w} className="cal-wd">{w}</span>)}
            {data && range ? range.days.map((d) => (
              <Cell key={d} d={d} inMonth={d.startsWith(month)} isToday={d === today} chosen={d === chosen} items={byDay[d] || []} brand={brand} oneChannel={Boolean(slug) || channel !== 'all'} onPick={setDay} />
            )) : [...Array(35)].map((_, i) => <Skeleton key={i} className="cal-skel" />)}
          </div>
          <StepKey />
          </div>
          {data && chosen ? (
            <DayAgenda
              title={chosen === today ? `Today, ${fmt(chosen, { day: 'numeric', month: 'long' })}` : fmt(chosen, { weekday: 'long', day: 'numeric', month: 'long' })}
              items={byDay[chosen] || []}
              brand={brand}
              showChannel={!slug}
              onRead={setReading}
            />
          ) : <Skeleton className="h-64 rounded-2xl" />}
        </div>
      )}
      <ScriptDrawer item={reading} sub={reading ? `${brand(reading.channel).name}, ${laneWord(reading)}` : ''} onClose={() => setReading(null)} />
    </div>
  );
}
