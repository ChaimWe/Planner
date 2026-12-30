# Design: five concepts, comparison, choice

The rules (`ui-rules.md`, 1.2) ask for five concepts and an approval. The owner approved everything in advance for this build, so
the comparison is written here and the recommended concept was built without waiting.

**Who and what:** team leads fill two weeks of shifts, many times a day, mostly on a computer. Workers check "what is mine" on a
phone. Managers scan many teams. The main act is putting a person on a shift; the main question is "who is missing".

| | 1. Teal workboard | 2. Dense console | 3. Paper planner | 4. Glass panels | 5. Dark control room |
| --- | --- | --- | --- | --- | --- |
| Idea | The old look, cleaned: pale teal ground, white cards, colour only from the shifts | A spreadsheet first, everything in one grid | A printed duty roster: ruled lines, serif titles | Translucent layers over a gradient | Black ground, bright status lights |
| Palette | #F0FBFB, #FFFFFF, #0B7A7A, #26BFBF, #14343D | #FFFFFF, #F3F4F6, #1F2937, #2563EB | #FBF9F4, #26231E, #A63D2F | #DDF4F4 at 60%, #0F4C5C | #0B0F0F, #26BFBF, #FFB703 |
| Type | Rubik 400-700 | Rubik 400/500, 14px | A Hebrew serif + Rubik | Rubik 300-600 | Rubik 500-700 |
| Layout | Rail at the start, board in the middle, tools at the end | Full-width grid, tools in menus | One column of days | Floating panels | Tiles |
| Components | Flat cards, 5-8px corners, one filled button | Cells, 0px corners, text buttons | Lines instead of cards | Blurred cards, 20px corners | Outlined tiles |
| For | People already know it; shift colours stay readable; works on a phone | Most data per screen | Calm, prints well | Striking | Good at night |
| Against | Less striking | Hard on a phone, hard for a new worker, under 16px | Weak for drag and status | Contrast and speed suffer | Tiring by day, shift colours clash |
| Usability | 9 | 7 | 6 | 5 | 6 |
| Looks | 8 | 5 | 8 | 8 | 7 |
| Accessibility | 9 | 6 | 8 | 4 | 7 |
| Fit | 10 | 7 | 5 | 4 | 5 |
| Speed | 9 | 9 | 9 | 5 | 9 |
| Upkeep | 9 | 8 | 7 | 5 | 7 |
| **Average** | **9.0** | 7.0 | 7.2 | 5.2 | 6.8 |

```
1. workboard            2. console             3. paper            4. glass             5. control room
[tools][ days  ][rail]  [==== grid ====]       | day ----- |       ( ) ( floating )     [#][#][#]
[     ][ cards ][    ]  [==============]       | day ----- |       (   panels    )      [#][#][#]
```

**Chosen: 1.** It is the only one that keeps the old DNA the owner asked for, and it wins on the main act: shift colours are the only
strong colours on the page, so a gap is seen at once. The dark concept lives on as the dark theme.

## 30/12/2026: the owner asked for a 1:1 copy of the original look

This replaces the parts of concept 1 that were new (deep teal, coverage bar, Rubik, Fibonacci palette). What a person sees is now taken from the source of the
original site and compared with it, screen beside screen, at 1440 x 810.

| Part | Now |
| --- | --- |
| Colours | The original's: #26BFBF on #F0FBFB, white cards, the original's ready colours for shifts. All in `planner-fe/src/theme/tokens.css` |
| Sizes | 14px text and 32px controls with a mouse, as in the original. Under 1200px, or with a finger: 16px and 44px |
| Letters | Noto Sans Hebrew, as the original names it. The file was missing from the source we have, so it was added from its open package and is served by us |
| Frame | The rail on the right (opened by the logo), the panel on the left with the team, the month, the filter and the people |
| Contrast | White on #26BFBF is 2.2:1. "ניגודיות גבוהה" in the personal menu changes the colours to ones that reach AA. It starts on by itself where the device asks for more contrast |

**Different on purpose:** icons come from `react-icons` because the original's picture files are missing; the dark theme is the original's own dark
variables, not the DarkReader library; phone sizes; names that were cut in the original are whole; page titles are read by a screen reader and
not shown; the open menu is 168px wide and not 150px, because five names were cut; a long name in a shift card takes two lines, and in a
column under 108px its square is 30px and not 40px; on the hours boards a shift name is always whole: in one line, in two, in smaller letters or
on its side, the first of these that fits (`src/hooks/useFitNames.ts`), and a short shift may grow down into free hours, with a dark line at its side
for its real length; where a block of a combined board has no room for "shift - teams", it shows the name of the shift alone and the teams come
back under the mouse and in focus; the board of several teams opens on 07:00 and not 08:00; the red label of a person who is not free, and the shifts beside a name in the side
panel, take two lines when they are long, and a card with such a label may be a little taller; pressing the square of a card or the head of a day replaces "שיבוץ מרובה".

## Motion (at most four on a page, 150-400 ms, transform and opacity only)

Skeleton then reveal; toast in and out; success check; error shake; the menu's morph; a shift on the hours board that opens under the mouse, as in the original
(200 ms, it also changes its width). Nothing else. All stop under
`prefers-reduced-motion`.

## Checking the colours

`node tools/palette.mjs` reads `tokens.css` and measures the contrast. It fails when a pair of the high-contrast mode is under 4.5:1 (text) or 3:1 (edges, charts).
