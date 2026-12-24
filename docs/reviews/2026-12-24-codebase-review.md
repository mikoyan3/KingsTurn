# Review of the whole codebase, December 2026

**Dates:** 2026-12-23 and 24 · **Parent issue:** #322 · **Measured against:** `CODING_STANDARDS.md` as rewritten in #321 ·
**Kind:** read and fix. Sixteen areas, one pull request each, all merged on green checks.
One bug fix, #376, changes a screen and waits for the owner.

## In short

- **Every hand-written file of the scope was read in full once:** 529 files, 70,266 lines, in `backend/src`, `backend/tests`,
  `frontend/src`, `frontend/e2e`, `analysis/` and `scripts/`. No two areas shared a file.
- **895 problems were fixed,** against 42 rules. The pictures of the screens before and after are the same, no text a Model
  receives changed, and neither did a stored value.
- **Real bugs got pull requests of their own,** with a test that failed first. The ones that touched research data: a Model
  could escape a lost Game by writing nonsense (#350), and a decided Forfeit could disappear (#370).
- **What is left has a reason,** below. What would change a screen waits for the owner in #381.

## How it ran

Subagents on Claude Sonnet 5.6 read and fixed. The leading session on Claude Opus 5.6 read every diff, ran a standards review, a
spec review and `/code-review high` on each branch, and merged. Two pull requests came first and switched on lint rules (#323,
#324), so that the areas were read with those rules on.

"No behaviour change" was checked, not assumed: 102 pictures of the screens in two themes and three window sizes per frontend
branch, 46 pictures of the 3D scene with a fixed clock, 309,949 moves read by the old and the new parser, the generated API
contract, and all backend tests on a database per branch.

**How the numbers were made.** Each subagent listed the problems of its area with the rule. One pattern in several places of an area
counts once or per place, as the subagent saw it, so the numbers show where the work was and are not exact to the last one. The
largest single pattern is GEN-1 in #375: 72 files where a section number did not name its document.

## Per area

| Area | Issue | Files | Lines | Problems fixed |
| --- | --- | ---: | ---: | ---: |
| Backend: domain and its tests | #325 | 41 | 4,901 | 35 |
| Backend: application | #326 | 36 | 4,536 | 27 |
| Backend: HTTP, MCP, Engine, entry points | #327 | 31 | 4,280 | 40 |
| Backend: storage, Provider, example Turn | #328 | 32 | 4,573 | 41 |
| Backend tests: HTTP API | #329 | 31 | 4,902 | 71 |
| Backend tests: Games, storage, worker | #330 | 24 | 5,266 | 57 |
| Backend tests: Turns, Tools, Models | #331 | 16 | 3,781 | 30 |
| Frontend: shell and shared code | #332 | 80 | 6,028 | 22 |
| Frontend: Compare, Home, Models, Queue, Spending, browser tests | #333 | 39 | 4,402 | 25 |
| Frontend: AI setups | #334 | 19 | 3,087 | 22 |
| Frontend: Game viewer | #335 | 39 | 6,234 | 49 |
| Frontend: Experiments | #336 | 63 | 6,288 | 73 |
| Frontend tests: Experiments | #337 | 14 | 3,092 | 70 |
| Frontend: How it works, in words | #338 | 22 | 4,596 | 25 |
| Frontend: How it works, 3D scene | #339 | 14 | 2,647 | 22 |
| Scripts, hooks, notebook | #340 | 28 | 1,653 | 39 |
| Lint rules switched on, backend | #323 | – | – | 23 |
| Lint rules switched on, frontend | #324 | – | – | 50 |
| Patterns across the backend | #373 | – | – | 53 |
| Patterns across the frontend | #375 | – | – | 121 |
| **All** | | **529** | **70,266** | **895** |

## Per rule

| Rule | Fixed | Where |
| --- | ---: | --- |
| GEN-1 | 125 | #325 2, #326 6, #327 5, #328 5, #330 1, #332 5, #333 3, #335 10, #336 9, #337 3, #338 3, #340 1, #375 72 |
| GEN-2 | 83 | #325 2, #326 5, #327 6, #328 2, #329 8, #331 4, #332 1, #333 5, #334 7, #335 3, #336 21, #337 3, #338 1, #339 4, #340 11 |
| GEN-3 | 2 | #323 1, #339 1 |
| GEN-4 | 4 | #324 2, #326 1, #328 1 |
| GEN-5 | 144 | #324 1, #325 6, #326 1, #327 13, #328 5, #329 9, #330 12, #331 5, #332 3, #333 9, #334 4, #335 3, #336 14, #337 5, #338 7, #339 2, #340 3, #373 2, #375 40 |
| GEN-6 | 61 | #323 1, #324 23, #325 2, #326 1, #327 2, #328 2, #330 2, #331 4, #332 1, #333 1, #334 2, #335 2, #337 1, #338 5, #339 1, #340 1, #373 10 |
| GEN-7 | 3 | #325 1, #332 2 |
| GEN-8 | 27 | #323 5, #325 3, #328 3, #330 2, #333 1, #334 1, #335 1, #336 3, #337 2, #338 1, #339 4, #340 1 |
| GEN-11 | 55 | #325 4, #326 4, #327 2, #328 11, #329 1, #330 3, #331 1, #332 1, #333 2, #334 4, #335 5, #336 9, #338 5, #339 2, #340 1 |
| GEN-13 | 25 | #326 1, #327 1, #328 2, #330 2, #335 7, #336 3, #338 1, #339 1, #375 7 |
| GEN-14 | 29 | #325 7, #326 1, #327 1, #328 2, #329 2, #332 4, #333 3, #334 1, #335 4, #337 2, #339 1, #375 1 |
| ARCH-1 | 1 | #329 1 |
| ARCH-2 | 1 | #373 1 |
| ARCH-7 | 3 | #326 3 |
| ARCH-8 | 4 | #327 2, #333 1, #339 1 |
| TS-3 | 31 | #324 21, #335 2, #336 4, #338 1, #339 2, #375 1 |
| TS-6 | 9 | #335 3, #336 3, #338 1, #339 2 |
| TS-7 | 1 | #335 1 |
| TS-10 | 3 | #324 3 |
| TS-11 | 11 | #332 4, #335 4, #336 2, #337 1 |
| R-7 | 4 | #332 1, #335 1, #336 2 |
| R-8 | 1 | #336 1 |
| R-9 | 5 | #334 2, #335 1, #336 2 |
| PY-1 | 40 | #340 1, #373 39 |
| PY-2 | 1 | #340 1 |
| PY-4 | 48 | #323 2, #325 3, #327 2, #328 5, #329 13, #330 16, #331 2, #340 5 |
| PY-5 | 1 | #330 1 |
| PY-7 | 1 | #327 1 |
| PY-13 | 1 | #327 1 |
| PY-14 | 1 | #330 1 |
| PY-16 | 8 | #323 4, #327 1, #328 1, #340 2 |
| PY-17 | 9 | #323 9 |
| API-1 | 1 | #334 1 |
| ERR-1 | 6 | #340 6 |
| ERR-4 | 1 | #327 1 |
| ERR-6 | 9 | #327 1, #328 1, #329 2, #340 5 |
| TEST-1 | 1 | #340 1 |
| TEST-2 | 28 | #329 5, #330 10, #331 5, #337 8 |
| TEST-5 | 4 | #329 3, #373 1 |
| TEST-6 | 87 | #325 5, #329 25, #330 5, #331 5, #335 1, #337 45, #339 1 |
| TEST-8 | 9 | #329 2, #330 2, #331 4, #335 1 |
| TOOL-4 | 7 | #323 1, #326 4, #327 1, #328 1 |

## What the numbers say

- **Names and copies, not danger.** More than a quarter of all problems are GEN-2, GEN-5 and GEN-13: a name that says something else, or
  the same thing twice. No secret stood in the code, no path led around the sign-in, and the app builds no SQL from strings. The one finding
  about security was missing limits on input (SEC-2, #348).
- **Tests were weaker than they looked.** 28 tests passed for the wrong reason (TEST-2): a sort of data that was already sorted, a rule
  that passed on an empty folder, an order that could not be seen. 87 held two behaviours, or had a name that promised more than
  they checked (TEST-6).
- **A lint rule finds in one go what readers find one by one.** Switching rules on brought up 73 problems before anybody had read a
  file, 23 of them unused exports.

## Bugs found on the way

Each was fixed in a pull request of its own.

| Issue | What was wrong | Found by |
| --- | --- | --- |
| #344 | The setup script stopped before the sign-ins on a new machine. | reading |
| #348 | Requests with a NUL character or a huge limit were answered with 500; a template's placeholder could grow without end. | trying odd requests |
| #349 | An answer 500 had no request ID, and neither did its log line. | trying odd requests |
| #350 | Unusable JSON of a Model aborted the Game instead of counting as a Malformed tool call. | trying odd inputs |
| #354 | An overlong Tool name, call id or finish reason lost the Turn. | reading |
| #368 | An app that closed at the wrong moment left the worker lock behind. | a test that failed once in many runs |
| #370 | A decided Forfeit was lost when closing the Tool session failed. | reading |
| #374 | Six small bugs of the web app: forms, the Cost tile, Compare, the board, the API client. | reading, then confirmed |
| #376 | "How it works": the Reduced motion switch, overlapping text, Next during a movement. | reading, and pictures. Its pull request waits for the owner. |

Whether #350, #354 or #370 ever happened in a stored Game was not checked. An aborted Game with an `internal_error` event would show it.

## What is left, and why

### MUST rules

| Rule | Where | Why it stays |
| --- | --- | --- |
| R-12 | The queue's popover, the move list of a queued Game, the New experiment form | A loading, empty or error text would change the screen: #381. |
| ERR-2 | A lost connection shows the browser's own words | A new text on the screen: #381. |
| GEN-6 | Members of the 3D scene's interface; `ApiError.status` and `.code`; `AssistantMessage.reasoning_content` | ADR-0038 agreed on the interface before the scene was built, and ADR-0029 makes the two fields the client's promise. The third is described in `experiments.md`, so removing it is a decision about the port. |
| GEN-7 | `OPENING_BOOK_VERSION` is read by no code | ADR-0025: it records the vendored commit. |
| GEN-8 | The numbers of the drawn textures of the 3D scene | They are the drawing. A name per number would say less than the picture. |
| PY-9 | The Game worker's short database calls block its event loop | ADR-0015 accepts it for now. |
| ARCH-5 | `azure.identity` is imported inside a function | It takes over a second to load, and only a client without an API key needs it. |
| TS-3 | Two assertions in the facts of "How it works", each with its reason on the line | A JSON import widens the types; a test compares the files with them. |
| ARCH-8 | GitHub's answers in `scripts/gh/` are typed and not validated | Tools of our own: a wrong shape fails at the first key. |
| ERR-1 | `check-database-health.sh` hides what a failed probe prints | It asks again and again while the app starts, and failing is normal then. When it gives up, it says so and the deploy stops. |
| ARCH-1 | `frontend/scripts/example-tokens.ts` imports a type from inside the "How it works" facts | It writes the very file that the type describes, and nothing else needs the type. |
| TEST-1 | Fixes in shell scripts, the setup script and two hooks have no test | `scripts/` has no place for shell tests. They were tried by hand with a failing command. |
| TEST-2 | Two workers that claim a Game at once are not forced to overlap; one test of the AI setup form asks for a CSS class | The overlap would need a hook in the claiming code. A monospace font has no accessible handle. |
| API-3 | `conftest.py` builds the names of its test databases and tables into SQL | A name can't be a bound parameter, and these are generated by the tests. |
| ARCH-3 | `standing.ts`, pure logic, imports a type of TanStack Query's results | A type only, which leaves no trace in the built code. |
| PY-13 | The migration command prints | People and the deploy read its output, and the rule allows commands. |

### SHOULD rules and patterns

| Rule | Where | Why it stays |
| --- | --- | --- |
| PY-16 | Closed sets typed `str` in read models and API answers | They are stored and served that way. Changing the type changes the API contract. |
| GEN-11 | Twelve long files and functions | Each says at its top why it belongs together: one contract, one `switch` over every case, one state. |
| ERR-6 | Three error texts of the domain, the MCP server's own errors, a bad database URL | A Model reads the first two or their neighbours; the third would print a password. |
| GEN-5 | Fixtures of two lines per test file; the waiting loops of the deploy scripts | A test file can be read alone. The loops wait for different Azure commands, and nothing here can test them. |
| ERR-5 | `fetch` has no timeout; Stockfish's closing has none | A timeout changes what a user sees after a slow answer. The second only matters while the process ends. |
| API-6 | Small lists have no pages | They hold a handful of entries. |
| TEST-5 | Tests of the whole app run on the real clock | They wait for the worker's own polls, not for a time. |
| GEN-1 | "design 6.1" in 49 files of "How it works" | **The rule changed** (#375): a file may name the document once at its top, and these do. Naming it hundreds of times would bury the comments. |
| GEN-5 | The places that round with `toFixed(1)` | `Intl` rounds ties differently, so one shared format would change numbers on the screen. |
| GEN-5 | The frontend's list of Tools is compared with a recorded backend file | A Tool that is added only in the backend is not noticed. A list served by the API would close the gap. |

### Questions of research data, for the owner

- An impossible pawn move, such as `e4e3`, is called `path_blocked`. The kind is a metric, and a Model reads the text.
- The `write_note` Tool tells every Model "500 characters", although the limit belongs to the Harness version.
- The PGN that is stored has no date, and the one that is downloaded has.
- When a Game was aborted, the Rating's resampling groups the Games in pairs differently from the screens.

## What was not checked

- The deploy scripts and the setup script were read, and their parts tried by hand. They were not run against Azure or on a new
  machine.
- The files that configure tools (`eslint.config.js`, `vite.config.ts` and their kind) were not an area. The lint rules in them were
  worked on in #323 and #324.
- No Game was played with a real Provider, because that costs tokens.
