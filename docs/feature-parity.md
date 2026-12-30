# Feature parity: every feature of the old system

The audit at the end of the build runs against this file. `[x]` = built **and** checked in the running site or by a test;
`[~]` = built, not checked (says why); `[ ]` = missing. Hebrew strings are the ones a person sees.

## 1. Routes (kept as they were)

- [x] `/` home for everyone: calendar / by day / by worker; those above the teams also have "כמה צוותים" there (the old DayScreen)
- [x] `/duty`, `/protected/duty` duty table
- [x] `/protected/mainpage` team calendar for high roles
- [x] `/protected/shifts` `/protected/chores` `/protected/absence` `/protected/shibutzByUsers`
- [x] `/taskAssigner/chores` `/taskAssigner/shibutzByUsers`
- [x] `/protected/users` `/protected/config` `/protected/excel` `/protected/statistics` `/protected/tables`
- [x] `/protected/admin/day` `/protected/adminPage` `/protected/notes`
- [x] `/private/adminPage` `/private/adminStatistics`
- [x] `/register/:username` `/serverError` `/electron` `/notAuth` 404
- [~] `/setCookie`: the way back from the organisation's sign-in - **SSO was never tried, it needs the real service**
- [x] Loading screen; a visitor without a user goes to `/register`

## 2. Frame

- [x] Right rail, opens and closes and remembers it: home, assign (remembers the last view), table, statistics, management group (users, config, tables, duty, admin, admin statistics, multi-team view)
- [x] Left tools panel, collapsible, hidden on tables / duty / users / admin / admin statistics / config
- [x] Dark / light, contact, guided tour (where one exists), role switcher and Hebrew role names, sign out
- [x] Tools per route: team picker (search), date picker (month/year), shift-kind tree filter, active users (filter / select / drag), storage of shifts, view lock, task-assign permission, worker stats, vacations button, team picker tree + operational filter + absence/chores/on-call boxes for managers

## 3. Home

- [x] Views: קלנדר / לפי יום / לפי עובד; ranges יום / שבוע / חודש; "רק המשמרות שלי"
- [x] Week grid of 24h, the whole day on one screen, overlap columns, overnight split, full-day row; day view with notes and tasks beside it, opens the current/nearest shift; month cards with note badge
- [x] Optional slots without people hidden; absences shown as in the old site, and can be switched off
- [x] Day header: weekday, date, special date, "כל המשימות", notes badge
- [x] Shift dialog: colour header, lead note (50), participants, general tasks, personal tasks (30, Enter keeps adding, Escape cancels), toggles
- [x] All tasks of the day dialog; day notes ("הודעות") add / edit / delete / delete all
- [x] By-worker table: weekly balance, on-call inactive days, chips, conflicts
- [x] Worker stats: open tasks, next shift countdown, waiting requests, next vacation

## 4. Assignment

- [x] Board of 14 days, kinds משמרות/מטלות/חופשים, empty recurring cards generated, order by priority, optional last
- [~] Drag a person to a card, drag a shift to a day; selection of several cards / several days; clear outside - **dragging a person, and choosing cards and days with a click were checked; dragging a shift with the mouse was not, only its "add to this day" button**
- [x] Guards: already assigned, on-call inactive date, blocked while a person filter is active; warnings for absence/chore the same day
- [x] Staffing badge under / exact / over; star for operational; remove person; remove card (optional/chore/absence); "ללא משמרת" count per day; horizontal slider
- [x] By-worker table with autocomplete per cell, keyboard navigation, remove, warnings
- [x] New slot copies the weekday's daily tasks; emptied slot is deleted; removing a person removes their tasks
- [x] Task assigner / permitted worker: chores only

## 5. Table (excel)

- [x] 29 days for managers, 7 otherwise; team lead first, permanent, on-call; colours; popover assign/remove
- [x] Arrows, Ctrl+C/V/X, Delete, Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z, history of 20; row/column highlight; slider
- [x] Excel file `איוש - <team>.xlsx` with the same layout

## 6. Team settings

- [x] Tabs משמרות/מטלות/חופשים; קבועות/אופציונליות/מחלקתיות with counts; archive with count; `?editShift=`
- [~] Card: order drag, operational star, time, staffing, days, notes, teams, daily tasks, weight 0-2, edit, delete, archive, restore; locked: colour only - **the order was checked with the buttons, not by dragging**
- [x] Form: colour presets + custom, title 25, times, full day, staffing 0-30, days, teams, notes 30

## 7. Users

- [x] Tabs עובדים / onCall / מנהלים; archive; add; edit in place; search and sort; 10 vacation tracks with next date
- [~] On-call active dates (blocked when taken by another team), role change limits, move worker <-> on-call, delete (admin) - **dates, roles and moving were checked; deleting for good was checked on the server only**
- [x] On-call report: 12 months workbook

