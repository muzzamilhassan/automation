# QA — the editorial deck shows numbers at the scale they are spoken

*Spec: [2026-12-23-number-scale-hint.md](../superpowers/specs/2026-12-23-number-scale-hint.md).
Written before the code. Results are filled in as each row is checked.*

**What this is, in one line:** when the voice says "seven hundred million", the screen says "700M" — not "700" —
so the planner stops throwing that scene away and asking the AI again.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | The AI is asked to write numbers at their spoken scale (700M, $1.2B, 30%, 4K), with the narration's own digits; with the option off the prompt is exactly as before (N1) | Unit tests on the prompt; the off prompt hash is unchanged | |
| 2 | "700" on screen while the voice says "seven hundred million" becomes "700M" and the scene passes (N2) | Unit test | |
| 3 | "1.2" with "one point two billion dollars" or "$1.2 billion" becomes "$1.2B" and passes (N2, N3) | Unit tests | |
| 4 | "30" with "thirty percent" becomes "30%" (N2) | Unit test | |
| 5 | Nothing is rescaled when it is unclear: the number is also said bare, said at two scales, not said at all ("750"), has another currency sign, or is a scaled percentage (N4) | Unit tests: the scene is unchanged and checked as today | |
| 6 | Digits are never changed; the narration, quotes, news sentences, title phrases, dates and number fields are never touched (N5) | Unit tests | |
| 7 | A rescaled scene is logged and counted as a repair (N6) | Planner unit test with a fake AI answer | |
| 8 | With the option off nothing changes; plans without a scale problem give the same props with the option on (N7) | The existing pinned prop/prompt tests + a new on/off comparison; full test suite against the baseline (9 known failures) | |
| 9 | Real run: the same input planned on GitHub on this branch and on main — fallbacks and retries compared (counts, not scenes: every run asks the AI again) | Two diagram dry runs, `plan_only=1` | |
