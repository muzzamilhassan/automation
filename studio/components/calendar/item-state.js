// The one place that says how a calendar item looks and reads.
import { CheckCircle, Clock, LockSimple, LinkSimple, PencilSimpleLine, HourglassMedium, PlusCircle, CalendarCheck, CalendarBlank, CalendarX } from '@phosphor-icons/react';

const STATE = {
  published: { icon: CheckCircle, word: 'Published', ink: 'var(--ok-ink)', tint: 'color-mix(in srgb, var(--ok) 14%, transparent)' },
  scheduled: { icon: Clock, word: 'Scheduled', ink: 'var(--info-ink)', tint: 'color-mix(in srgb, var(--info) 15%, transparent)' },
  private: { icon: LockSimple, word: 'Private', ink: 'var(--muted)', tint: 'var(--surface-2)' },
  waiting: { icon: PencilSimpleLine, word: 'Needs your OK', ink: 'var(--warn-ink)', tint: 'color-mix(in srgb, var(--warn) 16%, transparent)' },
  planned: { icon: CalendarBlank, word: 'Planned', ink: 'var(--muted)', tint: 'var(--surface-2)' },
  free: { icon: PlusCircle, word: 'Open slot', ink: 'var(--faint)', tint: 'transparent' },
};

export function stateOf(it) {
  if (it.kind === 'private' && it.privacy === 'unlisted') return { ...STATE.private, icon: LinkSimple, word: 'Unlisted' };
  if (it.kind === 'waiting' && it.stage !== 'review') return { ...STATE.waiting, icon: HourglassMedium, word: 'Being made' };
  if (it.kind === 'planned' && it.plan === 'ready') return { ...STATE.planned, icon: CalendarCheck, word: 'Script ready', ink: 'var(--ok-ink)', tint: STATE.published.tint };
  if (it.kind === 'planned' && it.plan === 'none') return { ...STATE.planned, icon: CalendarX, word: 'No script yet', ink: 'var(--warn-ink)', tint: STATE.waiting.tint };
  return STATE[it.kind] || STATE.free;
}

export const laneWord = (it) => (it.lane === 'short' ? 'Short' : it.lane === 'long' ? 'Long video' : 'Video');

// what a planned slot without a finished script says (CR3)
const PLAN = {
  daily: 'Script is written on the day',
  research: 'Topic is picked on the day',
  clips: 'Cut from the long video',
  none: 'No script yet',
  unknown: 'Planned video',
};

export function titleOf(it) {
  if (it.kind === 'planned') return it.title || PLAN[it.plan] || PLAN.unknown;
  if (it.kind === 'free') return `Open slot for a ${it.lane === 'long' ? 'long video' : 'Short'}`;
  return it.title || (it.kind === 'waiting' ? 'Untitled script' : 'Title not saved');
}

/** What the time means, in words: a scheduled video "goes public", a private one was "uploaded". */
export function timeWord(it) {
  if (it.kind === 'published') return 'Public since';
  if (it.kind === 'scheduled') return 'Goes public';
  if (it.kind === 'private') return 'Uploaded';
  return it.kind === 'free' ? 'Free at' : 'Planned for';
}

export function lengthOf(sec) {
  if (!sec) return '';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
