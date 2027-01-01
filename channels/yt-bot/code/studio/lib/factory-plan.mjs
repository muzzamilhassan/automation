
const FACTORY_TOPIC_MAX = 160; // the workflow input (channel-autopilot.yml `topic`)
const FACTORY_TOPIC_MIN = 3;
const FACTORY_LANES = Object.freeze(['short', 'doc']);

// The sanitiser's character classes are built from char codes so no editor
// or tool can turn escapes into raw line separators (a literal U+2028 inside
// a regex literal is a syntax error).
const cc = (...codes) => String.fromCharCode(...codes);
// C0 + DEL + C1 controls (newlines and tabs included) and the Unicode line/paragraph separators.
const CONTROL_RE = new RegExp(`[${cc(0)}-${cc(0x1f)}${cc(0x7f)}-${cc(0x9f)}${cc(0x2028, 0x2029)}]`, 'g');
// Every quote kind (straight double/single, backtick, curly, low-9, guillemets) and the backslash (escaped pair).
const QUOTE_RE = new RegExp(`[${cc(0x22, 0x27, 0x60, 0x5c, 0x5c, 0x2018, 0x2019, 0x201a, 0x201b, 0x201c, 0x201d, 0x201e, 0x201f, 0xab, 0xbb)}]`, 'g');

/**
 * The one sanitiser for a factory topic (panel + engine). Strips control
 * characters (incl. newlines/tabs and the Unicode line separators), every
 * quote kind and backslashes, collapses whitespace, drops leading dashes
 * (never read as a CLI flag) and caps the length. '' when nothing usable is left.
 */
function sanitizeFactoryTopic(raw) {
  if (typeof raw !== 'string') return '';
  let s = raw
    .replace(CONTROL_RE, ' ')
    .replace(QUOTE_RE, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^-+\s*/, '');
  if (s.length > FACTORY_TOPIC_MAX) s = s.slice(0, FACTORY_TOPIC_MAX).trim();
  return s.length >= FACTORY_TOPIC_MIN ? s : '';
}

/** 'short' | 'doc' | null (anything else). */
export function normalizeLane(raw) {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return FACTORY_LANES.includes(s) ? s : null;
}

/**
 * The engine's read of the dispatch: the sanitised FACTORY_TOPIC when it is
 * meant for `lane` (FACTORY_LANE; blank = 'short'), else null. Unset env =
 * null, so every lane keeps picking its own topic.
 */
export function factoryTopicFor(lane, env = {}) {
  const topic = sanitizeFactoryTopic(env.FACTORY_TOPIC);
  if (!topic) return null;
  const want = normalizeLane(env.FACTORY_LANE) || 'short';
  return want === lane ? topic : null;
}

// ---------------------------------------------------------------------------
// The real channel list (from the engine registry + cadence the run reads)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// The AI half: what we ask, and what we accept
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// The no-AI half: simple sentences, deterministic
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// The plan (built by code over the FIXED 7 stations)
// ---------------------------------------------------------------------------

