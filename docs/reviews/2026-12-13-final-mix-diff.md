# The app against "Final mix", value by value (2026-12-13)

The redesign of spec #207 is merged (PR #250), but the app does not look like "Final mix" in
`docs/thesis/prototypes/2026-12-ui-redesign.html`. This review lists every difference so the owner can
grill it against the docs (`/grill-with-docs`), write it up (`/to-spec`) and split it (`/to-tickets`).
**The tickets become sub-issues of #207.**

**The owner's rule for this review:** where the app and Final mix differ, **Final mix wins**, unless the
owner and Claude agreed otherwise in the session of 2026-12-12/13 (table K). For the look of the screens
this replaces spec #207's rule that "where the prototype differs from the docs, the docs win".

## How it was compared

Not by eye. Both sides were read from source:

- **Final mix:** the prototype's stylesheet and script. Final mix is the `glass` variant (`body[data-v=glass]`)
  plus every `body.mix` rule. So its values are the base rules, then `[data-v=glass]`, then `body.mix`.
  Variants B ("score") and C ("mind") do not count, **except** the scoreboard slabs (`.slabs`, `.slab1`,
  `.mid`), which Final mix borrows from B. Values below are quoted from that CSS and JavaScript.
- **The app:** `frontend/src/index.css` (tokens), the shell (`app/AppShell.tsx`, `app/theme/`), shared
  components (`shared/components/`, `shared/ui/`) and every screen's components, on `main` at `3d2d4ec`.
  Tailwind classes are converted to pixels at a 16px root (`text-sm` 14px, `p-5` 20px, `rounded-lg` 10px).
- **Checked against:** screenshots of both at 1440×900 dark (taken during #225, in the session
  scratchpad, not committed).

Where a row says "Final mix", the change is to copy that value. "Grill" marks a row where Final mix
leaves something out that a doc or a user story asks for. The owner decides those.

## K. Agreed in the session: the app keeps these

