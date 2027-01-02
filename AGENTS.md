# AGENTS.md

## Agent skills

### GitHub & Account Identity (Strictly Personal)

- **Owner & Personal Account**: `muzzamilhassan` (the owner's e-mail is private: never write it into a file, the repository is public).
- **Remote Origin**: `muzzamilhassan/automation` (`git@github-personal:muzzamilhassan/automation.git` using personal SSH key `~/.ssh/id_ed25519_github_personal`).
- **NEVER use work account**: This repository must NEVER be associated with, pushed to, or operated under the work account `muzzamil-rx`.
- **GitHub CLI (`gh`)**: NEVER run `gh auth switch` — the global active account stays `muzzamil-rx` (work) permanently. To run `gh` as the personal account in this repo, use `bash scripts/gh-personal <args>` (injects `GH_TOKEN` from `.env` `GITHUB_PAT`, which belongs to `muzzamilhassan`).
- **Git Author**: Commits must always use `user.name = "Muzzamil Hassan"` and `user.email = "129590453+muzzamilhassan@users.noreply.github.com"` (GitHub's private address, owner's choice 2027-01-01).

### Issue tracker

GitHub issues (repo `muzzamilhassan/automation` via `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical 5-role triage vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context (`GLOSSARY.md` + `docs/adr/` at the repository root). See `docs/agents/domain.md`.

---

## FullStack Agent OS (installed 2026-10-20)

The FullStack Agent OS pipeline is installed in `.agents/skills/` + `.claude/skills/` (74 skills) and `.claude/agents/` (7 role agents). It works WITH the conventions above — it does not replace them.

### Routing — what to run when

| Task | Skill |
|---|---|
| Fix any bug (incl. issue #91) | `systematic-debugging` |
| Work a `ready-for-agent` issue | read issue → plan (`writing-plans`) → implement (TDD where testable) → `verification-before-completion` → close with evidence |
| Refactor / dedupe | `refactor-slice` + `code-simplification` |
| New feature (from issue or PLAN TODO) | spec first (`to-spec`), then `build-feature` loop |
| Before closing ANY issue | `verification-before-completion` — running evidence required |

### Non-negotiables (OS layer)

1. Evidence before "done" — quote test/output in the issue close comment.
2. One issue at a time; small commits referencing the issue number.
3. Never break the CI production master (channel-*.yml workflows are production).
4. This repo's PLAN.md rules (add-only) and the OS rules both apply; where they conflict, PLAN.md wins.
5. Personal account only: Always verify GitHub operations and git commits use personal account `muzzamilhassan`, never work account `muzzamil-rx`.

### Where things live

- One folder per channel: `channels/<slug>/` (first: `channels/yt-bot/`, see its README). Channels without a folder still use the shared places.

- OS repo (upstream): `github.com/muzzamilhassan/fullstack-agent-os` — update = `git pull` there, re-run `install/install.sh` here.
- Quality gate: `pnpm verify` pattern applies to the `studio/` workspace.

## Videos per week (owner rule, 2 Jan 2027)

- Every channel: 2 long videos a week and 1 Short a day. Not more, not fewer. Week = Monday to Sunday, Pakistan time.
- Before making any long video by hand, run `node scripts/week.mjs <slug>`. If it says FULL, do not make it: tell the owner that the channel already has its 2 long videos, name them, and offer next week.
- No extra scripts, videos or samples unless the owner asks for them.
- When the owner plans a second week, save it (finished scripts, `node scripts/script-stock.mjs`, a note in memory) so the panel calendar shows it.

## LOCKED channel: Stronger By Morning (owner rule, 2 Jan 2027)

- The owner is happy with this channel (`quotequarry`). Do not change its scripts, hooks, titles, voice, look, thumbnails, Shorts or long videos, and do not propose changes.
- If a request would change any of these, even from the owner, STOP and warn first: "You locked Stronger By Morning on 2 January because you liked it. Do you really want to change this?" Say what would change. Go on only after a new, clear yes.
- Allowed without asking: the daily videos, upload days and times, and a repair when a video fails or is broken. A repair must not change the style; tell the owner about it.
- `tests/channel-lock.test.mjs` fails when a locked part changes. After a new yes only: `node scripts/lock-channel.mjs quotequarry --owner-said-yes`. Never run it just to make the test pass.
