# Investor's Compass panel controls — rewrite mode + topic words (spec, EARS)

*QA: [ic-panel-controls-qa.md](../../qa/ic-panel-controls-qa.md). Follows:
[2026-12-23-plain-english-l3.md](2026-12-23-plain-english-l3.md) (K1: the `plainEnglishRewrite` kit key, no UI yet) and
[seed-topic-fit-qa.md](../../qa/seed-topic-fit-qa.md) (the topic check rejected IC's gold-price and "AI Bubble" videos).*

## The gap

1. `plainEnglishRewrite` ('off' | 'shadow' | 'on') shipped on 23 Dec as a kit key with no panel control.
2. The topic check (`lib/topic-fit.mjs` `topicFit`) reads the merged brand's `niche`, `niches`, `tags` and
   `keyword`. Two of those have a panel UI already — the Add Channel wizard in edit mode ("Content pillars" =
   `kit.niches`, "SEO tags" = `kit.tags`) — but neither fits the job:
   - `niches` are the trend-research queries and the Shorts sub-niche rotation: adding "trader" there changes
     what the channel researches, not only what it accepts.
   - `tags` are the YouTube upload tags and the wizard caps them at 15 (IC has 12), so four words do not fit; the
     words would also be uploaded as video tags.
   - Multi-word kit entries are split into single words, so "AI bubble" would make every "AI …" title fit.

   So the owner gets a dedicated kit key, `topicWords`, that ONLY widens the topic check.

## Words used

- **Audience drawer:** `studio/components/AudiencePanel.js` (Manage → Audience), saved with the one-key kit save
  (`{ slug, kit: { <KIT_ONLY_KEYS> } }` → `setChannelKitFields`).
- **Topic words:** `kit.topicWords`, a list of words or short phrases that also count as "on topic".

## Requirements

| ID | Requirement |
|---|---|
| P1 | WHILE "Write in plain English (B1)" is ticked, THE AUDIENCE DRAWER SHALL show a select "Rewrite hard sentences" with Off / Shadow (store only) / On, starting at the saved `kit.plainEnglishRewrite` (absent, null or unknown = Off). WHILE it is not ticked, the select SHALL be hidden. |
| P2 | WHEN the owner saves with plain English ticked and a different rewrite choice, THE DRAWER SHALL send `plainEnglishRewrite` in the same one-key kit save. WHEN the choice is unchanged or plain English is not ticked, the save SHALL NOT send `plainEnglishRewrite`. |
| T1 | THE KIT VALIDATOR SHALL accept `topicWords` as a list of text items, each tidied (spaces collapsed, trimmed), one line, 2–40 characters, at most 4 words; at most 20 items; no repeats ignoring case. An empty list or null clears it. Anything else SHALL be refused with a sentence naming `topicWords`. |
| T2 | `topicWords` SHALL be a one-key kit save key (`KIT_ONLY_KEYS`), so the Audience drawer saves it through `setChannelKitFields`. |
| T3 | THE AUDIENCE DRAWER SHALL show a "Topic words" box (one per line; commas also split) set from `kit.topicWords`. WHEN its tidied list differs from the saved one, the save SHALL send `topicWords` (null when emptied); otherwise it SHALL NOT send it. An invalid list SHALL show the validator's sentence and block Save. |
| T4 | `registryToKit` SHALL carry `topicWords` when it is a non-empty list; otherwise the key SHALL be absent. `mergeBrand` keeps it. |
| T5 | `topicFit` SHALL count a one-word topic word as a niche word (the existing word-form rule applies: "trader" matches "trade") and a multi-word topic word ONLY as the complete phrase ("AI bubble" never makes "AI" alone count). Stop words are ignored. The off-niche markers still reject first. With no `topicWords` every result SHALL be exactly as before. |
| T6 | Offline: with IC's kit (yt-mcp/studio-channels.json) plus topic words "gold", "AI bubble", "trading", "trader", `topicFit` SHALL accept "Gold hits record high as investors flee stocks", "Is the AI bubble about to burst?" and "One losing trade doesn't invalidate a tested strategy", and SHALL still reject "GTA 6 trailer breakdown". Without the words the AI-bubble and trade titles are rejected (the words are what changes it). |
| E1 | An e2e spec (`e2e/tests/ic-panel-controls.spec.mjs`) SHALL set IC's rewrite mode to Shadow and add the topic words through the drawer, then reload the page and check the drawer and the panel API show the saved state. It SHALL only save with `IC_PANEL_CONFIRM=1` (otherwise rehearse: type, check, Undo), run headed with video, and rely on the one-attempt sign-in (`e2e/auth.setup.mjs`, `retries: 0`). It is NOT run as part of this change. |
| X1 | Nothing in this change sets any channel's setting: no repo-file, database or variable change; no deploy. |
