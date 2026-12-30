# Data model

Dates of the roster are text, `YYYY-MM-DD`, and hours are `HH:mm`: a shift belongs to a calendar day, not to a moment, so no
time zone can move it.

| Collection | Holds | Unique | Replaces |
| --- | --- | --- | --- |
| `people` | one record per human: username, name, contact, HR details, organisation-wide roles, consent | username | `User` (duplicated per role) |
| `members` | a person in a team as a worker: `readonly` or `teamLead`, profession, on-call and its dates, vacation track, archive | team + person | `User.teamViewPermissions/archive/activeDates` |
| `grants` | a management role over teams: departmentLead, departmentHead, readonlyLead, taskAssigner | person + role | the other `User` copies |
| `teams` | name, section, type, department, view lock, permissions | name | `Team` (without member lists) |
| `departments` | name, section, subject, colour | name + section | `Department` (teams point to it) |
| `shifts` | what can be assigned: kind, scope, hours, weekdays, staffing, weight, daily tasks, `system` code | - | `Shift` |
| `assignments` | one shift on one date: people, lead note, tasks (general, or of one person) | shift + date | `Slot` + `SlotTask` |
| `notes` | one message of a team's day, with author | - | `Notification` |
| `vacations` | a request and its decision | - | `vacationRequest` |
| `tables` | a saved view of several teams (`screen` or `grid`) | - | `InterTeamTable` |
| `joinRequests` | a request to open a team | one open per username | `RequestRegister` |
| `reports` | a reported text | reporter + text | new (iron rule 13) |
| `sessions` | server sessions, id stored hashed, deleted by a TTL index | id | the token |

Relations point one way only (member -> team, team -> department, assignment -> shift), so nothing has to be kept in step twice.

## Personal data: every field and why

| Field | Kind | Why it is kept | Erased with the person |
| --- | --- | --- | --- |
| people.name, username | identity | shown on the roster, sign-in | yes |
| people.workId, phone | contact | reach the person on duty (phone only to leads and managers) | yes |
| people.gender, level, endDate | HR | admin statistics only, as counts | yes |
| people.consent | evidence | which version was accepted and when | yes |
| people.tours | preference | which guided tours were finished, so they are not offered again on another device | yes |
| members.* | work | the roster | yes |
| assignments.people | work | who works when | yes, taken out of every assignment |
| assignments.tasks (personal), notes.author | work | who does what | tasks deleted, author cleared |
| vacations.* | work | the request | yes |
| joinRequests.* | request | open a team | yes |
| sessions | technical | stay signed in | yes, at once |
