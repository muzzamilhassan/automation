'use client';
// The "Today" home — feedback round 1 (2026-11-19, owner: "remove all extra
// detail from dashboard"). Exactly three things: the one-line verdict ("All
// good" / "N things need you"), one compact row per channel for today, and
// the views chart. Problems are LISTED only in the bell + Inbox; topics, trend
// radar and lifetime totals moved to the Analytics page.
import { Suspense, createContext, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  RefreshCw,
  CalendarDays,
  Radar,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Loader2,
  ChevronRight,
} from 'lucide-react';
import { Card, CardHead, Chip, PageSkeleton, EmptyState, BrandMark } from '@/components/ui';
import { MiniBars } from '@/components/charts';
import { useBrands } from '@/components/use-brands'; // #125: live brand marks
import { useOpenWarnings } from '@/components/use-open-warnings'; // #126: live alerts
import { useMe } from '@/components/use-me'; // P0-7: greet the signed-in user, never a hardcoded name
import { deriveVerdict, channelToday, nextSlot, fmtIn, reviewStatusFromHttp, todayMarks, verdictHref } from '@/lib/cockpit-verdict.mjs';
import { lastDataDay, fmtDay } from '@/lib/analytics-view.mjs'; // wave C2 (T2-20): "data through" from the real last point
import apiFetch from '@/components/shell/api-fetch';
import { cn } from '@/lib/utils';
import { displayChannel } from '@/lib/channel-display.mjs';
import { nextUp, clock } from '@/lib/programme-rail.mjs';
import { useProgramme, Rail, RailScale, RailGridLines, RailLegend, RAIL_GRID } from '@/components/ProgrammeRail';
import StationDots from '@/components/StationDots'; // Creator City P1 (item O): today's 7 stations per row
import RunStepsDrawer from '@/components/RunStepsDrawer';
import { stationsFromPayload, normalizeStrip, stripAria, matchRunUrl, stationsUrl, browserTimeZone } from '@/lib/station-dots-view.mjs';

const VERDICT_ICON = { all_good: CheckCircle2, needs_you: AlertTriangle, unknown: HelpCircle, loading: Loader2, empty: HelpCircle };
const TONE_INK = { ok: 'var(--ok-ink)', warn: 'var(--warn-ink)', bad: 'var(--bad-ink)', info: 'var(--info-ink)', plain: 'var(--muted)' };
const TONE_DOT = { ok: 'var(--ok)', warn: 'var(--warn)', bad: 'var(--bad)', info: 'var(--info)', plain: 'var(--faint)' };
// /api/overview `degraded` source keys → plain words (infra names, not channel data)
const SOURCE_WORD = { github: 'GitHub', runs: 'run history', youtube: 'YouTube stats', facebook: 'Facebook' };

// The one-line morning answer. Pure presentation — the rules live in
// lib/cockpit-verdict.mjs (tested). No list here: problems are listed only in
// the bell and the Inbox; this line links there.
function VerdictLine({ verdict, onRetry }) {
  const Icon = VERDICT_ICON[verdict.kind] || HelpCircle;
  const ink = TONE_INK[verdict.tone] || 'var(--muted)';
  const href = verdictHref(verdict);
  return (
    <Card className="mb-5 overflow-hidden" aria-live="polite">
      <div
        className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3"
        style={{ background: verdict.tone === 'plain' ? undefined : `color-mix(in srgb, ${TONE_DOT[verdict.tone]} 8%, transparent)` }}
      >
        <Icon size={20} className={'shrink-0' + (verdict.kind === 'loading' ? ' animate-spin' : '')} style={{ color: ink }} />
        <p className="min-w-0 flex-1 text-pretty">
          <span className="t-16 font-semibold text-ink" data-verdict={verdict.kind}>{verdict.headline}</span>
          {verdict.sub ? <span className="t-12 text-muted"> · {verdict.sub}</span> : null}
        </p>
        {href ? (
          <Link href={href} className="btn btn-sm btn-outline shrink-0">
            {href === '/review' ? 'Approve scripts' : 'See problems'} <ChevronRight size={14} />
          </Link>
        ) : null}
        {verdict.unknown.length ? (
          <button className="btn btn-sm btn-outline shrink-0" onClick={onRetry}>
            <RefreshCw size={14} /> Retry
          </button>
        ) : null}
      </div>
    </Card>
  );
}

