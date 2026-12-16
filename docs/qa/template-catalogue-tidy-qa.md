# Spec + QA — tidy the template catalogue (2026-12-16, template audit step 6)

The audit (https://claude.ai/artifact/TLi5x8vukLcmhdLDJ1Nkay) found two kinds of clutter in the
panel's catalogue:
- 9 templates still showed "staged, awaiting owner approval" as a change note, although the owner
  approved all of them in the Studio drafts inbox on 17 Nov. 15 were approved by click; for 5,
  the click was lost in a save conflict and they were approved by the command-line path in
  `fad7283`, including iron-five, night-signal and old-banners.
- two history looks: living-images (the owner's pick on 8 Dec) and old-banners.

Owner's answers: keep every other unused template for future channels (cashflow-challenge,
silicon-pulse, systems-diagram, living-map-atlas, money-flow-diagram), and retire old-banners.

- C1. Every template whose change notes say "awaiting owner approval" SHALL have a later note
  dated 2026-11-17 saying the owner approved it. The old note stays, since it is history.
  There is no version bump and no content change.
- C2. old-banners-storybook SHALL be retired (`deprecated: true`, `deprecated_on: 2026-12-16`)
  with a note giving the reason. It is then hidden in the panel and refused on assignment, as
  with the 23 Nov retirements. Its entry stays, so it can be restored.
- C3. The templates the owner chose to keep SHALL stay assignable: living-images, cashflow-
  challenge, silicon-pulse, systems-diagram, living-map-atlas, money-flow-diagram, and every
  template a channel uses.

| # | Check | Type | Result |
|---|---|---|---|
| 1 | C1: every "awaiting owner approval" note is followed by the 17 Nov approval note | A | **PASS** (2026-12-16): `tests/template-catalogue-tidy.test.mjs`. Exactly 9 templates carry the draft note, and each is followed by the 2026-11-17 approval note at the same version |
| 2 | C2: old-banners is retired with a date and a reason; the assignment check refuses it | A | **PASS** (2026-12-16): `deprecated: true`, `deprecated_on: 2026-12-16`, a retirement note; validateAssignment returns `deprecated_template` |
| 3 | C3: the kept templates and the 5 channels' templates are not retired | A | **PASS** (2026-12-16): the 8 kept templates and the 5 channels' templates (read from yt-mcp/studio-channels.json) are not retired; old-banners is the only retirement dated today |
| 4 | Every registry entry still passes the registry validator; full suite against the baseline | A | **PASS** (2026-12-16): all registry entries pass validateRegistryMeta. Full suite: 3135 tests, the same 17 failures as the baseline, compared by name |
| 5 | Panel: after deploy and registry sync, old-banners is gone from the template list and the rest is unchanged (read-only browser check) | V | **PASS** (2026-12-16): the panel was deployed (b0e0af3) and the template list synced (10 written). Then `e2e/tests/catalogue.spec.mjs`, read-only (every non-GET aborted), ran against the live panel. The API lists all 23 templates and, like the 23 Nov retirements, marks old-banners with `registry.deprecated: true`, while the 12 checked templates are not retired. red-flags-explained shows 1.3.0 and old-verses 1.2.0. /templates renders Living Images and Red Flags Explained, but not Old Banners Storybook. Panel health check: 17/17 before and after |
