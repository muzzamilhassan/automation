# Handoff — Script Intelligence: reviewer, styles, research, packaging, analytics (2026-12-19)

Everything a fresh agent needs to carry on without re-deriving anything. All the work is on `main`
(last commit `0646e0f0`). Nothing is uncommitted. Read §7 (next steps) and §8 (gotchas) before you
touch anything.

---

## 0. TL;DR

Script writing used to be one prompt and one model call. It now goes through these steps, and every
assignable template has all of them **on**:

1. **Style.** The writer gets a style block built from the template (`script_style`) plus the
   channel's audience line (channel kit). When `allow_imagine` is false, the "Imagine…" opener is
   replaced by "open on a moment from the facts".
2. **Research.** Before writing, an evidence brief is built from real YouTube data: the questions
   are viewers' comments copied word for word, with no numbers the model made up.
3. **Review.** A rubric critic scores the script (accuracy, hook, human tone and more). Weak
   sections get one rewrite with no new claims. If the script is still under the bar, it is held
   (enforce mode, owner's **low** bar).
4. **Packaging.** Typed title variants, a description and tags, each checked against the source
   text: no invented numbers, no advice, keywords must have a source. The checked title replaces
   the original.
5. **Clips.** Shorts clip titles come from the segment's own words and must pass the same checks
   (enforce: a clip with no clean title is dropped). Clip descriptions and tags are built from the
   documentary's checked packaging.
6. **Analytics.** The nightly job stores per-video metrics for all 5 channels, yt-bot included.
   Every Sunday (PKT) a weekly report goes to the phone and to Actions artifacts. It is never
   committed.

Several parts are **not yet proven on a real uploaded video**: the description/tags upload, clip
SEO, dropped clips and the held-script path. §7 has the checklist.

---

## 1. What exists now

### 1.1 Modules (all ESM, all on main)

| Area | File | What it does |
|---|---|---|
| Lint | `lib/script-lint.mjs` | Deterministic checks (banned phrases, sentence length, fact markers) |
| Critic | `lib/script-critic.mjs` | Rubric scoring (`DIMENSIONS`, `WEIGHTS`), `decide()`; honours `lint_blocks_hold` |
| Refine | `lib/script-refine.mjs` | Rewrites weak sections only; `noNewClaims` guard; `splice` |
| Orchestration | `lib/script-pipeline.mjs` | `reviewAndRefine`, `docToSections`, `applySections`, `qualityRecord` |
| Styles | `lib/script-styles.mjs` | `PRESETS`, `resolveStyle`, `resolveQuality` (defaults all **off**), `styleBlock`, `applyDocStyle` |
| Schema | `studio/lib/script-style-schema.mjs` | Validates `script_style` + `quality` blocks in the registry |
| Packaging | `lib/packaging.mjs` | `validatePackaging`, `checkTitleAgainst(text,type,sourceText)` |
| Doc SEO | `lib/doc-packaging.mjs` | `seoDescription(...)` (null when there's no clean opening) |
| Research | `lib/research-brief.mjs` | `fetchEvidence`, `usefulQuestion`, `validateBrief`, `briefBlock`, `researchBrief` |
| Clips | `lib/clipper.mjs` | `clipBriefLines`, `packClipPick(…,{enforce})`, `clipSeo`, `clipDescription` |
| Analytics | `lib/performance.mjs` | `collectPerVideo`, `observations`, `savePerformance` |
| Weekly report | `lib/performance-report.mjs` + `scripts/performance-report.mjs` | Builds the Markdown report; READ-ONLY on Neon; `--send` sends it to the phone |
| Adapter | `lib/ai-adapter.mjs` | `AbortSignal.timeout` (default 240s), opt-in `system`/`json`/`temperature` |

### 1.2 Wiring

- **Doc lane** (`yt-deepdive.mjs`): `LONG_PROMPT` wraps `applyDocStyle(…, DOC_STYLE, { storytellerRules, brief: DOC_BRIEF })`
  → research block before `groundedScript` → quality review after facts (60s cooldown between
  model bursts, `QUALITY_COOLDOWN_MS`) → packaging block → `shipEpisode` uses `seoDescription` and
  `uploadTags` when `DOC_PACKAGING?.mode === 'on'`. On resume, `DOC_PACKAGING` comes from
  `stored.packaging`.
- **Clips lane** (`longvideo/shorts-clips.mjs`): one query loads brief + packaging, `CLIP_TITLES_ASK`
  asks for titles built from the segment's words, picks go through `packClipPick`, queue entries get
  `seo` at cut time, and posting uses `clipDescText`/`clipTags`.
- **Channel kit → writer**: `lib/brand-resolve.mjs` `registryToKit` carries `audience`, `ctaStyle`,
  `bannedPhrases` (declared-only).
- **Panel**: the Audience drawer (`studio/components/AudiencePanel.js`) writes the Neon kit, the repo
  feed `yt-mcp/studio-channels.json` and an audit row (`KIT_ONLY_KEYS = ['voiceProfile','audience']`).
  Deployed to Vercel with the owner's OK.

### 1.3 Current switch values

All 16 assignable templates carry `script_style` and this `quality` block (`editorial-deck-dark`
inherits it):

```js
{ mode: 'enforce', max_refine_rounds: 1, min_overall: 2.0,
  min_dimension: { accuracy: 1, hook: 1, human_tone: 1 },
  lint_blocks_hold: false, research: 'on', packaging: 'on', clip_titles: 'enforce' }
```

Versions: editorial-deck 1.18.0, editorial-deck-dark 1.7.0, red-flags-explained 1.11.0,
old-verses 1.9.0, the other 12 at 1.5.0. The 7 deprecated templates are untouched.
**No template carries an audience.** Audiences live only in the 5 channel kits, and all 5 are set.

Workflows:
- `analytics-nightly.yml`: `ANALYTICS_PER_VIDEO: '1'`, passes `YT_TOKEN_YT_BOT`.
- `reporting-daily.yml`: on Sundays (PKT) runs `node scripts/performance-report.mjs --send || echo …`
  and uploads `reports/*.md` as the `reports-<run_id>` artifact.

### 1.4 Commit trail (oldest → newest)

`b8f3835c` phase 0 · `c0efa5ec` phase 1 · `54e6bf12` phase 2 · `898a24f1` phase 4 · `c412e7fe` phase 5 ·
`07e753d0` phase 6 · `ec83c598` phase 3 styles · `5972ba82` reviewer shadow · `4177acfe` packaging shadow ·
`1df9ee54` research on · `bdf2c031` titles on · `4f37d7db` reviewer enforce · `8afdd871`/`f89e7497`/`c2dde8c3`/`7738b6b0`
all templates · `2e950b61` yt-bot audience in kit · `a9516efd` no template audience · `ea6d88ae` Shorts research ·
`913d6e04` clip packaging · `5cc790a1` clip enforce · `167f06a6` doc descriptions+tags · `80594a30` clip descriptions+tags ·
`0646e0f0` weekly report.

---

## 2. Uncommitted work

None. The local **main checkout** (not this worktree) is behind origin and has an uncommitted
`yt-mcp/schedule-state.json` that is not ours. Leave it alone.

---

## 3. Where the data lives (Neon)

| Table / field | Contents |
|---|---|
| `scripts.full_render_input.quality` | Critic scores, refine rounds, decision (pass/hold) |
| `scripts.full_render_input.packaging` | `title_variants`, `chosen`, `original_title`, description parts, keywords with provenance, tags, hashtags, `mode` |
| `scripts.full_render_input.research` | `brief`, `quota`, counts |
| `scripts.full_render_input.factCheck` | Existing fact check (unchanged) |
| `channels.kit.audience` | One line, 3–160 chars |
| `video_performance` | Per-video metrics/traffic/retention by `as_of`, plus `unavailable` |
| `analytics_snapshots.per_video` | Census JSON string keyed by videoId `{views,title,publishedAt}` |
| `audit_log` | Every kit/template change made by hand |

---

## 4. Evidence so far (honest)

- Production: the DFD script of 18 Dec and the QQ script of 19 Dec both had research briefs, a
  review pass and packaged titles.
- The per-video nightly run covered 5/5 channels.
- The panel e2e passed 17/17 after the deploy. The audience drawer and the headed set-audience run
  passed, checked in Neon, the feed and the audit log.
- The weekly report, run for real, covered all 5 channels and resolved titles.
- CI: every push matched main's **16 pre-existing failures**, with no new ones.
- Baseline audit: `docs/audits/2026-12-17-script-quality-baseline.md`. Only 9 of 20 scripts were
  scored (429s), and **critic stability was never measured**.

---

## 5. Design decisions worth knowing

- Everything defaults to **off** in code (`resolveQuality`). Only the registry turns it on, so a
  template can be rolled back by one version bump.
- The refiner may only rewrite flagged sections, and `noNewClaims` rejects any rewrite that adds
  numbers or names that are not in the source.
- Research questions are viewers' comments, verbatim and filtered on-topic. The model invented
  questions when asked to write them, so it is not asked to.
- Clip titles are built from the segment's words. With free-form titles only 1/9 passed the checks;
  with segment words, 9/9.
- Reach metrics (impressions, CTR) are refused by the Analytics API for these channels and are
  reported as `unavailable`, never estimated.
- `lint_blocks_hold: false`: lint findings feed the critic but do not hold a script on their own
  (owner chose the low bar).

---

## 6. How to run it

```bash
# related unit suites
node --test tests/script-*.test.mjs tests/packaging.test.mjs tests/research-brief.test.mjs \
  tests/performance*.test.mjs tests/clipper.test.mjs tests/brand-resolve.test.mjs

# read-only tools
node scripts/script-quality-baseline.mjs     # scores recent scripts (needs model quota)
node scripts/analytics-probe.mjs             # what the Analytics API will return
node scripts/performance-report.mjs          # writes reports/weekly-performance-<date>.md (no --send = no phone)

# panel e2e (from automation-deploy/studio, STUDIO_PASSWORD from .env; never retry a failed login)
npm run e2e
```

Studio deploy (only with the owner's OK): in `C:\Users\hp\Desktop\personal\automation-deploy`,
fast-forward to main, then `cd studio && vercel --prod --yes`, then `npm run e2e`.

gh: `bash scripts/gh-personal <args>`. Use the personal account only. Never `gh auth switch`.

---

## 7. Next steps, in order

1. **Watch the next real uploads** and tick each item off:
   - Long doc: the upload log says "upload uses the checked description", YouTube shows the
     packaged description and tags, and `packaging.original_title` is kept.
   - Clips run: queue entries carry `seo`, posted clips use clip descriptions and tags, and any
     clip dropped for having no clean title shows the fail message.
   - A held script (score < 2.0) actually waits and warns, rather than shipping.
   - The template fixes of 15–16 Dec are still pending a check (see memory
     `editorial-deck-fixes-pending-check`).
2. **First weekly report**: Sunday 20 Dec PKT. It will carry a first-week note because there is
   little history yet. Check that it arrives on the phone and as an artifact.
3. **Phase 7 calibration (needs the owner)**: the owner rates 15–20 scripts and the critic is
   compared against those ratings. The 2.0 bar is provisional. Measure critic stability by scoring
   the same script about 3 times.
4. **Open items** (not started):
   - Only Gemini and Groq actually work (Cerebras/Mistral keys return 402). The critic runs on the
     same provider as the writer (C8).
   - Search-API quota spent by research is not counted in the usage ledger (R3).
   - Research is thin on narrow topics, where few comments come back.
   - Performance data is not yet fed back into briefs or title choice (the loop is still open).
   - `docs/qa/script-intelligence-qa.md` and the rollout plan only cover phases 0–6. Update them.
   - About 22 merged feature branches are left on the remote (script-intelligence, reviewer-shadow,
     … weekly-report). Delete them only with the owner's OK.

---

## 8. Gotchas learned the hard way

- **Push rule (owner, 17 Dec):** no PRs. Branch from `origin/main`, test, then
  `git push origin <branch>:main` as a fast-forward (rebase first if bot commits landed).
- **CI baseline:** main has 16 known failures. Compare your branch against them, not against zero.
  Windows worktrees also show extra CRLF-only failures (storybook digits pin, factory EARS) and
  P5-T4/T4d/T4b failures. Those are pre-existing.
- **Dry runs must inject `keys: () => {}` and a no-op writer** into `routeAndCall`, or a false
  "Channel keys unreadable" alert goes to the owner's phone (this happened once).
- **Groq free tier:** 100 requests/day, 8k tokens/min. Space calls out; the cooldowns exist for
  this reason.
- **Template text must never name a channel** (test E2). Changelog rows count too.
- **No audience in templates**, only in channel kits. Set audiences through the panel (owner
  prefers the browser, via Playwright headed). The panel writes Neon, the repo feed and the audit
  log together.
- **`template-registry.data.js` has mixed CRLF/LF line endings.** Edit it line by line (python
  `newline=''`). Changelog order differs: editorial-deck and its dark twin are newest-first, the
  rest oldest-first.
- **Version bumps:** a minor bump auto-adopts and a major bump pins. Every bump needs a changelog
  row.
- **Reports and analytics data are never committed.** They are Actions artifacts only.
- **Never print secrets.** Studio deploys need the owner's explicit OK.
- **Turbopack build** fails with a junctioned `node_modules`. Use a real `npm ci` in
  `automation-deploy/studio`.

---

## 9. File map

```
docs/superpowers/specs/2026-12-16-script-intelligence-design.md   design (approved)
docs/superpowers/plans/2026-12-17-script-intelligence-rollout.md  rollout plan (phases 0–6)
docs/qa/script-intelligence-qa.md                                 QA rows (phases 0–6, outdated)
docs/audits/2026-12-17-script-quality-baseline.md                 baseline audit
lib/script-{lint,critic,refine,pipeline,styles}.mjs               review + styles
lib/{packaging,doc-packaging,research-brief,clipper}.mjs          packaging, research, clips
lib/{performance,performance-report}.mjs                          analytics + report
scripts/{script-quality-baseline,analytics-probe,performance-report}.mjs
yt-deepdive.mjs                                                   doc lane wiring
longvideo/shorts-clips.mjs                                        clips lane wiring
studio/lib/template-registry.data.js                              switches per template
studio/lib/script-style-schema.mjs                                registry validation
studio/lib/channel-kit-fields.mjs, studio/components/AudiencePanel.js
e2e/tests/{audience-drawer,set-audience}.spec.mjs
.github/workflows/{analytics-nightly,reporting-daily}.yml
```
