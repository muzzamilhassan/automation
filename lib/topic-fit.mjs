// TOPIC FIT — does a trend video belong in this channel's niche? (docs/qa/seed-topic-fit-qa.md)
//
// 20 Dec: The Money Rulebook (personal finance) built a documentary from "How to get
// INFINITE Money in GTA 6 (NEW) #gta6 #moneyglitch" — the doc lane took the most-viewed
// unused trend video with no topic check. Deterministic, no LLM. Title + tags only (the
// description is not returned by researchTrend and is mostly links / sponsor boilerplate).
//
// 1. Hard reject: an off-niche marker in the title or a tag (games, glitches, pranks,
//    giveaways, music videos) or a title that is mostly hashtags.
// 2. Positive signal: at least one MEANINGFUL kit word (kit niche/niches/tags/keyword minus
//    stopwords and GENERIC words) or one complete multi-word kit phrase ("old money").
//    "money" alone never counts — it is in "infinite money glitch".
//    Plus the owner's kit.topicWords (2026-12-23-ic-panel-controls.md T5): a word, or a whole phrase.
import { STOP as FACT_STOP, inSet } from './fact-pack.mjs';

// Off-niche markers. Small on purpose: content that belongs to none of our channels' niches.
const MARKERS = [
  { re: /\bgta\s*(?:v|vi|\d+)?\b|\bgrand theft auto\b/i, why: () => 'game title "GTA"' },
  { re: /\bfortnite\b/i, why: () => 'game title "Fortnite"' },
  { re: /\bminecraft\b/i, why: () => 'game title "Minecraft"' },
  { re: /\broblox\b/i, why: () => 'game title "Roblox"' },
  { re: /\bpubg\b/i, why: () => 'game title "PUBG"' },
  { re: /\bcall of duty\b/i, why: () => 'game title "Call of Duty"' },
  { re: /glitch/i, why: () => 'game marker "glitch"' }, // anywhere: catches #moneyglitch
  { re: /\bcheats?\b(?!\s*sheets?)/i, why: (m) => `game marker "${m[0].toLowerCase()}"` }, // a "cheat sheet" is fine
  { re: /\bmod(?:s|ded|ding)?\b/i, why: (m) => `game marker "${m[0].toLowerCase()}"` },
  { re: /\b(?:gameplay|gaming|gamers?|speedrun\w*|walkthrough|let'?s play)\b/i, why: (m) => `game marker "${m[0].toLowerCase()}"` },
  { re: /\bprank(?:s|ed|ing)?\b/i, why: () => 'prank' },
  { re: /\bgive[- ]?aways?\b/i, why: () => 'giveaway' },
  { re: /\bofficial (?:music )?video\b|\blyrics? video\b|\bmv\b/i, why: () => 'music video' },
];
const MIN_TITLE_WORDS = 3; // fewer real words once #hashtags/@handles are gone = hashtag-only clickbait

// Kit words that also fill off-niche titles; they count only inside a full kit phrase.
const GENERIC = new Set(('money rule habit tip life living lifestyle secret stories story first build building '
  + 'success self style mindset power modern improvement explained history standard daily fact lesson insight quote '
  + 'motivational growth transformation big rise fall value work future personal management planning freedom '
  + 'education strategy beginner documentary old quiet silent dark human behavior taste flash pay center crash '
  + 'crashes company companies job carl warren shadow defense emotional aesthetic blueprint').split(' '));
const STOP = new Set([...FACT_STOP, 'vs', 'get', 'got', 'make', 'made', 'yourself', 'me', 'my', 'up', 'off', 'out',
  'all', 'so', 'if', 'do', 'does', 'new', 'top', 'best', 'ever', 'never', 'way', 'ways', 'thing', 'things', 'now']);

// lowercase alphanumeric words; a trailing plural "s" dropped ("debts" = "debt", "business" kept)
const sing = (w) => (w.length >= 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
const rawWords = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean);
const toks = (t) => rawWords(t).map(sing);

function kitVocab(kit = {}) {
  const k = kit || {};
  const entries = [k.niche, ...(Array.isArray(k.niches) ? k.niches : []), ...(Array.isArray(k.tags) ? k.tags : []), k.keyword]
    .filter((s) => typeof s === 'string' && s.trim());
  const words = new Set();
  const phrases = [];
  for (const entry of entries) {
    for (const w of rawWords(entry)) if (!STOP.has(w) && !GENERIC.has(w) && !GENERIC.has(sing(w))) words.add(sing(w));
    for (const part of entry.split(/[&,/]/)) {
      const p = toks(part);
      if (p.length >= 2 && !phrases.some((q) => q.join(' ') === p.join(' '))) phrases.push(p);
    }
  }
  // Topic words (docs/superpowers/specs/2026-12-23-ic-panel-controls.md T5): the owner's own extra words. One word =
  // a niche word (no GENERIC filter: the owner chose it); several words = only the complete phrase ("AI bubble"
  // never makes "AI" alone count).
  for (const entry of Array.isArray(k.topicWords) ? k.topicWords : []) {
    const p = toks(entry);
    if (!p.some((w) => !STOP.has(w))) continue; // stop words only ("the") never count
    if (p.length === 1) words.add(p[0]);
    else if (!phrases.some((q) => q.join(' ') === p.join(' '))) phrases.push(p);
  }
  return { words, phrases };
}

const hasRun = (seq, run) => seq.some((_, i) => run.every((w, j) => seq[i + j] === w));

/** Does this trend video fit the channel kit? → { fit, reason } (reason is log-ready). */
export function topicFit(video, kit) {
  const title = String(video?.title ?? '').trim();
  if (!title) return { fit: false, reason: 'no title' };
  const tags = (Array.isArray(video?.tags) ? video.tags : []).map(String);
  for (const text of [title, ...tags]) {
    for (const m of MARKERS) {
      const hit = text.match(m.re);
      if (hit) return { fit: false, reason: m.why(hit) };
    }
  }
  const bare = title.replace(/[#@][^\s#@]+/g, ' ');
  if ((bare.match(/\p{L}[\p{L}\p{M}\p{N}'’]*/gu) || []).length < MIN_TITLE_WORDS) return { fit: false, reason: 'hashtag-only title' };

  const { words, phrases } = kitVocab(kit);
  if (!words.size && !phrases.length) return { fit: true, reason: 'kit has no niche words — marker check only' };
  for (const text of [title, ...tags]) {
    const hit = toks(text).find((w) => !STOP.has(w) && inSet(w, words));
    if (hit) return { fit: true, reason: `niche word "${hit}"` };
  }
  for (const text of [title, ...tags]) {
    const seq = toks(text);
    const p = phrases.find((ph) => hasRun(seq, ph));
    if (p) return { fit: true, reason: `kit phrase "${p.join(' ')}"` };
  }
  return { fit: false, reason: 'no niche word' };
}

/**
 * The doc lane's seed pick, in trend order: the first FITTING candidate not used yet, else the
 * first fitting one (the lane's old "all used → reuse the top one" rule), else null — the caller
 * then falls through to its existing evergreen theme. offNiche lists every rejected candidate.
 */
export function pickFittingSeed(videos, usedTitles, kit) {
  const used = Array.isArray(usedTitles) ? usedTitles : [];
  const fitting = [];
  const offNiche = [];
  for (const v of Array.isArray(videos) ? videos : []) {
    const r = topicFit(v, kit);
    if (r.fit) fitting.push(v);
    else offNiche.push({ title: String(v?.title ?? ''), reason: r.reason });
  }
  return { seed: fitting.find((v) => !used.includes(v.title)) || fitting[0] || null, offNiche };
}

/**
 * One run-log line when anything was skipped; null when nothing was. The defaults are the
 * documentary lane's; the Shorts lane passes { lane: 'shorts', noneFit: '…' }
 * (docs/superpowers/specs/2026-12-23-shorts-topic-fit.md R5/R6).
 */
export function fitLogLine(pick, total, { lane = 'long', noneFit = 'using the evergreen niche angle' } = {}) {
  const off = pick?.offNiche || [];
  if (!off.length) return null;
  return `[${lane}] topic fit: skipped ${off.length} of ${total} trend videos as off-niche — first: "${off[0].title}" (${off[0].reason})${pick.seed ? '' : ` — none fit, ${noneFit}`}`;
}
