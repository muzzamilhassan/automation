'use client';
// Gmail accounts (PC6 to PC9): the Gmails that hold the channels, the Gmails
// that may open this panel, and the health of every connected account.
import { useCallback, useEffect, useState } from 'react';
import { GoogleLogo, LinkSimple, Plus, Trash, FacebookLogo, InstagramLogo, ThreadsLogo, YoutubeLogo, ArrowClockwise, UserSwitch } from '@phosphor-icons/react';
import { PageHeader, Card, Chip, Skeleton } from '@/components/ui';
import { useConfirm } from '@/components/ConfirmDialog';
import { useMe } from '@/components/use-me';
import { channelDisplayName } from '@/lib/channel-display.mjs';
import { groupByGmail } from '@/lib/google-accounts.mjs';
import { STATUS_WORDS } from '@/lib/accounts-health.mjs';

const TONE = { connected: 'ok', needs_relogin: 'bad', not_connected: 'warn', unknown: 'plain' };
const ICON = { youtube: YoutubeLogo, facebook: FacebookLogo, instagram: InstagramLogo, threads: ThreadsLogo };
const LEVEL = { owner: 'Full access', staff: 'View and schedule', client: 'Own channels only' };

const call = async (url, opts) => {
  const r = await fetch(url, opts);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `The server answered ${r.status}.`);
  return d;
};

function AccountRow({ a, onConnect }) {
  const Icon = ICON[a.kind] || LinkSimple;
  return (
    <li className="acc-row">
      <Icon size={20} weight="fill" aria-hidden className="text-muted shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="t-14 font-semibold text-ink break-words">{a.channel ? channelDisplayName(a.channel.name, a.channel.slug) : a.label}</p>
        {a.handle || a.problem ? <p className="t-12 text-muted break-words">{a.status === 'connected' ? a.handle : a.problem}</p> : null}
      </div>
      <Chip tone={TONE[a.status] || 'plain'}>{STATUS_WORDS[a.status] || STATUS_WORDS.unknown}</Chip>
      {a.kind === 'youtube' ? (
        <button type="button" className={`btn btn-sm ${a.status === 'connected' ? 'btn-ghost' : 'btn-primary'}`} onClick={onConnect}>
          {a.status === 'not_connected' ? 'Connect' : 'Sign in again'}
        </button>
      ) : a.fix?.href?.startsWith('/channels/') || a.fix?.href?.startsWith('http') ? <a className="btn btn-outline btn-sm" href={a.fix.href}>{a.fix.label}</a> : null}
    </li>
  );
}

