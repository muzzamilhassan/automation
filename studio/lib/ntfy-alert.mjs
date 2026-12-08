// #91 ALERT DELIVERY — ntfy pushes used to be silent-by-design: a missing
// NTFY_TOPIC returned without a word (the Oct-9 investors-compass ALERT died
// there), a failed fetch was swallowed by `catch {}` (so Oct 13-15 deliveries
// were unknowable), and ci-doctor's emoji Title header was rejected
// client-side by undici ("Cannot convert argument to a ByteString", run
// 39055331728) so even the #69 wiring never reached the phone.
// One sender for pipeline alerts: ASCII-safe headers, logged outcome on every
// path, ntfy retried, GitHub issue as the second channel. Never throws.
//
// ONE MESSAGE SHAPE (owner report 2026-12-08: "all notifications are not
// understandable"). There was no format — ~35 call sites each hand-wrote a
// title and body in developer vocabulary ("[action_required] code:", 
// "channel:", "evidence:", slugs, env-var names, spec codes) and the one
// useful line (what to do) was never in the push. Now every push is DESCRIBED
// in words and RENDERED by one function:
//
//   title   <Channel>: <what happened>          one line, plain words
//   body    <what happened and what it means>   one or two sentences
//
//           What to do: <the next step>         only when there is one
//           Tap to open: <link>                 only when there is a link
//
// Technical detail (ids, raw errors, spec codes) never enters the body: it
// rides `details` to the run log and the GitHub-issue fallback.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { channelDisplayName } from './channel-display.mjs';

// Header values must be ByteStrings (Latin-1); anything above U+00FF — the
// emoji in run 39055331728's Title — makes undici reject the whole request.
export function asciiHeaderValue(s) {
  return String(s ?? '').replace(/[^\x20-\x7E]/g, '').trim();
}

// Typographic characters have ASCII twins. Deleting them (asciiHeaderValue
// alone) glued words: "exhausted — Short skipped" → "exhausted Short skipped".
const ASCII_TWIN = { '—': '-', '–': '-', '‐': '-', '‑': '-', '’': "'", '‘': "'", '“': '"', '”': '"', '…': '...', '\u00a0': ' ' };

// The header-safe form of a title: typographic punctuation kept as ASCII,
// everything else a header cannot carry removed.
export function plainAscii(s) {
  return asciiHeaderValue(String(s ?? '').replace(/[—–‐‑’‘“”…\u00a0]/g, (c) => ASCII_TWIN[c]));
}

const oneLine = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

// Shorten text to at most `max` characters. It ends on a whole sentence when
// one fits, else on a whole word; "…" marks a cut that is not a sentence end.
export function clip(s, max) {
  const t = oneLine(s);
  if (t.length <= max) return t;
  const room = t.slice(0, max - 1);
  let sentence = -1;
  for (const end of ['. ', '! ', '? ']) sentence = Math.max(sentence, room.lastIndexOf(end));
  if (sentence >= max * 0.4) return room.slice(0, sentence + 1);
  const word = room.lastIndexOf(' ');
  return `${room.slice(0, word < 0 ? max - 1 : word).replace(/[\s,;:]+$/, '')}…`;
}

let registryLabels = null; // slug → label from the engine registry, read once per process

function registryLabel(slug) {
  if (!registryLabels) {
    registryLabels = Object.create(null);
    try {
      const reg = JSON.parse(fs.readFileSync(new URL('../../yt-mcp/studio-channels.json', import.meta.url), 'utf8'));
      for (const c of reg.channels || []) if (c && c.slug && c.label) registryLabels[c.slug] = c.label;
    } catch { /* no registry file here (the Studio server bundle) — slugs read as words */ }
  }
  return registryLabels[slug] || null;
}

// The name a person knows a channel by: an explicit label, else the channel
// registry ("yt-bot" is "Behind The AI Bill"), else the slug read as words.
export function displayName(slug, labels = null) {
  const s = oneLine(slug);
  if (!s) return '';
  const known = labels && Object.hasOwn(labels, s) ? labels[s] : registryLabel(s);
  if (known) return channelDisplayName(known, s);
  return s.replace(/[-_]+/g, ' ').replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase());
}

