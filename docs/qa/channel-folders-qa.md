# Channel folders: checks

| # | What to check | Expected | Result |
|---|---|---|---|
| 1 | All automatic tests | all pass | PASS 31 Dec: 4,357 tests, 0 failed; GitHub run 53015542100 green |
| 2 | Next finished Short, long video and thumbnail before and after the move | exactly the same | PASS 31 Dec: 3 long videos, 12 Shorts and all thumbnails equal by checksum; a Short and 12 thumbnails drawn from the folder on the PC |
| 3 | Rows of all six channels in the daily check | same six rows as before | PASS 31 Dec: equal by checksum |
| 4 | Test video plan for this channel on GitHub | finishes without error | PASS 31 Dec: run 53015557715 finished (plan only, no voice, no render) |
| 5 | Daily check on GitHub | reads all six channels and refreshes `channel.json` | PASS 31 Dec: run 53015544343, all rivals read, copy written and saved |
| 6 | Description job on GitHub, look only | finds the kit in the new place, changes nothing | PASS 31 Dec: run 53015550768, "description is already" right |
| 7 | First real Short made after the move (Sat 2 Jan) | made and uploaded | |
| 8 | First real long video made after the move (Thu 7 Jan) | made and uploaded | |
