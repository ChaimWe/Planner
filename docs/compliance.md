# Iron rules

The rules the owner set for every project, and where Planner stands on 31/12/2026. This is the engineering side. It is not legal advice: what the law requires of this service is for the owner's lawyer to say.

- Every plan ends with "Iron rules touched: <ids>" or "none". `npm run verify` and the touched rows are checked before a push.
- Status words: _Met_ (checked), _Partial_, _Gap_ (not done), _Not yet_ (the situation does not exist; the row says what happens when it does).

## Law, privacy and consent

| Id | Rule | Status | How it is met, or what is missing | How to check |
| --- | --- | --- | --- | --- |
| L1 | Privacy policy | Partial | `/privacy`, open without signing in. By the owner's decision (30/12/2026) there is no legal footer, because the system is internal and not on the public internet; the page is reached from the personal menu and from the forms. The operator's details and a lawyer's reading are missing | Open the page |
| L2 | Terms of use | Gap, by the owner's decision (31/12/2026) | There are no terms of use | - |
| L3 | Cookies policy | Met | `/cookies` lists the session cookie and the display settings by their real names | Compare with the browser's storage |
| L4 | Cookie consent | Met, by not needing one | Nothing beyond what is necessary is stored. Before any analytics or outside script, consent and text come first, in the same change | Browser storage and network |
| L5 | Notice at every form, consent recorded | Partial, by the owner's decision (31/12/2026) | The vacation, member and join-request forms link to the policy. Nothing asks for agreement and none is recorded | Open the forms |
| L6 | Tracking | Met | None | Network list: only our own address |
| L7 | Third-party embeds | Met | None. Fonts, icons and videos come from our server; the CSP refuses other hosts | `middlewares/security.ts` |
| L8 | Only needed data | Met | Every field and its reason are in `data-model.md`; unknown fields are refused | API tests, "unknown fields" |
| L9 | Deleting the account and data | Gap, by the owner's decision (31/12/2026) | People cannot download or delete their own data. The admin can delete a member for good, which erases a person with no other place in the system. A request goes to the support address on `/privacy`. There is no way to produce a copy | API tests; the Users page as admin |
| L10 | Minimum age | Gap, by the owner's decision (31/12/2026) | It was stated in the terms, which were removed | - |
| L11 | Real business details | Gap | Read from the server settings. While empty, the pages say "not set yet"; nothing is invented | `OPERATOR_DETAILS`, `CONTACT_*` |
| L12 | Local law | Gap | Database registration and employee-data rules: a lawyer | - |

## Honesty

| Id | Rule | Status | How it is met, or what is missing | How to check |
| --- | --- | --- | --- | --- |
| H1 | No unsupported claim | Met | The site only describes what it does. The accessibility page says it was not examined by an outside person | Read the pages |
| H2 | No fake reviews or counts | Met | None exist. Made-up people are marked "דוגמה" | Seed data |
| H3 | Affiliate links | Not yet | None exist | - |
| H4 | Refund policy | Not yet | Nothing is sold | - |
| H5 | Payments through a provider | Not yet | Nothing is sold | - |
| H6 | Abusive words and reporting | Met | A word filter on every free text others see, more words by `BLOCKED_WORDS`, a report button, and a list for the admin | API tests, "a blocked word" |

## Accessibility (WCAG 2.1 AA at least)

| Id | Rule | Status | How it is met, or what is missing | How to check |
| --- | --- | --- | --- | --- |
| A1 | Contrast in every theme | Partial, by the owner's decision (30/12/2026) | The default look copies the original's colours, and white on #26BFBF is 2.2:1. The switch "ניגודיות גבוהה" in the personal menu (on by itself where the device asks for more contrast) gives 4.5:1 for text and 3:1 for edges, in light and dark. Whether a switch is enough by law is for the lawyer | `node tools/palette.mjs`, `planner-fe/tests/browser/a11y.js` |
| A2 | Alt text | Met | Decoration is hidden, pictures have a text. Videos, when added, need captions | Read the page tree |
| A3 | Forms from the keyboard | Partial | Dragging has tap and keyboard ways; the table works by arrows. Checked by us, not by a person who uses assistive technology | `accessibility-review.md` |
| A4 | Button labels | Met | Every icon button has a name that says on what it acts | `planner-fe/tests/browser/sizes.js`, page tree |
| A5 | Fixed in the feature that finds it | Met | Problems found in the eight-width check were fixed in it | - |
| A6 | Accessibility statement | Partial | `/accessibility`, linked in the personal menu; since the footer was removed the sign-in page does not link to it. The coordinator's name is missing | `CONTACT_ACCESSIBILITY` |

## Security of the server

| Id | Rule | Status | How it is met, or what is missing | How to check |
| --- | --- | --- | --- | --- |
| S1 | Injection and XSS | Met | Every input has a Joi schema, React escapes output, a CSP with a nonce, changes need our own header and origin | API tests, "input" and "from another site" |
| S2 | HTTPS and HSTS | Not yet | The server refuses a public address without https and sends HSTS. Locally there is no https | On the real address |
| S3 | Rate limits | Met | 1200 a minute for everything, 30 for signing in, fewer for forms. Kept in memory, so for one process | API tests, "too many" |
| S4 | No system errors shown | Met | The server answers with a code; the site has a Hebrew sentence for each | `middlewares/errors.ts` |
| S5 | Sessions end | Met | 60 minutes without use, 12 hours in all | `config/env.ts` |
| S6 | Confirmed address | Not yet | There is no registration by email: the organisation's sign-in proves who it is. Not tried against the real service | R2 in the roadmap |
| S7 | Bots at public forms | Not yet | No form is open without signing in | Routes |
| S8 | Backups | Partial | A copy every night, 14 kept. A restore was tried on 30/12/2026 with made-up data and every count matched. Not yet on a real server | `node tools/backup.mjs --try` |
| S9 | Nothing stays on a shared device | Met | Personal answers are `no-store`; signing out or a change of person clears memory and storage and resets every open tab; a failed sign-out says so. The theme may stay. A downloaded file is outside our reach | API tests, "sign-out"; two tabs |

## Copyright and licences

| Id | Rule | Status | How it is met, or what is missing | How to check |
| --- | --- | --- | --- | --- |
| C1 | Fonts | Met | Noto Sans Hebrew (OFL 1.1), served by us with its licence. No font from another host | `src/theme/fonts/noto-sans-hebrew/` |
| C2 | Icons | Met | `@ant-design/icons` and `react-icons` (Bootstrap Icons), MIT | `npm run licenses` |
| C3 | Images | Partial | Only the logo, taken from the old site. The owner should confirm it belongs to the organisation | `public/` |
| C4 | Open-source licences | Met | An allow-list, checked by `npm run verify`. Two packages name no licence in their file and were read by hand; the reasons are in the script | `tools/check-licenses.mjs` |
| C5 | No copied code | Met | Written for this project, from the old system of the same owner | - |

## Where each open row is scheduled

| Row | Where (`roadmap.md`) |
| --- | --- |
| L1, L12 | P2 |
| L11, A6 | P1 |
| C3 | P4 |
| A1 | P6 |
| A3 | R6 |
| S2 | R1 |
| S6 | R2 |
| S8 | R4 |