// One compact row per channel for TODAY: state (made / waiting / not run /
// paused / YouTube error), a poster/episode mark only when made today, and
// the next upload slot. Each row opens that channel's own page.
// Creator City P1 (item O): each row also gets <RowStations> (below).
function TodayList({ channels, marks, now }) {
  const programme = useContext(StationsContext)?.programme || { status: 'loading', items: null };
  if (!channels.length) return null;
  return (
    <section className="mb-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 mb-3">
        <div>
          <h2 className="section-title">Today&apos;s programme</h2>
          <p className="t-12 text-muted">Six hours back and eighteen ahead, in your own time. &quot;Made today&quot; follows the UTC day.</p>
        </div>
        {programme.status === 'ok' ? <RailLegend /> : null}
      </div>
      {programme.status === 'error' ? (
        <p className="t-12 mb-3" role="status" style={{ color: 'var(--warn-ink)' }}>The calendar didn&apos;t answer, so the timeline can&apos;t be shown. The channel rows below are still right.</p>
      ) : null}
      <Card className="overflow-hidden">
        {programme.status === 'ok' ? <RailScale now={now} /> : null}
        <div className="relative">
        {programme.status === 'ok' ? <RailGridLines now={now} /> : null}
        <ul className="divide-y divide-[var(--line)]">
          {channels.map((c) => {
            const t = channelToday(c, now);
            const done = todayMarks(c, now);
            const next = t.state === 'paused' ? null : nextSlot(c.slots, c.longSlot, now);
            // The programme strip (spec 2026-12-31-premium-panel): name + state,
            // the 24-hour rail, then the next upload. The name's link covers the
            // whole row; the step dots and the rail's videos sit above it.
            const up = programme.status === 'ok' ? nextUp(programme.items, c.slug, now) : null;
            const nextAt = up ? Date.parse(up.at) : null;
            const nextIn = fmtIn(nextAt == null ? 0 : Math.max(0, Math.round((nextAt - +now) / 60000)));
            const show = displayChannel({ label: c.label || c.slug, slug: c.slug });
            return (
              <li key={c.slug} className={cn('relative px-4 lg:px-5 py-4 hover:bg-[color-mix(in_srgb,var(--surface-2)_60%,transparent)] transition-colors', RAIL_GRID)}>
                <div className="flex items-start gap-3 min-w-0">
                  <BrandMark short={show.short || marks[c.slug]?.short || '•'} accent={c.accent || 'var(--accent)'} size={38} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/channels/${c.slug}`} className="block t-14 font-semibold text-ink break-words lg:truncate after:absolute after:inset-0 after:content-['']">
                      {show.label}
                    </Link>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Chip tone={t.tone} dot>{t.label}</Chip>
                      {done.length ? <span className="t-12 text-muted">{done.join(', ')}</span> : null}
                    </span>
                    <RowStations c={c} />
                  </div>
                </div>
                <Rail programme={programme} slug={c.slug} accent={c.accent || 'var(--accent)'} now={now} />
                <div className="mt-2 pl-[50px] lg:mt-0 lg:pl-0 lg:self-center lg:text-right min-w-0">
                  {nextAt ? (
                    <>
                      <div className="t-16 font-semibold text-ink tnum">{clock(nextAt)} <span className="t-12 font-normal text-muted lg:block">{nextIn}</span></div>
                      <p className="t-12 text-muted line-clamp-2 lg:hidden" dir="auto">{up?.title || 'Open slot, no video chosen yet'}</p>
                    </>
                  ) : (
                    <p className="t-12 text-muted">{t.state === 'paused' ? 'Paused, no uploads' : !next ? 'No upload time set' : programme.status === 'ok' ? 'Nothing in the next day' : programme.status === 'loading' ? 'Checking…' : "Can't check"}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        </div>
      </Card>
    </section>
  );
}

// Creator City P1 (item O): today's stations, shared with the rows without
// changing TodayList's props. value = { stations: { [slug]: entry } | null, open(target), programme }.
const StationsContext = createContext(null);

// Under the name: today's 7 station dots + the one-line summary. A SIBLING of
// the row link (never a button inside a link); the dots open the run step
// drawer. Nothing at all when /api/stations failed, was forbidden or has no
// entry for this channel — failures stay in the bell + Inbox (no banner here).
function RowStations({ c }) {
  const ctx = useContext(StationsContext);
  const st = ctx?.stations?.[c.slug];
  if (!st || !Array.isArray(st.stations)) return null;
  const strip = normalizeStrip(st.stations);
  const canOpen = Boolean(st.jobId || (st.runId != null && st.runId !== ''));
  return (
    <div className="relative z-10 mt-1.5 w-fit max-w-full flex flex-wrap items-center gap-x-2 min-w-0">
      {canOpen ? (
        <button
          type="button"
          onClick={() => ctx.open({ jobId: st.jobId || null, runId: st.runId ?? null, name: c.label || c.slug, startedAt: st.startedAt || null, logUrl: matchRunUrl(st.runId, c.todayRun) })}
          aria-label={`Open run steps — ${stripAria(strip)}`}
          className="inline-flex items-center rounded-md px-1 py-1.5 -mx-1 hover:bg-[var(--surface)] cursor-pointer"
        >
          <StationDots stations={strip} />
        </button>
      ) : (
        <StationDots stations={strip} className="py-1.5" />
      )}
      {st.summary ? <span className="t-11 text-muted min-w-0 break-words lg:hidden">{st.summary}</span> : null}
    </div>
  );
}

function OverviewContent() {
  const { bySlug: BRAND } = useBrands(); // #125 (hooks live HERE — every use is in this component): live short/accent per slug
  const { rows: openWarningRows, status: warnStatus, retry: warnRetry } = useOpenWarnings(); // #126: live alerts (feed the verdict count only)
  const me = useMe();

  const [data, setData] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsCoverage, setAnalyticsCoverage] = useState(null);
  const [analyticsErr, setAnalyticsErr] = useState(false);
  // pending approvals: 'ok' carries a real count; 503/401/network = unknown, never 0
  const [review, setReview] = useState({ status: 'loading', count: null });
  const [err, setErr] = useState(false);
  const [tick, setTick] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshedAt, setRefreshedAt] = useState(null);
  // Creator City P1: today's stations per channel (null = no dots) + the open step drawer
  const [stations, setStations] = useState(null);
  const [steps, setSteps] = useState(null);
  const programme = useProgramme(refreshedAt); // the 24-hour rail, its own call

  // T2-06 (wave A3): the analytics call is slow (~12 s), so it loads on its
  // own — the verdict and the channel rows never wait for the chart.
  const loadAnalytics = (fresh = false) =>
    // #119 BUG-1: the non-fresh branch used to append '?fresh=1' onto a URL
    // that already had '?slug=all' → server parsed slug='all?fresh=1' → null
    // on every background poll. No param at all when not fresh.
    fetch('/api/analytics?slug=all' + (fresh ? '&fresh=1' : ''))
      .then((r) => r.json())
      .then((a) => {
        // every channel failed (coverage.ok empty) = zeros, not data → unavailable
        setAnalytics(a && !a.error && !(a.coverage && !a.coverage.ok?.length) ? a : null);
        // fetchedAt lives on the analytics payload, not inside coverage (the chip
        // read coverage.fetchedAt → 'YouTube · Invalid Date')
        setAnalyticsCoverage(a?.coverage ? { ...a.coverage, fetchedAt: a.fetchedAt || null } : null);
        setAnalyticsErr(!a || Boolean(a.error));
      })
      .catch(() => setAnalyticsErr(true)); // keep the last good chart; say unavailable only when there is none

  // Creator City P1: its own call, so the rows never wait for it; a failed or
  // forbidden answer just means no dots (never an error box on Today)
  const loadStations = () =>
    apiFetch(stationsUrl(browserTimeZone()))
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setStations(stationsFromPayload(d)))
      .catch(() => setStations(null));

  const load = (fresh = false) => {
    if (fresh) setRefreshing(true);
    loadAnalytics(fresh);
    loadStations();
    return Promise.allSettled([
      fetch('/api/overview' + (fresh ? '?fresh=1' : '')).then((r) => (r.ok ? r.json() : Promise.reject(new Error('overview ' + r.status)))),
      fetch('/api/review').then((r) => (r.ok
        ? r.json().then((d) => ({ status: 'ok', count: Array.isArray(d?.scripts) ? d.scripts.length : null }))
        : { status: reviewStatusFromHttp(r.status), count: null })),
    ]).then(([ov, rv]) => {
      if (ov.status === 'fulfilled') { setData(ov.value); setErr(false); } else setErr(true);
      // a 200 without a scripts array is not a count either
      setReview(rv.status === 'fulfilled' && !(rv.value.status === 'ok' && rv.value.count === null) ? rv.value : { status: 'error', count: null });
      if (fresh) setRefreshedAt(new Date());
    }).finally(() => setRefreshing(false));
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      await Promise.resolve();
      if (alive) load();
    })();
    const t = setInterval(() => load(), 60000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [tick]);

  if (err && !data)
    return (
      <Card className="p-4">
        <EmptyState
          icon={AlertTriangle}
          title="Can't load today's overview"
          sub="The studio didn't answer, so nothing here is known right now — this is not an all-clear. Your channels keep running on their schedules."
        >
          <button className="btn btn-outline btn-sm mt-3" onClick={() => load(true)} disabled={refreshing}>
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Retry
          </button>
        </EmptyState>
      </Card>
    );
  if (!data) return <PageSkeleton />;

  const { channels } = data;
  const active = channels.filter((c) => c.active);

  const now = new Date();
  const hour = now.getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const today = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  // The morning answer: channels from /api/overview, warnings from the live
  // hook (status 'error' → unknown, 'forbidden' → a client: never counted),
  // approvals from /api/review.
  const verdict = deriveVerdict({
    channels: active,
    warnings: { status: warnStatus, rows: openWarningRows },
    review,
  });

  // Real daily views from the YouTube Analytics API (28-day window, cached 1h
  // server-side). The last 14 days feed the chart.
  const daily = (analytics?.daily || []).slice(-14);
  const labels = daily.map((d) => d.date.slice(5));
  // T2-20 (wave C2): YouTube Analytics lags 2–3 days — the chip names the last
  // day that has data, never the day it was fetched
  const through = lastDataDay(analytics?.daily);
  const chartDown = !analytics && (analyticsErr || Boolean(analyticsCoverage && !analyticsCoverage.ok?.length));

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div className="min-w-0">
          <h1 className="text-[length:var(--text-2xl)] text-ink text-balance">
            {greet}{me?.name ? `, ${String(me.name).split(/\s+/)[0]}` : ''}
          </h1>
          <p className="t-13 text-muted mt-0.5 flex flex-wrap items-center gap-1.5 text-pretty">
            {today}. {active.length} channels on air.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {refreshedAt && !refreshing ? (
            <span className="t-10 text-faint tnum">updated {refreshedAt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>
          ) : null}
          <button className="btn btn-outline" onClick={() => load(true)} disabled={refreshing}>
            <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
          <Link href="/calendar" className="btn btn-outline"><CalendarDays size={16} />Calendar</Link>
        </div>
      </div>

      {err ? (
        <p className="t-12 mb-3" role="status" style={{ color: 'var(--warn-ink)' }}>Couldn&apos;t refresh just now — showing the last overview that loaded.</p>
      ) : null}
      {/* wave A3 (T2-04): a source that didn't answer is named, never shown as zeros */}
      {data.degraded?.length ? (
        <p className="t-12 mb-3" role="status" style={{ color: 'var(--warn-ink)' }}>
          Unavailable right now: {data.degraded.map((k) => SOURCE_WORD[k] || k).join(', ')}. What they feed shows &quot;—&quot; or &quot;can&apos;t check&quot;, not zero.
        </p>
      ) : null}

      {/* 1. the morning answer — always first, one line */}
      <VerdictLine verdict={verdict} onRetry={() => { warnRetry?.(); load(); }} />

      {/* 2. one row per channel, today */}
      <StationsContext value={{ stations, open: setSteps, programme }}>
        <TodayList channels={active} marks={BRAND} now={now} />
      </StationsContext>

      {/* 3. views chart */}
      <Card className="overflow-hidden">
        <CardHead
          title="Views per day"
          sub={analytics ? 'All channels · last 14 days' : chartDown ? 'YouTube Analytics unavailable right now' : 'Loading YouTube Analytics…'}
          icon={Radar}
          right={analyticsErr && !analytics && !analyticsCoverage ? (
            <Chip tone="bad">YouTube unavailable · <button type="button" className="underline" onClick={() => loadAnalytics(true)}>Retry</button></Chip>
          ) : analyticsCoverage ? (
            analyticsCoverage.failed?.length === 0 ? <Chip tone="ok">{through ? `YouTube · data through ${fmtDay(through)}` : 'YouTube'}</Chip>
              : analyticsCoverage.ok?.length ? <Chip tone="warn">{analyticsCoverage.ok.length} of {analyticsCoverage.ok.length + analyticsCoverage.failed.length} channels</Chip>
                : <Chip tone="bad">YouTube unavailable · <button type="button" className="underline" onClick={() => load(true)}>Retry</button></Chip>
          ) : null}
        />
        <div className="px-3 pb-3">
          {analytics ? (
            // div-based bars ONLY — the SVG MultiChart + real data combo crashed
            // tabs before (a7c4a8c); do not reintroduce it here
            <MiniBars data={daily.map((d) => d.views)} labels={labels.length ? labels : ['-']} color="var(--accent)" height={170} ariaLabel="Views per day, all channels" />
          ) : chartDown ? (
            <div className="px-4 py-10 text-center">
              <p className="t-12 font-semibold text-ink">— · unavailable</p>
              <p className="t-11 text-faint mt-1">YouTube Analytics didn&apos;t answer, so no views are shown (not zero).</p>
            </div>
          ) : (
            <div className="px-4 py-10 space-y-3">{[...Array(4)].map((_, i) => <div key={i} className="skeleton h-5" />)}</div>
          )}
        </div>
      </Card>
      <p className="mt-3 t-11 text-faint">
        Totals, per-channel numbers, today&apos;s topics and the trend radar are on <Link href="/analytics" className="text-accent hover:underline">Analytics</Link>.
      </p>
      <RunStepsDrawer open={Boolean(steps)} target={steps} onClose={() => setSteps(null)} />
    </div>
  );
}

export default function Overview() {

  return (
    <Suspense fallback={<PageSkeleton />}>
      <OverviewContent />
    </Suspense>
  );
}
