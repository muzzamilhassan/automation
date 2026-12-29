# QA: empty a channel before a restart (29 Dec 2026)
| # | Check | How | Result |
|---|---|---|---|
| 1 | Live channels can never be emptied | tests/channel-reset.test.mjs | |
| 2 | Only videos from before 29 Dec 2026 are removed | tests | |
| 3 | The list run deletes nothing | list run on GitHub | |
| 4 | The old videos are gone | list run after the delete | |
