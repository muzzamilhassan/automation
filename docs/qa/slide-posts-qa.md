# QA — slide posts

*Spec: [2026-12-26-slide-posts.md](../superpowers/specs/2026-12-26-slide-posts.md). Written before the code.*

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | Switched off = nothing happens (SL1); a channel taken off the list is held (SL10) | Unit tests | PASS 26 Dec: unit tests |
| 2 | One post per script, newest script only (SL2) | Unit tests | PASS 26 Dec: unit tests |
| 3 | Invented numbers, names, quotes and unsupported points are thrown out; too few points = no post (SL3) | Unit tests; read one real post against its script | PASS 26 Dec: unit tests; real Quote Quarry post read against its script ("How Marcus Aurelius Built Inner Calm"), all 5 points have their sentence |
| 4 | All three styles look right in every channel's colours, also with the longest allowed text (SL4) | Look at the pictures | PASS 26 Dec: 27 pictures with the longest text in 4 channels, and 21 real ones, viewed |
| 5 | A missing photo stops the post (SL5) | Unit test | PASS 26 Dec: unit test |
| 6 | Queued only for connected, switched-on accounts, at 22:00 PKT (SL6) | Unit test | PASS 26 Dec: unit tests |
| 7 | Clips and slide posts each keep their own daily slot (SL7) | Unit test | PASS 26 Dec: unit test |
| 8 | Facebook: never posted twice, also when the answer is lost (SL8) | Unit tests with a pretend Facebook | PASS 26 Dec: unit tests |
| 9 | Instagram: carousel order, saved id first, never twice (SL9) | Unit tests with a pretend Instagram | PASS 26 Dec: unit tests |
| 10 | Dry run leaves nothing behind (SL11) | Unit test; one real dry run | PASS 26 Dec: unit test + real dry run. The first local dry run raised two false key alerts (issues 139, 140, closed); fixed |
| 11 | Everything else unchanged (SL12) | Full test suite | PASS 26 Dec: full suite |
| 12 | A real post looks right on Facebook and Instagram | First real post, after the owner's OK | PASS, 27 Dec, Money Rulebook "5 quiet money habits". Facebook: published 26 Dec 22:11 PKT (1077306835630491_1602786261874957). Instagram: published 27 Dec 01:11 PKT on the fourth try, https://www.instagram.com/p/Dha3F9vCQlB/ ; opened signed out: all 7 pictures in order, nothing cut off, caption and disclaimer there. The first three tries stopped at our readiness check (video_status, not allowed for picture posts); fixed in a3a7ed72 |
