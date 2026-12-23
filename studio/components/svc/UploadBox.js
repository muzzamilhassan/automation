'use client';
// #132 public service S4 — the creator's "Upload video" box and video list
// (spec D6, EARS SVC-17/18). QA: docs/qa/svc-s4-qa.md.
//
// The flow: quick checks here (type, size, length via a <video> element) →
// POST /api/svc/media/upload-token (every real check is on the server) → ONE
// private `put` straight into the svc Blob store with the token the server
// made (multipart off: every file is ≤ 100 MB) → POST /api/svc/media/complete.
// A failed put deletes its row so the creator is not blocked. A preview is
// loaded only when the creator presses Preview (preload none), because every
// byte sent counts against the shared monthly Blob transfer budget.
// Import boundary D1.3: react, lucide-react, @vercel/blob/client only.
import { useCallback, useEffect, useRef, useState } from 'react';
import { put } from '@vercel/blob/client';
import { Upload, Loader2, Trash2, Play, X } from 'lucide-react';

const MAX_BYTES = 104_857_600; // 100 MB, the free beta's per-video cap
const MAX_SECONDS = 600;
const TYPES = { mp4: 'video/mp4', mov: 'video/quicktime' };
const ACCEPT = 'video/mp4,video/quicktime,.mp4,.mov';
const STATUS_LABEL = { uploading: 'Uploading', ready: 'Ready', rejected: 'Not usable' };

function fileType(file) {
  const t = String(file.type || '').toLowerCase();
  if (t === TYPES.mp4 || t === TYPES.mov) return t;
  const ext = String(file.name || '').toLowerCase().split('.').pop();
  return TYPES[ext] || null;
}

// Length and size of the picture, read locally (nothing is sent anywhere).
function readVideoMeta(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    let done = false;
    const finish = (meta) => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(url);
      resolve(meta);
    };
    const timer = setTimeout(() => finish({}), 10_000);
    v.preload = 'metadata';
    v.muted = true;
    v.onloadedmetadata = () => {
      clearTimeout(timer);
      const d = Number(v.duration);
      finish({
        durationS: Number.isFinite(d) && d > 0 ? Math.round(d * 10) / 10 : undefined,
        width: v.videoWidth || undefined,
        height: v.videoHeight || undefined,
      });
    };
    v.onerror = () => { clearTimeout(timer); finish({}); };
    v.src = url;
  });
}

async function jsonOf(res) {
  try { return await res.json(); } catch { return {}; }
}

const mb = (bytes) => (bytes == null ? '' : `${(Number(bytes) / 1_000_000).toFixed(1)} MB`);
const secs = (s) => (s == null ? '' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);

