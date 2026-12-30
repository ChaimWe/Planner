# UI audit, 30/12/2026

Checked against `ui-rules.md` and WCAG 2.1 AA, on made-up data. Open findings only, the most important first.

| Priority | Screen | Item # | What's wrong | Evidence | Suggested fix |
| --- | --- | --- | --- | --- | --- |
| HIGH | All, default look | 14 (iron rule) | The colours are a 1:1 copy of the original, by the owner's request. White on #26bfbf is 2.2:1, the white day names of the duty table are 1.6:1. WCAG AA asks 4.5:1 | `tokens.css` | "ניגודיות גבוהה" in the user menu reaches AA. The owner and the lawyer decide the default (`roadmap.md`, P6) |
| LOW | Admin page, small daily view | - | The page itself scrolls a little on a computer, because of its long list | `sizes.js` | Keep |
| MEDIUM | Policy pages | 132 | Operator and contact details are missing and the page says so | `Legal.tsx`, server settings | The owner fills `OPERATOR_DETAILS`, `CONTACT_*` |
| LOW | Phone, bottom bar | 118 | Labels are 12px under 380px width. The rule asks 16px for body text; these are labels | `Shell.module.css:41` | The owner decides: keep, or show icons only |
| MANUAL | All | 96, 111 | A real middle-range phone, one hand, slow network | - | Use it for ten minutes on a phone |
| MANUAL | All | - | A person who uses a screen reader | - | NVDA with Hebrew: sign in, assign, ask for a vacation |
| UNSURE | All | 94-96 | Speed was seen on a strong computer only; nothing was measured on a phone | - | Run Lighthouse on the real address |
| UNSURE | All | 123-126 | Hebrew wording was checked by us, not by its readers; some old texts arrived garbled | `feature-parity.md`, section 12 | The owner reads the texts once |
| MANUAL | All | 62, 74 | How real users behave, clicks to the first result | - | Watch two people for ten minutes |

Pages with no other finding: home, day screen, assigning, by people, table, settings, users, statistics, general statistics, inter-team tables, duty, notes, my data, training, register, the four policy pages, 404 and refusal.

## Not relevant

7, 17, 128-130 (no prices, cart or trial). 131: no reviews or counts anywhere. 80: no passwords; names use autocomplete.

## What was measured

| Check | How | Result |
| --- | --- | --- |
| No page scrolls down on a computer (1280 and wider) | `planner-fe/tests/browser/sizes.js`, 23 pages, and the home page in every view and range | Met, except the admin page, the small daily view, the privacy text, and the home view by day (seven rows, as in the original); long tables and lists scroll inside themselves |
| Eight widths: 2560, 1920, 1440, 1280, 1024, 768, 390, 320 | `planner-fe/tests/browser/sizes.js`, 23 pages as an admin (light and dark) and 4 as a worker, and the home page in every view and range | No sideways scroll, no cut name. Small round buttons (18-26px) have a larger area around them that answers the click |
| Contrast on the real background, names, labels, headings, ids | `planner-fe/tests/browser/a11y.js`, 22 pages, light and dark, in high contrast | No finding after fixes. The default look does not meet AA (first row above) |
| Pages by role | `planner-fe/tests/browser/roles.js`, five roles | Each role opens only its own pages |
| Features, by clicking | `planner-fe/tests/browser/features.js` | Tasks, notes, assigning, order, tables, vacations, archive and undo work and are put back |
| Two windows | `planner-fe/tests/browser/twoTabs.js` | A change is seen in about a second; signing out clears every window |
| Keyboard only | Real keys | Assigning on the board; moving, copy, cut, paste, clearing, undo and redo in the table; small windows take the focus, close with Escape and give it back |
| Reduced motion, focus ring | Search of the code | Met. `vh` and `vw` are used for spacing where the original uses them; full-height parts use `dvh`. One physical `left` places the shifts inside a day of the home week |

## Found in this audit and fixed

- By the owner: the menu did not close, the managers' home had no views, and pages scrolled a lot. All three are now covered by the check scripts.
- The built site lost antd's colours: its style tag had no CSP nonce.
- The colour picker opened below the screen.
- A viewer could open the managers' day screen, which then failed. Now it opens for the same roles as in the old site.
- An error stayed after its field was corrected.
- Faded names had contrast 3.5:1.
- Headings skipped a level on four pages.
- Notes were wider than a phone.
- A missing file was answered with the home page.
- In the built site the page behind an open window could scroll: antd locks it with a style tag that the content security policy refuses. Our own CSS does it now. antd's tiny scrollbar measuring tags are still refused; this only writes a line to the console.
- A chosen table cell lost the focus for a moment, and its menu could not be closed or reached easily from the keyboard. All small windows now share `components/common/Pop.tsx`.
