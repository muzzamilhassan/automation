'use client';
// #132 public service S7 — the TikTok composer (spec D7; EARS SVC-20..SVC-25).
// On every open it reads the post and then asks TikTok (through
// /api/svc/tiktok/creator-info) what this creator may do right now: nothing
// is cached between opens. NOTHING is sent to TikTok from this page: the
// only write is the PATCH when the creator presses Post now or Schedule,
// which the server re-checks against a fresh creator_info and which sets
// consented_at at that moment. The publisher posts it later.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Loader2, AlertTriangle, CheckCircle2, Send, CalendarClock, Play } from 'lucide-react';
import TikTokOptions from '@/components/svc/TikTokOptions';
import { composeState, consentParts, normalizeInfo, TEXT, CAPTION_MAX, SCHEDULE_MIN_MS, SCHEDULE_MAX_MS } from '@/lib/svc/svc-compose.mjs';

const EMPTY_CHOICE = Object.freeze({ privacyLevel: '', allowComment: false, allowDuet: false, allowStitch: false, commercial: false, yourBrand: false, brandedContent: false, isAigc: false });

// <input type="datetime-local"> works in local time without a zone
const pad = (n) => String(n).padStart(2, '0');
const localInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

async function getJson(url) {
  const r = await fetch(url, { cache: 'no-store' });
  const d = await r.json().catch(() => ({}));
  return { status: r.status, ok: r.ok, data: d };
}

