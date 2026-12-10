---
name: kingsturn-ui
description: Conventions for building KingsTurn frontend UI with shadcn/ui, Tailwind, TanStack Table/Query, Recharts and react-chessboard. Use whenever adding or changing a screen, component, table, chart or the chessboard in frontend/.
---

# KingsTurn UI conventions

Stack (ADR-0014): **shadcn/ui** (Radix primitives + Tailwind CSS), **TanStack Query** for server state,
**TanStack Table** for tables, **Recharts** via shadcn's chart components, **react-chessboard** (MIT).
Product decisions: `docs/thesis/product-design.md`. Vocabulary: `CONTEXT.md` (use its terms in UI text
and code: Experiment, Agent, Harness version, Turn, Strike…).

**Redesign agreed on 2026-12-10:** where this file differs from product design §11 (words on screen, theme,
fonts, board arrows, Results views), §11 wins. Update the rule here in the PR that builds the change.

## Layout: feature folders

`frontend/src/` is organised by feature (ARCH-2; map in `docs/architecture/README.md`):

- `app/`: `main.tsx`, `App.tsx` (providers, routes), the app shell, `ScreenErrorBoundary`, API status.
- `features/<feature>/`: everything one feature owns: its screen (`<Name>Page.tsx`), its API hooks
  (`api.ts`, or `api/` when there are several), `components/`, helpers, and the tests next to the code
  they test. Today: `games`, `harness-versions`, `queue`, `experiments`, `models`.
- `shared/`: the fetch client (`api/client.ts`), the generated API contract (`api/contract.ts`),
  `lib/format.ts`, `lib/utils.ts`, the `Page` layout (`components/Page.tsx`) and the shadcn
  primitives (`ui/`).
- `test/`: setup, the MSW server (`server.ts`) and shared fixtures (`fixtures/`, one per API resource).

Rules:

- Each feature has an `index.ts`: its only public surface. Export only what other code uses.
- Outside a feature, import `@/features/<name>`, never a file inside it. Inside a feature, use relative
  paths. `no-restricted-imports` in `eslint.config.js` enforces this, so lint fails otherwise.
- No import cycles between features. A new screen is a new feature folder, wired into `app/App.tsx`.
- Move code to `shared/` only once a second feature needs it (ARCH-6).
- Lint, types and format are gates (#158): `npm run lint` (type-aware `strictTypeChecked` and the
  `jsx-a11y-x` recommended rules), `npm run typecheck` (`exactOptionalPropertyTypes`,
  `noUncheckedIndexedAccess`) and `npm run format:check` all pass. Fix a finding; don't disable a rule
  for a file. A label for a custom control (a shadcn `Switch`, say) uses `htmlFor` and the control's `id`.

## Tests

- Render the page through `<App>` (or the component inside a `QueryClientProvider`) and query by role
  and label (CODING_STANDARDS TEST-3).
- The network is MSW (`src/test/server.ts`): the default handlers serve a healthy API, an idle queue,
  the Experiments and two Harness versions. Override only what the test needs with
  `server.use(http.get(...))` from `msw/http`; never stub `fetch`. An unhandled request fails.
  `recordRequests()` lists the requests sent, e.g. to prove one was not.
- Fixtures are typed and live in `src/test/fixtures/`, one file per API resource. Read a list item
  with `nth(list, i)`, not a cast.
- No real timers: no `setTimeout` or sleeps. Polling runs on fake `setInterval` advanced by the
  feature's exported poll constant (`GAME_POLL_INTERVAL_MS`, `QUEUE_POLL_MS`); otherwise wait on
  something observable (`findBy…`, `vi.waitFor`). One behaviour per test.

## Components

- Add shadcn components with the CLI from `frontend/`: `npx shadcn@latest add <component>`. Never
  hand-copy component code from the website. `components.json` points the CLI at `src/shared/ui/`.
- Generated primitives live in `src/shared/ui/`. Change them only for project-wide fixes. Build
  KingsTurn components by *composing* them in the feature's `components/` folder
  (e.g. `src/features/games/components/`).
- If the shadcn MCP server is configured, use it to browse the registry before writing a component that
  may already exist.
- Use theme tokens (`bg-background`, `text-muted-foreground`, `border`, chart tokens `--chart-1…5`).
  Never raw hex colours or arbitrary Tailwind colour values.

## Data

- All API data goes through TanStack Query hooks in the feature's `api.ts` (one hook per endpoint). Components do
  not call `fetch` directly.
- Response types and schemas come from the generated API contract (`@/shared/api/contract.ts`,
  ADR-0030): pass the schema to `getJson` / `postJson` / `sendJson` and name the type after the
  generated one (`export type Game = GameResponse`). Never write a response type by hand or cast a
  response. After a backend API change run `npm run generate:api` and commit `openapi.json` and
  `src/shared/api/generated/`; CI fails while they are stale. Fixtures in `src/test/fixtures/` are
  typed by the same types, and MSW's responses are parsed by the same schemas.
