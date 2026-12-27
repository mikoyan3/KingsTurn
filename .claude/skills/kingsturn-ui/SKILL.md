---
name: kingsturn-ui
description: Conventions for building KingsTurn frontend UI with shadcn/ui, Tailwind, TanStack Table/Query, Recharts and react-chessboard. Use whenever adding or changing a screen, component, table, chart or the chessboard in frontend/.
---

# KingsTurn UI conventions

Stack (ADR-0014): **shadcn/ui** (Radix primitives + Tailwind CSS), **TanStack Query** for server state,
**TanStack Table** for tables, **Recharts** via shadcn's chart components, **react-chessboard** (MIT).
Product decisions: `docs/thesis/product-design.md`, and research design §33 for look and words, which is newer
and wins over it. Where this file differs from them, they win; correct this file in the same PR.
Vocabulary: `CONTEXT.md` (use its terms in code, API and docs: Experiment, Agent, Harness version, Turn,
Strike…; on screen see "Words on screen").

## Words on screen (product design §11, §11.15; research design §33.3)

The reader has basic chess and AI knowledge. Plain words come first; the exact term is one focus or tap away.

- **A Harness version is an "AI setup" on screen** (page name, headings, labels, options, messages). Code,
  routes (`/harnesses`), the API and the thesis keep "Harness version".
- **An Agent is shown as its Model and setup** ("gpt-4.1-mini · baseline v1"), not by its stored name alone.
- **Sentence case:** a capital only at the start of a heading, label, button or sentence. Glossary terms are
  lower case inside a sentence on screen: "6 of 10 games played", "3 turns behind the real game", "Your
  experiments", "Stop after the current game". Names keep their spelling: Model names, AI setup names,
  "KingsTurn".
- Use Final mix's words where it has them: "Watch the game", "See the match", "illegal try", "The referee is
  reviewing the game".
- Other `CONTEXT.md` terms stay where a reader can follow them (Experiment, Game pair, Spending cap, Opening
  suite, Price table, Tier). Where a plain word replaces one, wrap it in `Term`
  (`shared/components/Term.tsx`): `<Term exact="Tool-call protocol" note="…">How it asks for tools</Term>`;
  "illegal try" opens "Exact term: Illegal move attempt". A lower-cased term ("game" for Game) needs none.
  The tooltip opens on keyboard focus, mouse hover and tap; never use a hover-only tooltip or a `title` for a
  term. A sorting column heading is a button already, so it cannot hold a `Term`.
- **An answer that is there stays.** When a later read fails, keep showing the last data; show the error only when
  there is none (`if (!query.data) …`, never `isError` first). See research design §37.
- **States say what to do next.** Loading: `role="status"`, "Loading the …". Error: `LoadError`
  (`shared/components/LoadError.tsx`): "… could not be loaded[: reason]. Check that the API is running, then
  reload the page." Empty: what is missing and where to start (a link when there is a page for it).
- **Form errors stand at their field:** a visible message under the field, `aria-invalid`, and the field
  pointing at the message with `aria-describedby`, as `Field` (`features/harness-versions`) does. Not with
  `aria-errormessage`, which some screen readers don't read out. A summary ("Still needed: …") may sit at the submit button as well.
- **Money before spending:** any form that creates or queues Games shows the estimate against both Spending
  caps and what each has spent (`EstimateLine`) before its button is pressed.
- Raw data and real names (Tools, deployments, JSON) sit behind "Technical details" or in a `Term`.
- Code, the API, tests' fixtures, the docs and the thesis keep the capitals and terms of `CONTEXT.md`. Tests
  query the words the screen shows.

## Layout: feature folders

`frontend/src/` is organised by feature (ARCH-2; map in `docs/architecture/README.md`):

- `app/`: `main.tsx`, `App.tsx` (providers, routes), the app shell, API status.
- `features/<feature>/`: everything one feature owns: its screen (`<Name>Page.tsx`), its API hooks
  (`api.ts`, or `api/` when there are several), `components/`, helpers, and the tests next to the code
  they test. Today: `home`, `games`, `harness-versions`, `queue`, `experiments`, `models`,
  `spending`, `compare`, `how-it-works`.