export default function Composer({ postId }) {
  const [phase, setPhase] = useState({ name: 'loading' });
  const [post, setPost] = useState(null);
  const [info, setInfo] = useState(null);
  const [choice, setChoice] = useState({ ...EMPTY_CHOICE });
  const [caption, setCaption] = useState('');
  const [mode, setMode] = useState('now');
  const [when, setWhen] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const [preview, setPreview] = useState(false);
  const [clock, setClock] = useState(0); // "now" for the schedule limits, taken in events (render stays pure)

  useEffect(() => {
    let alive = true;
    (async () => {
      const p = await getJson(`/api/svc/posts/${encodeURIComponent(postId)}`);
      if (!alive) return;
      if (p.status === 401) { window.location.replace(`/app/sign-in?next=${encodeURIComponent(`/app/compose/${postId}`)}`); return; }
      if (!p.ok) { setPhase({ name: 'error', message: p.data.error || 'Could not load this post.' }); return; }
      setPost(p.data.post);
      setCaption(p.data.post.caption || '');
      if (!p.data.post.composable) { setPhase({ name: 'locked' }); return; }
      // SVC-20: creator_info on EVERY open
      const i = await getJson(`/api/svc/tiktok/creator-info?account=${encodeURIComponent(p.data.post.accountId || '')}`);
      if (!alive) return;
      if (!i.ok) {
        setPhase({ name: 'error', message: i.status === 409 ? (i.data.message || 'TikTok needs reconnecting. Open Accounts and connect TikTok again.') : (i.data.error || 'TikTok could not be reached. Try again in a minute.') });
        return;
      }
      setInfo(i.data);
      setClock(Date.now());
      setPhase({ name: 'ready' });
    })().catch(() => alive && setPhase({ name: 'error', message: 'Network error. Try again.' }));
    return () => { alive = false; };
  }, [postId]);

  const nInfo = useMemo(() => normalizeInfo(info || {}), [info]);
  const state = useMemo(() => composeState(choice, info || {}, { durationSec: post && post.durationS, caption }), [choice, info, post, caption]);
  const minWhen = clock ? localInput(new Date(clock + SCHEDULE_MIN_MS)) : '';
  const maxWhen = clock ? localInput(new Date(clock + SCHEDULE_MAX_MS)) : '';
  const whenMs = when ? new Date(when).getTime() : NaN;
  const whenOk = mode === 'now' || (clock > 0 && whenMs >= clock + SCHEDULE_MIN_MS - 60_000 && whenMs <= clock + SCHEDULE_MAX_MS);

  async function submit() {
    if (!state.canSubmit || !whenOk || busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await fetch(`/api/svc/posts/${encodeURIComponent(postId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caption, tiktok: choice, when: mode === 'now' ? 'now' : new Date(when).toISOString(), consent: true }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) setDone({ mode, scheduledFor: d.scheduledFor });
      else setError(d.error || 'That post could not be saved.');
    } catch {
      setError('Network error. Nothing was sent. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (phase.name === 'loading') {
    return <p className="t-13 text-faint flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Asking TikTok what this account can post…</p>;
  }
  if (phase.name === 'error') {
    return (
      <div className="card p-5">
        <h2 className="font-display font-bold t-16 text-ink mb-2 flex items-center gap-2"><AlertTriangle size={16} /> Can&apos;t open the composer</h2>
        <p className="t-13 text-faint mb-3">{phase.message}</p>
        <Link href="/app" className="btn h-9 px-3 inline-flex items-center">Back to My posts</Link>
      </div>
    );
  }
  if (phase.name === 'locked') {
    return (
      <div className="card p-5">
        <h2 className="font-display font-bold t-16 text-ink mb-2">{post.label}</h2>
        <p className="t-13 text-faint mb-3">{post.reason || 'This post was already confirmed, so it can\u2019t be changed here.'}</p>
        <Link href="/app" className="btn h-9 px-3 inline-flex items-center">Back to My posts</Link>
      </div>
    );
  }
  if (done) {
    return (
      <div className="card p-5" role="status">
        <h2 className="font-display font-bold t-16 text-ink mb-2 flex items-center gap-2"><CheckCircle2 size={16} /> {done.mode === 'now' ? 'Sent to the queue' : 'Scheduled'}</h2>
        <p className="t-13 text-ink mb-1">{done.mode === 'now' ? TEXT.goesOut : `It goes out around ${new Date(done.scheduledFor).toLocaleString()}.`}</p>
        <p className="t-13 text-faint mb-3">{TEXT.processing}</p>
        <Link href="/app" className="btn btn-primary h-9 px-3 inline-flex items-center">See My posts</Link>
      </div>
    );
  }

  const cantPost = !nInfo.canPost;
  return (
    <div className="flex flex-col gap-5">
      <div className="card p-4 flex items-center gap-3">
        {info.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={info.avatarUrl} alt="" width={44} height={44} referrerPolicy="no-referrer" className="w-11 h-11 rounded-full shrink-0 object-cover" />
        ) : (
          <span className="w-11 h-11 rounded-full shrink-0 bg-surface-2 border border-line" aria-hidden="true" />
        )}
        <div className="min-w-0">
          <p className="t-12 text-faint">Posting to TikTok as</p>
          <p className="t-15 text-ink font-semibold truncate">{info.nickname || 'your TikTok account'}</p>
        </div>
      </div>

      {cantPost ? (
        <p className="t-13 px-3 py-2 rounded-lg border border-line flex items-start gap-2" role="alert" style={{ color: 'var(--bad)' }}>
          <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {info.reason || TEXT.cantPost}
        </p>
      ) : null}
      {state.tooLong ? (
        <p className="t-13 px-3 py-2 rounded-lg border border-line flex items-start gap-2" role="alert" style={{ color: 'var(--bad)' }}>
          <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {state.blocked}
        </p>
      ) : null}

      <div className="grid gap-5 md:grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
        <div className="w-full max-w-[220px] mx-auto md:max-w-none md:mx-0">
          <p className="t-13 font-semibold text-ink mb-1">Preview</p>
          {post.hasPreview ? (
            preview ? (
              <video src={`/api/svc/media/${encodeURIComponent(post.mediaId)}/preview`} controls playsInline preload="metadata" className="w-full rounded-lg border border-line bg-black" style={{ aspectRatio: '9 / 16' }} />
            ) : (
              <button type="button" data-kit="tile" onClick={() => setPreview(true)} className="w-full rounded-lg border border-line bg-surface-2 flex flex-col items-center justify-center gap-2 t-13 text-ink" style={{ aspectRatio: '9 / 16' }}>
                <Play size={22} /> Show the video
              </button>
            )
          ) : (
            <p className="t-12 text-faint">No preview for this video.</p>
          )}
          {post.durationS ? <p className="t-12 text-faint mt-1">{Math.round(post.durationS)} s{nInfo.maxDurationSec ? ` · this account takes up to ${nInfo.maxDurationSec} s` : ''}</p> : null}
        </div>

        <div className="flex flex-col gap-5 min-w-0">
          <div>
            <label htmlFor="tt-caption" className="block t-13 font-semibold text-ink mb-1">Caption</label>
            <textarea id="tt-caption" className="input w-full p-2 min-h-[6rem]" maxLength={CAPTION_MAX} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Write a caption, #hashtags and @mentions" />
            <p className="t-12 text-faint text-right">{caption.length} / {CAPTION_MAX}</p>
          </div>
          <TikTokOptions value={choice} onChange={setChoice} info={nInfo} state={state} audited={info.tiktokAudited === true} />
        </div>
      </div>

      <fieldset className="card p-4 flex flex-col gap-3">
        <legend className="sr-only">When</legend>
        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 t-13 text-ink"><input type="radio" name="when" checked={mode === 'now'} onChange={() => setMode('now')} /> Post now</label>
          <label className="flex items-center gap-2 t-13 text-ink"><input type="radio" name="when" checked={mode === 'schedule'} onChange={() => { setClock(Date.now()); setMode('schedule'); }} /> Schedule</label>
        </div>
        {mode === 'schedule' ? (
          <label className="t-13 text-ink flex flex-col gap-1 max-w-xs">
            Date and time (your time zone)
            <input type="datetime-local" className="input h-10" min={minWhen} max={maxWhen} value={when} onChange={(e) => { setClock(Date.now()); setWhen(e.target.value); }} />
            <span className="t-12 text-faint">From 10 minutes to 30 days from now.</span>
          </label>
        ) : null}

        <p className="t-13 text-ink" data-testid="consent">
          {consentParts(state.consent).map((p, k) => (p.href
            ? <a key={k} href={p.href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{p.text}</a>
            : <span key={k}>{p.text}</span>))}
        </p>
        {error ? <p className="t-13 flex items-start gap-2" role="alert" style={{ color: 'var(--bad)' }}><AlertTriangle size={14} className="mt-0.5 shrink-0" /> {error}</p> : null}
        <div className="flex flex-wrap items-center gap-3">
          <span title={state.blocked || (!whenOk ? 'Pick a time between 10 minutes and 30 days from now.' : undefined)}>
            <button
              type="button"
              onClick={submit}
              disabled={!state.canSubmit || !whenOk || busy}
              title={state.blocked || undefined}
              className="btn btn-primary h-11 px-4 flex items-center gap-2"
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : mode === 'now' ? <Send size={15} /> : <CalendarClock size={15} />}
              {mode === 'now' ? 'Post now' : 'Schedule'}
            </button>
          </span>
          {state.blocked ? <span className="t-12 text-faint">{state.blocked}</span> : null}
        </div>
        <p className="t-12 text-faint">Nothing is sent to TikTok until you press {mode === 'now' ? 'Post now' : 'Schedule'}. {TEXT.processing}</p>
      </fieldset>
    </div>
  );
}
