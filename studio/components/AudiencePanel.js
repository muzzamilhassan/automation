'use client';
// Script audience as a panel setting (owner 2026-12-17: "add an audience field to the panel").
// One line: who this channel's scripts talk to. The script writer is told "for this audience: …" and
// it overrides the template's audience (lib/brand-resolve.mjs → lib/script-styles.mjs resolveStyle).
// Reads GET /api/channels/profile, saves POST /api/channels/profile with ONLY { kit: { audience } } —
// the route sends that one key through setChannelKitFields (Neon kit + only this entry in the engine
// file), so a later profile save can't drop it. Empty = cleared (the template's default, if any).
// Owner edits; staff sees the same view read-only (the route is owner-only).
//
// Plain English L2 (docs/superpowers/specs/2026-12-20-plain-english-l2-write-simply.md E7): a "Write in plain
// English (B1)" switch and a "Key terms" box for this channel, saved with the audience through the same one-key
// kit save (kit.plainEnglish, kit.glossary). A channel switch, not a template one — templates are shared.
//
// 2026-12-23 (docs/superpowers/specs/2026-12-23-ic-panel-controls.md): "Rewrite hard sentences" (kit.plainEnglishRewrite,
// shown only while plain English is ticked) and "Topic words" (kit.topicWords, extra on-topic words for the trend
// topic check). Both go out in the same one-key kit save, and only when they changed (audienceExtras).
//
// Drawer contract (same as VoicePanel): `frame(body, footer, { dirty })` lets the drawer own the layout
// with Save in its sticky footer (and warn on close while `dirty`); without a frame: an inline tile.
import { useCallback, useEffect, useState } from 'react';
import { Users, CheckCircle2, XCircle, Info, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/untitledui/base/buttons/button';
import { useMe } from '@/components/use-me';
import {
  AUDIENCE_MAX, GLOSSARY_MAX, glossaryFromText, glossaryToText,
  PLAIN_ENGLISH_REWRITE_CHOICES, rewriteModeOf, TOPIC_WORDS_MAX, topicWordsFromText, topicWordsToText, audienceExtras,
} from '@/lib/channel-kit-fields.mjs';

const tidy = (v) => String(v || '').replace(/\s+/g, ' ').trim();

export default function AudiencePanel({ slug, frame }) {
  const me = useMe();
  const isOwner = me?.role === 'owner';
  const [saved, setSaved] = useState('');   // the audience on the server ('' = none)
  const [draft, setDraft] = useState('');   // the audience being edited
  const [savedPe, setSavedPe] = useState(false);   // plain English (B1) on the server
  const [draftPe, setDraftPe] = useState(false);
  const [savedTerms, setSavedTerms] = useState(''); // key terms, one per line, as saved
  const [draftTerms, setDraftTerms] = useState('');
  const [savedRw, setSavedRw] = useState('off');   // rewrite hard sentences: off | shadow | on, as saved
  const [draftRw, setDraftRw] = useState('off');
  const [savedWords, setSavedWords] = useState(''); // topic words, one per line, as saved
  const [draftWords, setDraftWords] = useState('');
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
        const pe = d.channel.kit?.plainEnglish === 'B1';
        setSavedPe(pe);
        setDraftPe(pe);
        const terms = glossaryToText(d.channel.kit?.glossary);
        setSavedTerms(terms);
        setDraftTerms(terms);
        const rw = rewriteModeOf(d.channel.kit?.plainEnglishRewrite);
        setSavedRw(rw);
        setDraftRw(rw);
        const topics = topicWordsToText(d.channel.kit?.topicWords);
        setSavedWords(topics);
        setDraftWords(topics);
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
    const terms = glossaryFromText(draftTerms);
    if (!terms.ok) { setMsg({ ok: false, text: terms.error }); setSaving(false); return; }
    const topics = topicWordsFromText(draftWords);
    if (!topics.ok) { setMsg({ ok: false, text: topics.error }); setSaving(false); return; }
    const extras = audienceExtras({ pe: draftPe, rewrite: draftRw, savedRewrite: savedRw, words: topics.value, savedWords: topicWordsFromText(savedWords).value });
    try {
      const r = await fetch('/api/channels/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, kit: { audience: value || null, plainEnglish: draftPe ? 'B1' : null, glossary: terms.value, ...extras } }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `Save failed (HTTP ${r.status})`);
      setSaved(value);
      setDraft(value);
      const shown = glossaryToText(terms.value);
      setSavedPe(draftPe);
      setSavedTerms(shown);
      setDraftTerms(shown);
      if ('plainEnglishRewrite' in extras) setSavedRw(extras.plainEnglishRewrite);
      else setDraftRw(savedRw); // a hidden (plain English off) choice is not saved — show the saved one again
      const shownWords = topicWordsToText(topics.value);
      setSavedWords(shownWords);
      setDraftWords(shownWords);
      const rwNote = { shadow: ' Hard sentences: a simpler version is stored for checking; the original words publish.', on: ' Hard sentences: the simpler version publishes.' }[draftPe ? rewriteModeOf(draftRw) : 'off'] || '';
      const who = value ? 'Saved — the next scripts are written for this audience' : 'Saved — the next scripts use the template’s audience, if it has one';
      setMsg({ ok: true, text: `${who}${draftPe ? ', in plain English (B1). Each new script gets an English report (warnings only — nothing is ever stopped).' : '.'}${rwNote}${topics.value ? ` Topic words: ${topics.value.length}.` : ''}` });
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
  const termsCheck = glossaryFromText(draftTerms);
  const termCount = termsCheck.ok && termsCheck.value ? termsCheck.value.length : 0;
  const wordsCheck = topicWordsFromText(draftWords);
  const wordCount = wordsCheck.ok && wordsCheck.value ? wordsCheck.value.length : 0;
  const dirty = loaded && (value !== saved || draftPe !== savedPe || draftTerms.trim() !== savedTerms.trim()
    || (draftPe && draftRw !== savedRw) || draftWords.trim() !== savedWords.trim());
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
      <fieldset className="space-y-3 border-t pt-4" style={{ borderColor: 'var(--line)' }}>
        <legend className="t-13 font-semibold text-ink">Plain English</legend>
        <label htmlFor={`${id}-pe`} className="flex items-start gap-2 t-13 text-ink">
          <input
            id={`${id}-pe`}
            type="checkbox"
            className="mt-0.5"
            checked={draftPe}
            disabled={!isOwner}
            onChange={(e) => { setDraftPe(e.target.checked); setMsg(null); }}
          />
          <span>
            Write this channel&apos;s scripts in plain English (B1)
            <span className="block t-12 text-faint">Everyday words, one idea per sentence, each key term explained once. Each new script gets an English report — warnings only, nothing is ever stopped.</span>
          </span>
        </label>
        {draftPe ? (
          <div>
            <label htmlFor={`${id}-rewrite`} className="block t-13 font-semibold text-ink mb-2">Rewrite hard sentences</label>
            <select
              id={`${id}-rewrite`}
              value={draftRw}
              disabled={!isOwner}
              onChange={(e) => { setDraftRw(e.target.value); setMsg(null); }}
              aria-describedby={`${id}-rewrite-help`}
              className="input w-full"
            >
              {PLAIN_ENGLISH_REWRITE_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
            <p id={`${id}-rewrite-help`} className="mt-1.5 t-12 text-faint">
              One checked rewrite of the hardest sentences in simpler words. Shadow keeps it for checking only — the original words publish. On publishes the simpler words.
            </p>
          </div>
        ) : null}
        <div>
          <label htmlFor={`${id}-terms`} className="block t-13 font-semibold text-ink mb-2">Key terms (explained once in each video)</label>
          <textarea
            id={`${id}-terms`}
            rows={6}
            value={draftTerms}
            readOnly={!isOwner}
            onChange={(e) => { setDraftTerms(e.target.value); setMsg(null); }}
            placeholder={'investor — a person who buys things like stocks to make money over time\nstock — a small piece of a company that you can buy'}
            aria-invalid={!termsCheck.ok}
            aria-describedby={`${id}-terms-help`}
            className="input w-full"
          />
          <p id={`${id}-terms-help`} className="mt-1.5 t-12" style={{ color: termsCheck.ok ? 'var(--faint)' : 'var(--bad-ink)' }}>
            {termsCheck.ok ? `One per line: term — simple meaning. ${termCount}/${GLOSSARY_MAX}. Words that are not here should be replaced by simpler ones.` : termsCheck.error}
          </p>
        </div>
      </fieldset>
      <fieldset className="space-y-3 border-t pt-4" style={{ borderColor: 'var(--line)' }}>
        <legend className="t-13 font-semibold text-ink">Topic</legend>
        <div>
          <label htmlFor={`${id}-topics`} className="block t-13 font-semibold text-ink mb-2">Topic words (extra words that count as on topic)</label>
          <textarea
            id={`${id}-topics`}
            rows={4}
            value={draftWords}
            readOnly={!isOwner}
            onChange={(e) => { setDraftWords(e.target.value); setMsg(null); }}
            placeholder={'gold\nAI bubble'}
            aria-invalid={!wordsCheck.ok}
            aria-describedby={`${id}-topics-help`}
            className="input w-full"
          />
          <p id={`${id}-topics-help`} className="mt-1.5 t-12" style={{ color: wordsCheck.ok ? 'var(--faint)' : 'var(--bad-ink)' }}>
            {wordsCheck.ok ? `One per line. A trending video whose title has one of these words (or the whole phrase) counts as on topic. They do not change research or video tags. ${wordCount}/${TOPIC_WORDS_MAX}.` : wordsCheck.error}
          </p>
        </div>
      </fieldset>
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
        <button type="button" className="btn btn-outline" onClick={() => { setDraft(saved); setDraftPe(savedPe); setDraftTerms(savedTerms); setDraftRw(savedRw); setDraftWords(savedWords); setMsg(null); }}>
          Undo changes
        </button>
      ) : null}
      <Button color="primary" onClick={save} isDisabled={!dirty || saving || !loaded || tooShort || !termsCheck.ok || !wordsCheck.ok}>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Save audience
        </span>
      </Button>
    </>
  ) : null;

  return wrap(body, footer, dirty);
}