| # | Where | Final mix | Kept | Agreed |
| --- | --- | --- | --- | --- |
| K1 | Compare title | States the finding beside the "different opponents" warning | Neutral title when the opponents differ | Owner, 2026-12-13; research design §26 **Kept, checked (#264).** |
| K2 | Cap wording | "of the $10 limit" | "Spending cap" everywhere | Owner, 2026-12-13; research design §26 **Kept, checked (#264).** |
| K3 | Explanation switch | One switch | The switch also chooses the `text` protocol, which can be changed back | #222; research design §29, §32; ADR-0037 **Kept, checked (#264).** |
| K4 | Everything on one branch, one PR | (process) | (process) | Owner, 2026-12-12 **Kept, checked (#264).** |
| K5 | Sizes of text and controls | 16px base, larger nav, buttons, inputs, headings; Home headline 62px | The app's sizes (14px base, its nav, buttons, inputs, labels; h1 30px, h2 24px, h3 18–20px; Home headline 30px). Colours, shapes, spacing, layout, boards and scoreboard still follow Final mix | Owner, 2026-12-13 (Q3b); research design §33.4 **Kept, checked (#264).** |

## T. Tokens and page-wide styles

| # | Item | Final mix | The app now (`index.css`) |
| --- | --- | --- | --- |
| T1 | Base text | `16px/1.5 'Hanken Grotesk'`; body copy is 16px everywhere | Same font, but most screen text is `text-sm` (14px): nav, buttons, labels, panels, tables **Decided (K5): app size** **Done (#251).** |
| T2 | Headings | `h1` 34px/700, `h2` 21px/650, `h3` 17px/650, line-height 1.15, Bricolage | `Page` h1 `text-3xl` (30px) bold tracking-tight; Experiment h1 `text-2xl` (24px); Home "Your Experiments" h2 `text-2xl` bold; tile titles `text-xl` (20px) semibold (600) **Decided (K5): app size** **Done (#251).** |
| T3 | Muted text | `--soft #c3c8e6` | `--muted-foreground #c3c8e6`: **same** **Done (#251).** |
| T4 | Panel ("pane") | bg `#ffffff12` (7%), border `#ffffff26` (15%), radius 24px, blur 16px, padding 22px | `glass-panel`: 7% white, border `--glass-border` **18%**, radius 24px, blur 16px; padding `p-5`/`p-6` (20/24px) **Done (#251).** |
| T5 | Gap between panels | `--gap: 20px` | `gap-3` (12px) on the Game viewer, `gap-4` (16px) on tiles and cards **Done (#251).** |
| T6 | Focus | `outline: 3px solid #fff; outline-offset: 2px` | `ring-3 ring-ring/50`: a 3px **orange at 50%** ring, no offset **Done (#251).** |
| T7 | Background glow | Two blobs (`#3e5cf0a0` top left, `#f9731690` bottom right) at opacity .55. **They move:** the side whose Model is thinking goes to opacity 1 and drifts 7vw/16vh toward the middle over 2s; the other drops to .5 | Two fixed radial gradients in the same places and of about the same strength; **they never move** **Decided (§33.22, #263):** they move, by side, resting at 75% so the leaning one stays within the measured contrast **Done (#263).** |
| T8 | Hover on panels/tiles | bg `#ffffff1e`, border `#ffffff50`, `translateY(-4px)` | `-translate-y-0.5` (2px) only; no colour change **Done (#263).** |
| T9 | Page entrance | Every top-level block, tile and Agent panel fades in from 18px below, 420ms, staggered 35ms (at most 280ms) | None **Done (#263).** |
| T10 | Lines drawing | Advantage lines and the story graph draw themselves in 1100ms (`.dr`) | Arrow on the board only; graphs appear at once **Done (#263).** |
| T11 | Numbers counting | Verdict accuracies count from 0 to their value in 1000ms when shown (`[data-n]`) | Match scores count on change only (#225); accuracies do not count **Decided (§33.16):** Final mix, with the accessibility rule kept **Done (#263).** |
| T12 | Words on screen | Lower case for common words: "games played", "turns behind the real game", "Your experiments", "Watch the game", "illegal try" | Glossary capitals: "Games", "Turns behind the real Game", "Your Experiments", "See the Game", "Illegal move attempts". **Decided (Q3, research design §33.3): Final mix** (sentence case, its words, a `Term` tooltip where a plain word replaces a glossary term) **Done (#251–#263); the last capitals on screen fixed in #264.** |

## S. The shell (every page)

| # | Item | Final mix | The app now |
| --- | --- | --- | --- |
| S1 | Page width | `main { padding: 24px 28px 92px; max-width: 1520px }`: at 1440 the content is 1384px wide | `max-w-7xl` (1280px) `px-6` (24px): content 1232px wide, centred, with about 80px more on each side **Done (#251).** |
| S2 | Page frame | The page's blocks sit directly on the background; each is its own pane | `Page` wraps the whole screen in **one** glass panel (Experiments, AI setups, Compare, Models, Spending) **Done (#251).** |
| S3 | Footer | None | "API online — v0.1.0 (local)" under every page. **Decided (Q2, research design §33.2): the app keeps it** **Done (#251).** |
| S4 | Top bar | Height 56px, padding 0 28px, `#1b2047c0`, border `#ffffff26`, blur 18px | Height 56px, `lg:px-7` (28px), `glass-bar` 75% of `oklch(0.26 0.07 275)`, border 18%: **about the same** **Done (#251).** |
| S5 | App name | `750 21px` Bricolage, margin-right 26px | `text-xl` (20px) **700**, `tracking-tight`, `lg:mr-6` (24px) **Decided (K5): app size** **Done (#251).** |
| S6 | Nav item shape | **Radius 10px** (rounded rectangle), padding 7px 14px, gap 8px, font **16px/400** | `rounded-full` (**pill**), `px-3 py-1.5` (12/6px), gap 8px, `text-sm` (**14px**) `font-medium` (**500**) **Decided (K5): Final mix shape, app size** **Done (#251).** |
| S7 | Nav item colours | Idle `#c3c8e6`; hover white on `#ffffff14`; **current:** white on `#f9731638` (orange 22%) with an **inset 1px ring `#f97316a0`** (orange 63%) | Idle muted; hover `nav-hover` (white 8%); **current:** `glass-primary`: a mix of orange 18% into the glass, a 1px border at orange 45%, **blur 12px**. Reads as a muted brown fill, not an orange outline **Done (#251).** |
| S8 | Nav icons | Custom 24-unit paths, **19px**, stroke **1.8**: house, flask, three bars, sliders, **cube** (Models), **card** (Spending) | lucide, **16px**, stroke 2: House, FlaskConical, ChartColumn, SlidersHorizontal, **Cpu** (Models), **Wallet** (Spending) **Decided (K5): Final mix icons at the app size (16px)** **Done (#251).** |
| S9 | Gap between nav items | 4px | `gap-1` (4px): **same** **Done (#251).** |
| S10 | Theme control | One nav-style button at the far right: moon icon and the word "Dark" | A glass pill of three 32px round icon buttons (sun, moon, monitor), the current one `glass-primary`. **Decided (Q1, research design §33.1): the app keeps its pill** **Done (#251).** |
| S11 | Game queue in the bar | None | `QueueMenu` chip ("Idle", "Running · 1 queued"). **Decided (Q1, research design §33.1): the app keeps its chip** **Done (#251).** |
| S12 | Narrow windows (≤1020px) | `main` and bar padding 14px; nav labels hidden; the bar scrolls | Nav labels hidden below `lg` (1024px); bar padding 16px: **about the same** **Done (#251).** |

## B. Buttons and form controls

| # | Item | Final mix (`.btn`, inputs) | The app now (`shared/ui/`) |
| --- | --- | --- | --- |
| B1 | Button shape | Pill, padding **9px 20px**, **16px/600**, border 1px | Pill, `h-9` (36px) `px-4` (16px), **14px**/600; `sm` (used on most screens) `h-8 px-3`, **12.8px** **Decided (K5): app size, Final mix colours** **Done (#251).** |
| B2 | Plain button | bg `#ffffff14` (8%), border `#ffffff30` (19%), blur 12px; hover `#ffffff28` | `outline`/`secondary`: glass 8%, border 18%: **about the same**; hover 10% mixed **Done (#251).** |
| B3 | Main button (`.key`) | bg `#f9731633` (orange **20%**), border `#f9731690` (**56%**); hover `#f9731655` | `default`: orange **18%** mixed into the glass in oklab, border **45%** mixed: a duller, browner orange **Done (#251).** |
| B4 | Selected/toggled (`.on`) | bg `#ffffff38` (white 22%): **white**, not orange | `aria-pressed` choices use `default`, the **orange** style (Compare chips, presets, theme) **Done (#251).** |
| B5 | Pressed | `scale(.96)` | `scale(.97)` **Done (#251).** |
| B6 | Icon button | 42×42 circle | `icon-sm` 32×32 **Decided (K5): app size** **Done (#251).** |
| B7 | Disabled | opacity .4 | opacity .5 **Done (#251).** |
| B8 | Switch | **42×24**, track off `#ffffff30`, on **`#c9560a`**, knob 18px **white**, springy slide (`cubic-bezier(.3,1.5,.5,1)`) | shadcn: **32×18.4**, track on `--primary` (`#f97316`), off `input/80`; knob 16px, **dark** (`primary-foreground #141833`) when on **Done (#251).** |
| B9 | Text input | bg `#0e122b90`, border `#ffffff30`, **radius 12px**, padding **10px 14px**, 16px text | `h-8` (**32px**), `rounded-lg` (**10px**), `px-2.5 py-1`, `text-sm` (14px), bg `input/30` **Decided (K5): Final mix colours and 12px radius, app size** **Done (#251).** |
| B10 | Textarea | As input, sans-serif, `resize: vertical` | Same base as input; the AI setup prompts are **monospace** **Done (#251).** |
| B11 | Label | Block, **16px/600**, margin-bottom 6px | `text-sm` (14px) **500**, `leading-none` **Decided (K5): app size** **Done (#251).** |
| B12 | Range | `accent-color: #f97316`, with "Predictable" / "Surprising" under it | None (temperature is a number field) **Done (#251).** |
| B13 | Warning box | bg `#f9731626`, border `#f9731680`, radius 14px, padding 12px 16px | A bordered box with an icon (AI setups); a "Read with care" list (Compare); not one shared style **Done (#251).** |
| B14 | Toast | Pill at top centre, `#2b3269`, border `#ffffff40`, slides 30px down | None **Done (#251).** |

## C. The chessboard

| # | Item | Final mix (`.bd`, `mark()`, `ghostArrow()`) | The app now (`shared/components/GameBoard.tsx`) |
| --- | --- | --- | --- |
| C1 | Square colours | Light **`#aab4ea`**, dark **`#4c5aa8`** | react-chessboard's defaults (brown and cream): no colours are set **Done (#253).** |
| C2 | Corners | `border-radius: 10px`, `overflow: hidden` | Square **Done (#253).** |
| C3 | Coordinates | **None** | Letters and numbers in the corners (`showNotation`) **Done (#253).** |
| C4 | Last-move highlight | None: only the Move mark (C6) | **Yellow** `--board-last-move` on both squares, under the mark **Done (#253).** |
| C5 | Frame on the Game viewer | `.brd`: padding **12px**, radius **22px**, bg `#ffffff18`, border `#ffffff35`, shadow `0 30px 80px #070a2080` | None **Done (#253).** |
| C6 | Move mark | Arrow with a white outline (0.19) under the colour (0.12), a head, a 30% tint on the square left, a ring on the new square | **Same** (copied in #209), drawn over C4's yellow **Done (#253).** |
| C7 | Illegal try | A **`#ff5d50`** line (0.14) from the piece to the square, with an **X** at the target | react-chessboard's arrow in `--board-ghost-arrow` (translucent red, 45%), with an arrowhead **Done (#253).** |
| C8 | Moving a piece | Slides 550ms `cubic-bezier(.3,.7,.2,1)`; a 28% ghost stays 1.7s; a captured piece fades over 300ms | Slides 450ms (the library); ghost fades over 1.5s **Done (#253).** |
| C9 | Frame on Home | `.slab`: padding **14px**, radius **30px**, bg `#ffffff18`, border `#ffffff35`, shadow `0 40px 100px #070a2090` | Board inside the Home card, no frame **Done (#253).** |
| C10 | Small boards (Games tile) | Thumbnails 52px, radius 5px, same blue squares | No thumbnails in the tile **Decided (§33.17)** **Done (#253).** |

## D. The scoreboard (Game viewer and Experiment)

| # | Item | Final mix (`.slabs`) | The app now (`shared/components/Scoreboard.tsx`) |
| --- | --- | --- | --- |
| D1 | Placement | **Full bleed**: edge to edge of the window (`margin: 0 calc(50% - 50vw)`), right under the top bar (`main` has no top padding on these pages), 20px gap below | Inside the page column, rounded, with the page's top padding above **Done (#254).** |
| D2 | Shape | Grid `1fr 190px 1fr`, **height 104px** (72px when the window is under 800px tall), **square corners** | Glass panel, radius 24px, height set by its content **Done (#254).** |
| D3 | Left side (GPT) | **Solid `#3f63e0`**, white text | Glass with an **8px left edge** in the Model colour and a gradient from 30% to clear **Done (#254).** |
| D4 | Right side (Llama) | **Solid `#f97316`**, text **`#141833`** (dark), right-aligned | The same glass treatment, with the edge on the right **Done (#254).** |
| D5 | Middle | **Solid white**, text `#141833`; score Barlow Condensed **54px** (38px under 800px); "Match score" / "6 games played" in 14px under it | Glass; score Barlow `text-3xl` (30px) on the Game viewer, `text-5xl` (48px) on the Experiment; "Match score in this Experiment" 12px; plus the Game state ("Game in progress", "Black won 0-1 · Checkmate") in 14px **Done (#254).** |
| D6 | Names | Barlow Condensed **`clamp(30px, 4vw, 56px)`** (56px at 1440; 36px under 800px tall), the Model's display name | Barlow `lg:text-3xl` (**30px**), the Model's **deployment name** **Done (#254).** |
| D7 | Line under the name | "White, board and move testing" (Game); "96% accuracy" (Experiment) | "**Plays White** · native-bare-v2" (Game); "native-bare-v1 · **70.7 Accuracy**" (Experiment) **Done (#254).** |
| D8 | Side padding | `max(28px, 50vw - 760px)`: the names line up with the page content | `lg:px-6` (24px) inside the panel **Done (#254).** |
| D9 | Who is thinking | The side **not** thinking dims: `saturate(.7) brightness(.84)`, transition .5s | No change **Done (#254).** |
| D10 | Colours used | The slabs use **`#3f63e0`** and **`#f97316`**, not the Model tokens (`#5f82f5`, `#e8691b`): stronger fills for large areas | Model tokens. **Decided (Q4, research design §33.5):** a fill, its text and a tint fill per Model, the same in both themes; gpt-oss `#00a888`, other `#8a8fb0`; also for the H8 badges **Done (#254).** |

## G. Game viewer

| # | Item | Final mix | The app now |
| --- | --- | --- | --- |
| G1 | Layout | Grid `minmax(250px,1fr) auto minmax(250px,1fr)` and rows `minmax(0,1fr) auto`, gap 20px, height `100vh − 272px`; the board column is `min(100vh − 438px, 46vw)` wide (**462px** at 900 tall) | Grid `minmax(15rem,1fr) min(46vw, 100svh − 20.5rem) minmax(15rem,1fr)`, gap 12px: the board is about **556px** at 900 tall **Done (#254).** **Recorded (#264):** the board is 516px at 1440×900, not 462px: it takes the 92px Final mix keeps under the dock for its variant switcher. |
| G2 | Agent panels | Vertically **centred** beside the board; `min-height: min(100%, 350px)`: shorter than the board | Stretch to the **full height** of the row **Done (#254).** |
| G3 | Panel padding | 22px | `p-5` (20px) **Done (#254).** |
| G4 | Thinking panel | `border-color: <Model colour>; box-shadow: 0 0 44px -10px <colour>` (transition .4s) | `box-shadow: inset 0 0 0 2px <colour>, 0 0 2.5rem <colour 45%>`: a 2px inner ring plus a stronger glow **Done (#254).** |
| G5 | Panel heading | "Move 8, thought for 3.9 s" (14px, muted). While thinking: "Move 8, thinking" with **three dots bouncing** in the Model colour | "gpt-4.1-mini · native-bare-v2 (White) played g4 after thinking for 0.0 s." (14px, white). While thinking: "… is thinking…" and "Real thinking time: …" **Done (#254).** |
| G6 | The words | A small "Explanation" label (14px muted), then the text in **Bricolage 500 20px/1.35**, 16px above and 18px below | An **uppercase** 12px "EXPLANATION" label (tracking-wide), then the text in **14px** **Done (#254).** |
| G7 | Steps | **No "Steps" heading.** A timeline: a 9px dot in the Model colour per step, a 1px line between dots; each step has its text (16px) and **what the Tool answered** under it (14px muted: "The opponent has 27 replies"); an illegal try is a **pink `#ff8a80` diamond**; the last step is "**Played Qe7**" in bold with a white dot and a 4px ring in the Model colour | An uppercase "STEPS" heading, then a list of one-line steps (14px) with a 6px grey dot; an illegal try has a red `CircleAlert` icon; the Move is the step "Played g4" with no emphasis; no Tool answer line **Done (#254); in the light theme the illegal try is `#d93a3a`, as the pink is 1.8:1 there at worst (#264).** |
| G8 | Bottom bar (dock) | Height **144px**, radius 24px, padding 10px 22px; three parts: left (335px) **bold "Move 7: Llama plays Qe7"** with "3 turns behind the real game" under it, then the controls; middle the lanes; right "Moves and details" (and "Show every turn" / "Show the verdict" after the review) | Glass panel `px-5 py-3`; controls first, "1 Turn behind the real Game" **after** them in the same row; **no "Move 7: … plays …" line** **Done (#254).** |
| G9 | Controls | Previous and next are **42px round icon buttons**; play/pause is a **42px round icon button in the orange style** with no word; then "1×" and "Jump to live" (disabled when live) | 32px round icons for previous/next; play/pause is a **pill with an icon and the word** ("Play", "Pause"); "1×"; "Jump to live" / "Jump to the end" **Done (#254).** |
| G10 | Lanes (Turn strip) | A 76px label column per row: a **24px piece icon** (on `#8590d0`, radius 6px) and the **short Model name** ("GPT", "Llama"); one column per Turn of that side; per step a **6px block**, radius 2px, gap 2px, in the Model colour; **one more block for the Move**; unseen Turns at opacity .25; an illegal try is a **filled `#ff8a80`** block; the current Turn has a **2px white ring**; Turns not yet played are invisible; the caption "Each column is a turn, each block a step. Red is an illegal try." | Labels "White" / "Black" (12px muted); blocks 8px, radius 2px, gap 1px; **no block for the Move**; unreached at opacity .5; an illegal try is a **hollow** red block; the current Turn has a white **border and a 15% fill**; caption "… Hollow red blocks are Illegal move attempts." **Decided (§33.16):** Final mix, with the accessibility rule kept **Done (#254); in the light theme the illegal try is `#d93a3a`, as the pink is 1.8:1 there at worst (#264).** |
| G11 | Verdict | A muted "Referee's verdict" (14px), then **h2** "GPT-4.1 mini played better" (21px/650), then "**96%** accuracy against **90%**" (whole numbers, counted up) | No label; `text-lg` semibold "gpt-oss-120b (Black) played better"; "Accuracy: White 41.4, Black 100.0"; an underlined "Turning point: 2. g4 ??" link **Done (#254).** |
| G12 | Verdict layout | Grid `minmax(230px, auto) 1fr`, gap 26px: words left, story right | Flex: words, then the graph at 1.3× **Done (#254).** |
| G13 | Story of the Game | Custom SVG: a baseline, the area between the line and the baseline **filled in GPT's colour at 35%**, a **white** 2px line that draws itself, the turning point as a white dot with a 3px ring in the colour of the side that lost it, its name in words ("Turning point: Llama plays b5 on move 9"), "GPT ahead" and "Llama ahead" at the top and bottom | Recharts: a **teal** (`--chart-1`) line with dots, a horizontal grid, y-ticks "+1 / 0 / −1", a **dashed vertical** line labelled "Turning point", a title above ("The story of the Game: Winning chances for White after each Move") **Decided (§33.17)** **Done (#254).** |
| G14 | Reviewing | A spinner (26px, 3px border) and h3 "The referee is reviewing the game" with "Checking move 1 of 17" | Spinner and "The referee is reviewing the game". **Decided (Q6, §33.7):** Final mix look, "Checking 17 moves", no count, no API change **Done (#254).** |
| G15 | Drawer | Right side, **440px**, `top: 56px`, radius 24px on the left, `#1d2350f5`, padding 22px, slides in over .4s; a close button with an X; moves in a grid `34px 1fr 1fr`, the current one on `#f9731650`; "!! great, ★ best, ?! inaccurate"; per Move a "**Technical details of Qe7**" disclosure with the raw calls, its answers, `submit_move(…)` and its latency | Sheet, `w-[min(28rem,94vw)]` (**448px**), `rounded-l-3xl`, `bg-popover` (#1b2044); move list, the best-move switch, the Evaluation set picker, PGN download and the Turn trace. **Decided (Q7a, §33.8):** Final mix's drawer; full trace per Move; Referee group, summary and PGN below the moves **Done (#255).** |
| G16 | Keyboard | ← / → step | **Same** **Done (#254).** |

## H. Home

| # | Item | Final mix | The app now |
| --- | --- | --- | --- |
| H1 | Hero frame | **No panel**: a grid `1fr min(46vh, 430px)`, gap **7vw**, padding `3vh 4vw 5vh` on the background | A `glass-panel` with `min-h-80`, `p-6 lg:p-8`; inside, a grid `1fr 19rem` **Done (#256).** |
| H2 | "Live now" | A white 9px dot that **pulses** (a ring growing to 10px, 1.6s) and "Live now" in 600 | A 14px semibold line with no dot **Done (#256).** |
| H3 | Headline | **h1** `clamp(34px, 4.4vw, 62px)` (**62px** at 1440), letter-spacing −.02em, line-height 1.04, margin 14px 0 18px: "GPT-4.1 mini is thinking" / "Llama 3.3 played Qe7" / "GPT-4.1 mini won by checkmate" | **h2** `text-3xl` (**30px**) bold: "gpt-4.1-mini · native-bare-v1 (Black) won" **Decided (K5): h1 at 30px, Final mix words** **Done (#256).** |
| H4 | Line under it | 19px muted, max 46ch: Llama 3.3 on Qe7: "I protect f7 with the queen, even though b7 is loose." | 14px: "Llama-3.3-70B-Instruct · native-bare-v1 (White) vs …", then "Black won 0-1 · Checkmate · 13-12-2026 13:32", then "Last Move: 2… Qh4# by …", then the words in a figure **Done (#256).** |
| H5 | Buttons | 26px below; "**Watch the game**" (orange) and "**See the match**" | "See the Game" (orange) and "See the Experiment" **Done (#256).** |
| H6 | Board | `min(46vh, 430px)` (**414px** at 900 tall) in the C9 frame, with the Move mark | `max-w-76` (**304px**), no frame **Done (#256).** |
| H7 | Section heading | h2 "**Your experiments**" (21px/650), 14px above the cards; button "**New AI setup**" at the right | h2 "Your Experiments" (`text-2xl`, 24px bold); button "New Experiment". **Decided (§33.14):** "New experiment", plain **Done (#256).** |
| H8 | Experiment cards | 3 columns, gap 20px; a pane (padding 22px, radius 24px) with: a row of **38px Model badges** (radius 12px, one letter, filled: GPT `#3f63e0` white, Llama `#e8691b` dark, gpt-oss `#00a888` dark) and the **match score at the right** in Barlow **32px**; then **h3** the name (17px/650); then **one muted line**: "Game 7 is live. 6 of 10 games played" | 3 columns, gap 16px; `p-5`; the name as `text-lg` (18px) semibold, a list of Agents with a 10px colour dot, then "1 : 1" or "No leader yet" in Barlow 24px, then "2 of 6 Games played, 4 aborted" and the state on two sides of a line **Done (#256).** |
| H9 | Card hover | bg `#ffffff1e`, border `#ffffff50`, up 4px | Up 2px **Done (#256).** |

## E. Experiment

| # | Item | Final mix | The app now |
| --- | --- | --- | --- |
| E1 | Scoreboard | As D, with "96% accuracy" under each name and "6 games played" under the score | As D, "native-bare-v1 · 70.7 Accuracy", "2 Games between them" **Done (#257).** |
| E2 | Title row | **h1 28px**, the name only; at the right "**Watch game 7**" and "**Play 2 more games**" (orange); 18px below | h1 `text-2xl` (24px) with a muted line "Idle · 6 Games · Opening suite v1 · Spend $0.0008 of $10.00"; "Download Export bundle", "Agents and setups", "Queue Game pairs". **Decided (Q7b, §33.9):** name; "Watch game N" while one runs; "Agents and setups"; "Play more games" opens the estimate form; status, Opening suite and Export bundle in the drawer **Done (#257).** |
| E3 | Tile grid | **12 columns**, gap 20px. Row 1: who is ahead (columns 1–4, **both rows**), Games (5–8), play quality (9–12). Row 2: tool use (**5–10**), cost (**11–12**). Row heights `minmax(280px, 52vh − 187px)` and `minmax(245px, 48vh − 187px)` (290px and 280px under 800px tall) | **3 columns**, gap 16px; who is ahead spans 2 rows; tool use and cost are **one column each** (the same size); rows share `100svh − 21rem` **Done (#257).** |
| E4 | Tile heading | **h2 21px/650**, the finding only; an "open" icon (19px, stroke 1.8, opacity .6) at the right | A muted topic label ("Who is ahead") **above** an h2 `text-xl` (20px) **600**; lucide `Maximize2` 16px **Done (#257).** |
| E5 | Tile body | `.fill`: centred vertically in the space left | Starts at the top **Done (#257).** |
| E6 | Who is ahead (2 Agents) | A legend row (a 10px square and the name, each side), then **one row per measure**: a centred label (14px), and **two bars growing outwards from the centre**, 12px high, the number at each outer end (600): Accuracy, Best or great moves, Illegal moves tried per 100 turns, Average time per move | A head-to-head bar of wins/draws/losses (20px, full radius), "1 win · 0 draws · 1 win", then "Ratings" with each Agent's Rating and interval **Decided (Q8, §33.11):** Final mix in the closed tile; win bar and leaderboard in the opened tile **Done (#257).** |
| E7 | Games | The **2** latest mini matches, newest first, each under a line: "**Mini match 3**" (bold) and its score at the right (Barlow 25px); then two columns, each a **52px board thumbnail** (final position) beside the ending in words ("Llama tried too many illegal moves", "Checkmate on move 8", 13px, two lines at most) and the Game's **advantage line** (24px high) | The **3** latest, each with "Agent – Agent" and "No score" / "1 : 1", then two columns of "Game 5" links with an advantage line (20px) or the status ("Aborted"); no thumbnails, no ending **Decided (§33.17)** **Done (#257).** |
| E8 | Play quality | Per Agent its name (16px), then a **24px** bar of move classes, **gap 2px, each segment radius 3px, no symbols**; a legend under both (10px squares, radius 3px, 14px muted): Great, Best, Good, Inaccurate, Mistake, Blunder | Per Agent a dot, the name and "Accuracy 70.7", then a **20px** bar, gap 2px, outer radius 8px, **with symbols** (‼ ★ ?! ??); legend 12px with symbols ("Great move ‼", "Best move ★") **Decided (§33.16):** Final mix, with the accessibility rule kept **Done (#257).** |
| E9 | Tool use | A heatmap: header row of plain Tool names (muted 14px), one row per Agent, cells padding 14px, radius 6px, 14px/600, filled **`rgba(95,130,245, .1 + v × .4)`** (GPT blue); "Uses per turn" under it | A table heatmap tinted with **`--chart-1` (teal)**, at most 3 Tools, "Calls per Turn" **Done (#257).** |
| E10 | Cost | A **10px** track `#ffffff1f`, fill **white**; "of the $10 limit" (K2: "Spending cap") | 10px track `bg-muted`, fill **orange** (`bg-primary`); "0.0% of the $10.00 Spending cap" **Done (#257).** |
| E11 | Opened tile | A pane with h2 and a 42px round close (X) at the top right; **who is ahead:** a sentence, the score in Barlow **100px**, the measure bars; **Games:** "Mini matches" / "One row per game" buttons, pairs as cards (a board per Game with the piece and points above and below, and the ending); **play quality:** three charts side by side (move classes, Accuracy per game as dots, illegal tries by move number as lines); **tool use:** the heatmap, then "The usual routine of …" as chips joined by "then", and "In 38% of its turns"; **cost:** a 16px meter, "$0.31 of the $10 limit", then a bar per Model | **Decided (§33.15):** Final mix's look and order, every built ability after it **Done (#258).** |

## P. Compare

| # | Item | Final mix | The app now |
| --- | --- | --- | --- |
| P1 | Title | **h1 34px**, the finding (K1: neutral when the opponents differ) | `Page` h1 30px "Compare" **Done (#259).** |
| P2 | Subtitle | "Choose 2 to 4, from any experiment." (muted 16px), 6px above, 16px below | In the panel: "Choose 2 to 4, from any Experiment. Each one is an Agent with its results in that Experiment." **Done (#259); Final mix's 6px / 16px around the subtitle fixed in #264.** |
| P3 | Choices | **One flat row** (`.pick`, gap 10px) of every Agent as a button with a 10px colour dot: "GPT-4.1 mini, board and move testing"; a chosen one is **`.on` white 22%** | Grouped under each Experiment's name ("Choose Agents" heading), chips `Model · setup` in code names; a chosen one is **orange** **Decided (§33.21):** Final mix's buttons, grouped under the Experiment's name **Done (#259).** |
| P4 | Layout | Two panes, `1.15fr 1fr`, gap 20px: **"How they played" left**, "N things differ" right | One panel: settings table, then "How they played" below **Done (#259).** |
| P5 | How they played | Per measure an **h3 15px** and, per choice, a row `130px 1fr 64px`: a short name (14px muted: "GPT, with tools"), a **12px bar** in the choice's colour, the value (600). Measures: Accuracy, Best or great moves, Illegal moves tried per 100 turns, Average time per move, **Cost per game** | A table of numbers; "Cost per Move". **Decided (Q9, §33.12)** **Done (#259).** **Recorded (#264):** a setup name longer than "GPT, with tools" wraps in the 130px label column. |
| P6 | Things that differ | A table: the choices as columns with a dot and the short name; rows Model, **Tools as one phrase** ("7 of 9, including see the board and test a move"), Asked to explain, **Randomness**, **Prompt** (plain text); **differing rows in 650 weight**, others 400; row padding 9px; heading "2 things differ" | Every setting (15 rows), prompts in full in **monospace** with ≠ marks, Tools as a list, "Temperature", a "differs" badge. **Decided (Q9, §33.12)** **Done (#259).** |
| P7 | Warning | `.warn` box under the table: "GPT-4.1 mini has played only 6 games. These setups faced different opponents, so treat small gaps with care." | A "Read with care" list above the tables **Done (#259).** |
| P8 | Fewer than 2 | Refused with a toast "Keep at least 2 to compare" | A sentence that stays (#223's criterion). **Decided (Q9, §33.12)** **Done (#259).** |

## A. AI setups

| # | Item | Final mix | The app now |
| --- | --- | --- | --- |
| A1 | Page | "**New AI setup**" (h1 34px) and "A setup is everything a model is given: its prompt, its tools and its limits." | "AI setups": the list, the comparison and the form on one page in one panel. **Decided (Q7c, §33.10)** **Done (#260); Final mix's 6px / 16px around the subtitle fixed in #264.** |
| A2 | Layout | Three panes, `1fr 1.05fr 310px`, gap 20px, top-aligned: form, Tools, "What you changed" | One column with the change list in a box at the side **Done (#260).** |
| A3 | Form pane | Gap 18px: Name; "**Prompt**" (one textarea, sans); the switch row "Ask for an explanation" / "One or two sentences with every move"; "**Randomness** 1.0" as a **slider** with "Predictable" … "Surprising"; "**Technical details**" closed, holding the rest | Name; "System prompt", "Turn message template", "Reminder when no tool is called" (all monospace); "Tool-call protocol", "Temperature", "Reasoning effort" selects and fields; the Explanation switch with a long note; five Turn budget fields; "What changed and why". **Decided (Q7c, §33.10)** **Done (#260).** |
| A4 | Tools pane | h2 "Tools" with "**8 of 9 on**" at the right; **preset buttons** (`.btn sm`, the active one `.on`): "Move only", "See the board", "See and test moves"; one row per Tool with a 1px line above: name (16px), description under it (14px muted), the switch **at the right**; "Play a move" says "**Always on**"; a changed Tool has a **3px `#ffb27d` mark at its left** | "Tools", "Start from a preset" **select**, two columns of switches **on the left** with long descriptions, "What the Model is told about these Tools" disclosure; "Play a move" is a disabled switch **Decided (§33.19):** three base-set buttons, the layers as their own switches, a line naming the preset **Done (#260); Final mix's 8px row padding and the mark outside the row fixed in #264.** |
| A5 | What you changed | h2, "Compared with 'Board and move testing'" (14px muted), one row per change with a line above, the warning box from two changes on, then a full-width "**Save AI setup**" button (orange), **disabled until something changed** | A small panel: "What you changed" (`text-sm` semibold), rows, a warning box; "Preview", "Save new version", "Cancel" at the bottom of the form **Decided (Q7c, §33.10):** Final mix, plus Change note, preview and Cancel in this pane **Done (#260).** |
| A6 | Change wording | "Added 'Leave a note'", "Edited the prompt", "No longer asks for an explanation", "Randomness is now 1.2" | "See the board: switched on", "Explanation: not asked → asked with sentence 1", "Tool-call protocol: native → text" **Done (#260).** |

## O. Pages Final mix does not draw

Models, Spending, the Experiments list and the new-Experiment form show "This page is not part of the
prototype". They follow T, S and B: the 1384px page width, no wrapping panel, 16px text, 10px-radius nav,
Final mix buttons, inputs and switches, display names, lower-case common words. Their tables are not
designed in Final mix; the nearest pattern is `.diff` (row padding 9px 12px 9px 0, a 1px `#ffffff26`
line above each row, muted header cells).

**Decided (research design §33.18):** Models becomes one card per Model (badge, display name, key–value rows);
Spending becomes a meter pane over two bar-row panes, "By experiment" and "By model". The Experiments list and the
new-Experiment form follow T, S and B as above. **Done (#262).**

## N. Names on screen

| # | Item | Final mix | The app now |
| --- | --- | --- | --- |
| N1 | Model names | "GPT-4.1 mini", "Llama 3.3", "GPT-OSS 120B"; short forms "GPT", "Llama", "GPT-OSS"; one letter for badges | Deployment names from the API: "gpt-4.1-mini", "Llama-3.3-70B-Instruct", "gpt-oss-120b" **Decided (Q5, §33.6): Final mix, from `LINEUP` via the API** **Done (#252).** |
| N2 | AI setup names | Phrases: "board and move testing", "move only"; capitalised at the start of a line | Code names: "native-bare-v1". **Decided (Q5, §33.6):** the name as typed; no new field; seeded names stay **Done (#252).** |
| N3 | Agent short name | "GPT, with tools" / "GPT, move only" (Compare) | "gpt-4.1-mini · native-bare-v2" **Decided (Q5, §33.6):** "short name, setup" where tight **Done (#252).** |

## Q. Questions for the grilling

1. S10, S11: the theme switch (story 73) and the queue control (story 40) are not in Final mix. Keep
   them in Final mix's style, or drop them? **Decided:** both stay as built (§33.1).
2. S3: drop the API status footer? **Decided:** it stays (§33.2).
3. T12: lower-case common words on screen, as Final mix does, while the docs and code keep the glossary capitals?
   **Decided:** yes, with Final mix's words and a `Term` tooltip for replaced terms (§33.3).
4. D10, H8: the solid slab colours (`#3f63e0`, `#f97316`) and badge colours are stronger than the Model
   tokens. What are they for gpt-oss (and a fourth Model), in both themes? **Decided:** §33.5.
5. N1, N2: where display names come from (a frontend table for Models, like Tool names; a new field or new
   seeded names for AI setups). **Decided:** §33.6.
6. G14: "Checking move 1 of 17" needs a progress count the API does not serve. **Decided:** §33.7.
7. G15, E2, A1, A3, A5: where the abilities Final mix leaves out go: Export bundle, Agents and setups, PGN,
   Evaluation set, best move, the Turn trace, the list and comparison of AI setups, Preview, Cancel, the
   Turn budget, the protocol, reasoning effort and the required Change note. **Decided:** §33.8 (drawer), §33.9 (Experiment), §33.10 (AI setups).
8. E6: two Agents in Final mix have no Ratings or win bar in the tile. Move them to the opened tile, or drop them? **Decided:** moved to the opened tile (§33.11).
9. P5, P6, P8: "Cost per game", only some setting rows, and a toast instead of a sentence for fewer than two. **Decided:** §33.12.
10. The light theme: Final mix has none. Derive it from product design §9 with the same components? **Decided:** §11.1's light theme with Final mix's new parts mapped onto it (§33.13).

## R. Added in the grilling

| # | What | Decided |
| --- | --- | --- |
| R1 | Build an AI setup from zero, not only with "New version from this": a form filled with starting values served by the API, a "This setup" pane, a required "Why this setup?" note; `based_on_id` optional on the API | Owner, 2026-12-13; research design §33.20 **Done (#261).** |

## Final check (#264, 2026-12-15)

Every row above is marked with the ticket that built it. The check compared every screen with Final mix at
1440×900 and 1366×700, in the running app (Compose with the fake Model) beside the prototype, by measuring both
pages' panels in the browser rather than by eye; the light theme was checked at 1366×700. Product design §11.31
has the result; in short:

- **Matched to the pixel:** the Experiment overview's tiles (448/448/448 and 682/214 wide, 546/281/245 high), the
  AI setup form's three panes (497 / 522 / 310), Compare's two panes (1.15 : 1), the scoreboard (104px, 190px
  middle), the Game viewer's dock (144px) and Agent panels (350px, centred), panel padding 22px everywhere.
- **Fixed here:** the AI setup form's Tool rows (12px padding and a 12px inset; Final mix's 8px and the mark outside
  the row), the subtitle's spacing (Final mix's 6px above and 16px below), the light theme's illegal try (Final mix's
  pink is 1.8:1 on a light panel at worst), and the last glossary capitals on screen (rows T12).
- **Recorded, not changed:** G1's larger board and P5's wrapping names (see those rows). Home and the Experiment
  overview scroll a little at 1366×700, as Final mix's do.

## Not compared

- Motion was compared from code (T7–T11, C8, D9), not by recording both.
- The light theme against Final mix, which has none. In the final check (#264) it was checked against §33.13 at
  1366×700 only (every screen, sideways overflow and contrast), not at 1440×900; its contrast is measured by
  `tokens.test.ts` independent of the window.
- Narrow windows beyond S12.
- Each opened tile in detail (E11 lists what Final mix shows; §33.15 decided them and #258 built them; the final
  check opened each at 1366×700 but did not measure them against Final mix).
- The two layout fixes of the final check (Tool rows, subtitle spacing) have no test: jsdom lays nothing out, and
  the browser tests do not measure these screens. They were measured in the browser.
