# Switch AI providers off without deleting their keys (24 Dec 2026)

**Why:** on 23 Dec Cerebras and Mistral answered every script call with HTTP 402 (payment required) — 74 times in one dry run — so they only add calls and log noise during an outage. The owner approved removing them from the backup list (24 Dec). Their keys stay (GitHub secrets / panel vault) in case credit is added later, so the switch is a setting, not a deletion.

## Requirements (EARS)

- **AD1** WHERE the env `AI_DISABLED_PROVIDERS` lists a provider id (comma list, case and spaces ignored), `routeAndCall` SHALL skip that provider with `error_class: 'disabled'` and make no request to it, whatever keys the env or the vault holds; the next provider in the chain is tried as usual.
- **AD2** WHILE `AI_DISABLED_PROVIDERS` is unset or empty, the chain SHALL be exactly as before.
- **AD3** IF every routed provider is switched off, THEN `routeAndCall` SHALL return a normal failure (`ok: false`), never throw.
- **AD4** The workflows that call AI (channel-autopilot, diagram-dryrun, daily-sweeper, codeberry-video, hyperframes-create) SHALL pass the repo variable `vars.AI_DISABLED_PROVIDERS`. The Shorts clip ranking chain (longvideo/shorts-clips.mjs, its own gemini → groq → cerebras chain) SHALL also skip cerebras when it is listed.
- **AD5** The live setting is the repo variable `AI_DISABLED_PROVIDERS = cerebras,mistral`. Deleting the variable switches them back on; no code change.

Not covered: hyperframes/render-codeberry.mjs keeps its own legacy provider list (not used by the channels).
- **AD6** (test runs only) WHERE `AI_ONLY_PROVIDERS` lists providers, every other provider SHALL be skipped (`not_selected`, no request). The diagram dry run passes it from its `ai_only` input, so a backup (e.g. cloudflare) can be proven on a real plan; production never sets it.
- **AD7** (25 Dec 2026) WHEN Gemini or an OpenAI-compatible provider (Groq, Cloudflare, OpenRouter…) refuses a text call, the attempt detail and the log line SHALL be `HTTP <status> — <the provider's own code and message>`, one line of at most about 200 characters, with secrets, account ids, links and emails removed. IF the body cannot be read within 3 s or has no message, THEN the detail SHALL be `HTTP <status>` alone. The detail SHALL always start with `HTTP <status>`, so the outage waits keep working. Cloudflare: 3036 = daily free allowance used up (resets 00:00 UTC), 3040 = out of capacity for now. Seen live 25 Dec: code 4006 = daily free allowance used up (not on Cloudflare's errors page).