## 8. Statistics

- [x] Range day/week/month; every shift with hours, times, people and missing days, details and link to settings; justice table with points, sorted both ways; tasks of each person; chores, absences and vacation requests by day, with search

## 9. Managers' screens

- [x] Day screen: carousel of saved tables, each a calendar of its teams; create / update / delete table; filters
- [x] Absence today, chores today, on-call today + on-call report for all teams
- [x] Duty table: section shifts x 7 days, candidates per duty, responsible department, departments x teams with night duty and phone, Excel
- [x] Inter-team tables: groups x 14 days from Sunday, rows of other teams for reading, cell popover with search / status / the person's other shifts that day, two-step dialog, Excel one / all, picture
- [x] Admin: teams, join requests, departments, section shifts; users of any team
- [~] Admin statistics: month, department tree and cards, people in shift per day, daily attendance pie, professions, professions per weekday, on-call pie and line, demographics (gender, levels, end dates) - **opened, looked at and measured in both themes; numbers were not compared with the old system**

## 10. Vacations, register, extras

- [x] Vacation dialog: new request (team types + אחר with hours), approvals, history with counts
- [~] Vacation tracks fill 3 months ahead, weekly job; holiday vacations by group; HR sync monthly - **the track dates are tested; the HR sync was never run, it needs the real service**
- [~] Register steps, status page; Electron page; training videos; contact; desktop app download; API docs; people's photos and details from the directory - **photos, files (S3) and the directory need the real services; register, status, contact and the pages were opened; the videos and the desktop program are not in the old folder, so their download was not tried**
- [x] Guided tours: home, assign, table, settings; first-run onboarding of a team lead; end and intro dialogs

## 11. Deliberate changes

| Old | New | Why |
| --- | --- | --- |
| Year-long token readable by scripts, also in the address | Server session, httpOnly cookie, idle and absolute limits | Iron rules 18, 22, 30 |
| One person duplicated as a user per role | One person, a team membership, and grants | One change is enough; role switch stays |
| Slot, slot tasks and names in three places | One assignment per shift and date (unique) with its tasks | No duplicates |
| Behaviour chosen by Hebrew titles | `system` code on the shift | Renaming cannot break the duty table or vacations |
| Reads without a team check | Every read and write goes through one policy file | Privacy |
| Approved vacation changed nothing on the board | Approval puts the absence on the board, un-approval removes it | The board was wrong |
| Hover-only ✕, right-click selection, drag only | Always visible controls, select mode, "tap a person, tap a shift", keyboard | UI rules 109, 110, WCAG 2.5.7 |
| Two contact mail addresses in the code | Read from the server's settings; missing = says so | Iron rule 7 |
| Tasks of a shift: only a team lead and the admin added them | Everyone from team lead up, in their teams | Owner's decision, 30/12/2026 |
| Legal footer on every page | A line with the date, who is on shift now and waiting requests | Owner's request: an internal system |
| Any worker shift can be put on a day it is not defined for | Refused (`SHIFT_NOT_ON_DAY`) | The board had shifts nobody defined |
| "יצירת טבלה" on the day screen, "בחירה של כמה" | "לוח משולב חדש"; several cards are chosen by the square in the head of a card, or by the head of a day | The names did not say what they do |
| - | Policy, terms, cookies, accessibility pages; deletion of personal data; word filter and report | Iron rules 1, 5, 13, 17 |

## 12. Texts that arrived garbled in the source

The old source had some replaced words. These were given sensible wording and should be confirmed by the owner: the notes header
("הודעות היום"), admin statistics headings ("מחלקות וצוותים", "דמוגרפיה", "נוכחות יומית"), the pie's first two names ("שוטף",
"אופליין"), the register steps, the shift star (now "משמרת עיקרית" by the owner's request; one word in `planner-fe/src/utils/roster.ts`), the department shifts tab ("מחלקתיות").

## 13. Second comparison with the old site, 30/12/2026

Every page was read again beside the old source. What was missing and is built now: the views on the managers' home page, a menu that opens and
closes, filter by people on the assignment board, the team's lists beside the by-worker table, vacation requests of all of a manager's teams,
editing a task's text, clash labels on cards, night duty of teams outside the main departments, on-call totals by day, managers' number, job and
place, the date of each vacation track, taken on-call dates, tasks of each person in the statistics, the breakdown of small professions.

Left out on purpose: the transparency of a shift's colour (the contrast of its text could not be kept), the
order number on a card. Not known: the default lists of chores and absences came from `chores.xlsx` and `absences.xlsx`, which are not in the old folder.
