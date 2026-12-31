// How the panel says an alert's severity. The stored keys never change.
const WORDS = { blocking: 'Blocked', action_required: 'Needs you', warning: 'Check this', advisory: 'Note', informational: 'Note' };
export const severityWord = (key) => WORDS[key] || 'Note';
