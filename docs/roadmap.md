# Roadmap

## Waiting for a person

| # | What | Who | Rule |
| --- | --- | --- | --- |
| P1 | Operator name and address, support and product contacts, accessibility coordinator: set in the server settings | Owner | L11, A6 |
| P2 | Read and approve the policy, terms, cookies and accessibility texts; check database registration | Owner and lawyer | L1, L12 |
| P3 | Confirm the texts that were garbled in the old source (`feature-parity.md`, section 12) | Owner | - |
| P4 | Confirm that the organisation owns the logo that was taken from the old site (`planner-fe/public/planner-logo.png`) | Owner | C3 |
| P5 | The lists `chores.xlsx` and `absences.xlsx` that filled a new team in the old system; they are not in the old folder | Owner | - |
| P6 | Decide whether the look of the original (2.2:1 contrast) may stay the default for real users, with the high-contrast switch beside it | Owner and lawyer | A1 |

## Before the first real user

| # | What | Rule |
| --- | --- | --- |
| R1 | HTTPS address with a proxy; check HSTS and the secure cookie there | S2 |
| R2 | Try sign-in through the organisation (SAML) in a test environment. `@node-saml/passport-saml` 5 replaced the deprecated `passport-saml` 3 | S6 |
| R3 | Try the HR, directory and file-storage connections in a test environment | - |
| R4 | `BACKUP_DIR` on another disk, and one restore on the real server | S8 |
| R5 | Move the old data with `npm run migrate` (`migration.md`). The script was tried on made-up data only: a trial on a copy of the real data is still needed | L8 |
| R6 | A check by a person who uses a screen reader, and by an outside accessibility examiner | A6 |

## Later

| # | What | Rule |
| --- | --- | --- |
| N1 | Rate limits are kept in the memory of one server process. With more than one process they need a shared store | S3 |
| N2 | Captions for the training videos | A2 |