- Where a response is a bag of nullable fields whose combination depends on a status or outcome,
  narrow it at the feature boundary into a discriminated union derived from the generated schema
  (`omit` / `extend` / `unwrap`, as `features/games/api/game.ts` does for Game and Turn), and switch
  over it with `unreachable()` (`@/shared/lib/unreachable.ts`) in the `default` branch. Fixtures stay
  typed by the generated response types: they are what the API sends.
- Forms validate with the generated request schema (`zNewHarnessVersionRequest.safeParse`) before
  sending, and keep a number field's text so that an empty field is an error, never `0`.
- In-progress Games are polled: `refetchInterval` 2000–3000 ms while the Game is running, off when it
  has ended (product design §3).

## Tables

- Use the shadcn data-table pattern on TanStack Table: column definitions in a separate file, sorting
  on numeric columns, tabular numbers (`tabular-nums`). Every list renders through the shared
  `DataTable` (`shared/components/DataTable.tsx`, with `label` naming the table); a feature only
  defines its columns, as `features/models/components/lineupColumns.tsx` does, with
  `createColumnHelper<DataTableFeatures, Row>()` and typed as `DataTableColumns<Row>`
  (`shared/components/dataTableFeatures.ts`, the one feature set: sorting). It is
  **TanStack Table v9**: features are opt-in (`tableFeatures({ rowSortingFeature, … })`), `sortFn`
  (not v8's `sortingFn`), and `<table.FlexRender>`. Most examples online are still v8. A column's
  rendering (row header, cell classes) goes in its `meta` (`shared/components/columnMeta.ts`), not
  in id checks in the table component. Sortable
  headers are buttons, and the `<th>` carries `aria-sort`.
- Rates are shown per 100 moves or per 100 Turns, labelled with the unit.
- Heatmaps (Agent × Tool) and the head-to-head matrix are tables with a colour-scaled cell background,
  not charts.

## Charts

- Use shadcn `ChartContainer` + Recharts. Colours come from chart tokens.
- Every chart must be exportable as SVG for the thesis, and has a title, axis labels with units, and a
  legend when there is more than one series.
- Read the `dataviz` skill before designing a new chart.

## Chessboard

- Wrap react-chessboard in one `GameBoard` component (`src/features/games/components/`); screens never use the
  library directly.
- Arrow conventions: last move = square highlight; Illegal move attempt = red translucent "ghost"
  arrow; Referee best move = green arrow, off by default.
- Move classes use fixed symbols: Great `!!`, Best `★`, Good (none), Inaccuracy `?!`, Mistake `?`,
  Blunder `??`. Do not invent others.

## Layout and accessibility

- Desktop-first (laptop width and up). No mobile layout.
- Keyboard: ← / → step through moves in the Game viewer. Every interactive element is reachable by
  keyboard and has a visible focus ring.
- Meet WCAG 2.1 AA contrast. Never rely on colour alone: move classes always show their symbol.
- Run `design:accessibility-review` on new screens.

## Formats

- Dates in the UI: **DD-MM-YYYY** (e.g. 03-12-2026), with times as 24-hour HH:mm. Use one shared
  formatter in `src/shared/lib/format.ts`. API values arrive as ISO 8601 and are only reformatted for display.
- Money: USD, 4 decimals per Turn, 2 per Game. Large numbers grouped (1,234,567).

## Other skills

- `frontend-design` or `ui-ux-pro-max`: visual direction for a new screen.
- `design:ux-copy`: button labels, empty states, error messages.
- `dataviz`: before any new chart.

## Theme (product design §9)

- **Light:** off-white background (around `#FAFAF7`), near-black text, **royal-blue** accent (around
  `#2F5BEA`).
- **Dark:** not pure black. A deep purple-blue background (around `#141833`) with soft radial glows,
  blue top-left and orange bottom-right, both low opacity. White text, **warm orange** accent (around
  `#F97316`).
- Define all of these as shadcn CSS variables in one place. Components use the tokens only. The hex
  values are starting points to tune.
- **Glass buttons:**
  - a translucent background (dark: white about 8%; light: white about 60%);
  - `backdrop-blur` about 12px;
  - a 1px border (dark: white about 15%; light: black about 10%);
  - primary buttons add an accent tint of about 15–20%.
- **Contrast on glass:** button text uses the foreground colour, not white on orange (white on orange
  fails AA), and must reach 4.5:1 on the real background behind it.
- Chart exports always render with the light theme.
- Keep accent colours apart from move-class and chart series colours, so meaning never depends on the
  theme.
