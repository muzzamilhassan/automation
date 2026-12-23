'use client';
// #132 public service S6 — /app/accounts: the creator's connected TikTok
// accounts, Connect TikTok and Disconnect. Reads only /api/svc/tiktok/* —
// never a panel API (import boundary D1.3). The page never sees a token or
// an open_id. With the TikTok keys unset it says "TikTok isn't set up yet"
// and the Connect button stays off.
import { useEffect, useState } from 'react';
import { Loader2, Link2, Unlink, AlertTriangle, CheckCircle2 } from 'lucide-react';
import SvcShell from '@/components/svc/SvcShell';

// ?tiktok=…&reason=… set by /api/svc/tiktok/callback
const CALLBACK_TEXT = {
  connected: { ok: true, text: 'TikTok is connected.' },
  state: { text: 'That sign-in link expired or was opened in another browser. Press Connect TikTok again.' },
  declined: { text: 'You cancelled on TikTok, so nothing was connected.' },
  scopes: { text: 'Quarry Studio needs both permissions (your name and picture, and posting videos). Press Connect TikTok again and allow both.' },
  owned_by_other: { text: 'This TikTok account is already connected to another Quarry Studio account.' },
  exchange: { text: 'TikTok did not finish the sign-in. Try again in a minute.' },
  database: { text: 'Quarry Studio could not save the connection. Try again in a minute.' },
  account: { text: 'Your account cannot connect TikTok right now (it is on the waitlist or suspended).' },
};

function callbackNotice() {
  if (typeof window === 'undefined') return null;
  const q = new URLSearchParams(window.location.search);
  const t = q.get('tiktok');
  if (!t) return null;
  const key = t === 'connected' ? 'connected' : q.get('reason') || 'exchange';
  return CALLBACK_TEXT[key] || CALLBACK_TEXT.exchange;
}

const fmtDate = (iso) => {
  try { return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return ''; }
};

/** → the page state, or null when the browser is being sent to sign-in. */
async function fetchAccounts() {
  try {
    const r = await fetch('/api/svc/tiktok/accounts', { cache: 'no-store' });
    if (r.status === 401) {
      window.location.replace('/app/sign-in?next=%2Fapp%2Faccounts');
      return null;
    }
    const d = await r.json().catch(() => ({}));
    if (r.ok) return { phase: 'ready', data: d };
    return { phase: 'error', status: r.status, message: d.error || 'Something went wrong.' };
  } catch {
    return { phase: 'error', status: 0, message: 'Network error. Try again.' };
  }
}

