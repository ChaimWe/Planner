# Planner - working rules

- Read `docs/compliance.md` before any change. **Every plan ends with "Iron rules touched: <ids>"** or "none". A new cookie, stored field, third-party script, font, icon, image, form, or text shown to other people always touches at least one.
- UI follows `docs/ui-rules.md`. Colours, sizes and shadows come only from `planner-fe/src/theme/tokens.css`. They copy the original site; `tools/palette.mjs` checks their contrast.
- No new library without the owner's approval. `npm run licenses` must pass.
- Folders are described in `docs/architecture.md`. Server source is in `planner-be/src`: `routes/x.routes.ts`, `controllers/x.controllers.ts`, `services/x.service.ts`, `models/x.model.ts`, one subject per file. Site: `src/pages/Name/Name.tsx`, `src/components/Name/Name.tsx`, each with its own css module; a page never borrows another page's css. Scripts run by hand go in `scripts/`, tests in `tests/`.
- Who may do what is decided in one server file, `planner-be/src/utils/policy.ts`. The site only hides what the server would refuse.
- Behaviour never depends on a Hebrew title: use the shift's `system` code.
- Work with made-up data only. Never connect to the organisation's servers.
- Prettier decides how the code looks (`npm run format`), ESLint looks for mistakes (`eslint.config.js`). A rule is turned off only for one line, with the reason written above it.
- Before finishing: `npm run verify`, then look at the changed page at phone, tablet and desktop width (`planner-fe/tests/browser/sizes.js` measures eight widths), light and dark.
- Code, docs and commits in English. The site is in Hebrew, right to left.
