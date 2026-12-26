'use client';
// #132 — the channel page's "Distribution" card: where this channel's videos
// go besides YouTube (Facebook now; Instagram / TikTok later) and what
// happened to each.
// Phase 1 (spec D8): read-only rows; shadow rows say "Shadow — not posted".
// Phase 2 (spec D3, D12; EARS S2-18, S2-19): the "Post to Facebook" switch and
// the Facebook connection (owner), Cancel / Retry (owner + staff), and a
// plain-words reason under every held, failed or cancelled row.
// Phase 3 (spec D3; EARS S3-10): the same owner switch for "Post to Instagram"
// (Instagram posts through the Facebook login — no separate connect).
// Phase 4 (spec D8; EARS S4-13, S4-14): each Published Reel's numbers line
// (plays/views, likes, comments, shares, "as of"), "early numbers", removed
// Reels, a Show more detail with a plays-per-day line, and — owner only —
// "Stats need a reconnect" next to the Reconnect button. Numbers come from
// /api/social/metrics (Neon, filled nightly); a failed read adds nothing,
// never zeros.
// Public service S9 (spec D9; EARS SVC-33): owner only, the TikTok account
// picker — the TikTok accounts the owner connected at /app. Choosing one
// links this channel's TikTok (each new Short/clip then waits in the composer
// for the owner's OK); "Not posting to TikTok" clears it. A TikTok row
// waiting for the owner gets a "Confirm on TikTok" link to /app/compose/<id>.
import { useCallback, useEffect, useId, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Chip, Switch } from '@/components/ui';
import { MiniBars } from '@/components/charts';

const YT_ID = /^[A-Za-z0-9_-]{6,20}$/;
// platforms that can post — each gets the owner's on/off switch
const SWITCHABLE = ['facebook', 'instagram'];
const KIND = { short: 'Short', doc: 'Documentary', clip: 'Clip', slides: 'Picture post' };
const fmtWhen = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};
const CONNECT_MSG = {
  declined: 'Facebook connect was cancelled on Facebook.',
  state: 'The connect took too long or was opened in another tab — start the connect again.',
  session: 'Your Studio sign-in was missing during the connect — sign in and start the connect again.',
  exchange: "Facebook didn't accept the connect — start the connect again.",
  vault: "Studio couldn't lock the Facebook keys (MASTER_KEY missing on the server).",
  database: "Studio couldn't save the connection — try again in a minute.",
  nocode: 'Facebook sent no approval code — start the connect again.',
};