export default function AccountsPage() {
  const [state, setState] = useState({ phase: 'loading' });
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    document.title = 'Accounts · Quarry Studio';
    const fromCallback = callbackNotice();
    if (window.location.search) window.history.replaceState(null, '', '/app/accounts');
    let alive = true;
    fetchAccounts().then((next) => {
      if (!alive || !next) return;
      setState(next);
      if (fromCallback) setNotice(fromCallback);
    });
    return () => { alive = false; };
  }, []);

  const reload = async () => {
    const next = await fetchAccounts();
    if (next) setState(next);
  };

  const connect = async () => {
    setBusy('connect');
    setNotice(null);
    try {
      const r = await fetch('/api/svc/tiktok/start', { cache: 'no-store' });
      const d = await r.json().catch(() => ({}));
      if (r.ok && typeof d.url === 'string' && d.url.startsWith('https://www.tiktok.com/')) {
        window.location.assign(d.url);
        return; // stay busy while the browser leaves
      }
      setNotice({ text: typeof d.error === 'string' ? d.error : 'TikTok is not available right now. Try again later.' });
    } catch {
      setNotice({ text: 'Network error. Try again.' });
    }
    setBusy('');
  };

  const disconnect = async (acc) => {
    if (!window.confirm(`Disconnect ${acc.displayName}? Posts that have not reached TikTok yet will be cancelled. Posts already on TikTok stay there.`)) return;
    setBusy(acc.id);
    setNotice(null);
    try {
      const r = await fetch('/api/svc/tiktok/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: acc.id }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        const n = Number(d.cancelledPosts) || 0;
        setNotice({
          ok: true,
          text: `${acc.displayName} is disconnected.${n ? ` ${n} waiting post${n === 1 ? ' was' : 's were'} cancelled.` : ''}${d.revokedAtTikTok ? '' : ' You can also remove Quarry Studio in TikTok: Settings and privacy › Security › Manage app permissions.'}`,
        });
      } else {
        setNotice({ text: d.error || 'Could not disconnect. Try again.' });
      }
    } catch {
      setNotice({ text: 'Network error. Try again.' });
    }
    setBusy('');
    await reload();
  };

  let content;
  if (state.phase === 'loading') {
    content = <p className="t-13 text-faint flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Loading…</p>;
  } else if (state.phase === 'error') {
    const waitlisted = state.status === 403 && /waitlist/i.test(state.message);
    const suspended = state.status === 403 && state.message === 'account suspended';
    content = (
      <div className="card p-5">
        <h2 className="font-display font-bold t-16 text-ink mb-2">
          {waitlisted ? 'You\u2019re on the waitlist' : suspended ? 'Account suspended' : 'Could not load your accounts'}
        </h2>
        <p className="t-13 text-faint leading-relaxed">
          {waitlisted
            ? 'You can connect TikTok once your account is opened.'
            : suspended
              ? 'This account has been suspended, so no accounts can be connected.'
              : state.message}
        </p>
      </div>
    );
  } else {
    const { accounts = [], configured, audited, notice: setupNotice } = state.data;
    content = (
      <>
        {!configured ? (
          <p className="t-13 mb-4 px-3 py-2 rounded-lg border border-line bg-surface-2 text-ink" role="note">
            {setupNotice || 'TikTok isn\u2019t set up yet'}. Connecting will be possible soon.
          </p>
        ) : !audited ? (
          <p className="t-13 mb-4 px-3 py-2 rounded-lg border border-line bg-surface-2 text-ink" role="note">
            Until TikTok finishes reviewing Quarry Studio, posts can only be private (only you can see them).
          </p>
        ) : null}
        {accounts.length === 0 ? (
          <div className="card p-5 mb-4">
            <p className="t-14 text-ink mb-1">No TikTok account connected.</p>
            <p className="t-13 text-faint">Connect your TikTok to post the videos you upload here.</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-3 mb-4">
            {accounts.map((a) => (
              <li key={a.id} className="card p-4 flex items-center gap-3 flex-wrap">
                {a.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.avatarUrl} alt="" width={40} height={40} referrerPolicy="no-referrer" className="w-10 h-10 rounded-full shrink-0 object-cover" />
                ) : (
                  <span className="w-10 h-10 rounded-full shrink-0 bg-surface-2 border border-line" aria-hidden="true" />
                )}
                <div className="flex-1 min-w-[10rem]">
                  <p className="t-14 text-ink font-semibold truncate">{a.displayName}</p>
                  <p className="t-12 text-faint">
                    TikTok{a.connectedAt ? ` · connected ${fmtDate(a.connectedAt)}` : ''}
                  </p>
                  {a.needsReconnect ? (
                    <p className="t-12 mt-1 flex items-center gap-1" style={{ color: 'var(--bad)' }}>
                      <AlertTriangle size={12} /> TikTok needs reconnecting. Posts wait until you connect again.
                    </p>
                  ) : a.reconnectBy ? (
                    <p className="t-12 mt-1 text-ink flex items-center gap-1">
                      <AlertTriangle size={12} /> Reconnect before {fmtDate(a.reconnectBy)} to keep posting.
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => disconnect(a)}
                  disabled={Boolean(busy)}
                  className="btn h-9 px-3 flex items-center gap-2"
                >
                  {busy === a.id ? <Loader2 size={14} className="animate-spin" /> : <Unlink size={14} />}
                  Disconnect
                </button>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={connect}
          disabled={!configured || Boolean(busy)}
          title={configured ? undefined : 'TikTok isn\u2019t set up yet'}
          className="btn btn-primary h-11 px-4 flex items-center gap-2"
        >
          {busy === 'connect' ? <Loader2 size={15} className="animate-spin" /> : <Link2 size={15} />}
          {accounts.length ? 'Connect TikTok again' : 'Connect TikTok'}
        </button>
        <p className="t-12 text-faint mt-3 leading-relaxed">
          TikTok asks you to allow two things: your name and picture (shown on this page and in the composer) and posting
          videos you confirm. Quarry Studio never posts without your confirmation.
        </p>
      </>
    );
  }

  return (
    <SvcShell>
      <h1 className="font-display font-bold t-20 text-ink mb-4">Accounts</h1>
      {notice ? (
        <p
          className="t-13 mb-4 px-3 py-2 rounded-lg border border-line flex items-start gap-2"
          role={notice.ok ? 'status' : 'alert'}
          style={{ color: notice.ok ? 'var(--ink)' : 'var(--bad)' }}
        >
          {notice.ok ? <CheckCircle2 size={14} className="mt-0.5 shrink-0" /> : <AlertTriangle size={14} className="mt-0.5 shrink-0" />}
          {notice.text}
        </p>
      ) : null}
      {content}
    </SvcShell>
  );
}