- `shared/`: the fetch client (`api/client.ts`), the generated API contract (`api/contract.ts`),
  `lib/format.ts`, `lib/utils.ts`, the `Page` layout (`components/Page.tsx`) and the shadcn
  primitives (`ui/`).
- `test/`: setup, the MSW server (`server.ts`), shared fixtures (`fixtures/`, one per API resource),
  opening the app (`openAt.tsx`) and faking the timers (`fakeTimers.ts`).

Rules:

- Each feature has an `index.ts`: its only public surface. Export only what other code uses.
- Outside a feature, import `@/features/<name>`, never a file inside it. Inside a feature, use relative
  paths. `no-restricted-imports` in `eslint.config.js` enforces this, so lint fails otherwise.
- Load the board and chart libraries on demand only: `games` through `lazy(() => import(...))`, a part with a
  chart the same way (`WhoIsAhead`, `PlayQuality`), each in a `ScreenErrorBoundary` (#214). CI checks the built page.
- No import cycles between features. A new screen is a new feature folder, wired into `app/App.tsx`.
- Move code to `shared/` only once a second feature needs it (ARCH-6).
- Lint, types and format are gates (#158): `npm run lint` (type-aware `strictTypeChecked`, the `jsx-a11y-x`
  recommended rules, then knip for unused files, exports and dependencies), `npm run typecheck`
  (`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`) and `npm run format:check` all pass. Fix a finding; don't disable a rule
  for a file. A label for a custom control (a shadcn `Switch`, say) uses `htmlFor` and the control's `id`.

## Tests

- Render the page with `openAt(address)` (`src/test/openAt.tsx`), or the component inside a
  `QueryClientProvider` with `testQueryClient()`, and query by role and label (CODING_STANDARDS TEST-3).
- The network is MSW (`src/test/server.ts`): the default handlers serve a healthy API, an idle queue,
  the Experiments and two Harness versions. Override only what the test needs with
  `server.use(http.get(...))` from `msw/http`; never stub `fetch`. An unhandled request fails.
  `recordRequests()` lists the requests sent, e.g. to prove one was not.
- Fixtures are typed and live in `src/test/fixtures/`, one file per API resource. Read a list item
  with `nth(list, i)` (`shared/lib/nth.ts`), not a cast. A Game in play is `runningAfter(turns)`.
- No real timers: no `setTimeout` or sleeps. Polling runs on fake `setInterval` (`fakePollTimers()`)
  advanced by the feature's exported poll constant (`GAME_POLL_INTERVAL_MS`, `QUEUE_POLL_MS`); otherwise wait on
  something observable (`findBy…`, `vi.waitFor`). One behaviour per test.
- A test file that renders something loaded with `lazy()` preloads that module in `beforeAll`
  (`beforeAll(() => import('./components/WhoIsAhead.tsx'))`), including a chart behind a second `lazy()`
  inside an already preloaded feature (`WinningChancesGraph`). Otherwise the first test to draw it
  transforms Recharts inside its 5 s `findBy…` budget and fails under a busy full run (#270). Never
  raise the budget instead.
- Playback runs on `setTimeout`, so its tests call `fakePlaybackTimers()` (`GameViewerPlayback.test.tsx`).
  Then Testing Library's async helpers hang (they wait on a real `setTimeout(0)`): use `fireEvent`
  instead of `userEvent`, `vi.waitFor({ interval: 1 })` instead of `findBy…`, and
  `act(() => vi.advanceTimersByTimeAsync(ms))` to let time pass.
- Every test runs with reduced motion (`src/test/matchMedia.ts`): it reads the settled screen, and a
  count on `requestAnimationFrame` would stall under the faked timers. A test of the motion itself
  calls `setPrefersReducedMotion(false)` (`useCountedNumber.test.tsx`).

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
- Forms validate before sending, as R-11 of the coding standards says; `features/harness-versions/draft.ts` is an
  example.
- In-progress Games are polled: `refetchInterval` 2000–3000 ms while the Game is running, off when it
  has ended (product design §3).

## Tables

- Use the shadcn data-table pattern on TanStack Table: column definitions in a separate file, sorting
  on numeric columns, tabular numbers (`tabular-nums`). Every list renders through the shared
  `DataTable` (`shared/components/DataTable.tsx`, with `label` naming the table); a feature only
  defines its columns, as `features/experiments/components/experimentColumns.tsx` does, with
  `createColumnHelper<DataTableFeatures, Row>()` and typed as `DataTableColumns<Row>`
  (`shared/components/dataTableFeatures.ts`, the one feature set: sorting). It is
  **TanStack Table v9**: features are opt-in (`tableFeatures({ rowSortingFeature, … })`), `sortFn`
  (not v8's `sortingFn`), and `<table.FlexRender>`. Most examples online are still v8. A column's
  rendering (row header, cell classes) goes in its `meta` (`shared/components/columnMeta.ts`), not
  in id checks in the table component. Sortable
  headers are buttons, and the `<th>` carries `aria-sort`.
- Rates are shown per 100 moves or per 100 Turns, labelled with the unit.
- A missing number is a dash with its reason ("not judged yet", "price not known"), never `0`. Ratings stand only
  beside Ratings of the same Experiment: Compare (#223), which spans Experiments, shows none.
- Mark a difference by more than colour: say "differs" in words, or mark a line "≠" (Compare, #223).
- Heatmaps (Agent × Tool) are tables with a colour-scaled cell background, not charts. "Not offered" is never 0 (#219).
- Name a Tool with `toolName` (`shared/lib/toolNames.ts`); its real name goes in a tooltip. Which Tools exist comes from the
  API (`useTools`), never from a list in the frontend (#220).

## Charts

- Use shadcn `ChartContainer` + Recharts. Colours come from chart tokens.
- Every chart must be exportable as SVG for the thesis, and has a title, axis labels with units, and a
  legend when there is more than one series.
- Custom points that take focus: keep the chart's data and props constant (Recharts rebuilds the points
  when they change identity), pass the selection through a context, and set `accessibilityLayer={false}`
  when the points are buttons (`WinningChancesGraph`).
- Title a graph with its finding: a rule in `features/experiments/findings.ts`, passed as `ChartFigure`'s `finding`;
  `title` says what it shows. Agents keep `agentColour` in charts; lines of one colour differ in dashes (#218).
- A move class's symbol on its own colour uses `--on-move-<class>`, never the theme's text colour.
- Read the `dataviz` skill before designing a new chart.
- Recharts never reaches a screen that draws no chart: a chart inside a feature that another screen
  loads for something else is itself loaded with `React.lazy` (the verdict's `WinningChancesGraph`:
  Home loads the games feature for its board only). `HomePage.test.tsx` guards it.

## Chessboard

- Wrap react-chessboard in one `GameBoard` component (`src/shared/components/`, loaded on demand only); screens never use the
  library directly.
- Final mix's look (product design §11.20): blue squares (`--board-square-*`), 10px corners, no coordinates.
  Marks: last move = only the solid arrow in the Agent's Model colour that stops at the new square's edge
  (`moveMark`), no square colour; Illegal move attempt = a `--board-illegal-try` line with an X at the target
  (our overlay); Referee best move = green arrow, off by default. Frames: `frame="viewer"` / `"home"`.
- Only the Move being played slides (`moveMark.animate`, 550ms, a 1.7s ghost, the captured piece fading); a
  stepped-to or chosen position appears at once. With reduced motion (`useReducedMotion`, `shared/lib/`) nothing
  slides, draws, fades or pulses (product design §11.2).
- A small, still picture of a position is a `BoardThumbnail` (SVG from the FEN, ADR-0014 amendment), never a
  `GameBoard`: a screen with only thumbnails must not load react-chessboard (`ExperimentOverview.test.tsx`).
- A Turn is shown in plain words first (`features/games/steps.ts`): the Model's words labelled
  "Reasoning" or "Message" ("Explanation" only for text a Harness asks for), then one step per tool
  call with the Tool's answer. A new Tool gets its wording there; an unknown one keeps its real name.
  Raw data stays behind "Technical details".
- The viewer's pace lives in `features/games/playback.ts` (pure phases) and `usePlayback.ts`; never
  slow the Agents or the polling to pace the screen.
- Move classes use fixed symbols: Great `!!`, Best `★`, Good (none), Inaccuracy `?!`, Mistake `?`,
  Blunder `??`. Do not invent others. After a Move use `ClassMark` (`features/games`): the symbol in the
  text colour over a bar in `--move-<class>`; those colours are too dark or pale for text. In code a
  class's colours are `MOVE_CLASSES[c].colour` and `.onColour`, never a variable name built from the class.

## Layout and accessibility

- Desktop-first (laptop width and up). No mobile layout.
- A screen that must not scroll (the Game viewer) marks its root `data-fit-screen` and uses the `fit:`
  variant for its large-window layout; without `fit:` it is an ordinary scrolling page (#212).
- Details that should stay beside the content go in a non-modal `Sheet` (`DetailsDrawer`, Final mix's 440px drawer
  with its own close button, product design §11.22); a part of it that starts closed is a `Disclosure`.
- Keyboard: ← / → step through moves in the Game viewer. Every interactive element is reachable by
  keyboard and has a visible focus ring.
- Meet WCAG 2.1 AA contrast. Never rely on colour alone: move classes always show their symbol.

## Look at it before you show it

1. Open the changed screen in the browser in both themes, at a laptop size and at the smallest window it
   supports, beside its reference picture when it has one. Use it the way a reader would: click, step, drag,
   Tab. Fix what you see.
2. For a new screen, or a new picture in the How it works scene, give the screenshots and the reference to
   one fresh subagent and ask it to criticise them like a picky designer. Fix what you agree with.
3. Two rounds at most. Then show the owner, and say what still differs from the reference.

## Formats

- Dates in the UI: **DD-MM-YYYY** (e.g. 03-12-2026), with times as 24-hour HH:mm. Use one shared
  formatter in `src/shared/lib/format.ts`. API values arrive as ISO 8601 and are only reformatted for display.
- Money: USD, 4 decimals per Turn, 2 per Game. Large numbers grouped (1,234,567).

## Other skills

- `frontend-design` or `ui-ux-pro-max`: visual direction for a new screen.
- `dataviz`: before any new chart.

## Theme (product design §9 and §11)

The reference look is "Final mix" in `docs/thesis/prototypes/2026-12-ui-redesign.html`. It wins on look and
words, except for what research design §33 keeps, such as the app's own text and control sizes (§33.4).
Behaviour follows the docs.

- **Switching:** the app opens dark; the reader chooses light, dark or system with the switch in the
  top bar (`src/app/theme/`). Dark tokens apply under the `dark` class on `<html>`, so write `dark:`
  variants as usual. Never read `prefers-color-scheme` in a component: only "system" follows it.
- **Tokens live in `src/index.css` only.** The light set is the first `:root` block (chart exports
  read it), the dark set is `.dark`. Components use tokens, never raw colours.
- **Light:** off-white background (`#FAFAF7`), near-black text, white primary buttons, an orange
  accent (`#B9400C` for marks: focus ring, switches; secondary buttons are glass tinted with the
  dark theme's `#F97316`). Glows as bold as in dark. No royal blue (the owner's choice, #208).
- **Dark:** deep purple-blue background (`#141833`), not black. Strong radial glows, blue top-left
  and orange bottom-right. White text, warm orange accent (`#F97316`).
- **Fonts** (bundled from npm, never loaded from another site): `font-heading` Bricolage Grotesque
  (h1–h3 get it automatically), `font-sans` Hanken Grotesk for text, `font-scoreboard` Barlow
  Condensed only on scoreboards.
- **Surfaces** (Final mix, #251): `glass-panel` with `p-5.5` (22px) for each block of a screen, 20px
  (`gap-5`) between panels; add `panel-hover` to a panel that opens something (lighter fill, border,
  4px lift). `Page` gives the h1 only: it puts nothing around the whole page, so each block that needs
  glass is its own panel. Pages are up to 1384px of content (`AppShell`). `glass-bar` for the top bar,
  `glass` for status chips, `nav-current` for the current page, `glass-selected` for a selected choice.
  Menus and popovers over content use a near-opaque `bg-popover/95` so text behind never shows through.
- **Buttons** are pills with one thin edge (`Button`). `default` is the main one (light: white;
  dark: Final mix's orange); `outline` and `secondary` the plain one (light: orange-tinted glass;
  dark: white 8%); `glass` a plain status chip. A toggle sets `aria-pressed` and turns white by
  itself; don't switch its variant. The colours are the `--button-*` tokens. Text is always the
  foreground colour: white on orange fails AA.
- **Controls:** shadcn `Switch`, `Input`, `Textarea` and `NativeSelect` already have Final mix's look
  (42×24 switch, 12px fields). A range is `Range` (`shared/components`) with a word under each end; a
  warning is `Warning` (a note); a short confirmation or refusal is a toast: `useToast()` (announced as
  a status, gone after 2.6 s; a sentence passes a longer time).
- **Focus:** every control shows a 3px outline 2px away (`--focus`: white in dark, `#141833` in light).
  A control with `outline-none` adds `focus-outline`; a card whose covering link takes the focus uses
  `focus-outline-within`; a control inside a scrolling strip, where an outside outline is clipped,
  `focus-outline-inset`. Never a `focus-visible:ring-*`.
- **Model fills** (scoreboard slabs, badges): `bg-model-<m>-fill` with `text-model-<m>-fill-text`, a
  second Agent's `-tint-fill` / `-tint-fill-text`; the same in both themes (research design §33.5). A
  Model's badge is `ModelBadge` (`shared/components`); a spent share of a cap is `SpendMeter`.
- **A few rows don't make a table** (research design §33.18): three Models are cards with key–value
  rows (`<dl>`, a line above each row, the key muted), and a breakdown is Compare's bar rows, each
  with its number in text. A list that grows (Experiments) stays a `DataTable` in a glass panel.
- `Page` takes `subtitle`: one muted line under the h1 saying what the page is for.
- **Contrast on glass:** text must reach 4.5:1 over the lightest real background behind it, which is
  the middle of a glow, not the plain page. The measured values are in the comment at the top of
  `index.css`; re-measure when a token, a glow or a glass opacity changes.
- **Model colours:** each Lineup Model has one colour everywhere, never a side colour (Agents swap
  sides): `--model-gpt` (gpt-4.1-mini, blue), `--model-llama` (orange), `--model-oss` (gpt-oss,
  teal), `--model-other` for anything else. A second Agent of the same Model gets the `-tint`. Map a
  Model to its token only with `agentColour` (which picks the tint) / `modelColour` (`src/shared/lib/modelColours.ts`;
  Tailwind: `bg-model-gpt`, `text-model-oss-tint`, ...). Always show the
  Agent's name with its colour (light-theme tints are below 3:1); a word or icon, not the colour,
  says who plays White. Validate any change with the `dataviz` validator in both themes.
- **Top bar:** one link per page with an icon and a name; add a new page to `SCREENS` in
  `AppShell.tsx`, with a 24-unit line icon in `app/navIcons.tsx` (Final mix's style: stroke 1.8,
  drawn at 16px). The Game queue and the theme switch stay at its right end on every page.
- **Motion** (product design §11.17, §11.30): panels glide (React `ViewTransition`), numbers count, bars
  grow, blocks rise in, lines draw themselves, the glows lean toward the thinking side, and nothing else
  moves without a reason. A number that changes counts with `useCountedNumber`
  (first render at once; whole steps; a match score through `CountedMatchScore`). A bar grows from its
  start with `origin-left animate-grow-x`. A new screen built on `Page` rises in by itself; a screen of
  its own puts `rise-in-children` on its root, a list of tiles on the list. A small line or graph takes
  `draw-in`. A screen that shows a thinking Agent leans the glows with `useGlowLean`
  (`shared/lib/glowLean.ts`). Every animation stops under `prefers-reduced-motion`:
  `motion-reduce:` variants in CSS, `useReducedMotion()` in code, or `useMotionClass(...)`, which leaves a motion class off.
  The exception is How it works, whose own pill decides over the system's setting: the page hands its answer down as
  `reducedMotion`, and none of its own animations asks the system itself (How it works design 4.4, 11.4). The
  exception is the shared `Button`, whose press effect still follows the system through `motion-reduce:`.
- Chart exports always render with the light theme.
- Keep accent colours apart from move-class and chart series colours, so meaning never depends on the
  theme.
