# Free AI backups: Cloudflare Workers AI and OpenRouter (24 Dec 2026)

**Why:** 23 Dec every provider refused (Gemini 429 all day; Groq free = 10 RPM / 100 RPD / 8K TPM for gpt-oss-120b, ~2 planner calls a minute; Cerebras trial expired; Mistral free has no API use). Research: docs/research/2026-12-24-free-ai-backups.md. Owner approved (24 Dec) making the code ready so keys work the moment they are added.

## Requirements (EARS)
- **FB1** The baseline script-gen order SHALL try `cloudflare` (10,000 free neurons/day, 300 RPM) before `openrouter` (:free 20 RPM / 50 per day).
- **FB2** The `openrouter` catalog entry SHALL name free, JSON-capable models (`z-ai/glm-5.3:free`, then `google/gemma-4-31b-it:free`; verified on openrouter.ai/api/v1/models 24 Dec), so a key makes the lane usable (an empty list skipped it as `no_model`).
- **FB3** The AI workflows (channel-autopilot, diagram-dryrun, daily-sweeper, codeberry-video, hyperframes-create) SHALL pass secrets `OPENROUTER_API_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`; while a secret is absent the provider is skipped as `not_configured` (no request, no delay).
- **FB4** Production uses the saved workspace routes (provider_routes), which REPLACE the baseline: today groq (100) → gemini (200). Cloudflare (300) and OpenRouter (400) SHALL be added there as active workspace routes so real videos reach them.
- **FB5** Groq's catalog note SHALL carry the current published free limits.
