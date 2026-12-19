// Research brief — evidence from official YouTube APIs, one synthesis call, then code that keeps it honest.
// Spec: docs/superpowers/specs/2026-12-16-script-intelligence-design.md §11, §16.1 (R1–R5), D7, D8.
//
// Evidence ids: v:<videoId> (search results + details), c:<commentId> (question-shaped comments only,
// text only — never author names), t:<n> (our own YouTube-search viewer terms), p:<videoId> (own results).
// The brief is advice for choosing an ANGLE. It is never a source of facts: the writer is told so, and
// every number in it must appear in the evidence or it is removed.
import { digitsOf } from './claim-check.mjs';
import { KEYWORD_PROVENANCE } from './packaging.mjs';

export const BRIEF_VERSION = '0.1.0';
const INTENTS = ['learn', 'solve', 'compare', 'entertain', 'news'];
const Q_START = /^(?:why|how|what|when|where|who|which|is|are|can|could|should|does|do|did|will|would|has|have)\b/i;

export const isQuestion = (t) => {
  const s = String(t || '').trim();
  return s.length >= 12 && s.length <= 300 && (s.includes('?') || Q_START.test(s));
};

/** Injected api: { search(q,{order,publishedAfter}) → ids[], videos(ids) → details[], comments(videoId) → [{id,text}] } */
// A comment counts as a REAL viewer question for the brief only if it is about the topic (shares a content word with it)
// and is not a greeting, compliment or noise (2026-12-19 live run: "Hi good morning beautiful…", "40 who?!?!?!").
const QSTOP = new Set('a an the and or but of to in on at by for with from as is are was were be it its this that your you how why what when who which do does not no vs into over about their they them our we can could should would will have has had just really very'.split(' '));
const stems = (t) => new Set((String(t).toLowerCase().match(/[a-z][a-z'-]{3,}/g) || []).filter((w) => !QSTOP.has(w)).map((w) => w.slice(0, 5)));
const SMALLTALK = /^(?:hi|hello|hey|yo|wow|omg)\b|\b(?:good (?:morning|evening|night)|how are you|you look|beautiful|gorgeous|love (?:you|this|your)|first comment|who'?s (?:here|watching)|anyone (?:here|watching))\b/i;
export function usefulQuestion(text, topic) {
  const t = String(text || '').trim();
  if (t.length < 15 || t.length > 200 || !isQuestion(t)) return false;
  if (SMALLTALK.test(t) || /[?!]{3,}/.test(t) || (t.match(/\p{Extended_Pictographic}/gu) || []).length > 2) return false;
  const want = stems(topic);
  if (!want.size) return true;
  for (const w of stems(t)) if (want.has(w)) return true;
  return false;
}

export async function fetchEvidence({ topic, api, viewerTerms = [], ownResults = [], searchBudget = 2, maxVideos = 15, commentVideos = 3 }) {
  const ev = { v: 1, topic, fetched_at: new Date().toISOString(), videos: [], comments: [], terms: [], own: [], quota: { search_calls: 0, units: 0 } };
  ev.terms = viewerTerms.slice(0, 10).map((t, i) => ({ id: `t:${i + 1}`, text: String(t.term ?? t.text ?? t), views: Number(t.views) || 0 }));
  ev.own = ownResults.slice(0, 10).map((r) => ({ id: `p:${r.video_id}`, ...r }));
  if (searchBudget < 1) return { ...ev, skipped: 'search budget spent' };
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const plan = [{ order: 'viewCount' }, { order: 'relevance', publishedAfter: since }].slice(0, Math.min(2, searchBudget));
  const ids = [];
  for (const o of plan) {
    ev.quota.search_calls += 1;
    for (const id of await api.search(topic, o)) if (!ids.includes(id)) ids.push(id);
  }
  const details = ids.length ? await api.videos(ids.slice(0, maxVideos)) : [];
  ev.quota.units += details.length ? 1 : 0;
  ev.videos = details.map((d) => ({ id: `v:${d.id}`, title: String(d.title || ''), channel: String(d.channel || ''), views: Number(d.views) || 0, published: d.published || null, duration_s: Number(d.duration_s) || 0, likes: Number(d.likes) || 0 }));
  const top = [...details].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, commentVideos);
  for (const d of top) {
    try {
      ev.quota.units += 1;
      for (const c of await api.comments(d.id)) {
        if (isQuestion(c.text) && ev.comments.length < 40) ev.comments.push({ id: `c:${c.id}`, video: `v:${d.id}`, text: String(c.text).trim().slice(0, 300) });
      }
    } catch { /* comments off for that video */ }
  }
  return ev;
}

export function buildBriefPrompt(ev) {
  const lines = [
    'You are an audience researcher for a YouTube documentary channel. From the EVIDENCE below only, write a brief that helps choose the ANGLE of one episode.',
    'Every item you mark as coming from the evidence must cite evidence ids (v:, c:, t:, p:). Anything you infer is a hypothesis. Gaps, the audience, the recommended angle and related topics are always hypotheses.',
    'View counts are context, not proof that a topic is good. Use no number that is not in the evidence. Never give search volumes or difficulty.',
    `search_intent is one of: ${INTENTS.join(', ')}. Keyword provenance is from: ${KEYWORD_PROVENANCE.join(', ')}.`,
    '',
    `TOPIC: ${ev.topic}`,
    'EVIDENCE:',
    ...ev.videos.map((v) => `${v.id} | ${v.title} | ${v.channel} | ${v.views} views | ${v.published || ''}`),
    ...ev.comments.map((c) => `${c.id} (on ${c.video}) | ${c.text}`),
    ...ev.terms.map((t) => `${t.id} | our viewers searched: ${t.text} (${t.views} views)`),
    ...ev.own.map((p) => `${p.id} | our video: ${p.title || ''} | ${p.metric || ''} ${p.value ?? ''}`),
    '',
    'Return ONLY a JSON object: {"audience":{"text":""},"search_intent":{"value":"","evidence":[]},"questions":[{"text":"","evidence":[]}],"competitor_angles":[{"text":"","evidence":[]}],"title_patterns":[{"shape":"","evidence":[]}],"gaps":[{"text":""}],"recommended_angle":{"text":""},"hook_candidates":[{"text":"","style":""}],"related_topics":[{"text":""}],"keyword_candidates":[{"text":"","provenance":[]}]}',
  ];
  return lines.join('\n');
}

function evidenceIndex(ev) {
  const ids = new Set([...ev.videos, ...ev.comments, ...ev.terms, ...(ev.own || [])].map((x) => x.id));
  const nums = new Set(digitsOf(JSON.stringify([ev.videos, ev.comments, ev.terms, ev.own])));
  return { ids, nums };
}
// A range ("25-40", "10–20%") is one unit: kept only if every number in it is in the evidence, else removed whole.
const stripNumbers = (t, nums) => String(t || '').replace(/\d[\d,]*(?:\.\d+)?\s?%?(?:\s?[-–‑—]\s?\d[\d,]*(?:\.\d+)?\s?%?)?/g, (m) => (digitsOf(m).every((d) => nums.has(d)) ? m : '')).replace(/\s{2,}/g, ' ').replace(/\s+([,.;:])/g, '$1').trim();

/** R1/R2: observed ⇔ cites real evidence ids; numbers must appear in the evidence. */
export function validateBrief(raw, ev) {
  const { ids, nums } = evidenceIndex(ev);
  const commentText = new Map((ev.comments || []).map((c) => [c.id, String(c.text).trim().slice(0, 200)]));
  const item = (x, alwaysHypothesis = false) => {
    if (!x || typeof x !== 'object') return null;
    const text = stripNumbers(x.text ?? x.shape, nums);
    if (!text) return null;
    const evidence = (Array.isArray(x.evidence) ? x.evidence : []).filter((id) => ids.has(id));
    return { text, evidence, kind: !alwaysHypothesis && evidence.length ? 'observed' : 'hypothesis' };
  };
  const list = (a, always = false, n = 8) => (Array.isArray(a) ? a : []).map((x) => item(x, always)).filter(Boolean).slice(0, n);
  const intent = raw?.search_intent;
  return {
    v: 1,
    topic: ev.topic,
    audience: item(raw?.audience, true),
    search_intent: INTENTS.includes(intent?.value) ? { value: intent.value, evidence: (intent.evidence || []).filter((id) => ids.has(id)) } : null,
    // R1: a question shown as a real viewer's must be that viewer's words. 2026-12-19: production briefs had NO observed
    // questions because the model cites videos, not comments, so the real ones now come straight from the collected
    // comments (verbatim, deduped, ≤5, evidence order); the model's own questions follow as hypotheses.
    questions: (() => {
      const real = [];
      for (const c of ev.comments || []) {
        const t = String(c.text || '').trim().slice(0, 200);
        if (usefulQuestion(t, ev.topic) && !real.some((q) => q.text.toLowerCase() === t.toLowerCase())) real.push({ text: t, evidence: [c.id], kind: 'observed' });
        if (real.length >= 5) break;
      }
      const seen = new Set(real.map((q) => q.text.toLowerCase()));
      const model = list(raw?.questions).map((q) => {
        const c = q.kind === 'observed' && q.evidence.map((id) => commentText.get(id)).find((x) => x && usefulQuestion(x, ev.topic));
        return c ? { ...q, text: c } : { ...q, kind: 'hypothesis' };
      }).filter((q) => !seen.has(q.text.toLowerCase()));
      return [...real, ...model].slice(0, 10);
    })(),
    competitor_angles: list(raw?.competitor_angles),
    title_patterns: list(raw?.title_patterns),
    gaps: list(raw?.gaps, true, 5),
    recommended_angle: item(raw?.recommended_angle, true),
    hook_candidates: (Array.isArray(raw?.hook_candidates) ? raw.hook_candidates : []).map((h) => ({ text: stripNumbers(h?.text, nums), style: String(h?.style || '') })).filter((h) => h.text).slice(0, 4),
    related_topics: list(raw?.related_topics, true, 6),
    keyword_candidates: (Array.isArray(raw?.keyword_candidates) ? raw.keyword_candidates : []).filter((k) => k?.text).map((k) => {
      const p = (k.provenance || []).filter((x) => KEYWORD_PROVENANCE.includes(x));
      return { text: String(k.text), provenance: p.length ? p : ['ai_suggestion'] };
    }).slice(0, 12),
  };
}

/** The prompt section the writer sees. It steers the angle; it is never a source of facts. */
export function briefBlock(b) {
  if (!b) return '';
  const out = ['AUDIENCE BRIEF (research to choose the angle — these are not facts: use numbers, names and quotes ONLY from the FACTS):'];
  if (b.audience?.text) out.push(`- Who is watching (hypothesis): ${b.audience.text}`);
  const qs = (b.questions || []).filter((q) => q.kind === 'observed').map((q) => q.text);
  if (qs.length) out.push(`- Questions real viewers ask: ${qs.slice(0, 5).map((q) => `"${q}"`).join('; ')}. Answer at least one of them clearly.`);
  if (b.competitor_angles?.length) out.push(`- Angles other videos already take: ${b.competitor_angles.slice(0, 4).map((a) => a.text).join('; ')}. Do not copy them.`);
  if (b.gaps?.length) out.push(`- Possible gap (hypothesis): ${b.gaps[0].text}`);
  if (b.recommended_angle?.text) out.push(`- Suggested angle (hypothesis): ${b.recommended_angle.text}`);
  return out.join('\n');
}

/** Fetch → synthesise → validate. Never throws (R4): any failure → null, and the lane runs as today. */
export async function researchBrief({ topic, api, call, viewerTerms = [], ownResults = [], searchBudget = 2 }) {
  try {
    const evidence = await fetchEvidence({ topic, api, viewerTerms, ownResults, searchBudget });
    if (!evidence.videos.length && !evidence.terms.length) return null;
    const raw = await call(buildBriefPrompt(evidence));
    const s = typeof raw === 'string' ? raw : JSON.stringify(raw);
    const a = s.indexOf('{'); const z = s.lastIndexOf('}');
    if (a < 0 || z <= a) return null;
    return { brief: validateBrief(JSON.parse(s.slice(a, z + 1)), evidence), evidence, version: BRIEF_VERSION };
  } catch {
    return null;
  }
}

/** Real api over a googleapis youtube client (official Data API v3 only). */
export function youtubeApi(yt) {
  const secs = (d) => { const m = String(d).match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };
  return {
    search: async (q, { order, publishedAfter }) => (await yt.search.list({ part: 'id', q, type: 'video', order, maxResults: 10, regionCode: 'US', relevanceLanguage: 'en', ...(publishedAfter ? { publishedAfter } : {}) })).data.items.map((i) => i.id.videoId).filter(Boolean),
    videos: async (ids) => (await yt.videos.list({ part: 'snippet,statistics,contentDetails', id: ids.join(',') })).data.items.map((v) => ({ id: v.id, title: v.snippet.title, channel: v.snippet.channelTitle, views: Number(v.statistics.viewCount) || 0, likes: Number(v.statistics.likeCount) || 0, published: v.snippet.publishedAt, duration_s: secs(v.contentDetails.duration) })),
    comments: async (videoId) => (await yt.commentThreads.list({ part: 'snippet', videoId, order: 'relevance', maxResults: 50, textFormat: 'plainText' })).data.items.map((c) => ({ id: c.id, text: c.snippet.topLevelComment.snippet.textDisplay })),
  };
}
