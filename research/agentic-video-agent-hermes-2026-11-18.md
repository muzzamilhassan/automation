# Agentic "video agent" (Hermes) — can this repo become a self-improving video factory?

**Date:** 2026-11-18 · **Type:** READ-ONLY research (nothing built, nothing committed; planning-first applies)
**Question asked:** Instead of 20 static templates, could we build an autonomous, self-improving "video agent" — drinks from YouTube performance data day by day, gets better over time, makes "perfect and awesome" videos, runs on "the AI agent — Claude or other best thing", and is drivable from Google Antigravity prompts?

**Scope notes:** 16 channels / ~30-channel product target, solo operator, cloud-only rule (critical paths must run on GitHub Actions, never the laptop). "Hermes" naming collision flagged in §5.3. Today (2026-11-18) is also exactly one year after Antigravity's launch and the day its free tier drops the non-Google partner models.

---

## Verdict (one paragraph)

A self-improving video agent is **feasible and ~60% already exists in this repo** — the pipeline (CI master, template registry, script-brain chain, analytics snapshots, Drafts Inbox approvals) is the hard part and it is built; what is missing is the **learning loop**, and that is buildable with cheap, proven techniques: performance-labeled memory (Phase-3 pgvector brain), GEPA-style prompt evolution on the script brain, and bandit A/B (thumb-ab already exists). Full autonomy is **not** recommended and is not where the wins are: no public system proves "fully autonomous + perfect quality" (the dev.to 6-week agent-run channel got 30K views in 6 weeks — decent, not perfect), and creator-side RL from retention has no public proof at all. The right brain is **Claude Sonnet 5.5 ($2/$10 per MTok) with Haiku 5.5 for volume** — cheapest frontier agentic tier at daily scale — not an open-weight Hermes model. Antigravity **can** be the owner's cockpit: it officially supports custom MCP servers (stdio), scheduled tasks, subagents, and a Python SDK, and is not locked to Gemini models (Claude 5.5 on paid tiers; free tier goes Gemini-only today). Recommended posture: **agent as brain-inside-the-existing-CI-pipeline + Antigravity/Studio as cockpit; never the publishing engine** (same verdict as the 2026-09-30 Hermes-agent audit).

---

## 1. Feasibility — what is proven vs speculative

### Proven today (with receipts)

| Capability | Evidence | Status |
|---|---|---|
| Self-improving agents (code domain) | Darwin Gödel Machine (Sakana, May 2025) — agent rewrites its own code, improves on SWE-bench via archive-based evolution (arXiv 2505.22954, ~590 citations) | Proven in code; not yet proven in creative domains |
| Evolutionary program improvement | AlphaEvolve (DeepMind, May 14 2025) — LLM pipeline evolving code against automated evaluators; beat Strassen's 49-multiplication record with 48; private preview on Cloud Dec 2025 | Proven where an automated evaluator exists |
| Prompt/program evolution from feedback | GEPA (arXiv 2507.19457) — reflective prompt evolution beats RL (GRPO) by ~6-20% with **35x fewer rollouts**; ICLR-2026-followup: +14% vs MIPROv2's +7%; in production at Decagon (Mar 2026) | Proven and cheap — the single most relevant technique here |
| End-to-end automated faceless channels | dev.to 6-week experiment (Feb 2026): 52 videos, 30K+ views, 4-5% like rate, fully agent-run | Proven as "works, mediocre floor"; retention-optimizing loop is the differentiator |
| This repo's own pipeline | 16 channels × 3 Shorts/day on CI, template registry in Neon, 5-layer script-brain chain, nightly analytics snapshots, Drafts Inbox approvals | The factory exists; the *learning* doesn't |

### Speculative / not proven (be honest with the owner)

