'use client';
// The programme strip on Today (spec 2026-12-31-premium-panel, PP3–PP5): one
// shared time scale above the channel rows and one rail per channel. All the
// time maths is in lib/programme-rail.mjs (tested).
import { useCallback, useEffect, useState } from 'react';
import { Check } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import apiFetch from '@/components/shell/api-fetch';
import { railWindow, railQuery, railTicks, railMarks, railPct, markLabel, clock } from '@/lib/programme-rail.mjs';

// Name | rail | next upload. The scale, the now-line and every row share it.
export const RAIL_GRID = 'lg:grid lg:grid-cols-[264px_minmax(0,1fr)_148px] lg:gap-x-6';

// status: loading | ok | error. Checked on open, on refresh and every 5 min.
export function useProgramme(refreshKey) {
  const [state, setState] = useState({ status: 'loading', items: null });
  const load = useCallback(() => apiFetch(railQuery(railWindow()))
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((d) => (Array.isArray(d?.items) ? setState({ status: 'ok', items: d.items }) : Promise.reject(new Error('no items'))))
    .catch(() => setState((s) => (s.items ? s : { status: 'error', items: null }))), []);
  useEffect(() => {
    load();
    const t = setInterval(load, 300000);
    return () => clearInterval(t);
  }, [load, refreshKey]);
  return state;
}

function Frame({ lane }) {
  return <span className={cn('qs-frame', lane === 'long' ? 'is-long' : 'is-short')} aria-hidden />;
}

const dayName = (ms) => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });

export function RailScale({ now }) {
  const win = railWindow(now);
  return (
    <div className={cn('hidden px-5 h-9 border-b border-line t-11 text-faint tnum', RAIL_GRID)} aria-hidden>
      <span />
      <span className="relative">
        {railTicks(win).map((t) => (
          <span key={t.ms} className={cn('absolute top-1/2 -translate-y-1/2 whitespace-nowrap pl-1.5', t.midnight && 'font-semibold text-ink')} style={{ left: `${t.pct}%` }}>
            {t.midnight ? dayName(t.ms) : clock(t.ms)}
          </span>
        ))}
      </span>
      <span className="self-center text-right">Next</span>
    </div>
  );
}

// Hour lines and the now-line, drawn once behind all rows.
export function RailGridLines({ now }) {
  const win = railWindow(now);
  return (
    <div className={cn('hidden absolute inset-0 px-5 pointer-events-none', RAIL_GRID)} aria-hidden>
      <span />
      <span className="relative">
        {railTicks(win).map((t) => (
          <span key={t.ms} className="absolute inset-y-0 w-px" style={{ left: `${t.pct}%`, background: t.midnight ? 'var(--line-strong)' : 'var(--line)' }} />
        ))}
        <span className="absolute inset-y-0 w-0.5" style={{ left: `${railPct(win.now, win)}%`, background: 'var(--accent)' }}>
          <span className="absolute top-0 left-0 px-1.5 rounded-br-md t-11 font-semibold leading-5" style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}>Now</span>
        </span>
      </span>
      <span />
    </div>
  );
}

export function Rail({ programme, slug, accent, now }) {
  if (programme?.status !== 'ok') {
    return programme?.status === 'loading' ? <span className="hidden lg:block skeleton h-7 self-center" /> : <span className="hidden lg:block" />;
  }
  const marks = railMarks(programme.items, slug, railWindow(now));
  return (
    <span className="hidden lg:block relative" style={{ '--mark': accent }}>
      {marks.map((m) => {
        const body = (
          <>
            {m.kind === 'published' ? <Check size={14} weight="bold" aria-hidden /> : <Frame lane={m.lane} />}
            {clock(m.ms)}
          </>
        );
        const cls = cn('qs-rail-mark', `is-${m.kind}`);
        const place = { left: `min(${m.pct}%, calc(100% - 74px))`, top: `calc(50% + ${m.line * 18}px)` };
        const label = markLabel(m);
        return m.url ? (
          <a key={m.at + m.lane} href={m.url} target="_blank" rel="noreferrer" className={cn(cls, 'z-10')} style={place} title={label} aria-label={label}>{body}</a>
        ) : (
          <span key={m.at + m.lane} role="img" aria-label={label} title={label} className={cls} style={place}>{body}</span>
        );
      })}
    </span>
  );
}

export function RailLegend() {
  const item = 'inline-flex items-center gap-1.5';
  return (
    <span className="hidden lg:flex items-center gap-5 t-11 text-muted">
      <span className={item}><Frame lane="long" /> Long video</span>
      <span className={item}><Frame lane="short" /> Short</span>
      <span className={item}><Check size={14} weight="bold" aria-hidden /> Published</span>
      <span className={item}><span className="w-4 h-3 rounded-[4px] border-[1.5px] border-dashed border-line-strong" aria-hidden /> Open slot</span>
    </span>
  );
}
