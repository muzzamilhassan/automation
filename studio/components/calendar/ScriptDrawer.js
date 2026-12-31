'use client';
// Read a whole finished script in the panel (CR7). Urdu reads right to left.
import { useEffect, useState } from 'react';
import { ArrowUpRight } from '@phosphor-icons/react';
import Drawer from '@/components/Drawer';
import { Skeleton } from '@/components/ui';
import apiFetch from '@/components/shell/api-fetch';

export default function ScriptDrawer({ item, sub, onClose }) {
  const [got, setGot] = useState(null);
  const key = item ? `${item.channel}|${item.stockId}` : null;
  useEffect(() => {
    if (!key) return undefined;
    let alive = true;
    const [channel, id] = key.split('|');
    apiFetch(`/api/calendar/script?channel=${encodeURIComponent(channel)}&id=${encodeURIComponent(id)}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.ok) throw new Error(d.error || `The server answered ${r.status}.`);
        if (alive) setGot({ key, script: d.script });
      })
      .catch((e) => { if (alive) setGot({ key, err: e.message || 'No connection.' }); });
    return () => { alive = false; };
  }, [key]);
  const now = got?.key === key ? got : null;
  const s = now?.script;
  const urdu = s?.lang === 'ur';
  return (
    <Drawer open={Boolean(item)} onClose={onClose} title={item?.title || ''} description={sub} size="lg">
      {now?.err ? <p className="t-14" role="alert" style={{ color: 'var(--bad-ink)' }}>{now.err}</p> : null}
      {!now ? <div className="grid gap-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-5 rounded-md" />)}</div> : null}
      {s ? (
        <>
          <div className="script-text" lang={s.lang} dir={urdu ? 'rtl' : 'ltr'}>
            {s.parts.map((p, i) => (
              <section key={i}>
                {p.title ? <h3>{p.title}</h3> : null}
                <p>{p.text}</p>
              </section>
            ))}
          </div>
          {s.sources.length ? (
            <div className="script-sources">
              <h3 className="t-14 font-semibold text-ink">Sources</h3>
              <ul>
                {s.sources.map((x, i) => (
                  <li key={i}>{x.url ? <a href={x.url} target="_blank" rel="noreferrer">{x.name} <ArrowUpRight size={12} weight="bold" aria-hidden /></a> : x.name}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : null}
    </Drawer>
  );
}
