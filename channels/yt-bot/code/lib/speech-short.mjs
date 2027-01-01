

/** DS10: how long a finished Short may be, in seconds. A speech is short on purpose; any other Short under 20 s is a broken render. */
export const shortSecondsRange = (script) => ({ min: 20, max: 60 });

