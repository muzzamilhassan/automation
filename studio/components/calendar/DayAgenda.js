'use client';
// The chosen day, beside the month: every video with its picture, state, date
// and time, and the links that open it (PC2).
import Link from 'next/link';
import { ArrowUpRight, CalendarBlank } from '@phosphor-icons/react';
import { BrandMark } from '@/components/ui';
import { StepList } from './StepDots';
import { stateOf, titleOf, timeWord, laneWord, lengthOf } from './item-state';

const dateTime = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const count = new Intl.NumberFormat();

function Row({ it, brand, showChannel, onRead }) {
  const b = brand(it.channel);
  const s = stateOf(it);
  const Icon = s.icon;
  const free = it.kind === 'free';
  const facts = [
    showChannel ? b.name : null,
    free ? null : laneWord(it),
    it.views != null && it.kind === 'published' ? `${count.format(it.views)} ${it.views === 1 ? 'view' : 'views'}` : null,
  ].filter(Boolean).join(', ');
  return (
    <li className="cal-row" data-kind={it.kind}>
      {it.thumb ? (
        <a href={it.url} target="_blank" rel="noreferrer" className="cal-thumb" tabIndex={-1} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={it.thumb} alt="" loading="lazy" />
          {it.durationSec ? <span className="cal-len tnum">{lengthOf(it.durationSec)}</span> : null}
        </a>
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="cal-state" style={{ color: s.ink, background: s.tint }}>
          <Icon size={14} weight="bold" aria-hidden /> {s.word}
        </p>
        <h4 className={`t-14 font-semibold break-words mt-1.5 ${free ? 'text-muted' : 'text-ink'}`}>{titleOf(it)}</h4>
        <p className="t-12 text-muted mt-1 tnum">
          {it.at ? `${timeWord(it)} ${dateTime.format(new Date(it.at))}` : 'No time yet'}
        </p>
        <p className="t-12 text-muted mt-0.5 flex items-start gap-1.5">
          {showChannel ? <BrandMark accent={b.accent} short={b.short} size={16} /> : null}
          <span className="tnum min-w-0">{facts}</span>
        </p>
        {it.kind === 'planned' || it.kind === 'waiting' ? <StepList steps={it.steps} plan={it.plan} /> : null}
        {it.stockId ? (
          <div className="cal-links">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onRead(it)}>Read script</button>
          </div>
        ) : null}
        {it.url || it.kind === 'waiting' ? (
          <div className="cal-links">
            {it.url ? <a href={it.url} target="_blank" rel="noreferrer">Watch <ArrowUpRight size={13} weight="bold" aria-hidden /></a> : null}
            {it.studioUrl ? <a href={it.studioUrl} target="_blank" rel="noreferrer">YouTube Studio <ArrowUpRight size={13} weight="bold" aria-hidden /></a> : null}
            {it.kind === 'waiting' && it.stage === 'review' ? <Link className="btn btn-primary btn-sm" href={it.scriptId ? `/review?id=${encodeURIComponent(it.scriptId)}` : '/review'}>Read and decide</Link> : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

export default function DayAgenda({ title, items, brand, showChannel, onRead }) {
  const planned = items.some((it) => it.kind === 'planned');
  return (
    <section className="cal-agenda" aria-live="polite" aria-label={title}>
      <h3 className="font-title t-18 font-semibold text-ink">{title}</h3>
      {planned ? <p className="t-12 text-muted mt-1">Planned videos can move by a day.</p> : null}
      {items.length ? (
        <ul className="cal-rows">
          {items.map((it, i) => <Row key={it.videoId || it.scriptId || `${it.channel}-${it.at}-${i}`} it={it} brand={brand} showChannel={showChannel} onRead={onRead} />)}
        </ul>
      ) : (
        <div className="cal-empty">
          <CalendarBlank size={26} weight="duotone" aria-hidden />
          <p className="t-13 text-muted">Nothing on this day.</p>
        </div>
      )}
    </section>
  );
}