// What kind of push this is → the icon the phone shows (an ntfy emoji tag) and
// how loudly it arrives. Alerts keep the loudness they always had through
// sendAlert; notices keep the default of the raw fetches they replace.
export const ALERT_KINDS = Object.freeze({
  problem: { tag: 'rotating_light', priority: 'high' },       // 🚨 something broke, or needs you
  warning: { tag: 'warning', priority: 'high' },              // ⚠️ still running, but not as it should
  info: { tag: 'information_source', priority: 'default' },   // ℹ️
  success: { tag: 'white_check_mark', priority: 'default' },  // ✅
});

export const TITLE_MAX = 80;    // about one line of the notification shade
export const MESSAGE_MAX = 240; // about three lines on a phone
export const ACTION_MAX = 160;

// ntfy.sh treats a body over 4,096 bytes as a file attachment — the message
// would arrive empty, with a file on it. Stay well under it.
export const BODY_MAX_BYTES = 3500;

const isWebUrl = (u) => /^https?:\/\//.test(oneLine(u));

/** The one push shape, as sent: { title, body, tags, priority, url }. Pure.
 *  `message` may be one string or a few short paragraphs. */
export function formatAlert({
  kind = 'problem', tag = null, priority = null,
  channel = null, channelName = null,
  title = '', message = '', action = null,
  url = null, urlLabel = null,
} = {}) {
  const k = ALERT_KINDS[kind] ? kind : 'problem';
  const who = channel ? displayName(channel, channelName ? { [channel]: channelName } : null) : '';
  const what = clip(title, TITLE_MAX - (who ? who.length + 2 : 0));
  const link = isWebUrl(url) ? oneLine(url) : null;
  const body = [
    ...(Array.isArray(message) ? message : [message]).filter(Boolean).map((p) => clip(p, MESSAGE_MAX)),
    action ? `What to do: ${clip(action, ACTION_MAX)}` : '',
    link ? `Tap to open: ${oneLine(urlLabel) || 'link'}.` : '',
  ].filter(Boolean).join('\n\n');
  return {
    title: who ? `${who}: ${what}` : what,
    body,
    tags: tag || ALERT_KINDS[k].tag,
    priority: priority || ALERT_KINDS[k].priority,
    url: link,
  };
}

function underByteLimit(body) {
  if (Buffer.byteLength(body, 'utf8') <= BODY_MAX_BYTES) return body;
  let end = body.length;
  while (end > 0 && Buffer.byteLength(body.slice(0, end), 'utf8') > BODY_MAX_BYTES - 3) end -= 500;
  // prefer a line edge, and never split a character in two
  const line = body.lastIndexOf('\n', end);
  if (line > end * 0.6) end = line;
  if (/[\uDC00-\uDFFF]/.test(body.charAt(end))) end -= 1;
  return `${body.slice(0, end).trimEnd()}\n…`;
}

/** The GitHub Actions page of the job we are running in, or null outside CI. */
export function currentRunUrl(env = process.env) {
  if (!env.GITHUB_RUN_ID || !env.GITHUB_REPOSITORY) return null;
  return `${env.GITHUB_SERVER_URL || 'https://github.com'}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`;
}

