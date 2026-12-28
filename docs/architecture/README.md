# Architecture overview

Current-state description of the system, structured after [arc42](https://arc42.org) (trimmed) with
[C4](https://c4model.com) diagrams in Mermaid. It is updated in the same PR as the code it describes.
Decisions and their rationale live in [`../adr/`](../adr/); this page describes *what is*, not *why*.

## 1. Goals

KingsTurn lets a researcher configure **Agents** (Model × Harness), make them play **Games** in
**Experiments**, and compare them on results, move quality, legality, cost and latency.

Quality goals, in priority order:

1. **Reproducibility** — every Game of an Experiment is fully traceable (Agent/Harness versions, prompts,
   tool calls, seeds).
2. **Extensibility** — adding a Provider, Tool or metric touches one adapter, not the core.
3. **Cost control** — token spend is bounded per Turn (Turn budget), per Experiment and globally
   (Spending caps, ADR-0027), and visible.
4. **Usability** — results are explorable in the UI without SQL.

## 2. Constraints

- Azure for Students subscription; allowed regions limited by policy (see ADR-0003).
- Languages: Python + TypeScript (ADR-0002). Containers everywhere (local and cloud).

## 3. Context (C4 level 1)

```mermaid
flowchart LR
    researcher([Researcher]) -->|configures Experiments, queues Games, explores results| kt[KingsTurn]
    kt -->|prompts + tools| providers[(AI providers<br/>Microsoft Foundry, others)]
    kt -->|evaluates positions| engine[[Chess engine<br/>Stockfish]]
    gh[GitHub] -->|CI/CD| azure[(Azure)]
    azure -.hosts.- kt
```

## 4. Containers (C4 level 2)

```mermaid
flowchart TB
    subgraph Azure["Azure (francecentral)"]
        web[Web<br/>nginx: React SPA + /api proxy<br/>Container App, public]
        signin{{Microsoft Entra sign-in<br/>named accounts only}}
        api[API<br/>FastAPI, Stockfish Referee<br/>Container App, internal only]
        runner[Game runner job<br/>Game worker + Stockfish Referee<br/>Container Apps Job, event-driven]
        migrate[Migration job<br/>Container Apps Job, started by CD]
        kv[Key Vault]
        ai[Microsoft Foundry<br/>model deployments]
    end
    db[(PostgreSQL<br/>Flexible Server<br/>polandcentral)]
    browser([Browser]) -->|HTTPS| signin --> web
    web -->|/api/* HTTP inside environment| api
    api -->|queues Games, reads results| db
    db -.->|game_runner_demand starts it| runner
    runner -->|claims a Game; traces, Evaluations| db
    runner -->|model calls| ai
    runner -->|MCP tools, in-process per Turn| runner
    migrate -->|Alembic, before each rollout| db
    api & runner & migrate -.secrets.-> kv
```

`POST /api/games` and `POST /api/experiments/{id}/game-pairs` only queue Games (ADR-0019). The Game
worker claims and plays them one at a time, then has the Referee evaluate each finished Game. In Azure
the worker is hosted by the **Game runner job** (ADR-0034): Azure reads the view `game_runner_demand`
every 30 seconds and starts an execution when a Game waits, which plays one Game and exits. Locally the
API process hosts the worker as a background task. PostgreSQL lives in `polandcentral` because the B1ms
tier was not available in France Central.

Both the sign-in and the Game runner job exist since 2026-12-10
([portal guide](../guides/azure-portal-setup.md), Parts 6 and 7).

The browser only ever talks to one origin (the web app); nginx forwards `/api/*` to the API, so there is
no CORS configuration and the API is not exposed to the internet. Container Apps' built-in sign-in
guards that origin (ADR-0013) and leaves only `/api/health/database` open, for CD. KingsTurn has no login
code and never reads the `X-MS-CLIENT-PRINCIPAL*` headers the sign-in adds: anything inside the
environment can call the API directly and forge them.

Locally the same containers run via `docker compose`: `web` (Vite dev server, proxies `/api`), `api`, `db`,
plus `web-prod` and `api-prod` (the runtime images deployed to Azure) under the `prod` profile; see
[local development](../guides/local-development.md).

## 5. Building blocks

### Backend

```
backend/src/kingsturn/
  composition.py the composition root: AppDependencies (Model client, Referee, ... from settings),
                 the SQL repositories, the Clock and the Game worker; shared by the two hosts below
  main.py        the API: create_app(settings, AppDependencies) installs the routers and the Problem
                 Details handlers, and runs the Game worker in its lifespan unless
                 KINGSTURN_GAME_WORKER_ENABLED is false
  runner.py      the Game runner job: plays one queued Game and exits (#35)
  config.py      Settings from KINGSTURN_* environment variables
  observability.py  JSON logging, RequestIdMiddleware (#47)
  domain/        pure, no I/O (python-chess only).
                 chess_rules: reading moves (Illegal move kinds, Notation mismatch), endings, replay;
                 board_facts: what the Observe and Calculate Tools report (material, repetitions,
                 attackers); sides: how a side is named;
                 games: GameStatus, GameSeats, GameEnding, schedule_game_pairs / schedule_round_robin;
                 turns: the Turn record and its trace (TurnOutcome, ToolCallValidity,
                 InfrastructureEventKind), start_turn;
                 harness: Harness version, Agent (and agent_name), Turn budget, the Turn message;
                 harness_diff; experiments: GameCounts and the Experiment status they give;
                 text_tool_calls: the `text` Tool-call protocol's parser; pricing: Price tables;
                 spending: the Spending caps check and cost per Move (#33); opening_suite; opening_book (parses and looks up);
                 referee: Referee settings; move_quality: Move quality metrics v1;
                 evaluations: the Evaluation set of a Game; ratings: Bradley-Terry Ratings with
                 the virtual-draw prior and the Game-pair bootstrap (#31); game_phases (opening,
                 middlegame or endgame of a position, #32)
  application/   agent_loop (one Turn), model_call_recording (one model call's trace records),
                 text_protocol (what the Model is told under `text`), turn_tools (BoardTurnTools:
                 the Tool functions, each returning a Tool call outcome), tool_call_outcome (the
                 five outcome types); game_runner (the play loop of one Game), game_lifecycle (the
                 Game lifecycle: claims, Turns, closing a Game for a reason, the orphaned-Game sweep,
                 its PGN), game_worker (schedules, polls, logs; plays queued Games, then evaluates
                 them); game_queue (queueing Games and Game pairs, with seeds and idempotency keys),
                 spending_guard (may the next queued Game start?), game_evaluation (GameEvaluator:
                 a finished Game judged by the Referee), harness_versions (preview, new version),
                 tool_sets (the Tools served, and the presets with their Tools);
                 experiments (creating an Experiment, reusing or creating its Agents; the
                 pre-start estimate before it exists, #30); experiment_results (an Experiment's
                 leaderboard and head-to-head matrix, #31; per-phase Accuracy, tool use, tool
                 sequences, Illegal attempts by move number, #32); spending_report (the Spending
                 screen and an Experiment's Cost tile: where the credit went, #33);
                 export_bundle (an Experiment as one zip, #34), with export_configuration (its
                 experiment.json) and export_rows (its CSV and JSONL columns); annotated_pgn (a Game
                 as PGN with Evaluations and move classes, #34);
                 game_read_model (the Game read model: a Game with its Turns and their trace, read
                 back with its totals, #105);
                 ports/: model_client (ModelClient, async, ADR-0015), tools (ToolServer, ToolSession,
                 TurnTools), games (ConfigurationRepository with list_experiments returning
                 ExperimentReadModel, #106; GameRepository with read_game returning the read model;
                 GameQueue; SpendRepository, the spend the Spending caps read), evaluations
                 (EvaluationRepository), harness_versions (HarnessVersionRepository), experiments
                 (ExperimentRepository: add_experiment, agents_for, list_games, #30;
                 list_game_details, #217),
                 experiment_results (ResultsRepository: what results are computed from, #31),
                 spending (SpendBreakdownRepository: the stored cost by Model, and by Game and Agent
                 in one statement, #33), referee
                 (Referee), clock (Clock), worker_lock (WorkerLock: one worker at a time, #35),
                 pages (UnknownCursor: lists read a page at a time),
                 json_value (JsonValue / JsonObject)
  adapters/
    http/        FastAPI routers, all under /api: health, games (Experiments; start and read a Game:
                 the Game read model as JSON), queue (Game pairs, their estimate, the queue status,
                 stop and resume), evaluations (evaluate a Game, list its Evaluation sets),
                 harness_versions (list, read, preview, new version, diff, export), tool_sets (the
                 Tools a Harness version can offer, and the presets, #143, #220), results (an
                 Experiment's leaderboard and head-to-head matrix, #31), spending (the Spending
                 screen's `/spending` and the Cost tile's `/experiments/{id}/cost`, #33), exports (the
                 Export bundle `/experiments/{id}/export` and a Game's `/games/{id}/pgn`, #34).
                 game_responses.py: the response models of games, queue and harness_versions (#165).
                 dependencies.py: repositories, clock, Model client and Referee as typed Depends
                 providers, the only reader of app.state (#150); no persistence tables are imported
                 (ADR-0022). problems.py: every error as RFC 9457 Problem Details with a code
                 (ADR-0029). pages.py: `limit` / `cursor` and the `Link` header; idempotency.py:
                 the Idempotency-Key header (#166, ADR-0031).
                 Handlers are thin: validate, call one application function, respond; the rules
                 (e.g. queue_single_game's Experiment membership) live in the application (#164)
    providers/   Foundry ModelClient (one OpenAI-compatible endpoint for all Models; its HTTP
                 client is closed by the lifespan at shutdown, #164; foundry.py sends and retries,
                 foundry_wire.py holds the request body and how an answer is read)
                 + model-access check command (check.py)
    mcp/         KingsTurn MCP server (MCP SDK v2), one per Turn, served in-process;
                 also runs standalone over stdio (`python -m kingsturn.adapters.mcp`)
    engine/      StockfishReferee: the Referee port over python-chess UCI (#125, ADR-0023)
    opening_book.py  reads the vendored Lichess Opening book (opening_book_data/, ADR-0025)
    persistence/ database.py (SQLAlchemy engine, the one session factory, health), orm.py and
                 tables.py, Alembic migrations (in-package), seed.py: seeded Slice 1 configuration
                 (run after every migration).
                 repositories/: one class per port (#165): SqlGameRepository (games.py, with
                 turn_rows.py writing and game_reads.py reading), SqlGameQueue (game_queue.py),
                 SqlSpendRepository (spend.py: also the spend breakdown, #33), SqlEvaluationRepository (evaluations.py),
                 SqlConfigurationRepository (configuration.py, also the Harness version repository
                 and the Experiment repository: creating Experiments with their Agents, an
                 Experiment's Games list, #30, with game_details.py: positions, Game pairs and
                 judgements, #217); oldest_evaluations.py (which Evaluation set counts);
                 SqlResultsRepository (results.py: an
                 Experiment's finished Games and per-Agent sums, #31);
                 rows.py (shared row mapping), pages.py (keyset pages); composition.py wires each.
                 worker_lock.py: SqlWorkerLock, a PostgreSQL advisory lock (#35)
```

Dependency rule: `adapters → application → domain`, never the reverse. `tests/test_dependency_rule.py`
reads the import graph (#163): the domain imports only itself, the standard library and python-chess;
the application imports only the domain, itself (its ports included), the standard library, anyio
(ADR-0015) and python-chess. No SDK (Pydantic, httpx, SQLAlchemy, FastAPI, MCP) reaches either layer.

### Frontend

A React SPA (ADR-0002, ADR-0014); conventions in the `kingsturn-ui` project skill.

The code is organised by feature (CODING_STANDARDS ARCH-2, #155):

```
frontend/src/
  app/                 main.tsx; App.tsx: providers (TanStack Query) + client-side routes (React
                       Router), the Game viewer loaded on demand (React.lazy); AppShell (top bar, main
                       navigation), ApiStatus + its useHealth hook (health.ts);
                       theme/ (theme.ts, useTheme, ThemeSwitch)
  features/
    compare/           index.ts · ComparePage (/compare?agent=<experiment id>.<agent id>…, #223: 2 to
                       4 Agents, each in one Experiment, side by side) · selection.ts (the choices
                       read from and written to the address) · setup.ts (the settings compared and
                       which differ; a prompt's differing lines) · play.ts (the measures from each
                       Agent's own leaderboard row; no Rating) · cautions.ts (few Games, different
                       opponents) · title.ts (the finding by the careful-wording rules) · api.ts
                       (useResultsOf: each chosen Experiment's results) · components/ (AgentPicker,
                       SetupTable, PlayTable)
    home/              index.ts · HomePage (/, #214) · api.ts (useLatestGame) · components/
                       (CurrentGame: the running Game, else the latest finished one, else how to
                       start)
    games/             index.ts · GameViewerPage (/games/:gameId) · GamePreview (one Game on Home,
                       #214) · api/ (games.ts: useGame, polls
                       while the Game is queued or running; game.ts: the response parsed into status
                       and Turn-outcome unions; evaluations.ts: useEvaluationSets, the Game's
                       Evaluation sets once it has ended) · components/ (PlaybackBoard, the board at
                       the playback's point; GameScoreboard; SidePanel, one side's AgentPanel with its
                       TurnStatus; PlaybackDock, with PlaybackControls, TurnStrip or the Verdict
                       (WinningChancesGraph loaded with it, #213, #225); GameDetails, in the
                       DetailsDrawer with MoveList, TurnTrace and GameSummary, #212) ·
                       verdict.ts (who played better and the turning point, pure) ·
                       replay.ts (a Game as the viewer shows it) · playback.ts (the paced playback's
                       phases, pure, #209) + usePlayback.ts (its timer, controls and ← / →) ·
                       useRefereeView.ts (the Evaluation set shown and the best-move switch) ·
                       turnFacts.ts · steps.ts (a Turn in plain words) · toolCalls.ts (the one-line
                       tool call summary)
    harness-versions/  index.ts · HarnessesPage · api.ts (Harness version, Tool and preset hooks,
                       the TurnBudget type) · toolDescriptions.ts (what each Tool does, in plain words)
                       · components/ (list, form, ToolSwitches, ChangesPanel, SetupSummaryPanel, preview, comparison) · draft.ts (the
                       form's draft, checked with the generated NewHarnessVersionRequest schema, #159) ·
                       changes.ts (what a draft changes from its source, pure, #221) · fieldLabels.ts
                       · useHarnessVersionForm.ts (the form's state and saving) · testHelpers.tsx
                       (opening and driving the form in tests)
    queue/             index.ts · QueueMenu (the Game queue in the top bar) · QueueStatusLine (its
                       full status and Stop / Resume, inside the menu) · api.ts
                       (useQueueStatus: polls while a Game is running or queued; useQueueControl)
    experiments/       index.ts · ExperimentsPage (/experiments: the list) · NewExperimentPage (/experiments/new)
                       · ExperimentDetailPage (/experiments/:id: the overview of tiles;
                       /experiments/:id/:tile: one tile at full size, #215) · tiles.ts (the tiles
                       and their addresses) · findings.ts (the tiles' titles by fixed rules, pure) ·
                       pairings.ts (who played whom, with names and colours) · miniMatches.ts (the Games
                       as mini matches: who is on top, score, how each ended in words, pure, #217)
                       · api.ts (an Experiment, its Games, create, the two pre-start estimates,
                       queue Game pairs, its results, its cost) · status.ts (Experiment and Game
                       status labels, Game count, progress) · standing.ts (the score or leader in
                       words) · experimentDraft.ts (the New experiment and Queue game pairs forms, checked
                       with the generated request schemas, pure) · gamePages.ts (the Games list's pages) ·
                       components/ExperimentTiles (the Experiments on Home, #214) ·
                       components/ (experiment, Agent and Game columns; QueuePairsForm; the New experiment
                       form's AgentPickFields and ExperimentSettingsFields;
                       EstimateLine, the pre-start estimate against the caps, #27; OverviewTiles with
                       TileBodies, what each tile shows closed; OpenTile, the full-size frame, with
                       WhoIsAhead, GamesDetails (MiniMatches or rows, with AdvantageLine, #217), PlayQuality, ToolUse (ToolUseHeatmap and
                       ToolRoutines, #219), and CostDetails; ExperimentScoreboard for two Agents,
                       RankedScoreboard for more, #216; AgentsDrawer, NextStep, #215; each chart in a ChartFigure with its data table and
                       downloads, #32) · resultsFormat.ts (how results are written) · countedScore.tsx (a match score that
                       counts to its new value, #225) · routineSteps.ts
                       (Tool sequences in plain words) · offeredTools.ts (the Tools each Agent was offered) · chartExport.ts (a chart as a light-theme SVG) ·
                       chartDownload.ts (saving it as an SVG or PNG file) · testHelpers.tsx (serving
                       what a screen reads in the page tests)
    spending/          index.ts · SpendingPage (/spending: the global spend on a meter against the
                       global cap, by Experiment and by Model, #33, #262) · api.ts (useSpending) ·
                       components/ (SpendPanes: "By experiment" meters and "By model" bar rows)
    models/            index.ts · ModelsPage (/models: one card per Model, #262) · api.ts (useModels:
                       the lineup, re-read on window focus) · components/ (ModelCard; PriceText,
                       AccessCheckText)
  shared/              api/client.ts (the fetch client: every response parsed by its schema) ·
                       api/contract.ts (the generated API contract's schemas and types; the files
                       themselves are in api/generated/, written by `npm run generate:api`, ADR-0030) ·
                       lib/format.ts (the one display formatter:
                       DD-MM-YYYY dates, 24 h times, USD, grouped numbers, a count with its noun) ·
                       lib/typedNumber.ts (how
                       a form reads a typed number: plain decimal digits only) · lib/unreachable.ts
                       (exhaustive switches) · lib/utils.ts · lib/nth.ts (a list item that must be
                       there) · lib/side.ts (White or Black) · lib/theme.ts (the theme on screen) ·
                       lib/moveClasses.ts (the fixed move-class symbols and colours) ·
                       lib/modelColours.ts (an Agent's colour) ·
                       lib/toolNames.ts (the Tools in plain words, and their order) ·
                       lib/evenlyMatched.ts (the gap in Accuracy that counts as even) ·
                       lib/useMediaQuery.ts (whether the window matches a media query) ·
                       lib/useReducedMotion.ts (the system asks for less motion) · lib/useCountedNumber.ts
                       (a number that counts to its new value when it changes, #225) ·
                       lib/glowLean.ts (a screen leans the glows toward its thinking Agent, #263) ·
                       lib/useMotionClass.ts (a motion utility, left off under reduced motion, #263) ·
                       components/Glows.tsx (the page's two glows behind the shell, #263) ·
                       components/GameBoard.tsx (the only react-chessboard user; on demand only, #217) ·
                       components/Scoreboard.tsx (two Agents side by side: Game viewer, Experiment) ·
                       components/Page.tsx (the screen layout: the h1, then the screen's
                       blocks; one that needs glass has a panel of its own) ·
                       components/ScreenErrorBoundary.tsx (code that could not be loaded on demand) · components/Term.tsx (a plain word with its exact
                       CONTEXT.md term in a keyboard, mouse and touch tooltip, #224) ·
                       components/LoadError.tsx (a screen's error state with what to do next) ·
                       components/DataTable.tsx (the
                       TanStack data table every list uses, with dataTableFeatures.ts, its one
                       feature set, and columnMeta.ts, the column `meta` fields; shared since
                       #30) · ui/ (shadcn/ui primitives, generated by the shadcn CLI)
  test/                setup.ts (starts MSW; a first visit per test) · matchMedia.ts (the OS theme and reduced
                       motion, on by default so a test reads the settled screen, #225) · server.ts (the MSW server, its default handlers, and
                       recordRequests) · fixtures/ (one typed fixture per API resource) ·
                       openAt.tsx (opens the app at an address) · fakeTimers.ts (the polls' and
                       playback's timers, faked) · tableRows.ts (a data table's rows by column header)
  index.css            Tailwind v4 + theme tokens (shadcn CSS variables, light/dark, glass utilities)
```

- **Feature entry points:** each feature's `index.ts` is its only public surface. Code outside the
  feature imports `@/features/<name>`; inside it, files import each other with relative paths.
  `no-restricted-imports` in `eslint.config.js` rejects a path past a feature's name
  (`@/features/games/replay.ts`) and a relative path that climbs into another feature, and
  `eslint.config.test.ts` checks the rule itself; `npm run lint` runs it in CI and in
  `scripts/check.sh`. Features may depend on each other only through those entry points and without
  cycles: today `games` → `experiments`, `harness-versions`, and `experiments` →
  `harness-versions`, `models`, `queue` (the New Experiment form picks Models and Harness versions;
  queueing Game pairs re-reads the queue status by its `QUEUE_KEY`), `home` → `experiments`, `games`,
  `queue`, and `compare` → `experiments` (the Experiments, and the "so far" rule of their findings). `games` is loaded only by a dynamic `import('@/features/games')`, in `App.tsx` and on Home
  (code splitting below); other code may take its types (`import type`) but not its values. Code moves to `shared/` only once two
  features need it (ARCH-6). New screens become features of their own (spending, #33; compare, #223).
- **How it works (#293, design 17.1 of `docs/thesis/how-it-works-page.md`):** the feature
  `how-it-works` depends on no other feature and calls no API. It is loaded only by a dynamic import
  in `App.tsx` (CI checks that `index.html` does not name its chunk). Inside it: `tour.ts` (the steps
  in order and one pure function from state and action to the next state), `words.ts` (every word on
  screen), `facts/` (the generated example Turn), the reading components (panel, transport with its
  map, card, carried text) and the page, which owns the tour's state; its hooks keep the address
  (`/how-it-works/:step?`, replaced, never pushed; `all` is the view of all six pieces, #306) with the step (`useTourAddress.ts`), give the focus
  back when a card closes (`useCardFocus.ts`), handle the keys (`useTourKeys.ts`) and play the opening
  sequence once per page load (`useOpening.ts`, #307: the scene's clock leads and reports each phase; `OpeningTitle.tsx`
  draws the title and the bars over the picture; its times are in `scene/opening.ts` and `scene/movement.ts`).
  `components/blocks.tsx` holds the blocks
  of design 6.1 (message, folded message, moves, pairs, table, and the "new" mark, which carries
  `data-new`); what each step carries and each card's technical details are built from them
  (#294: steps 1.0 to 4.7). `components/judgement.ts` writes the Referee's judgements of the example
  game (move numbers, Evaluations from White's side, costs), `components/judgedCells.tsx` holds the
  table cells that show them, `components/ClassBadge.tsx` shows a move
  class from the shared symbols and class colours, and `components/record.ts` counts the Turn's record
  (#295: steps 5.0 to 6.3, all 31 steps). The 3D picture (#296, ADR-0038) is `scene/`, a second
  chunk (`how-it-works-scene`, at most 220 KB gzipped, checked in CI) and the only place that may
  import `three` (a lint rule). The page knows it through `sceneContract.ts` (design 17.2, no
  three.js types) and loads it with `loadScene.ts`, which tests replace with a fake factory.
  `usePicture.ts` decides picture or text only (window of at least 1024 × 640, WebGL 2, no failure),
  gives each scene a fresh canvas, tells it the step, theme, quality, motion and free area, and marks the
  page `data-picture` (`loading`, `moving`, `still`) for the browser tests. A page that marks itself
  `data-full-window` gets the whole window from the shell: no width limit, padding, footer or glows.
  `useQuality.ts` decides between full quality and the lighter mode (#308): by the adapter's name (`adapter.ts`), then by the scene's
  report that it is too slow (`scene/speedWatch.ts`), and finally by the reader. What differs is one table, `scene/qualities.ts`; the
  panels turn solid through `data-solid-panels` in `index.css`. In full quality they take the denser glass of `--picture-panel`, on which text
  can be read whatever passes behind it (#309). `scene/contextWatch.ts` waits for a lost graphics context to return.
  `fit.ts` is the fit rule of design 10.1 as pure functions (the free area the page sends, the one of the view of
  all six, which its framing brings along, and the camera's distance for a framing's box). In `scene/`, `createScene.ts` owns the renderer, the
  scene's clock, the frame loop and the listeners; `cameraFlight.ts` the camera's path,
  `builtPieces.ts` the six pieces, their fades and how far open they are, `labels.ts` the labels
  beside them and `motion.ts` the tweens and easing they share. `views.ts` says what each view shows
  at rest and `movement.ts` when everything moves between two views (design 11.3). `framings.ts` holds
  where the pieces stand and the framings, `profiles.ts` their shapes, and `piece.ts` turns a shape
  into a piece of slices with seams and gates (#297: the Queen, #300: the Pawn, #301: the Bishop, #302: the Knight, #304: the Rook, #305: the King), with the
  points of `lathe.ts` and the parts that are not turned of `unturned.ts` (the Queen's crown, the Knight's head, the Rook's battlements, the King's cross), textured by
  `textures.ts`. `gapLights.ts` lights the gaps of whichever piece is open. `channelWays.ts` says where the channels between
  the pieces run, for the tubes that `channels.ts` draws and for the point (#301). `stations.ts` lists the stations in each piece's gaps, and `stationProgress.ts` says how visible one is and
  how much of its work is done. Every station except the Queen's three is a plate (#300): `plates.ts` places the plates,
  `plateScript.ts` draws one part after another, `plateDrawing.ts` holds what they are drawn with, and `pawnPlates.ts`,
  `bishopPlates.ts`, `knightPlates.ts`, `rookPlates.ts` and `kingPlates.ts` say what is on them. Outside the scene, `positionTexts.ts` writes the moves and the filled turn message,
  `record.ts` counts what the record of the turn holds, and `judgedMoves.ts` pairs each move with the referee's judgement (#305), all for the panel and the plates. `queenStations.ts` shows the work in her gaps (#298): two ribbons of token chips
  (`tokenRibbon.ts`) and the weights (`weightsStation.ts`, paced by `weighing.ts`). It counts the tokens written at step 3.3,
  and the panel writes along. `pointWay.ts` says where the point is and how visible (#299) and `lightPoint.ts` draws it. In the round
  trip, and on the way out of it to the Rook, `seamFlares.ts` says which seam lights up as the point passes, when and in what colour (#303).
  `stepColour.ts` mixes the colour of the point and of the light in the gaps on its way from one step's to the next. `waking.ts` says how awake
  the King's seams are; it and the panel take the end of the game of step 6.0 from `gameEnd.ts`, so he never wakes before its last move is there (#305).
  `touch.ts` listens to the pointer on the canvas: a drag and the wheel turn and move the camera (`cameraFlight.ts`
  brings it back at the next view), and `picking.ts` finds the part under a click or the pointer, named by its card; the
  page opens that card and shows the tip (`useTip.ts`, `components/Tip.tsx`). `space.ts` is the sky, ground, dust and
  lights, `film.ts` the film look, `colours.ts` both themes' colours. The page writes the label of
  the current piece (`components/WholeLabel.tsx`), or one under each foot of the pair (`components/FootLabel.tsx`) or of all six (`components/AllSixLabels.tsx`), and, while the reader looks inside the Queen, three
  pills (`components/StationPills.tsx`) into the scene's label layer; the scene places, fades and
  hides them. `useFocusAfter.ts` hands the focus on when labels go with their view.
- **Models screen (#29):** reads `GET /api/models` (`adapters/http/models.py`). The lineup is the
  domain constant `LINEUP` (`domain/lineup.py`): each Model's family, reasoning mode (its Tier
  follows from it), Tool-call protocols, the most Tools it may be offered under `native` when the
  Provider limits it (`max_native_tools`, #232: Llama on Foundry takes one; shown, not enforced) and
  dated model-access check result. The route joins it with
  the current Price table; both reach the route through `AppDependencies` (`LineupDep`,
  `PriceTableDep`), so a test serves a Model without a price or a check result. No database is
  involved. The model-access check (`adapters/providers/check.py`) checks the same `LINEUP`.
- **Frontend gates** (#158): both tsconfigs are `strict` with `noUncheckedIndexedAccess` and
  `exactOptionalPropertyTypes` (`npm run typecheck`); ESLint runs `typescript-eslint`
  `strictTypeChecked` (type-aware, through the TypeScript project service) and the `jsx-a11y`
  recommended rules, then knip finds unused files, exports and dependencies (`npm run lint`); Prettier
  checks the formatting (`npm run format:check`). CI and `scripts/check.sh` run all three. Two
  `strictTypeChecked` options are loosened in `eslint.config.js`, each with its reason: numbers in template
  strings, and void calls in arrow shorthands. `eslint.config.test.ts` checks that the a11y rules, the
  type-aware rules and those the coding standards leave to the linter fire.

- **Theme (#208, product design §11):** light and dark token sets in `index.css`. The light set is the
  first `:root` block (chart exports read it); the dark set applies under the `dark` class on
  `<html>`, which Tailwind's `dark:` variant also uses. `app/theme/` holds the choice (light, dark or
  system; dark on a first visit) in `localStorage` under `kingsturn-theme`, and `ThemeSwitch` in the
  top bar changes it. A small inline script in `index.html` applies the stored choice before the first
  paint; `theme.test.ts` runs it against `theme.ts` so the two agree. Fonts are bundled from npm
  (Fontsource): `font-heading` (Bricolage Grotesque, also h1–h3), `font-sans` (Hanken Grotesk),
  `font-scoreboard` (Barlow Condensed). Surfaces are glass: `glass` / `glass-primary` (buttons, which
  are pills), `glass-panel` (screen panels), `glass-bar` (the top bar), over blue and orange glows,
  two fixed layers behind the shell that lean toward a thinking Agent (#263); `Page` puts a screen's blocks
  straight on the glows, each block that needs glass its own `glass-panel` (research design §33). Hover states are named colours mixed
  from the tokens (`bg-glass-hover`, `bg-glass-primary-hover`, `bg-nav-hover`). Each Lineup Model has
  `--model-<gpt|llama|oss>` and a `-tint` (`--model-other` for any other Model); the first screen that
  colours Agents adds the code that maps a Model to them. `tokens.test.ts` checks that both themes
  define every colour.
- **Home (#214):** `CurrentGame` picks the Game: `running` of `GET /api/queue`, else `GET /api/games/latest`
  (the most recently finished Game over all Experiments). `GamePreview` reads it with the viewer's `useGame`
  and plays it with `usePlayback`, without the ← / → keys. `ExperimentTiles` reads `GET /api/experiments` and,
  for each Experiment with a finished Game, its results. Only the queue and the running Game are polled: the id
  of the running Game is part of the other reads' query keys, so they are read again when it changes.
- **Experiment detail (#215):** the results' query key holds the number of finished Games, so they are read again
  when a Game finishes, and every 10 s only while `games_awaiting_evaluation` is above 0. An open tile is the
  route's optional `:tile`; `FROM_OVERVIEW` in the history entry's state says that closing may go back. The growth
  is React's `ViewTransition`, with the same name on the tile and on its full size. The page shows
  `useDeferredValue` of the tile, because React renders a `popstate` (Back, and closing) without a transition.
- **Mini matches (#217):** `GET /api/experiments/{id}/games` carries all they need, so no Game is read whole.
  The Game pair numbers are derived from all the Experiment's Games (`game_pair_numbers`, `domain/games.py`),
  so a pair split over two pages of the list keeps its number. The list is read again every 3 s while the Experiment
  is active, then every 10 s while a finished Game has no judgement. The screen reads the whole list and shows 12
  mini matches or 50 rows at a time; the view and the page are in the address (`?view=rows&page=2`).
- **Play quality (#218):** `PlayQuality` (Recharts, on demand) joins the results with the Games list, so the Accuracy
  of every Game needs no request of its own. The closed tile's `MoveClassBars` is plain HTML. The titles come from
  `findings.ts`; `ChartFigure` shows a title as the graph's finding above what it shows. The dots are links inside the
  Recharts drawing: it is memoised apart from its tooltip, because a redrawn dot loses the focus.
- **Compare (#223, research design §26):** built from what is already served, with no API of its own:
  `GET /api/experiments` (each Agent with its whole Harness version) and `GET /api/experiments/{id}/results` of
  each chosen Agent's Experiment, under the same query key as the Experiment screen. A choice is an Agent in one
  Experiment, written in the address as `agent=<experiment id>.<agent id>` (repeated), so a reload or a shared
  link shows the same comparison; values that name no Agent of an Experiment with a finished Game are reported,
  not dropped unsaid. Only Experiments with a finished Game are offered. Opponents are compared as the sets of
  Agent ids each choice finished a Game against (`head_to_head`), with two chosen Agents of one Experiment
  counting as "each other". No Rating is read: Ratings from different Experiments share no scale.
- **Top bar (#208):** `AppShell`'s sticky glass bar: the app's name (home), one link with an icon and
  a name per screen (Experiments is current inside an Experiment or a Game), then the queue's
  `QueueMenu` (its state in a word, opening to `QueueStatusLine` with Stop / Resume) and the theme
  switch. Below laptop width the names hide visually and the bar scrolls sideways. The API status sits
  at the foot of the page.
- **Routing:** nginx falls back to `index.html` for unknown paths, so client routes such as `/compare`
  load directly.
- **Code splitting (#129, #214, #225):** the `games` feature (the Game viewer and Home's Game) needs
  react-chessboard and chess.js, its verdict's graph Recharts (`WinningChancesGraph`, loaded only with a
  verdict, so Home's Game does not bring it), and an Experiment's opened "Who is ahead" and "Play quality" tiles need Recharts, its mini matches
  react-chessboard. Home and the Experiment
  detail screen load those parts on demand inside the screen; `App.tsx` loads the Game viewer with `React.lazy` inside a `Suspense` whose fallback is a "Loading…"
  status in the app frame (header stays). A `ScreenErrorBoundary` around it catches a chunk that cannot be
  downloaded (a tab left open across a deploy asks for a file that no longer exists): instead of React
  unmounting the whole app, the header stays and the screen offers a Reload. The other screens stay in the entry chunk: they are small, and the
  navigation tests expect them at once. `vite.config.ts` adds two Rolldown `codeSplitting` groups: `charts`
  (Recharts and the libraries only it uses), so the viewer's chunk stays under Vite's 500 kB warning, and
  `react` (React, react-dom, scheduler, clsx, use-sync-external-store) at a higher priority, because Rolldown otherwise pulls those
  into `charts` as Recharts' dependencies and the entry would then preload all of `charts`. A screen first
  opened at `/games/<id>` downloads the entry, `react`, the viewer chunk, `GameBoard` and, for a judged Game,
  `charts`; Home downloads the viewer chunk and `GameBoard` once it has a Game to show, never `charts`; every other
  screen only the first two (plus the Rolldown runtime). Measured on a production build (#225, 13-12-2026,
  transferred JavaScript): 207 kB on every screen without a board or graph, 256 kB on Home with a Game, 366 kB in
  the Game viewer (gzip, as served). `HomePage.test.tsx` fails if Home's Game loads Recharts. A new library used by one heavy screen belongs in a group
  of its own the same way; CI fails when `dist/index.html`
  preloads `charts`, `games` or `GameBoard`.
- **Game viewer (#20):** reads `GET /api/games/{id}` and `GET /api/experiments` (for the Turn budget).
  `api/game.ts` parses the response into unions derived from the generated schemas (#159): the
  generated `GameResponse` first, then the variant its `status` names (queued/running with
  `turn_in_progress`; finished with `result`, `termination` and `finished_at`; aborted), and each Turn
  by its `outcome` (a Move with `move_uci` and `move_san`, a Forfeit with `forfeit_reason`, an aborted
  Turn with neither). Switches over these end in `unreachable()` (`shared/lib/unreachable.ts`), so a
  new outcome or status is a compile error until it is handled. `turn.test.ts` is a type test that
  `tsc` checks.
  `replay.ts` turns the Game into one entry per Turn: the position after it (chess.js applies the
  played move to the Turn's FEN), the last move's squares, and one ghost arrow per Illegal move attempt
  it can place. UCI names both squares; SAN names the target and a piece type, so the origin is the one
  own piece of that type the SAN's file or rank allows; an attempt that is unreadable, names no piece or
  could mean several pieces gets no arrow (it is still in the Turn trace). The board is `inert` (its
  pieces are focusable in react-chessboard) and repeats position, last move and ghost arrows as
  screen-reader text.
- **Game viewer's composition (#212):** `GameScoreboard` (Agents, who plays White, match score, how the Game
  stands), the board between two `AgentPanel`s, then the controls, `TurnStrip` and the button of
  `DetailsDrawer`. The match score comes from `useHeadToHead` (experiments feature), which reads
  `GET /api/experiments/{id}/results` when the Game opens and once more when it ends; it never polls. The
  drawer is a non-modal shadcn `Sheet`, so the board and ← / → stay in use beside it. The board and the panels
  get the height the rest leaves, so what loads late or changes place (match score, strip, verdict) has its
  full height from the start (#245); the browser tests hold each answer back and check it. A verdict
  headline of three or more lines still makes its place higher, as cutting it off would be worse.
- **The Referee's verdict (#213):** once a Game has finished and the playback has reached its end, `Verdict`
  takes the strip's place; a button switches between the two. It shows "The referee is reviewing the game"
  while there is no Evaluation set, an error with "Try again" when the sets could not be read, and then the
  comparison and turning point that `verdict.ts` derives from the shown Evaluation set. An aborted Game keeps
  its strip. `WinningChancesGraph` hands its points what a selection changes through a React context and
  keeps every Recharts prop constant: Recharts rebuilds the points when its data or props change identity,
  and a rebuilt point loses the keyboard focus.
- **Screens that fit the window (#212):** a screen marks its root `data-fit-screen`; `AppShell` then gives it
  the window's exact height through the `fit` variant (`index.css`: at least 64rem wide and 40rem high),
  and only the screen's own parts scroll. In a smaller window the same screen is an ordinary scrolling
  page. The board is the largest square its grid cell allows (container query units).
- **Move quality in the viewer (#126):** once the Game has ended, `useEvaluationSets` reads
  `GET /api/games/{id}/evaluations`; while none exists it re-fetches every 10 s, at most 90 times, since the
  worker evaluates a Game shortly after it ends and a Game that is never evaluated must not keep the API
  awake. The response is parsed with the generated `zEvaluationSetResponse` (ADR-0030); each judged Move
  carries its Evaluations as `best_evaluation`, `second_evaluation` and `evaluation_after` (#170, #171),
  and each Evaluation becomes `{ kind: 'centipawns', centipawns }` or `{ kind: 'mate', mate }` (#159); one
  with both or neither set breaks the contract.
  The newest set is shown; a select lists every set (date, Engine, nodes) to compare a re-evaluation.
  From the shown set: the move list marks each judged move with its class symbol (a screen reader hears the
  class name instead); the **Game summary** in the drawer gives the result, how the Game ended (with the
  Forfeit reason) and, per Agent, Accuracy, average centipawn loss, the count of each marked class and the
  Illegal move attempts from the trace; the **Winning-chances graph** plots White's Winning chances after
  each judged move, and each point is a button that selects its move (one Tab stop: the selected point);
  a switch, off by default, draws the Referee's best move in the position the selected Turn faced as a
  green arrow (`--board-best-arrow`).

## 6. Runtime view

### The Game queue (#26, ADR-0026)

`POST /api/experiments/{id}/game-pairs` (`adapters/http/queue.py`) queues Game pairs. The application
module `application/game_queue.py` reads the Experiment and its Opening suite version through the
configuration port. It asks the domain (`domain/games.py`: `schedule_round_robin`, built on
`schedule_game_pairs`; positions from `domain/opening_suite.py`) for the seats in queue order, draws a
seed per Game (`AppDependencies.seed_source`, pinned in tests) and stores the batch with
`GameRepository.queue_games` in one transaction. The worker claims by queue time, then
`games.queue_number`, so a batch plays in the order it was scheduled. `GET /api/queue` serves the
running Game, the number queued, the spend so far (the sum of every priced model call) and the stop
request. The top bar's queue menu (`features/queue/QueueMenu.tsx`) shows it and polls every
3 s only while a Game is running or queued, so an idle API can scale to zero. The Game's seed goes with
every model request of its Turns. The Foundry adapter puts it on the wire only for deployments in
`SEED_ACCEPTED_BY`.

Both queueing POSTs (`/api/games` and `/game-pairs`) take an optional `Idempotency-Key` header
(#166, ADR-0031; `adapters/http/idempotency.py`). `application/game_queue.py` fingerprints what the
request asks for and passes key and fingerprint to `GameRepository.queue_games`, which stores them
with the queued Games' ids in table `idempotency_keys` (migration `0014`) in the queueing transaction.
A repeat returns the stored ids, so the route answers the first response and nothing is queued; a key
stored with another fingerprint raises `IdempotencyKeyReused` (422 `idempotency_key_reused`). Two
requests with one key at once queue once: the second's `INSERT … ON CONFLICT DO NOTHING` waits for
the first's transaction.

### Spending caps (#27, ADR-0027)

Before each claim the worker asks `SpendingGuard` (`application/spending_guard.py`) about the next
queued Game. The guard reads the Game's seats (`GameQueue.next_queued`), the spend of its Experiment
and of all Games (`SpendRepository.spend_usd`), its Agents' measured cost per Turn
(`SpendRepository.measured_cost_per_turn`) and the Experiment's cap (configuration port). It leaves the arithmetic to `domain/spending.py`
(`estimate_game_cost`, `check_spending_caps`). A reason means the worker claims nothing, and so does an
empty queue at the moment of the check, so a Game queued in between is never claimed unchecked.
`GET /api/queue` asks the same guard and serves the reason as `held_reason`; the status line shows it
and stops polling. `POST /api/experiments/{id}/game-pairs/estimate` plans the Games with the same
`plan_game_pairs` that queueing uses and asks the guard for their estimate. The global cap comes from
`Settings.global_spending_cap_usd`. `AppDependencies.spending_caps=False` turns the worker's check off,
for tests that must play an unpriced Model.

### A Game (Slice 1, #18; background worker, #66)

`POST /api/games` only **queues** a Game and returns at once (`201`, status `queued`). A background
worker plays queued Games, one at a time: `queued` → `running` → `finished` or `aborted`. The Game
runner (`application/game_runner.py`) is the play loop: it asks each side's Agent for a Turn, applies
the move, and checks the chess endings (`domain/chess_rules.py`). Every change of a Game's status goes
through the **Game lifecycle** (`application/game_lifecycle.py`, #104), which the runner, the worker
and the sweep all call and nothing else calls. `GET /api/games/{id}` reads the Game back with every
Turn and its trace, also while it is still `running`.

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant A as API (POST /api/games)
    participant DB as GameRepository
    participant W as GameWorker<br/>(lifespan task)
    participant L as Game lifecycle
    participant R as Game runner

    C->>A: start a Game (Experiment, two Agents)
    A->>DB: queue_games → status queued
    A-->>C: 201 {id, status: queued}
    loop every poll interval while nothing is queued
        W->>L: claim_next
        L->>DB: claim_next_queued (FOR UPDATE SKIP LOCKED) → status running
    end
    W->>R: play_recorded_game under request ID "game-<id>"
    loop each Turn
        R->>L: record_turn
        L->>DB: add_turn
        C->>A: GET /api/games/{id}
        A-->>C: status running + the Turns so far
    end
    R->>L: close for a reason (by the rules, by a Forfeit, aborted)
    L->>DB: close_game (PGN built here) → finished / aborted
```

The Game lifecycle (`application/game_lifecycle.py`, `GameLifecycle`, #104) is the one module that
moves a Game between its statuses. It owns the allowed transitions, the rule that a Game never stays
`running` once its play has ended (ADR-0016), building the PGN of a closing Game, and the sweep. Its
interface:

| Call | What it does |
| --- | --- |
| `claim_next()` | Takes the oldest queued Game (the only way a Game starts, ADR-0019). |
| `record_turn(game, turn)` | Stores a Turn of a running Game as it ends. |
| `finish_by_rules(game, seats, board, outcome)` | Finishes a Game the rules decided: result and termination. |
| `finish_by_forfeit(game, seats, board, reason)` | Finishes a Game decided by a Forfeit: a loss for the forfeiting side (ADR-0010). |
| `abort(game, seats, board, ending?)` | Aborts a Game without a result (ADR-0016). The ending may carry the Turn under way or the `orphaned` event. |
| `abort_after_failure(game, seats, board)` | Best-effort abort of a Game whose play raised (#54). |
| `sweep_orphaned()` | Closes every Game a dead worker left `running` (#68, #100, #119). |

All of them end in one port operation, `GameRepository.close_game(game, ending, pgn, finished_at)`,
where `ending` is a `GameEnding`: a `DecidedEnding` (outcome, and the Forfeit reason if any) or an
`AbortedEnding` (the Turn under way, or the event to add to the last stored Turn). The adapter locks the
Game row and refuses a Game that is not `running` (`GameNoLongerRunning`), so a Game is closed once.
The Postgres adapter and the in-memory test double implement it; both pass the same contract suite.

The worker (`application/game_worker.py`) is a plain class over the `GameRepository` port: it
schedules, polls and logs, and holds a `GameLifecycle` for the rest. It has two hosts (ADR-0034):

- **The API process, locally:** `run_forever` is a task of the FastAPI lifespan (when a database and a
  Model client are configured and `KINGSTURN_GAME_WORKER_ENABLED` is not false).
- **The Game runner job, in Azure:** each execution calls `run_one_game`, which sweeps, plays at most
  one Game and returns. The view `game_runner_demand` (migration `0015`) says when an execution is
  wanted: a Game is queued and the queue is neither stopped nor paused, or a Game is running (so a Game
  whose runner died is swept even when no other waits).

Rules it keeps:

- **One worker at a time**, in any process: a worker sweeps and claims only while it holds the
  `WorkerLock` port, a PostgreSQL session advisory lock that frees itself when its holder dies. It is
  confirmed before each claim.
- **One Game at a time**, and no Game twice: `claim_next_queued` is atomic
  (`SELECT … FOR UPDATE SKIP LOCKED` in one transaction that also sets `running`), so each queued Game
  is handed out once, oldest first. While a Game is queued `started_at` is when it was
  queued; the claim overwrites it with the moment play begins.
- **Each Game has its own log ID**: its lines carry `request_id` `game-<game id>` (see `observability`).
- **A failing Game never stops the worker**: the runner has already marked it `aborted`; the worker
  logs it and claims the next one. A failure to claim (database down) is logged and retried after the
  poll interval (`KINGSTURN_GAME_POLL_INTERVAL_SECONDS`, default 1 s).
- **Stop after current Game (#26, ADR-0026)**: before each claim the worker reads the stored stop
  request through the `GameQueue` port and claims nothing while it is set. The running Game always
  finishes; queued Games stay queued until `POST /api/queue/resume`.
- **Spending caps (#27, ADR-0027)**: then it asks the `SpendingGuard` whether the next queued Game may
  start. While the Game could break the Experiment's or the global cap, nothing is claimed and the
  reason is logged once. The running Game is never interrupted. The Game runner job then also asks for a
  10-minute pause (`GameQueue.pause_runner`), so no execution starts at every poll of a held queue.
- **Clean shutdown**: the lifespan cancels the anyio scope the worker runs in (#368), so a worker that is
  taking its lock gives it back. A Game being played is left `running` with its Turns so far.
- **Stale-Game sweep (#68)**: each time it gets the worker lock, before any claim, it calls `sweep()`, which
  asks the lifecycle to close every Game still `running` (`GameLifecycle.sweep_orphaned`; ADR-0016
  amendment). The decision
  follows the last stored Turn (#100): a Forfeit finishes the Game as a loss for the forfeiting side,
  with its reason and PGN; a Move after which the rules end the Game (the stored moves replayed from the
  start FEN, the same check the runner makes) finishes it by the rules, with the result, termination and
  PGN the runner would write (#119); an aborted Turn gets the `orphaned` event and the Game is aborted;
  anything else gets an interrupted Turn and the Game is aborted. Aborted Games have result `*` and the
  interrupted Turn stored as an aborted Turn carrying an `orphaned` infrastructure event (visible in
  `GET /api/games/{id}`). `queued` Games are untouched. The
  worker lock is what makes "still running" mean "orphaned". If a worker loses the lock in the middle
  of a Game (its connection died) and another sweeps that Game, the first one's writes are refused
  (`GameNoLongerRunning`), so the Game is lost, not corrupted.

### A Turn (the Agent loop)

`application/agent_loop.py`, per ADR-0008, ADR-0010, ADR-0012 and ADR-0016:

```mermaid
sequenceDiagram
    autonumber
    participant R as Game runner
    participant L as Agent loop
    participant T as TurnTools
    participant S as KingsTurn MCP server<br/>(in-process)
    participant M as ModelClient<br/>(Foundry / fake)
    participant DB as GameRepository
    participant G as Game lifecycle

    R->>L: play_turn(agent, position, Turn message)
    L->>S: open MCP session over TurnTools (the Harness version's Tools)
    S-->>L: tool list → native function definitions
    Note over L: fresh conversation:<br/>system prompt + Turn message
    loop until a move is accepted or a Turn budget limit is reached
        alt model calls = limit
            L-->>R: Forfeit (model_call_limit)
        end
        L->>M: complete(messages, functions, settings)
        Note over M: transient failures retried inside<br/>(bounded: cap, jitter, deadline)
        alt failed for good
            M-->>L: ProviderUnavailable (+ earlier failed attempts) / Rejected / NotConfigured
            L-->>R: Turn aborted + transient_failure events for the earlier attempts + final infrastructure event (#98)
        else response
            M-->>L: reply + raw request/response + retried failures
            Note over L: record model call;<br/>retried failures → infrastructure events
            alt no tool call
                L->>L: append reply + reminder message
            else tool calls, in order
                L->>S: run_tool_call(name, raw arguments): unknown tool or arguments not JSON<br/>→ Malformed tool call, nothing runs
                S->>T: submit_move(move)
                T-->>S: Tool call outcome: accepted move, Illegal move attempt<br/>(kind) — its result text is what the Model reads
                S-->>L: outcome (server refusal → Malformed tool call, or an internal error if the arguments fit, in run_tool_call)
                L->>L: record the outcome; append tool result; count Illegal / Malformed;<br/>count = limit → Forfeit; accepted → Turn ends
            end
        end
    end
    Note over L: any other exception → Turn aborted +<br/>internal_error event (trace so far kept);<br/>once the Turn is decided (move or Forfeit): kept, event recorded
    L-->>R: TurnRecord (outcome, move, model calls, tool calls, events)
    R->>G: record_turn(game, TurnRecord)
    G->>DB: add_turn
    alt Forfeit
        R->>G: finish_by_forfeit (lost by the forfeiting side)
    else aborted
        R->>G: abort (no result)
    else move
        R->>R: push move; check mate, stalemate, repetition, 50 moves, material
    end
```

### The Game read model: write record → storage → read model → JSON (#105)

A Game's trace is written once and read in one shape. The data path, from the record the Agent loop
builds to the JSON a client reads:

```mermaid
flowchart LR
    loop[Agent loop] -->|TurnRecord<br/>write side| life[Game lifecycle]
    life -->|add_turn, close_game| store[(Storage<br/>games, turns, model_calls,<br/>tool_calls, infrastructure_events)]
    store -->|read_game| read[Game read model<br/>GameReadModel<br/>totals, costs, NUL flags]
    read -->|GameResponse.of| json[GET /api/games/id<br/>JSON]
```

- **Write.** The Agent loop builds a `TurnRecord` (`domain/turns.py`); the Game lifecycle stores it through
  `GameRepository.add_turn` or `close_game`. The Postgres adapter maps the record to rows in
  `adapters/persistence/repositories/turn_rows.py`. Every text field passes NUL replacement (ADR-0017), and the row
  carries its `nul_replaced` flag. The Turn totals (model call count, attempt counts, token sums) are stored
  as columns, as before; ADR-0021 keeps them.
- **Storage to read model.** `GameRepository.read_game(game_id)` returns a `GameReadModel`
  (`application/game_read_model.py`): the Game header, its two Agents, status, result, termination, PGN,
  timestamps, and its Turns in ply order, each with its model calls, tool calls and infrastructure events
  in sequence order. Rows become the read model in one place (`game_read_model` in `repositories/game_reads.py`).
  The read model computes the derived values once: each Turn's cost (the sum of its model calls, unknown
  if any call is unpriced), the Game's cost (the sum of its Turns, with the same rule), and the sorted Price
  table versions used. The in-memory test double builds the same read model from its stored records.
  A running Game reads with the Turns stored so far.
- **Read model to JSON.** `adapters/http/games.py` builds `GameResponse.of(read_model)` (the model is in
  `adapters/http/game_responses.py`). It copies values
  and enum strings and does no arithmetic, so the HTTP adapter imports no rows and computes no totals. The
  served JSON, its key order and the OpenAPI document are unchanged; the golden test
  `test_a_game_covering_every_trace_field_family_is_served_exactly_as_before` pins the JSON byte for byte.
- **Adding a trace field** touches, in order: the domain record, the table and migration, the mapping in
  `repositories/turn_rows.py` and `repositories/game_reads.py` (with NUL replacement if it is text), the read model, and one line of the HTTP response.
  No logic lives in the HTTP adapter. To export it too, add the column in `application/export_rows.py` and
  bump `EXPORT_BUNDLE_FORMAT` (`application/export_configuration.py`).
- **Read model to Export bundle (#34).** `write_export_bundle` (`application/export_bundle.py`) reads the
  Experiment's Games one at a time, so an Experiment never has to fit in memory. `model_calls.jsonl`, the
  largest file, is compressed straight into the zip; the PGN and CSV files grow in a temporary folder and
  are added after it. The route sends the zip only once it is complete, so a failure answers with an error
  instead of a truncated file. Format: `docs/thesis/experiments.md`, "Export bundle".
- **Configuration.** The same shape serves the configuration. `ConfigurationRepository.list_experiments()`
  returns `ExperimentReadModel` values (an Experiment's id, name and its Agents, which are domain values
  with their domain Harness version), oldest Experiment first. `GET /api/experiments` and the Agent and
  Harness version responses are built from them (`HarnessVersionResponse.of(version)`), so the HTTP
  adapter holds no rows. The repositories the HTTP adapter uses are built in `composition.py` and set by `main.py` on
  `app.state`. Routes never read `app.state` themselves: they take typed `Depends` providers from
  `adapters/http/dependencies.py` (`GamesDep`, `ConfigurationDep`, `ClockDep`, `ModelClientDep`, …),
  which answer 503 when the app was built without a database, Model client or Referee (#150). Every
  timestamp a route writes comes from `ClockDep`, and a test swaps any collaborator with
  `app.dependency_overrides[provider]`. `tests/test_dependency_rule.py` keeps the HTTP adapter off the
  persistence tables and SQL repositories (ADR-0022), and keeps `app.state`, the wall clock and other
  modules' private names out of the routes.
- **Paged lists (#166, ADR-0031).** `GET /api/experiments`, `GET /api/experiments/{id}/games`, `GET /api/harness-versions` and
  `GET /api/games/{id}/evaluations` take `limit` and `cursor` (`adapters/http/pages.py`). Without
  `limit` they serve the whole list, as before. With it, the route asks the port for `limit + 1` items
  after the cursor (`after=`, `application/ports/pages.py`) and, if more follow, sets a
  `Link: <…>; rel="next"` header; the body stays an array. The SQL adapters page by keyset
  (`repositories/pages.py`: the rows after the cursor's row in the list's unique order) and raise
  `UnknownCursor` (422 `invalid_cursor`) for a cursor that names no item of the list.
- **Errors (#151, ADR-0029).** Routes and dependencies raise the application's exceptions
  (`NoSuchGame`, `CannotSchedule`, …) or the adapter's `NoDatabase` / `NoModelClient` / `NoReferee`;
  they never raise an `HTTPException`. `adapters/http/problems.py` maps each exception class to a
  `ProblemType` (status, title, `code`) in one table and installs the handlers in `create_app`, so every
  error, a refused request body included, is `application/problem+json` with a stable `code`. Each route
  lists the codes it can answer in its OpenAPI `responses`. The frontend's `shared/api/client.ts` throws
  an `ApiError` carrying the `code` and a sentence for the UI; for `validation_failed` it also
  carries each refused body field's message by path, so a form shows it at the field (#152).
  Request text and list fields have maximum lengths (`MAX_*` constants beside the request models,
  values in `docs/thesis/experiments.md`); the frontend reads them from the generated contract.
- **The API contract (#156, ADR-0030).** The OpenAPI document FastAPI builds from the response and
  request models is the one definition of the API. `scripts/dump_openapi.py` writes it to
  `frontend/openapi.json` (no database needed), and `npm run generate:api` turns it into Zod schemas
  with their inferred types (`frontend/src/shared/api/generated/zod.gen.ts`, Hey API's `openapi-ts`).
  Both files are committed; `scripts/check_api_contract.sh` (CI's frontend job and
  `scripts/check.sh`) regenerates them and fails on a difference. The frontend's fetch helpers take a
  schema and return what it parsed; a response that breaks the contract throws a `ContractError` that
  the screen's error state shows. A response model's enum fields use the domain enums, not `str`, so
  the contract carries them.
- **The "How it works" page's facts (#292, research design §34.6).** The page's example Turn is
  generated, not typed: `kingsturn.example_turn` (outside the layers, like `composition.py`) plays it
  through `play_turn` with a scripted `ModelClient`, the in-process MCP Tools and the `text` parser,
  and judges the example Game (`referee_facts.py`) with the move quality code from the Referee lines
  recorded in `referee_lines.json` (no Stockfish, no model call). `npm run generate:facts` writes
  `frontend/src/features/how-it-works/facts/example-turn.json` and counts its tokens into
  `example-tokens.json` (`scripts/example-tokens.ts`, `gpt-tokenizer`, `o200k_base`). Both are
  committed; `scripts/check_how_it_works_facts.sh` (CI's frontend job and `scripts/check.sh`)
  regenerates them and fails on a difference.
- **Harness versions (#28).** `HarnessVersionRepository` (`application/ports/harness_versions.py`) lists,
  reads and adds `HarnessVersionEntry` values: a domain `HarnessVersion` with its lineage (`based_on_id`,
  Change note, `created_at`). It has no update: a stored version never changes (ADR-0006).
  `SqlConfigurationRepository` implements it; routes take it as `HarnessVersionsDep`.
  `application/harness_versions.py` previews a draft and stores a new version. Preview opens the app's
  real `ToolServer` for the draft's Tools on the sample position, so the `text` system prompt lists
  exactly the Tools a Game would offer, and renders the Turn message with `render_turn_message`, as the
  Game runner does. `render_turn_message` turns every error `str.format` can raise into one
  `TurnMessageTemplateError`, so preview (422) and the Game runner (an aborted Turn with an
  `internal_error` event) give the same reason for the same template (#154). Saving first runs the
  preview, so a draft that could never be played (no `submit_move`, an unknown or repeated Tool, a
  template that does not render) is refused before it exists. The side-by-side diff, the
  Tools that differ and the settings table are pure domain functions (`domain/harness_diff.py`).
- **The Explanation sentence (#222, ADR-0037).** `HarnessVersion.explanation_sentence_version` (column of the
  same name, migration `0017`; NULL for every older version) names a sentence in `EXPLANATION_SENTENCES`
  (`domain/harness.py`). `system_prompt_of` gives the system prompt as sent, with the sentence on its own line
  after it; the Agent loop and the preview both use it, so the preview cannot drift from a Game. Under `text`
  the protocol and the Tools follow it. A Game serves each Agent with `explanation_sentence_version`, which
  the Game viewer uses to label reply text "Explanation" rather than "Message".
- **Tools and presets (#143, #220, ADR-0036).** `domain/tools.py` holds the Tool names, their fixed order, the
  presets (`TOOL_PRESETS`, the Tool sets of ADR-0009) and `choose_tools`, which refuses a choice nobody could
  play, puts the rest in the server's order and names it after the preset it equals, or `custom`. A
  `HarnessVersion` has both: `tools` is what a Game offers, `tool_set` is the name. They are stored in
  `harness_versions.tools` (migration `0016`) and `tool_set`; a row without `tools`, which only the release
  before the column writes, is read with its preset's Tools.
  `GET /api/tools` lists every Tool of the app's `ToolServer` with its description and whether it is always
  offered, `GET /api/tool-sets` the presets with their Tools. Both (`application/tool_sets.py`) read the function
  definitions from a session with every Tool, so they show what a Model is offered; the HTTP adapter never imports
  the MCP adapter, and no database is involved. The Harness version form has a switch per served Tool and the
  presets above them. It has its own words for a Tool, but no list of Tools. While the lists load, or if they
  fail, the draft keeps its Tools; a Tool that is no longer served stays until the researcher switches it off.

### The Turn in progress (#123, ADR-0024)

While a Turn is played, the Agent loop calls its `on_progress` callback with the `TurnRecord` as it
stands, after every model call and after every tool call. The Game runner passes it to
`GameLifecycle.record_turn_in_progress`, which calls `GameRepository.save_turn_in_progress`. The Postgres
adapter locks the Game row and, if the Game is still `running`, upserts its one `turns_in_progress` row
(ply, colour, Agent, model call count, and the tool calls as one NUL-replaced JSONB list). `add_turn` and
`close_game` delete that row in their own transaction, so a reader sees the Turn in progress or the stored
Turn, never both. `read_game` returns it as `GameReadModel.turn_in_progress` (`TurnInProgressReadModel`),
and the HTTP adapter serves it as `turn_in_progress`. Saving is best effort: the lifecycle logs a failure
and never raises it into the Turn. The row also keeps the whole `TurnRecord` as JSON text (`turn_record`,
#131), returned by `running_games()` as `RunningGame.turn_in_progress`. When the stale-Game sweep aborts an
orphaned Game, it stores that record (or an empty Turn, without one) as the interrupted Turn with the
`orphaned` event; closing the Game deletes the snapshot. The Game viewer's "thinking…" indicator lists the snapshot's tool calls as the
same plain-language steps a stored Turn shows (`features/games/steps.ts`).

### The Referee: evaluating a finished Game (#125, ADR-0023)

From the outside in:

- **HTTP (`adapters/http/evaluations.py`):** `POST /api/games/{id}/evaluations` (body: `nodes`,
  `hash_mb`; defaults are Referee settings v1; one thread and MultiPV 2 always) evaluates during the
  request and returns `201` with the new set; `GET` lists every set, oldest first. `404` for an unknown
  Game, `409` for one that is not finished, `503` without a database or a Referee. Each judged Move
  carries its Evaluations as `best_evaluation`, `second_evaluation` and `evaluation_after` (the old
  `score` names were removed by the expand–contract rename, #169 to #171). The set's schema is
  `EvaluationSetResponse`, built from the domain's `EvaluationSet`. The stored columns
  (`best_centipawns`, `after_mate`, …) are unchanged.
- **Worker (`application/game_worker.py`):** after a Game it played is over, it evaluates it with
  `referee_settings` (v1 in production) before claiming the next Game, and so does the start-up sweep
  for each Game it finishes. An aborted Game is skipped; a Referee failure is logged (`Game <id> could
  not be evaluated`) and changes nothing. Games finished before #125 have no set until a `POST`.
- **Service (`application/game_evaluation.py`):** `GameEvaluator.evaluate(game_id, settings)` reads the
  Game through the Game repository port, replays its Moves from the start position, asks the `Referee`
  port once per position (none for a position where the Game is over), judges each Move with
  `judge_move` and stores a new `EvaluationSet` through the `EvaluationRepository` port.
- **Domain:** `domain/move_quality.py` holds the metric definitions v1 (Winning chances, classes,
  Accuracy, centipawn loss, totals) as pure functions; `domain/referee.py` the Referee settings;
  `domain/evaluations.py` the Evaluation set values.
- **Adapters:** `adapters/engine/stockfish.py` (`StockfishReferee`, python-chess UCI: one process, a
  lock, `ucinewgame` before every search, a 300 s bound per search, and a new process after any
  failure) and `SqlEvaluationRepository`, which implements the Evaluation repository
  port (tables `evaluations` and `move_evaluations`, migration `0007`). `composition.py` takes the binary from
  `Settings.stockfish_path` (`KINGSTURN_STOCKFISH_PATH`), else the adapter's `find_stockfish` looks on
  the PATH and at `/usr/games/stockfish` (the adapter never reads the environment itself, #164), and
  stops the Engine at shutdown. The evaluation routes check that a Game exists with the light
  `GameRepository.game_status` query; the full read model is read only to evaluate it (#164).

Tests, at the seams agreed for #125: `test_move_quality.py` (seam 2, hand-worked values),
`test_game_evaluation.py` (the service with a scripted `FakeReferee` on the in-memory repository),
`test_evaluation_repository_contract.py` (both adapters), worker tests in `test_game_worker.py`, and
`test_evaluations_api.py` (seam 1, the real Stockfish and PostgreSQL; skipped locally without a binary,
required in CI). `test_evaluation_fields_api.py` (seam 1 with the scripted `FakeReferee`, so it runs
without Stockfish) checks that the responses and the OpenAPI document carry the Evaluation field names
and none of the removed `score` names (#169, #171). `test_evaluations_of_an_unknown_game_api.py` checks
that an unknown Game answers 404 without its Turns being read (#164).

## 7. Deployment view

See [deployment guide](../guides/deployment.md), [Azure portal setup](../guides/azure-portal-setup.md)
and ADR-0003. CI builds the runtime images and smoke-tests them. Once a CI run on `main` has succeeded, CD
publishes those same images to GHCR and deploys them by digest (ADR-0035): it migrates the database with a Container Apps
Job on the release image, rolls them out as new revisions of the two Container Apps, and fails unless the
deployed API reports an up-to-date schema (ADR-0018).

### Illegal move kind (#79)

`read_move` raises `MoveRejected(reason, kind)`; `kind` is a domain enum (`IllegalMoveKind`, seven
stable snake_case values, see `docs/thesis/experiments.md`). `BoardTurnTools.submit_move` returns an
`IllegalMoveAttempt` outcome carrying that kind (the reason is in its result text), the Agent loop
copies the kind into the `ToolCallRecord` of an `illegal_move` call, and the repository writes it to `tool_calls.illegal_move_kind`
(nullable `text`, added by the expand-only migration `0005`, ADR-0018; `NULL` for every other call and
for rows recorded earlier, which are not backfilled). `GET /api/games/{id}` returns it as
`illegal_move_kind` on each tool call. The OpenAPI description of that field is generated from the
enumeration (`_illegal_move_kind_description` in `adapters/http/game_responses.py`, #106, ADR-0022), so the list
in the docs cannot drift from the code.

### Notation mismatch (#77, ADR-0020)

`read_move` returns a `ReadMove(move, notation_mismatch)`: the domain rule compares the SAN signs
(`x`, `+`, `#`) in the text with the board. The `AcceptedMove` outcome carries the flag, the Agent loop
copies it onto the `ToolCallRecord` of the call that submitted the accepted move, and the repository
writes it to `tool_calls.notation_mismatch` (nullable `boolean`, expand-only migration `0006`,
ADR-0018): `true`/`false` on that call, `NULL` on every other call and on rows recorded earlier
(not backfilled). `GET /api/games/{id}` returns it as `notation_mismatch` on each tool call.

### Tool call outcome (#99, spec #90)

Each Tool classifies its own call. `application/tool_call_outcome.py` defines the outcome (CONTEXT.md):
`ValidToolCall`, `IllegalMoveAttempt` (kind), `AcceptedMove` (UCI and SAN move, Notation
mismatch), `MalformedToolCall` and `NoteWritten` (the Note and whether it was cut, #23), each
with the result text the Model is told (#101, spec #90). The stored `validity` has a fourth value,
`skipped`, that is not an outcome: the loop gives it to a call asked for after the Turn had ended.
The Malformed classification is made by `run_tool_call` in `application/turn_tools.py`, once for every
session: a call to a Tool that is not offered, arguments that are not a JSON object, and a call the server
refuses because its arguments do not fit. None of these calls reaches a Tool. `run_tool_call` writes every text itself. For a
refused call it compares the arguments with the schema the Model was offered; the server's own words are only for
developers (#390, research design §38). A refusal of arguments that fit, such as a crash inside a Tool, raises
and aborts the Game as an `internal_error`.

The seam, from the outside in:

- **Port (`application/ports/tools.py`):** `ToolServer.open(tools: TurnTools, names)`, which
  offers the Tools in `names` in that order, and `ToolServer.tool_names`, every Tool `open` accepts in the fixed
  order (#220). `TurnTools` is
  a Protocol listing the Turn's Tool functions, one per Tool name. The port does not name the concrete
  `BoardTurnTools` (#169 renamed the port from `Toolbox`, a word the glossary avoids, and the class
  after what it is: the Turn's Tools computed from its board).
  `ToolSession.call` returns a `ToolCallOutcome`, or a `ServerRefusal` when the server refused the call
  or the Tool crashed.
- **Tools (`application/turn_tools.py`):** `BoardTurnTools` holds the Turn's position and nothing else. It has
  no flags; each call's outcome is its return value. `run_tool_call(session, name, raw_arguments)` is the
  one entry point the loop uses: it classifies the calls that never reach a Tool as Malformed tool calls
  and passes every other outcome through.
- **Adapter (`adapters/mcp/server.py`):** the only code that knows MCP. Each Tool registration receives a
  `report` callable; a Tool passes its outcome to `report`, which keeps it for the session and returns
  its result text as the MCP result. The session returns the kept outcome, so the loop never parses text.
  Each Tool has its own registration (`serve_get_board`, …), so a session can offer any list of them (#220).
  The registry is a parameter of `McpToolServer`; by default it is `kingsturn_tools(lichess_opening_book())`,
  whose order is the fixed order, and tests pass their own to serve a Tool that is not a move.
- **Notes (#23):** `write_note` returns a `NoteWritten` outcome. The loop records it as a valid call and
  keeps the last Note on the Turn record (`note_written`, `note_truncated`). The Game runner holds each
  side's last Note and passes it into the next Turn of that side only: `TurnSituation.note` makes
  `render_turn_message` append it, and `play_turn(note_received=…)` stores it on that Turn. The Note crosses
  Turns in the runner, never in the Tools, so a Turn's Tools still see only the Game.
- **Opening book (#23, ADR-0025, amended #168):** `domain/opening_book.py` parses the book's text and
  answers `lookup(board)` by EPD; it reads no files. `adapters/opening_book.py` reads the vendored Lichess
  files (`adapters/opening_book_data/`) once per process. `McpToolServer` holds that book and its `lookup_opening`
  registration (`serve_lookup_opening(book)`) passes it to `BoardTurnTools.lookup_opening(book)`, which formats the answer.
- **Chess facts (#168):** `domain/board_facts.py` computes what the Observe and Calculate Tools report
  (`material`, `occurrences`, `attackers` with pins and en passant takers); `domain/sides.py` names a side
  (`color_name` "white" for records, `side_name` "White" for texts). `turn_tools.py` only words them. The
  wall clock the application reads has one alias, `application/ports/clock.py` `Clock`.
- **Standalone mode (`adapters/mcp/__main__.py`, #22):** `python -m kingsturn.adapters.mcp` builds the same
  server with `build_server` over a `BoardTurnTools` for one fixed position (FEN plus UCI moves) and runs it over
  stdio. Its `report` just returns the outcome's text, since no Agent loop records outcomes there.
- **Loop (`application/agent_loop.py`):** calls `run_tool_call` and converts each outcome into a
  `ToolCallRecord` in one place (`_record_outcome`). An accepted move sets the record's move and ends the
  Turn; an Illegal move attempt or a Malformed tool call is counted against the Turn budget. The loop has
  no classification of its own. A call requested after the Turn ended is
  still recorded as skipped by the loop.
- **The `text` Tool-call protocol (#24, ADR-0007):** when the Harness version says `text`, the loop sends
  no function definitions. `application/text_protocol.py` appends the protocol's instructions and the
  Tools from the session's list (name, description, JSON schema) to the system prompt, and every model
  call carries the stop sequence `</tool_call>`. The reply goes through the pure parser
  `domain/text_tool_calls.py` (`parse_reply`; the JSON of a Model is read by `domain/model_json.py` under both
  protocols, #350), which returns a `TextToolCall`, a `MalformedBlock` (unparseable, an unknown Tool or
  bad arguments, told apart by its reason) or `NoToolCall`. A `TextToolCall` runs
  through `run_tool_call` like a native call (so a call the server refuses is Malformed the same way); a
  `MalformedBlock` becomes a `MalformedToolCall` outcome without reaching a Tool; `NoToolCall` (no block,
  or a block cut off at the output-token limit) gets the Harness's reminder, as a native reply without a
  tool call does. The reply is kept in the conversation only up to the end of its first block; text after
  it is logged and stays only in the raw response. The tool result goes back as a user message between
  `<tool_result>` tags. Tool calls of a `text` Turn have the id `text_<model call>`.

Function definitions, Tool descriptions, result texts and the stored trace are unchanged, and a test pins
the definitions offered for the `bare` Tool set (`test_turn_rules.py`).

### Model-call recording (#103, spec #93)

`application/model_call_recording.py` sits next to the `ModelClient` port (`application/ports/model_client.py`).
It turns the whole outcome of one model call into the trace records of its Turn:

- `record_model_call(sequence, model, outcome, price_table) -> ModelCallRecording` is the one public
  function. `outcome` is the `ModelResponse` or the `ModelCallFailure` the port raised.
- `ModelCallRecording` holds `model_call` (the priced `ModelCallRecord`, `None` when the call failed),
  `transient_failures` (one `transient_failure` event per retried attempt, linked to the call's sequence,
  the would-be sequence for a failed call, #98) and `final_failure` (the event that aborts the Turn,
  `None` when the call got a response, ADR-0016).
- Pricing is injected: the function takes a `PriceTable` (`domain/pricing.py`), and the Agent loop passes
  the one `play_turn` was given. Cost and `price_table_version` are set together or not at all.

The Agent loop (`agent_loop.py`) calls `complete`, catches `ModelCallFailure`, passes the outcome to the
module, stores the recording with `_store` and applies the Turn rules: an abort ends the Turn, the empty
reply rule (#55) and the no-tool-call reminder stay in the loop. The loop contains no field-by-field copy
of a port exception or a failure (checked by grep in the PR).

**Port failures.** Every exception the `ModelClient` port raises derives from `ModelCallFailure`
(`ProviderUnavailable`, `ModelRequestRejected` and its subclass `MalformedResponse`,
`ModelClientNotConfigured`). The loop catches the base class only, so a new failure needs no loop change.

**Provider replies are validated by a schema** (#153). The Foundry adapter reads a 200 reply with a strict
Pydantic model of the chat-completion fields it uses (`_Completion` in `adapters/providers/foundry_wire.py`):
a wrong JSON type is never coerced (a token count of `"12"`, `true` or `3.5`, a `usage` of `0`), unread
fields are ignored and `null` counts as absent. A body that is not JSON is `ProviderUnavailable` (a
gateway page); JSON that fails the schema is `MalformedResponse` (`request_rejected`), whose message names
the first failing field, with the raw request and response kept. Token errors are caught by name only:
azure-core's `ClientAuthenticationError` (which azure-identity's `CredentialUnavailableError` subclasses)
is `not_configured`, its transport errors and `OSError` are retried as `ProviderUnavailable`, and anything
else is a bug that reaches the Turn's fault boundary as `internal_error`. The ports carry Tool arguments
and parameter schemas as `JsonObject` (`application/ports/json_value.py`, a recursive `JsonValue`), not
`Any`.

**How to add a port failure kind.** Only in the model-call recording module and the port:

1. Add a `ModelCallFailure` subclass to `ports/model_client.py`, with the fields the trace needs.
2. Add one value to `InfrastructureEventKind` in `domain/turns.py`. The stored string is the new value,
   and it never changes once stored.
3. Add one `case` to `_failure` in `application/model_call_recording.py` that builds the
   `InfrastructureEvent` of that kind from the exception's fields.

Add a Turn-level test at the `play_turn` seam (`test_turn_infrastructure_events.py`) that scripts the new
failure with the fake Model client. Nothing in the Agent loop, the Game runner or the HTTP adapters changes.

## 8. Cross-cutting concepts

- **Concurrency:** async end to end on anyio (ADR-0015): the HTTP API, the Agent loop, model calls and
  the MCP SDK share one event loop. The application layer imports no `asyncio` (#149, enforced by
  `test_dependency_rule.py`); asyncio appears only at the hosting edge (`main.py`, `runner.py`) and
  in the python-chess engine adapter, whose API is asyncio-based (ADR-0015 amendment). Database access
  is synchronous SQLAlchemy for now, so it never runs on that loop (#148, PY-9): a route handler
  that only touches repositories is a plain `def` (FastAPI runs it in its threadpool), and async code
  calls a repository through
  `anyio.to_thread.run_sync`. Otherwise a request would stall the Game worker, and so the Game it
  plays. `test_requests_never_block_the_worker.py` holds requests open and waits for worker polls
  (`AppDependencies.worker_polled`) meanwhile.
- **Configuration:** 12-factor; environment variables parsed by `pydantic-settings` (`backend/src/kingsturn/config.py`).
- **Secrets:** `.env` locally, Key Vault + managed identity in Azure.
- **Observability (#47):** `backend/src/kingsturn/observability.py`. `create_app` calls
  `configure_logging(settings.log_level, settings.third_party_log_level)` once (idempotent): the JSON
  handler sits on the **root** logger, so every record writes exactly one line (#78). `kingsturn.*` is
  at `KINGSTURN_LOG_LEVEL`; `httpx`, `httpcore` and `azure.*` are at `KINGSTURN_THIRD_PARTY_LOG_LEVEL`
  (default WARNING, so their per-call INFO lines stay out, while their warnings are JSON too). The root
  handler also makes the MCP library's `logging.basicConfig()` (run whenever an `MCPServer` is built,
  i.e. every Turn) a no-op. Lines are one JSON object per line to stdout — `timestamp`, `level`, `logger`, `message`, `request_id`, any fields
  passed with `extra={...}` as top-level keys, and `exc_info` with the traceback. Uvicorn's own
  handlers are removed, so its startup and error lines (`uvicorn.error`) are JSON too, and its access
  log is turned off (#85). Instead `RequestIdMiddleware` logs one INFO line per request on
  `kingsturn.http` — message `GET /api/health 200` with `method`, `path` (never the query string),
  `status_code` and `duration_ms` — under the request's ID, so a request can be joined to the lines it
  caused. This is done in `configure_logging`, so it holds however uvicorn is started. `RequestIdMiddleware` (outermost) gives each HTTP request an ID —
  a safe incoming `X-Request-ID` (`[A-Za-z0-9._-]{1,64}`) is kept, otherwise a new UUID — binds it in a
  contextvar for the request and returns it in the `X-Request-ID` response header. An error nobody handled is
  answered inside it (`InternalErrorMiddleware` in `problems.py`, #349), so a 500 and its log line carry the ID too. A log-record factory
  stamps the ID on every record when it is created, so every handler sees it. A Game is played by the
  worker, not inside a request, so its lines carry the ID `game-<game id>` instead. Logged today: a WARNING per Foundry retry
  (`model`, `attempt`, `status_code`, `sleep_seconds`, `error`), a WARNING with traceback when the
  database health check fails (`database` URL with the password masked), and ERRORs for internal errors
  in a Turn or Game (#54). Container Apps collects stdout into Log Analytics. Next: OpenTelemetry →
  Application Insights once it exists.
- **Testing:** test-first, at the seams agreed in the spec (#14): the Turn rules at `play_turn`
  (`test_turn_rules.py`: the scripted fake Model client and the real in-process MCP tool server, no
  PostgreSQL, no HTTP, no worker; each test plays one Turn with an Agent built in the test); the
  Game runner and worker lifecycle on an in-memory `GameRepository` (`in_memory_games.py`, test
  support) with no database (`test_game_runner.py`, `test_game_worker.py`, and for the stale-Game
  sweep `test_sweep_aborts_orphaned_games.py` and `test_sweep_finishes_decided_games.py`); the Game
  repository port as one contract suite that runs against both that in-memory adapter and PostgreSQL
  (`test_game_repository_contract.py`), with the PostgreSQL-only guarantees (SKIP LOCKED claims, the
  row lock against a sweep) in `test_game_repository_postgres.py`. The Game read model is round-tripped
  there field family by field family (`test_game_repository_contract.py`, on both adapters) and its
  NUL replacement and legacy rows on PostgreSQL (`test_game_read_model_postgres.py`). The HTTP API
  through `create_app(settings, AppDependencies(...))` has a golden test of the served JSON and smoke
  tests for the lifecycle, the cost serialization and the error statuses (`test_games_api.py`), with fakes injected for external services and a real
  PostgreSQL (a throwaway database per test session); pure domain functions where edge cases are
  many. The frontend is tested with Vitest and MSW (`frontend/src/test/`). Two Playwright tests
  (`frontend/e2e/`, #202) check that the parts work together: in a real browser they queue a Game pair,
  watch a Game live and replay one, against a Compose stack with PostgreSQL, Stockfish and the real Tool
  server, where only the Model is a fake (`compose.e2e.yaml`, `backend/tests/e2e_app.py`).
  Shared support in `backend/tests/` (support modules; no test module imports another, #162): `fakes.py` (`FakeModelClient`, `GatedModelClient`,
  `FakeClock`, `FakeReferee`), `app_client.py` (the one builder of the app under test, and the
  requests the API tests share), `known_games.py` (Fool's mate, its Referee lines and boards built from moves),
  `played_experiment.py` (the seeded Experiment's three known Games or one Fool's mate, played and
  evaluated),
  `trace_records.py` (typed builders of trace records), `tool_turns.py` (an Agent built in the test and
  one Turn of it, or one Tool call), `clocks.py`, `game_seats.py`, `in_memory_games.py`, `in_memory_configuration.py` (the v1
  Experiment as a `ConfigurationRepository`) and `seeded_worker.py` (that Experiment on the
  in-memory Games, with its clock and Game worker); a contract suite every `ModelClient`
  must pass (`test_model_client_contract.py`), hypothesis property tests for the chess rules
  (derandomised: one profile in `conftest.py`, so every run draws the same examples) and golden PGNs in
  `tests/fixtures/pgn/`. No backend test sleeps: the app
  builder wires a poll counter into the Game worker (`worker_polls.Polls`, as
  `AppDependencies.worker_polled`), so waiting for a Game to end reads it again after each worker
  poll, and a test that shows the worker did *not* claim a Game (a stopped queue, a Spending cap)
  waits for a few more polls, never for wall-clock time (#160, #162).
- **Dependencies:** `create_app` takes an `AppDependencies` bundle (database, model client, tool
  server, Referee and its settings, the seed source, whether the Spending caps hold the worker, and a
  worker-poll callback for tests). Production builds it from settings (Foundry when
  `KINGSTURN_FOUNDRY_ENDPOINT` is set; Stockfish when a binary is configured or found); tests pass their
  own, typically `FakeModelClient` and `FakeReferee`.

## 9. Risks and technical debt

| Risk | Mitigation |
| --- | --- |
| Token costs during experiments | Turn budgets, Spending caps per Experiment and globally checked before each Game (ADR-0027), cost recorded per model call, cheap models for development. |
| Provider API drift | Provider adapters isolated behind `ModelClient` port; contract tests per adapter. |
| Long Games exceed HTTP timeouts | Requests only queue Games; the Game worker plays them in the background (ADR-0019) and the UI polls the Game while it is queued or running. |