- **"Perfect and awesome" via full autonomy** — no public evidence. Every working automated channel still needs a human quality gate; this repo's own Drafts Inbox + `review_required` finance gate is the right pattern and should stay.
- **RL where reward = viewer retention** — no public evidence anyone does creator-side RL from retention/CTR (searched; closest is YouTube's own recommender RL and ad-placement RL). Delayed (days), sparse, confounded rewards; tiny data (hundreds of videos/channel, not millions). Mark: NOT PRACTICAL.
- **One agent that generalizes across all 6 video types** — partially speculative; see §3.

---

## 2. Architecture — reference design mapped onto this repo

The agent is best built as a **loop layered on the existing pipeline**, not a replacement for it.

```
┌─────────────────────────────────────────────────────────────────────┐
│ 1 PERCEPTION (EXISTS)   analytics-nightly.yml → YouTube Analytics   │
│                         API snapshots (D-1..D-4 + 90-day rollup)    │
│                         into Neon; Studio leaderboard reads them    │
│                         with zero live YouTube calls.               │
│ 2 MEMORY (PLANNED/50%)  Phase-3 brain: Neon pgvector script_memory  │
│                         (chunk_text at publish time) + /context.    │
│                         ADD: performance labels (retention bucket,  │
│                         CTR band) joined onto each chunk row.       │
│ 3 DECISION (PARTIAL)    today: template registry + schedule-state.  │
│                         ADD: chooser that reads win-rate priors     │
│                         (topic × template × hook) and proposes the  │
│                         day's plan → Drafts Inbox for approval.     │
│ 4 GENERATION (EXISTS)   script brain 5-layer chain (Gemini          │
│                         flash-lite → Groq → Cerebras → Mistral →    │
│                         HF) → Kokoro TTS → music engine → Remotion  │
│                         render in CI → thumb pipeline → upload →    │
│                         archive to GitHub Releases.                 │
│ 5 EVALUATION (EXISTS)   snapshots + thumb-ab.yml A/B + verify-run   │
│                         publication proof + sweeper heal.           │
│ 6 LEARNING (MISSING)    weekly job: label memories by outcome →     │
│                         GEPA-style evolution of script-brain        │
│                         prompts & template weights against          │
│                         winners/losers → human-approved prompt      │
│                         bumps via Drafts Inbox → next week.         │
└─────────────────────────────────────────────────────────────────────┘
```

Design constraints carried from repo decisions: **CI stays the production master** (channel-autopilot triggers untouched); **fail-open when the brain is down** except finance-gated fail-closed; **human approval at creative boundaries** (Drafts Inbox); **cloud-only** — no laptop dependency, which also rules out local-agent-as-infrastructure (the conclusion of `research/hermes-agent-fit-audit-2026-09-30.md`).

Component services that exist for each stage: perception = YouTube Analytics API (in repo); memory = Neon pgvector (already provisioned) + local fastembed (Phase-3 plan); decision = any frontier LLM with tool use; generation = existing chain (+ optional Gemini Omni video, §3); evaluation = Analytics API + A/B workflow (exists); learning = DSPy/GEPA (open-source, pip-installable).

---

## 3. Video types — one agent, type-specific skills

**Finding: the agent does NOT need generative video for 4 of the 6 types.** This repo's engine (Remotion; themes ≈ 20 tokens, style packs ≈ 150-300 lines, structures = template JSON rows — verified in `explainer/remotion/` and `research/video-style-catalog-2026-11-09.md`) already produces deterministic, brand-consistent video at $0 marginal render cost on Actions. Generative video is only required for cartoon/animation and documentary b-roll.

| Type | How an agent makes it | Tech that exists (2026 facts, dated) | Marginal cost |
|---|---|---|---|
| Faceless doc/explainer | Programmatic Remotion render; agent writes script + picks theme/layout | Repo engine (built). Generative alt: Gemini Omni 1.2 Flash ~$0.07/s 720p (official aistudio pricing, Nov 2026) | ~$0 (programmatic) |
| Data-viz / money-flow | Best fit: deterministic diagram templates (motion-storytelling lane, pushed 6efe37b) | Repo engine | ~$0 |
| Shorts/clips | Template + Kokoro TTS; agent picks hook/layout; clips lane approved (#96-101) | Repo engine | ~$0 |
| Listicles | Structure is template DATA (8 layouts rotate); agent varies beats | Repo engine | ~$0 |
| Cartoon/animated | NEEDS generative video — this is the Paper-Billions hole (lane removed 2026-11-11 awaiting paid AI) | Gemini Omni 1.2 Flash ~$0.07/s 720p, $0.104/s 1080p (Gemini API; Veo 3.1 preview shut down on the API 2026-10-22, named replacement = Omni, "no one-to-one replacement" per Google deprecation notes). Sora 2 API **retired 2026-09-24** — consumer-only now. Kling 3.0 from ~$0.0756/s, Kling 4 $0.1256/s via Runway (Nov 2026). Runway Gen-4.5 ~29 credits/s ≈ $0.29/s (official Runway docs) | 60s 720p cartoon ≈ **$4-5/video**; fine as a pilot on MR, unaffordable at 16×3/day (~$200+/day) |
| Live-loop streams | Agent curates loop playlists; streaming itself is the proven €12/mo Hetzner lane (2026-11-10 research, GO, pilot pending) | Existing lane | ~$0 |

**Type-specific skills or one generalist?** Realistic answer: **one brain, type-specific skill packs** — exactly what the repo already converged on (themes/style packs/template JSON). The agent's job is choosing and parameterizing skills from performance priors, plus occasionally proposing a *new* skill (a new theme = ~15 lines; a style pack = a supervised task for the coding agent, owner-approved). Generalizing end-to-end pixel generation (one model does all types) is not what current tech offers: video models emit short clips (8-15s) with no brand persistence, while programmatic rendering owns everything deterministic.

Pricing caveat: per-second video numbers are from the official Gemini/OpenAI/Runway pages where available (aistudio pricing page; developers.openai.com; docs.dev.runwayml.com) plus dated third-party trackers for Kling variants — Kling figures vary by source, treat as ±20%.

---

## 4. "Training"/improvement — the five mechanisms, honestly

### (a) Fine-tuning / LoRA on own performance data — **DEFER**
- Needs: clean (script features → outcome) pairs. Repo will have ~16 channels × months = a few hundred–low thousands of rated videos; per-pattern samples stay small. Practitioner consensus 2025-2026: LoRA works from tens to thousands of quality examples and costs $ to low-hundreds on cloud GPUs — cheap, but **noise >> signal at this volume**, and every frontier-provider brain (Claude, Gemini) is not publicly fine-tunable anyway; you'd have to switch brains to open weights to fine-tune, losing agentic quality.
- When it becomes worth it: (i) ~5-10K+ rated videos with stable labels; (ii) narrow deterministic sub-tasks (title-quality classifier, dedupe thresholds) rather than creative generation. Not now.

### (b) RAG / episodic memory — **BUILD (it's already planned)**
Phase-3 pgvector brain (`docs/superpowers/plans/2026-10-29-phase3-rag-brain.md`) is the enabling substrate. The one addition that turns it into "learning": persist outcome labels (retention bucket, CTR band, likes) alongside `chunk_text`, and let `/context` retrieve *what worked on this brand/topic before* at prompt-assembly time. Cost ≈ $0 (Neon + local fastembed already chosen). This is the highest-certainty, lowest-cost win on this list.

### (c) Prompt/program evolution via optimizers — **BUILD (the actual crux)**
- **GEPA** (reflective prompt evolution): beats RL with 35x fewer rollouts; +14% aggregate over MIPROv2; in production at Decagon. Metric = `Prediction(score, feedback)` — mappable to retention buckets from analytics snapshots. Practical shape: weekly `workflow_dispatch` job → DSPy/GEPA run over last N rated scripts → propose improved script-brain prompt + template weight deltas → **Drafts Inbox approval** → live. Estimated LLM cost per run: trivial ($ a few) with Sonnet 5.5 or even the existing free chain for the reflection rolls.
- **Reflexion** (arXiv 2303.11366) and **Voyager skill libraries** (arXiv 2305.16291) are the design patterns behind "agent writes its own skills": in repo terms, failed templates get a written post-mortem attached to the template row; the chooser reads it.
- **AlphaEvolve/DGM-style evolution**: proven where an automated evaluator exists. A *mini* version — evolve theme/layout weights and hook patterns against the leaderboard, human-approved — is feasible. Full self-rewriting agents remain research-grade (DGM improved SWE-bench; nobody has shown it on creative quality).

### (d) RL from viewer feedback — **DO NOT BUILD**
No public evidence of creator-side RL with retention as reward (searched 2026-11-18; closest: YouTube's own recommender RL, ad-placement RL, video-summarization RL). Obstacles: reward delay of days, confounds (packaging vs content), hundreds of episodes not millions. The practical 90% substitute is bandit-style A/B — **thumb-ab.yml already is one**; extend the same pattern to titles/hooks before ever touching RL.

### (e) Context engineering / eval-driven iteration — **THE BACKBONE**
Weekly review loop: leaderboard → post-mortems on losers → variation-gate thresholds updated → prompt deltas. Cheap, safe, human-in-loop, and it compounds. This is what "drinks from data day by day" actually looks like for a solo operator.

**Recommendation for ~30 channels, solo:** (b) + (c) + (e) now, extend (e)'s bandits to titles, defer (a), never (d). Expected cost: ≈ $0 infrastructure + a few dollars of LLM per week.

---

## 5. Model choice — the agent's brain

### 5.1 Frontier options (all figures per 1M tokens, as of 2026-11-18, from official pricing pages)

| Model | Price in/out | Context | Notes for this use |
|---|---|---|---|
| **Claude Opus 5.5** | $4 / $20 | 1M | Current flagship "for long-running agentic coding and knowledge work"; adaptive thinking |
| **Claude Sonnet 5.5** | $2 / $10 | 1M | **Recommended brain**: best speed/intelligence mix; batch 50% off; cache reads 5% |
| **Claude Haiku 5.5** | from $0.10 / $0.50 | 1M | High-volume routing/classification — cheap workhorse for script-gen at scale |
| Claude Opus 4.6 (Feb 2026) | $5 / $25 | 1M | Top Terminal-Bench 2.0 + MCP Atlas 62.7% (industry-leading MCP/tool use) |
| **Gemini 4 Carbon / Argon** | $2 / $10 → **$4 / $20 from Dec 1 2026** | — | Native multimodal; Omni video in-family |
| Gemini 4 Hydrogen | $1.50 / $7.50 | — | Mid tier |
| Gemini 3.8 Flash | $0.75 / $3.75 → $1.50 / $7.50 from Jan 1 2027 | — | Cheap tier; already the repo script-chain's head |
| **GPT-5.2** | $1.75 / $14 (cached $0.175; batch/flex −50%) | — | Strong but out-priced by Sonnet 5.5 on output |
| DeepSeek V3.2 (API) | ~$0.26 / $0.38 | — | Cheapest flagship-tier (aggregator figures — secondary source) |

### 5.2 Open-weight options

- **Nous Research Hermes 4** (Aug 2025): open-weight 14B/70B/405B on Llama 3.1 bases, hybrid reasoning (toggleable CoT), technical report by Teknium et al.; 405B API ≈ $1/$3. Honest assessment: **not the brain for this** — released Aug 2025, so it trails today's frontier on agentic tool use and long-context reliability; its strengths (steerability, open weights, fine-tunability) only matter if we pursue §4(a), which is deferred. Per-size base-model/licensing details UNVERIFIED (Llama 3.1 Community License inheritance assumed — check HF cards before any use).
- **DeepSeek / Qwen**: fine for bulk cheap generation; the repo's existing free chain already covers this niche with less ops burden.

### 5.3 The "Hermes" naming collision (flag for the owner)

There are **three different Hermeses**: (1) Nous Research's **Hermes 4 models** (open weights, above); (2) Nous Research's **Hermes Agent** — the open-source local agent (v0.23.2 stable, Nov 16 2026; skills, cron, persistent memory, model-agnostic — this repo ran it on glm-5.3 via Z.ai; already audited in `research/hermes-agent-fit-audit-2026-09-30.md` with the verdict "optional local two-way assistant, NEVER infrastructure"); (3) the owner's working name for this video agent. Recommendation: keep the repo's agent name but know that "Hermes brain = Hermes 4" is a category error — the Hermes *agent* is a runtime (can host any brain, including Claude), the Hermes *model* is not competitive as the brain.

### 5.4 Verdict

**Brain = Claude Sonnet 5.5** for the decision/learning loop and creative drafting (agentic quality per dollar at daily-usage scale; batch+cache push effective cost down further), **Haiku 5.5** for high-volume scoring/classification, existing free chain stays for bulk script generation. Licensing: commercial API use is straightforward; no open-weight licensing entanglements. If Antigravity is the cockpit (§6), Claude 5.5 models are selectable there on paid tiers — the cockpit and the brain can be the same family.

---

## 6. Google Antigravity — what it is on 2026-11-18 and the realistic integration

### What it is (verified from official docs/pricing today)

- **Agentic development platform** (agent-first, not chat-first), one year old today (launched Nov 18, 2025 with Gemini 3; "Antigravity 2.0" at I/O 2026 moved the Agent Manager into a standalone desktop app running teams of subagents).
- **Surfaces:** desktop App; CLI (`agy`, incl. `agy -p "prompt"` non-interactive); IDE extensions (VS Code, JetBrains, +8 more); **Python SDK** (`pip install google-antigravity`, "build custom Python agents & hooks", `agent.chat()`, declarative policies).
- **Agent capabilities:** projects (scoped repos + permissions), **artifacts** (plans/diffs/screenshots for review), browser subagent (`/browser`), **scheduled tasks** (`/schedule` — one-time or recurring cron), **custom subagents** (markdown-defined, `.agents/agents/*.md`, with per-subagent model tiers `inherit|flash|pro`), skills & rules, execution modes (auto/plan/default/accept-edits).
- **Models by tier (pricing page, fetched 2026-11-18):**
  - Free ($0): Gemini 3.8 Flash + Claude Sonnet 4.6/Opus 4.6 (thinking) + GPT-OSS-120b — **but the partner models are "removed on November 18, 2026" (today); free becomes Gemini-only after today.** Weekly-refreshed quota.
  - Google AI Pro: adds Gemini 4 Argon/Hydrogen + **Claude Sonnet 5.5 & Opus 5.5 (thinking)**; 5-hour quota refresh; `/boost`; multi-agent teamwork; Remote Control.
  - Google AI Ultra: adds Gemini 4 Carbon + Orchestrator; highest quotas. (Pro/Ultra dollar prices not shown on the page — UNVERIFIED.)
  - Business via Google Cloud: Gemini Enterprise Standard/Plus from $30/seat/mo; Claude 5.5 pay-as-you-go via Cloud Billing (Cloud blog, Oct 21 2026).
- **MCP: officially supported** (antigravity.google/docs/mcp): local stdio servers (`command`/`args`/`env`) and remote Streamable HTTP; per-workspace config at `<workspace>/.agents/mcp_config.json`; lazy-loaded tool schemas; permission policies like `mcp(server/*)`; OAuth/ADC auth; MCP Store lists 77 servers. Not Gemini-locked — Anthropic partner models selectable in-model-picker on paid tiers (Cloud blog Oct 21, 2026 even documents cross-model "LLM-as-a-judge" verification patterns).

### Can it drive THIS repo's pipelines? Yes — three mechanisms

1. **Custom MCP server** (best): a small stdio server wrapping `gh` (workflow dispatch, run status, logs) + Neon reads. Owner prompts Antigravity: "run MR's autopilot with force_doc and tell me the render artifact" → MCP tool → `gh workflow_dispatch` → ntfy proof. Config lands in `.agents/mcp_config.json` in this workspace.
2. **Scheduled tasks**: `/schedule` cron → prompt → MCP tool → nightly digest command center inside Antigravity (duplicates ntfy digests — optional).
3. **Python SDK**: script the cockpit (e.g., weekly review agent that reads snapshots and opens Drafts Inbox proposals).

### Honest limitations

- Consumer surfaces are **laptop-local** — same rule as the Hermes-agent audit: cockpit yes, 24/7 infrastructure no. CI stays the production master.
- Whether MCP tools are exposed to scheduled tasks/subagents is **not documented** on the MCP page (UNVERIFIED — needs a live test).
- Free-tier quota is weekly and unpublished; the free tier went Gemini-only **today**, so Claude-in-cockpit requires a paid Google AI plan.
- Knowledge-base feature (from launch coverage) was not on the current getting-started page — treat as partially verified.

**Integration verdict:** Antigravity is a legitimate owner cockpit that triggers this repo's existing dispatch/MCP/CLI paths; it does not replace Studio (which already owns analytics/approvals UI in production) — it adds natural-language command-and-control on top.

---

## Recommended path for this repo (research-only; NOTHING is built without owner approval — planning-first workflow applies, and per the money-rulebook directive, everything pilots on MR first)

| Phase | What | Cost | When worth it |
|---|---|---|---|
| **0. Label the memory** (enabler) | Owner go → spec: join `analytics_snapshots` outcomes onto Phase-3 `script_memory` rows (retention bucket, CTR band); weekly win-rate job already half-exists in Studio panels | ~$0, days | Now — everything else depends on it |
| **1. Learning loop v1** | Weekly CI job: label losers/winners → post-mortems attached to template rows → GEPA run over script-brain prompts → proposals land in **Drafts Inbox** (human approval, existing pattern) | ~$0 infra + <$5/wk LLM | After Phase 0 has ~2-4 weeks of labels |
| **2. Decision agent (semi-auto)** | Chooser proposes topic × template × hook per MR slot from priors → owner approves batch in Drafts Inbox → dispatch. Extend thumb-ab bandit to titles/hooks. Full autonomy only per-lane, fail-closed `review_required`, only after weeks of clean proposals | LLM cents/day | Phase 1 proven |
| **3. Antigravity cockpit** | Build the `gh`+Neon MCP stdio server; test whether MCP tools work inside `/schedule`; decide free (Gemini-only) vs Google AI Pro (Claude 5.5) | $0 or ~$20/mo (Pro, price UNVERIFIED) | Anytime after Phase 1; independent track |
| **4. Generative-video pilot (optional, $$)** | Cartoon/b-roll lane on MR only using Gemini Omni 1.2 Flash 720p (~$0.07/s; 60s ≈ $4-5/video); decides whether Paper-Billions restarts | Pilot ~$20-40 | Only on explicit owner go |
| **Defer** | LoRA fine-tuning (revisit at ~5-10K rated videos); RL from retention (never, barring new public evidence); Sora (API dead); full autonomy | — | — |

Total new monthly cost if Phases 0-3 are built: **≈ $0-25/mo** on top of existing stack (Neon/Vercel/Actions already paid).

## Risks / gaps

- **Quality ceiling**: templates+agent improve floor and consistency; "perfect and awesome" remains a human-judgment gap the Drafts Inbox gate covers.
- **Reward validity**: retention buckets as optimization target can be gamed by the optimizer (clickbait drift) — keep the semantic variation gate and finance fail-closed gate as guardrails.
- **Provider churn**: Veo 3.1 shut down on Gemini API Oct 22 2026; Sora API dead Sept 24 2026; Antigravity free-tier model list changed *today*. Any generative-video lane must be provider-agnostic (adapter pattern like the script-brain chain).
- **Quota/OAuth**: cockpit reads via MCP hit the same YouTube quota walls already mapped in the 2026-10-24 platform research; Analytics snapshots path (nightly, cached in Neon) is the safe pattern to reuse.

## What we don't know / open questions

1. Antigravity Google AI Pro/Ultra consumer prices (not on the pricing page) and exact free-tier weekly quota — UNVERIFIED.
2. Whether Antigravity MCP tools are usable from scheduled tasks and subagents — docs silent; live test needed.
3. Gemini Omni clip-length limits / multi-shot narrative support (not verified) — matters only for Phase 4.
4. Whether GEPA on retention-bucket metrics actually beats the current static prompts — needs an A/B eval on MR before any rollout.
5. DeepSeek V3.2 pricing came from aggregators (secondary) — verify on deepseek.com if it ever becomes load-bearing.
6. Hermes 4 per-size base models and license inheritance — verify HF model cards before any use.
7. Whether Vertex AI still serves Veo 3.1 outside the Gemini API — unverified; irrelevant unless Phase 4 goes ahead.

## Sources (what each supported)

1. https://sakana.ai/dgm — Darwin Gödel Machine: self-improving coding agent proven in code domain (Q1).
2. https://arxiv.org/abs/2505.22954 — DGM paper, open-ended evolution of self-improving agents (Q1).
3. https://deepmind.google/blog/alphaevolve-a-gemini-powered-coding-agent-for-designing-advanced-algorithms — AlphaEvolve results, evaluator-driven evolution (Q1, Q4c).
4. https://arxiv.org/abs/2507.19457 — GEPA: beats GRPO with 35x fewer rollouts (Q4c).
5. https://dspy.ai/current/api/optimizers/GEPA/overview — GEPA metric shape `Prediction(score, feedback)` (Q4c).
6. https://decagon.ai/blog/optimizing-gepa-for-production — GEPA in production (Mar 2026) (Q4c).
7. https://arxiv.org/abs/2303.11366 — Reflexion (Q4c design pattern).
8. https://arxiv.org/abs/2305.16291 — Voyager skill libraries (Q4c design pattern).
9. https://dev.to/wcamon/i-let-ai-agents-run-my-youtube-channel-for-6-weeks-heres-what-actually-happened-21b1 — 6-week agent-run channel experiment; landscape color only (Q1).
10. https://aistudio.google.com/docs/pricing — official Gemini API pricing: Gemini 4 Carbon/Argon/Hydrogen/3.8 Flash token prices; Gemini Omni 1.2 Flash video ≈ $0.07/s 720p, $0.104/s 1080p, $0.023/s 360p, $0.209/s 4K (Q3, Q5).
11. https://aistudio.google.com/docs/changelog — Gemini API release notes; Veo 3.1 preview shutdown 2026-10-22, Omni named replacement (Q3).
12. https://developers.openai.com/api/docs/pricing — official: GPT-5.2 $1.75/$14, cached $0.175, batch/flex −50%, pro $21/$168 (Q5).
13. https://platform.claude.com/docs/en/models/overview — official Claude lineup: Opus 5.5 $4/$20, Sonnet 5.5 $2/$10, Haiku 5.5 $0.10/$0.50, Fable 5.2 $8/$40; 1M context; batch 50%; cache 5-10% (Q5).
14. https://www.anthropic.com/news/claude-opus-4-6 — Opus 4.6 announcement Feb 5 2026: $5/$25, Terminal-Bench 2.0 top, MCP Atlas 62.7% (Q5).
15. https://antigravity.google/pricing — official tiers: Free $0 (model list + partner-model removal Nov 18 2026), Pro/Ultra contents, Gemini Enterprise from $30/seat, scheduled tasks/subagents/browser/CLI/SDK per tier (Q6).
16. https://antigravity.google/docs/mcp — official MCP support: stdio + Streamable HTTP, `.agents/mcp_config.json`, lazy loading, permissions, 77-server store (Q6).
17. https://antigravity.google/docs/getting-started — official surfaces, artifacts, `/browser`, `/schedule`, subagents, Python SDK (Q6).
18. https://cloud.google.com/blog/products/ai-machine-learning/claude-opus-55-and-claude-sonnet-55-available-in-antigravity — Oct 21 2026: Claude 5.5 in Antigravity (paid/enterprise tiers), cross-model judge patterns, subagent model tiers (Q5, Q6).
19. https://docs.dev.runwayml.com/guides/pricing — official Runway API: $0.01/credit, Gen-4.5 29 credits/s, Kling 4 via Runway $0.1256/s (Nov 2026) (Q3).
20. https://ltx.io/blog/video-generation-api-pricing — third-party per-second comparison (Kling 3.0 from ~$0.0756/s; Veo 3.1 tiers) — landscape only, ±20% (Q3).
21. https://www.8frame.co/blog/sora-2-api-shutdown-alternatives-2026 — Sora 2 API retired Sept 24 2026 (corroborated by multiple 2026 retrospectives) (Q3).
22. https://www.remotion.dev/license — official: free for individuals/companies ≤3 people; Automators $0.01/render + $100/mo min beyond (Q3).
23. https://huggingface.co/NousResearch/Hermes-4-70B + Hermes 4 Technical Report (arXiv) — Hermes 4: open-weight 14B/70B/405B, Llama 3.1 bases, hybrid reasoning, Aug 2025 (Q5).
24. https://github.com/NousResearch/hermes-agent/releases — Hermes Agent v0.23.2 stable (Nov 16 2026), skills/cron/memory (Q5.3).
25. https://costgoat.com/pricing/deepseek-api + openrouter.ai/openai/gpt-5.2 — DeepSeek V3.2 ~$0.26/$0.38 and GPT-5.2 corroboration — secondary (Q5).
26. Repo files (grounding): `PLAN.md`, `.github/workflows/analytics-nightly.yml`, `docs/superpowers/plans/2026-10-29-phase3-rag-brain.md`, `research/hermes-agent-fit-audit-2026-09-30.md`, `research/video-style-catalog-2026-11-09.md`, `explainer/remotion/` themes/style packs.
