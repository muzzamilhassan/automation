# QA: no finished script is made twice

Spec: docs/superpowers/specs/2027-01-01-no-script-twice.md

| # | Spec | Check | Expected | Result |
|---|---|---|---|---|
| 1 | NT1 | Automatic test: a long script and a Short used 100 uploads ago | With 45 titles the old script comes back (the fault); with all titles it does not | PASS 1 Jan |
| 2 | NT1 | Automatic test: every maker picks from all titles | 3 long-video picks, both Shorts calls | PASS 1 Jan |
| 3 | NT2 | Automatic test: a page fails twice, then for good | Tried again; then titles read so far plus the history | PASS 1 Jan |
| 4 | NT3 | Automatic test: the other checks | Still the newest 45 | PASS 1 Jan |
| 5 | NT4 | Next daily runs | The videos made are the ones the calendar planned | PASS 1 Jan 2027: 5 of 5 videos made from finished scripts carry the planned titles, none twice |
