# Accessibility review: the whole site

**Standard:** WCAG 2.1 AA | **Date:** 30/12/2026 | Made-up data, Chrome only. This is an engineering check, not an outside audit.

**Issues found:** 13 | **Critical:** 0 open | **Major:** 0 open | **Minor:** 1 open

## Findings

| # | Issue | Criterion | Severity | State |
| --- | --- | --- | --- | --- |
| 1 | Faded names and "not active today" had contrast 3.5-3.7:1 | 1.4.3 | Major | Fixed: quiet text and a dashed line |
| 2 | Headings jumped from level 1 to 3 on four pages | 1.3.1 | Minor | Fixed |
| 3 | The hidden drawing of a pie chart was announced as unnamed pictures | 1.1.1 | Minor | Not an issue: the drawing is hidden, the numbers are beside it |
| 4 | A chosen table cell lost the focus for a moment, so the first arrow could be lost | 2.1.1, 2.4.3 | Major | Fixed: the button is never rebuilt |
| 5 | Small windows opened at the end of the page without taking the focus, and Escape did not close them | 2.1.1, 2.4.3 | Major | Fixed for all of them in `components/common/Pop.tsx` |
| 6 | A link with a button inside it: two stops for one action | 4.1.2 | Minor | Fixed: `LinkButton.tsx` |
| 7 | The filter button in the people table had no name | 4.1.2 | Major | Fixed |
| 8 | The close button of dialogs was named in English | 3.1.2, 4.1.2 | Minor | Fixed |
| 9 | Fields with an error were not tied to its text | 3.3.1 | Major | Fixed: `aria-invalid`, `aria-describedby` |
| 10 | An error stayed after the field was corrected | 3.3.1 | Minor | Fixed |
| 11 | The colour picker opened below the screen | 2.1.1 | Major | Fixed |
| 13 | Icons inside many buttons could be read in English beside the text ("plus") | 1.1.1, 4.1.2 | Major | Fixed: decoration is hidden, the text speaks |
| 12 | Bottom bar labels are 12px on phones narrower than 380px | - | Minor | Open: five items must fit in 320px. The text still grows with the browser's zoom |

## Contrast

Since 30/12/2026 the default look is a 1:1 copy of the original, whose teal does not reach AA (white on #26BFBF is 2.2:1). This is open by the owner's decision
(`compliance.md`, A1). The high-contrast mode was measured on the real background of every visible text (`planner-fe/tests/browser/a11y.js`), and the palette is checked in `tools/palette.mjs`, which runs in `npm run verify`.

## Keyboard

| Element | Enter / Space | Escape | Arrows |
| --- | --- | --- | --- |
| Assigning on the board | Picks a person, then a card | Cancels the choice | - |
| Table cell | Opens the menu, focus on its first item | Closes, focus back on the cell | Move between cells. Ctrl+C / X / V / Z / Y and Delete work |
| Duty cell, table cell, user menu | Opens, focus inside | Closes, focus back | - |
| Dialogs | - | Closes, focus back | - |
| New personal task | Saves and opens the next one | Cancels only the task | - |

## Not checked here (a person is needed)

- A screen reader (NVDA with Hebrew) and a phone reader. The names, roles and labels were checked in the code of the page only.
- Zoom of 200% was covered only by the narrow widths (768, 390, 320), not by eye on every page.
- An outside accessibility audit and the coordinator's details.
