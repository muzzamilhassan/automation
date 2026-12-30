# QA: delete our own Facebook posts (owner request 30 Dec 2026)

Spec: WHEN started by hand with ids from our records, the tool SHALL delete only our own published Facebook posts whose live text still starts with the recorded title. IF apply is off, it SHALL only read. IF Facebook refuses, our record SHALL stay as it is.

| # | What | How | Result |
|---|---|---|---|
| 1 | Refuses bad ids, Instagram, creators' posts, unpublished rows | tests/delete-facebook-reel.test.mjs | PASS |
| 2 | Look-only and wrong-text cases never delete | same | PASS |
| 3 | Real look-only run on the three broken Reels | workflow, apply off | waiting |
| 4 | Real delete | workflow, apply on | waiting |
