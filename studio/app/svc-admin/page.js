'use client';
// #132 public service, slice S8 (spec D14, SVC-39) — the operator console,
// /svc-admin (owner only: route-roles OWNER rule; the API re-checks). Lists
// Quarry Studio creators with their status and counts, and offers Approve
// (waitlist → active), Suspend (signs them out and holds their queued posts)
// and Reactivate. Shows ids, emails, dates and counts — never their keys or
// videos. Harmless while sign-up is closed (SVC_OPEN off): an empty list
// until the first creator signs in.
import { useEffect, useState } from 'react';
import { Loader2, Users, Ban, CheckCircle2, RotateCcw } from 'lucide-react';
import { Card, CardHead, Chip, PageHeader, StatCard } from '@/components/ui';
import DataTable from '@/components/DataTable';
import apiFetch from '@/components/shell/api-fetch';
import { useConfirm } from '@/components/ConfirmDialog';
import { localTime } from '@/lib/session-view.mjs';

const TONE = { active: 'ok', waitlisted: 'info', suspended: 'warn', deleting: 'plain' };

export default function SvcAdminPage() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [busyId, setBusyId] = useState(null);
  const confirm = useConfirm();

  const load = () => {
    apiFetch('/api/svc-admin/creators')
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d.error) setErr(d.error || `the server answered ${r.status}`);
        else setData(d);
      })
      .catch((e) => setErr(e.message));
  };
  useEffect(load, []);

  const change = async (row, status, label) => {
    const suspend = status === 'suspended';
    const ok = await confirm({
      title: `${label} ${row.email}?`,
      body: suspend
        ? 'They are signed out on every device, can no longer change anything, and their queued posts are held until you reactivate them.'
        : row.status === 'waitlisted'
          ? 'They get full access: connect TikTok, upload and post.'
          : 'They can sign in and post again, and the posts held by the suspension go back to the queue.',
      confirmLabel: label,
      tone: suspend ? 'danger' : undefined,
    });
    if (!ok) return;
    setBusyId(row.id);
    setErr('');
    setNote('');
    try {
      const r = await apiFetch('/api/svc-admin/creators', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row.id, status }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Could not change this account');
      if (d.warning) setNote(d.warning);
      else if (suspend) setNote(`Suspended: ${d.sessionsRevoked || 0} session(s) signed out, ${d.postsHeld || 0} queued post(s) held.`);
      else if (d.postsReleased) setNote(`Active again: ${d.postsReleased} held post(s) back in the queue.`);
      load();
    } catch (e) {
      setErr(e.message);
    }
    setBusyId(null);
  };

  const rows = data?.creators || [];
  const count = (s) => rows.filter((r) => r.status === s).length;

  const columns = [
    {
      key: 'email',
      label: 'Creator',
      rowHeader: true,
      render: (r) => (
        <div>
          <div className="t-13 font-semibold text-ink">{r.email}{r.isOperator ? <span className="t-11 text-muted"> · you (operator)</span> : null}</div>
          <div className="t-10 text-faint font-mono">{r.id.slice(0, 8)}</div>
        </div>
      ),
    },
    { key: 'status', label: 'Status', render: (r) => <Chip tone={TONE[r.status] || 'plain'} dot>{r.status}</Chip> },
    { key: 'createdAt', label: 'Joined', render: (r) => <span className="t-12 tnum text-muted">{localTime(r.createdAt)}</span> },
    { key: 'lastSeenAt', label: 'Last seen', render: (r) => <span className="t-12 tnum text-muted">{r.lastSeenAt ? localTime(r.lastSeenAt) : '—'}</span> },
    { key: 'accounts', label: 'Accounts', render: (r) => <span className="t-12 tnum">{r.accounts}</span> },
    { key: 'media', label: 'Videos', render: (r) => <span className="t-12 tnum">{r.media}</span> },
    {
      key: 'action',
      label: 'Action',
      render: (r) => {
        const busy = busyId === r.id;
        const spin = <Loader2 size={11} className="animate-spin" />;
        if (r.status === 'waitlisted') {
          return (
            <div className="flex gap-2">
              <button onClick={() => change(r, 'active', 'Approve')} disabled={busy} className="btn btn-outline btn-sm">{busy ? spin : <CheckCircle2 size={11} />} Approve</button>
              <button onClick={() => change(r, 'suspended', 'Suspend')} disabled={busy} className="btn btn-danger btn-sm">{busy ? spin : <Ban size={11} />} Suspend</button>
            </div>
          );
        }
        if (r.status === 'suspended') {
          return <button onClick={() => change(r, 'active', 'Reactivate')} disabled={busy} className="btn btn-outline btn-sm">{busy ? spin : <RotateCcw size={11} />} Reactivate</button>;
        }
        if (r.status === 'active' && !r.isOperator) {
          return <button onClick={() => change(r, 'suspended', 'Suspend')} disabled={busy} className="btn btn-danger btn-sm">{busy ? spin : <Ban size={11} />} Suspend</button>;
        }
        return <span className="text-faint t-11">—</span>;
      },
    },
  ];

  return (
    <div>
      <PageHeader
        icon={Users}
        title="Quarry Studio creators"
        sub="People using the public posting service. Approve from the waitlist, suspend on a report, reactivate. Their keys and videos are never shown here."
      />

      {note ? <p className="t-13 mb-4 text-ink" role="status">{note}</p> : null}
      {err && data ? <p className="t-13 mb-4" role="alert" style={{ color: 'var(--bad-ink)' }}>{err}</p> : null}

      {err && !data ? (
        <Card className="p-5 text-center">
          <p className="t-13 font-semibold text-ink">Can&apos;t load creators</p>
          <p className="t-12 text-faint mt-1">{err}</p>
          <button className="btn btn-outline btn-sm mt-3" onClick={() => { setErr(''); load(); }}>Try again</button>
        </Card>
      ) : !data ? (
        <div className="flex items-center gap-2 text-muted t-13 py-8"><Loader2 size={15} className="animate-spin" /> Loading creators…</div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
            <StatCard icon={Users} label="Active" value={count('active')} />
            <StatCard icon={Users} label="Waitlist" value={count('waitlisted')} />
            <StatCard icon={Ban} label="Suspended" value={count('suspended')} color="var(--bad)" iconBg="color-mix(in srgb, var(--bad) 10%, transparent)" />
          </div>
          <Card>
            <CardHead icon={Users} title="All creators" sub="Newest first" />
            <div className="px-5 pb-5">
              <DataTable
                label="All creators"
                rows={rows}
                columns={columns}
                pageSize={20}
                emptyIcon={Users}
                emptyTitle={data.ready ? 'No creators yet' : 'The service has no creators yet'}
                emptySub="People appear here the first time they sign in at /app."
              />
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
