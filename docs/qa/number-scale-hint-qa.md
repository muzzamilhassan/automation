# QA — the editorial deck shows numbers at the scale they are spoken

*Spec: [2026-12-23-number-scale-hint.md](../superpowers/specs/2026-12-23-number-scale-hint.md).
Written before the code. Results are filled in as each row is checked.*

**What this is, in one line:** when the voice says "seven hundred million", the screen says "700M" — not "700" —
so the planner stops throwing that scene away and asking the AI again.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | The AI is asked to write numbers at their spoken scale (700M, $1.2B, 30%, 4K), with the narration's own digits; with the option off the prompt is exactly as before (N1) | Unit tests on the prompt; the off prompt hash is unchanged | PASS (23 Dec) — `tests/number-scale.test.mjs` N1: the sentence prompt has the rule (700M, $1.2B, 30%, never round); the off pin `2732884c…` unchanged; `tests/distinct-looks-t2.test.mjs` V6: off hash `de5a45ae…` unchanged, sentence hash re-pinned (`4a8b2b89…`) for the one added rule |
| 2 | "700" on screen while the voice says "seven hundred million" becomes "700M" and the scene passes (N2) | Unit test | PASS (23 Dec) — N2 and N5 tests: "700 weekly users" → "700M weekly users", the scene then has no problems (before: "shows 700") |
| 3 | "1.2" with "one point two billion dollars" or "$1.2 billion" becomes "$1.2B" and passes (N2, N3) | Unit tests | PASS (23 Dec) — N2: both → "$1.2B", "€3" + "three million euros" → "€3M"; N3: "$1.2B" passes for "one point two billion dollars" (rejected before), "$1.3B" still rejected |
| 4 | "30" with "thirty percent" becomes "30%" (N2) | Unit test | PASS (23 Dec) — N2: "30 of users" → "30% of users"; also "100" + "one hundred thousand" → "100K", "2" + "two trillion dollars" → "$2T" |
| 5 | Nothing is rescaled when it is unclear: the number is also said bare, said at two scales, not said at all ("750"), has another currency sign, or is a scaled percentage (N4) | Unit tests: the scene is unchanged and checked as today | PASS (23 Dec) — N4 test: also said bare, two scales, "750", already "700M"/"700 million"/"30%", "£" vs dollars, a year — all unchanged |
| 6 | Digits are never changed; the narration, quotes, news sentences, title phrases, dates and number fields are never touched (N5) | Unit tests | PASS (23 Dec) — N5 tests: `line`, a quote, a title phrase, a timeline date and bar `v` numbers untouched; the original scene object is not changed; headline + accent rescaled together |
| 7 | A rescaled scene is logged and counted as a repair (N6) | Planner unit test with a fake AI answer | PASS (23 Dec) — N6 test: 1 brain call (no retry), 0 fallbacks, log `chapter 1: S1 number scale 700 → 700M` and `1 scene(s) repaired (scale)` |
| 8 | With the option off nothing changes; plans without a scale problem give the same props with the option on (N7) | The existing pinned prop/prompt tests + a new on/off comparison; full test suite against the baseline (9 known failures) | PASS (23 Dec) — N7 tests (off: rejected + retried as today; a scene with no scale problem is returned as the same object). The 39 scenes of two real dry-run plans (props of 51327186074 and 51342608860): 0 rescaled. Full suite: 3767 tests, 13 failures = the 9 known (factory-api, factory-pipeline ×5, factory-plan, ffmpeg-resolve, storybook-flow) + 4 test files that cannot load here (`breadcrumbs`, `nav-ia`, `palette-rank`, `wave-c1`: `lucide-react` is not installed in this machine's node_modules — environment, not this change) |
| 9 | Real run: the same input planned on GitHub on this branch and on main — fallbacks and retries compared (counts, not scenes: every run asks the AI again) | Two diagram dry runs, `plan_only=1` | |
