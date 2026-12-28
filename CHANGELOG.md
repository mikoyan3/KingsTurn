# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning: [SemVer](https://semver.org/).

## [Unreleased]

### Fixed

- The "How it works" page after its final check (#309, design 4.2, 12.1, 18, research design §34.23): text on the panels can be
  read when a black piece or a bright light passes behind them, and so can the line of keys under the transport, the dimmed tokens
  of step 3.2 and the small lines under the pieces. A plate's parts now appear without late frames, and "Technical details" in a card is
  28 px high to aim at.

### Added

- An opening sequence on the "How it works" page (#307, design 3.1, 15, research design §34.21): whoever enters at `/how-it-works`
  sees the title, six sleeping pieces whose seams light up one after another, and the flight down to the Pawn, where the point
  appears. Any key, click or tap skips it. It plays once per page load, and not with reduced motion or in text-only mode.

- A lighter mode for the "How it works" picture (#308, design 3.5, 4.4, 12.1, 14, research design §34.22): on an integrated or software
  graphics adapter the page starts in it, and it switches by itself, with a message, when full quality is too slow. A new pill shows
  the quality and switches it; the reader's choice then stays until the page is left. If the graphics card takes the picture
  away, the same step returns with it, or after 3 s the page goes on in words only.

- "All six pieces" on the "How it works" page (#306, design 3.1, 4.2, 4.5, 5, 9, 10.2, 11.3, research design §34.20): from any step
  the camera pans out to all six pieces and the six channels between them, and `/how-it-works/all` opens that view. A press on a
  piece or on its label enters it, with the point at its gate. "Back to the tour", → and Esc return to the step the reader left.

- The King in the "How it works" picture (#305, design 6.7, 8, 9, 11.3, 12.3, research design §34.19): the point crosses a
  green channel to the sleeping King. Once the game is over in the panel, his seams light up in green from the foot upward:
  the referee wakes. Inside, three plates show the evaluation of every position as a line that draws itself, what each move
  cost with its class, and both accuracies. A click on him or on a plate opens its card. All 31 steps now have their picture.

- The Rook in the "How it works" picture (#304, design 6.6, 8, 11.3, 12.3, research design §34.18): the submitted move goes up
  through the Knight and through an orange channel to the Rook, a castle gate with six battlements. Inside, four plates
  show the check of the move, a refused try with a circle for each try the limit allows, the knight sliding from f3 to e5,
  and the record of the turn. A click on him or on a plate opens its card. In a narrow or tall window his long name takes two
  lines.

- The round trip in the "How it works" picture (#303, design 4.5, 6.5, 9, 10.2, 11.3, research design §34.17): in steps 4.4
  to 4.7 the Queen and the Knight stand side by side, and the point goes back and forth between them through an orange and
  a blue channel. The seams of a piece light up one after another as the point passes. A click on either channel opens the
  card "Ask, answer, ask again", and a label under each foot names the piece.

- The Knight in the "How it works" picture (#302, design 6.5, 8, 11.3, 12.3, research design §34.16): the model's answer
  travels through an orange channel from the Queen to him. Inside, three plates show the request being read, matched to a
  tool, and answered from the rules of chess and this game, where the point turns from orange to blue. A click on his head
  or a plate opens its card. The camera stays high until the point comes down, so that it never leaves the window.

- The point travels between the pieces of the "How it works" picture (#301, design 6.3, 8.4, 9, 11.3, 12.3, research design
  §34.15): it leaves the Pawn through a blue channel, reaches the Bishop, and goes on to the Queen, while the old piece
  closes, the next one appears and the camera flies along. Inside the Bishop four plates show how the instructions, the way
  to ask, the tools and the turn message become one prompt. A click on a channel opens its card. The real
  texts on the plates are monospace (#405).

- The "How it works" picture begins where its story does (#300, design 6.2, 8, 10.2, 12, research design §34.14): the Pawn
  stands at step 1.0 with the point at its gate, opens, and shows the board, the one line of text and the turn message on
  three plates whose parts appear one after another. A click on a plate opens its card, and "Look inside" shows all three.

- The "How it works" cards about the point and a channel can be opened by keyboard and in the text-only layout (#399, design
  4.1, 4.3): the panel's heading "The point carries" opens the point's card, which has a button to the channel's.

- The point of light, and a picture the reader can touch, on "How it works" (#299, design 4, 5, 7, 11, research design
  §34.13): the point waits at the Queen's gate at step 3.0, travels up through her on Next, turns from blue to orange, and
  stands above her crown at 3.4; at a station it is not shown. A click on a part opens its card and a click on nothing
  closes it; the part under the pointer is named; a drag turns the piece and the wheel comes closer, until the next step
  straightens the camera. Two new cards explain a channel and the point.

- The Queen opens in the "How it works" picture (#298, design 4.5, 5, 6.4, 8.3, 10 to 12, research design §34.12): from
  step 3.1 her slices stand apart and show the model's work in her gaps: the turn message cut into 83 tokens, weighed in
  layers, and the answer written token by token, in step with the panel. "Look inside" opens the current piece with all its
  stations at once, with a pill beside each of the Queen's that opens its card; a second press or Esc closes it. The
  caret of step 3.3 now stands right after the last token.

- The "How it works" picture has its first piece (#297, design 4.5, 8, 10, 13, research design §34.11): the matte black
  Queen stands in the space at the model's steps, closed, with light in her seams, her entry gate and exit, a pool of
  light and a contact shadow. The camera frames her by the fit rule of design 10.1 in any window and moves her over when
  a card opens. Her label beside her says where she runs and opens her card; it is a button in the tab order between
  the panel and the transport. Steps of other pieces still show the empty space.

- The "How it works" page has a place for its picture (#296, design 3.3 to 3.5, 13, 17, research design §34.10,
  ADR-0038): in a window of at least 1024 × 640 it fills the window, and a 3D scene in its own chunk (plain three.js,
  loaded after the words) draws the dark or light space behind the panel, with fog, dust, light and a film look. Without
  WebGL 2, in a smaller window, or when the scene fails, the page is text only and one line says why; it switches both
  ways as the window is resized and keeps the step. A "Reduced motion" pill starts from the system's setting. A lint rule
  keeps three.js inside the scene, and CI holds its chunk to 220 KB gzipped.

- The "How it works" page now tells the whole story in words (#295, design 6.6, 6.7, 7.3, research design §34.9): steps
  5.0 to 5.4 (the rules accept Nxe5, a refused try of Black's, the board changes, the Turn is recorded) and 6.0 to 6.3
  (the game ends and the referee judges it: each position's evaluation, each move's cost and class as a badge, each
  side's accuracy), with their cards and "Technical details" from the facts. Step 6.0's moves appear one after another,
  all at once with reduced motion. The map shows all six pieces; Next stops at 6.3.

- The "How it works" page now starts where a Turn starts (#294, design 6.2, 6.3, 6.5, 7.3, research design §34.8):
  steps 1.0 to 2.4 (the position and the AI setup) and 4.0 to 4.7 (the tools and the round trip between the model and
  them), in words, with what the point carries built from the facts (moves, the FEN, the turn message with its filled
  blanks, the system message part by part, folded messages with their tokens, the growing conversation) and their
  explanation cards with "Technical details". `/how-it-works` is now step 1.0; the map has a bar for each of the four
  pieces told so far.

- The "How it works" page, in words, with the model's steps (#293, design 3 to 7, research design §34.7): a link with
  its pawn icon, last in the top bar; steps 3.0 to 3.4 with their numbers, captions, what the point carries (the real
  prompt and tokens from the facts) and what each step changed; Next, Previous, ← and →, a map, Reset, and the
  explanation cards with "Technical details". Every step has its own address, which is replaced, not pushed. The page is
  loaded on demand. The top bar's page names now hide below 1280 px instead of 1024 px, so seven links never make it
  scroll sideways.

- The "How it works" page's facts, generated from KingsTurn's own code (#292, design 16, research design §34.6):
  `npm run generate:facts` plays the example Turn through the Agent loop, the Tools and the `text` parser with the
  Model's three answers scripted, judges the example Game from the recorded Stockfish 15.1 lines with the move quality
  code, and counts the tokens (`o200k_base`). The two files are committed and typed; CI's frontend job and
  `scripts/check.sh` fail when they are stale and name the command that fixes them. No screen changes yet.

- The final check against Final mix (#264, research design §33.23, product design §11.31): every screen compared with
  the prototype at 1440×900 and 1366×700 by measuring both, each row of the comparison marked done. Fixed: the AI setup
  form's Tool rows (Final mix's 8px padding, the changed-Tool mark outside the row), the subtitle's spacing, the light
  theme's illegal try (`#d93a3a`; Final mix's pink is 1.8:1 there at worst) and the last glossary capitals on screen, the API's
  error sentences included. `tokens.test.ts` now measures every colour pair added for Final mix in both themes.

- Final mix's motion (#263, research design §33.22, product design §11.30): the background glows lean toward the side
  whose Model is thinking (Game viewer and Home), a screen's blocks, tiles and Agent panels rise in one after another,
  advantage lines and the story of the Game draw themselves, and none of it moves under reduced motion. The glows
  rest at 75% of their former strength so that the leaning one never passes the strength contrast was measured at.
- AI setups can be built from zero (#261, research design §33.20): "New AI setup" opens `/harnesses/new` filled with
  starting values the API serves (`GET /api/harness-versions/starting-values`: a neutral prompt, the standard Turn
  message template, `text`, "Move only", no Explanation, the provider's default randomness and the default Turn
  budget). The side pane is "This setup", a summary with no change count or warning, and asks "Why this setup?".
  `based_on_id` is optional on `POST /api/harness-versions`; without it the version is the root of a new lineage.
- Models, Spending, the Experiments list and the new-Experiment form in Final mix's patterns (#262, research design
  §33.18): Models is one card per Model (badge, display name, "How it asks for tools", "Last check", price,
  deployment); Spending is a meter pane over "By experiment" meters and "By model" bars, every number in text, unpriced
  model calls in the warning box; the Experiments list has "New experiment" beside its title and its table in a glass
  panel; the form sits in a glass panel. Words on these screens and in the pre-start estimate in sentence case.
- AI setups as a list page and Final mix's three-pane form (#260, research design §33.10, §33.19): `/harnesses` has
  the list, the comparison and the main button "New AI setup"; "New version from this" opens
  `/harnesses/new?from=<id>`. The form pane has Name, Prompt, "Ask for an explanation", a Randomness slider and a
  closed "Technical details"; the Tools pane has three base-set buttons, a line naming the preset or "Custom choice",
  a switch per optional Tool, "Always on" for "Play a move" and a mark beside a changed Tool; the "What you changed"
  pane lists the changes in Final mix's words, asks "Why this change?", previews what the model reads and keeps
  "Save AI setup" disabled, with its reason, until something changed and the note is written. Words in sentence case.
- The opened Experiment tiles in Final mix's look (#258, research design §33.11, §33.15): a 42px round close beside
  the finding. "Who is ahead" between two Agents says why in a sentence, shows the score at 100px and the measure
  bars, then the win/draw/loss bar and the full leaderboard. Mini match cards put each Agent's piece and points
  above and below its board, then the ending. Each play-quality graph has its finding as a heading. Tool use shows
  each Agent's usual routine as steps joined by "then", and the other routines as smaller rows. Cost says what the
  remaining games cost at this pace, then a 16px meter and a bar per Agent before the tables. Words in sentence case.
- The Experiment overview in Final mix's look (#257, research design §33.9, §33.11): a title row with the name,
  "Watch game N" while a Game runs, "Agents and setups" and "Play more games"; the status, Opening suite and "Download
  export bundle" in the drawer; the tiles on Final mix's twelve-column grid with finding-only titles; "who is ahead"
  between two Agents as measure bars growing from the centre (accuracy, best or great moves, illegal tries per 100
  turns, thinking time per move); the two latest mini matches with their positions and endings in words; 24px
  move-class bars keeping their symbols; the heatmap in one blue; a white cost meter; "73% accuracy" and "3 games
  played" on the scoreboard. Words in sentence case.
- Compare in Final mix's look (#259, research design §33.12, §33.21): the choices as Final mix's buttons ("GPT,
  native-bare-v1" with a colour dot, white when chosen) grouped under each Experiment, newest first; removing the
  second-to-last choice is refused with the toast "Keep at least 2 to compare". Two panes: "How they played" as bar
  rows ending in "Cost per move", and "N things differ" with Model, Tools in one phrase, Asked to explain, Randomness
  and the full prompt, differing rows in bold, the other settings under a closed "Technical details", and Final mix's
  warning box under the table. Words in sentence case.
- Home in Final mix's look (#256, research design §33.3, §33.4, §33.14): the result on the background with no panel,
  a pulsing "Live now" dot and the headline as a 30px h1 by the Model's name ("Llama 3.3 is thinking", "GPT-4.1 mini
  won by checkmate"); the quoted words under it; "Watch the game" and "See the match"; the board in Final mix's large
  frame at `min(46vh, 430px)`. "Your experiments" with a plain "New experiment"; each card with a badge per Agent in
  its Model's solid fill, the match score at the right, the name and one line of progress ("A game is live. 3 of 6
  games played, 1 aborted"). Words in sentence case.

- The Game viewer's drawer in Final mix's look (#255, research design §33.8): 440px with a close button; the moves in
  a grid of move numbers with the current Move on orange and the move-class key under it; "Technical details of Qe7"
  under the moves with the whole Turn trace of the chosen Move; a "Referee" group with "Show the best move" (off at
  first) and the Evaluation set choice only when there is more than one; a closed "Game summary" and "Download PGN"
  at the foot. Words in sentence case, "Illegal tries" with its exact term in a tooltip.

- The Game viewer in Final mix's look (#254, research design §33.4–§33.7, §33.16): the scoreboard edge to edge in
  solid Model fills with the side not thinking dimmed (also on the two-Agent Experiment); Agent panels centred beside
  the board, headed "Move 8, thought for 3.9 s" or "Move 8, thinking" with bouncing dots, the steps as a timeline with
  what each Tool answered and the Move last in bold; a dock saying "Move 7: Llama plays Qe7" and how far behind the
  game the viewer is, with round icon buttons; the strip with a piece and short name per row and a block for the Move;
  the verdict with "Referee's verdict", whole-number Accuracies that count up and the story of the game filled in each
  side's colour; "Checking 17 moves" while the referee reviews. Words in sentence case ("illegal try", "Show every
  turn").

- The board in Final mix's look (#253, research design §33.17): blue squares, round corners, no coordinates and no
  yellow last-move squares; an illegal try as a red line with an X; a 550ms slide, a ghost that stays 1.7s and a
  captured piece that fades, all scaled by the playback speed and stopped under reduced motion; Final mix's frames
  round the Game viewer's and Home's boards. The closed Games tile shows each Game's position as a small SVG picture
  drawn without the board library.

- Models by plain names (#252, research design §33.6): each Lineup Model has a display name ("GPT-4.1 mini") and a
  short name ("GPT"), served by `GET /api/models` and by every Agent reference that names the Model
  (`model_display_name`, `model_short_name`; `null` outside the Lineup). Every screen shows the display name, an
  Agent as "display name · setup"; the deployment name has its own column on Models and is in a tooltip on the
  Experiments list, the Cost tile and Spending.

- The app's look matches Final mix (#251, research design §33): panels with Final mix's border, padding, 20px
  gaps and a lift on hover; pages up to 1384px wide at 1440px with no panel around the whole page; the current page
  as an orange outline on an orange tint under Final mix's line icons; the main button in Final mix's orange,
  selected choices in white, Final mix's switch, 12px-radius inputs and a 3px focus outline 2px away, in both themes.
  New shared parts: a range with a word at each end, a warning box and a toast announced as a status. Solid Model
  fills and their text colours are theme tokens. The Game queue's words are in sentence case.

- Motion that shows what changed (#225): a match score counts to its new value when a Game ends (Game viewer,
  two-Agent Experiment), and head-to-head, move-class and spend bars grow when they appear. With reduced
  motion, numbers jump and bars stand still.

- Compare: choose 2 to 4 Agents from any Experiments and see their prompts, Tools and settings side by side, with the
  number of differences and each differing row marked in words, then how they played (finished Games, Accuracy, best
  or great moves, Illegal move attempts, model time per Turn, cost per Move). No Ratings; a warning for fewer than
  5 finished Games or different opponents, and a neutral title when the opponents differ; missing numbers shown as missing; the choice kept in the address (#223).

- The remaining pages speak plainly (#224): a Harness version is an "AI setup" on screen (top bar, its page, the
  comparison, the new-Experiment form), the Experiments list shows each Agent as its Model and AI setup, and a plain
  word that stands for an exact term opens that term in a tooltip by keyboard, mouse or tap (`Term`). Every load
  error says what to do next (`LoadError`), Spending says where to start when there are no Experiments, the
  new-Experiment form shows the Spending cap and Game pairs errors under their fields, and the estimate names both
  Spending caps and what each has spent before anything is created or queued.

- Asking the Model for an Explanation (#222, ADR-0037, research design §29, §32). A switch in the Harness form,
  "Ask for an Explanation with every Move", adds Explanation sentence version 1 ("With each move, write one or two
  sentences explaining why you chose it.") on its own line after the system prompt, the same for every Model, and
  chooses the `text` Tool-call protocol; the form says in plain words that asking can change how a Model plays.
  The preview shows the exact prompt under either protocol, the change list and the comparison name the setting, and
  the Game viewer labels an asked-for reply "Explanation" ("Message" otherwise). A Move without one is not an error
  and costs no Strike. Existing versions do not ask and keep their prompts byte for byte (migration `0017`).
  Versions and Game players are served with `explanation_sentence_version`. **The export formats are now
  `kingsturn.harness-version/3` and `kingsturn.experiment/3`:** both add `explanation_sentence_version`.

- "What you changed" beside the form for a new Harness version (#221, ADR-0036). It lists every Tool switched on or off,
  every edited text and every changed setting, compared with the version it is made from, and updates while typing.
  From two changes on it warns: "You changed 3 things, so you won't know which one caused a difference." Saving is
  never blocked. The name and the Change note are not listed.

- Tools chosen one by one for a new Harness version (#220, ADR-0036). The form lists every Tool with a plain
  description and its own switch, and the old Tool sets are presets above the list; "Play a move" is always on.
  A version stores its Tools as a list. A choice equal to a preset keeps its name, any other is `custom`.
  Existing versions keep their Tools and their name (migration `0016`). `GET /api/tools` lists the Tools,
  versions are served with `tools`, and `POST /api/harness-versions` and its preview take `tools` instead of
  `tool_set`. The comparison shows which Tools differ. **The export formats are now `kingsturn.harness-version/2`
  and `kingsturn.experiment/2`:** both add the list of Tools.

- Tool use and cost tiles in plain words (#219, spec #207). The tool-use tile is a heatmap of calls per Turn with plain
  Tool names ("Check a square"), in one hue and with its numbers. It lists every Tool the Agents were offered,
  unused ones too, and says "not offered" where an Agent did not have a Tool. Opened, it adds each Agent's usual
  routine in words with how often it happens ("Check a square, then test a move, then play", in 38.0% of its
  Turns). When playing a move was the only Tool, the tile and its title say so instead. The opened cost tile
  shows the spend against the Spending cap as a bar too, and marks each Agent with its Model's colour.

- Play quality in three graphs side by side (#218, spec #207). The closed tile shows each Agent's move classes as
  a bar with their symbols. Opened, it shows the move classes, the Accuracy of every Game and the Illegal move
  attempts by move number, all in view at 1440×900. Each graph is titled with its finding by fixed rules
  ("Llama-3.3-70B-Instruct tries more illegal moves, above all after move 10"). In the new Accuracy graph every dot is
  one Game: it names the Game on hover or focus, and opens it. Below 5 judged Games plain numbers take its place.
  Agents keep their Model's colour in the lines too, and lines of one colour differ in their dashes. A
  downloaded graph carries its finding and what it shows.

- An Experiment's Games as mini matches (#217, spec #207). The opened "Games" tile shows each Game pair as one
  small match: the score, both final positions, who won and how in plain words ("Llama-3.3-70B-Instruct tried too
  many illegal moves"), both Accuracies, and who was ahead after each Move, with the same Agent on top in both
  Games. A switch shows one row per Game instead. Both views come a page at a time, include queued and running
  Games, and stay chosen when you come back from a Game. The closed tile shows the mini matches started last.
  `GET /api/experiments/{id}/games` also gives each Game's position, Forfeit reason, Game pair, Accuracies and
  White's Winning chances after each Move, and names the Agents' Models, as `GET /api/games/latest` does.

- A ranked scoreboard for Experiments with three or more Agents (#216, spec #207). Each Agent has one coloured
  row, best Rating first, with its setup, record, Rating, interval and provisional mark. Choosing two rows, by
  mouse or keyboard, shows their match score and their wins, draws and losses as a bar, or says that they have
  not met. It replaces the leaderboard on the overview; the full one stays in "Who is ahead". The head-to-head
  matrix is removed, and the graph of all pairings has more room for long names.

- The Experiment screen as tiles that open (#215, spec #207). One overview replaces the four tabs: with two
  Agents a scoreboard is on top, with three or more the leaderboard. Five tiles answer one question each:
  who is ahead, Games, play quality, tool use and cost. A tile's title is its main finding, written by fixed
  rules ("gpt-4.1-mini is ahead so far"). Opening a tile grows it to full size at its own address
  (`/experiments/<id>/ahead`); Back, Escape and "Back to overview" close it, and the focus returns to the
  tile. "Who is ahead" has a new head-to-head graph next to the full leaderboard. "Agents and setups" opens
  in a drawer. An Experiment without a finished Game says what to do next, and Games that await the
  Referee are mentioned. The overview fits 1440×900 without page scrolling for two Agents.
  `GET /api/experiments/{id}/results` names each Agent's Model.

- Home (#214, spec #207). The app opens on a new first page. While a Game runs, it shows a small live board
  that plays one Move at a time, who is thinking, the last Move and the words its Agent gave, with a button to
  watch. Otherwise it shows the latest finished Game with its result, or how to start when there is none.
  Below are the Experiments, newest first, each with its Agents, its score (or who leads, with three or more
  Agents), its progress and its status. Each part shows its own error. The Experiments list moved to
  `/experiments` and keeps its place in the bar. `GET /api/games/latest` gives the most recently finished Game
  over all Experiments, or `null`. The chart library is no longer downloaded by every page (about 110 kB
  gzip): only Home, the Game viewer and an Experiment's Results tab load it, and CI checks this.

- The Referee's verdict in the Game viewer (#213, spec #207). When a Game ends, the place under the board says
  "The referee is reviewing the game", and the verdict replaces it without a reload: who played better with
  both Accuracies, also when that side did not win, and the story of the Game as a graph with its turning
  point. Choosing the turning point or any point of the graph goes to that Turn. A button switches between
  the verdict and the strip of Turns. A failed read is an error with "Try again". The graph moved here from
  the drawer, and ← / → now take the focus along in it. The move list underlines each class symbol in the
  class's colour. The viewer waits up to 15 minutes for the Referee instead of 5, and the axis values of
  every chart are readable again in the dark theme.

- The Game viewer's new composition (#212, spec #207). A full-width scoreboard shows both Agents with their
  Model, their setup and who plays White, the match score between them in this Experiment, and how the Game
  stands. Below it the Agents face each other across the board, each with its own reason and steps; the
  thinking side is highlighted, and the panels keep their size. A strip under the board has one column per
  Turn and one block per step, with Illegal move attempts as hollow red blocks; choosing a column goes to
  that Turn. The move list, the Referee's details, the Turn trace and the PGN download are in a drawer,
  "Moves and details", which stays open while stepping. The page does not scroll at 1366×700 and larger.

- Llama's one-Tool limit under `native` (#232, spec #207). `GET /api/models` serves `max_native_tools`, the
  most Tools the Provider lets a Model be offered under `native` (`null` without a known limit; 1 for
  Llama-3.3-70B on Foundry), and the Models screen shows "native (one Tool at most)". It is not enforced
  (research design §30). The model-access check adds a fourth probe that offers two native Tools and
  prints the Provider's refusal, which is how the limit shows up in a new run.

- Explanation trial (#211, spec #207): `python -m kingsturn.adapters.providers.explanation_trial`, run
  by hand, plays single Turns of each Lineup Model through the real Agent loop and Tool server, with the
  `bare` and `calculate` Tool sets, on four fixed positions, under variants that ask for an Explanation in
  the system prompt or the Turn message, under either Tool-call protocol. It reports how often text and
  reasoning came with the Move, the text's length and the cost, and stops at a spending cap ($1 by
  default). It spends real tokens. Its runs chose Explanation sentence version 1, the `text` protocol for
  every new Harness version and a `text` reminder that shows the tool call block (research design §29–§31,
  ADR-0037), and found that Foundry refuses more than one Tool for Llama-3.3-70B under `native`.

- What a Model said and did, in plain words (#210, spec #207). Each model call in a Game response has
  `reply_text` and `reasoning_text`, read from its stored raw response, so Games played earlier have them
  too; they are `null` when the Model returned none or the response cannot be read. Under the `text`
  Tool-call protocol the reply text is the words before the tool call block. The Game viewer
  shows, under each Turn, its "Reasoning" and "Message" first, then one plain-language step per tool call
  with what the Tool answered ("Tested Nd5: the opponent has 27 replies"); an Illegal move attempt gives
  its reason in words. While a Turn plays, its words appear before the Move. The Turn trace and its
  statistics moved behind "Technical details".

- Paced playback in the Game viewer (#209, spec #207). Turns play one at a time, as thinking, one step
  per tool call, then the Move, however many arrive in one poll; a Turn takes at least 2 seconds at 1×.
  Pause, step (buttons or ← / →), 1×/2×/4× and "Jump to live" control it, and the viewer says how many
  Turns it is behind. A finished Game opens at its end and replays from the start. Each Move leaves a
  ghost on the square it left, a solid arrow in its Model's colour that stops at the new square's edge,
  and a pulse there; an Illegal move attempt shows in red during its step. Each Turn states its real
  thinking time, and a Forfeit or an aborted Turn ends in a plain sentence. With reduced motion nothing
  slides or pulses. The Agents, the worker and polling are unchanged.

- The new look and top bar (#208, spec #207). The app opens dark, and a switch in the bar chooses light,
  dark or system; the choice is remembered and applied before the first paint. Glass panels sit over
  blue and orange glows. Headings use Bricolage Grotesque, text Hanken Grotesk and scoreboards Barlow
  Condensed, all bundled with the app. Buttons are pills. The light theme has glows as bold as the dark
  one, white primary buttons and an orange accent instead of royal blue. Each Lineup Model has a colour token,
  with a lighter tint for a second Agent of the same Model. A slim glass bar with an icon and a name
  per page replaces the header. The Game queue opens from it on every page, with a held queue shown in
  the bar. The API status moved to the foot of the page.

- Price table v2 (#204): the lineup's prices, verified against Azure's price list on 2026-12-10. They equal
  v1's, so recorded costs stay valid. New model calls name v2, and the Models screen no longer marks the
  prices unverified.

- Browser end-to-end tests (#202, spec #14): Playwright queues a Game pair, watches a Game live until its
  result, and replays one with its Turn trace and the Referee's judgement. `scripts/e2e.sh` runs them
  against a Compose stack of their own with a fake Model, so they spend no tokens; CI runs them on every
  PR.

- `GET /api/tool-sets` (#143, spec #14): every Tool set the app's Tool server serves, in ladder order,
  each with its Tools' names and descriptions as a Model is offered them. The Harness version form
  takes its Tool set options from it, lists the chosen set's Tools, and no longer carries a copied
  list. A version whose Tool set is no longer served keeps it in the form, marked as such, until the
  researcher chooses another.

- The model-access check probes the `text` Tool-call protocol (#139, spec #14). Each lineup Model gets
  one more request, shaped like a `text` Turn: no function definitions, the protocol's instructions
  for `submit_move` and the stop sequence `</tool_call>`. The printed table has a new column: accepted
  (with a well-formed block, a malformed block or no block), rejected with the Provider's message,
  unreadable reply, Provider unavailable or no access. Losing access mid-run no longer ends the check
  without a table. `--record` saves the raw answer as `<deployment>-text.json` or
  `<deployment>-text-rejected.json`. Line breaks and pipes in a Provider's message no longer break
  the table.

- The Game runner job and Microsoft sign-in, live in Azure since 2026-12-10 (#35, ADR-0034, spec #14).
  `python -m kingsturn.runner` plays one queued Game and exits; a Container Apps Job runs it whenever
  the new view `game_runner_demand` (migration `0015`) asks for it. `KINGSTURN_GAME_WORKER_ENABLED=false`
  keeps the API from playing Games itself. A PostgreSQL lock allows one Game worker at a time across
  all processes. CD gives the job each release's image between two Games and checks that anonymous
  visitors are refused. The portal guide gains Part 6
  (sign-in for named accounts only) and Part 7 (the job). `KINGSTURN_DATABASE_URL` also accepts a
  plain `postgresql://` URL.

- The Export bundle, the PGN download and the `analysis/` folder (#34, spec #14).
  `GET /api/experiments/{id}/export` serves an Experiment as one zip: `experiment.json` (full Harness
  versions, Agents, Opening suite, evaluation setups, Price tables and every Game's header),
  `games.pgn`, `moves.csv`, `turns.csv`, `tool_calls.csv` and `model_calls.jsonl`.
  `GET /api/games/{id}/pgn` serves one Game as PGN, annotated with Evaluations, move classes and the
  Referee's best moves. The Experiment screen and the Game viewer link to them. `analysis/` is a uv
  project whose first notebook redraws the move-class distribution from a bundle; a new CI job runs
  it on a committed sample bundle. The format is documented in `docs/thesis/experiments.md`.

- The Spending screen and each Experiment's Cost tab (#33, spec #14). `GET /api/spending` serves
  the global spend against the global Spending cap, broken down by Experiment (each against its own
  cap) and by Model, with the current Price table version and the versions the stored costs used.
  `GET /api/experiments/{id}/cost` serves an Experiment's spend against its cap, per Agent and per
  Game (Turns, Moves, cost per Move). Every amount is a sum of the stored model calls' cost, so each
  breakdown adds up to the spend the caps check; unpriced model calls are counted apart and make the
  cost per Move unknown. The Spending screen replaces its placeholder; the Cost tab replaces its
  "To come" line.

- The remaining Results views and chart export (#32, spec #14). Each leaderboard row of
  `GET /api/experiments/{id}/results` now also carries the Agent's Turns, its Accuracy by Game
  phase, its tool calls per Turn by Tool, its five most common Tool sequences, and its Turns and
  Illegal move attempts per move number. The Results tab adds five views: Accuracy by game phase
  (bars), tool use (a tinted Agent × Tool table), the most common Tool sequences, quality vs cost
  (Accuracy against cost per move, log scale) and Illegal attempts per 100 Turns in bands of 10
  moves. Every chart has a "Show the data" table and downloads as SVG or PNG, always in the light
  theme. The chart series tokens `--chart-1…4` are re-tuned to pass the colour-blind check, and
  `--phase-*` tokens are added. Vitest now reads `?raw` CSS imports as text.

- The Results tab: leaderboard, Bradley–Terry Ratings, head-to-head matrix and move-class
  distribution (#31, spec #14). `GET /api/experiments/{id}/results` serves each Agent's W/D/L,
  score, Forfeits, Rating, Accuracy, average centipawn loss and rates, all over the Experiment's
  finished Games. The Rating is on the Elo scale with the Experiment mean at 1500 and a 95%
  interval from resampling Game pairs, provisional below 10 Games. The rates are Blunders per 100
  Moves, Illegal attempts and Malformed calls per 100 Turns, tool calls and latency per Turn, and
  cost per Move. The response also carries the head-to-head cells. Move quality comes from each
  Game's oldest Evaluation set. The Results tab shows a sortable leaderboard with every rate
  labelled with its unit, the head-to-head matrix, and a 100% stacked bar of move classes per
  Agent on a new diverging colour scale (`--move-*` tokens). `MOVE_CLASSES` moved to
  `shared/lib/moveClasses.ts`. The API contract is regenerated. The response's
  `games_awaiting_evaluation` counts finished Games whose Evaluation set is not stored yet. The
  tab re-reads every 10 s while the Experiment is active or such a Game exists, and the Rating fit
  is cached for unchanged Games.

- The Experiments screens (#30, spec #14). The home screen lists every Experiment with its Agents,
  Game count, spend against its Spending cap and Experiment status (`new`, `active`, `idle`). "New
  Experiment" creates one from a name, Agents picked as Model × Harness version pairs, an Opening
  suite and a Spending cap, and shows the pre-start estimate of a round-robin first. The detail
  screen has the tabs Agents, Games (each Game links to the Game viewer; N Game pairs between two
  Agents, or a round-robin, are queued from here with their estimate), Results and Cost (to come).
  New API: `POST /api/experiments` (a pair reuses its Agent or creates one named
  `<model> · <harness version name>`; 422 `invalid_experiment`, 409 `experiment_name_taken`),
  `POST /api/experiments/estimate` (stores nothing), `GET /api/experiments/{id}` and
  `GET /api/experiments/{id}/games` (paged like the other lists). `GET /api/experiments` gains
  `games` (counts by status), `spend_usd` and `status`. The Models screen's TanStack table moved to
  `shared/components/DataTable.tsx` for the new lists to share. The API contract is regenerated.

- The Models screen (#29, spec #14). `GET /api/models` serves the Model lineup: each Model's
  deployment, family, Tier, reasoning mode, Tool-call protocols, last model-access check result
  (with its date) and its current Price table entry (`null` when there is none), marked unverified
  while the table is. The lineup and the check results live in `domain/lineup.py`, which the
  model-access check now reads too; the screen lists what the API serves, with nothing about the
  lineup written in the frontend. The screen is the first TanStack data table
  (`@tanstack/react-table` v9 on the shadcn `table` primitives), sortable by Tier. The API
  contract is regenerated.

- Queueing Games is safe to retry, and the list endpoints page (#166, spec #146, audit API-6,
  ADR-0031). `POST /api/games` and `POST /api/experiments/{id}/game-pairs` take an optional
  `Idempotency-Key` header: a repeat with the same key queues nothing and answers the first
  response, and a key reused for a different request is refused with 422 `idempotency_key_reused`.
  The key is stored with the queued Games in one transaction (table `idempotency_keys`, migration
  `0014`, expand-only). `GET /api/experiments`, `GET /api/harness-versions` and
  `GET /api/games/{id}/evaluations` take `limit` and `cursor` and link the next page in a `Link`
  header (`rel="next"`); without `limit` they serve the whole list as before. An unknown cursor is
  422 `invalid_cursor`. The API contract is regenerated.

- `.claude/settings.json` allows `gh pr create`, `gh pr checks`, `gh pr view` and the CI monitor
  without a permission prompt, so agents can open and watch PRs on their own (retrospective item 8;
  the owner added the rules).

- Development guardrails from the 2026-12-08 retrospective of 20 agent sessions:
  `scripts/check.sh` runs every CI check on the host (`--fast` for the new `.githooks/pre-commit`
  hook); `scripts/check_text_hygiene.py` fails on NUL bytes in tracked files (also in CI); Claude
  Code hooks run ruff on every edited backend file and warn on inline-script file edits; mypy checks
  the backend tests; ruff bans `print` outside command-line modules; the frontend is formatted by
  Prettier (`npm run format`, `format:check` in CI); `CHANGELOG.md` and the journal merge by union;
  the test database default follows `POSTGRES_HOST_PORT`; `.claude/launch.json` starts the stack for
  the browser pane. New agent docs: `docs/agents/shell-and-tools.md`, `docs/agents/subagent-brief.md`.

- Portable Claude Code setup (#175). `.claude/settings.json` declares every plugin and marketplace the
  project uses and turns off AI attribution in commits and PRs. The standing rules from Claude's
  per-machine memory now live in `CLAUDE.md`. `scripts/bootstrap-dev.ps1` also installs the Claude Code
  CLI, the plugins, the LSP language servers and the recommended user settings (`-ClaudeOnly` runs just
  that part), and creates `.env`. New guide: `docs/guides/new-machine-setup.md`.

- Harness versions screen (#28, product design §7). The Harnesses page lists every Harness version,
  oldest first, with its "what changed and why" note and the version it was made from. "New version
  from this" pre-fills a form with every field (name, system prompt, Turn message template, reminder,
  Tool-call protocol, Tool set, temperature, reasoning effort, Turn budget) and saves a new version;
  the form refuses to save without a change note. Preview shows the exact system prompt and Turn
  message a Model would receive in a sample position (after 1. e4 e5 2. Nf3) under the draft's
  protocol, `native` or `text`. Two versions can be compared side by side (a line diff for the prompts
  and template, a table for the settings), and each can be downloaded as JSON. API:
  `GET /api/harness-versions`, `GET /api/harness-versions/{id}`, `POST /api/harness-versions`
  (422 without a change note or for a draft that could never be played, 409 for a taken name),
  `POST /api/harness-versions/preview`, `GET /api/harness-versions/{left}/diff/{right}` and
  `GET /api/harness-versions/{id}/export`. There is no update or delete: a stored version never changes
  (ADR-0006). Migration `0013` (expand-only) adds `harness_versions.based_on_id` and `change_note` and
  writes the notes of the two seeded versions.
- Spending caps per Experiment and globally (#27, ADR-0027). Before the worker claims a Game it checks
  that the spend so far plus a conservative estimate of that Game stays within the Experiment's
  Spending cap and the global cap (`KINGSTURN_GLOBAL_SPENDING_CAP_USD`, default $60). If not, the Game
  and every Game behind it stay queued, and `GET /api/queue` serves the reason as `held_reason`. The
  app's status line shows it as "Queue held: …" and stops polling a held queue. A Game being played
  is never cut off. A Game whose Model has no price in the Price table does not start.
  `POST /api/experiments/{id}/game-pairs/estimate` returns the estimate for a planned set of Game
  pairs, with the spend so far and both caps, before anything is queued. `GET /api/experiments`
  serves each Experiment's `spending_cap_usd`. Migration `0012` (expand-only) adds
  `experiments.spending_cap_usd`, default $10. The estimate's assumptions are in
  `docs/thesis/experiments.md`.
- Opening suite, Game pairs and the Game queue (#26, ADR-0026). `POST /api/experiments/{id}/game-pairs`
  queues `pairs` Game pairs for every pairing of the named Agents (all of the Experiment's Agents when
  none are named): pair *i* starts from position *i* of the Experiment's Opening suite, played twice
  with colours swapped. Opening suite `v1` is the standard position plus eleven main lines, published in
  `docs/thesis/experiments.md`; `GET /api/experiments` names each Experiment's `opening_suite`. Games
  queued together are played in the order queued. `GET /api/queue` serves the running Game, the number
  queued and the spend so far, and `POST /api/queue/stop-after-current` / `POST /api/queue/resume`
  stop and restart the worker between Games. The app shell shows all of this as a status line with a
  "Stop after current Game" button. Every newly queued Game gets a sampling seed, served as `seed` by
  `GET /api/games/{id}` and sent with its model calls to `gpt-4.1-mini` (the one deployment known to
  accept it). Migration `0011` (expand-only) adds `experiments.opening_suite`, `games.queue_number`,
  `games.seed` and the `queue_control` table.
- The `text` Tool-call protocol, version 1 (#24, ADR-0007 amended): under a Harness version with
  protocol `text`, the Tools are described after the system prompt instead of sent as function
  definitions, every model call carries the stop sequence `</tool_call>`, and the Model writes one
  `<tool_call>{"name": …, "arguments": {…}}</tool_call>` block per reply. A strict parser classifies a bad
  block as a Malformed tool call (unparseable, unknown Tool, bad arguments), counted against the Turn
  budget and stored with its reason; text after the first block is cut off and logged. A reply without a
  block gets the reminder, as under `native`. No seeded Harness version uses `text` yet; the format and
  wording are in `docs/thesis/experiments.md`.
- Notes in the Game viewer (#136, from #23): the Turn trace shows the Note a Turn received, right after
  its Turn message, and the Note it wrote, after the timeline. A Note the API cut to the Note length is
  labelled with the Harness version's limit, e.g. "Cut to 500 characters". Turns without Notes look as
  before.
- Memory and Knowledge Tools (#23, ADR-0009, ADR-0025): the optional layers `+memory` (`write_note(text)`)
  and `+book` (`lookup_opening()`) can be added to any Tool set, e.g. `calculate+memory+book`. A Note (at
  most 500 characters; longer text is cut and flagged) is shown at the end of the same Agent's next Turn
  message only. `GET /api/games/{id}` serves `note_received`, `note_written` and `note_truncated` on every
  Turn; they are new nullable columns on `turns` (migration `0010`, expand-only). `lookup_opening` answers
  from the Lichess chess-openings book (CC0), vendored at commit `48a8c0e`: the opening's name and the book
  moves, or "not in the opening book".
- Observe and Calculate Tools and the `observe` and `calculate` Tool sets, version 1 (#22, ADR-0009):
  `get_board`, `get_legal_moves(square?)`, `get_move_history`, `get_game_state`, `try_move(move)` and
  `get_square_info(square)`, all computed from the rules of chess and the current Game, never by an engine.
  A Harness version naming `observe` or `calculate` is offered exactly those Tools; a call to any other is a
  Malformed tool call. The descriptions and result texts are pinned in `docs/thesis/experiments.md`.
- The KingsTurn MCP server runs standalone over stdio for an external MCP client:
  `python -m kingsturn.adapters.mcp --tool-set calculate --fen "<FEN>" --moves e2e4 e7e5` (#22).
- An Orphaned Game keeps what its interrupted Turn had done (#131, ADR-0024 amended): the snapshot of the
  Turn in progress now also holds the full Turn record (Turn message, model calls with raw request,
  response, tokens and cost, tool calls, events), as JSON text in the new nullable column
  `turns_in_progress.turn_record` (migration `0009`, expand-only). When the start-up sweep aborts an Orphaned
  Game, it stores that record as the aborted Turn, followed by the `orphaned` event, so its possibly billed
  model calls count in the Game's cost. A Turn that had already accepted a move or reached a Forfeit is still
  aborted. Without a saved record (none yet, or saved by the previous release) the Turn is empty, as before.
- The Turn in progress (#123, ADR-0024): while a Game is running, `GET /api/games/{id}` serves a new
  `turn_in_progress` field with the ply, colour, Agent, model calls made and tool calls so far (name,
  arguments, result, validity, Illegal move kind) of the Turn being played; `null` otherwise. Finished
  `turns` are unchanged. The Game viewer's "thinking…" indicator lists those tool calls. Stored in the new
  `turns_in_progress` table (migration `0008`, expand-only), replaced after every model call and tool call
  and removed when the Turn is stored or the Game closes.
- Move quality in the Game viewer (#126, from #21): judged moves carry their class symbol in the move list
  (`!!` Great, `★` Best, `?!` Inaccuracy, `?` Mistake, `??` Blunder; Good is unmarked, and a screen reader
  hears the class name); a Game summary gives the result, how the Game ended (with the Forfeit reason) and
  each Agent's Accuracy, average centipawn loss, class counts and Illegal move attempts; a Winning-chances
  graph for White, where clicking a point selects its move; a switch, off by default, draws the Referee's
  best move as a green arrow; and a select chooses among a Game's Evaluation sets (newest first). Adds
  Recharts through the shadcn chart component (ADR-0014).
- Referee (#125, from #21, ADR-0023): every finished Game is evaluated by Stockfish 15.1 (Debian's
  pinned package, in the image) with Referee settings v1 (1 thread, 1,000,000 nodes, 64 MB hash,
  MultiPV 2). Each Move is judged with move quality metrics v1: Winning chances, its loss, a class
  (Blunder, Mistake, Inaccuracy, Good, Best, Great), Lichess Accuracy and centipawn loss, with totals per
  Agent and per Game. Stored as Evaluation sets in the new `evaluations` and `move_evaluations` tables
  (migration `0007`, expand-only). `POST /api/games/{id}/evaluations` adds a set with other nodes and
  hash; `GET /api/games/{id}/evaluations` lists every set, oldest first. Without a Stockfish binary
  (`KINGSTURN_STOCKFISH_PATH`, the PATH or `/usr/games/stockfish`), Games are not evaluated. Games
  finished before this release are not evaluated until a `POST` is made for them. Games the start-up
  sweep finishes are evaluated like played ones.
- Game viewer (#20) at `/games/<id>`: the board (one `GameBoard` wrapper around react-chessboard) with
  the last move highlighted and every Illegal move attempt drawn as a red ghost arrow, the move list
  (← / → step through the Game), and the Turn trace of the selected move: the Turn message, a timeline
  of model calls and tool calls that expand to the raw request and response, and the Turn's statistics
  against its Turn budget. A queued or running Game is re-fetched every 2.5 s, with a "thinking…"
  indicator for the side to move; polling stops when the Game ends. Listing the in-progress Turn's
  tool calls needs the API to expose them (#123).
- Notation mismatch (#77, ADR-0020): a SAN move whose `x`, `+` or `#` sign contradicts the board (e.g.
  `Bxf6` onto an empty f6) is accepted and played as named, and flagged in the new nullable
  `tool_calls.notation_mismatch` column (migration `0006`, expand-only), returned as
  `notation_mismatch` on each tool call of `GET /api/games/{id}`. An omitted sign is not a mismatch.
  Older rows keep `null`. What the Agent sees is unchanged.
- Illegal move kind (#79): every rejected move is stored with one of seven kinds (`already_played`,
  `no_own_piece`, `piece_cannot_move_there`, `path_blocked`, `leaves_king_in_check`, `ambiguous`,
  `unreadable`) in the new nullable `tool_calls.illegal_move_kind` column (migration `0005`,
  expand-only) and returned as `illegal_move_kind` on each tool call of `GET /api/games/{id}`. A move
  already played in the Game gets its own kind, and its reason now ends with "<move> was already played
  on move N." Older rows keep `null`.
- Harness `native-bare-v2` (#81): 5 Illegal move attempts per Turn instead of 3, system prompt says
  "Five". Seeded with two Agents (gpt-4.1-mini, Llama-3.3-70B-Instruct) in a new Experiment
  "Slice 1: native-bare-v2 baseline"; `native-bare-v1` is unchanged and an already-seeded database gains
  the v2 rows when the seed runs.
- Project foundation: monorepo layout, documentation system (ADRs, glossary, architecture, guides,
  thesis journal), Claude Code agent instructions and skill configuration.
- Walking skeleton: FastAPI backend with `/api/health`, React + TypeScript frontend that calls it,
  PostgreSQL, all runnable with `docker compose up`.
- Docker images (multi-stage, non-root) for backend and frontend.
- GitHub workflow: issue templates, label set, PR template with Definition of Done,
  dependency-graph helper scripts (`scripts/gh/`).
- CI (lint, type-check, test, Docker build, docs gate) and CD (images to GHCR; Azure deploy gated
  until infrastructure is provisioned).
- Azure portal setup guide (`docs/guides/azure-portal-setup.md`): step-by-step manual creation of
  every Azure resource, in the order the project needs them.
- `web-prod` Compose profile running the production frontend image; CI smoke-tests it.

- Product and research design: methodology (`docs/thesis/research-design.md`), product and UI
  design (`docs/thesis/product-design.md`), ADRs 0006–0014, a reshaped domain glossary, experiment
  definitions (lineup, Tool sets, budgets, metrics, Referee settings) and the `kingsturn-ui` project skill.
- Frontend groundwork (#17): Tailwind CSS v4 + shadcn/ui, TanStack Query, React Router; app shell with
  navigation to Experiments, Harnesses, Models, Spending and Compare ("To come..."); light/dark theme
  following the system setting, glass buttons; shared display formatter (`src/lib/format.ts`); shadcn MCP
  server registered in `.mcp.json`.

- `ModelClient` port and Microsoft Foundry adapter (one OpenAI-compatible endpoint for every Model,
  Entra ID auth, retries for transient failures, raw request/response capture), with contract tests on
  recorded responses and a model-access check command. Four lineup Models deployed.

- Persistence groundwork: SQLAlchemy 2 + Alembic migrations shipped in the backend package, a
  `migrate` Compose service, and backend tests against real PostgreSQL (local and CI). New
  `GET /api/health/database` reports database status and whether the schema is up to date.

- Play one Game end to end (#18): the Agent loop (fresh conversation per Turn, Turn budget, Forfeits,
  infrastructure events), the Game runner, and the KingsTurn MCP server (MCP SDK v2, in-process) serving
  `submit_move` as a native function. Every Game, Turn, model call (raw request and response), tool call
  and infrastructure event is stored in new tables (migration `0002`). New endpoints:
  `GET /api/experiments`, `POST /api/games` (runs the Game synchronously), `GET /api/games/{id}`. The
  migrate step now also seeds the Slice 1 configuration (Experiment, Harness version `native-bare-v1`,
  two Agents). ADR-0016: a model call that fails for good aborts the Game without a result.

- Structured logging (#47): KingsTurn logs one JSON object per line to stdout with a request ID;
  every HTTP request gets an `X-Request-ID` (a safe incoming one is kept) that is returned in the
  response. Foundry retries and database health failures now log a WARNING; log level via
  `KINGSTURN_LOG_LEVEL`.

- CD migrates before it rolls out (#46, ADR-0018): a Container Apps Job (`caj-kingsturn-migrate`) runs
  the migrations on the release's API image, and the deploy stops if it fails; after the rollout CD fails
  unless `/api/health/database` reports an up-to-date schema. Scripts in `scripts/deploy/`. Migrations are
  expand-only; a stairway test checks every migration can be undone and redone. Portal guide Part 5.

- Live task graphs (#70): issues labelled `task-graph` (#14, #19) show a coloured Mermaid graph of their
  sub-issues (done, in progress, ready, blocked, todo) that the `issue-graph` workflow keeps current;
  `scripts/gh/graph.py --update`. #19 split into sub-issues #66–#69.
- Price table v1 (#67): every model call stores `cost_usd` and `price_table_version` (migration `0004`,
  expand-only); `GET /api/games/{id}` returns cost per model call, per Turn and per Game (`null` total
  if any call is unpriced). v1 prices are approximate and unverified.

- Games are played in a background worker (#66): `POST /api/games` now only queues the Game and returns
  at once (`201`, status `queued`); an in-process worker started with the app plays queued Games one at a
  time (`queued` → `running` → `finished`/`aborted`), each under its own log request ID. Turns are
  readable via `GET /api/games/{id}` while the Game runs. `GameRepository` gains `queue_game` and an
  atomic `claim_next_queued` (`FOR UPDATE SKIP LOCKED`); no schema change. New setting
  `KINGSTURN_GAME_POLL_INTERVAL_SECONDS`. ADR-0019.

- Stale Games are swept when the worker starts (#68): every Game still `running` at start-up (left by a
  killed or shut-down process) is aborted, result `*`, with an infrastructure event of kind `orphaned`
  on the interrupted Turn (`GET /api/games/{id}`); queued Games are untouched, the sweep is logged
  and idempotent. Valid for a single worker only (ADR-0016 amendment). `GameRepository` gains
  `running_games` and `abort_orphaned_game`; no schema change. A Game that is no longer `running` refuses
  further Turns and results (`GameNoLongerRunning`), so a rollout's old revision cannot corrupt a Game the
  new revision swept.

### Changed

- What the codebase review left on the screens (#381, research design §37): the queue's popover, a queued game's move
  list and the New experiment form say when something loads, is missing or failed; seven load errors use `LoadError`; a
  lost connection reads "The connection to the API failed."; a queue that is stopped with no game running says so instead
  of "Stopping"; the tool-use heatmap has each tool's real name one focus away; the Evaluation set is picked with the
  app's own select; the label in the "How it works" picture has the app's focus outline; counts of games, turns and
  moves are grouped from 1,000 up; the number fields of the New experiment form point at their error with
  `aria-describedby`.
- When a Model's arguments do not fit a Tool, KingsTurn tells it why in its own words, no longer in those of the MCP SDK and
  Pydantic, so no library update can change that text (#390, research design §38). A Tool that crashes now aborts the Game
  and no longer counts as the Model's Malformed tool call. The MCP SDK is updated to 2.4.

- The frontend's small helpers that existed two to four times are one each in `shared/`, and GEN-1 allows one line at the top of a
  file that names the document behind its bare section numbers (#375).

- Claude Code starts frontend work with the `kingsturn-ui` skill, no longer warns about edits by inline script, and leaves the
  plugins vercel, csharp-lsp and jdtls-lsp off for this project (#388).

- The Foundry adapter is two modules (#328): `foundry.py` signs in, sends and retries, `foundry_wire.py` holds the request
  body and how an answer is read. When a model call is given up, the log says after how many retries and whether the
  Provider's quota is exhausted.
- The scripts no longer report a check that did not run as passed (#340): a named path that is not a file, a failing
  generator, `check.sh --fast`. The notebook stops at a move class it does not know instead of leaving it out.
- The frontend's lint covers more of the coding standards (#324): no type assertions, a return type on every exported
  function, no block more than three levels deep, and knip finds unused files, exports and dependencies.
- A setting out of range stops the start and is named (#327): `KINGSTURN_GAME_POLL_INTERVAL_SECONDS` must be above 0 and
  `KINGSTURN_GLOBAL_SPENDING_CAP_USD` not below 0. An unhandled error is logged with the request's method and path.
- The backend's lint covers more of the coding standards (#323): broad `except`, unused arguments, unnamed numbers in
  comparisons, `Any` in signatures, positional booleans, imports inside functions and a `match` that misses a case.
- The coding standards (#321, research design §36). Six new rules are about finding and reading code with little context
  (GEN-13, GEN-14, PY-16, PY-17, ERR-6, TEST-8), a table names the one way to do each common thing, and TS-8 and SEC-4
  are retired. More rules are checked by ESLint and Ruff instead of by a reader: a forgotten case of a union, a default
  export, a `fetch` outside the API client, raw HTML, debug output, naive datetimes, commented-out code, private access
  and log messages built from pieces.
- The superpowers and design plugins are now off for this project also when they come with the claude.ai account
  (#319). The setup guide explains where a plugin can come from, and the note on reading issues names the right cause.
- How Claude Code works in this repository (#317, research design §35). `CLAUDE.md` now loads `CODING_STANDARDS.md` in
  every session, and the standards' checklist is part of the Definition of Done, the pull request template and the
  subagent brief. `CLAUDE.md` also says how much to check and in what order (both reviews, one round of fixes, one full
  check, then the push), and that Claude merges on green, except when a change to a screen waits for the owner. A
  subagent leaves the reviews and the merge to the session that leads it, and lists its failing tests in one line each.
  The `kingsturn-ui` skill follows research design §33: Final mix wins on look and words. In the standards, SEC-1 now
  follows ADR-0013, PY-9 and PY-10 follow ADR-0015, and R-11 says what the forms have done since #159 (ADR-0030 is
  amended); rules for tools the project does not use are gone, and R-13 is retired. A phase is a spec issue, not a
  milestone (ADR-0004 is amended). The superpowers and design plugins are off for this project.
- Dependencies (#284): chess (python-chess) 2.0, now the minimum version; FastAPI 0.168, SQLAlchemy 2.1.10, Vite
  8.4.3, jsdom 31.3 and smaller npm updates. The annotated PGN reads as before, and so does every screen. Recharts is
  held at 3.8, because 3.11 changes how the charts look. With python-chess 2.0 a draw by the fifty-move rule can also
  be claimed ahead of a move that would itself mate or stalemate (FIDE 9.3).
- CD releases only what CI verified (#45, ADR-0035). It starts when a CI run on `main` has succeeded,
  publishes the images that run built and smoke-tested, and deploys them by digest; nothing is built
  twice. `latest` moves only after a successful deploy. CD's *Run workflow* button is gone: re-run a CD
  run instead. CI no longer cancels a running check on `main`. The smoke test runs the API's `runtime`
  image (`api-prod`, new in the `prod` profile, which `web-prod` now talks to). Third-party actions are
  pinned to a commit, checked by `scripts/check_action_pins.py`. The development workflow guide lists the
  branch ruleset and the `production` environment's rules.
- In Python the module is ARCH-1's unit, and `slots=True` is required only on mutable dataclasses
  (#167, ADR-0033). `CODING_STANDARDS.md` ARCH-1 and PY-5 now say so; a test refuses an import of
  another module's `_private` name anywhere in `backend/src` (it was checked for the HTTP adapter
  only), and `TurnRecord` and the Model check's `CheckResult` set `slots=True`.
- Review fixes for spec #146. `scripts/find_unannounced_draws.py` also counts and lists the Tool
  calls it could not re-judge, so "no Game affected" is claimed only for calls actually checked. The
  API's shutdown closes the Foundry client even if closing the Referee fails. ADR-0032 records why
  the accessibility lint is the `eslint-plugin-jsx-a11y-x` fork (#158).
- The glossary, the architecture map and the ADR pointers describe the code as it is (#172, spec #146).
  `CONTEXT.md` lists the five Tool call outcomes (adding Note written) and defines the `skipped`
  validity. `docs/architecture/README.md` lists today's backend and frontend modules, ports and routers,
  says Experiment and Game instead of "Run", shows the Game worker inside the API container, and fixes
  stale statements (Playwright tests, Game log IDs, the `AppDependencies` fields, the risks table).
  ADR-0019 and ADR-0021 carry "Amended by" lines pointing to ADR-0026 and ADR-0022.

- Frontend state types make impossible states unrepresentable (#159, spec #146, audit TS-3, TS-5,
  TS-6, TS-10, TS-11, R-7, R-9, GEN-5, GEN-6, GEN-8). The Game viewer parses a Game into unions
  derived from the generated schemas: a Turn is a Move, a Forfeit or an aborted Turn, each with only
  its own fields; a Game has a result only once it has finished; an Evaluation is centipawns or mate.
  A response that breaks these rules is a contract error. Switches over them end in `unreachable()`
  (`shared/lib/unreachable.ts`), so an unhandled Turn outcome is a compile error (a type test shows
  it). The move selection is a `useMoveSelection` hook; exported hooks and components declare return
  types and take read-only props; no type assertions remain outside `as const` and `shared/ui`; the
  unneeded `useMemo`s, the exports nothing used and the copied `words` helper (now `formatWords`) are
  gone; `submit_move` is a named constant.

- Harness version and queue requests are bounded (#152, spec #146). `POST /api/harness-versions`
  and `/preview` refuse a system prompt over 16,000 characters, a Turn message template over 4,000
  and a no-tool-call reminder over 1,000; `POST /api/harness-versions` also refuses a Change note
  over 2,000 or one that is blank after stripping (it was `invalid_harness_version`, now
  `validation_failed` naming `change_note`), and stores it stripped. Both Game-pair POSTs refuse
  more than 16 `agent_ids`. Each refusal is a 422 `validation_failed` naming the field. The Harness
  version form limits each text field at input (`maxLength` from the generated contract) and shows
  the API's message for a refused field under that field; `ApiError` carries the field messages.
  The limits are recorded in `docs/thesis/experiments.md`.

- One SQL repository per port (#165, spec #146, audit GEN-11). The 927-line
  `adapters/persistence/repositories.py` is now the package `repositories/`: `SqlGameRepository`
  (Games), `SqlGameQueue` (Game queue), `SqlSpendRepository` (spend) and `SqlEvaluationRepository`
  (Evaluation sets) beside `SqlConfigurationRepository`, each opening sessions from the database's one
  session factory, no module over 300 lines. The spend reads leave the `GameQueue` port for a new
  `SpendRepository` port, which `SpendingGuard` takes. `main.py` builds each adapter once and wires it
  to the routes and the worker. The Games router's response models move to
  `adapters/http/game_responses.py`. No behaviour, database or OpenAPI change.

- Evaluation and Turn Tools names in the backend, step one of an expand–contract rename (#169, spec
  #146). The domain's `Score` is now `Evaluation` (and `EvaluatedMove.best_evaluation`,
  `second_evaluation`, `evaluation_after`); the `Toolbox` port is now `TurnTools`, and its one
  implementation `BoardTurnTools`. `GET`/`POST /api/games/{id}/evaluations` return
  `best_evaluation`, `second_evaluation` and `evaluation_after` on each judged Move beside the old
  `best_score`, `second_score` and `score_after` (equal values), which OpenAPI marks `deprecated`
  until #171 removes them. The OpenAPI schema `ScoreResponse` is renamed `PositionEvaluationResponse`.
  No database, Tool text or `GET /api/games/{id}` change.
- The web app reads the Evaluation fields, step two of the expand–contract rename (#170, spec #146).
  The Game viewer parses only `best_evaluation`, `second_evaluation` and `evaluation_after` of each
  judged Move and drops the deprecated copies, so #171 can remove them from the API. In the frontend
  the position value is `Evaluation` (was `Score`) and a whole set is `EvaluationSet`
  (`useEvaluationSets`); no frontend identifier or UI text says "score".
- The backend gates cover the whole dependency rule (#163). `tests/test_dependency_rule.py` checks
  that the domain imports only itself, the standard library and python-chess, and that the
  application imports only the domain, itself, the standard library, anyio and python-chess.
  `tests/test_suppressions.py` fails on a `# type: ignore` or `# noqa` without a code and a reason,
  and mypy refuses a bare ignore. A coverage floor of 93% (`fail_under`) applies in CI and in
  `scripts/check.sh`.
- Route handlers are thin (#164). `POST /api/games` calls `queue_single_game`, which now holds the
  Experiment-membership and Agent rules and raises the application's exceptions (the same Problem
  Details codes). The evaluation routes check a Game exists with a light status query
  (`GameRepository.game_status`) instead of reading every Turn. The API's lifespan closes the Foundry
  HTTP client at shutdown, and the Stockfish path comes only from `Settings`
  (`KINGSTURN_STOCKFISH_PATH` is no longer read by the engine adapter itself).
- The domain performs no file I/O (#168): the vendored Opening book is read by
  `adapters/opening_book.py` (its files moved to `adapters/opening_book_data/`, unchanged) and
  `McpToolServer` passes it to `lookup_opening` (ADR-0025 amended). The Tools' chess facts (material,
  repetitions, attackers) live in `domain/board_facts.py`, side names in `domain/sides.py`, the wall
  clock type in one `Clock` alias (`application/ports/clock.py`), and the Harness comparison's frozen
  dataclasses hold tuples. No Tool text changed, so the Tool set version stays 2.

- The Foundry client validates the Provider's chat-completion reply with a strict Pydantic schema
  (#153). The event kinds and the raw-response recording are unchanged; a `usage` that is not an
  object (`0`, `""`) or a `completion_tokens_details` that is not one is now a malformed reply
  (`request_rejected`) instead of a call read as zero tokens. The malformed-reply message names the
  failing field. Only azure-identity's named credential errors become `not_configured`; any other
  token-provider error is recorded as `internal_error`. The ports type Tool arguments and parameter
  schemas as a recursive `JsonValue`, not `Any`.
- Every API error is RFC 9457 Problem Details (`application/problem+json`) with a stable `code`
  (#151, ADR-0029, audit API-2, PY-8). A refused request body keeps its field list in `errors`.
  Exceptions are mapped to HTTP errors in one table (`adapters/http/problems.py`); no route raises an
  `HTTPException`. The OpenAPI document shows the `Problem` and `ValidationProblem` schemas and the
  codes each route can answer. The UI shows a sentence per code (e.g. "There is no Game with this ID.
  Check the link.") and the wrong fields for `validation_failed`.

- Stricter frontend gates (#158). Both tsconfigs add `exactOptionalPropertyTypes` (and the node one
  `noUncheckedIndexedAccess`). ESLint runs `typescript-eslint` `strictTypeChecked`, type-aware, and
  the `jsx-a11y` recommended rules (new devDependency `eslint-plugin-jsx-a11y-x`, the eslint-community
  fork that supports ESLint 10). Every new finding is fixed, none is disabled; the Game viewer's
  "Referee's best move" label now names its switch with `htmlFor`. `npm run lint`, `typecheck` and
  `format:check` run in CI. Nothing changes for the user.

- The Game worker sleeps and runs the stale-Game sweep with anyio, not asyncio (#149). The
  dependency-rule test fails if the application layer imports `asyncio`; ADR-0015 is amended to
  allow asyncio only in the lifespan's background task and the python-chess engine adapter.

- Typed HTTP dependencies and one injected clock (#150, audit PY-11, ARCH-1, GEN-9). Every route gets
  its repositories, the clock, the Model client and the Referee through typed FastAPI `Depends`
  providers in `adapters/http/dependencies.py`, the only module that reads `app.state`. The queue
  routes no longer import the games module's private helpers, and both queueing routes stamp a Game
  with the injected clock instead of `datetime.now`. Tests swap a dependency with
  `app.dependency_overrides`. The API is unchanged.

- The backend's "claimed nothing" tests wait for worker polls, not the clock (#160, audit TEST-5,
  TEST-2). The stop-after-current and Spending-cap tests wait for three polls of the Game worker
  (`tests/worker_polls.py`, wired into every test app by `tests/app_client.py` since #162) instead of sleeping 0.2 s, so a slow runner can no
  longer let them pass without a single poll; removing the claim guard makes them fail. Each worker
  test gets its own fake clock from a function-scoped fixture, and the note and `text`-protocol tests
  create their Harness version through `POST /api/harness-versions`.

- Backend test support modules, builders, and one behaviour per test (#162, audit GEN-5, TEST-6,
  TEST-7). The copied helpers moved to support modules beside `fakes.py` (`app_client.py`,
  `known_games.py`, `tool_turns.py`, `clocks.py`, `trace_records.py`), and no test module imports
  another. `app_client` is the one builder of the app under test and wires the worker's poll counter
  in, so waiting for a Game to end or to be evaluated reads again after each worker poll: no backend
  test calls `time.sleep` any more. The repository contract tests build Tool call records through a
  typed builder, and the tests that checked two behaviours are split. Production code is unchanged.

- Frontend tests mock the network with MSW (#161; new devDependency `msw` 3.x). `src/test/server.ts`
  serves default handlers (a healthy API, an idle queue, the Experiments and two Harness versions)
  and each test overrides only what differs; an unhandled request fails the test. One typed fixture
  per API resource lives in `src/test/fixtures/`, `nth()` replaces index casts, and the tests use the
  exported poll constants. No test stubs `fetch` or waits on a real timer: the lazy Game viewer test
  that timed out on slow machines now releases the viewer's module itself. Tests that checked several
  behaviours are split. The suite passes in random order (`vitest run --sequence.shuffle`).

- The frontend's API client is generated from the OpenAPI document and validates every response
  (#156, ADR-0030, audit API-1, TS-7, ARCH-8; new dependency `zod` 4, devDependency
  `@hey-api/openapi-ts`). `npm run generate:api` dumps FastAPI's document (`scripts/dump_openapi.py`)
  and generates a Zod schema and its inferred type for every API schema; both are committed, and
  `scripts/check_api_contract.sh` fails CI and `scripts/check.sh` when they are stale. The fetch
  helpers take a schema and return what it parsed, so a response that breaks the contract shows the
  screen's error state with the request and the wrong fields named. The hand-written response types
  are gone. The Game, Turn, tool-call and Harness-version responses declare their enums in OpenAPI
  (the JSON is unchanged).

- Named values and no test-only code in `src` (#154). `GameResult` and `FinishReason` enums, Tool-name
  constants, the `<tool_result>` tags and the truncation and timeout limits replace their literals.
  The test-only `queue_game` port method and `truncate_all_tables` left `src` (tests queue through
  `queue_games`; the table-emptying helper lives in `tests/conftest.py` and quotes table names with
  the dialect), and every `# type: ignore` in `src` states its reason. The Tool texts are unchanged.

- The frontend is organised by feature (#155): `src/app/`, `src/features/{games, harness-versions,
  queue, experiments}/` (each with an `index.ts` entry point), `src/shared/` and `src/test/`.
  `TurnBudget` belongs to harness-versions. ESLint's `no-restricted-imports` rejects imports into
  another feature's internals, and `eslint.config.test.ts` tests the rule. Nothing changes for the user.

- The repository is public (#177, ADR-0028), so GitHub Actions minutes on standard runners are free
  and unlimited. The private repository had used 90% of its 2,000 monthly minutes, mostly on the
  30-minute issue-graph schedule.

- The frontend bundle is split (#129): the Game viewer loads on demand (`React.lazy`, with a "Loading…"
  status while it downloads, and "Could not load this screen." with a Reload button if the download fails), and Recharts gets its own chunk (Rolldown `codeSplitting` groups in
  `vite.config.ts`). The entry download falls from one 826.23 kB chunk (254.95 kB gzip) to 328.19 kB
  (106.74 kB gzip) across the entry, `react` and runtime chunks; no chunk is over Vite's 500 kB warning.
  Recharts, react-chessboard and chess.js are downloaded only when a Game is opened.
- HTTP adapter reads through the ports (#106, ADR-0022): `GET /api/experiments` and the Agent and Harness
  version responses are built from the configuration repository's `ExperimentReadModel` and the domain
  Harness version, not from database rows. The HTTP adapter gets its repositories from the application,
  imports no persistence tables, and the Illegal move kind description in the OpenAPI document is generated
  from the `IllegalMoveKind` enumeration. The served JSON is unchanged; the only OpenAPI difference is that
  one description.
- Game read model (#105, ADR-0021): the Game repository port gains `read_game`, which returns the Game
  read model (the header, its Agents, every Turn with its model calls, tool calls and infrastructure
  events, the NUL-replaced flags, and the Turn and Game costs with the Price table versions used).
  `GET /api/games/{id}` is built from it and serves the same JSON; the HTTP adapter no longer reads
  database rows or computes costs. No schema change.
- One Game lifecycle module (#104, spec #92): `application/game_lifecycle.py` claims queued Games, stores
  Turns, closes a Game for a reason (by the rules, by a Forfeit, aborted with its Turn or event, or
  orphaned) and builds its PGN. The runner keeps only the play loop; the worker keeps scheduling and
  logging; the sweep (`game_sweep.py`) is now `GameLifecycle.sweep_orphaned`. The Game repository port has
  one close operation, `close_game(game, ending, pgn, finished_at)`, in place of `finish_game`,
  `abort_game` and `abort_orphaned_game`; `GameNoLongerRunning` is still the refusal. The test-only
  `create_game` (a Game created already `running`) is removed: a Game starts only by being claimed (ADR-0019).
  Stored and served data are unchanged. An in-memory Game repository (test support) passes the same
  contract suite as the Postgres adapter.
- Malformed tool calls are classified by the Turn's Tools (#101, spec #90): a call to an unknown Tool, with
  arguments that are not a JSON object, or refused by the MCP server, becomes a `MalformedToolCall` outcome
  from `run_tool_call` before any Tool runs. The Agent loop no longer classifies calls itself. The stored
  trace, the result texts and the Tool descriptions are unchanged (no new Tool set version).
- The Turn's Tools classify each tool call and return a typed Tool call outcome (#99, spec #90): an
  accepted move (with its Notation mismatch), an Illegal move attempt (with its Illegal move kind) or a
  valid call. The Agent loop records the outcome and no longer reads or resets flags on the Tools. The
  stored trace, the result texts and the Tool descriptions are unchanged (no new Tool set version).
- Game statuses are one domain enumeration, `GameStatus` (#102, spec #92). The Game's seats (Experiment,
  Agents and starting position) are one value, `GameSeats`, used by the runner, the worker and the
  sweep, and the Turn record for the side to move is started by one helper, `start_turn`. The stored
  and served strings are unchanged (`queued`, `running`, `finished`, `aborted`); no migration.
- Infrastructure event kinds are one domain enumeration, `InfrastructureEventKind` (#96, spec #93). The
  stored and served strings are unchanged (`provider_unavailable`, `request_rejected`, `not_configured`,
  `transient_failure`, `internal_error`, `orphaned`); no migration.
- Model-call recording is one application module (`application/model_call_recording.py`, #103, spec
  #93): it prices a model call with an injected Price table and turns each port failure into its
  Infrastructure event. The Agent loop keeps only the Turn rules and the conversation. `play_turn` takes
  an optional Price table, defaulting to the current one; stored costs, versions, events and sequences are
  unchanged, and the port's failure exceptions share the base class `ModelCallFailure`.
- `ModelClient.complete` is asynchronous (ADR-0015, #40): the Foundry adapter uses `httpx.AsyncClient`,
  an injectable async sleep for backoff, and fetches Entra tokens in a worker thread. Async code uses anyio.
- The `ModelClient` port takes typed messages (`SystemMessage`, `UserMessage`, `AssistantMessage`,
  `ToolResultMessage`) instead of OpenAI wire dicts, and `ModelRequest.deployment` is now `model` (#41).
  `ModelResponse.as_message()` gives the reply to append; only the Foundry adapter knows the wire format.
- Foundry retries are bounded (#42): `retry-after-ms`/`Retry-After` validated and honoured up to 120 s,
  longer waits fail at once as quota exhausted, full-jitter exponential backoff otherwise, and a 600 s
  deadline per model call. Policy recorded in `docs/thesis/experiments.md`.
- Every Foundry model call ends in a typed outcome (#43): malformed 200 bodies raise `MalformedResponse`
  with the raw request and response; `null` token counts become 0; 401/403/404 and Entra authentication
  failures are `ModelClientNotConfigured`; token-endpoint outages are retried as `ProviderUnavailable`,
  which now keeps the raw request and body and flags read timeouts as `possibly_billed`.
- The Turn rules are tested at the `play_turn` seam (#95, spec #90): the fake Model client and the real
  in-process MCP tool server, without PostgreSQL, HTTP or the worker. HTTP tests keep smoke tests that a
  Game's Turns, tool-call fields and events are served. No behaviour change.
- Game repository contract suite (#97): `test_game_repository_contract.py` runs against the PostgreSQL
  adapter and an in-memory test double (`backend/tests/in_memory_games.py`, test support, not shipped).
  Worker and runner lifecycle tests run with no database; the Postgres-only guarantees (SKIP LOCKED
  claims, the row lock against a sweep) stay in `test_game_repository_postgres.py`. No production code changed.
- The start-up sweep's log line says how it closed each Game (#121): a Game it aborted is still logged at
  WARNING as "Swept orphaned Game <id>: aborted, ..."; a Game it finished from its stored Turns (a Forfeit,
  or a Move that ended the Game by the rules) is logged at INFO as "Finished Game <id> from its stored
  Turns: ..." with the reason. Nothing stored or served changes.

### Removed

- The unused Tabs component and sidebar colour tokens of the old design (#225).

- Accuracy by Game phase and the quality-vs-cost scatter are no longer on the Experiment screen (#215).
  `GET /api/experiments/{id}/results` and the Export bundle keep their data.

- **Breaking API change:** the deprecated `best_score`, `second_score` and `score_after` fields are
  gone from every judged Move of `GET`/`POST /api/games/{id}/evaluations`, step three (contract) of
  the expand–contract rename (#171, spec #146). Read `best_evaluation`, `second_evaluation` and
  `evaluation_after` (same values, since #169); the web app has read only those since #170. The
  OpenAPI schema of a whole set is renamed `EvaluationResponse` → `EvaluationSetResponse` (the
  glossary's Evaluation set; the JSON is unchanged), and the domain's `GameEvaluation` is now
  `EvaluationSet`. The frontend parses the generated schema directly again. No database change.

### Fixed

- A FEN on "How it works" is no longer cut off at the edge of its box in seven steps, nor hidden behind a sideways scroll bar
  in the cards' technical details (#401): a long text without spaces now breaks.

- The queue's status, Compare and the Cost tile no longer give way to an error when a later read fails: the last answer
  stays, and the Cost tile asks again until it has the final cost (#381).
- The estimate of a new experiment is no longer asked for while a model, an AI setup or the opening suite is missing
  (#381).
- "How it works": the page's own "Reduced motion" switch reaches everything that moves on it, text no longer overlaps in a low
  window, and Next during a movement goes on smoothly (#376).
- "Create experiment" is off for as long as something is still needed, also when only a Model or the Opening suite is missing,
  and it says so when there are more than 16 Agents (#374).
- The number fields of the forms take plain digits only (#374). A Spending cap of `0x10` was read as 16, and `1e1` Game pairs
  as 10.
- An opened Cost tile of a running Experiment keeps its numbers when one poll fails (#374).
- A connection that is lost while an answer arrives is reported as that, and no longer as a broken API contract (#374).
- Compare writes a time that rounds to a whole second as "1.0 s", not "1000 ms" (#374).
- A request holding a value the database cannot store is refused with 422 and the field's name, where it was answered with 500
  (#348): a NUL character in a text of an AI setup or in an Experiment's name, or a Turn budget limit above 1,000,000. The
  form says how high a limit may be. A placeholder of the Turn message template takes no format (`{fen:>80}`) any more.
- An app that closes while its Game worker is taking the worker lock no longer leaves the lock behind (#368). A worker
  started meanwhile on the same database waited for it and played nothing.
- A decided Forfeit stands when closing the Tool session then fails (#370). Before, the Game was aborted and had no result, so a
  lost Game counted for nobody. An accepted Move was already kept (#58).
- A tool call whose name or id is longer than 200 characters, or a finish reason longer than 32, no longer loses the Turn and
  aborts the Game (#354): migration `0018` stores them at any length.
- An answer 500 carries its `X-Request-ID`, and the log line of the error has the same ID and the traceback (#349).
  Before, both were missing for exactly these requests, and so were the answer's CORS headers.
- A tool call whose arguments Python cannot use is a Malformed tool call and no longer aborts the Game (#350): an integer of
  thousands of digits, 100 or more nested levels, or half a surrogate pair such as `"\ud83d"`.
- The setup script (`scripts/bootstrap-dev.ps1`) reaches the GitHub, Azure and azd sign-ins on a new machine (#344).
  Before, Windows PowerShell 5.1 ended it there. An install or a sign-in that fails now stops the script and is named.
- Home no longer downloads the chart library with its live board; it loads 256 kB of JavaScript instead of
  364 kB (#225). The Game viewer loads it with the verdict's graph.

- Home's live board is smaller, so the Experiments show below it at 1366×700 (#225).

- A screen reader reads a differing setting on Compare as "Tools, differs" instead of "Toolsdiffers" (#225).

- The board and the Agents' panels in the Game viewer no longer move when the match score arrives, at the
  first Turn, or when the verdict and the strip of Turns change places (#245). Those places
  now have their full height from the start. Only a verdict whose headline wraps to three lines still needs more.

- A line break in a Harness version name no longer corrupts the player names in a Game's PGN (#190).
  The API and the form refuse line breaks and other control characters in the name, and every PGN
  header is written on one line without double quotes. A NUL in the name now answers 422, not 500.

- The Harness version form no longer saves an emptied Turn budget field as 0 (#159, spec #146,
  audit R-11). It checks the new version with the generated `NewHarnessVersionRequest` schema before
  sending it and shows each problem at its field ("Enter a whole number of at least 1."); the API's
  own refusals still show there too.

- Every screen shows its loading, error and empty states (#157, spec #146, audit R-8, R-12, R-14,
  R-15). The Harnesses screen says when there are no Harness versions; the comparison says it is
  loading; the Game viewer says when the Referee's Evaluation sets could not be loaded instead of
  "Not evaluated by the Referee yet"; the queue status line shows a stop or resume the API refused.
  "New version from this" and "Export JSON" keep their visible text at the start of their accessible
  names (WCAG 2.5.3), now followed by the version name in screen-reader text. Diff rows
  are keyed by their content, and the chart's style injection says why it is safe.
- A Turn message template is refused the same way at preview and at Game start (#154). One render
  helper turns every error `str.format` can raise into the same reason; a template such as
  `{fen[x]}` made preview answer 500 instead of 422, and a Game playing it recorded a bare
  `TypeError` instead of the reason preview gives.
- API requests never block a Game in progress (#148, audit PY-9). Queueing a Game, creating a Harness
  version and requesting an evaluation did synchronous database work on the event loop the Game
  worker shares. `POST /api/games` is now a plain handler, and Harness version creation and the
  Referee's evaluation call the repositories through `anyio.to_thread.run_sync`. The worker announces
  each poll (`AppDependencies.worker_polled`), so tests wait for real polls instead of sleeping.

- The Tools announce the draws the Game claims (#147): `try_move` into a threefold repetition or the
  fifty-move rule now says `Status: threefold repetition. The game is drawn.` (or `the fifty-move
  rule`) instead of "<side> to move", and `get_game_state` adds that status line when the Game is over
  in its position. The Tools, the Game and the Referee's search share one rule, `game_outcome`. The
  `observe` and `calculate` Tool sets are now version 2 (`docs/thesis/experiments.md`).
  `scripts/find_unannounced_draws.py` lists stored Tool calls that missed an ending.

- An aborted Turn keeps the transient failures before its final Provider failure (#98): when a model
  call fails after its retries and aborts the Game, every earlier failed attempt is stored as a
  `transient_failure` Infrastructure event (with status code, Retry-After, latency and `possibly_billed`),
  followed by the final `provider_unavailable` event as before. The earlier events carry the sequence
  the failed call would have had. Aborted Games stored before this version are not migrated.

- A Game decided by a Forfeit is no longer aborted by the start-up sweep (#100, ADR-0016 amendment):
  if the worker died after the Forfeit Turn was stored but before the Game was closed, the sweep now
  finishes the Game as a loss for the forfeiting side, with the Forfeit's reason and PGN, instead of
  aborting it with an `orphaned` event. Games already swept as aborted in this situation are not
  migrated.

- A Game ended by the rules on its last Move is no longer aborted by the start-up sweep (#119, ADR-0016
  amendment): if the worker died after storing a mating, stalemating or otherwise rules-ended Move and
  before closing the Game, the sweep now finishes it with the result, termination and PGN the runner
  would have written, instead of aborting it with an `orphaned` event. Games not ended by the rules are
  still aborted. Games already swept as aborted in this situation are not migrated.

- The log stream has no plain-text lines left (#85): uvicorn's access log is off and each HTTP request
  is logged as one JSON line (`kingsturn.http`: method, path without the query string, status code,
  duration, request ID); uvicorn's startup and error lines are JSON too.

- Illegal move attempts now tell the Agent why the move is illegal (no piece on the origin square, no
  piece that can make the move, a blocked pawn or slider, king left in check, ambiguous with a matching
  example, unreadable), in SAN and UCI (#76).
- The log stream is JSON only and one line per record (#78): every line now goes through the JSON
  handler on the root logger, so the plain-text duplicate of each KingsTurn line (written by the MCP
  library's `logging.basicConfig()`) and the per-call `httpx`/`azure` INFO lines are gone. Third-party
  loggers default to WARNING (`KINGSTURN_THIRD_PARTY_LOG_LEVEL`). A Game closed by the sweep while
  being played no longer also logs "is over".
- The `internal_error` event stores at most 500 characters of the exception's message, with a marker
  giving its full length; the full text and traceback stay in the log (#59, ADR-0016 amendment).
- An internal error after the Turn's move was accepted (e.g. the MCP tool session failing to close) no
  longer throws the move away and aborts the Game: the move stands and the error is recorded as an
  `internal_error` event on the Turn (#58).
- An empty reply (no content, no tool call — e.g. a reasoning Model cut off at the output-token limit) is
  no longer sent back to the Provider as an empty assistant message, which could be rejected and abort the
  Game. The Turn plays on with the reminder message, as the Turn budget intends (#55).
- A NUL character in Model or Provider text no longer fails storing the Turn (#56, ADR-0017): it is
  stored as ␀ (U+2400) and the row's new `nul_replaced` flag is set (migration `0003`, exposed in
  `GET /api/games/{id}`). Raw requests and parsed responses stay byte for byte.
- A Game that crashes mid-play no longer stays `running` forever (#54). Any unexpected error while a
  Turn is played (a KingsTurn bug, an MCP fault, a Turn message template that cannot be rendered)
  aborts the Turn and the Game, keeps the trace so far, logs the traceback and stores an
  `internal_error` infrastructure event. An error while storing the Game marks it aborted on a
  best-effort basis and still fails the request.
- Chess rules domain module (#44): reading a submitted move from SAN or UCI with the reason an Illegal
  move attempt is rejected, Game endings (claimable draws applied automatically), forfeits and replay.
- Test infrastructure (#44): `FakeModelClient` (scripted replies, recorded requests) passing the same
  contract suite as the Foundry adapter, hypothesis property tests on random legal positions (fixed
  seed in CI), golden PGNs for every ending and special move, a contract test for every recorded
  Foundry response.
- Azure provisioning rule: the owner builds the first resource of each kind in the portal; Claude may
  repeat known kinds with the Azure CLI (ADR-0011).

- Frontend production image now reverse-proxies `/api` to the API (`API_UPSTREAM`), so the SPA and API
  share one origin. In Azure the frontend runs as a Container App instead of Static Web Apps, which the
  subscription's region policy does not allow (ADR-0003 revised).
- Azure resources are created manually in the portal instead of Bicep/azd (ADR-0003 revised).
- CD deploys both `ca-kingsturn-api` and `ca-kingsturn-web` container apps.
- Azure portal guide: the Container Apps environment must be a standard *workload profiles* environment,
  not *Express* (unsupported: service discovery, insecure intra-environment HTTP, Jobs, Key Vault refs).
- Dependencies: GitHub Actions `checkout` v7, `setup-node` v6, `docker/metadata-action` v6,
  `docker/build-push-action` v7, `docker/login-action` v4; nginx base image 1.31; jsdom 31.
  Dependabot now groups Actions and Docker updates into single PRs and holds TypeScript 7 until
  typescript-eslint supports it.
