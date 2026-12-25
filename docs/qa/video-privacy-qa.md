# QA — Hide one video

**In one line:** a GitHub job can make one of our own videos private or unlisted, never public.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | Hiding keeps every other video setting | Unit test | PASS 25 Dec 2026 |
| 2 | It cannot make a video public or touch another channel's video | Unit test | PASS 25 Dec 2026 |
| 3 | The old Investors Compass video W9kdsZMLltg is private | The job reads it back; the public link stops working | PASS 25 Dec 2026: changed by run 51811310032 (its read-back came too early and said "failure"), confirmed private by run 51811491387; public link 403 |