// Returns { channel: 'ntfy' | 'github-issue' | 'none', ok: boolean }.
//
// Describe the push in words (title + message + action, plus channel/url);
// `text` is the pre-format raw-body form and is sent exactly as written.
export async function sendAlert({
  kind = 'problem', tag = null, priority = null,
  channel = null, channelName = null,
  title = 'Pipeline alert', message = null, action = null,
  url = null, urlLabel = null, details = null,
  text = null,   // pre-format form: a raw body, sent as written
  attach = null, // { filename, body } — a file sent instead of a text body
  topic = process.env.NTFY_TOPIC,
  issueTitle = null,   // second channel: issue created if no open match
  issueSearch = null,  // second channel: comment on newest open match
  fetchImpl = fetch,
  execImpl = null,     // injectable for tests; default execFileSync('gh', ...)
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  attempts = 3,
  log = console.log,
} = {}) {
  const legacy = message == null && text != null;
  const f = legacy
    ? { title: oneLine(title), body: String(text), tags: tag || ALERT_KINDS[kind]?.tag || ALERT_KINDS.problem.tag, priority: priority || ALERT_KINDS[kind]?.priority || 'high', url: null }
    : formatAlert({ kind, tag, priority, channel, channelName, title, message, action, url, urlLabel });
  const headers = {
    'Content-Type': attach ? 'application/octet-stream' : 'text/plain',
    Priority: f.priority,
    Title: plainAscii(f.title),
    Tags: f.tags,
    ...(f.url ? { Click: plainAscii(f.url) } : {}),
    ...(attach ? { Filename: plainAscii(attach.filename) } : {}),
  };
  const body = attach ? attach.body : underByteLimit(f.body);
  // The run log keeps what the phone is spared: raw errors, ids, spec codes.
  if (details) log(`[alert] detail: ${oneLine(details)}`);

  const t = (topic || '').trim();
  if (t) {
    for (let n = 1; n <= attempts; n++) {
      let waitMs = 1000 * n;
      try {
        const res = await fetchImpl(`https://ntfy.sh/${t}`, { method: 'POST', headers, body });
        if (res.ok) { log(`[alert] ntfy push: sent — ${f.title}`); return { channel: 'ntfy', ok: true }; }
        log(`[alert] ntfy attempt ${n}/${attempts}: HTTP ${res.status}`);
        // audit 2026-11-13 #4: on 429 wait what ntfy asks (capped), not 1-2s
        const ra = res.status === 429 ? Number(res.headers?.get?.('Retry-After')) : NaN;
        if (Number.isFinite(ra) && ra > 0) waitMs = Math.min(ra, 30) * 1000;
      } catch (e) {
        log(`[alert] ntfy attempt ${n}/${attempts} failed: ${String(e.message).slice(0, 80)}`);
      }
      if (n < attempts) await sleep(waitMs);
    }
  } else {
    log(`[alert] no NTFY_TOPIC — push skipped, falling back to GitHub issue`);
  }

  if (!issueTitle && !issueSearch) {
    log(`[alert] all channels failed — no GitHub-issue fallback configured`);
    return { channel: 'none', ok: false };
  }
  // The issue is the technical record: what the phone was spared goes here.
  const full = legacy
    ? String(text)
    : [details, `Phone push: ${f.title}`, body].filter(Boolean).join('\n\n');
  const run = (cmd, args) =>
    execImpl ? execImpl(cmd, args) : execFileSync(cmd, args, { encoding: 'utf8', timeout: 30000 });
  try {
    let num = null;
    if (issueSearch) {
      const listing = run('gh', ['issue', 'list', '--state', 'open', '--search', issueSearch, '--limit', '1']);
      const first = String(listing).split('\n').find((l) => l.trim());
      if (first) num = first.split('\t')[0];
    }
    if (num) {
      run('gh', ['issue', 'comment', num, '--body', `${full}\n\n_Alerted at ${new Date().toISOString()} — ntfy second channel (verify-run #91)._`]);
      log(`[alert] GitHub issue: commented on #${num}`);
    } else {
      const created = run('gh', ['issue', 'create', '--title', issueTitle, '--body', `${full}\n\n_Auto-filed as the second alert channel (#91) after the ntfy push did not confirm._`]);
      log(`[alert] GitHub issue: created ${String(created).trim().split('/').pop() || '(url)'}`);
    }
    return { channel: 'github-issue', ok: true };
  } catch (e) {
    log(`[alert] GitHub issue fallback failed: ${String(e.message).slice(0, 80)}`);
    return { channel: 'none', ok: false };
  }
}
