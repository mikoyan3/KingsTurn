# The "How it works" page: design

**Status:** complete on 2026-12-18 and ready for `/to-spec` and `/to-tickets`. The decisions and their reasons are in
research design §34 to §34.5. This document says exactly what to build.

## 0. How to use this document

- **Order of authority:** this document, then research design §34.5, §34.4, §34.3, §34.2, §34.1, §34 (the later one wins),
  then the prototype. The prototype shows the Queen only. Where its words, controls or steps differ from this document,
  this document wins.
- **Who decided what:** **[O]** the owner decided it. **[P]** the owner accepted it with the prototype. **[C]** Claude
  settled it while writing this document, so that nothing is left open; section 21 lists those choices for a veto.
- **Citing it:** section numbers stay as they are. An issue says "design 12.4" and never a file path or a line number.
- **Words:** this document uses the terms of `CONTEXT.md`. The page itself uses the plain words of research design §33.3:
  "AI setup" for a Harness version, "illegal try" for an Illegal move attempt, "unreadable request" for a Malformed tool
  call, and lower case for terms ("turn", "model", "tool", "referee").
- **Reference files**, in `docs/thesis/prototypes/how-it-works/`:

  | File | What it fixes |
  | --- | --- |
  | `../2026-12-how-it-works-prototype.html` | The accepted Queen: look, light, film, camera, the three stations (open it with a double-click) |
  | `src/` | The prototype's source: how that look is made |
  | `reference/content.mjs` | Every word of the page, ready to copy (sections 4 to 7, 12 and 15 are printed from it) |
  | `reference/geometry.mjs` | The shapes of the six pieces, where they stand, the channels |
  | `reference/plates.mjs` | The 17 new plates, drawn exactly as they must look |
  | `reference/real_turn.py`, `reference/tokens.mjs` | A draft of the facts generator (section 16) |
  | `reference/data/` | Its output: the numbers of section 2 |
  | `reference/pictures/` | Pictures of all of this, made from the files above |

  They are reference, not product code: copy the words, the numbers and the drawing, and write the rest in the app's own
  way. **What was drawn and looked at:** at 1440×900 all 17 plates and the view of all six in both themes, each of the five
  new pieces closed and opened in one theme at least, and the pair; at 1024×640, 1366×768 and 1920×1080 a sample of these
  framings. **What was not tried:** the movement between pieces, the opening sequence with six pieces (tried in #307), and any run on integrated graphics. Those
  numbers are starting values.

## 1. What the page is for

**Reader [O]:** one person alone who plays a little chess and knows a little about AI, at a laptop. The same page is also
shown on a projector at the defence.

**After the tour the reader can say [C]:**

1. A model gets text and nothing else, and I have seen all of it.
2. The AI setup (in the thesis: the harness) decides what the model is told, what it may ask for, and its limits.
3. The model writes its answer piece by piece. What happens inside it, nobody using it can see.
4. The model can only ask. KingsTurn's tools answer with facts, never with advice.
5. What the model writes becomes a move only if the rules accept it. Illegal tries are counted, and the third loses the game.
6. A separate chess engine judges the moves after the game. The players never hear it.

**The idea [O]:** one shiny point of light is followed through visible channels between six wholes, each a giant chess piece
that opens like an exploded product view. Each whole names the real program it runs in.

**It is not evidence [O]:** no number from the example may be cited in the thesis.

## 2. The example turn

The only invented things are the choice of moves and the words the model writes [O]. Everything else is what KingsTurn's
own code and its Referee produced on 2026-12-17 and 2026-12-18 (Stockfish 15.1, Referee settings v1).

| Fact | Value |
| --- | --- |
| Moves so far | 1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 |
| Position (FEN, 70 characters) | `rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5` |
| Whose turn | White, move 5 (ply 9), 35 legal moves, opponent's last move g6 |
| Model | GPT-4.1 mini, deployment `gpt-4.1-mini` in Microsoft Foundry |
| AI setup | The starting values with the `calculate` tools, `text` protocol, no temperature sent |
| Tools on offer, in this order | `submit_move`, `get_board`, `get_legal_moves`, `get_move_history`, `get_game_state`, `try_move`, `get_square_info` |
| Limits (Turn budget) | 15 model calls, 8,000 output tokens per call, 3 illegal move attempts, 3 malformed tool calls |
| System message | 2,469 characters; 628 tokens = 25 instructions + 114 how to ask + 489 tools |
| Turn message | 147 characters, 83 tokens |
| Model call 1 | 2 messages, 711 tokens in, 26 out: "Let me see every legal move first." and `get_legal_moves` |
| Model call 2 | 4 messages, 867 tokens in, 34 out: "Nxe5 looks strong. Let me check it." and `try_move` Nxe5 |
| Model call 3 | 6 messages, 1,121 tokens in, 23 out: `submit_move` Nxe5 |
| `try_move` answer | Black is not in check and has 38 legal replies |
| The move | Nxe5 (f3e5), accepted, no notation mismatch, no illegal try, no malformed call |
| Position after it | `rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P1b1/2N5/PPPP1PPP/R1BQK2R b KQkq - 0 5` |
| A malformed call is answered | "Malformed tool call: the tool call block is not valid JSON." |
| A refused move (Black, move 6, after Bxf7+) | "Illegal move: Kxf7 is not a legal move: it would leave your king in check." The only legal move there is Ke7 |
| Rest of the game | 5... Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0 |
| Referee settings | 1,000,000 nodes per position, 64 MB, 1 thread, 2 best lines |
| Accuracy | White 96.7, Black 76.8 (average centipawn loss 9.7 and 168.8) |

The Referee on each move. Evaluations are before the move and **from White's side**; the cost is the loss of the mover's
Winning chances.

| Move | Evaluation before | Best move | Second best | Cost | Class |
| --- | --- | --- | --- | --- | --- |
| 1. e4 | +0.36 | e4 | d4 (+0.31) | 0.01 | Best |
| 1... e5 | +0.28 | c6 | c5 (+0.38) | 0.00 | Good |
| 2. Nf3 | +0.27 | Nf3 | Nc3 (+0.12) | 0.00 | Best |
| 2... d6 | +0.39 | Nc6 | d6 (+0.46) | 0.04 | Good |
| 3. Bc4 | +0.63 | d4 | Bc4 (+0.35) | 0.04 | Good |
| 3... Bg4 | +0.43 | Be7 | Nf6 (+0.44) | 0.07 | Good |
| 4. Nc3 | +0.82 | d4 | h3 (+0.68) | 0.07 | Good |
| 4... g6 | +0.42 | Nc6 | Nf6 (+0.48) | 0.22 | Mistake |
| 5. Nxe5 | +1.65 | Nxe5 | d4 (+1.03) | 0.00 | Best |
| 5... Bxd1 | +1.73 | dxe5 | Be6 (+1.92) | 0.69 | Blunder |
| 6. Bxf7+ | mate in 2 | Bxf7+ | Nxf7 (−2.67) | 0.00 | Great |
| 6... Ke7 | mate in 1 | Ke7 | none | 0.00 | Best |
| 7. Nd5# | mate in 1 | Nd5# | d4 (−4.48) | 0.00 | Great |

Token counts are GPT-4.1 mini's (`o200k_base`), counted over the messages' text. The Provider adds a few tokens per message
for its chat format, so the page says "tokens" and not "billed tokens".

## 3. The page in the app

### 3.1 Address

- `/how-it-works` is step 1.0. The opening sequence (section 15) plays only when the page is **entered** at
  this address, and only the first time after a page load. Coming back to step 1.0 from inside the page (Previous, the map,
  Reset, the view of all six) never plays it, also when the reader entered at another step. [C]
- `/how-it-works/<step id>` opens that step in its final state, without the opening sequence and without travel. The step
  ids are in section 6. [O: each step has its own address]
- `/how-it-works/position-start` becomes `/how-it-works`.
- `/how-it-works/all` is the view of all six pieces.
- Any other id becomes `/how-it-works`, without the opening sequence.
- Every step change **replaces** the address: the browser's Back button leaves the page, it does not walk the steps. [C]

### 3.2 Top bar

- The link "How it works" comes last, after "Spending" [O]. It is current for `/how-it-works` and everything under it.
- Its icon is a pawn cut into slices, drawn like the others (24 units, 1.8 stroke): one path,
  `M12 3a3.2 3.2 0 1 1 0 6.4a3.2 3.2 0 0 1 0-6.4M8.5 12.4h7M10.4 15.2h3.2l1.2 2.6H9.2zM6.5 21h11`. [C]
- With seven links the bar needs 1,157 px while the Game queue is idle and 1,255 px with the queue's widest status
  ("Stopped · 12 queued"), and a page that scrolls takes 15 px more for its scroll bar. The page names now hide below
  **1280 px** instead of 1024 px, so the bar never scrolls sideways in a window that shows names. [C; corrected on
  2026-12-18 in #293: the first count, 1,145 px for a border of 1152 px, missed 12 px of the bar, the queue's longer
  statuses and the scroll bar, research design §34.7]

### 3.3 A full-window screen

- A new shell mode beside "fit screen" and "full bleed": a page that marks its root element `data-full-window` gets the
  whole window. The top bar stays (56 px, above everything). `main` has no maximum width and no padding, the footer with
  the API status is not shown, the app's glows are not shown, and nothing scrolls. [C]
- The canvas is fixed and fills the window, **also behind the glass top bar**.
- In text-only mode (3.5) the page does not use this mode: it is an ordinary page with the glows and the footer.

### 3.4 Loading

- The page is loaded on demand, like the Game viewer, so no other screen downloads it.
- The scene (three.js and everything that uses it) is a **second** chunk, loaded by the page after its words are on screen.
  The words never wait for the picture. While the scene loads, the canvas area shows the theme's background colour.
- The scene chunk is at most 220 KB gzipped (the prototype's is 169 KB). `index.html` must not name either chunk; the
  existing CI check for `charts`, `games` and `GameBoard` gets both names.
- If the chunk fails to load, the page goes to text-only mode with the "stopped working" note.
- The one exception is the opening sequence: its title card is what is on screen first, and the scene loads behind it. If the chunk is
  not there after 4 seconds, the page gives the sequence up and shows step 1.0 in words. [C, #307, research design §34.21]

### 3.5 Text-only mode

The page must tell the whole story without the picture. [C]

- **When:** the browser has no WebGL 2; the scene could not be loaded or created; the graphics context was lost and did not
  come back within 3 seconds; or the window is smaller than 1024×640 (the app's own `fit` size).
- **What is there:** the step panel, centred, at most 680 px wide, at full height (the page scrolls); the transport under
  it, stuck to the bottom of the window; the cards. All 31 steps, all words and everything the point carries.
- **What is not there:** "Look inside", "All six pieces", the settings, labels. `/how-it-works/all` becomes `/how-it-works`.
- One line above the panel says why (`UI.textOnly` in the reference words; three texts, one per reason).
- When a small window becomes large enough, the picture comes and shows the current step in its final state. When it
  becomes too small, the text-only mode comes back. The step is kept both ways. From the view of all six the page goes to
  the step the reader left, and its address with it. [C, #306]
- Below 1024 px wide the card opens as the app's sheet instead of at the right edge.
- From 1024 px up an open card stands at the right edge, and the panel and transport are centred in the space left of it,
  so the card never covers the words. [C, #293, research design §34.7]

## 4. What is on the screen

Positions in CSS pixels. "Glass" is the app's glass panel. Fonts are the app's: Bricolage Grotesque for headings, Hanken
Grotesk for text, Barlow Condensed for step numbers, the app's monospace for real texts. Colours come from the app's
tokens; the scene's own colours are in section 13. [P unless marked]

| Element | Place and size | Content |
| --- | --- | --- |
| Step panel | left 28, top 76; width `min(420px, 31vw)`; at most `100vh − 188px` high | 4.1 |
| Transport | centred, bottom 22; one glass pill, 60 high | 4.2 |
| Explanation card | right 28, top 112, bottom 112; width `min(440px, 33vw)`; scrolls | 4.3 |
| Settings | right 28, top 68; two small pills | 4.4 |
| Labels in space | beside a closed piece; under each piece in the view of all six | 4.5 |
| Tip | 16 right and 14 below the pointer | the title of the part under the pointer |

### 4.1 Step panel

From top to bottom:

1. The step number (Barlow Condensed 700, 34 px, in the colour of the data: blue, orange or green) and the step title
   (an `h2`, Bricolage 700, 27 px), on one line.
2. The caption (15.5 px, line height 1.5).
3. The heading "The point carries" (11.5 px, bold, capitals, muted) with an 8 px dot in the data's colour. It is a button
   with a small arrow and opens the card `point`. [O, #399]
4. What the point carries: real text, in the blocks of section 6.1. Only this part scrolls when the panel is full. It is
   never lower than 60 px. In a window too short even for that (every step at 1024×640, nine at 1100×700), everything
   above the note scrolls too, so nothing is printed over anything else and the note stays visible; a new step starts
   at the top. [C, #376]
5. The heading "What this step changed" and one sentence (14.5 px).
6. The button "About this part" (opens the card of this step, section 7). With it, the heading of 3 and the button "A
   channel" in the card `point` (4.3), every card is reachable by keyboard. [C, corrected in #399]
7. A thin line and the note (11.5 px, muted), **always visible** [O]: "Illustrative turn. The model’s words are invented; every prompt, tool answer, limit and number is KingsTurn’s own."

A new step's number, title and caption rise 10 px and fade in over 600 ms. The panel is hidden in the view of all six.

### 4.2 Transport

From left to right: **← Previous**, the map, **Next →** (the primary button), a thin divider, **Look inside**, **All six
pieces**, **Reset**. Under the pill, in 12 px muted text on a small glass pill of its own: "← → move the point · Esc closes". [C, #309]

- Previous is disabled on 1.0, Next on 6.3. They are marked disabled (`aria-disabled`) and keep the focus, so the focus
  stays on Next at the last step (section 18). [C, #293, research design §34.7]
- **The map [C]:** six bars, one per piece, 28×8 px with 6 px between them. A bar fills from the left in equal parts, one per
  step of its piece; finished pieces are full and muted, the current one is in the primary colour. Each bar is a button with
  a 28×28 px target. Its name is the piece, the whole and its steps, for example "Pawn: the position, steps 1.0 to 1.3".
  Pressing it goes to the first step of that piece.
- While the piece is opened by "Look inside", that button reads "Close the piece".
- In the view of all six, Next reads "Back to the tour"; Previous, the map, "Look inside" and "All six pieces" are disabled.

### 4.3 Explanation card

A glass card that slides in from the right (520 ms). From top to bottom: a round close button; the small line above the
title (capitals, primary colour); the title (28 px); then four parts with small headings: **Runs in**, **What it is**, **Why
it exists**, **Why it is built this way**; then, in the card `point` only, a button "A channel" that opens that card [C, #399]; then **Technical details**, a `details` element that is **closed at first** [O].
Its content is in section 7.3.

### 4.4 Settings

Two pills: the quality ("Full quality" or "Lighter mode", press to switch) and "Reduced motion: off" or "on" (press to
switch). The quality pill comes with the scene, because only then is the graphics adapter known. [C, #308] The theme has no pill here: it is the app's own switch in the top bar. [C]

### 4.5 Labels

- **Beside a closed piece:** the piece's name in small capitals, the whole's name (22 px), and two lines that say where it
  runs. A 28 px line points to the piece. It stands 2.3 scene units to the right of the piece's axis, 0.9 above its floor,
  as the camera sees it, and never closer than 18 px to the window's edge. It fades out while the piece opens. Pressing it
  opens the piece's card. In a window narrower than 1440 px, or less wide than 3:2, a long name takes two lines: on one,
  the Rook's lay over his foot. [C, #304, research design §34.18]
- **In the view of all six:** the same words centred under each foot, 14 px below it, at most one sixth of the window wide
  minus 12 px, the name at `clamp(16px, 1.35vw, 21px)`. Pressing one enters that piece. The "Runs in" lines are 12.5 px, and
  12 px below a width of 1280 px, where the Queen's and the Knight's would touch. [C, #306, research design §34.20]
- **Under the pair (4.4 to 4.7):** the piece and the whole under the Queen and under the Knight, in the same sizes and
  places. Pressing one opens that piece's card. In a low window a label comes closer to its foot than 14 px, so that it
  stays above the transport [C, #303, research design §34.17], and so do those of all six [C, #306].
- **"Look inside" the Queen** also shows three small pills beside her stations (number and title), as in the prototype. The
  other pieces' plates carry their own titles. Pressing one opens its station's card. All three are fully opaque, and the
  current step's has its edge in the primary colour. [C, #298, research design §34.12]

Never more labels than these are on screen. [O: no clutter]

| Piece | Name | The two lines below it | Why this piece (small line in its card) |
| --- | --- | --- | --- |
| Pawn | The position | Runs in the game runner, / with python-chess | every turn starts small |
| Bishop | The AI setup | Runs in the agent loop, / inside the game runner | the adviser |
| Queen | The model | Runs in Microsoft Foundry, / deployment gpt-4.1-mini | the strongest piece |
| Knight | The tools | Runs in KingsTurn’s MCP server, / inside the game runner | it jumps out and comes back |
| Rook | The rules and the record | Runs in the game runner, / stored in PostgreSQL | a castle gate |
| King | The referee | Runs in Stockfish 15.1, / started after the game | it wakes when the game is over |

## 5. Using the page

| The reader does | The page does |
| --- | --- |
| Next, or → | The point goes to the next step (section 11.3). |
| Previous, or ← | The previous step, in its final state, without travel (1.4 s; the camera 2.0 s). |
| Clicks a piece, plate, channel, gate or the point | Opens its card (section 7.2). A click on nothing closes an open card. |
| "About this part" | Opens the card of this step. |
| "Look inside" | Opens the current piece and shows all its plates at once; again, or Esc, goes back to the step. |
| "All six pieces" | The camera pans out to all six, closed. The panel goes, the labels under the pieces come. |
| Clicks a piece or its label there | Goes to the first step of that piece: **the point waits at its entry gate** [O]. A click on a channel or a gate opens the card about channels, as everywhere. [C, #306] |
| "Back to the tour", → or Esc there | Returns to the step the reader left. |
| Reset | Step 1.0: card closed, camera straight, no opening sequence. |
| Esc | Closes the first of these that is open: the card, "Look inside", the view of all six. |
| Drags on the picture | Turns the camera around the piece: 0.005 rad per px sideways; up and down 0.004, limited to −0.75 and +0.45 rad. |
| Mouse wheel on the picture | Closer or farther, 0.55 to 1.8 times the distance. With Ctrl it stays the browser's own zoom. [C, #299] |
| Any step change, and the way to all six or back [C, #306] | A card closes, and the dragged or zoomed camera eases back to the step's own framing. [C] The camera also straightens when the reader looks inside a piece or closes it. [C, #299] |
| Switches the theme | The scene changes at once, in place; the step, the camera and any open card stay. |
| Presses Next while something still moves | The running step jumps to its final state and the next one starts. Only the camera does not jump: it flies on from where it is. [C] |
| Hides the browser tab | The scene stops drawing; it goes on when the tab is shown again. |

- There are **no single-letter shortcuts** [C]: they collide with screen readers and speech input (WCAG 2.1.4). The arrow
  keys work anywhere on the page except in a text field and on a focused slider or menu.
- There is no autoplay, no sound and nothing to play with inside a step. [O, C]

## 6. The steps

31 steps in one order. Each has a number, an id (its address), a title, a caption, what the point carries, what the step
changed, a colour, a card and a place in the scene. **The words are final and are copied exactly** (backticks only mark
code here; the page does not show them).

**Colours [O]:** blue is text on its way to the model, orange is text the model wrote, green is the referee. The colour
of a step is the colour of the point, the step number and the dot in the panel.

### 6.1 What the point carries: the blocks

| Block | Looks like |
| --- | --- |
| **Message** | A rounded box. Its first line is the role in small monospace, in the data's colour ("system message", "turn message", "the model’s answer", "the tool’s answer", "FEN"). Below it the real text, monospace 12.5 px, wrapped. |
| **Folded message** | One line: role, the first words, and its number of tokens at the right. |
| **Chips** | Tokens as pills: a space is shown as `·`, a line break as `↵`. Blue or orange edge, plain text, no glow. |
| **Moves** | Numbered moves, monospace, one full move per line. |
| **Pairs** | Rows of a name and a value. |
| **Table** | The app's plain table look, 12.5 px. |
| **New** | The part this step added has a 3 px line in the data's colour on its left. |

All real texts come from the facts (section 16), never from the words file.

A folded message shows its first five words; the system message's parts are named "Instructions", "How to ask" and
"Seven tools"; the model's answers are shown as they came back. [C, #294, research design §34.8]

The class badge is the page's own pill on the class's colour with its symbol and word ("★ best"); Evaluations are
written from White's side with "−" for Black; costs and chances have two decimals, accuracies one; step 6.0 builds up
only after Next. [C, #295, research design §34.9]

### 6.2 Pawn: the position

**1.0 A turn begins** · `position-start` · blue · card `position`

- **Caption:** It is White’s fifth move. KingsTurn’s game runner, the program that plays the games, asks White’s
  player for a move: GPT-4.1 mini with one AI setup.
- **Changed:** Nothing is written yet. The point starts here.
- **Carries:** Moves: the four full moves so far.
- **Scene:** The Pawn, closed. The point waits at its gate. The opening sequence ends here.

**1.1 The board** · `position-board` · blue · card `board`

- **Caption:** The game is a board in the program’s memory, with every move played so far. The model never sees this
  board: KingsTurn gives it text only.
- **Changed:** Nothing: this is the position as the game runner holds it.
- **Carries:** Moves: the same, then the muted line "White to move, move 5" (new).
- **Scene:** The Pawn opens. The point goes to gap 1. Plate `board`.

**1.2 One line of text** · `position-fen` · blue · card `fen`

- **Caption:** So the board becomes one line, called a FEN: the eight ranks from Black’s side down, then whose move it
  is, castling, en passant and two counters.
- **Changed:** The board is now one line of 70 characters.
- **Carries:** Message "FEN" (new): the whole FEN.
- **Scene:** Gap 2. Plate `fen`.

**1.3 The turn message** · `position-message` · blue · card `message`

- **Caption:** The AI setup has a template with four blanks: the FEN, the side, the move number and the opponent’s
  last move. Filled in, it is all the model is told about the position before it asks for anything.
- **Changed:** Four blanks are filled. The turn message is ready.
- **Carries:** Message "turn message" (new): its three lines, with the four filled values in bold.
- **Scene:** Gap 3. Plate `message`.

### 6.3 Bishop: the AI setup

**2.0 The message reaches the AI setup** · `setup-arrive` · blue · card `setup`

- **Caption:** An AI setup is everything around the model that shapes how it plays: what it is told, which tools it
  may use, and its limits. The thesis calls it the harness.
- **Changed:** Nothing: the turn message has only moved.
- **Carries:** Message "turn message".
- **Scene:** The Pawn closes. The point travels through the first blue channel. The Bishop, closed.

**2.1 Instructions** · `setup-instructions` · blue · card `instructions`

- **Caption:** First come the instructions: what the game is and what to do. This setup uses KingsTurn’s neutral
  starting text, with no chess advice in it.
- **Changed:** The prompt now begins with three sentences of instructions.
- **Carries:** Message "system message" (new): the three sentences of the instructions. Then the turn message, folded.
- **Scene:** The Bishop opens. Gap 1. Plate `instructions`.

**2.2 How to ask for a tool** · `setup-asking` · blue · card `asking`

- **Caption:** A model can only write. To act, it writes a request in a fixed form, between `<tool_call>` tags, and
  KingsTurn reads it. These words teach it that form.
- **Changed:** The prompt now says how to ask.
- **Carries:** System message: the instructions folded, then the text about asking for a tool in full (new). Then the
  turn message, folded.
- **Scene:** Gap 2. Plate `asking`.

**2.3 The tools on offer** · `setup-tools` · blue · card `toolsOffered`

- **Caption:** Then the tools this setup offers, each with what it does and what it needs. This one offers seven: six
  to look and to test, and one that plays a move.
- **Changed:** Seven tools are described. The system message is complete.
- **Carries:** System message: two folded parts, then the seven tools, one per line with its plain name (new). Then
  the turn message, folded.
- **Scene:** Gap 3. Plate `toolsOffered`.

**2.4 One prompt** · `setup-prompt` · blue · card `prompt`

- **Caption:** Instructions, the way to ask, the tools and the turn message go out together as one prompt. A prompt is
  everything a model gets: what is not in it does not exist for the model.
- **Changed:** Two messages became one prompt of 711 tokens, the pieces a model reads (step 3.1).
- **Carries:** Two messages with their sizes. "system message · 628 tokens" as three rows: Instructions 25, How to ask
  114, Seven tools 489. "turn message · 83 tokens" in full.
- **Scene:** Gap 4. Plate `prompt`.

### 6.4 Queen: the model

**3.0 The prompt arrives** · `model-arrive` · blue · card `model`

- **Caption:** The AI setup has sent two messages: its instructions with the tools on offer, and the turn message with
  the position. For the model they are one text.
- **Changed:** Nothing yet. This is exactly what the AI setup sends.
- **Carries:** Message "system message": its three sentences, then the muted italic line "… then how to ask for a tool
  and the seven tools on offer: 628 tokens in all." Message "turn message" in full.
- **Scene:** The Bishop closes. The point travels through the second blue channel. The Queen, closed, as in the
  prototype.

**3.1 Cut into tokens** · `model-tokens` · blue · card `tokens`

- **Caption:** The model does not read letters. A tokenizer cuts the text into tokens, pieces from a fixed list. The
  position falls apart into odd pieces: rn · 1 · q · k · bn.
- **Changed:** The same text, now 711 tokens: 628 for the instructions and tools, 83 for the turn message.
- **Carries:** The muted line "+ 628 tokens of instructions and tools before these", then the 83 tokens of the turn
  message as blue chips (new).
- **Scene:** The Queen opens. Gap 1. The ribbon of 83 chips, as in the prototype.

**3.2 Weighed in layers** · `model-weights` · blue · card `weights`

- **Caption:** Each token becomes a list of numbers. A layer multiplies them by its weights, numbers learned in
  training, and adds them up: new numbers. The next layer does the same with its own weights. This is how such models
  work in general: KingsTurn cannot see inside.
- **Changed:** Nothing KingsTurn can read. Inside, every token is now a list of numbers, changed by each layer’s
  weights.
- **Carries:** The same as step 3.1, with the chips at 65% opacity. [C, #309]
- **Scene:** Gap 2. The weights station, as in the prototype.

**3.3 Written piece by piece** · `model-writing` · orange · card `writing`

- **Caption:** The answer is written one token at a time. Each new token is chosen from everything before it, and then
  becomes part of it.
- **Changed:** New text, written by the model: 26 tokens.
- **Carries:** Message "the model’s answer" (new): its 26 tokens as orange chips. They appear one by one in step with
  the scene, with a blinking caret after the last one.
- **Scene:** Gap 3. The ribbon of 26 orange chips. On the way there the point turns from blue to orange.

**3.4 A request, not a move** · `model-request` · orange · card `writing`

- **Caption:** Its first answer asks for a tool: get_legal_moves. Writing stops at `</tool_call>`, because KingsTurn
  asked the provider to stop there.
- **Changed:** The answer is complete. It ends where the stop sequence `</tool_call>` begins.
- **Carries:** The same 26 chips, then a hollow dashed chip `</tool_call>` (new) and the words "stopped here".
- **Scene:** The same station. The hollow chip appears. The camera moves back to show the upper half of the Queen, and
  the point rises to just above her crown.

### 6.5 Knight: the tools

**4.0 The answer reaches the tools** · `tools-arrive` · orange · card `tools`

- **Caption:** The model’s answer comes back to KingsTurn as text. It asks for something, so before anything happens
  the request has to be read.
- **Changed:** Nothing: the answer arrives exactly as the model wrote it.
- **Carries:** Message "the model’s answer": the first answer as text, exactly as received.
- **Scene:** The Queen closes. The point travels through the orange channel to the Knight’s left gate. The Knight,
  closed.

**4.1 Is it readable?** · `tools-readable` · orange · card `readable`

- **Caption:** KingsTurn looks for one request between the tags and reads it strictly: a name and its arguments,
  nothing else. It never guesses what the model may have meant.
- **Changed:** The text became a request: get_legal_moves, with no arguments.
- **Carries:** Pairs (new): Tool `get_legal_moves`; Arguments: none.
- **Scene:** The Knight opens. Gap 1. Plate `readable`.

**4.2 Which tool?** · `tools-which` · orange · card `which`

- **Caption:** The name must be one of the tools this setup offers. It is, so that tool runs. Any other name is
  refused, with the list of tools on offer.
- **Changed:** The request is now in the hands of one tool.
- **Carries:** Pairs: Tool `get_legal_moves`, List legal moves; Arguments: none.
- **Scene:** Gap 2. Plate `which`.

**4.3 Where the facts come from** · `tools-facts` · blue · card `facts`

- **Caption:** The tool answers from two things only: the rules of chess and the board of this game. It never asks a
  chess engine, so it can say which moves are legal but not which one is good.
- **Changed:** A new text, written by KingsTurn: the 35 legal moves, sorted by name.
- **Carries:** Message "the tool’s answer" (new): the 35 legal moves in full.
- **Scene:** Gap 3. Plate `facts`. On the way there the point turns from orange to blue: KingsTurn wrote this text.

**4.4 The answer goes back** · `tools-answer` · blue · card `loop`

- **Caption:** The tool’s answer is added to the conversation, and the whole conversation goes to the model again. It
  is blue once more: text on its way to the model.
- **Changed:** The conversation grew from 2 messages to 4.
- **Carries:** Four folded messages: system message, turn message, the model’s answer (new), the tool’s answer (new).
  Then the tool’s answer in full, between its `<tool_result>` tags.
- **Scene:** The Knight closes. The camera moves to the pair: the Queen and the Knight side by side, closed. The point
  leaves through the Knight’s head and takes the lower, blue channel to the Queen’s **right** gate.

**4.5 The model again** · `tools-again` · orange · card `loop`

- **Caption:** The model keeps nothing between two answers. It reads everything from the start, the 35 moves included,
  and writes its next request: to test one move, Nxe5.
- **Changed:** The model read 4 messages, 867 tokens, and wrote a second request.
- **Carries:** The four messages, folded, with "867 tokens". Then message "the model’s answer" (new): the second
  answer as text.
- **Scene:** The pair. The point enters the Queen from the right and passes up through her. Her seams light up one
  after another as it passes: the first blue, the others orange. It leaves through the crown and takes the orange
  channel to the Knight’s left gate.

**4.6 Testing a move** · `tools-try` · blue · card `loop`

- **Caption:** try_move plays Nxe5 on a copy of the board and says what follows: the new position, that Black is not
  in check, and Black’s 38 legal replies. Facts again, no opinion.
- **Changed:** Facts about the position after Nxe5. The game’s own board has not changed.
- **Carries:** Message "the tool’s answer" (new): the answer of `try_move` in full.
- **Scene:** The pair. The point passes up through the Knight, whose seams light up (the first orange, the others
  blue), and goes back over the blue channel to the Queen’s right gate.

**4.7 The decision** · `tools-decision` · orange · card `loop`

- **Caption:** The model reads everything once more and decides. It asks for submit_move with Nxe5: the tool that
  plays a move.
- **Changed:** The model read 6 messages, 1,121 tokens, and wrote its move.
- **Carries:** The six messages, folded, with "1,121 tokens". Then message "the model’s answer" (new): the third
  answer as text.
- **Scene:** The pair, as in step 4.5. The point ends at the Knight’s left gate, orange.

### 6.6 Rook: the rules and the record

**5.0 Still only text** · `rules-arrive` · orange · card `rules`

- **Caption:** Nxe5 is four characters the model wrote. No piece has moved. Submitting a move is a tool too, and that
  tool hands the text to the rules.
- **Changed:** Nothing: the text arrives as the model wrote it.
- **Carries:** Pairs (new): Tool `submit_move`, Play a move; Move: Nxe5.
- **Scene:** The point passes up through the Knight (all seams orange: submitting is a tool too) and over the second
  orange channel. The Rook, closed.

**5.1 Is it legal?** · `rules-legal` · orange · card `legal`

- **Caption:** The rules read the text as a move and look for it among the legal ones. A knight takes on e5: that is
  one of White’s 35 legal moves, so it is accepted.
- **Changed:** The text became a move: from f3 to e5.
- **Carries:** Message "the tool’s answer" (new): "Move accepted: Nxe5." Under it the muted line "The turn ends here,
  so the model never reads this."
- **Scene:** The Rook opens. Gap 1. Plate `legal`. The point stays orange from here to step 5.4: it is the model’s
  move.

**5.2 If it is not legal** · `rules-refused` · orange · card `refused`

- **Caption:** An illegal try is refused, and the reason goes back to the model, which may try again. The third
  illegal try in one turn loses the game.
- **Changed:** Nothing here: Nxe5 was legal. The example is Black’s, later in the same game.
- **Carries:** The muted line "An example from Black’s 6th move". Pairs: Tool `submit_move`; Move: Kxf7. Then message
  "the tool’s answer": the refusal.
- **Scene:** Gap 2. Plate `refused`.

**5.3 The piece moves** · `rules-moves` · orange · card `moves`

- **Caption:** Only now does the board change: the knight lands on e5 and the pawn there is gone. The game runner
  checks whether the game is over. It is not.
- **Changed:** The board. It is now Black’s move.
- **Carries:** Moves: the four full moves, then "5. Nxe5" in orange (new). Message "FEN": the new position.
- **Scene:** Gap 3. Plate `moves`.

**5.4 Everything is recorded** · `rules-recorded` · orange · card `recorded`

- **Caption:** The whole turn is stored: every message, every request and answer, and the move. This record is what
  the thesis studies. Then Black’s turn begins, at the Pawn again.
- **Changed:** One turn is stored: 3 model calls, 3 tool calls, 1 move.
- **Carries:** Pairs (new): Move 5. Nxe5 (f3e5); Model calls 3; Tool calls `get_legal_moves`, `try_move`,
  `submit_move`; Illegal tries 0; Unreadable requests 0.
- **Scene:** Gap 4. Plate `recorded`.

### 6.7 King: the referee

**6.0 Asleep until the game is over** · `referee-asleep` · green · card `referee`

- **Caption:** While the game is played, the referee does nothing. Turn after turn goes by until the game ends, here
  by checkmate on move 7. Only then does it wake.
- **Changed:** The game is over: White won. The referee wakes.
- **Carries:** Moves: "5. Nxe5 Bxd1", "6. Bxf7+ Ke7", "7. Nd5#". The moves after Nxe5 appear one after another, 700 ms
  apart, then "1-0, checkmate".
- **Scene:** The Rook closes. The point travels through the green channel and turns green on the way. The King,
  closed, with his seams at 15%. When the last move has appeared and the result stands under it (3.5 s), his seams light up
  green from the foot upward (1.2 s). [C, #305, research design §34.19]

**6.1 Every position is checked** · `referee-positions` · green · card `positions`

- **Caption:** Stockfish, a chess engine far stronger than any model here, looks at each position of the game. It says
  who stands better, by how much, and which move is best.
- **Changed:** Every position has an evaluation.
- **Carries:** Table, 13 rows: the move, the evaluation before it (from White’s side: "+0.36", "mate in 2"; with "−"
  when Black stands better), the best move.
- **Scene:** The King opens. Gap 1. Plate `positions`.

**6.2 What each move cost** · `referee-costs` · green · card `costs`

- **Caption:** A move’s cost is how much of its side’s winning chances it gave away. From that comes its class, from
  great to blunder: Nxe5 was the best move, Bxd1 a blunder.
- **Changed:** Every move has a cost and a class.
- **Carries:** Table, 13 rows: the move, its cost (two decimals, never below 0.00), its class as the app’s badge.
- **Scene:** Gap 2. Plate `costs`.

**6.3 Accuracy, which no player hears** · `referee-accuracy` · green · card `accuracy`

- **Caption:** Each side’s accuracy is the average over its moves. It is stored for the thesis. The players are never
  told, so it cannot change how they play.
- **Changed:** The evaluation is stored. This is where the journey of one decision ends.
- **Carries:** Pairs (new): White 96.7; Black 76.8. Under them the muted line "Judged by Stockfish 15.1, one million
  positions each".
- **Scene:** Gap 3. Plate `accuracy`.

## 7. The explanation cards

29 cards: six pieces, twenty stations, the round trip, a channel, the point. [O: what it is, why it exists, why it is built
this way, technical details closed at first]

### 7.1 Behaviour

- Opening a card moves the keyboard focus to its close button. Closing it gives the focus back to what opened it, or to
  "About this part" if it was opened by a click in the scene.
- The card does not block the page: Next still works, and closes it.
- The scene makes room: the picture is centred between the panel and the card. If less than 360 px is left between them,
  the picture stays where it is and the card lies over it. It moves over in 0.52 s with the film ease, as the card slides
  in. [C, #297, research design §34.11]

### 7.2 What opens which card

| Clicked | Card |
| --- | --- |
| A slice of a piece, or its label | The piece's card |
| A plate, token chips or the Queen's weights | That station's card |
| A channel or a gate | `channel` |
| In steps 4.4 to 4.7: either channel between the Queen and the Knight | `loop` |
| The point | `point` |
| "About this part" | The card named in the step |
| The heading "The point carries" in the panel [#399] | `point` |
| "A channel" in the card `point` [#399] | `channel` |

### 7.3 The words, and what "Technical details" holds

#### Pawn

**The position** · `position` · line above the title: "Pawn · every turn starts small"

- **Runs in:** The game runner, with python-chess (a library that knows the rules of chess).
- **What it is:** The start of every turn: the program takes the board, turns it into one line of text and puts that
  line into the turn message.
- **Why it exists:** KingsTurn speaks to its models in text only. Whatever a model should know about the game has to
  be written down for it.
- **Why it is built this way:** The message is short on purpose. If it already held the legal moves and the whole
  history, there would be no reason to use a tool, and no tool use to study.
- **Technical details:** The moves so far, the FEN and the turn message, each in full.

**The board** · `board` · line above the title: "Inside the Pawn · 1.1"

- **Runs in:** The game runner, with python-chess.
- **What it is:** The game as KingsTurn holds it: the position and every move that led to it.
- **Why it exists:** The tools, the rules and the game runner all work on this one board, so they can never disagree.
- **Why it is built this way:** KingsTurn builds it by playing the stored moves in order, so any game can be replayed
  exactly.
- **Technical details:** The moves so far, the FEN, and "Ply 9, White to move".

**One line of text** · `fen` · line above the title: "Inside the Pawn · 1.2"

- **Runs in:** The game runner, with python-chess.
- **What it is:** A FEN, the usual way to write a chess position as text. Capital letters are White’s pieces, small
  letters Black’s, and a digit counts empty squares.
- **Why it exists:** It says everything about the position in 70 characters.
- **Why it is built this way:** Every chess program reads it, and models have seen it in their training texts. For a
  model it is still only characters, as step 3.1 shows.
- **Technical details:** A table of the six fields of the FEN: the value and its meaning (pieces, side to move,
  castling, en passant, half-moves since a capture or pawn move, move number).

**The turn message** · `message` · line above the title: "Inside the Pawn · 1.3"

- **Runs in:** The game runner, with the template of the AI setup.
- **What it is:** The message that opens a turn. It gives the position, the side to play, the move number and the
  opponent’s last move.
- **Why it exists:** Every turn starts a new conversation, so the model has to be told where the game stands.
- **Why it is built this way:** The template belongs to the AI setup, so two setups can describe the same position in
  different words and the difference can be measured.
- **Technical details:** The template with its four blanks (`{fen}`, `{side_to_move}`, `{move_number}`,
  `{opponent_last_move}`), then the finished message.

#### Bishop

**The AI setup** · `setup` · line above the title: "Bishop · the adviser"

- **Runs in:** The agent loop, inside the game runner. The setup itself is stored in PostgreSQL.
- **What it is:** Everything around a model that shapes how it plays: its instructions, the way it asks for tools, the
  tools, its settings and its limits. The thesis calls it the harness.
- **Why it exists:** The same model plays differently with a different setup. That difference is one of the questions
  of the thesis.
- **Why it is built this way:** A setup never changes once a game has used it. A change makes a new version, so every
  result can be traced to the exact words the model was given.
- **Technical details:** Pairs: tool-call protocol `text`; tools, the seven names; model calls per turn, at most 15;
  output tokens per call, at most 8,000; illegal tries, 3; unreadable requests, 3; temperature, none sent (the
  provider’s default); stop sequence `</tool_call>`. Then one line: "In the thesis: Harness version, Turn budget,
  Illegal move attempt, Malformed tool call."

**Instructions** · `instructions` · line above the title: "Inside the Bishop · 2.1"

- **Runs in:** The agent loop, from the stored AI setup.
- **What it is:** The first text the model reads in every call. It says what the game is and what to do.
- **Why it exists:** Without it the model would see a position and not know what is wanted.
- **Why it is built this way:** This is KingsTurn’s neutral starting text. It holds no strategy, so the model’s own
  chess is measured and not the advice.
- **Technical details:** The stored system prompt, in full.

**How to ask for a tool** · `asking` · line above the title: "Inside the Bishop · 2.2"

- **Runs in:** The agent loop, which adds it after the instructions.
- **What it is:** The rule for asking: one request per answer, written between `<tool_call>` tags, with nothing after
  it.
- **Why it exists:** A model can only write text. The form turns some of that text into a request a program can act
  on.
- **Why it is built this way:** Providers have their own ways to call tools, and not every model offers them equally.
  One written rule treats all models alike.
- **Technical details:** The text that KingsTurn adds for the `text` protocol, in full.

**The tools on offer** · `toolsOffered` · line above the title: "Inside the Bishop · 2.3"

- **Runs in:** The agent loop; the descriptions come from KingsTurn’s MCP server.
- **What it is:** A list of the tools this setup offers. Each has a name, a description and the arguments it needs.
- **Why it exists:** A model can only ask for what it knows about.
- **Why it is built this way:** The list is read from the same server that runs the tools, so what the model is told
  is always what will happen.
- **Technical details:** The part of the system message that starts with "Available tools:", in full.

**One prompt** · `prompt` · line above the title: "Inside the Bishop · 2.4"

- **Runs in:** The agent loop.
- **What it is:** All the text a model gets: here a system message with the instructions, the way to ask and the
  tools, and the turn message.
- **Why it exists:** It is the only thing that tells a model what to do. A model has no other memory of this game.
- **Why it is built this way:** Every turn starts from a fresh prompt. That keeps long games from costing more and
  more, and any turn can be repeated on its own.
- **Technical details:** The system message as sent (2,469 characters) and the turn message, both in full.

#### Queen

**The model** · `model` · line above the title: "Queen · the strongest piece"

- **Runs in:** Microsoft Foundry, as the deployment gpt-4.1-mini. It is outside KingsTurn, which calls it over HTTPS.
- **What it is:** A large language model: it reads text and writes text. Here it is GPT-4.1 mini, one of the models
  this app compares.
- **Why it exists:** It is what the thesis compares: which models, with which AI setups, play legal and good chess.
- **Why it is built this way:** KingsTurn sends every turn as a fresh conversation and reads only what comes back. It
  never looks inside the model, so everything the thesis says is about what goes in and what comes out.
- **Technical details:** The request as JSON: model, the two messages (the system message shortened to "… 2,469
  characters, 628 tokens …"), `max_completion_tokens`, `stop`, `seed` ("<the game’s seed>"). Then: "No temperature is
  sent: this AI setup leaves it to the provider’s default."

**Cut into tokens** · `tokens` · line above the title: "Inside the Queen · 3.1"

- **Runs in:** Microsoft Foundry, with the model.
- **What it is:** A tokenizer cuts the text into tokens: common pieces of text, each a number from a fixed list of
  about 200,000.
- **Why it exists:** A model works on numbers. Tokens are how text becomes numbers.
- **Why it is built this way:** The list was fixed before the model was trained, from ordinary text and not from
  chess. So the FEN is cut into pieces like rn · 1 · q · k · bn, and a single chess piece is often not a piece of its
  own.
- **Technical details:** "Tokenizer o200k_base. System message 628 tokens, turn message 83. The provider adds a few
  more for the chat format." Then the 83 chips.

**Weighed in layers** · `weights` · line above the title: "Inside the Queen · 3.2"

- **Runs in:** Microsoft Foundry, inside the model.
- **What it is:** Each token becomes a list of numbers. A layer holds a table of weights: numbers fixed in training,
  the same for every game. Each new number is the token’s numbers multiplied by one column of weights and added up.
  The next layer does the same with its own weights, and in each layer every token also takes in the tokens before it.
- **Why it exists:** The weights are what the model learned. Weighing the numbers layer after layer turns the text it
  was given into scores for what to write next.
- **Why it is built this way:** This is how such models work in general. KingsTurn cannot see GPT-4.1 mini’s weights
  or how many layers it has, so the picture shows shades instead of numbers: 6 tokens and 8 numbers stand for many
  more.
- **Technical details:** "In general: token embeddings, then many blocks of self-attention and feed-forward layers,
  then a score for every token in the list. GPT-4.1 mini writes no reasoning before its answer. Its size and number of
  layers are not published."

**Written piece by piece** · `writing` · line above the title: "Inside the Queen · 3.3"

- **Runs in:** Microsoft Foundry, inside the model.
- **What it is:** The model writes one token at a time. Each is chosen by its score, added to the text, and the next
  one is chosen with it included.
- **Why it exists:** That is how such a model produces text. Nothing else comes out that KingsTurn could read.
- **Why it is built this way:** KingsTurn asks the provider to stop at `</tool_call>`, so the answer ends with the
  request and the model cannot invent what the tool would say.
- **Technical details:** The first answer as received. Then: "The words are invented for this page; the format and the
  token boundaries are real. Writing stops at </tool_call>, which the provider leaves out. KingsTurn adds it back,
  because the answer stopped there."

#### Knight

**The tools** · `tools` · line above the title: "Knight · it jumps out and comes back"

- **Runs in:** KingsTurn’s MCP server, started for each turn inside the game runner.
- **What it is:** What a model can ask for during its turn: see the board, list legal moves, test a move, and at the
  end play one.
- **Why it exists:** A model cannot check anything by itself. Tools let it ask, and the thesis studies whether and how
  it does.
- **Why it is built this way:** One rule holds for all of them: a tool may say only what follows from the rules of
  chess and this game. If a tool could say which move is good, the thesis would measure the chess engine and not the
  model.
- **Technical details:** A table of the three tool calls: model call, tool, arguments, first line of the answer.

**Is it readable?** · `readable` · line above the title: "Inside the Knight · 4.1"

- **Runs in:** The agent loop, inside the game runner.
- **What it is:** The check that the answer holds one request in exactly the right form.
- **Why it exists:** A program can only act on a request it can read without doubt.
- **Why it is built this way:** It is strict on purpose. Repairing a broken request would quietly help weaker models.
  A request that cannot be read is answered with the reason, and the third one in a turn loses the game.
- **Technical details:** A broken request (the third answer without its last bracket) and what it is answered. Then:
  "Three unreadable requests in one turn lose the game."

**Which tool?** · `which` · line above the title: "Inside the Knight · 4.2"

- **Runs in:** KingsTurn’s MCP server, inside the game runner.
- **What it is:** The name in the request is looked up among the tools this setup offers, and that tool is run.
- **Why it exists:** A player may use only the tools of its own setup. Otherwise two setups could not be compared.
- **Why it is built this way:** MCP is a common way to offer tools to models. KingsTurn runs it inside its own
  program, so the description a model reads and the code that answers it come from one place.
- **Technical details:** The request as JSON; the seven names; what a name that is not on offer is answered (the facts
  hold an example, `best_move`).

**Where the facts come from** · `facts` · line above the title: "Inside the Knight · 4.3"

- **Runs in:** KingsTurn’s MCP server, with python-chess.
- **What it is:** The tool works its answer out from the board of this game and the rules of chess.
- **Why it exists:** The model should get facts and do the thinking itself.
- **Why it is built this way:** The moves are sorted by name, so their order gives nothing away. Stockfish is kept for
  the referee and is never a tool.
- **Technical details:** The answer of `get_legal_moves` in full, then: "No tool ever reports what a chess engine
  thinks (decision record 0009)."

**Ask, answer, ask again** · `loop` · line above the title: "Between the Queen and the Knight"

- **Runs in:** The agent loop, inside the game runner.
- **What it is:** The round that makes up a turn: the model answers, the tool it asked for runs, the result goes back,
  and the model answers again, until it submits a legal move.
- **Why it exists:** One question is rarely enough. This round is also what the word “agent” means here: a model that
  can act and see what came of it.
- **Why it is built this way:** The model remembers nothing between two answers, so the whole conversation is sent
  every time and grows with every round. A turn may use at most 15 model calls.
- **Technical details:** A table: model call 1, 2, 3; messages sent 2, 4, 6; tokens sent 711, 867, 1,121; tokens
  written 26, 34, 23; what it asked for.

#### Rook

**The rules and the record** · `rules` · line above the title: "Rook · a castle gate"

- **Runs in:** The game runner, with python-chess. The record is stored in PostgreSQL.
- **What it is:** Where a written move is checked, played on the board and stored with everything that led to it.
- **Why it exists:** Only legal moves may pass, and what is not recorded cannot be studied.
- **Why it is built this way:** The same rules answer the tools and guard the board, so a move that a tool calls legal
  is always accepted.
- **Technical details:** The request of the third answer as JSON, and "Move accepted: Nxe5."

**Is it legal?** · `legal` · line above the title: "Inside the Rook · 5.1"

- **Runs in:** The rules, inside the game runner.
- **What it is:** The text is read as a chess move, in either of the two usual ways to write one: Nxe5 or f3e5. It
  must name a legal move in this position.
- **Why it exists:** This is where text becomes a move. Up to here the model has only written.
- **Why it is built this way:** A move with a wrong capture or check sign is still played, because it is clear which
  move is meant, but the slip is recorded: it shows that the model misread the board.
- **Technical details:** Pairs: written as Nxe5; as coordinates f3e5; capture sign, right; check sign, none needed.

**If it is not legal** · `refused` · line above the title: "Inside the Rook · 5.2"

- **Runs in:** The rules, and the limits of the AI setup.
- **What it is:** The model is told why its move is not possible, and may try again.
- **Why it exists:** How often a model tries something illegal shows how well it understands the position. The thesis
  counts every try.
- **Why it is built this way:** The reason says what is wrong and never what would be right. The limit is part of the
  AI setup: three in this one. At the limit the turn ends without a move and the game is lost.
- **Technical details:** The FEN before Black’s 6th move, the request Kxf7, the answer, its kind
  `leaves_king_in_check`, and "The only legal move there is Ke7."

**The piece moves** · `moves` · line above the title: "Inside the Rook · 5.3"

- **Runs in:** The game runner.
- **What it is:** The accepted move is played on the board, and the program checks whether the game has ended.
- **Why it exists:** The next turn has to start from the new position.
- **Why it is built this way:** A game ends by the rules: checkmate, stalemate, too few pieces to win, the same
  position three times, or fifty moves without a capture or a pawn move.
- **Technical details:** The moves so far including 5. Nxe5, the new FEN, and "Game over: no".

**Everything is recorded** · `recorded` · line above the title: "Inside the Rook · 5.4"

- **Runs in:** The game runner, writing to PostgreSQL.
- **What it is:** One record per turn: every text sent to the model, every answer, every tool call with its result,
  the time it took, what it cost, and the move.
- **Why it exists:** It is the data of the thesis. Every number in the app is worked out from these records.
- **Why it is built this way:** A turn is stored as soon as it ends, so a game can be followed while it is still being
  played.
- **Technical details:** Pairs: ply 9; side White; outcome, move; move Nxe5, f3e5; model calls 3; tool calls 3, all
  readable; illegal tries 0.

#### King

**The referee** · `referee` · line above the title: "King · it wakes when the game is over"

- **Runs in:** Stockfish 15.1, started by KingsTurn when a game has ended.
- **What it is:** A chess engine that judges every move of a finished game.
- **Why it exists:** Who won says little: a game can be won by playing badly against someone worse. The referee says
  how well each side played.
- **Why it is built this way:** It is never a player and never a tool, and it starts only after the last move, so
  nothing it finds can reach the players.
- **Technical details:** Pairs: engine Stockfish 15.1; positions searched 1,000,000; memory 64 MB; threads 1; best
  lines 2. Then the table of section 2.

**Every position is checked** · `positions` · line above the title: "Inside the King · 6.1"

- **Runs in:** Stockfish 15.1.
- **What it is:** For each position the engine says who stands better and by how much, and names its two best moves.
- **Why it exists:** A move can only be judged against what was possible.
- **Why it is built this way:** It always looks at one million positions and starts fresh each time, so the same game
  gets the same judgement on any computer.
- **Technical details:** A table, 13 rows: move, evaluation before it, best move, second best and its evaluation.

**What each move cost** · `costs` · line above the title: "Inside the King · 6.2"

- **Runs in:** KingsTurn, from the engine’s evaluations.
- **What it is:** The evaluation before and after a move is turned into winning chances. What the move lost is its
  cost, and the cost gives its class.
- **Why it exists:** Losing a pawn matters in an equal game and hardly at all in one that is already won. Winning
  chances take that into account.
- **Why it is built this way:** The limits are those of Lichess: an inaccuracy from 0.10, a mistake from 0.20, a
  blunder from 0.30. The engine’s own first choice is always best, and great when every other move was clearly worse.
- **Technical details:** A table, 13 rows: move, winning chances before and after from the mover’s side (−1 to +1),
  cost, class, accuracy. Then: "Inaccuracy from 0.10, mistake from 0.20, blunder from 0.30."

**Accuracy, which no player hears** · `accuracy` · line above the title: "Inside the King · 6.3"

- **Runs in:** KingsTurn. The result is stored in PostgreSQL.
- **What it is:** One number per side, from 0 to 100: the average accuracy of its moves.
- **Why it exists:** It makes games, models and AI setups comparable.
- **Why it is built this way:** A judgement is stored with the engine’s name and settings and is never changed.
  Judging a game again adds a second one.
- **Technical details:** Pairs: White 96.7, Black 76.8; average centipawn loss 9.7 and 168.8; the engine and its
  settings.

#### Other

**A channel** · `channel` · line above the title: "Between the pieces"

- **Runs in:** Inside the game runner, or over HTTPS between KingsTurn and Microsoft Foundry.
- **What it is:** The way a text takes from one part of the system to the next.
- **Why it exists:** It shows the order in which things happen.
- **Why it is built this way:** The colour says who wrote the text: blue is text on its way to the model, orange is
  text the model wrote, green belongs to the referee.
- **Technical details:** Three coloured dots with their meaning: text on its way to the model, text the model wrote,
  the referee.

**One decision** · `point` · line above the title: "The point of light"

- **Runs in:** Wherever it is right now.
- **What it is:** The text of this one turn, followed from the board to the referee.
- **Why it exists:** Following one thing from start to finish is the simplest way to see how the parts work together.
- **Why it is built this way:** What it carries is always shown as real text in the panel on the left.
- **Technical details:** The numbers and titles of the steps from 1.0 to the current one.

## 8. The six pieces and the space

### 8.1 Units and places

One unit is about the radius of the Queen's collar. `x` runs along the row to the right, `y` is up, `z` points to the reader.
A piece's floor is `y = 0`; the ground lies at `y = −0.75`, so the pieces float.

| Piece | Whole (id) | Place (x, z) | Height | Foot radius | Cuts at height | Gap when open | Exit height |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pawn | The position (`position`) | −13.5, 2 | 3.7 | 1.35 | 0.78, 1.9, 2.35 | 2.0 | 3.7 |
| Bishop | The AI setup (`setup`) | −8.1, 0.7 | 5.12 | 1.45 | 0.8, 2.2, 3.4, 4.25 | 2.0 | 5.12 |
| Queen | The model (`model`) | −2.7, 0 | 5.83 | 1.6 | 0.92, 3.5, 4.12 | 1.9 | 5.825 |
| Knight | The tools (`tools`) | 2.7, 0 | 4.75 | 1.5 | 0.5, 0.85, 1.3 | 2.0 | 4.27 |
| Rook | The rules and the record (`rules`) | 8.1, 0.7 | 4.5 | 1.5 | 0.75, 1.9, 3, 3.55 | 2.0 | 3.9 |
| King | The referee (`referee`) | 13.5, 2 | 6.62 | 1.65 | 0.95, 3.7, 4.15 | 2.0 | none |

The row is bent a little toward the reader (`z`), so the end pieces do not look smaller. The Knight looks at the Queen.

### 8.2 Shape

- A piece is a lathe of a profile (radius against height), cut into slices at its cuts. The profiles are in the reference
  geometry: `foot(radius, height)` is the shared foot (`FOOT`) scaled; `line`, `curve` (cubic Bézier) and `arc` follow.
  Lathe segments: 180 in full quality, 72 in the lighter mode.
- The cuts follow the joints a turned piece would have. The Bishop's top cut is the slit of the mitre.
- **Not turned:** the Queen's eight balls, the Knight's head (an extruded outline with a deep round bevel), the Rook's six
  battlements, the King's cross. Their data is in the reference geometry. They ride on the top slice.
- **Material [O]:** matte black in both themes, no polish, no reflections. Values in section 13. A fine grain is used as
  roughness and bump map, as in the prototype.

### 8.3 Slices, seams and gates

As in the prototype, for every piece:

- **Opening:** openness 0 is closed, 1 is open. Slice `i` moves up by `i × (0.026 + (gap − 0.026) × openness)` and turns by
  `i × 0.16 × openness` rad.
- **Seams:** a thin ring of light in every cut (tube radius 0.0105, at the cut's own radius). It fades out in the first third
  of the opening.
- **Cut faces** are dark with fine, weakly lit rings. A point light in every gap lights them while the piece is open, in the
  colour of the step.
- **Entry gate:** a small glowing ring (radius 0.1, tube 0.022) with a dark plug on the side of the foot, 0.155 above the
  floor, where the channel arrives. The Pawn has one too, facing (−0.93, 0.36) in x and z, with no channel. The Queen has
  **two**: left for the Bishop's channel, right for the Knight's.
- **Exit:** a smaller ring (radius 0.075, tube 0.016) where the outgoing channel starts (the "exit" height in the table),
  in the colour of that channel (8.4). The King has none. [C, #300] An entry gate has the colour of the channel that arrives
  there; the Pawn's is blue. Two channels start at the Knight: his exit is blue, for the one the point takes first. An
  entry gate stops glowing as its piece opens, because the first plate stands right above it. [C, #302, research design §34.16]

### 8.4 Channels

Six, each with one direction and one colour:

| From | To | Colour | Used in |
| --- | --- | --- | --- |
| Pawn | Bishop | blue | 2.0 |
| Bishop | Queen | blue | 3.0 |
| Queen | Knight | orange | 4.0, 4.5, 4.7 |
| Knight | Queen (her right gate) | blue | 4.4, 4.6 |
| Knight | Rook | orange | 5.0 |
| Rook | King | green | 6.0 |

The exact curve is `channelPoints` in the reference geometry: out of the top of one piece, over, straight down in the space
between the two, and a short turn into the gate of the next. Tube radius 0.035. Light pulses run along it in the direction
of travel, as in the prototype; in the light theme it is ink of one strength, without pulses.
[C, #301, research design §34.15] The two channels between the Queen and the Knight cross each other, the orange one in front.

### 8.5 The space

Sky, ground, contact shadow, dust and film effects are the prototype's, with one shadow and one pool of light per visible
piece. No light shaft, no stars, no real shadow on the ground (all three were tried and rejected).

## 9. What is visible when

| Moment | Pieces | Channels | Plates | Labels |
| --- | --- | --- | --- | --- |
| A closed step (x.0) | The current one, closed | The one it came through; its first 45% fades away into the dark | None | Beside the piece |
| A station | The current one, open | None | Only this station's | None |
| On the way to the next piece | Both | The one being used, whole | None | None |
| Steps 4.4 to 4.7 | Queen and Knight, closed | Both between them | None | Piece and whole under each foot, without the "Runs in" lines |
| "Look inside" | The current one, open | None | All of its stations | The Queen's three small pills |
| All six | All, closed | All six, whole [C, #306] | None | Under every piece |

- A piece, plate or channel that is not listed is **not drawn at all**: only one or two pieces cost time in the tour, and the
  window stays calm. [C]
- Pieces come and go by a plain opacity fade of 0.6 s, channels and plates in 0.4 s.
- The King's seams are at 15% until the end of step 6.0, in every view. After it they are green.

- Among all six pieces the point is not there: the view belongs to no step. [C, #306, research design §34.20]
- "Look inside" in steps 4.4 to 4.7 opens the Knight, and the Queen goes. In 4.4 and 4.6 the point waits at her gate, so it
  goes and comes back with her. [C, #303, research design §34.17]

## 10. The camera

Field of view 30°. It always looks at a target point from a distance, an azimuth (around the piece, 0 is the front) and a
polar angle (from straight above; 1.57 is level).

### 10.1 The fit rule

Every framing names the **box** the reader must see and the direction to look from. The distance follows from the window, so
the same table works on every screen. [C: it replaces the prototype's fixed distances]

```text
free area  = the window minus: left 28 + panel + 28, right 28, top 72, bottom 118
             (card open: right = card + 56; all six: left 40, right 40, top 150, bottom 130)
scale      = min(free width / box width, free height / box height)      px per unit
distance   = window height / (2 × tan(15°) × scale)
the target is drawn in the middle of the free area (a shifted projection, not a turned camera)
```

### 10.2 The framings

`H` is the closed height of the piece, `O` its open height, `g(i)` the middle of gap `i` while open. Targets are relative to
the piece, except for the last two.

| Framing | Used in | Target | Box | Azimuth | Polar |
| --- | --- | --- | --- | --- | --- |
| Closed | x.0 | (0, 0.5 H, 0) | 5 × 1.4 H | −0.50 | 1.60 |
| Plate | stations with a plate | the plate's middle | 4.07 × 2.80 | 0 | 1.50 |
| Tokens | 3.1 | (−0.21, g(1) − 0.05, 1.18) | 5.4 × 3.9 | −0.18 | 1.47 |
| Weights | 3.2 | (0, g(2) − 0.12, 1.6) | 4.4 × 2.9 | 0 | 1.50 |
| Writing | 3.3 | (0.29, g(3) − 0.05, 1.17) | 5.1 × 3.7 | 0.24 | 1.47 |
| Request | 3.4 | (0, g(3) + 0.9, 0) | 6.4 × 4.6 | 0.42 | 1.45 |
| Look inside | any piece | (0, 0.5 O, 0) | 6.4 × 1.1 O | −0.38 | 1.36 |
| Pair | 4.4 to 4.7 | world (0, 3.4, 0) | 9.6 × 8.6 | 0 | 1.48 |
| All six | the view of all six | world (0, 3.2, 0.9) | 31.4 × 9.4 | 0 | 1.42 |

The boxes of 3.1 to 3.4 were converted from the prototype's distances and tried on screen in #298. "Request" was 7.1 × 5.2
at g(3) + 1.1, which left its chips the smallest of all steps. "Look inside" shows a whole piece, so the words on its
stations are too small to read there; the pills name them. [C, #298, research design §34.12]

### 10.3 How it moves

- Between two framings it flies: target, azimuth (the shorter way round), polar and distance together, with the film ease
  (smoothstep applied twice). On the way to the next piece the target's height and the distance go ahead (11.3). Half-way it rises away by 12% of the smaller of the two distances, like a crane.
- At rest it drifts: ±0.012 rad around, ±0.006 rad up and down, with periods of about 57 s and 37 s.
- The three lights turn with the camera's azimuth and stand at its target, so a black piece is lit the same way from every
  side. Fog is thinned by `min(1, 24 / distance)`, so the view of all six stays clear.

## 11. The point and the movement

### 11.1 The point

As in the prototype: a small bright ball with a halo, a short trail and its own light, in the colour of the step. **At a
station it is not shown [O]:** the plate is its work. It fades out as it reaches the middle of a gap and comes back as it
leaves. Nothing ever glows over text.

It waits 0.35 outside the entry gate and 0.12 above the crown, so that it covers neither the gate's ring nor the foot.
"Look inside" leaves it in its place (but see 9 for steps 4.4 and 4.6). [C, #299, research design §34.13]

### 11.2 Its way through a piece

Entry gate, up inside the foot to the axis, the middle of each gap from the bottom to the top, the top, the exit, the channel.

### 11.3 Timing

"Parts" are the parts of a plate (section 12.3). Times in seconds from the key press.

| Movement | What happens |
| --- | --- |
| **x.0 → x.1** | Piece opens 0 to 2.0. Point leaves the gate at 0.5, is at gap 1 at 2.1. Camera 0 to 2.8. Plate fades in 2.0 to 2.4, its parts from 2.2. |
| **Station → next station** | Old plate out 0 to 0.4. Point 0.2 to 1.4. Camera 0 to 2.3. New plate 1.3 to 1.7, its parts from 1.5. |
| **Last station → next piece** | Plate out 0 to 0.5. Piece closes 0 to 1.6. Point to the top 0.4 to 1.3, through the channel 1.3 to 3.4. Channel fades in 1.2 to 1.6, its first part goes 3.4 to 4.0. Next piece appears 1.0 to 1.6, its label 3.4 to 4.0. Camera: height and distance 0 to 1.6, the rest 0.8 to 4.0. Old piece goes 3.4 to 4.0. |
| **Into step 4.4** | As above, but the camera goes to the pair (0.4 to 2.8) and the Queen appears 0.6 to 1.2. |
| **4.5, 4.6, 4.7** | Point through the closed piece 0.2 to 1.6; each seam flares for 0.5 as the point passes it. Out of the top and through the channel 1.6 to 3.6. The camera stays. |
| **Into step 5.0** | Point through the Knight 0.2 to 1.4, channel 1.4 to 3.5. Rook appears 1.0 to 1.6. Camera 0.8 to 4.0. Queen and Knight go 3.4 to 4.0. |
| **3.3 → 3.4** | The hollow chip 0.2 to 1.2. Point up to the crown 0.9 to 2.7. Camera 0 to 2.4. |
| **Previous** | Everything goes to the final state of the step in 1.4, the camera in 2.0. No travel: the point goes out where it is (0 to 0.4) and comes back in its place (1.0 to 1.4). |
| **The map, an address** | The map: as Previous. An address: at once. |
| **Look inside / back** | Opens 0 to 2.0, camera 2.6 / closes 1.8, camera 2.4. |
| **All six / entering one** | Closes 1.6, others appear 0.6, camera 3.0 / camera 2.6, others go in the last 0.6, the point appears at the gate in 0.8. |

- The camera comes down with the closing piece, before it flies to the side. With the first times (all of it 0.8 to 4.0) the
  piece fell out of the picture, and the reader looked at an empty sky for about a second. [C, #301, research design §34.15]
- From the Queen to the Knight, who is lower, height and distance go to the Queen's own closed framing first (0 to 1.6), and
  from there to the Knight's (1.6 to 4.0). Straight to his, the point flew out of the window at the top of the channel. The
  row for step 5.0 starts from the pair and keeps its own times. [C, #302, research design §34.16]
- In 4.5 to 4.7 a flare begins as the point passes the middle of its seam, is brightest after 0.1 and falls until 0.5. Each
  seam flares once. The point takes its new colour out of sight inside the piece (1.05 to 1.2), when what is left of its
  trail at the gate is faint. Next from "Look inside" in these steps takes the times of "Into step 4.4", without flares; from
  4.4 and 4.6, where the point is not there, it comes at the next gate from 1.0 to 1.6. [C, #303, research design §34.17]
- Into step 5.0 the Knight's seams flare as in 4.5 to 4.7, all three in orange (6.6), and both channels of the pair go with the
  key press (0 to 0.4). Next from "Look inside" at 4.7 takes the times of "Last station → next piece", because the Knight
  has to close first. [C, #304, research design §34.18]
- To all six: the others appear from 0 to 0.6, the channels from 1.2 to 1.6 (when the piece has closed), the labels from 2.4 to
  3.0. The free area and the stronger light go along with the camera, so the picture does not slide on its own. From all six to a
  step: the other pieces go from 2.0 to 2.6 and the other channels with the key press, because the piece may open where they start;
  the point, the label or the plate is there at 2.6. A King who still sleeps when he should be awake wakes in 1.2 on the way to
  this view or out of it, because he is in sight.
  [C, #306, research design §34.20]
- Eases: the film ease for opening and camera, cubic in-out for the point, linear for parts.
- Next from "Look inside" plays the next station from its start: if it was showing, it fades out first (0 to 0.4). In every
  other case a station comes with its work done. [C, #298, research design §34.12]
- The Queen's own animations (chips, weights, writing) keep the prototype's times: chips 1.8 from 2.0, weights 2.8 from 1.1,
  writing 3.4 from 1.3.
- The orange of step 3.3, the blue of 4.3 and the green of 6.0 are reached between two resting places, in 0.9. The green
  begins at the top of the Rook (1.3), because the point stays orange through the whole of him. [C, #305, research design §34.19]
- On Next to step 6.0 the King wakes from 3.5 to 4.7, when "1-0, checkmate" stands under the last move (which came at 2.8) and
  the point is at his gate. Each of his seams takes 0.6, and the next one starts 0.3 later. In every other case but one
  he is awake at once (among all six he wakes in sight, see above), and on Previous to 5.4 he stays awake until he has faded away. [C, #305, research design §34.19]

### 11.4 Reduced motion

On when the system asks for it, or with the pill in the settings. Every step, view and card appears at once in its final
state. No travel, no camera flight, no drift, no opening sequence, no running pulses, still dust, no repeating layers in the
weights station. The moves of step 6.0 are all there at once.

## 12. Inside the pieces

### 12.1 A plate

Every station except the Queen's three is one **plate**: a flat panel that stands 2.1 in front of the piece's axis, in the
middle of its gap, facing the front. It is 3.8 × 1.748 units, drawn on a canvas of 1400 × 644 px. The reference drawing fixes
every position, size and colour, except where a line below says otherwise; `reference/pictures/plates-dark.webp` and `plates-light.webp` show the result.

- **Frame:** rounded (40 px), solid fill, a 3 px edge. Title at (56, 92), Bricolage 700, 60 px. Note under it at (56, 140),
  34 px, muted. A foot line, where there is one, at (56, 606), 32 px, muted.
- **Real texts** are monospace, everything else Hanken Grotesk. The reference drawing sets the two long texts on
  `instructions` and `asking` in Hanken Grotesk; there this rule wins, and `asking` is 28 px instead of 32 to fit. [C, #405,
  research design §34.15] Nothing on a canvas is smaller than **26 px** (27 px for the FEN inside its box); at the smallest
  window that is 11 px on screen, and the panel always has the same text.
- Text on a plate is plain and never glows.
- Plates are drawn again when the theme changes and once when the fonts are ready. Each is also drawn once while the scene
  loads, so that the first one does not hold up the camera on its way to it. [C, #300, research design §34.14]
- In the lighter mode the canvas is 1050 × 483 and the parts appear without a fade.
- The canvas is kept in main memory: while the parts appear it is drawn anew in every frame, and from the graphics card's own
  canvas that took so long that up to 18% of the frames came late. [C, #309, research design §34.23]

### 12.2 The Queen's three stations

Exactly as in the prototype (`src/stations.js`, `src/weights.js`) [P]: the ribbon of 83 blue chips, the weights station, the
ribbon of 26 orange chips with the hollow `</tool_call>` chip. Only the words change to lower case. The weights station
says:

- Three plates: **Token numbers** (the last 6 tokens, 8 numbers each) × **Weights · layer 1** (learned in training, never changed) = **New numbers** (numbers × weights, added up).
- Under them: "Then the next layer, with its own weights, and the next." and, muted, "Shades, not real values: KingsTurn cannot see GPT-4.1 mini’s weights."
- The layer number counts up (2, 3, …) when the new numbers become the next layer’s input.

Two things differ from the prototype so that they can be read in the smallest window: the note on each of the three plates
is larger and stands in two lines, broken at its comma, and the hollow chip has a fill at 75%, because the piece stands
right behind it. [C, #298, research design §34.12]

### 12.3 The 17 plates

"Order" is how the parts appear when the point arrives going forward. Unless a time is given, parts come 0.35 s apart and
each fades in over 0.3 s. Going back, by address or with reduced motion the plate is complete at once.

**`board`** (step 1.1)

- **Words:** title "The board"; note "as the game runner holds it"; foot "The model never sees this board. It gets
  text only."
- **Shows:** The board with letters and numbers; the eight moves so far in four rows; a pill with the side to move.
- **Order:** Board, moves one row after another, pill, foot line.

**`fen`** (step 1.2)

- **Words:** title "The board as one line of text"; note "rank by rank, from Black’s side down"; no foot line.
- **Shows:** A small board, the eight rank texts beside it, the five other fields with their meaning, and the whole
  FEN in a blue box.
- **Order:** Board and rank texts; then a blue frame steps from rank 8 down to rank 1, 0.25 s each, and the text of
  that rank turns blue with it. The five fields. The whole line in its box. The frame ends on rank 6, whose text
  `3p2p1` shows both kinds of sign.

**`message`** (step 1.3)

- **Words:** title "The turn message"; note "a template with four blanks, filled in"; foot "Another AI setup may say
  the same thing in other words."
- **Shows:** The three lines of the message with the four filled blanks as blue pills.
- **Order:** The text with four empty dashed pills; they fill in reading order, 0.35 s each. Foot line.

**`instructions`** (step 2.1)

- **Words:** title "Instructions"; note "the first text the model reads"; foot "Neutral on purpose: no strategy and no
  advice."
- **Shows:** The stored instructions, large.
- **Order:** Text, foot line.

**`asking`** (step 2.2)

- **Words:** title "How to ask for a tool"; note "added after the instructions, word for word"; no foot line.
- **Shows:** The text KingsTurn adds, word for word, with its example in a blue box.
- **Order:** First part, box, second part.

**`toolsOffered`** (step 2.3)

- **Words:** title "The tools on offer"; note "seven in this AI setup"; no foot line.
- **Shows:** Seven pills with the tool names, each with its plain name. `submit_move` is orange: it is the one that
  plays.
- **Order:** One row after another, 0.15 s apart.

**`prompt`** (step 2.4)

- **Words:** title "One prompt"; note "two messages, sent together"; foot "What is not in the prompt does not exist
  for the model."
- **Shows:** Two boxes: the system message with its three parts and their tokens, the turn message with its tokens.
  Under them the sum.
- **Order:** Left box, its three parts, right box, the sum, foot line.

**`readable`** (step 4.1)

- **Words:** title "Is the request readable?"; note "read strictly: KingsTurn never guesses"; foot "If not, the model
  is told why. The third time in one turn loses the game."
- **Shows:** The request in an orange box; three checks with green ticks.
- **Order:** Box, the three checks, foot line.

**`which`** (step 4.2)

- **Words:** title "Which tool?"; note "it must be one of the seven on offer"; foot "Run by KingsTurn’s MCP server,
  started for this turn."
- **Shows:** Seven pills; the asked one is lit, the others are faint. An arrow from it, passing between two pills,
  down to an orange box with the tool and its plain name.
- **Order:** All pills faint; the asked one lights up (0.3 s); the arrow grows (0.4 s); the box; foot line.

**`facts`** (step 4.3)

- **Words:** title "Where the facts come from"; note "two sources, and one that is never asked"; no foot line.
- **Shows:** Left: this game’s board, a pill "the rules of chess", a crossed-out pill "a chess engine" with "never
  asked". An arrow. Right: the answer with all 35 moves.
- **Order:** Board, rules, the engine and its line through it, arrow, the answer.

**`legal`** (step 5.1)

- **Words:** title "Is it legal?"; note "the rules read the text as a move"; no foot line.
- **Shows:** The move as an orange pill; three checks with green ticks; the answer in green.
- **Order:** Pill, the three checks, the answer.

**`refused`** (step 5.2)

- **Words:** title "If it is not legal"; note "Black’s 6th move, later in the same game"; foot "The third one loses
  the game."
- **Shows:** Black’s try as an orange pill; the refusal with a red cross; one circle for each try the limit allows,
  the first one filled, and "1 of 3".
- **Order:** Pill, refusal, circles (the first fills last), foot line.

**`moves`** (step 5.3)

- **Words:** title "The piece moves"; note "only now does the board change"; no foot line.
- **Shows:** The board after Nxe5 with both squares outlined; the moves with "5. Nxe5" in orange; the state of the
  game.
- **Order:** The board as it was. After 0.4 s the knight slides from f3 to e5 in 0.9 s; the pawn goes when it arrives.
  Then the two outlines, the new move, the state.

**`recorded`** (step 5.4)

- **Words:** title "Everything is recorded"; note "one record per turn"; foot "Also stored: every text sent and
  received, the time and the cost."
- **Shows:** Five rows: move, model calls, tool calls as pills, illegal tries, unreadable requests.
- **Order:** One row after another, foot line.

**`positions`** (step 6.1)

- **Words:** title "Every position is checked"; note "by Stockfish 15.1, one million positions each"; no foot line.
- **Shows:** A line of the evaluation from White’s side before each of the 13 moves and at the end, with "White mates"
  as its top line. The move names under it in two rows; Nxe5 and Bxd1 are bold.
- **Order:** Axis and names; the line is drawn from left to right in 2.4 s.

**`costs`** (step 6.2)

- **Words:** title "What each move cost"; note "winning chances lost, and the class of the move"; no foot line.
- **Shows:** White’s seven moves on the left, Black’s six on the right: number, move, cost, class badge.
- **Order:** In playing order, 0.12 s apart.

**`accuracy`** (step 6.3)

- **Words:** title "Accuracy"; note "the average of each side’s moves, from 0 to 100"; foot "Stored for the thesis. No
  player ever hears it."
- **Shows:** Two large numbers, each with a green bar.
- **Order:** Numbers; the bars grow to their value in 1.2 s; foot line.

## 13. Colours and light

The accepted look of the prototype. Both themes are designed on their own: dark is light on deep purple-blue, light is ink on
off-white **without any glow**. [O, P]

| | Dark | Light |
| --- | --- | --- |
| Sky: top, middle, bottom | `#090b1e` `#11142c` `#0a0c20` | `#eef0f7` `#f6f5f1` `#efe9e1` |
| Glow top left, bottom right | `#27307c` 0.45, `#7a3c17` 0.2 | `#9fb3f5` 0.42, `#f6c39a` 0.38 |
| Fog | `#10132a`, density 0.012 | `#efeee9`, density 0.006 |
| Bloom | strength 0.6, radius 0.42, threshold 1.1 | off |
| Piece | `#1d1e24`, roughness 0.9, sheen 0.3 `#5d6273` | `#121317`, roughness 0.9, sheen 0.32 `#6c7080` |
| Cut faces | `#0b0c11` | `#0e0f13` |
| Seams | `#d7e0ff` × 2.3 | `#4a74ff` × 1.15 |
| Key light | `#fff3e6` × 2.8 | `#ffffff` × 2.5 |
| Rim light left, right | `#7d95ff` × 3.4, `#ff9450` × 2.6 | `#dfe5ff` × 2.2, `#ffe2cc` × 1.8 |
| Light from all sides | environment 0.12, sky/ground 0.18 | environment 0.3, sky/ground 0.4 |
| Ground | `#161a3a` at 0.5; pool of light 0.35; contact shadow 0.6 | `#e7e5df` at 0.75; pool of light 0; contact shadow 0.55 |
| Dust | `#cfd8ff` at 0.22 | `#3b3d4a` at 0.22 |
| Film: grain, vignette, colour fringe | 0.045, 0.62, 0.0035 | 0.028, 0.28, 0.0018 |
| Chip to the model: fill, edge, text | `#1b2350` `#6f8cff` `#ffffff` | `#ffffff` `#3a5fdc` `#111114` |
| Chip by the model: fill, edge, text | `#3a1d1f` `#f97316` `#ffffff` | `#ffffff` `#c4540f` `#111114` |
| Plate: fill, edge, text, muted text | `#161b3d` `rgba(255,255,255,0.22)` `#ffffff` `#c3c8e6` | `#ffffff` `rgba(0,0,0,0.14)` `#111114` `#4a4d5e` |
| Point and channels: blue, orange, green | `#6f8cff` `#ff7a1f` `#3fcf8e` | `#2f55d4` `#c4540f` `#1f8a5b` |

- Only light sources glow (seams, gates, the point, the pulses in the channels). The bloom threshold of 1.1 keeps text and
  plates out of it.
- In the view of all six the key light and both rim lights are 1.7 times as strong in dark and 1.2 times in light.
- Move classes use the app's own colours and symbols (`--move-*`, `--on-move-*`).

## 14. Quality, speed and failures

### 14.1 Two qualities

| | Full quality | Lighter mode |
| --- | --- | --- |
| Pixel ratio | up to 2 | 1 |
| Multisampling | 4 | none |
| Shadows between slices | 2048 px map | none |
| Bloom (dark only) | full size | its blur half size |
| Lathe segments | 180 | 72 |
| Dust | 360 | 110 |
| Material | with sheen | plain |
| Panels | glass blur | solid |
| Plates | 1400 × 644 | 1050 × 483 |

- **Chosen automatically [O]:** lighter when the graphics adapter's name is an integrated or software one (the prototype's
  pattern: Intel, AMD "Radeon Graphics" without a model number, Adreno, Mali, software renderers).
- **Corrected by measuring:** on full quality, two windows of 3 s in a row under 40 frames per second switch to the lighter
  mode and show the message "Lighter mode is on: full quality was too slow on this graphics card.". It is never measured in a hidden tab or during the opening sequence, and never
  switched back by itself.
- The pill in the settings overrides both, until the page is left.
- In the lighter mode only the blur of the bloom is half size. What glows is still picked out at the size of full quality,
  or a thin seam would glow in blotches. The solid panels include the app's top bar. [C, #308, research design §34.22]
- With reduced motion the speed is not measured: the picture is then drawn only when something changed. [C, #308]

### 14.2 Budget

| Machine | Quality | Target |
| --- | --- | --- |
| GTX 1650 SUPER, 1440×900 | Full | 60 frames per second; at most 6 ms of drawing per frame in any step |
| Laptop with integrated graphics, 1366×768 | Lighter | 30 frames per second or more |

The prototype's Queen measured 2.0 to 3.0 ms on the first machine. The second has **never been tried**: a ticket for the
owner does it (section 20). #309 measured the first row (research design §34.23): the
60 frames per second hold in every step, the 6 ms not while the parts of a plate appear (#416).

### 14.3 Behaviour under trouble

- The scene stops drawing while the browser tab is hidden. With reduced motion it draws only when something changed.
- If the graphics context is lost, the panel stays; if it does not come back in 3 s, the page goes to text-only mode.
- While the context is away the scene's clock stands. A step the reader goes to meanwhile is shown when it is back. [C, #308]
- Leaving the page frees everything: frame loop, listeners, geometries, materials, textures, render targets, the context.
- Resizing keeps the step and frames it again by the fit rule, without an animation.

## 15. The opening sequence

Eight and a half seconds, once per page load, only when the page is entered at `/how-it-works` (3.1), not with reduced motion and not in text-only mode.
Any key, click or tap skips it and shows step 1.0 at once. [O: cinematic; C: the timeline for six pieces, corrected on screen in
#307, research design §34.21]

| Seconds | What happens |
| --- | --- |
| 0 to 2.3 | A dark (or off-white) window with letterbox bars of 12% at the top, under the top bar, and at the bottom; they are dark in both themes. The title card comes: "KingsTurn · How it works", "Follow one decision", "from a position on the board to a move, and to the engine that judges it.". At the bottom, small: "Any key to skip". |
| 2.3 to 3.6 | The title goes in 0.6. Then, from 2.9, the picture fades in: all six pieces, asleep (seams at 3%, gates dark), seen from the left (azimuth −0.4, polar 1.5, 95% of the distance of "All six", its target 1.5 to the left), turning very slowly: 0.12 rad over the whole sequence, the way the camera then flies. |
| 3.2 to 4.7 | The seams and gates light up, one piece after another from the Pawn to the Rook, 0.22 apart, 0.6 each, without any flicker. With each piece come the channels that start at it, in 0.4. The King stays dark, his gate too. |
| 4.4 to 8.0 | The camera flies down to the Pawn. The other pieces and the channels fade out in the last second. The bloom of the dark theme comes up from 6.6 to 8.0. |
| 7.0 to 7.8 | The point appears at the Pawn's gate. |
| 7.2 to 8.6 | The letterbox opens; panel, transport and settings come in from 7.6. The Pawn's label comes from 8.0. |

- The title card comes in within 1.3, and only then is the scene built, because that holds up everything on the screen. The
  card stands until half a second after the scene is there. If that is later than 2.3, all that follows is as much later. [C, #307]
- The key that skips does nothing else on the page, nor do its repeats while it is held down; what belongs to the browser (F5, a
  key with Ctrl or Alt) still does its own work. A click on the top bar skips and does what it always does. [C, #307]

## 16. The facts

**Rule [O]:** no prompt, tool answer, limit, number or evaluation on the page is typed by hand. They are produced by
KingsTurn's own code into two committed files, and CI fails when the code changes and the files do not. The generator makes
no model call: the model's three answers are scripted, everything KingsTurn does with them is real.

### 16.1 Where they come from

| File | Made by | Holds |
| --- | --- | --- |
| The example turn | A Python script run with the backend's environment, in the same way as the API contract dump | Everything of 16.2 |
| Its tokens | A Node script with `gpt-tokenizer` (`o200k_base`), a development dependency only | Everything of 16.3 |
| The Referee's recorded lines | Written once, by hand-started recording in the `api` container with Stockfish 15.1; an **input** of the first script | For each of the 14 positions of the game: the position, the engine's two best moves and their evaluations; the engine's name and settings |

- One npm script makes both files, next to the existing script for the API contract.
- The Python script **recomputes** every class, cost and accuracy from the recorded lines with KingsTurn's own code. It does
  not need Stockfish, because CI has another version of it. It stops with an error if a recorded position is not the
  position the game reaches.
- `reference/real_turn.py` and `reference/tokens.mjs` are working drafts of both scripts; `reference/data/real-turn.json`
  holds the recorded lines of 2026-12-17 (as move names).

### 16.2 The example turn

```ts
interface ExampleTurn {
  position: {
    movesSoFar: string[] // "e4", "e5", …
    fen: string
    ply: number
    moveNumber: number
    sideToMove: string
    opponentLastMove: string
    template: string // with its four blanks
    turnMessage: string
  }
  setup: {
    protocol: string
    tools: { name: string; description: string; parameters: object }[]
    instructions: string // the stored system prompt
    asking: string // what the text protocol adds
    toolsText: string // from "Available tools:" on
    systemMessage: string // as sent: the three above
    stop: string
    temperature: null
    limits: { modelCalls: number; outputTokens: number; illegalTries: number; malformedCalls: number }
  }
  model: { name: string; deployment: string; answers: [string, string, string] }
  calls: { messages: { role: 'system' | 'user' | 'assistant'; content: string }[] }[] // the three requests, as sent
  toolCalls: { modelCall: number; name: string; arguments: object; result: string; valid: boolean }[]
  broken: { answer: string; result: string } // an unreadable request and its answer
  unknownTool: { name: string; result: string } // "best_move" and its answer
  move: { san: string; uci: string; notationMismatch: boolean; result: string; fenAfter: string }
  tried: { legalReplies: number; inCheck: boolean } // of the position after Nxe5
  refused: { fen: string; move: string; result: string; kind: string; legalMoves: string[] }
  game: { moves: { san: string; uci: string; side: string; fenBefore: string }[]; finalFen: string; ending: string; winner: string }
  referee: {
    engine: string
    settings: { nodes: number; hashMb: number; threads: number; lines: number }
    classLimits: { inaccuracy: number; mistake: number; blunder: number } // read from KingsTurn's move-quality code
    moves: {
      best: string
      bestEvaluation: Evaluation // from the mover's side
      second: string | null // null when there is only one legal move (6... Ke7)
      secondEvaluation: Evaluation | null // null together with `second`
      class: string
      chancesBefore: number
      chancesAfter: number
      loss: number
      centipawnLoss: number
      accuracy: number
    }[]
    white: { accuracy: number; averageCentipawnLoss: number }
    black: { accuracy: number; averageCentipawnLoss: number }
  }
}
type Evaluation = { centipawns: number } | { mate: number }
```

### 16.3 Its tokens

The tokens of the turn message (83 texts) and of the three answers (26, 34, 23 texts), and the counts: instructions, asking,
tools, system message, turn message, every message of the three calls, and each call in all.

### 16.4 The checks

1. A CI step in the frontend job, beside the API contract check: make both files again and fail if anything differs from what
   is committed, with the command that fixes it in the message.
2. **The words agree with the facts:** one frontend test compares every number typed in the page's words with the facts. If
   the facts change, it names the text to edit. The numbers:

   | In the words | The fact |
   | --- | --- |
   | "fifth move", "move 5" | move number |
   | "70 characters" | length of the FEN |
   | "four blanks" | blanks in the template |
   | "three sentences" | sentences of the instructions |
   | "seven", "six to look and to test" | number of tools |
   | 711, 628, 83, 26, 867, 1,121 (and 25, 114, 489 on a plate) | token counts |
   | "35", "38 legal replies" | legal moves before and after Nxe5 |
   | "from 2 messages to 4", "4 messages", "6 messages" | messages per call |
   | "third" illegal try, "third" unreadable request | the two limits |
   | "15 model calls" | the limit |
   | "3 model calls, 3 tool calls, 1 move" | the record |
   | "move 7", "1-0" | the end of the game |
   | "one million positions", "Stockfish 15.1" | Referee settings |
   | "0.10", "0.20", "0.30" | the thresholds of the move classes |

### 16.5 The limit of illegal tries may change

The code's default is 3, so the example says 3. Research design §7 records the owner's decision of 2026-12-06 to raise the
default to 5, which only the `native-bare-v2` setup got. If the owner changes the code, the facts change by themselves:
the circles on the plate `refused` and its "1 of 3" are drawn from the limit. Three texts must then be edited, and the test
of 16.4 names them: the caption of step 5.2, the foot line of its plate, and its card ("three in this one").

## 17. The code

### 17.1 Parts

One feature folder like the others, with one public entry: the page. Inside:

| Part | Job | Depends on |
| --- | --- | --- |
| **Tour** | The 31 steps in order, and one pure function from state and action to the next state: which step, which view (step, look inside, all six), which card, and how the scene should get there | nothing |
| **Words** | Every word of the page, one file (a Serbian version can be added beside it) [O] | nothing |
| **Facts** | The two generated files, typed | nothing |
| **Panel, transport, cards, carried text** | React components: what the reader reads | tour, words, facts |
| **Page** | Reads the address, owns the tour's state, chooses picture or text-only, loads the scene | all above |
| **Scene** | Everything three.js, in its own chunk | words and facts given to it |

- three.js is imported **only** inside the scene; a lint rule forbids it elsewhere. The page knows the scene through one
  interface and never sees a three.js object.
- The scene holds no words and no facts of its own, and knows nothing about React, addresses or the keyboard.
- Inside the scene: the pieces (profile to slices), the plates, the Queen's stations, the channels, the point, the camera
  (the fit rule is a pure function), the space, the film effects, the quality modes.

### 17.2 The scene's interface

```ts
type Insets = { left: number; right: number; top: number; bottom: number } // the free area of 10.1

interface SceneView {
  step: StepId
  mode: 'step' | 'inside' | 'all'
}

interface SceneOptions {
  canvas: HTMLCanvasElement
  labels: HTMLElement // holds one element per label; the page writes them, the scene only places and fades them
  facts: ExampleTurn
  tokens: ExampleTokens
  words: SceneWords // the words on plates and stations
  theme: 'dark' | 'light'
  quality: 'full' | 'light'
  reducedMotion: boolean
  insets: Insets
  on: {
    pick(card: CardId | null): void // a click on a part, or on nothing
    enter(whole: WholeId): void // a click on a piece in the view of all six
    hover(card: CardId | null, x: number, y: number): void
    written(tokens: number): void // step 3.3: how many tokens are on the ribbon now
    rest(view: SceneView): void // the picture has come to rest
    slow(): void // full quality is too slow on this machine
    lost(): void // the graphics context went away and did not come back
  }
}

interface HowItWorksScene {
  /** travel: the point goes there (Next). settle: ease to the final state (Previous, map, views). jump: at once (address). */
  show(view: SceneView, how: 'travel' | 'settle' | 'jump'): void
  /** Plays the opening sequence, then shows the first step. Reports each phase after the title, and null once
   *  it is over [C, #307, research design §34.21]. Returns a function that skips it. */
  open(report: (phase: 'title' | 'picture' | 'arrival' | null) => void, titleShownFor: number): () => void
  setTheme(theme: 'dark' | 'light'): void
  setQuality(quality: 'full' | 'light'): void
  setReducedMotion(on: boolean): void
  setInsets(insets: Insets): void
  dispose(): void
}

declare function createScene(options: SceneOptions): HowItWorksScene
```

The page grew piece by piece: until #305 a step whose piece was not built showed the empty space.

### 17.3 Choices

- **Plain three.js, no React renderer for it** [C]: there is one scene with its own clock, and React state changes only when
  the step does. Its own ADR is written with the first scene ticket (the next free number is 0038).
- New dependencies: `three` (0.187) in the app; `@types/three` and `gpt-tokenizer` for development.
- The theme is the `dark` class on the root element. The theme switch keeps its state to itself, so the page watches the
  class and tells the scene.
- The scene's colours are in one file of the scene. The app's rule "tokens only, no raw colours" holds for the React parts.
- No call to the API, no TanStack Query, no database.

## 18. Accessibility

- The page has a hidden `h1` "How it works"; the step's title is the `h2`.
- The canvas is hidden from assistive technology. Everything it shows is said in the panel: caption, carried text, what
  changed, card.
- A polite live region says the number and title of the new step.
- Focus stays on Next while the reader steps. Tab order: top bar, panel, labels, transport, card, settings.
- The labels are buttons. In the view of all six they are the way to enter a piece, so they can be reached in the order of
  the pieces, from the Pawn to the King.
- Every button has a visible focus outline (the app's) and a target of at least 28×28 px.
- Text contrast is at least 4.5:1 in both themes, also on glass over a moving picture. The note and the muted lines too.
  So the panels over the picture are denser than the app's glass: 93% in the light theme, 76% in the dark one. [C, #309,
  research design §34.23]
- Nothing flashes more than three times per second.
- At 200% zoom a laptop window is small, so the page is in text-only mode and everything stays readable.
- The accessibility lint rules the app already uses (ADR-0032) stay green.

## 19. How it is tested

Four places, the highest ones that can see the behaviour. No test looks inside the scene's three.js objects, and no test
compares pictures pixel by pixel.

### 19.1 The rendered app (Vitest)

The whole `App` at an address, as the other pages are tested. jsdom has no WebGL, so without help the page is in text-only
mode: that tests the words. For the rest, **one thing is replaced: the scene's factory**, by a fake that records what it was
asked and can call back. Behaviours:

- Opening the page from the top bar; the link is current; the document still has its header and, in text-only mode, its footer.
- Next through all 31 steps in order; for each: number, title, caption, what changed, and a piece of its carried text that
  comes from the facts. Previous goes back. The ends are disabled.
- The address changes with the step and is replaced, not pushed; an address opens its step; a wrong one opens the first.
- ← and → step; they do nothing in a text field; no letter does anything.
- "About this part" opens the step's card with its four parts; "Technical details" is closed and can be opened; Esc closes
  the card and the focus returns; a step change closes it.
- The map goes to the first step of a piece and shows what is done.
- With the fake scene: Next asks for `travel`, Previous for `settle`, an address for `jump`; "Look inside", "All six pieces",
  entering a piece, "Back to the tour" and Reset ask for the right view; a pick opens the right card; `written` shows that
  many chips; `slow` switches the quality and shows the message; `lost` and a failing factory give the text-only mode with
  its note; leaving the page disposes of the scene; the theme class reaches the scene.
- Reduced motion: every step asks for `jump`, and the opening sequence is not played.
- The words agree with the facts (16.4).

### 19.2 A real browser (Playwright)

In the existing browser-test suite, Chromium with software WebGL (`--use-angle=swiftshader`, `--enable-unsafe-swiftshader`;
tried on 2026-12-18 with Edge, it draws the whole scene). The page marks its picture as ready, moving or still
(`data-picture` on its root: `loading`, `moving`, `still`; #296, research design §34.10).

- The picture is drawn (its pixels are not one colour) for the first step in each theme, and no error is logged.
- Next through all steps: each comes to rest, no error is logged.
- A click on a piece opens its card; "All six pieces" and a click on a label enter that piece; a drag turns the camera and
  Next brings it back.
- At 1023 px wide the page is in text-only mode, at 1024×640 it has the picture.
- The canvas keeps the size of the window after a resize.

### 19.3 The fit rule (Vitest)

A pure function: for every framing and for 1024×640, 1366×768, 1440×900, 1920×1080 and 2560×1440, with and without a card,
the box lies inside the free area and fills it in width or in height. Where a card leaves less than 360 px, the framing is the
one without a card (7.1).

### 19.4 The facts (CI and pytest)

The check of 16.4, and a backend test that the generator refuses recorded lines that do not fit the game.

## 20. Suggested tickets

Vertical slices, each small enough for one session, each leaving a page that works. Order and edges are a proposal for
`/to-tickets`. Every ticket also brings its journal entry, its CHANGELOG line and the documents it changes.

| # | Ticket | Done when | Blocked by |
| --- | --- | --- | --- |
| 1 | **The example turn's facts** | Both files are generated by one command from KingsTurn's own code and match section 2. CI fails when they are stale. The generator refuses lines that do not fit the game. | — |
| 2 | **The page in words: the model's steps** | The link, icon and bar width (3.2); the address rules (3.1) for steps 3.0 to 3.4 (3.0 is the first step until ticket 3); panel, transport, map, cards and technical details in text-only layout; keyboard, live region, focus; the words-agree-with-the-facts test for these steps. | 1 |
| 3 | **The page in words: position, setup and tools** | Steps 1.0 to 2.4 and 4.0 to 4.7 with their carried text and cards. | 2 |
| 4 | **The page in words: rules and referee** | Steps 5.0 to 6.3 with their tables, class badges and the playing moves of 6.0. From here the whole story can be read. | 2 |
| 5 | **The closed Queen in her space** | The full-window mode (3.3), the scene chunk (3.4), the space, film look and light in both themes, the closed Queen with seams, gate and label, the fit rule, resize, text-only fallback (3.5), reduced motion, the browser test with software WebGL, the ADR. Looks like the prototype's pictures 01 and 06. | 2 |
| 6 | **The Queen opens** | Slices, gap lights, her three stations and their framings, "Look inside" with the three pills, the chips of 3.3 in step with the panel. Looks like the prototype's pictures 02 to 05 and 07 to 10. | 5 |
| 7 | **The point, and a scene you can touch** | The point through the Queen with its colours, hidden at stations; gates; clicks, hover, tip; drag and wheel; the card makes the picture move over. | 6 |
| 8 | **The Pawn** | Its shape, the plate and its ordered parts, three plates (12.3), steps 1.0 to 1.3 in the picture. | 3, 7 |
| 9 | **The Bishop, and travelling between pieces** | Its shape, four plates, the two blue channels, the movement from one piece to the next (11.3), pieces that come and go. | 8 |
| 10 | **The Knight** | Its shape with the head, three plates, the orange channel, steps 4.0 to 4.3. | 9 |
| 11 | **The round trip** | The pair framing, the Queen's second gate, the blue way back, flaring seams, the `loop` card, steps 4.4 to 4.7. | 10 |
| 12 | **The Rook** | Its shape, four plates with the sliding knight, the way through the Knight in 5.0, steps 5.0 to 5.4. | 4, 11 |
| 13 | **The King** | His shape, three plates with the drawn line, the green channel, asleep and awake, steps 6.0 to 6.3. | 12 |
| 14 | **All six pieces** | The view, its address, its light, labels as buttons, entering at the gate, "Back to the tour", Reset. | 13 |
| 15 | **The opening sequence** | Section 15, skipped by any key, click or tap. | 14 |
| 16 | **The lighter mode and trouble** | Section 14: chosen, measured, switched by hand; stopped in a hidden tab; lost context; nothing left behind after leaving. | 7 |
| 17 | **Final check** | Section 18 checked by hand in both themes; all steps at five window sizes; speed measured on the owner's graphics card against 14.2; architecture page and guide updated. | 15, 16 |
| 18 | **Try it on an ordinary laptop** (for the owner, `ready-for-human`) | The page runs on a laptop with integrated graphics and on the projector of the defence, if there is one; speed and problems are written into the issue. | 17 |

Tickets 3, 4 and 5 can run at the same time after 2; ticket 16 can run beside 8 to 15.

## 21. What Claude settled, for a veto

Everything marked [C]. The ones a reader would notice:

1. The steps are 31. The prototype's step 3.5 "Off to the Tools" is gone: the way to the next piece is the movement into its
   first step.
2. During the round trip (4.4 to 4.7) both pieces stay closed and are seen side by side; light runs through their seams.
3. In the tour only the current piece is drawn (two on the way). All six are seen in their own view.
4. "All six pieces" instead of "All wholes". No single-letter shortcuts.
5. The map is six bars, one per piece, instead of 31 dots.
6. The point stays orange through the whole Rook, because it is the model's move.
7. A step change closes the card and straightens the camera.
8. The address is replaced, so Back leaves the page.
9. A card for each gate (in the prototype) is dropped; a gate opens the card about channels.
10. The refused move in step 5.2 is Black's, from later in the same game.
11. Below 1024×640, or without WebGL 2, the page tells the whole story in words.
12. The opening sequence plays once per page load and only at the page's own address.
13. The roles are called "system message", "turn message", "the model's answer", "the tool's answer" instead of
    system/user/assistant.
14. Page names in the top bar hide below 1152 px instead of 1024 px.
15. Plain three.js; example numbers are never cited in the thesis, and the two small charts of the King have no export button.

## 22. Lessons from the prototype

- **Shaders on Windows run through Direct3D.** `smoothstep` with reversed edges gives 0 there: write
  `1.0 - smoothstep(low, high, x)`. `pow` of a slightly negative number gives NaN, and bloom spreads one NaN over the whole
  picture as black: clamp first.
- **Bloom and multisampling:** three.js throws away a multisampled buffer after resolving it, and the bloom pass then adds onto
  nothing. Draw the scene into its own multisampled target and copy it.
- **One mesh per chip is too many:** 110 chips cost 3 ms a frame. One instanced mesh per ribbon.
- **Black on dark needs rims.** Two coloured lights from behind draw the outline; without them the piece disappears.
- **Anything bright behind text makes it unreadable.** The owner rejected the point and a light beam at the stations, and
  glowing text.
- **Dust reads as stars** when it is bright. Keep it small, dim and slow.
- **Fonts arrive late.** Canvases drawn before `document.fonts.ready` have the wrong font.
- **A dithered fade looks like television noise** on a black piece. Use plain opacity.
- **A background tab is slowed down by the browser,** so a frame rate measured there says nothing.
- **Look at pictures early.** Every correction the owner made came from a picture, none from a description.

## 23. Not part of this

- Autoplay, sound, playing with the parts, changing the AI setup or the move in the page.
- Other models, games, pairs, ratings, the cloud setup, costs.
- Phones and small windows beyond the text-only mode; a Serbian version (the words are ready for one).
- A page outside the sign-in.
- Settling the default limit of illegal tries (16.5): the owner does that. The page uses the code's 3.
