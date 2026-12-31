// The steps of one video as small marks (docs/superpowers/specs/2027-01-01-calendar-ready.md CR1). They differ by shape,
// not only by colour: full = done, ring = not yet, half = being made, square = failed.
import { STEPS } from '@/lib/calendar-ready.mjs';

export const STEP_WORD = { done: 'done', running: 'being made', failed: 'failed', not_yet: 'not yet' };
const IN_MONTH = STEPS.filter((s) => s.key !== 'thumbnail'); // four fit in a day

export function StepDots({ steps }) {
  if (!steps) return null;
  return (
    <span className="step-dots">
      {IN_MONTH.map((s) => <i key={s.key} data-s={steps[s.key]} />)}
    </span>
  );
}

export function StepKey() {
  return (
    <div className="step-key">
      <p><StepDots steps={{ script: 'done', voice: 'not_yet', video: 'not_yet', upload: 'not_yet' }} /> In this order: {IN_MONTH.map((s) => s.label.toLowerCase()).join(', ')}</p>
      <p><i data-s="done" /> Done</p>
      <p><i data-s="not_yet" /> Not yet</p>
      <p><i data-s="running" /> Being made</p>
      <p><i data-s="failed" /> Failed</p>
    </div>
  );
}

/** The steps in words, for the day's list. `future` = nothing but the script exists before the day itself. */
export function StepList({ steps, plan }) {
  if (!steps) return null;
  const script = plan && plan !== 'ready' ? { none: 'no script yet', unknown: 'not known' }[plan] || 'made on the day' : null;
  return (
    <ul className="step-list" aria-label="Steps">
      {STEPS.map((s) => {
        const st = steps[s.key];
        const word = st === 'not_yet' && plan && s.key !== 'upload' ? (s.key === 'script' ? script : 'made on the day') : s.key === 'script' && st === 'done' ? 'ready' : STEP_WORD[st];
        return <li key={s.key} data-s={st} data-bad={s.key === 'script' && plan === 'none' ? '' : undefined}><i data-s={st} aria-hidden /><b>{s.label}</b><span>{word}</span></li>;
      })}
    </ul>
  );
}
