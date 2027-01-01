
// key → [the words that show it, the encyclopedia pages that hold facts about it]
const THEMES = Object.freeze({
  discipline: [/\b(disciplin\w*|motivat(?:ion|ed)|consisten\w*|grind\w*|lazy|laziness|excuses?|alarm|out of bed|habits?|routine|hype|obsess\w*|standards?|talent\w*|hard work|do(?:ing)? the work|procrastinat\w*|put(?:ting)? off|tomorrow|accept|phone|wast(?:e|ing)|talking about it)\b/gi, ['Self-control', 'Procrastination', 'Habit']],
  quitting: [/\b(quit\w*|giv(?:e|ing) up|keep going|one more|finish\w*|outlast\w*|don't stop|never stop|so close|in the fight)\b/gi, ['Grit (personality trait)', 'Psychological resilience']],
  restart: [/\b(start(?:ing)? (?:again|over)|comebacks?|second chance|too late|back up|get(?:ting)? up|rebuil\w*|fail\w*|knocked|floor|falls? apart|behind)\b/gi, ['Psychological resilience', 'Social comparison theory']],
  doubt: [/\b(doubt\w*|believes?|afraid|scared|fear\w*|confiden\w*|enough for|prove|proving|self-belief)\b/gi, ['Self-efficacy', 'Fear']],
  burnout: [/\b(burn\w* ?out|burnt out|tired|exhaust\w*|worn out|overwhelm\w*|sleep\w*|awake|drained)\b/gi, ['Occupational burnout', 'Sleep deprivation']],
  pain: [/\b(pain|hurts?|heartbr\w*|anger|angry|grief|los(?:s|t|ing) (?:someone|people|them)|forgiv\w*|did you wrong|broken|let(?:ting)? (?:go|them))\b/gi, ['Grief', 'Forgiveness']],
  alone: [/\b(alone|lonel\w*|silen\w*|quietly|clapping|nobody (?:is )?(?:coming|to lean)|owes? you|lean on|focus on yourself)\b/gi, ['Loneliness', 'Solitude']],
});
/** The theme a text is mostly about; null = none of them. Of a tie, the one named first in the text wins. */
export function themeOf(text, { min = 1 } = {}) {
  const t = String(text || '').replace(/[’`]/g, "'"); let best = null;
  for (const [key, [re]] of Object.entries(THEMES)) {
    const m = [...t.matchAll(re)]; if (m.length < min) continue;
    if (!best || m.length > best.n || (m.length === best.n && m[0].index < best.at)) best = { key, n: m.length, at: m[0].index };
  }
  return best?.key || null;
}

