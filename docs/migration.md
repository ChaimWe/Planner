# Moving the old data

`planner-be/scripts/migrate.ts` copies the database of the old system (branch `main`) into an **empty** database of the new one.
The old database is only read. The rules are in `scripts/migrate/convert.ts`, and `tests/migrate.test.ts` checks them.

## Steps

Set `OLD_MONGO` (the old database) and `MONGO` (the new, empty one). A user that may only read is enough for `OLD_MONGO`. In `planner-be`:

1. Work on a copy of the old database first.
2. `npm run migrate -- --report report.json` is a trial. It reads and checks everything and writes nothing to the database.
3. Read what is **lost**, **changed** and to **check**. The report has collections and ids, no names and no texts.
4. On the day itself: stop the old server, and keep the new one stopped. Make a backup of the old database.
5. `npm run migrate -- --write`. If something is lost it stops; after reading the list, add `--accept-losses`.
6. Start the new server, sign in as an admin, and compare a few teams with the old site.

If writing fails, what was written is removed and the script can run again. To repeat a run that succeeded, start from an empty database.
Delete the old database and its copies when they are no longer needed: they hold personal data.

## What becomes what

| Old | New |
| --- | --- |
| `users`, one for each role | One person for each username. The newest record wins, empty fields are filled from the others |
| `role` readonly, teamLead | A member in each team, the archive included. Two in one team become one; an active lead wins |
| `role` taskAssigner, readonlyLead, departmentLead, departmentHead | One grant for each role, with its teams |
| `role` admin | `globalRoles`. Every admin is listed under "check" |
| The four vacation fields | One `track`, by the same rule as the old server |
| `slots` + `slottasks` | One assignment for each shift and date. Two records of the same day are joined |
| `notifications.messages[]` | One note for each message, without an author: the old system did not keep one |
| A date (midnight in Israel, kept in UTC) | The day in Israel as text |
| The title of a vacation, night duty or section shift | The `system` code. The titles are at the top of `convert.ts` |
| `departments.teams` | `teams.department` |
| `vacationrequests.teamId` missing | The person's only team, if there is one |

## Left out on purpose

- Users with no role who are not named in the roster or in a request (L8), `isManager`, `uniqueId`, `departments.users`.
- Join requests of people who already have a role, and all but one request of each username.

## Look at these after the trial

- **Titles.** Some words in the old source we received were replaced. If the real titles are different, shifts get no `system` code. The
  report says so under "check": correct the lists at the top of `convert.ts` and run the trial again.
- **Approved vacations ahead.** The old system did not put them on the board. The script does not change the roster, it only lists them.
- **Blocked words** in old texts are listed, not removed (H6).
