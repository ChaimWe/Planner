# Planner

Scheduling of shifts, chores and absences for teams. This folder is a full rewrite of the old `planner-be` and `planner-fe`: the same pages and features, a new server, a new data model and a new site.

## Start it on this computer

Works on Windows, macOS and Linux, with Node 22 or later. On Windows, double-click `start-planner.cmd`. On any system:

```
npm run setup     # once: installs the packages
npm start         # database, server and site; opens http://localhost:3200
```

The order is fixed: database, then the server, and the site only after the server answers. The database is a MongoDB on this computer (127.0.0.1:27217, files in `data/`); it can be looked at with MongoDB Compass. The program is downloaded once to `mongodb/`, and the server tests use it too. On a system that MongoDB has no download for (Alpine Linux, for example), install MongoDB 7 and set `MONGOD` to the full path of `mongod`.

`npm start -- --no-open` does not open a browser.

It runs with made-up people only. Pick one on the sign-in page; `demo` has every role. `npm run reset-data` starts again from fresh made-up data.

| Part | Address |
| --- | --- |
| Site | http://localhost:3200 |
| Server | http://localhost:4200/api (API description: `/api/docs`) |
| Database | 127.0.0.1:27217, files in `data/` |

These ports differ from the old local copy, so both can run together.

## Commands

| Command | What it does |
| --- | --- |
| `npm run verify` | types, lint, format, tests, palette, licences and build |
| `npm run lint` | ESLint: mistakes in the code; a warning fails too |
| `npm run format` | Prettier: writes all the code in one style |
| `npm run licenses` | fails on a package whose licence is not allowed |
| `npm run backup` | copies the local data to `backups/`; `node tools/backup.mjs --try` proves the copy can be restored |
| `npm run restore -- backups/<file>` | puts a copy back |
| `node tools/palette.mjs` | checks the contrast of the site's colours |

## Before real users

Set these on the server (the full list is in `planner-be/.env.example`). It refuses to start when a required one is missing.

| Setting | Needed | Meaning |
| --- | --- | --- |
| `MONGO`, `SESSION_SECRET`, `SITE_URL` (https) | yes | database, 32+ random characters, public address |
| `SSO_ENTRY_POINT`, `SERVER_URL`, `CALLBACK_URL`, `SSO_CERT` | yes | sign-in through the organisation |
| `OPERATOR_DETAILS`, `CONTACT_SUPPORT`, `CONTACT_PRODUCT`, `CONTACT_ACCESSIBILITY` | yes, by law | shown in the policy pages; empty ones show as "not set yet" |
| `BACKUP_DIR` | yes | folder on another disk; a copy every night, 14 kept |
| `HR_API_URL`, `DIRECTORY_API`, `S3_ENDPOINT`, `BLOCKED_WORDS`, `TRUST_PROXY_HOPS` | as used | HR details, photos, files, extra blocked words, proxies in front |

The folders are laid out in [docs/architecture.md](docs/architecture.md#folders).

## Documents

- [docs/compliance.md](docs/compliance.md) - the iron rules and the status of each
- [docs/roadmap.md](docs/roadmap.md) - what is open, and what waits for a person
- [docs/architecture.md](docs/architecture.md), [docs/data-model.md](docs/data-model.md)
- [docs/ui-rules.md](docs/ui-rules.md), [docs/design-concepts.md](docs/design-concepts.md), [docs/feature-parity.md](docs/feature-parity.md), [docs/ui-audit.md](docs/ui-audit.md), [docs/accessibility-review.md](docs/accessibility-review.md)
