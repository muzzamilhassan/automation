# QA — Script provider outage: wait and retry (fix A) + doc-day catch-up retry (fix B)

*Bug found 20 Dec 2026, owner approved both fixes the same day ("yes build both fixes and run money rulebook today").*

## The bug
On Sunday 20 Dec at 03:38 UTC, Money Rulebook's documentary script failed. The failing job was `4c93a0f5`, in
run 50576385491. Its log shows:
```
[ai-adapter] script-gen/groq: failed http_error HTTP 429
[ai-adapter] script-gen/gemini: failed http_error HTTP 503
[long] script brain exhausted (all_providers_failed)
```
- **Trigger.** Both providers refused within one second. Groq was rate-limited: the free tier is shared, and Investor's
  Compass was making large diagram calls on the same key at that minute. Gemini was unavailable.
- **Defect A.** `callScriptBrain` (`youtube-engine.mjs`) retried only malformed replies. A temporary outage ended the
  walk at once, with no wait. The diagram planners already wait and retry (`lib/diagram-plan.mjs` `outageWaitMs`).
- **Defect B.** The scheduler's catch-up (`lib/schedule-slot.mjs` `selectChannelsDueOrMissed`) skips a channel whose
  state says `clipLastPostDate = today`. The run had posted its Short before the documentary failed, so the day was
  never retried and **the 20 Dec documentary was lost**.
- **Same failure step before:** MR on 21 Nov; IC on 8 and 13 Dec (IC recovered through later runs).

## Requirements (EARS)
| ID | Requirement |
|---|---|
| A1 | WHEN every provider that was actually called fails with HTTP 408, 429 or 5xx, or a network error, the script brain SHALL wait 30 s and walk the chain again, then 90 s and again — at most 2 extra walks — with the same prompt. |
| A2 | Permanent failures (e.g. 400, 401, 402), timeouts, and mixed temporary + permanent failures SHALL NOT wait or re-walk (the old "outage economics"). |
| A3 | A recovery during a re-walk SHALL return the script normally (provider, parsed JSON). |
| B1 | WHEN the doc lane's generate-only script fails, channel-pipeline SHALL record `docFailedDate = today` and count `docFailures`. A success SHALL clear both. Recording errors SHALL never stop the run. |
| B2 | The catch-up SHALL re-select a channel with today's failure marker inside its usual 240-min catch-up window, even if today's Short already posted, until the 3rd failure of the day. |
| B3 | Without a marker, catch-up selection SHALL be exactly as before. |

## Checks
| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | A temporary outage waits 30 s then 90 s and re-walks at most twice, with the same prompt (A1) | `tests/generator-routing.test.mjs`: "a temporary outage (5xx …)" — waits `[30000, 90000]`, 6 calls, no escalation suffix | PASS |
| 2 | The 20 Dec case recovers after one wait (A1, A3) | Test "the 20 Dec case": 429 + 503, then Groq answers → ok, waits `[30000]`, 3 calls | PASS |
| 3 | Permanent and mixed failures do not wait (A2) | Tests "permanent failures (401/402)" and "one temporary + one permanent": waits `[]`, 2 calls | PASS |
| 4 | Only 408/429/5xx/network count; timeouts and skipped providers don't (A1, A2) | Test "transientOutage …" | PASS |
| 5 | Catch-up re-selects a failed doc day though the Short posted (B2) | `tests/schedule-slot.test.mjs` "doc retry: … re-selected" | PASS |
| 6 | Stops at the 3rd failure; yesterday ignored; window kept (B2) | Test "doc retry: stops after 3 failures …" | PASS |
| 7 | No marker = unchanged (B3) | Test "doc retry: without a failure marker …" + `tests/autopilot-discovery.test.mjs` unchanged | PASS |
| 8 | The pipeline records and clears the marker (B1) | `docOutcomeState` tests + the CRLF-safe wiring pin | PASS |
| 9 | No new failures in the full suite / CI | Local full suite vs main's known failures; CI after push | see commit message / CI |

The test "callScriptBrain: hard outage does NOT escalate" pinned the old behaviour on purpose (quota economics). It was
**rewritten, not deleted**, with this reason. Permanent failures keep that economy.