export default function UploadBox() {
  const [videos, setVideos] = useState(null);
  const [listError, setListError] = useState('');
  const [phase, setPhase] = useState('idle'); // idle | checking | uploading | finishing
  const [progress, setProgress] = useState(0);
  const [note, setNote] = useState(null); // { kind: 'error' | 'ok', text }
  const [previewId, setPreviewId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const inputRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/svc/media', { cache: 'no-store' });
      const d = await jsonOf(res);
      if (res.ok) { setVideos(d.media || []); setListError(''); }
      else setListError(d.error || 'Could not load your videos.');
    } catch {
      setListError('Network error. Try again.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const fail = (text) => { setNote({ kind: 'error', text }); setPhase('idle'); setProgress(0); };

  async function onFile(file) {
    setNote(null);
    if (!file) return;
    const type = fileType(file);
    if (!type) return fail('Only MP4 or MOV videos can be uploaded.');
    if (file.size > MAX_BYTES) return fail('Videos can be up to 100 MB in the free beta.');
    if (file.size < 1) return fail('This file is empty.');
    setPhase('checking');
    const meta = await readVideoMeta(file);
    if (meta.durationS && meta.durationS > MAX_SECONDS) return fail('Videos can be up to 10 minutes long.');

    let tok;
    try {
      const res = await fetch('/api/svc/media/upload-token', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ size: file.size, type, durationS: meta.durationS }),
      });
      tok = await jsonOf(res);
      if (!res.ok) return fail(tok.error || 'Uploads are not available right now. Try again later.');
    } catch {
      return fail('Network error. Try again.');
    }

    setPhase('uploading');
    try {
      await put(tok.pathname, file, {
        access: 'private',
        token: tok.clientToken,
        contentType: tok.contentType,
        multipart: false,
        onUploadProgress: (e) => setProgress(Math.round(Number(e?.percentage) || 0)),
      });
    } catch {
      // free the slot: the row (and anything that did land) is removed
      try { await fetch(`/api/svc/media?id=${encodeURIComponent(tok.mediaId)}`, { method: 'DELETE' }); } catch { /* cleanup catches it */ }
      await load();
      return fail('The upload did not finish. Check your connection and try again.');
    }

    setPhase('finishing');
    try {
      const res = await fetch('/api/svc/media/complete', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: tok.mediaId, durationS: meta.durationS, width: meta.width, height: meta.height }),
      });
      const d = await jsonOf(res);
      if (!res.ok) { await load(); return fail(d.error || 'The upload could not be checked. Try again.'); }
    } catch {
      await load();
      return fail('Network error. Try again.');
    }
    setPhase('idle');
    setProgress(0);
    setNote({ kind: 'ok', text: 'Uploaded. Your video is ready.' });
    await load();
  }

  async function remove(id) {
    if (!window.confirm('Delete this video? This cannot be undone.')) return;
    setBusyId(id);
    setNote(null);
    try {
      const res = await fetch(`/api/svc/media?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const d = await jsonOf(res);
      if (!res.ok) setNote({ kind: 'error', text: d.error || 'Could not delete the video.' });
      if (previewId === id) setPreviewId(null);
    } catch {
      setNote({ kind: 'error', text: 'Network error. Try again.' });
    }
    setBusyId(null);
    await load();
  }

  const working = phase !== 'idle';
  const label = { checking: 'Checking the video…', uploading: `Uploading… ${progress}%`, finishing: 'Finishing…' }[phase];

  return (
    <section className="card p-5 mb-5" aria-labelledby="svc-upload-title">
      <div className="flex items-center justify-between gap-3 mb-1">
        <h2 id="svc-upload-title" className="font-display font-bold t-16 text-ink">Upload video</h2>
        <button
          type="button"
          className="btn btn-primary h-9 px-3 flex items-center gap-2"
          onClick={() => inputRef.current?.click()}
          disabled={working}
        >
          {working ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
          {working ? label : 'Choose a video'}
        </button>
      </div>
      <p className="t-12 text-faint mb-3">
        MP4 or MOV, up to 100 MB and 10 minutes. Up to 10 videos waiting and 30 uploads in 30 days.
      </p>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        aria-label="Choose a video to upload"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; onFile(f); }}
      />
      {phase === 'uploading' ? (
        <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden mb-3" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-accent" style={{ width: `${progress}%` }} />
        </div>
      ) : null}
      {note ? (
        <p className={`t-13 mb-3 ${note.kind === 'error' ? 'text-bad' : 'text-ink'}`} role={note.kind === 'error' ? 'alert' : 'status'}>
          {note.text}
        </p>
      ) : null}

      {listError ? <p className="t-13 text-faint">{listError}</p> : null}
      {videos === null && !listError ? (
        <p className="t-13 text-faint flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Loading your videos…</p>
      ) : null}
      {videos && videos.length === 0 ? <p className="t-13 text-faint">No videos yet.</p> : null}
      {videos && videos.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {videos.map((v) => (
            <li key={v.id} className="rounded-lg border border-line p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="t-13 text-ink">
                  {STATUS_LABEL[v.status] || v.status}
                  <span className="text-faint">
                    {v.bytes != null ? ` · ${mb(v.bytes)}` : ''}
                    {v.durationS != null ? ` · ${secs(v.durationS)}` : ''}
                    {v.createdAt ? ` · ${new Date(v.createdAt).toLocaleDateString()}` : ''}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  {v.status === 'ready' ? (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm flex items-center gap-1"
                      onClick={() => setPreviewId(previewId === v.id ? null : v.id)}
                    >
                      {previewId === v.id ? <X size={13} /> : <Play size={13} />}
                      {previewId === v.id ? 'Close' : 'Preview'}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm flex items-center gap-1"
                    onClick={() => remove(v.id)}
                    disabled={busyId === v.id || (working && v.status === 'uploading')}
                    aria-label="Delete this video"
                  >
                    {busyId === v.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                    Delete
                  </button>
                </span>
              </div>
              {previewId === v.id ? (
                <video
                  className="mt-3 w-full max-h-96 rounded-lg bg-black"
                  src={`/api/svc/media/${encodeURIComponent(v.id)}/preview`}
                  controls
                  playsInline
                  preload="none"
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
