# QA: no e-mail address in the public settings files (owner order 2026-12-31)

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Search all settings files | No real address | PASS 31 Dec: tests/no-address-in-settings.test.mjs |
| 2 | Backup sign-in list with the database off: owner, owner in capitals, a stranger, empty | owner, owner, refused, refused | PASS 31 Dec, run on the PC |
| 3 | Panel code that saves schedule, pictures and keys | Writes "owner", no address | PASS 31 Dec, by reading the code in a test; the panel builds |
| 4 | Full tests | Nothing fails | PASS 31 Dec: 4,362 |
| 5 | The new panel code is live | Saving a schedule writes no address | PASS 1 Jan 2027: panel live (deployment eco8kudby), 10 of 10 live checks; 18 public, TikTok and privacy addresses answer the same as before. Not tried with a real save |