export default function DistributionPanel({ slug }) {
  const [state, setState] = useState({ phase: 'loading', rows: [], note: '', destinations: [], connection: null, permissions: {} });
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [metrics, setMetrics] = useState(null);
  const [open, setOpen] = useState({});
  const [tiktok, setTiktok] = useState(null);
  const pickerId = useId();

  // Phase 4: the Reel numbers are a separate read — if it fails the card simply shows no numbers
  const loadMetrics = useCallback(async () => {
    try {
      const r = await fetch(`/api/social/metrics?slug=${encodeURIComponent(slug)}`);
      const d = await r.json().catch(() => ({}));
      setMetrics(r.ok && d && d.available ? d : null);
    } catch {
      setMetrics(null);
    }
  }, [slug]);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/social/publications?slug=${encodeURIComponent(slug)}`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
      const note = d.available === false ? (d.error || "Distribution records aren't available on this server.") : '';
      setState({
        phase: 'done',
        rows: Array.isArray(d.publications) ? d.publications : [],
        note,
        destinations: Array.isArray(d.destinations) ? d.destinations : [],
        connection: d.connection || null,
        permissions: d.permissions || {},
      });
    } catch {
      setState((s) => ({ ...s, phase: 'done', rows: [], note: "Couldn't load distribution records right now." }));
    }
  }, [slug]);

  // S9: the TikTok picker (owner only; the route answers 403 to anyone else)
  const loadTikTok = useCallback(async () => {
    try {
      const r = await fetch(`/api/social/destinations?slug=${encodeURIComponent(slug)}`);
      const d = await r.json().catch(() => ({}));
      setTiktok(r.ok && d && d.ok ? d : { error: d.error || "Couldn't load the TikTok accounts right now." });
    } catch {
      setTiktok({ error: "Couldn't load the TikTok accounts right now." });
    }
  }, [slug]);

  useEffect(() => { load(); }, [load]);
  const ownerView = Boolean(state.permissions && state.permissions.canManage);
  useEffect(() => { if (ownerView) loadTikTok(); }, [ownerView, loadTikTok]);
  useEffect(() => { loadMetrics(); }, [loadMetrics]);

  // the Meta callback lands back here with ?facebook=connected|error&reason=
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const f = q.get('facebook');
    if (f === 'connected') {
      const missing = Number(q.get('missing') || 0);
      setMsg([
        `Facebook connected — ${q.get('pages') || 0} channel Page(s) saved.`,
        missing ? `${missing} channel Page(s) were not found on this Facebook login — reconnect with the account that manages them.` : '',
      ].filter(Boolean).join(' '));
    }
    else if (f === 'error') setMsg(CONNECT_MSG[q.get('reason')] || 'Facebook connect failed — start the connect again.');
  }, []);

  async function post(url, body, label) {
    setBusy(label);
    setMsg('');
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setMsg(d.error || `That didn't work (HTTP ${r.status}).`);
      else if (d.note) setMsg(d.note);
      await load();
      if (body && body.platform === 'tiktok') await loadTikTok();
    } finally {
      setBusy('');
    }
  }

  async function connect() {
    setBusy('connect');
    setMsg('');
    try {
      const r = await fetch(`/api/social/meta/start?slug=${encodeURIComponent(slug)}`);
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.url) { window.location.href = d.url; return; }
      setMsg(d.error || `Couldn't start the Facebook connect (HTTP ${r.status}).`);
    } finally {
      setBusy('');
    }
  }

  function disconnect() {
    if (!window.confirm('Disconnect Facebook? Posting stops on every Page and the saved keys are deleted. Queued Reels are kept on hold.')) return;
    post('/api/social/meta/disconnect', {}, 'disconnect');
  }

  if (state.phase === 'loading') return <p className="t-12 text-muted">Loading distribution…</p>;
  const { canAct, canManage } = state.permissions;
  const fb = state.connection && state.connection.facebook;
  const statsMsgs = ((metrics && metrics.stats) || []).filter((x) => x.message);

  return (
    <div className="space-y-3">
      {msg ? <p className="t-12 text-ink" role="status">{msg}</p> : null}

      {canManage && fb ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="t-12 text-ink">Facebook</span>
          {fb.status === 'connected' ? <Chip tone="ok">Connected · {fb.pages} Page{fb.pages === 1 ? '' : 's'}</Chip>
            : fb.status === 'needs_relogin' ? <Chip tone="bad">Needs reconnecting</Chip>
            : <Chip tone="plain">Not connected</Chip>}
          <button type="button" className="btn btn-outline btn-sm" onClick={connect} disabled={!!busy}>
            {fb.status === 'none' ? 'Connect Facebook' : 'Reconnect Facebook'}
          </button>
          {fb.status !== 'none' ? (
            <button type="button" className="btn btn-outline btn-sm" onClick={disconnect} disabled={!!busy}>Disconnect</button>
          ) : null}
          {statsMsgs.length ? (
            <Chip tone="warn">{statsMsgs[0].message}{statsMsgs.length < 2 ? ` (${statsMsgs[0].platformLabel})` : ''}</Chip>
          ) : null}
          {Array.isArray(fb.pageList) && fb.pageList.length ? (
            <span className="t-11 text-muted basis-full">
              {fb.pageList.map((p) => `${p.name}${p.status === 'connected' ? '' : ` (${p.status === 'needs_relogin' ? 'needs reconnecting' : p.status})`}`).join(' · ')}
            </span>
          ) : null}
        </div>
      ) : null}

      {canManage && tiktok ? (
        <div className="space-y-1" data-testid="tiktok-picker">
          <label htmlFor={pickerId} className="block t-13 text-ink">Post to TikTok</label>
          {tiktok.error ? <p className="t-12 text-muted">{tiktok.error}</p> : (
            <>
              <select
                id={pickerId}
                className="input w-full max-w-sm"
                value={tiktok.selectedId && tiktok.enabled ? tiktok.selectedId : ''}
                disabled={!!busy || !tiktok.operator}
                aria-describedby={`${pickerId}-help`}
                onChange={(e) => { if (!busy) post('/api/social/destinations', { slug, platform: 'tiktok', accountId: e.target.value || null }, 'tiktok'); }}
              >
                <option value="">Not posting to TikTok</option>
                {(tiktok.accounts || []).map((a) => (
                  <option key={a.id} value={a.id} disabled={a.status !== 'connected' && a.id !== tiktok.selectedId}>
                    {a.name}{a.status === 'connected' ? '' : ' (needs reconnecting)'}
                  </option>
                ))}
              </select>
              <p id={`${pickerId}-help`} className="t-11 text-muted">
                {tiktok.note || 'Each new Short or clip waits for you: you get a phone notice, open it, choose who can see it and tap Post. Nothing posts by itself, and a post you don\'t confirm within 7 days is cancelled.'}
              </p>
            </>
          )}
        </div>
      ) : null}

      {state.destinations.filter((d) => !(canManage && d.platform === 'tiktok')).length ? (
        <ul className="space-y-1">
          {state.destinations.filter((d) => !(canManage && d.platform === 'tiktok')).map((d) => (
            <li key={d.platform} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {canManage && SWITCHABLE.includes(d.platform) ? (
                <Switch
                  checked={d.enabled}
                  label={`Post to ${d.platformLabel}`}
                  onChange={(on) => { if (!busy) post('/api/social/destinations', { slug, platform: d.platform, enabled: on }, `switch-${d.platform}`); }}
                />
              ) : null}
              <span className="t-13 text-ink">Post to {d.platformLabel}</span>
              <span className="t-12 text-muted">
                {d.enabled ? 'On' : 'Off'}
                {d.accountName ? ` · ${d.accountName}` : d.linked ? '' : d.platform === 'instagram' ? ' · account not connected' : d.platform === 'tiktok' ? ' · no account chosen' : ' · Page not connected'}
                {d.accountStatus === 'needs_relogin' ? ' · needs reconnecting' : ''}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {state.note ? <p className="t-12 text-muted">{state.note}</p> : null}
      {state.rows.length ? (
        <ul className="divide-y divide-[var(--line)]">
          {state.rows.map((p) => (
            <li key={p.id} className="py-2 space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                <Chip tone={p.tone}>{p.statusLabel}</Chip>
                <span className="t-12 text-ink shrink-0">{p.platformLabel}</span>
                <span className="t-11 text-faint shrink-0">{KIND[p.sourceKind] || 'Video'}</span>
                {p.permalink ? (
                  <a href={p.permalink} target="_blank" rel="noreferrer" className="t-13 text-ink break-words min-w-[12rem] flex-1 hover:underline">
                    {p.title || p.sourceVideoId} <ExternalLink size={11} className="inline text-faint" aria-hidden />
                  </a>
                ) : YT_ID.test(p.sourceVideoId) ? (
                  <a href={`https://www.youtube.com/watch?v=${p.sourceVideoId}`} target="_blank" rel="noreferrer" className="t-13 text-ink break-words min-w-[12rem] flex-1 hover:underline" title="The YouTube video this came from">
                    {p.title || p.sourceVideoId} <ExternalLink size={11} className="inline text-faint" aria-hidden />
                  </a>
                ) : (
                  <span className="t-13 text-ink break-words min-w-[12rem] flex-1">{p.title || p.sourceVideoId}</span>
                )}
                <span className="t-11 text-faint tnum shrink-0">{fmtWhen(p.publishedAt || p.createdAt)}</span>
                {canAct && p.canCancel ? (
                  <button type="button" className="btn btn-outline btn-sm" disabled={!!busy} onClick={() => post('/api/social/publications', { id: p.id, action: 'cancel' }, `cancel-${p.id}`)}>Cancel</button>
                ) : null}
                {canManage && p.composeUrl ? (
                  <a href={p.composeUrl} className="btn btn-outline btn-sm">Confirm on TikTok</a>
                ) : null}
                {canAct && p.canRetry ? (
                  <button type="button" className="btn btn-outline btn-sm" disabled={!!busy} onClick={() => post('/api/social/publications', { id: p.id, action: 'retry' }, `retry-${p.id}`)}>Retry</button>
                ) : null}
              </div>
              {metrics && p.status === 'published' && !p.shadow && metrics.byPublication ? (() => {
                const m = metrics.byPublication[p.id];
                if (!m) return <p className="t-11 text-muted">{metrics.waitingLine}</p>;
                const isOpen = Boolean(open[p.id]);
                return (
                  <div className="space-y-1">
                    <p className="t-12 text-ink tnum flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>{m.line}</span>
                      {m.early ? <Chip>early numbers</Chip> : null}
                      {m.note ? <span className="t-11 text-faint">{m.note}</span> : null}
                      {!m.gone ? (
                        <button type="button" className="t-11 text-muted underline" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [p.id]: !o[p.id] }))}>
                          {isOpen ? 'Show less' : 'Show more'}
                        </button>
                      ) : null}
                    </p>
                    {isOpen && !m.gone ? (
                      <div className="space-y-2">
                        <p className="t-11 text-muted">{(m.detail || []).map((x) => `${x.label}: ${x.value}`).join(' · ')}</p>
                        {Array.isArray(m.series) && m.series.length > 1 ? (
                          <MiniBars
                            data={m.series.map((x) => x.gained)}
                            labels={m.series.map((x) => x.day.slice(5))}
                            unit={p.platform === 'instagram' ? 'views' : 'plays'}
                            height={72}
                            ariaLabel={`${p.platform === 'instagram' ? 'Views' : 'Plays'} per reading`}
                          />
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })() : null}
              {p.reason || (!p.shadow && p.status === 'queued' && (p.nextAttemptAt || p.scheduledFor)) ? (
                <p className="t-11 text-muted break-words">
                  {p.reason}
                  {!p.shadow && p.status === 'queued' && (p.nextAttemptAt || p.scheduledFor) ? `${p.reason ? ' · ' : ''}posts around ${fmtWhen(p.nextAttemptAt || p.scheduledFor)}` : ''}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : !state.note ? (
        <p className="t-12 text-muted">Nothing queued for other platforms yet. When distribution is switched on, each new video shows here with where it was sent.</p>
      ) : null}
    </div>
  );
}
