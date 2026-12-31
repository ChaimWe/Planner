# Architecture

```
browser --(same origin)--> planner-fe (Vite in development, static files from the server in production)
        --/api, /socket.io--> planner-be --> MongoDB
                                 \--> adapters: SSO, HR, pictures (S3), duty directory   (off in the local run)
```

## Folders

```
planner-be/
  src/
    app.ts, server.ts     the express app; the process that listens
    config/               environment, sessions, single sign-on, API description
    routes/               x.routes.ts: one file per address (/api/x)
    controllers/          x.controllers.ts: http in and out
    services/             x.service.ts: the rules, and the adapters to other systems
    models/               x.model.ts: one collection per file; index.ts exports them all
    middlewares/ utils/ types/
  scripts/                run by hand: seed.ts, backup.ts, migrate.ts (its rules are in migrate/, see migration.md)
  tests/                  x.test.ts and fixtures/
planner-fe/
  src/
    main.tsx, App.tsx     start; the router and who may enter
    pages/Name/           Name.tsx, its css module, and parts only this page uses. What two pages need moves to components/ or utils/
    components/Name/      not tied to one page; common/ holds the small shared parts, one per file
    hooks/ services/ stores/ theme/ types/ utils/
  tests/unit/             run by `npm test`
  tests/browser/          run in the open site: sizes, accessibility, roles, features, two windows
tools/                    start, verify, backup, licences, palette; which MongoDB program to use, opening the browser
eslint.config.js          one set of lint rules for the server, the site and the tools
.prettierrc.json          the style of the code; the editor reads it too
docs/                     this folder
data/, backups/           made by the local run, never committed
```

A route with nothing to do besides calling a service calls it directly; a controller exists when there is work between the two.

## Server: one way in

`routes` (address, who may enter, Joi schema) -> `controllers` (http) -> `services` (rules) -> `models`.

- `utils/policy.ts` is the only place that answers "may this person do this". `tests/policy.test.ts` holds the role x action table.
- `utils/errors.ts`: an error is a code and safe values. The site turns the code into Hebrew. Nothing internal leaves the server.
- `services/assignments.service.ts` owns every side effect of an assignment: one per shift and date, the weekday's tasks copied when it
  is created, deletion when the last person leaves, a person's tasks leaving with them.
- The role in use is kept in the session, chosen from the roles the person really has. Nothing about roles is read from the browser.
- After a change the server sends `changed {topic, teams}` to the sockets of those teams; the site reloads that topic.

## Site

`stores/` (MobX: session, cache of server data, view choices) - `services/api.ts` (one axios client) - `components/common` (design
system) - `pages/<Name>/<Name>.tsx` + css module. Tokens are in `theme/tokens.css`; antd reads the same values from `theme/antdTheme.ts`.

## Roles

| Code | Name | Sees | Changes |
| --- | --- | --- | --- |
| `visitor` | אורח | join request | own request |
| `readonly` | חבר צוות | own team, until the view lock | own tasks, vacation requests, chores when the team allows |
| `taskAssigner` | משבץ מטלות | granted teams | chores |
 | `readonlyLead` | צופה | granted teams | nothing |
| `teamLead` | ראש צוות | own team | everything of the team |
| `departmentLead` | ראש מחלקה | granted teams | department shifts, inter-team tables, duty table |
| `departmentHead` | אחראי מחלקות | granted teams | department shifts, inter-team tables, duty table |
| `seniorManager` | מנהל בכיר | all teams | department shifts, inter-team tables, duty table |
| `admin` | אדמין | all | all |
