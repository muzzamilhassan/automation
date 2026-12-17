'use client';
// Script audience as a panel setting (owner 2026-12-17: "add an audience field to the panel").
// One line: who this channel's scripts talk to. The script writer is told "for this audience: …" and
// it overrides the template's audience (lib/brand-resolve.mjs → lib/script-styles.mjs resolveStyle).
// Reads GET /api/channels/profile, saves POST /api/channels/profile with ONLY { kit: { audience } } —
// the route sends that one key through setChannelKitFields (Neon kit + only this entry in the engine
// file), so a later profile save can't drop it. Empty = cleared (the template's default, if any).
// Owner edits; staff sees the same view read-only (the route is owner-only).
//
// Drawer contract (same as VoicePanel): `frame(body, footer, { dirty })` lets the drawer own the layout
// with Save in its sticky footer (and warn on close while `dirty`); without a frame: an inline tile.
import { useCallback, useEffect, useState } from 'react';
import { Users, CheckCircle2, XCircle, Info, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/untitledui/base/buttons/button';
import { useMe } from '@/components/use-me';
import { AUDIENCE_MAX } from '@/lib/channel-kit-fields.mjs';

const tidy = (v) => String(v || '').replace(/\s+/g, ' ').trim();

export default function AudiencePanel({ slug, frame }) {
  const me = useMe();
  const isOwner = me?.role === 'owner';
  const [saved, setSaved] = useState('');   // the audience on the server ('' = none)
  const [draft, setDraft] = useState('');   // the audience being edited
  const [loaded, setLoaded] = useState(false);
  const [loadErr, setLoadErr] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);     // { ok, text }

  // state is only set when the request settles (never synchronously in the effect)
  const load = useCallback(() => {
    fetch(`/api/channels/profile?slug=${encodeURIComponent(slug)}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.channel) throw new Error(d.error || `HTTP ${r.status}`);
        return d;
      })
      .then((d) => {
        const a = tidy(d.channel.kit?.audience);
        setSaved(a);
        setDraft(a);
        setLoadErr(null);
        setLoaded(true);
      })
      .catch((e) => {
        // a failed load never shows an empty field that Save could write back
        setLoaded(false);
        setLoadErr(String(e.message || e));
      });
  }, [slug]);
  useEffect(() => { load(); }, [load]);

  const retry = () => {
    setLoadErr(null);
    load();
  };

  const save = async () => {
    if (!isOwner || !loaded) return;
    setSaving(true);
    setMsg(null);
    const value = tidy(draft);
    try {
      const r = await fetch('/api/channels/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, kit: { audience: value || null } }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `Save failed (HTTP ${r.status})`);
      setSaved(value);
      setDraft(value);
      setMsg({ ok: true, text: value ? 'Saved — the next scripts are written for this audience.' : 'Cleared — the next scripts use the template’s audience, if it has one.' });
    } catch (e) {
      setMsg({ ok: false, text: String(e.message || e) });
    } finally {
      setSaving(false);
    }
  };

  // drawer contract: `dirty` = the edited line differs from the saved one
  const wrap = (body, footer, dirty = false) => {
    if (frame) return frame(body, footer, { dirty });
    return (
      <div className="inset-tile p-4 mt-1 space-y-4">
        <div className="flex items-center gap-2 overline"><Users size={12} /> Audience</div>
        {body}
        {footer ? <div className="flex flex-wrap items-center justify-end gap-2">{footer}</div> : null}
      </div>
    );
  };

  if (loadErr) {
    return wrap(
      <div role="alert" className="flex flex-wrap items-center gap-2 t-13" style={{ color: 'var(--bad-ink)' }}>
        <XCircle size={14} className="shrink-0" />
        <span className="min-w-0 flex-1">This channel&apos;s audience can&apos;t load: {loadErr}</span>
        <button type="button" className="btn btn-outline btn-sm" onClick={retry}><RefreshCw size={13} /> Retry</button>
      </div>,
      null,
    );
  }
  if (!loaded) {
    return wrap(
      <div className="flex items-center gap-2 text-muted t-13">
        <Loader2 size={14} className="animate-spin" /> Loading audience…
      </div>,
      null,
    );
  }

  const value = tidy(draft);
  const dirty = loaded && value !== saved;
  const tooShort = value.length > 0 && value.length < 3;
  const id = `audience-${slug}`;

  const body = (
    <div className="space-y-4 min-w-0">
      {!isOwner ? (
        <p className="flex items-start gap-1.5 t-12 text-muted">
          <Info size={13} className="mt-0.5 shrink-0" style={{ color: 'var(--info-ink)' }} />
          <span>Read-only — only the owner can change the audience.</span>
        </p>
      ) : null}
      <div>
        <label htmlFor={id} className="block t-13 font-semibold text-ink mb-2">Who the scripts talk to</label>
        <input
          id={id}
          type="text"
          value={draft}
          maxLength={AUDIENCE_MAX}
          readOnly={!isOwner}
          onChange={(e) => { setDraft(e.target.value); setMsg(null); }}
          placeholder="e.g. people in the US paying off credit cards"
          aria-invalid={tooShort}
          aria-describedby={`${id}-help`}
          className="input w-full"
        />
        <p id={`${id}-help`} className="mt-1.5 t-12 text-faint">
          One line. Leave empty to use the template&apos;s audience. {value.length}/{AUDIENCE_MAX}
        </p>
      </div>
      {value ? (
        <p className="t-12 text-muted">
          The script writer is told: <span className="text-ink">&ldquo;for this audience: {value}&rdquo;</span>
        </p>
      ) : null}
      {msg ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-1.5 rounded-lg border p-3 t-12"
          style={{
            borderColor: `color-mix(in srgb, ${msg.ok ? 'var(--ok)' : 'var(--bad)'} 35%, transparent)`,
            background: `color-mix(in srgb, ${msg.ok ? 'var(--ok)' : 'var(--bad)'} 8%, transparent)`,
            color: msg.ok ? 'var(--ok-ink)' : 'var(--bad-ink)',
          }}
        >
          {msg.ok ? <CheckCircle2 size={13} className="mt-0.5 shrink-0" /> : <XCircle size={13} className="mt-0.5 shrink-0" />}
          <span className="min-w-0">{msg.text}</span>
        </div>
      ) : null}
    </div>
  );

  const footer = isOwner ? (
    <>
      {dirty ? (
        <button type="button" className="btn btn-outline" onClick={() => { setDraft(saved); setMsg(null); }}>
          Undo changes
        </button>
      ) : null}
      <Button color="primary" onClick={save} isDisabled={!dirty || saving || !loaded || tooShort}>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Save audience
        </span>
      </Button>
    </>
  ) : null;

  return wrap(body, footer, dirty);
}