export default function AccountsPage() {
  const confirm = useConfirm();
  const me = useMe();
  const [acc, setAcc] = useState(null); // null · { err } · { rows }
  const [people, setPeople] = useState(null);
  const [note, setNote] = useState(null);
  const [email, setEmail] = useState('');
  const [level, setLevel] = useState('owner');
  const [busy, setBusy] = useState('');

  const loadAcc = useCallback((fresh) => call(`/api/accounts${fresh ? '?fresh=1' : ''}`).then((d) => setAcc({ rows: d.accounts || [] })).catch((e) => setAcc({ err: e.message })), []);
  const loadPeople = useCallback(() => call('/api/team').then((d) => setPeople({ rows: d.users || [] })).catch((e) => setPeople({ err: e.message })), []);
  useEffect(() => {
    Promise.resolve().then(() => {
      loadAcc();
      loadPeople();
      const q = new URLSearchParams(window.location.search);
      if (q.get('connected')) setNote({ ok: !q.get('secretWarning'), text: q.get('secretWarning') ? `Connected, but the sign-in could not be saved for the daily videos: ${q.get('secretWarning')}` : 'Connected. A new channel shows on the calendar at once; its automatic videos stay off until they are set up.' });
      else if (q.get('error')) setNote({ text: q.get('error') });
      if (q.toString()) window.history.replaceState(window.history.state, '', '/accounts');
    });
  }, [loadAcc, loadPeople]);

  const run = async (key, fn) => {
    setBusy(key);
    setNote(null);
    try { await fn(); } catch (e) { setNote({ text: e.message || 'That didn’t work. Try again.' }); }
    setBusy('');
  };
  const connect = () => run('connect', async () => { window.location.assign((await call('/api/oauth/start')).url); });
  const copyLink = () => run('link', async () => {
    const { url } = await call('/api/oauth/start?mode=link');
    await navigator.clipboard.writeText(url);
    setNote({ ok: true, text: 'Link copied. Open it within 15 minutes in the browser where the other Gmail is signed in.' });
  });
  const switchGmail = () => run('switch', async () => { window.location.assign((await call('/api/auth/google/start')).url); });
  const add = (e) => {
    e.preventDefault();
    run('add', async () => {
      if (level === 'owner' && !(await confirm({ title: `Give ${email} full access?`, body: 'This Gmail will be able to change upload times, connect accounts and add or remove other people, the same as you.', confirmLabel: 'Give full access', tone: 'primary' }))) return;
      const d = await call('/api/team', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, role: level, name: '' }) });
      setPeople({ rows: d.users });
      setEmail('');
      setNote({ ok: true, text: `${email} can now sign in with Google.` });
    });
  };
  const remove = (u) => run(`rm-${u.email}`, async () => {
    if (!(await confirm({ title: `Remove ${u.email}?`, body: 'This Gmail is signed out everywhere at once and can’t open the panel any more. No channel is touched.', confirmLabel: 'Remove', tone: 'danger' }))) return;
    setPeople({ rows: (await call(`/api/team?email=${encodeURIComponent(u.email)}`, { method: 'DELETE' })).users });
  });

  const rows = acc?.rows || [];
  const groups = groupByGmail(rows.filter((a) => a.kind === 'youtube'));
  const other = rows.filter((a) => a.kind !== 'youtube');

  return (
    <div className="min-w-0">
      <PageHeader title="Gmail accounts" sub="Connect every Gmail that holds a channel, and choose who can open this panel.">
        <button type="button" className="btn btn-primary" disabled={!!busy} onClick={connect}><Plus size={16} weight="bold" aria-hidden /> Connect a Gmail</button>
        <button type="button" className="btn btn-outline" disabled={!!busy} onClick={copyLink}><LinkSimple size={16} weight="bold" aria-hidden /> Link for another browser</button>
      </PageHeader>
      {note ? <p role={note.ok ? 'status' : 'alert'} className="acc-note t-13" data-ok={note.ok || undefined}>{note.text}</p> : null}

      <div className="acc-grid">
        <section>
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 className="font-title t-18 font-semibold text-ink">Channels by Gmail</h2>
            <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy || !acc} onClick={() => run('check', () => loadAcc(true))}><ArrowClockwise size={14} weight="bold" aria-hidden /> Check again</button>
          </div>
          {!acc ? <Skeleton className="h-72 rounded-2xl" /> : acc.err ? <Card className="p-5 t-13 text-muted">The accounts can&apos;t load right now. {acc.err}</Card> : groups.map((g) => (
            <Card key={g.gmail || 'unknown'} className="mb-4">
              <div className="acc-head">
                <GoogleLogo size={18} weight="bold" aria-hidden />
                <div className="min-w-0">
                  <h3 className="t-14 font-semibold text-ink break-all">{g.gmail || 'Gmail not known yet'}</h3>
                  {g.gmail ? null : <p className="t-12 text-muted">Press “Sign in again” once and the Gmail shows here. Nothing on the channel changes.</p>}
                </div>
              </div>
              <ul>{g.rows.map((a) => <AccountRow key={a.id} a={a} onConnect={connect} />)}</ul>
            </Card>
          ))}
          {other.length ? (
            <Card>
              <div className="acc-head"><h3 className="t-14 font-semibold text-ink">Facebook, Instagram and Threads</h3></div>
              <ul>{other.map((a) => <AccountRow key={a.id} a={a} />)}</ul>
            </Card>
          ) : null}
        </section>

        <section>
          <h2 className="font-title t-18 font-semibold text-ink mb-3">Who can open this panel</h2>
          <Card>
            {!people ? <Skeleton className="h-24 m-4 rounded-xl" /> : people.err ? <p className="p-5 t-13 text-muted">{people.err}</p> : (
              <ul>
                {people.rows.map((u) => (
                  <li key={u.email} className="acc-row">
                    <div className="min-w-0 flex-1">
                      <p className="t-14 font-semibold text-ink break-all">{u.email}</p>
                      <p className="t-12 text-muted">{LEVEL[u.role] || u.role}{me?.email === u.email ? ', signed in now' : ''}</p>
                    </div>
                    {me?.email !== u.email ? <button type="button" className="icon-btn" aria-label={`Remove ${u.email}`} disabled={!!busy} onClick={() => remove(u)}><Trash size={16} aria-hidden /></button> : null}
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={add} className="acc-form">
              <label className="t-13 font-semibold text-ink" htmlFor="acc-email">Add a Gmail</label>
              <input id="acc-email" type="email" required className="input w-full" placeholder="name@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
              <label className="sr-only" htmlFor="acc-level">Access level</label>
              <select id="acc-level" className="input w-full" value={level} onChange={(e) => setLevel(e.target.value)}>
                <option value="owner">{LEVEL.owner}</option>
                <option value="staff">{LEVEL.staff}</option>
              </select>
              <button type="submit" className="btn btn-primary" disabled={!!busy || !email}>Add Gmail</button>
            </form>
          </Card>
          <button type="button" className="btn btn-outline mt-4" disabled={!!busy} onClick={switchGmail}><UserSwitch size={17} weight="bold" aria-hidden /> Sign in with another Gmail</button>
          <h2 className="font-title t-18 font-semibold text-ink mt-8 mb-2">TikTok app</h2>
          <p className="t-13 text-muted">The app TikTok is reviewing now.</p>
          <div className="flex flex-wrap gap-2 mt-3">
            <a className="btn btn-outline btn-sm" href="/app">Open the app</a>
            <a className="btn btn-outline btn-sm" href="/svc-admin">Creators</a>
          </div>
        </section>
      </div>
    </div>
  );
}
