# Development journal

Raw material for the thesis. One dated entry per ticket or working session, newest first.
Capture **reasoning**: what we tried, what surprised us, what we decided and why, what is still open.
Link issues/PRs/ADRs instead of repeating them.

Entry template:

```markdown
## YYYY-MM-DD — <short title> (#issue, PR #)

**Built:** …
**Why this way:** …
**Surprises / problems:** …
**AI-assisted development notes:** which skills/agents were used, what worked, what needed correction, how many MUST
rules the standards review found broken.
**Open questions:** …
```

---

## 2026-12-27 — The final check of "How it works" (#309)

**Built:** nothing new. The finished page was checked as a whole, and five defects in contrast, speed and the size of a target were fixed.

**Why this way:** each ticket had looked at its own pictures and passed. A page is also what lies between them: what passes behind
a panel on the way from one piece to the next, and what a reader sees who does not know the words. Research design
§34.23 has the choices and how it was measured.

**Surprises / problems:**

- **Words that nobody missed.** "Esc closes" was black on black in several steps of the light theme, and seventeen tickets looked
  past it. The measurement gave 1.0:1.
- **Smooth to the eye, late by the clock.** The owner went through the page and found it smooth. The frame times showed late
  frames in exactly the 17 steps with a plate, up to 18%. The cause was one missing option of a canvas, and it could be tried in the
  deployed page before a line of code was changed.
- **A measurement can measure itself.** Without the limit of 60 frames per second, the plates seemed to cost 18 ms a frame, but
  that was a queue the measurement had filled. And in a window that another one covered, the browser drew one frame per second.
- **The check changed its place.** It began with a local build in Edge, and the owner moved it to the deployed app in
  Chrome. Both had the same commit.

- **A fix that was half a fix.** The first denser panel was enough for text straight on it, and its test said so. The review against the
  spec asked about the small names inside a message, which lies on glass of its own, and there it was 3.6:1. The test now covers both.
- **Smooth and still over the budget.** No frame is late any more, but a plate that is appearing takes 7 to 9 ms a frame where the
  design allows 6. Two goals in one line of a table can come apart.

**AI-assisted development notes:** `/implement` with `tdd`, the project's `kingsturn-ui` skill and three reviews. The standards review found one
MUST rule arguably broken (TEST-2: a test looks at the option a canvas is asked for, because jsdom draws nothing and no other test could see it;
kept). It also found the contrast formula written twice, now shared. The spec review found the half fix above and an old number in the design.

**Open questions:** a run with a real screen reader, the speed on a laptop with integrated graphics (#310), and the cost of a plate that is
appearing (#416).

---

## 2026-12-27 — A test that failed by a tenth of a pixel (#414)

**Built:** the browser test of the six labels accepts two labels that touch. Nothing on the page changed.

**Why this way:** at 1024 × 640 the Queen's and the Knight's labels are both at their full width and touch exactly. The camera at
rest drifts, so at some moments one begins 0.1 px before the other ends. Narrower labels could break their lines anew, for a
difference nobody can see: the words stand 8 px apart.

**Surprises / problems:** it passed on both pull requests and failed twice on `main`, where a red run also stops the deployment. A
limit that a moving picture meets exactly is a coin toss.

**AI-assisted development notes:** one constant, checked by hand against the standards; no MUST rule broken.

**Open questions:** none.

---

## 2026-12-27 — The opening sequence (#307)

**Built:** whoever enters "How it works" at its own address sees a film of eight and a half seconds: the title, six sleeping pieces
that light up one after another, and the flight down to the Pawn. Any key, click or tap ends it at once.

**Why this way:** the film is one more movement in the table of movements, from the view of all six to the first step, so most of
it is times and not code. Skipping it is what reduced motion already did: every movement goes to its end. Research design §34.21
has the choices.

**Surprises / problems:**

- **The first piece of the story was not in the picture.** The design's camera values were written without looking, and cut the Pawn
  off at the left. All 27 tests of the page were green at that moment; only the picture showed it.
- **A glow that flickers because a line is thin.** In the dark theme the light of a seam blooms when a pixel is bright enough.
  Far away a seam is one pixel high, so during the flight it passed that limit in one frame and missed it in the next. A
  contact sheet hides this. It was found by comparing neighbouring frames at 60 per second.
- **The first thing on screen was nothing.** On a stepped clock the title looked right. In real time the browser had not drawn it
  yet when the scene began to compile its shaders, and the window stayed empty for three seconds, the title's own fade
  included. Waiting for one drawn frame was not enough, because the graphics card was held up too. The title now comes in first and
  stands still while the scene is built, so nobody sees the pause.
- **"Once per page load" needs a page load in the tests.** The page keeps that fact in its module, so each test loads the app's
  modules anew instead of resetting a flag that only tests would know about.
- **A click must not skip on its press.** The buttons that appear would receive the second half of the same tap.

**AI-assisted development notes:** Claude Opus 5.6 built it test-first and looked at it on a stepped clock, in both themes and
three window sizes. A script counted flashes by the definition of WCAG 2.3.1. The
standards review found two MUST rules broken: a comment that said the wrong thing about the times (GEN-1), and no test for the glow
and the channels (TEST-1). The spec review found an address that played
the film by way of a redirect, and the bug review that the key that skipped it never repeated again. All are fixed.

**Open questions:** the glow flickers in the same way in the flight from the view of all six into a piece (#306), which this ticket
does not touch.
## 2026-12-27 — The lighter mode, and a picture that goes away (#308)

**Built:** the "How it works" page picks its quality by the name of the graphics adapter, switches to the lighter mode when full quality
is too slow, and has a pill with which the reader decides. A lost graphics context comes back with the same step, or the page goes
on in words after 3 s.

**Why this way:** the page is meant for a reader alone at a laptop, and most laptops have integrated graphics. A guess by name is
quick but can be wrong, so it is corrected by measuring, and the reader has the last word. Research design §34.22 has the choices.

**Surprises / problems:**

- **Half-size bloom lost every second row.** The light seams are one pixel high in the lighter mode, and glowed in blotches. Now only
  the blur is half size.
- **White on white.** The first solid panel of the light theme was pure white, and the white "Next" button on it was gone.
- **The message was gone before it could be read.** The switch builds the shaders anew. With each frame slowed by 35 ms that held the page
  up for about 2 s, most of the 2.6 s a short message stays. This one now stays 6 s.
- **One thing does not come back with a lost context:** the blurred room that lights the pieces, because it was drawn on the graphics
  card. Without it the Queen returned a little darker, which only a comparison with the picture before showed.
- **A test that could not fail.** Opening the page 17 times raised no warning about too many contexts, but it raised none with the
  clean-up removed either: the garbage collector was faster. The test now holds on to every context and asks whether it was given back.

**AI-assisted development notes:** Claude Opus 5.6 built it test-first. Two sessions worked on #307 and #308 at the same time in one
folder, and this one switched the branch under the other for three minutes. Nothing was lost, and this ticket moved to a worktree of its own.
The standards review found two MUST rules broken: a flag for the opening sequence that nothing set yet (GEN-6), and a browser test that
had to catch a dark picture within one second (TEST-5). The spec review found nothing missing. The bug review found that dragging the
window's edge counted as a slow machine. All are fixed.

**Open questions:** speed on a real laptop with integrated graphics is still not measured (design 20, number 18).

---

## 2026-12-27 — All six pieces in one picture (#306)

**Built:** from any step the reader pans out to all six pieces with the six channels between them. A press on a piece or its label
enters it, with the point at its gate; "Back to the tour", → and Esc return to the step the reader left.

**Why this way:** the tour shows one piece at a time and hides how the parts fit together. This picture is the harness of the thesis
at one glance: the model is one of six pieces. Research design §34.20 has the choices.

**Surprises / problems:**

- **The view is a third state, not a second switch.** "Look inside" was a yes or no. A second one beside it would have allowed
  "inside" and "all six" at once, so the tour now has one mode with three values, the ones the scene's interface already had.
- **One number for three things.** The free area, the strength of the light and the reach of the shadows all change on the way out.
  They hang on one number in the camera's framing, so they arrive together, also when the reader turns back half-way.
- **The end pieces had no shadows.** The shadow map covered ten units to each side, and the row is fifteen long each way.
- **A King who wakes in view.** The rule "awake at once unless the reader pressed Next" was written when he could not be seen
  before. Entered from here he stands in the picture asleep, and his light jumped.

**AI-assisted development notes:** Claude Opus 5.6 built it test-first and looked at the three movements frame by frame on a stepped
clock. A fresh agent compared the pictures with the reference: shapes, distances and channels line up, and the line spacing of the
labels was then set to the reference. The spec review found that the design contradicted itself about when the King is awake, and
one more way to make his light jump (all six opened before the game of step 6.0 is over); both are fixed. The standards review found
no MUST rule broken.

**Open questions:** at 1024 × 640 the labels of the Queen and the Knight stand 2 px apart; longer words there would need another
layout.

---

## 2026-12-27 — The King, who wakes when the game is over (#305)

**Built:** the last piece. The point crosses a green channel to the sleeping King, the moves to the end of the game appear in the
panel, and once "1-0, checkmate" stands there his seams light up from the foot. His three plates show the evaluation of every
position, what each move cost, and both accuracies. All 31 steps now have their picture.

**Why this way:** the claim of step 6.0 is an order in time: the Referee starts only after the last Move. The panel and the
picture each run on their own clock, so the time at which the game is over is worked out once, from the moves in the facts, and
both read it. Research design §34.19 has the choices.

**Surprises / problems:**

- **"Not built yet" had become dead code.** With the sixth piece every check for a missing shape could never be true again.
  The types now say that all six are there, and the checks went away in eight files.
- **Two colours were a number between 0 and 1.** The green of the Referee did not fit into it. The colour of the step is now a
  share of each of the three, so it goes from any mixture to any colour without a jump.
- **A piece without an exit still needs a top.** The point's way through a piece ends above its exit. The King has none, and a
  way that ended at height 0 would have bent the curve under his last gap.
- **15% of a light is not 15% of a grey.** The sleeping seams measure about 175 of 255 on the screen, against 233 on the Rook. They
  read as asleep because they do not glow.
- **A browser test used the missing King as empty sky.** It compared the Queen with step 6.0, where nothing stood. It now
  compares her with the sky beside her.

**AI-assisted development notes:** Claude Opus 5.6 built it test-first and looked at both movements frame by frame on a stepped
clock. A fresh agent compared 24 pictures with the reference and found shapes, plates and words the same. The bug review found one
fault: "Look inside" during the first seconds of step 6.0 showed the whole game in the panel while the King slept on. The spec
review noticed that design 6.7 still said "when the last move has appeared"; it now names the result. The standards review found
no MUST rule broken in the code.

**Open questions:** if the reader presses Next to 6.0 before the picture has loaded, the King is awake from the start while the
panel still builds up, because the first view of a picture is always shown at once. The cross is nearly as dark as the sky in the
dark theme, as in the reference picture.

---

## 2026-12-27 — The Rook, and a rim that was missing (#304)

**Built:** the submitted move goes up through the Knight, whose seams light up in orange, and through a channel to the Rook.
His four plates show the check, a refused try, the knight that slides from f3 to e5, and the record of the turn.

**Why this way:** most of it was data: a shape, a channel, four stations. What was new is the way out of the pair, where three
pieces stand in the picture at once, and a plate on which something moves. The sliding knight is a pure function from the
plate's clock to the pieces on the board, so its test needs no canvas. Research design §34.18 has the choices.

**Surprises / problems:**

- **The top of a piece was the end of its outline.** For four pieces the last point of the profile was also the highest. The
  Rook's outline goes over the rim and down to the floor between the battlements, so his rim was cut off and the battlements
  floated in the air. All tests were green, and Claude had called the pictures a close match; the fresh agent that compared
  them with the reference saw it at once.
- **A name can be too long.** "The rules and the record" is twice as long as "The tools", and in the smallest window it lay
  black on a black foot. It showed only in the light theme at 1024 × 640.
- **Browser tests need the whole stack.** Run against the development server without an API, they fail on the logged 502s and
  not on the picture.
- **An older test clicked too early.** On CI a click beside the open card fell on the sky, because the picture had not moved over yet,
  and closed the card. Slowed frames reproduced it. The test now waits until the pointer is on the Queen.

**AI-assisted development notes:** Claude Opus 5.6 built it test-first and looked at both movements frame by frame on a stepped
clock. The limit was changed to 5 in the browser only, which drew five circles and "1 of 5". The bug review found that
the long name still reached the foot in a tall window. The standards review found one MUST rule broken, GEN-1, twice: two
older comments said that a profile ends at its top, and that the old piece goes when the point has arrived. The spec review
found one text 2 px off its place in the drawing.

**Open questions:** none.

---

## 2026-12-27 — The round trip between the Queen and the Knight (#303)

**Built:** steps 4.4 to 4.7. The Queen and the Knight stand side by side, the point goes back and forth between them through
two channels, and the seams of the piece it passes light up one after another: the first in the colour of the text that came
in, the others in the colour of the text that goes out.

**Why this way:** "the piece of the step" was one idea in the scene and turned out to be three: the piece the step belongs
to, the pieces that are drawn, and the piece the point is at. In 4.4 they are the Knight, both, and the Queen. Once each had
its own field, the point's way needed no special case. Research design §34.17 has the choices about light and colour.

**Surprises / problems:**

- **Three flares in a quarter of a second.** The design fixes the pace of the point and the length of a flare, and together
  they let the flares overlap. A fast rise and a slow fall make the order visible.
- **A blue flare on a blue seam.** In the light theme nothing glows and the seams are blue at rest, so the first flare was
  invisible. There it is the thickness that changes.
- **Only a picture shows a covered label.** At 1024 × 640 every test passed while the transport hid the names under the feet.
  A browser test now compares the boxes.
- **CI ran out of time, not out of luck.** The new browser tests all fell into the second of the three parts, which passed its
  limit of 20 minutes while the third took 6. There are six parts now, chosen by the measured times, and the
  rules of `main` name them.

**AI-assisted development notes:** Claude Opus 5.6 built it test-first. The movement was checked on a faked clock, frame by
frame at exact times, which showed more than a recording. A fresh agent compared the pictures with the reference; its remarks
on the strength of the orange flare and on two labels that were not level were taken over. The bug
review found that the seams still flared when Previous had already cancelled the way of the point. The standards review found
one MUST rule broken, GEN-1: three older comments still spoke of one piece and its label. The spec review found that the point
changes colour a little before its trail is gone, which the design notes had denied.

**Open questions:** none.

---

## 2026-12-27 — The Knight, and a point that flew out of the window (#302)

**Built:** the model's answer travels through an orange channel to the Knight. His three plates show the request being read,
matched to a tool, and answered from the rules of chess and this game, where the point turns blue. Steps 4.4 to 4.7 show the
empty space until the round trip (#303).

**Why this way:** his head is the first part that is neither turned nor a ball, so the parts that are not turned got a module
of their own, and the arithmetic of the lathe another. Research design §34.16 has the choices.

**Surprises / problems:**

- **A rule that held twice was about height, not about the way.** The camera's times of #301 worked because each next piece was
  taller. The Knight is lower than the Queen, so the camera came down while the point was still going up. The test written
  for #301, "the point stays in sight", failed on the new crossing before anything was drawn. It is the best argument so
  far for testing what the reader sees and not the numbers behind it.
- **A glow over text.** The Knight's lowest cut is close to the floor, so his first plate nearly touches his gate, and the
  gate's light fell on the last line of the plate. The screenshot looked right at first; a second look with fresh eyes found it.
- **"Not built" was a property of a piece, and became one of a step.** Until now an empty picture meant a piece without a shape.

**AI-assisted development notes:** Claude Opus 5.6 built it test-first. A fresh agent compared the screenshots with the
reference pictures and found the glow. The standards review found one MUST rule broken, GEN-1, twice: two older comments still
said that only a piece that is not built leaves the space empty. The spec review found two sentences in the new design notes
that claimed more than the design says.

**Open questions:** none.

---

## 2026-12-27 — The Bishop's long texts in monospace (#405)

**Built:** the real texts on the plates "Instructions" and "How to ask for a tool" are monospace, like every other real text.
The three browser test jobs are now required checks on `main`.

**Why this way:** the design contradicted its own drawing. #301 followed the drawing and asked; the owner chose the rule
(research design §34.15).

**Surprises / problems:** the workflow guide listed the browser tests as required, but the ruleset on GitHub never had them,
so a PR could have been merged with them red. A setting that lives outside the repository can drift from its description
unnoticed.

**AI-assisted development notes:** the change is judged by eye, in both themes and at 1024×640: no test draws a plate.
The standards review found one MUST rule broken, GEN-1: the file's opening comment still said that every size is the drawing's.

**Open questions:** none.

---

## 2026-12-27 — The Bishop, and the first crossings (#301)

**Built:** the point travels from the Pawn to the Bishop and on to the Queen through two blue channels. The old piece closes,
the next one appears and the camera flies along. Inside the Bishop four plates show how one prompt is put together.

**Why this way:** the point and the tube follow the same curve, and the point's way through a channel is one more leg of the
way it already had. Research design §34.15 has the choices.

**Surprises / problems:**

- **The times nobody had tried left the screen empty for a second.** Each time was reasonable alone: the piece closes, the
  camera waits for the point. Together, the piece sank out of a picture that stood still. A strip of 22 frames showed it at
  once; no test did, because no test asked whether the reader can see the point. One does now.
- **The first crossing stood still for 847 ms.** The pieces were drawn ahead while the scene loads, as the plates are, but
  three.js left them out: the camera was not placed yet, and they stood outside its view. The second run in the same browser
  hid it, because the shaders were there by then. Only a fresh browser for each measurement shows what the reader gets.
- **Lights belong to the scene, not to a piece.** Every piece brought its own, and their number is part of every shader.
- **The browser tests had used up their 20 minutes in CI.** The Pawn's last run took 19:56, and nobody saw how close that was.
  They now run in three parts at the same time, each with its own stack. A cancelled job is easy to miss: `gh pr checks`
  still ended without an error.

**AI-assisted development notes:** Claude Opus 5.6 built it test-first. The standards review found one MUST rule
broken, GEN-1, twice: two older comments had become untrue, because they spoke of the only piece or the only kind of thing
there was. The two bugs came from one question, what a reader does in the middle of a crossing: Previous made a label flash,
and the map left the point at the wrong piece. The spec review found the second one by following the code by hand, after the
tests of the crossing had passed.

**Open questions:** none.

---

## 2026-12-26 — The Pawn, and the first plates (#300)

**Built:** the picture begins at step 1.0. The Pawn stands there with the point at its gate, opens, and shows the board, the
FEN and the turn message on three plates whose parts appear in order.

**Why this way:** a plate is a list of parts with their times, so the fourteen plates still to come are lists too. The point's
way and the stations were written for the Queen and now read the piece's shape. Research design §34.14 has the choices.

**Surprises / problems:**

- **The reference drawing had facts typed into its words.** The five fields of the FEN stood beside their meanings. They are
  now cut out of the example's own FEN, so a new example cannot leave old ones on the plate.
- **The exit ring was orange on every piece.** With only the Queen built, nobody could see that this was her colour and not
  a rule.
- **The first plate stopped the camera for 50 ms.** The first two explanations were wrong (the shader, then the canvas in
  graphics memory); only measuring each fix alone showed it. Drawing the plates once while the scene loads halves it.

**AI-assisted development notes:** Claude Opus 5.6 built it test-first, in a worktree, because another session worked on #401
in the main folder. The standards review found four MUST rules broken, all fixed: GEN-6 (a return value nobody used), GEN-1
(a comment that was no longer true), GEN-8 (numbers of the drawing without a name) and GEN-2 (a test clicked the Pawn "on the Queen"). It also found that the app already had a reader of FENs and the signs of the
pieces, which the plates had written a second time. Two reviews saw that the plates drawn ahead were thrown away once the
fonts arrived, and that the test for "no en passant" could never fail.

**Open questions:** none.

---

## 2026-12-26 — A FEN that ran out of its box (#401)

**Built:** a long text without spaces breaks inside its box on "How it works", in the panel and in the cards.

**Why this way:** design 6.1 asks for wrapped text, and a FEN has no space to wrap at. Breaking anywhere keeps all of it in
sight; a scroll bar inside a block would hide the end of the very text the step is about.

**Surprises / problems:** it was seen at step 3.0 only, and a browser test that walks all 31 steps found it in seven. jsdom
lays nothing out, so no earlier test could see it, and the pictures were looked at for the scene beside the panel.

**AI-assisted development notes:** Claude Opus 5.6 built it test-first. The standards review found no
MUST rule broken. The spec review found that the test could not see a table that scrolls by itself.

**Open questions:** none.

---

## 2026-12-26 — Every card by keyboard (#399)

**Built:** the heading "The point carries" opens the card about the point, and that card leads to the one about a channel.

**Why this way:** #299 left these two cards to the mouse and wrote that down as an open question. The owner's answer was that
a rule which is broken is not a question: the change is made to follow it. The words already on screen were enough, so no
new ones were needed.

**Surprises / problems:** the text-only layout had no way to these cards at all, with or without a mouse. Nobody had noticed,
because #299 looked only at the picture.

**AI-assisted development notes:** Claude Opus 5.6 built it test-first. The standards review found no
MUST rule broken. The spec review found that only the text-only layout was tested.

**Open questions:** none.

---

## 2026-12-26 — The point, and a scene the reader can touch (#299)

**Built:** the point of light travels through the Queen from gate to crown and changes from blue to orange. The reader can
click a part for its card, see its name under the pointer, turn the piece and come closer.

**Why this way:** where the point is follows from the scene's clock alone, like everything else in the scene, so its way is
tested as plain numbers and only the drawing needs a browser. Research design §34.13 has the choices.

**Surprises / problems:**

- **Reset did nothing on step 1.0.** The page asks the scene for a view only when the view changes, and there it does not.
  That was invisible until the camera could be turned.
- **The prototype's distance to the gate was wrong here.** The Bishop now stands a little in front of the Queen, so her gate
  turned towards the reader and the point lay over it. Only the picture showed it.
- **Reduced motion makes pictures comparable.** Dust, grain and drift stand still, so a browser test can say from the
  brightness of 64 tiles that the framing after a drag and Next is the framing before.

**AI-assisted development notes:** Claude Opus 5.6 built it test-first. The standards review found two MUST rules broken:
TEST-1 (clicks, drags and picking had only browser tests; fixed) and R-14 (the open question below). The bug review found
that a click on the picture took the keyboard focus away, and the spec review a test that compared single pixels.

**Open questions:** the cards about the channel and the point cannot be opened by keyboard, although design 4.1 says every
card can. The owner decides.

---

## 2026-12-26 — The Queen opens (#298)

**Built:** from step 3.1 the Queen's slices stand apart and the model's work shows in her gaps: 83 blue chips, the weights
station, and the answer written chip by chip together with the panel. "Look inside" shows all three at once.

**Why this way:** the prototype was accepted, so its look was copied and only what could not be read, or contradicted the
design, was changed. Research design §34.12 has the choices. What a view shows and when things move are two tables, so the
next pieces add rows and no new cases.

**Surprises / problems:**

- **"Look inside" at a piece that is not built yet cut the camera instead of flying it.** The camera asked only whether it
  looked at the same point. For a piece without gaps that is true, although it looks from elsewhere.
- **Software WebGL draws a movement about ten times slower than a graphics card.** The clock moves at most 0.1 s per frame,
  so eight movements in one browser test ran out of its two minutes. The tests now use the smallest window and are split.
- **"Readable at the smallest window" found what the pictures at 1440 × 900 hid:** the plates' notes were 8 to 9 px high.

**AI-assisted development notes:** Claude Opus 5.6 built it test-first. The standards review found three MUST rules broken
(TS-6, GEN-8, TEST-1: the pace of the weights had no test). The spec review found a stale line in the design.

**Open questions:** in the smallest window the panel hides most of what the point carries behind its scroll bar, so there the
chips of step 3.3 are mostly written out of sight.

---

## 2026-12-26 — What the codebase review left on the screens (#381)

**Built:** the eleven points that #322 could not fix without changing a screen: words for loading, missing and failed data,
one sentence for a lost connection, `LoadError` in seven more places, grouped counts, and three accessibility fixes.

**Why this way:** the choices and what was rejected are in research design §37. The main one: when a later read fails, the
last answer stays, and an error shows only when there never was one.

**Surprises / problems:** the Cost tile lost its number for a reason that is easy to miss. Whether the Experiment is
live is part of the query's key, so its last read is a new query with no data of its own, and "keep the previous data" ends
the moment that read fails. The new key now starts from the old one's data. The Experiment's Games list and results have the
same shape and were left alone, as the ticket names only the Cost tile.

**AI-assisted development notes:** Claude Opus 5.6 built it test-first. The standards review found one MUST
rule broken (ERR-2): the hint under the form asked for two complete agents while the estimate needed every row complete. The
bug review found that Compare still lost its results when a game ended while it was open.

**Open questions:** `LoadError` advises checking the API even when the API answered "there is no such game".
## 2026-12-26 — KingsTurn writes the last text a library wrote for it (#390)

**Built:** when a Model's arguments don't fit a Tool, KingsTurn says so in its own sentence. The MCP SDK is at 2.4.1, and
Dependabot may update it again.

**Why this way:** the owner left the choice to Claude. The thesis cites no Experiment yet, so this is the cheapest moment
to change the text, and afterwards no library can. The reasons and what was rejected are in research design §38.

**Surprises / problems:**

- **Staying on 2.3 would not have kept the text fixed.** Pydantic writes most of it, and its version number is in the link.
- **A crash inside a Tool counted against the Model.** The server reports a crash and a wrong argument in the same way, so
  both became a Malformed tool call. A crash now aborts the Game, as any other fault of KingsTurn does.

**AI-assisted development notes:** Claude Opus 5.6 built it test-first; the new tests pass under both SDK versions. The
standards review found no MUST rule broken. The bug review found a test elsewhere that still expected Pydantic's words, and the
spec review a version rule of the `text` protocol that the change had not answered.

**Open questions:** whether the deployed database holds Games with the old text. `experiments.md` has the query.

---

## 2026-12-26 — The UI skill for all frontend work, and less noise in each session (#388)

**Built:** three decisions of the owner after the audit of the second machine. Frontend work starts with the `kingsturn-ui`
skill. The warning about edits by inline script is gone. The account's plugins vercel, csharp-lsp and jdtls-lsp are off.

**Why this way:** half of the 14 audited sessions changed the frontend without the skill, so its description alone doesn't load it.
The reasons and what was rejected are in research design §35.

**Surprises / problems:** a warning that fires 59 times and stops nobody is only noise, although each one was right.

**AI-assisted development notes:** Claude Opus 5.6 made the change. It has no code of ours, only a hook that was removed.

**Open questions:** the skill rule is a sentence, and a sentence can be ignored. The next frontend tickets will show it.
## 2026-12-26 — A library update that would have changed what Models read (PR #387)

**Built:** the weekly Python updates (FastAPI, Hypothesis, mypy, Ruff) without the fifth: the MCP SDK stays at 2.3.

**Why this way:** when a Model calls a Tool with arguments that don't fit, the SDK writes the reason, and the Model reads it. Version
2.4 no longer shows what the Model sent. Games before and after would not be played under the same conditions, so the owner
decides when to upgrade (#390).

**Surprises / problems:** no test noticed. CI had stopped at three type errors, before the tests, and those would have passed as
well. Printing everything the server tells a Model, under both versions, showed it. A test now holds the text.

**AI-assisted development notes:** Claude Opus 5.6. The release notes said "compact JSON and cleaner schemas"; neither reached a
Model, and what did was a side effect of another change.

**Open questions:** Pydantic writes part of the same text, and only the version in its link is left out of the test.

---

## 2026-12-24 — The Experiments screens read against the standards (#336)

**Built:** 63 files, 6,288 lines, the largest feature. The form for a new Experiment was one component of 246 lines; what it
accepts is a pure module now (`experimentDraft.ts`), and so are the pages of the Games list (`gamePages.ts`). The results of
an Experiment were read by three hooks with three copies of the query; they share one.

**Why this way:** the form's limits (a Spending cap of $1,000, 50 Game pairs, 200 characters for a name) were written by hand
with a comment naming the backend's constant. They come from the generated schema now, so the form cannot promise what the
API refuses.

**Surprises / problems:**

- **Recharts gives its marks an untyped payload,** and a hand-written type had been put on it. The dots are now looked up by
  their index in our own list, which the compiler can check.
- **My own review reported a problem that is none:** two equal React keys when an Agent plays itself. The spec review
  showed that the name then carries "(White)" or "(Black)". Two reviews that disagree are worth the second look.

**How it was checked:** every screen photographed in both themes and three window sizes: 102 pictures, all the same as on
`main`.

**AI-assisted development notes:** Claude Sonnet 5.6 read and fixed the area, Opus 5.6 reviewed it. The standards review
found no MUST rule broken in the new lines.

---

## 2026-12-24 — The AI setups screens read against the standards (#334)

**Built:** 19 files, 3,087 lines. The form for a new setup was one component of 200 lines in a file of 477. Its state and
saving are a hook now (`useHarnessVersionForm.ts`), and each pane is a component of its own. Its tests, 892 lines, are four
files named after what they test.

**Why this way:** the choices of the two selects and the list of Turn budget limits were typed by hand beside a contract that
already has them. They are read from the generated schema now, so a new reasoning effort in the API appears in the form
without anyone remembering it.

**How it was checked:** the same 48 tests of the form before and after, and every screen photographed in both themes and three window
sizes, compared with `main`: the same.

**AI-assisted development notes:** Claude Sonnet 5.6 read and fixed the area, Opus 5.6 reviewed it. In the existing code four
MUST rules were broken: GEN-2 (names), GEN-6 (an unused export), GEN-8 (a number) and API-1 (two lists typed by hand).

**Open questions:** the `kingsturn-ui` skill asks for `aria-errormessage` at a refused field, and this form uses
`aria-describedby`. Both are read out; one of the two should win.
## 2026-12-24 — An error nobody expected can be found by its request ID (#349)

**Built:** the answer 500 carries `X-Request-ID`, and the log line of the error has the same ID and the traceback.

**Why this way:** Starlette runs the handler for `Exception` outside every middleware of the app, so by then the request ID
was gone, and the CORS headers never came. The answer is given by a middleware of its own now
(`InternalErrorMiddleware`), inside the other two. It still raises the error on, so the server and the tests see it.

**Surprises / problems:** the module that promises "every line of a request carries its ID" was right for every request but
the ones where the ID matters most. No test asked (found in the review of #327).

**AI-assisted development notes:** found by a Claude Sonnet 5.6 subagent, fixed test first by Opus 5.6. The standards
review found no MUST rule broken; two docstrings had become untrue.

---

## 2026-12-24 — The frontend's shell and shared code read against the standards (#332)

**Built:** 80 files, 6,028 lines: the app frame, the theme, the design tokens, the shared components and helpers, and what
the tests share. Few problems. The three theme choices are one list now (they were three), test fixtures use the helper
that exists instead of their own checks, and code for server rendering, which this app does not have, is gone.

**Surprises / problems:**

- **Two comments in the stylesheet had the themes the wrong way round:** what they said about the primary button was true of
  the secondary one. The colours were right.
- **Eight copies are not this area's to remove.** The same test setup of the query client stands in 32 files, and three
  small calculations exist in two features each. They get a step of their own once every frontend area is read, because the
  files belong to several areas.

**How it was checked:** every screen photographed in both themes and three window sizes, 102 pictures, compared pixel by
pixel with `main`: the same, apart from the few pixels of drawing noise that two runs of `main` show too.

**AI-assisted development notes:** Claude Sonnet 5.6 read and fixed the area, Opus 5.6 reviewed it. The standards review
found no MUST rule broken.

**Open questions:** the frontend keeps its own list of the Tools for their order and number. The API serves the real one,
and nothing compares the two.

---

## 2026-12-24 — A Model's unusable JSON costs a strike, not the Game (#350)

**Built:** one function reads the JSON a Model writes, under both Tool-call protocols (`domain/model_json.py`). Whatever is
wrong with it is a Malformed tool call: counted, told to the Model, and it may try again.

**Why this way:** three kinds of arguments aborted the Game as KingsTurn's own `internal_error`, although the mistake is the
Model's. An aborted Game has no result, so a Model could have escaped a lost Game by writing nonsense, and the Leaderboard
would not have shown it.

**Surprises / problems: it was easier to hit than the ticket said.** The ticket named integers of 5,000 digits and 100,000
brackets. Trying smaller numbers showed that 100 nested levels are enough, because the MCP library fails on the call. And
half an emoji (`"\ud83d"`), which a Model cut off in the middle of a Note can well write, was read and then could not be
sent or stored. The first version of the fix drew its own line at 64 levels; the spec review showed that 64 to 98 had
worked before and got another text now. The limit is where the library fails, and a test holds both sides of it. CI found the next one:
Python on Linux reads 100,000 brackets that Python on Windows gives up on, so the text a Model got depended on the machine.

**AI-assisted development notes:** found by two Claude Sonnet 5.6 subagents in different areas, fixed test first by Opus 5.6.
The standards review found no MUST rule broken.

**Open questions:** whether a real Game was ever aborted this way was not checked. A search for `RecursionError`,
`UnicodeEncodeError` or `ExceptionGroup` in the messages of the stored `internal_error` events would show it.

---

## 2026-12-24 — Storage, the Provider adapter and the example Turn read against the standards (#328)

**Built:** the fourth area of the codebase review (#322): 32 files, 4,573 lines, and the 17 migrations read but not touched.
The Foundry adapter is two modules now: `foundry.py` sends and retries, `foundry_wire.py` knows the request body and what
each answer means. The "How it works" facts are split the same way, the Turn in `generate.py` and the Referee's part in
`referee_facts.py`. In the storage adapter, "the next queued Game" and "the oldest Evaluation set" are each one query that
their callers share.

**Why this way:** the next queued Game was written twice, once for the worker that claims it and once for the Spending caps
that check it. If the two orders had ever differed, the caps would have checked another Game than the one played.

**Surprises / problems:**

- **Two facts were recorded and never read.** The Provider's failure carried `retries` and `quota_exhausted`, and only tests
  looked at them. A failed Game could not tell from the log whether the quota was used up. They are in the log now, in one
  new line when a model call is given up.
- **A tool call's name has room for 200 characters** (#354). A longer one, written by a Model under the `native` protocol,
  would lose the whole Turn. Found by reading, never seen in a Game.

**How it was checked:** the subagent compared old and new code side by side: 222 answers of a scripted Provider, 4,802 runs
of the model-access check with a fake client, the seeded rows and the example Turn. All identical.

**AI-assisted development notes:** Claude Sonnet 5.6 read and fixed the area, Opus 5.6 reviewed it. The standards review
found one MUST rule on the edge (ARCH-8): the recorded Referee lines are read without a schema. They are part of the package
and compared with the Game, which the docstring now says.

---

## 2026-12-24 — The Game screens read against the standards (#335)

**Built:** 39 files of the Game viewer and the live board. The viewer was one component of 268 lines with eight pieces of
state; it is a page now that puts together a scoreboard, two `SidePanel`s, a `PlaybackDock` and `GameDetails`, and the
Referee's choices live in one hook (`useRefereeView`).

**Why this way:** the split follows what changes together. The dock owns whether the strip or the verdict is shown, the
details own what is open in the drawer, and the page keeps only what both sides need: the Turn in focus and who is thinking.

**Surprises / problems:**

- **Two lists of the marked move classes** were written by hand in two components, and a third stood in the results. The list
  is now the classes that have a symbol, so a new class cannot be missing from one of them.
- **A test's name said the opposite of its body:** "says how far behind the real game the viewer is" checked for "Live".
- **The largest test file held three subjects.** It is split by them, and the six copies of its preload are one helper.

**How it was checked:** 102 pictures of every screen in both themes and three window sizes, all the same as on `main`.

**AI-assisted development notes:** Claude Sonnet 5.6 read and fixed the area, Opus 5.6 reviewed it. The standards review
found one MUST rule broken in the new lines (GEN-2, two names that said the wrong thing).

---

## 2026-12-24 — Compare, Home, Models, Queue, Spending and the browser tests read against the standards (#333)

**Built:** 39 files, 4,402 lines. Compare's limits ("2 to 4") are written once and its texts are made from them, a few names
say what they mean ("stop requested" instead of "stopping", which was also true once the queue had stopped), and the
browser tests share the steps they repeated.

**Why this way:** two browser tests decoded a screenshot in the same way and then counted something else, so the decoding is
one function and the counting stays with each test.

**How it was checked:** every screen photographed in both themes and three window sizes, 102 pictures, compared pixel by
pixel with `main`: the same, apart from the few pixels of drawing noise that two runs of `main` show too. The browser tests ran in CI.

**AI-assisted development notes:** Claude Sonnet 5.6 read and fixed the area, Opus 5.6 reviewed it. The standards review
found no MUST rule broken.

---

## 2026-12-24 — The tests of Games, storage and the worker read against the standards (#330)

**Built:** 24 test files, 5,266 lines. `test_game_worker.py` had 1,166 lines about two things, so what the stale-Game sweep
stores has two files of its own. The contract tests called the storage adapters through an untyped stand-in; mypy checks
every call now. Four partial fakes of the configuration are one.

**Surprises / problems:**

- **Ten tests could pass for the wrong reason.** "A failing Game does not stop the worker" was satisfied by the line that
  said the Game had started. "Searches with the settings it is given" gave none. "Turns come back in ply order" stored them
  in ply order.
- **A better-looking test was weaker.** The test of a worker that loses its lock counted sweeps by replacing a method. Its
  new form looked at the result, and then a worker that sweeps while another one plays would have passed. The spec review
  tried it. The test now also looks at the moment in between.

**AI-assisted development notes:** Claude Sonnet 5.6 read and fixed the area, Opus 5.6 reviewed it. The standards review
found no MUST rule broken.

**Open questions:** two workers claiming at the same time are tested without forcing the overlap, so that test could pass
without `SKIP LOCKED`.

---

## 2026-12-24 — The tests of the Turn, the Tools and the Model client read against the standards (#331)

**Built:** 16 files, the last backend area of the codebase review (#322). Three builders of an Agent, each a little
different, are one (`tool_turns.make_agent`), and the longest test file is split by its subjects.

**Why this way:** a builder that exists three times drifts: two of the three had different reminder texts, and nobody had
chosen that.

**Surprises / problems: a test can pass because it looks at nothing.**

- The dependency rule skipped a directory that was empty or renamed, so moving `domain/` would have switched the rule off
  without a word. An empty directory fails now.
- `from kingsturn.adapters.persistence import repositories` passed the rule that the HTTP adapter imports no repositories,
  because only the package was looked at and not the name taken from it.
- The fake Model's own test sent the same request twice, so it could not have noticed a wrong order.

**AI-assisted development notes:** Claude Sonnet 5.6 read and fixed the area, Opus 5.6 reviewed it. The stricter tests were
checked by breaking the code they watch. The standards review found no MUST rule broken in the new lines.

---

## 2026-12-23 — The setup script reaches the sign-ins (#344)

**Built:** `bootstrap-dev.ps1` no longer stops on a machine that is not signed in to GitHub, Azure or azd, which is every
new machine. It also stops at the first step that fails and names it, instead of ending with "Done".

**Why this way:** with `$ErrorActionPreference = 'Stop'`, Windows PowerShell 5.1 turns a program's error text into a
terminating error as soon as that text is redirected, also to `$null`. `gh auth status 2>$null` writes error text exactly
when nobody is signed in. One helper, `Test-Command`, now asks these questions with that behaviour switched off.

**Surprises / problems:** nobody had noticed, because on a machine that is already set up the script works.

**AI-assisted development notes:** found by Claude Sonnet 5.6 while reading the script for the codebase review (#322),
fixed by Opus 5.6. The helpers were run in PowerShell 5.1 with programs that succeed, fail, only warn or
are missing; the reviewer found the last case, which first looked like a success. The whole script was not run, since it
installs programs. TEST-1 is not met: PowerShell has no test home here.

**Open questions:** none.

---

## 2026-12-24 — The "How it works" page in words read against the standards (#338)

**Built:** 22 files, 4,800 lines: the page, its panel, its cards and every word on it. The page had five effects in one
component; three hooks hold them now, one each for the address, the card's focus and the keys. The largest test file of the
frontend (1,597 lines) is split by what it tests.

**Why this way:** three files stay long and say why at their top. `Carried` and `Technical` are one `switch` over every step
and every card, which lets the compiler name a missing one, and the words stay in one file so that a Serbian version can stand
beside it.

**Surprises / problems:** the facts of the example Turn are cast to a type, and a test read them with a schema so that the
cast is true. Nothing compared the schema with the type. The compiler does now, and it noticed when I took a field away.

**How it was checked:** a script compared every assertion of the old test file with the new ones; 102 pictures of the screens
in both themes. None of this area's pictures changed.

**AI-assisted development notes:** Claude Sonnet 5.6 read and fixed the area, Opus 5.6 reviewed it. The standards review
found no MUST rule broken in the new lines.

**Open questions:** the page's own "Reduced motion" switch does not reach every animation; that is a ticket of its own.

---

## 2026-12-23 — The tests of the HTTP API read against the standards (#329)

**Built:** 31 test files, 4,902 lines. The helpers that had copies (a Game's request body, a draft made from a version,
"stop the queue", "wait until it is evaluated") are in `app_client.py` once, tests that checked two things are two tests,
and the Games under other Harness settings have a file of their own.

**Surprises / problems: six tests could pass while the thing they name was broken.**

- "The health check does not touch the database" passed also when it did, because the failed connection was caught. It
  counts the attempts now.
- "Resume lets the worker claim again" looked only at a flag. It now has the worker play a pair.
- "The latest Game comes from any Experiment" had its latest Game in the first one.
- The expected Accuracy was the mean that the test computed itself. It is a number now, worked by hand from the formula in
  `experiments.md`.
- Two waits took any answer for an answer: a 404 body has a `status` field too, and looked like a finished Game.

**Why this way:** each reworked test was seen failing once, with the code broken on purpose.

**AI-assisted development notes:** Claude Sonnet 5.6 read and fixed the area, Opus 5.6 reviewed it. The standards review
found no MUST rule broken. The spec review found five places where splitting a test had weakened it, and all five are
strict again.

**Open questions:** the worker's times come from the real clock, so two tests still depend on it (TEST-5). A clock for the
worker needs a change in `composition.py`.

---

## 2026-12-24 — What cannot be stored is refused at the door (#348)

**Built:** requests that were answered with "Something went wrong on the server" are now refused with the name of the field:
a NUL character in a prompt or a name, and a Turn budget limit of three billion. A template that pads a placeholder is
refused as well.

**Why this way:** a Model's text is stored with its NUL characters replaced and flagged (ADR-0017), because a Turn must not be
lost over one. A researcher's prompt is refused instead: it has to be stored exactly as it was written, or the thesis would
quote a prompt that no Model received.

**Surprises / problems:** `str.format` does what it is told. `{move_number:>2000000}` is a valid placeholder, and the preview
rendered it. The same template in a Game would have been sent, and paid for, with every model call. My first check looked for
a width of four digits; the review went around it with `{fen:{move_number}{move_number}}`, which is small in the preview and
endless later in the Game. No format at all is the rule that cannot be gone around.

**AI-assisted development notes:** the 500s were found by a Claude Sonnet 5.6 subagent that tried odd requests against the
API (#327); fixed test first by Opus 5.6. The standards review found no MUST rule broken.

---

## 2026-12-23 — The scripts, hooks and the notebook read against the standards (#340)

**Built:** the first area of the codebase review (#322): 28 files, 1,653 lines, each read in full. A check that did not run
no longer looks like one that passed: `check_text_hygiene.py` refuses a named path that is not a file, the two staleness
checks stop when the generator or `git diff` fails, and `check.sh --fast` says that the test suites did not run. The
scripts for the issue graph have types for what GitHub returns, and target Python 3.13 like the backend.

**Why this way:** most of it is ERR-1, no error swallowed silently, applied to scripts. A script is read by its last line and
its exit code, so both have to be true.

**Surprises / problems:**

- **The notebook dropped a move class it did not know,** without a word, and the shares of the others grew. No bundle has
  such a class today. The notebook now stops and says where to add it, and a test compares its classes with the app's.
- **The setup script would stop on a new machine before the first sign-in,** because of how Windows PowerShell 5.1 treats
  stderr. That is a bug, so it is fixed on its own (#344).

**AI-assisted development notes:** Claude Sonnet 5.6 read and fixed the area, Opus 5.6 reviewed it. The standards review
found MUST rules broken that the author had missed: ERR-1 in the notebook and in a hook, GEN-2 in the graph script.

**Open questions:** shell scripts have no tests. The fixes in them were checked by hand with a failing `npm`.
## 2026-12-23 — More of the frontend's standards are checked by a tool (#324)

**Built:** ESLint now refuses a type assertion, an exported function without a return type and a block more than three
levels deep, and knip refuses an unused file, export or dependency. `npm run lint` runs both, so CI, `check.sh` and the
pre-commit hook do too. 21 assertions, 23 exports, 3 missing return types and 2 deep nests are gone.

**Why this way:** TS-3 and GEN-6 were the rules the standards reviews found broken most often (research design §36), and
both can be found by a tool. TS-10 went from SHOULD to MUST, since only three places broke it.

**Surprises / problems:**

- **An annotation can hide a cast.** three.js types a shader value as `any`, so `const colour: IUniform<Color> = …`
  satisfies the linter and checks nothing. Both reviewers objected. The scene now sets these values through three helpers
  that look at what they find (`scene/uniforms.ts`), and TS-3 names the case for a reader to watch.
- **Two assertions stay,** each on one line with its reason: a JSON import widens the types, and a test checks the files.

**AI-assisted development notes:** built by Claude Sonnet 5.6, led and reviewed by Opus 5.6. The standards review found one
MUST rule broken, TS-3, in five places. Screens were compared with `main` pixel by pixel, in both themes.

**Open questions:** none.

---

## 2026-12-24 — A decided Forfeit stands (#370)

**Built:** one condition in `play_turn`. When something fails after the Turn is decided, the decision stands and the failure is
recorded beside it. For an accepted Move this was so since #58; for a Forfeit it was not.

**Why this way:** the rule is about whether the Agent has done its part, not about how. An aborted Game counts for nobody, so a
lost Game that turned into an aborted one would have flattered the Agent that lost it.

**Surprises / problems:** #58 had fixed exactly the case somebody had seen. The condition said "not a Move" where the thought
behind it was "not decided yet".

**AI-assisted development notes:** found by reading by a Claude Sonnet 5.6 subagent (#326); fixed test first by Opus 5.6. The
standards review found no MUST rule broken.

**Open questions:** whether a stored Game was ever aborted this way was not checked. An `internal_error` event on an aborted
Turn with the full number of illegal move attempts, Malformed tool calls or model calls would show it.

---

## 2026-12-23 — The domain read against the standards (#325)

**Built:** the domain and its tests, 41 files, 4,901 lines, each read in full for the codebase review (#322). The two long
functions that read a move now only read it, and two others say why it was refused. Lists that had to match by hand are
derived or compared: the settings a comparison shows, the results a Rating reads, the Models the Price table prices, the
order of the Tools.

**Why this way:** this code decides what a Model is told and what the metrics count, so "the tests pass" was not enough
proof. The author compared the old and the new `read_move` on 309,949 inputs over 120 positions, and a reviewer compared
the whole domain with the version before it on 49,989 lines of output. Both were identical to the byte.

**Surprises / problems:**

- **Some Illegal move attempts get the wrong kind.** A pawn move that could never be made, backwards for example, is told
  "your pawn is blocked" when a piece happens to stand in the way. That is a text a Model reads and a number in the results,
  so whether to change it is the owner's decision.
- **Two inputs of a Model abort the Game** although they should count as a Malformed tool call: a number of 5,000 digits
  and 100,000 nested brackets (#350).

**AI-assisted development notes:** Claude Sonnet 5.6 read and fixed the area, Opus 5.6 reviewed it. The standards review
found one MUST rule broken that the author had missed, GEN-8 in the Rating fit.

**Open questions:** the kind of an impossible pawn move, see above.

---

## 2026-12-24 — A closing app gives the worker lock back (#368)

**Built:** an app that stops waits for what its Game worker has started in a thread. Before, a worker stopped at the wrong
moment released a lock it did not have yet, and the thread took it a moment later, for nobody.

**Why this way:** the lifespan keeps its asyncio task, as ADR-0015 decided, and cancels an anyio scope around the worker instead
of the task. anyio shields a running thread from its own cancellations, and only from those.

**Surprises / problems: a test that fails once in many runs was right.** "Game still queued after many polls" looked like a slow
machine. The log showed the worker polling twenty times a second and never claiming, so it was not slow; it was waiting for a
lock. The test before had closed its app within a few milliseconds.

**AI-assisted development notes:** found while checking #348; the fix was written test first by Opus 5.6. The standards review
found no MUST rule broken.

---

## 2026-12-23 — More of the backend's standards are checked by a tool (#323)

**Built:** Ruff and mypy now refuse a broad `except`, an unused argument, an unnamed number in a comparison, `Any` in a
signature, a positional boolean, an import inside a function and a `match` that misses a case. The 25 or so places in the
source that broke one of them are fixed. It is the first step of the review of the whole codebase (#322).

**Why this way:** the lint rules come before the areas are read, so that nobody spends reading time on what a tool finds.
PY-13 changed: it asked for everything variable in a log line to go into `extra`, while the code passes `%s` arguments
throughout, which Python's `logging` is made for. The rule now allows both and forbids what neither allows, an f-string.

**Surprises / problems:** the `noqa` for the Game worker's log line gave as its reason that the traceback is already
logged. The author and both reviewers noticed that this is not always so: a Game whose start position can't be read
fails before the runner's `try`. That bug is older than this change and gets a fix of its own.

**AI-assisted development notes:** built by Claude Sonnet 5.6, led and reviewed by Opus 5.6. Texts that a Model reads were
compared by their syntax trees, before and after. No MUST rule was found broken in the new lines.

**Open questions:** none.

---

## 2026-12-24 — The tests of the Experiments screens read against the standards (#337)

**Built:** 14 test files, the last ones of the Experiments. They share one way to open a screen and to serve an Experiment, its
Games and its results; before, each file had its own. The two pure modules of #336 have tests of their own.

**Why this way:** 45 tests held two behaviours or had a name that promised more than they checked. A test's name is what a
reader sees when it fails, so a wrong one costs the most at the worst moment.

**Surprises / problems: a sort that does nothing passed two tests of sorting.** The rows were already in the order the test
expected. The data of both is now in another order first. In the same way "the Games are read again after queueing" was met by
the ordinary poll every three seconds, so the clock stands still in that test now.

**AI-assisted development notes:** Claude Sonnet 5.6 read and fixed the area, Opus 5.6 reviewed it. Three of the stricter tests
were tried against broken code, and each failed alone. The standards review found no MUST rule broken.

---

## 2026-12-23 — The application layer read against the standards (#326)

**Built:** the Agent loop, the Game queue, the results, the Export bundle and their ports, 36 files, 4,536 lines, each read in
full for the codebase review (#322). Long functions are split where a name helps (one Turn of a Game, one Game of an export),
fields nobody read are gone, and a new test fails when a field of a queueing request is left out of its idempotency
fingerprint, which was a list kept by hand.

**Why this way:** a mistake here spoils research data, so the strings of every changed module were compared before and after,
and the stored fingerprints stay as they were. Three rules say more exactly what they mean, because the code showed cases they
had not named: where a broad `except` may stand (PY-7), that the Game worker's short database calls block its event loop on
purpose (PY-9, ADR-0015), and that a parsed JSON body in a test may be `Any` (PY-4).

**Surprises / problems:**

- **A decided Forfeit can get lost.** If closing the tool session fails after the Forfeit was decided, the Turn is stored as
  aborted. An accepted move is protected against that (#58), a Forfeit is not. It gets a fix of its own.
- **A review can be wrong too.** Two reviewers reported that a failed abort loses its traceback; `abort_after_failure` logs it.
  Reading the code took less time than the fix would have.

**AI-assisted development notes:** Claude Sonnet 5.6 read and fixed the area, Opus 5.6 reviewed it. The standards review found
GEN-6 broken in three places that the author had missed.

**Open questions:** the PGN stored with a Game has no date, although the Game knows when it started. The downloaded PGN has one.

---

## 2026-12-24 — The backend patterns no area could decide (#373)

**Built:** what stood in many areas at once, decided once. Type aliases are `type` statements, "there is no such Experiment"
lives beside the port of Experiments, and ten fields and names that only tests read are gone.

**Why this way:** eight aliases stay as they were, each with a comment. Pydantic publishes a `type` statement as a named schema, so
the API contract would have changed for the look of a line.

**Surprises / problems:** a field that only a test reads looks alive, because the test is the proof that it works. `kind` of a
Malformed block had an enumeration of its own and five assertions, and nothing in the application ever asked for it.

Property tests now draw the same examples on every machine; before, a failure on a developer's machine could not be repeated.

**AI-assisted development notes:** Claude Sonnet 5.6 did the work, Opus 5.6 reviewed it. The standards review found no MUST rule
broken.

**Open questions:** none.

---

## 2026-12-23 — Coding standards an agent can follow and a tool can check (#321)

**Built:** a new version of `CODING_STANDARDS.md` and the lint rules that go with it. Each rule was read with two
questions: can a reviewer point at a line that breaks it, and could a tool do that instead? Six rules are new, two are
retired, and a table names the one way to do each common thing.

**Why this way:** research design §36. Before a rule was written, the candidate lint rule ran over the whole codebase and
the hits were counted, so the text follows what the code does and what a tool finds. Rules the code already obeyed are
switched on here; the others follow in the review of the whole codebase, so that `main` stays green.

**Surprises / problems:**

- **The code is cleaner than expected.** Fourteen groups of Ruff rules found nothing at all in 226 files, and the
  strictest rule against casts finds 27 places in the whole frontend.
- **A MUST was broken by design.** ARCH-2 asked for folders by feature everywhere, while the backend is organised by layer
  because ADR-0002 says so.
- **One test has to break a rule.** `turn.test.ts` leaves out a case on purpose, to prove that the compiler notices.

**AI-assisted development notes:** Claude Opus 5.6, against the current documentation of typescript-eslint, React,
FastAPI, Pydantic, Ruff and anyio. The five lint tests failed first, each because its rule was off.

**Open questions:** none.

---

## 2026-12-24 — What a Provider names is stored at any length (#354)

**Built:** migration `0018` turns three columns of the trace into text: a tool call's name, its id, and a model call's finish
reason. A Turn with a longer one was lost, and its Game aborted.

**Why this way:** the lengths were guesses about texts that others write. Cutting them would keep the Turn but falsify its
trace, and refusing them would charge KingsTurn's own limit to the Model. PostgreSQL widens such a column without rewriting the
table. The way back fails, and changes nothing, once a longer value is stored, instead of cutting it.

**Surprises / problems:** the Agent loop handled the call correctly, as an unknown Tool. Only the last step, storing the Turn,
failed, and that is outside the Turn, so nothing in the trace could have said why.

**AI-assisted development notes:** found by reading by a Claude Sonnet 5.6 subagent (#328); fixed test first by Opus 5.6. The
standards review found no MUST rule broken.

**Open questions:** under `native` the overlong name goes back to the Provider with the next request. Whether a real one accepts
it was not tried, because that costs tokens.

---

## 2026-12-23 — The HTTP adapter and the entry points read against the standards (#327)

**Built:** the second area of the codebase review (#322): 31 files, 4,280 lines, each read in full. Most fixes are about
facts kept in two places: numbers in API descriptions now come from the constant they repeat, and where that would change
the contract a test compares them. A setting that makes no sense (a poll interval of zero, a negative Spending cap) stops
the start and is named, and a failing Engine that will not quit leaves a trace in the log.

**Why this way:** the API contract must not move, so a description may be built from a constant only when the text comes out
the same. `check_api_contract.sh` proved it for each change.

**Surprises / problems:**

- **Four requests answer 500 that should be refused politely:** a NUL character in a system prompt or an Experiment's name,
  and a Turn budget of three billion. And no 500 carries a request ID, although the log promises one. Both are bugs, fixed
  on their own.
- **Two rules met their exceptions.** GEN-6 calls what only a test uses unused, but an injected dependency exists for tests
  (PY-11). PY-4 forbids `Any`, but FastAPI's own `responses=` type has it. Both rules now say so.

**AI-assisted development notes:** Claude Sonnet 5.6 read and fixed the area, Opus 5.6 reviewed it. The standards review
found no MUST rule broken in the new lines that the rule text did not then allow (PY-7, cleanup after a failure).

**Open questions:** eight response fields are typed `str` although only a few values are possible. Typing them would make
the contract stricter, and ADR-0030 left the colour out on purpose.

---

## 2026-12-24 — Six small bugs of the web app (#374)

**Built:** what the codebase review had turned up in the forms, the Cost tile, Compare, the board and the API client. None was
visible in a screen's normal state, which is why nobody had reported them.

**Why this way:** a number that a person types is now read in one place (`shared/lib/typedNumber.ts`). `Number('0x10')` is 16
and `Number('')` is 0, so three forms had each guarded against another part of that.

**Surprises / problems: the form knew that something was missing and let itself be sent all the same.** "Still needed" and
"can it be created" were two checks of the same fields. The generated API schema accepts an empty Model name, so the second said
yes. What is missing now decides both.

**AI-assisted development notes:** Claude Sonnet 5.6 reproduced each bug with a failing test and fixed it, Opus 5.6 reviewed it. The
standards review found no MUST rule broken.

**Open questions:** the queue's status line and Compare also give way to an error when one later read fails. For the queue that
may be right, because an old status would be a wrong one.

---

## 2026-12-23 — The same audit on the second machine (#319)

**Built:** the audit of #317 repeated where the first one could not look: the second machine's settings and plugins, and
its 14 saved ticket sessions (#251 to #255, #258, #260 to #263, #294 to #297, all on Opus 5.5). The superpowers and
design plugins are now off here too, and the note on reading an issue gives the real cause of an empty answer.

**Why this way:** the saved sessions were read by script, not from memory: which skill text reached the author and when,
what each review reported, and how often each check ran. A number went into this entry only after it was measured twice.

**Surprises / problems:**

- **A decision in the project's settings did not reach this machine.** #317 had turned superpowers and design off, and
  both still loaded, 22 skills and the start-up text included. A plugin turned on for the claude.ai account arrives as
  `superpowers@synced`, which is a different ID from the `superpowers@claude-plugins-official` in the settings.
- **`gh issue view <n> --comments` prints the comments only.** On an issue without comments it prints nothing. The note
  for agents blamed plain `gh issue view`, which works.
- **The coding standards reached the author in none of the 14 sessions.** Only the reviewing subagent read them. Eight
  sessions had a standards review, and each of those reports names at least one hard violation. Unsafe casts (TS-3) and
  unnamed values (GEN-8) are in four of them each, unused code (GEN-6) in three.
- **The `kingsturn-ui` skill never loaded in 7 of the 14 sessions,** and in one more only long after the first edit,
  although all 14 changed frontend files. A skill, like a file, works only if the agent decides to open it.
- **No session ran both reviews.** Eight ran the Matt Pocock one and six the built-in one, because the two share a name.

**AI-assisted development notes:** Claude Opus 5.6 with scripts over the session files. No code changed, so there is no
standards number. No ticket has been built since #318, so whether the new rules work is still open.

**Open questions:** should the UI skill load by itself, as the standards now do? The warning about inline-script edits
appeared 59 times, in 11 of the 14 sessions, and changed little: is it worth keeping?

---

## 2026-12-24 — The 3D scene read against the standards (#339)

**Built:** the last area of the codebase review (#322): 15 files, 2,650 lines. `createScene.ts` held everything that moves; the
camera's flight, the built pieces, their labels and the arithmetic of motion are modules of their own now.

**Why this way:** the scene stays one function where the frame loop, the listeners and the interface change the same state. What
has a state of its own left it, so the next pieces of the page (#298 and on) have a place to go.

**Surprises / problems: proving that a picture did not change is a piece of work of its own.** 46 pictures per version, with a
fixed clock and fixed random numbers. The first comparison showed 36 differences, and none was real: the scene had been
created at another moment of the clock. With that fixed, every pixel was the same.

**AI-assisted development notes:** Claude Sonnet 5.6 read and fixed the area, Opus 5.6 reviewed it. The standards review
found one MUST rule broken in lines that had only moved (GEN-8, the numbers of the camera's drift); they have names now.

**Open questions:** the interface between page and scene has members nobody uses yet, as ADR-0038 agreed. The tickets of the page
fill them in.

---

## 2026-12-24 — The frontend's patterns that cross areas are decided (#375)

**Built:** what the area reviews could not settle alone. Small helpers that existed two to four times are one each in `shared/`
(a count with its noun, one decimal, a Model's fill, a side of the board, a media query, the move classes' colours). The page
tests share one way to open the app and to fake timers. A bare "design N" now has a line at the top of its file that says which document it means.

**Why this way:** GEN-1 asked every reference to name its document, but "How it works" cites one document in 49 files, hundreds of
times. Naming it each time would bury the comments, so the rule now allows one line at the top of the file instead.

**Surprises / problems:** two copies of "best or great" had drifted: one added two rounded shares, the other divided once. At a
gap of exactly one point the first could drop a reason from the "who is ahead" sentence. The copies looked the same on screen.

**AI-assisted development notes:** Claude Sonnet 5.6 made the change, Opus 5.6 judged it. The standards review found one MUST
rule broken (GEN-1: a docstring above the wrong function).

**Open questions:** counts of turns and moves are not grouped from 1,000 up, though the UI skill asks for it (#381). The list of
Tools in the frontend is compared with a recorded backend file, so a Tool added only in the backend is not noticed.
## 2026-12-24 — "How it works" holds still when it is told to, and nothing overlaps (#376)

**Built:** three fixes on the page. Its own "Reduced motion" switch now decides for everything that moves on it. In a window too
short for the step panel, everything above the note scrolls, where text was printed over text before. Next during a movement ends
the running fades, and the camera flies on from where it is.

**Why this way:** the design asks for three things that cannot all hold in a low window: a panel of limited height, a block of at
least 60 px, and a note that is always visible. Scrolling the rest keeps all three.

**Surprises / problems:** 41 of 124 combinations of step and window size overlapped, and nobody had seen it, because the page is
looked at in a large window. And the first version of the camera fix was worse than the bug: each press of Next added another
rise to the last one, so tapping quickly sent the camera away from the board. The review computed it; every test had pressed once.

**AI-assisted development notes:** Claude Sonnet 5.6 found and fixed the bugs, Opus 5.6 reviewed them. The standards review found no
MUST rule broken.

**Open questions:** whether the owner likes the scrolling panel in a low window.

---

## 2026-12-24 — The codebase review is finished, and the first machine gets its hand-over (#382)

**Built:** the report of the review (`docs/reviews/2026-12-24-codebase-review.md`): what was fixed per rule and per area, the bugs,
and what was left with its reason. `APPLIED.md` now tells the first machine what it gets and what to do by hand. `PROMPT.md` is
gone, because its three jobs are done.

**Why this way:** a tally per area was kept while the review ran, and a script made the tables from it. When it was written, the
report explained fewer leftovers than the tally held, so each missing one was looked up and added.

**Surprises / problems:** more than a quarter of the problems were names and copies, not mistakes. The bugs that mattered for
the research data came from reading, and one test that failed once in many runs led to a real one (#368).

**AI-assisted development notes:** Claude Sonnet 5.6 read and fixed, Claude Opus 5.6 split the work, judged every diff and merged.

**Open questions:** whether the standards lead to fewer broken rules in new tickets. Were stored Games ever hit by #350, #354 or
#370? #376 waits for the owner's look at the pictures.

---

## 2026-12-23 — The instructions Claude Code reads, checked for Opus 5.6 (#317)

**Built:** an audit of everything that steers Claude Code in this repository (`CLAUDE.md`, the coding standards,
`docs/agents/`, the guides, the `kingsturn-ui` skill, the plugins and the Matt Pocock skills in use), with
[the guide for Opus 5.6](https://claude.dev/blog/getting-the-most-out-of-opus-5-6/) as the yardstick, and the changes the
owner approved. `CODING_STANDARDS.md` now loads in every session. `CLAUDE.md` says how much to check, in what order, and
when Claude merges. The standards name only tools the project uses and agree with the ADRs and the code. ADR-0004 and
ADR-0030 got amendments, because there it was the ADR that had fallen behind. The superpowers and design plugins are off.
Small facts are right again: a bachelor's thesis, machines with `winget`, no Games against engines, and no milestones or
releases, since none was ever made. `APPLIED.md` and `PROMPT.md` in the repository root hand the state over to the
owner's second machine, where the same audit, work on the standards and a review of the whole codebase come next.

**Why this way:** the decisions are research design §35. Every change was first written as a copy outside the repository,
with its reason and its evidence, and nothing was applied until the owner had answered nine questions about them. The
saved sessions were the best evidence. They show when the full check ran, what each review found and how long finished
work waited, which no document says.

**Surprises / problems:**

- **Nobody had told the author to read the standards.** A broken MUST blocks the merge and the review cites the rules by
  ID, but no instruction said to open the file before writing code. The retrospective of 2026-12-08 had found that prose
  in a loaded file is weaker than a check that runs by itself. Prose in a file that is not loaded is weaker still.
- **The written rule was ahead of the skill.** Rule 9 already said that Claude merges on green, but `/implement` ends at
  a commit, so finished work waited for a message all the same.
- **Drift is quick.** Within three weeks one guide recommended a plugin another guide advised against, SEC-1 asked for
  something ADR-0013 had decided against, and a line the roast of 2026-12-04 had marked as wrong was still there. The
  `kingsturn-ui` skill still said that the docs win over Final mix, ten days after research design §33 had decided the
  opposite.
- **The reviews were worth it on a change without code.** The audit had missed that last contradiction and even repeated
  half of it. The reviews found it, a stale ADR, and a subagent brief that ended somewhere else than `CLAUDE.md`.
- **A running session keeps the instructions it started with, and so do its subagents.** A subagent asked to quote a rule
  still had the old `CLAUDE.md`. Only a new session could show that the import works: `/context all` lists both files.
- **This machine had fallen behind the repository.** The pre-commit hook had never been turned on in this clone. The first
  commit with it failed, because three.js, which #296 had brought in on the other machine, was not installed here. The
  browser tests could not run either: Playwright 1.66 wants Chromium build 1259 and only an older one was here. In #293
  they were skipped for lack of a browser, and one then failed in CI.

**AI-assisted development notes:** Claude Opus 5.6, with the `writing-for-agents` skill and Claude Code's own prompt audit
as the method. Two claims in the draft were wrong and were caught by measuring again before the owner read them: that
every ticket pays for two full checks (only #293 did), and that several similar tickets could share one session (#293
alone filled 396,000 tokens). No MUST rule was found broken, but there is no code in this change.

**Open questions:** does loading the standards lower the number of MUST rules a review finds broken? #293, without it, had
three, in six places.

---

## 2026-12-21 — The "How it works" page: the closed Queen (#297)

**Built:** the first piece in the picture. At the model's steps the matte black Queen stands in the space, closed, with
light in her three seams, the blue entry gate on her foot where the AI setup's channel will arrive, the orange exit on
her crown, and a pool of light and a contact shadow on the ground. The camera frames her by the fit rule of design 10.1,
now a pure function (`fit.ts`) tested over every framing, piece and window of design 19.3, with and without a card; the
picture moves over in 0.52 s when a card opens, unless the card would leave less than 360 px. Her label beside her
(the words of design 4.5) is a button between the panel and the transport in the tab order and opens her card. Other
pieces' steps still show the empty space, and she fades in and out at the times of design 11.3.

**Why this way:** the page writes the label and the scene only places it, so the words stay in `words.ts` and the scene
knows no React (design 17.1, 17.2); the page sends the free area with the 360 px rule already applied, so the scene never
knows about cards. The profile interpreter reads the reference geometry's own notation (`foot`, `line`, `curve`, `arc`),
so the other five pieces only add their rows. The smaller choices are research design §34.11.

**Surprises / problems:**

- **Black on dark is hard to see for a test too.** The first browser test counted pixels that changed by more than 24
  of 255 between step 3.0 and the empty step 2.4: 81% in the light theme, but only 18% in the dark one, where a lit
  black piece stands on a slightly darker sky. The mean luminance of the same region tells them apart in both themes
  (12 to 30 in dark, 227 to 62 in light) and is not moved by grain or dust. Prototype lesson 22 ("black on dark needs
  rims") holds for the tests as much as for the eye.
- The pictures matched the prototype's 01 and 06 at the first try; the fit rule's box of 5 × 1.4 H, converted from the
  prototype's fixed distance, frames her almost exactly where the prototype did.

**AI-assisted development notes:** `/implement` with `/tdd` at the three seams the ticket names: the fit rule (pure,
64 cases), the rendered app with a fake scene (free area on opening and closing a card, the label's words, tab order and
card), and the browser with software WebGL (drawn in both themes, label inside the window, the empty space elsewhere).
Screenshots of step 3.0 in both themes were taken with a throwaway Playwright file and looked at before the test's
threshold was set.

**Open questions:** none for this ticket. Whether the label's muted lines keep 4.5:1 over the moving picture is checked
by hand in the final check (design 18, 20 ticket 17).

---

## 2026-12-21 — The "How it works" page: a place for the picture (#296)

**Built:** the first piece of the 3D picture, without any chess piece yet. In a window of at least 1024 × 640 the page
fills the window (a new full-window mode of the shell: no width limit, padding, footer or glows, nothing scrolls) and a
scene draws the dark or light space behind the panel: sky with its two glows, fog, ground, dust, the light rig and the
film look (grain, vignette, colour fringe, bloom in the dark theme), with the colours of design 13. The scene is plain
three.js in a chunk of its own, loaded after the words; the page knows it through the interface of design 17.2. Without
WebGL 2, in a smaller window, or when the scene or its chunk fails, the page is text only and one line says why; growing
and shrinking the window switches both ways and keeps the step. A "Reduced motion" pill starts from the system's setting.
A lint rule keeps three.js inside the scene; CI holds its chunk to 220 KB gzipped (it is 140 KB). The ADR is 0038.

**Why this way:** design 20's ticket 5, split so that the space comes before the Queen (#297): the page can grow piece
by piece, and every later ticket only adds to a scene that already loads, fails, resizes and disposes correctly. The
smaller choices are research design §34.10.

**Surprises / problems:**

- **The bundler pulled the page into the scene.** The Rolldown group for the scene took the scene's dependencies with it,
  including the page's own `tour.ts` and `sceneContract.ts`, so the page chunk imported the scene chunk statically and
  every visit would have downloaded three.js. The group's `includeDependenciesRecursively: false` fixed it; the built
  page now names the scene only in its `import()`.
- **The media-query stand-in had to learn window sizes.** It never matched a size, which kept all older tests in the
  text-only layout. `setWindowSize` makes size queries match only once a test sets a size, so those tests did not change.
- **The app opens dark,** which the first test assumed was light; the theme test now uses the app's own switch.
- **React's `refs` lint rule** flagged every read of the hook's result, because the object carried two refs; reading
  it destructured is fine.
- **This machine had no Playwright browser.** The e2e script's prerequisite (`npx playwright install chromium`) was
  missing; after installing it the seven browser tests passed with SwiftShader.

**AI-assisted development notes:** `/implement` with `/tdd`. The seam-1 tests (fake factory: travel, settle, jump,
reduced motion, the pill, the theme, the free area, every text-only reason, growing and shrinking, leaving) were written
first and failed on the missing scene module; the browser tests (seam 2) were written once the scene drew. Only the
loader module is replaced in the tests, as design 19.1 asks.

**Open questions:** the camera's distance is a fixed placeholder until the fit rule comes with the Queen (#297). The
build warns that the scene chunk is above 500 kB before compression; the gzipped budget is the check that counts. The
quality pill, the lighter mode and a lost context's 3-second wait are #308's.

## 2026-12-21 — The "How it works" page in words: rules and referee (#295)

**Built:** the last two pieces in words, so all 31 steps can be read. The Rook's steps 5.0 to 5.4 show the submitted
text, the rules' answer "Move accepted: Nxe5." with the note that the model never reads it, Black's refused Kxf7 from
later in the game, the moves with 5. Nxe5 marked, and the record of the Turn. The King's steps 6.0 to 6.3 show the end of
the game, a table of every position's evaluation from White's side, a table of every move's cost and class as a badge,
and each side's accuracy. Their nine cards hold the technical details of design 7.3 from the facts.

**Why this way:** design 20's ticket 4. The tour, the words and the carried texts grew by lines again, as in #294. The
referee's formats (move numbers, signs, decimals) went into one small module, so the panel's tables and the cards' tables
write a move the same way. The badge is the page's own, from the shared symbols and colours, because the Game viewer's
mark would bring the board and the charts into the page's chunk. Small choices are recorded in research design §34.9.

**Surprises / problems:**

- **The facts give winning chances from the mover's side**, so 1... e5 "lost" −0.0018: a negative cost. Design 6.7's
  "never below 0.00" exists for exactly this; the evaluation tables, in contrast, turn every value to White's side, and
  that has to be done for the second best move too ("Nxf7 (−2.67)").
- **Testing a reveal with fake timers** needed two adjustments: userEvent waits on timers that a fake clock never runs,
  so the click is a plain event; and each next timer is set in an effect after React renders, so the test advances 700 ms
  at a time instead of 1,400 at once.
- **jsdom keeps a `var(--move-blunder)` in an inline style but computes no custom property**, so the badge's colour is
  checked through its style attribute.

**AI-assisted development notes:** `/implement` with `/tdd` at seam 1. The tests for the new steps, tables, reveal,
cards, map and the changed limit were written first and failed (the page threw on the missing words). The comparison of
words and facts became a function of the facts, which is what made design 16.5 testable: the same list, given facts with
the limit raised to 5, names exactly the caption of step 5.2 and the card `refused`. Work on this ticket waited until
#294 was merged, because a session for #294 was editing the same files in the same folder.

**Open questions:** none new. The plate `refused`'s foot line (design 16.5's third text) is added with the plates, and
the comparison must then name it too.

---

## 2026-12-20 — The "How it works" page in words: position, AI setup and tools (#294)

**Built:** the story now starts where a Turn starts. Steps 1.0 to 2.4 (the Pawn and the Bishop) and 4.0 to 4.7 (the
Knight and the round trip) join the Queen's, with their words, what the point carries and their cards. `/how-it-works` is
now step 1.0, and `/how-it-works/position-start` becomes it. The blocks of design 6.1 became one small file of
components (message, folded message, moves, pairs, table, the "new" mark), and every carried text and technical detail
is built from them and the generated facts: the turn message with its four filled blanks in bold, the system message part
by part with the earlier parts folded, the conversation growing from 2 to 4 to 6 messages, each folded with its tokens.

**Why this way:** design 20's ticket 3, the second slice of the page in words. The three parts of design 17.1 held: the
tour gained 17 steps by adding lines, the words file gained their words, and the page itself did not change. The
words file is typed by the tour's ids, so the new cards could not be forgotten; the compiler asked for all 14 at once.

**Surprises / problems:**

- **Design 6 and 7.3 leave small words open**: how much of a folded message shows, what the system message's parts are
  called in the panel, column names in the cards. Each was settled in the plain way and recorded (research design
  §34.8). The plate `prompt` in the reference words already named the parts, so the panel took its names.
- **A message's role and its text run together in `textContent`** ("the model’s answerNxe5 …"): a test that reads a
  block's text has to read its parts, not the whole.
- **The model's answers exist twice in the facts**: as received (`model.answers`, without `</tool_call>`) and as sent back
  in the next call (with it). The panel shows the first, because that is what the model wrote.

**AI-assisted development notes:** `/implement` with `/tdd` at seam 1 (the whole App at an address). The steps test was
red first for all 23 steps; the cards and their technical details had to be written together with the steps, because the
words file's types demand a card for every step, so their tests went green on the first run. To make sure those tests
could fail, the words-agree-with-the-facts check was proven by typing 36 for 35 in step 4.3: it failed and named
`STEP_WORDS["tools-facts"].changed`. The page was looked at in the browser pane on a Vite server from this branch at
1440 × 900.

**Open questions:** none new. Steps 5.0 to 6.3 (#295) add to the same lists; whoever lands second keeps design 6's
order.

---

## 2026-12-18 — The "How it works" page in words: the model's steps (#293)

**Built:** the first screen of the page. A pawn-icon link last in the top bar; steps 3.0 to 3.4 of the Queen with their
words, the real prompt and its tokens from the generated facts, and what each step changed; Next and Previous, ← and →,
a map of the pieces, Reset; the four explanation cards of the Queen with "Technical details" built from the facts (the
request as the Foundry adapter sends it, the tokenizer's counts, the first answer as it came back). Every step has an
address that is replaced, not pushed. The page is its own chunk, loaded on demand. No picture yet: the page is in its
text-only layout, which tells the whole story by itself (design 3.5).

**Why this way:** design 20 puts the words before the picture, so the page works before any three.js exists. The tour is a
pure function (state and action to state), the words one file typed by the tour's step ids, and the facts the generated
files of #292: the three parts of design 17.1 that the scene will later read without owning any words or numbers. Every
real text on screen is read from the facts; only the sentences around them are typed, and a test compares each number
typed there with the facts and names the text to edit.

**Surprises / problems:**

- **The design's top-bar border was too small, twice.** Measured in the browser, seven links need 1,157 px, not 1,145 px,
  and this page scrolls, so its scroll bar takes 15 px more; at 1152 px the bar scrolled sideways. The first fix, 1184 px,
  then failed in CI: the games' browser tests had left the Game queue busy, and "Stopped · 12 queued" widens the bar to
  1,255 px. The border is now 1280 px, and the browser test serves that widest status itself instead of depending on the
  tests before it (research design §34.7, design 3.2 corrected). Both numbers came from measuring one state of the bar;
  the CI run, with another state, was what found the second.
- **The card covered the words.** In the text-only layout a card at the right edge lay over the centred panel at 1440 px;
  the column now centres in the space left of an open card.
- **Playwright's Chromium was not installed** on this machine, so the two browser tests of the bar's border were checked
  by hand in the app's browser pane at both sides of the border; CI runs them.
- **A screen-reader-only name counts as visible to Playwright** (a 1 × 1 px box), so the browser test measures the names'
  width instead of asking whether they are visible.

**AI-assisted development notes:** `/implement` with `/tdd` at seam 1 (the whole App at an address) and seam 2 (the
browser test of the bar). The words-agree-with-the-facts check was proven by typing 712 for 711: it failed and named
`STEPS["model-tokens"].changed`. The local dev container served files of another checkout, so the page was checked on a
Vite server started from this branch.

**Open questions:** the arrows' "not in a menu" rule is tested with a stand-in menu item, because the page itself has no
menu yet.

---

## 2026-12-18 — The "How it works" page's facts, generated from KingsTurn's code (#292)

**Built:** `kingsturn.example_turn`, which plays the page's example Turn through `play_turn` with a scripted Model and the
real MCP Tools, and judges the example Game from the recorded Stockfish 15.1 lines with `judge_move`; a TypeScript script
that splits the texts into GPT-4.1 mini's tokens; `npm run generate:facts` for both; and a CI check, beside the API
contract's, that fails when the committed files are stale. No screen yet: the next tickets read these files.

**Why this way:** design 16 forbids typing any number of the page by hand. The generator had to live in the backend
package, not in `scripts/`, because the local `api` container sees only `backend/` and the test has to pass there too.
Playing the Turn with `play_turn` instead of calling the parser and the Tools one by one, as the prototype's draft did,
means the requests on the page are the ones the Agent loop really builds. Research design §34.6 has the reasons and what
was rejected.

**Surprises / problems:**

- **Every number came out as design 2 says** on the first run: 628 = 25 + 114 + 489 tokens, 711 / 867 / 1,121 per call,
  Accuracy 96.7 and 76.8. The draft and the product code agree.
- **What the Model wrote is not what it is shown again.** An answer stops before `</tool_call>` (26 tokens), but the Agent
  loop sends it back with the closing tag (30 tokens). The page counts both, in their own places.
- **The class limits were private** (`_LOSS_THRESHOLDS`). Reading them for the page meant making them a public constant.
- **The broken request and the unknown Tool are not scripted texts of their own:** they are the third answer with a brace
  removed or the Tool's name replaced, and the loop gives the answers.

**AI-assisted development notes:** `/implement` with `/tdd` at seam 4. The first backend test was wrong, not the code: it
looked for the `try_move` result in the message that answered `get_legal_moves`. The check was proven by changing a Tool's
argument description locally: it failed and named `npm run generate:facts`.

**Open questions:** the limit of Illegal move attempts (3 in the code, 5 in research design §7) is still the owner's call;
if it changes, these files change by themselves and design 16.5 lists the three texts to edit.

---

## 2026-12-18 — The "How it works" page: the Queen accepted, the whole page specified (research design §34.3–§34.5)

**Built:** the second prototype, one chess piece of six: the Queen (the Model), closed and opened, both themes, in one HTML
file. The owner accepted it and asked for a specification of the whole page instead of the other five pieces. That is
`docs/thesis/how-it-works-page.md`: 31 steps with their final words, 29 cards, six shapes, 17 plates, camera, timing, data,
tests and 18 suggested tickets, with reference files ready to copy.

**Why this way:** the first prototype was built whole before anyone had looked at it. This time one piece was shown in
pictures first, corrected twice, and only then extended, on paper. The page is also planned words first: it tells the whole
story without the 3D picture, so the first tickets already give a page that can be judged and tested.

**Surprises / problems:**

- **Every correction came from a picture.** Shiny pieces, white pieces in the light theme, a point of light that hid the
  text it was pointing at, glowing letters, weights that looked like a cylinder: none of it was visible in the plan.
- **Numbers written without drawing them were wrong.** The plan for the other five pieces was test-drawn before it was
  written down. The distances made the six pieces tiny, two plates overflowed and one fade looked like television noise.
- **A weight can be shown without inventing a number:** one table times another, cell by cell, in shades.
- **The documents are not behind the code; the code is behind a decision.** The default limit of Illegal move attempts was
  raised from 3 to 5 on 2026-12-06 (research design §7). `native-bare-v2` got it, `TurnBudget` and the starting values did
  not, so every AI setup made from zero starts with 3.

**AI-assisted development notes:** `/prototype`, then the design document from the repository's own facts. Work on the other
five pieces had begun and was reverted when the owner decided that the Queen was proof enough. Writing the words as data and
printing the document from them kept 31 steps, 29 cards and 17 plates consistent; a script compared the two.

**Open questions:** is the default limit 3 or 5? Does the lighter mode hold 30 frames per second on integrated graphics?
Do the journeys between pieces feel as good as the Queen does standing still?

---

## 2026-12-17 — The "How it works" page: a prototype rejected, a new direction (research design §34)

**Built:** nothing that stays. Two grilling rounds agreed a page that explains KingsTurn to someone who has not read the
thesis. A throwaway prototype followed the same day: 25 steps, seven toys, flat and 3D, both themes. The owner used it
and rejected the picture (Models as stars, their Harness in orbit). Its code was dropped; the decisions are in research
design §34.

**Why this way:** the page now follows one decision from start to finish, as a point of light that moves through the
places which make it: the position, the Harness, the Model, the Tools, the rules, the Referee. The first prototype was
arranged around things, and how a Move comes about was one chapter of eight.

**Surprises / problems:**

- **A correct prototype can be the wrong page.** Every toy worked and its facts came from KingsTurn's own code, yet the
  grilling had settled fifteen questions about how to show the system and never the first one: what should the reader
  be able to say afterwards?
- **A picture agreed in words was rejected on sight.** "Stars with orbits" read well as a definition of a Harness. Seen,
  it was clutter.
- **GPT-4.1 mini does not read the position piece by piece:** its tokenizer fuses neighbours, such as `bn` and `PPP`
  (§34.2).
- **The docs and the code disagree.** `experiments.md` gives 5 as the default limit of Illegal move attempts per Turn;
  `TurnBudget()` and the Starting values give 3. Not changed here.

**AI-assisted development notes:** `/grill-with-docs`, then `/prototype`. What needed correction: all 25 steps were built
before the owner had seen one picture of the look. The next prototype starts with pictures of one piece in its space.

**Open questions:** do six chess pieces, one per whole, carry the idea? On which machine is the page shown at the
defence? On integrated graphics the full-screen effects cost more than the shapes, so it needs a lighter mode there.

---

## 2026-12-17 — Dependency updates: python-chess 2.0, Recharts held at 3.8 (#284)

**Built:** Dependabot's two grouped updates (#282, #283) as one PR with the code they needed. python-chess 2.0 keeps a
list of `comments` on each PGN node instead of one `comment`; the annotated PGN writes one comment per Move, as before.

**Why this way:** neither PR could merge by itself, since both failed CI. The code now uses an API that only
python-chess 2 has, so its minimum version went up too, not just the lockfile. The owner's condition was that the app
must not look different, so `main` and the branch were both built and every screen compared pixel by pixel (the test
fixtures as data, both themes, 1440 px wide, the charts also hovered). With Recharts 3.11 the charts differed; with 3.8
every screen is the same. Holding it is safer than patching each difference, and Dependabot now skips it.

**Surprises / problems:** Recharts 3.11 passed every test once its types were satisfied, yet turned the axis text dark
grey and outlined hovered bars: no test looks at the colours of a chart's axis. python-chess 2.0 lists changes a type
checker cannot find, so each was checked against our use:

- **One rule changed.** KingsTurn ends a Game as soon as a draw can be claimed. At 99 halfmoves without a capture or
  pawn move, the claim used to need a quiet move after which the opponent could still move; now any quiet legal move is
  enough, also one that mates or stalemates (FIDE 9.3). It differs only when every quiet move left mates or stalemates.
- **One Tool text would have changed.** From a start with Black to move, `get_move_history` would read `1... e5` and not
  `1...e5`, so Agents would see another text under the same Tool set version. The Tool keeps the old text, now pinned by
  a test. Every other SAN, FEN, EPD and PGN text was the same in both versions over 300 random Games.
- **No effect here:** the new default WDL model (the Referee uses centipawns and mates, not WDL), stricter time-control
  parsing (no Game has one), and `Hash` set after `Threads` (the Referee adapter already passes them in that order).

**Open questions:** upgrade Recharts later, as a ticket of its own with the same comparison.

## 2026-12-15 — The final check against Final mix (#264, spec #207)

**Built:** little code, mostly checking. The app ran in Compose with the fake Model beside the prototype, and both
pages' panels were measured in the browser at 1440×900 and 1366×700. Three things were fixed (the Tool rows, the
subtitle spacing, the light theme's illegal try), the last glossary capitals on screen were lowered, and
`tokens.test.ts` learned to composite a token over the page and the glows, so the contrast of every pair added after
#251 is a test now, not a note. Every row of the review is marked with the ticket that built it. Product design §11.31.

**Why this way:** "compare every screen" by eye is a judgement nobody can repeat. Measuring the panels of both pages
(position, size, padding) gave numbers: the Experiment tiles, the AI setup panes and Compare's panes matched to the
pixel, so the differences that were left stood out (the Tool rows were 8px taller each, the board 54px wider).

**Surprises / problems:**

- **The pink failed in light, and only there.** #254 made Final mix's illegal-try pink a token "the same in both
  themes", reasoning that it sits on fills; it sits on panels, and on a light panel it is 1.8:1 at worst. The new contrast test
  went red on exactly that pair, and §33.13's rule (keep the shape, change a colour that does not pass) settled it.
- **The board's extra size is not a bug.** Final mix's 92px under the dock exist for its variant switcher; the app gives
  them to the board. Recorded rather than copied (§33.23).
- **Words hide in strings the screens rarely show:** error sentences, a closed tile's title for an even match, a hint
  shown before two Agents are chosen. A text scan of every rendered page found most; a grep of the source for a
  lower-case word followed by a glossary term found the rest.
- **The prototype in the browser pane** rendered as a static snapshot after a viewport change, so its screenshots were
  useless; reading its layout with JavaScript worked.

**AI-assisted development notes:** `/implement` with `/tdd`: the new words were changed in the tests first (37
failing), then in the source; the contrast test was written first and failed on the one pair the hand calculation had
predicted.

**Open questions:** none for §33.23, which the owner confirmed in PR #281. Llama's orange beside the main button's orange stays open
(§11.17): they share the Game viewer and Home, never side by side.

## 2026-12-15 — Final mix's motion (#263, spec #207)

**Built:** the glows became two layers behind the shell that a screen can lean (`useGlowLean`): the Game viewer and
Home's live Game lean them toward the thinking side. Three CSS utilities carry the rest: `rise-in-children` and
`rise-in` for the entrance, `draw-in` for advantage lines and the story of the Game. Components leave them off under
reduced motion. Product design §11.30 has the details.

**Why this way:** Final mix animates from a script after each render, but the app's screens fill in as their data
arrives, so an animation that runs when a block mounts is the one that shows what arrived. Gating the classes in the
components, not only in a media query, also makes "nothing moves under reduced motion" testable in jsdom, which
plays no CSS.

**Surprises / problems:**

- **Brighter glows would have broken contrast.** The contrast table was measured with the glows at their old
  strength, and its darkest case was already 4.5:1. A small script recomputed muted text on a hovered panel over a
  glow at Final mix's 1/0.55: about 3.4:1. So the glows now rest lower and lean up to the old strength (§33.22).
- **A name clash.** tw-animate-css defines `@keyframes enter`; the first name for the entrance would have replaced
  the shadcn components' own enter animation. It is `rise-in`.
- **Which glow is whose?** Final mix's blue glow is GPT's. With any two Models the only stable rule is the side,
  which also matches where each panel sits.
- **Most of T11 was already there:** the verdict's count-up and its screen-reader copy came with #254; this ticket
  added a test of it under motion (green from the start, so not test-first) and, after the review, Final mix's
  1000ms in place of the 0.7s that match scores keep.
- **The review** (standards and spec, in parallel) also asked for one hook instead of five copies of the
  reduced-motion check (`useMotionClass`), named panel delays and no `as` casts in the new test. It noted that the
  tiles fade inside a block that fades too, and that their stagger starts at 0ms, where Final mix counts on from the
  blocks; both were left, as the difference is under 150ms.
- **The entrance moved the panels under the browser tests.** Five e2e tests that check the Game viewer's panels stay
  in place measured them while they were still rising in, about 1px lower than where they stay, and failed in CI.
  They now measure once no `rise-in` animation is left (`settledBox`).
- **Prettier is for `frontend/` only.** Run over the docs it rewrote tables and emphasis in hundreds of untouched
  lines; the docs were restored and only the new text kept.

**AI-assisted development notes:** `/implement` with `/tdd`: fifteen rendered-app tests in
`FinalMixMotion.test.tsx`, red first (no glows, no motion classes), then green.

**Open questions:** none. The owner compared the glows at 75% and at their old strength in screenshots and kept
75% (2026-12-15).

## 2026-12-15 — AI setups from zero (#261, spec #207)

**Built:** `based_on_id` became optional on `POST /api/harness-versions`, and `GET /api/harness-versions/starting-values`
serves what a new setup starts with. "New AI setup" now opens the three-pane form filled with those values, with
"This setup" (a four-row summary) where "What you changed" was and the note "Why this setup?". Product design §11.28
and research design §33.20's as-built note have the details; the values are in `experiments.md`.

**Why this way:** storage already allowed a root version (the seeded `native-bare-v1`), so only the request and the
form needed to change. The starting values come from the API so the frontend keeps no second copy of the defaults,
and one form with two side panes keeps every check and the preview the same for both ways in.

**Surprises / problems:**

- **"The default temperature" was not defined anywhere.** The Turn budget has domain defaults; the temperature does
  not. `null`, the provider's default, is the only value that makes no choice for the researcher, so it was used and
  written down (§33.20's as-built note).
- **The starting values need a name.** The preview and the form both refuse an empty one, so the values carry
  `new-setup-v1` and the researcher renames it.
- **Route order matters.** `/harness-versions/starting-values` is declared before `/harness-versions/{version_id}`,
  which would otherwise take the path and refuse it as a bad id.

**AI-assisted development notes:** `/implement` with `/tdd`: four HTTP API tests and six rendered-app tests were red
first, then green. The Tools pane's `before`/`sourceName` became one optional `source`, so "no source, no marks"
follows from the type.

**Open questions:** whether a setup from zero should suggest a name from its choices (e.g. `text-bare-v1`) instead of
`new-setup-v1`.
## 2026-12-15 — Models, Spending, Experiments and the new-Experiment form in Final mix's patterns (#262, spec #207)

**Built:** the four pages Final mix never drew now borrow its patterns. Models is one card per Model with its badge
and key–value rows; Spending is a meter pane over two panes, "By experiment" (meters against each cap) and "By model"
(bars of the share in the Model's fill); the Experiments list gets "New experiment" beside its title and its table in a
glass panel; the new-Experiment form sits in a glass panel. All four, and the pre-start estimate, speak in sentence
case. Product design §11.29 has the details.

**Why this way:** research design §33.18. Two sortable tables of two or three rows were tables in name only: the one
sortable column on Models was Tier. Cards and bar rows show each Model's colour as every other screen does, and reuse
the cost tile's meter and Compare's bars, so a spend looks the same wherever it appears.

**Surprises / problems:**

- **A bar's share needs its number.** §33.18's example line ("$0.31 of the $10.00 spending cap") drops the share that
  the old page printed, but the meter beside it shows exactly that share; §9 asks for it in text, so it stayed.
- **Shared pieces surfaced.** The Model badge was drawn inline on Home's tiles and the spend meter lived in the
  experiments feature; both now serve a second feature, so `ModelBadge` and `SpendMeter` moved to `shared/` (ARCH-6).
- **The estimate is shared too.** Lower-casing the new-Experiment form's words reached `EstimateLine`, which the opened
  Experiment's queue form also shows; its words there change with it.
- **The work arrived on a branch holding another ticket's uncommitted changes** (#261), so it was built in a worktree
  of its own branch rather than mixed into that one.

**AI-assisted development notes:** `/implement` with `/tdd`: the Models and Spending tests were rewritten to read cards
(`article` by name, `dl` rows) and bar rows (by list name, read as a screen reader hears them, without the badges),
30 red, then green.

**Open questions:** whether Home's tiles should use `ModelBadge` too (they draw the same badge inline today).

## 2026-12-15 — AI setups: the list page and the three-pane form (#260, spec #207)

**Built:** the AI setups split over two addresses: `/harnesses` keeps the list and the comparison with "New AI setup"
as its main button, and `/harnesses/new?from=<id>` is Final mix's form in three panes (form, Tools, "What you
changed"). The Change note, the preview, Save and Cancel moved into the side pane; Save stays off, with its reason,
until something changed and the note is written. Product design §11.27 has the details.

**Why this way:** research design §33.10 and §33.19. The three base-set buttons replace the select of twelve presets
because the other presets are a base set plus the two layer Tools, which already have switches; the line under them
keeps ADR-0036's preset names visible.

**Surprises / problems:**

- **A slider has no "nothing".** The temperature may be `null` (the provider's default), which the first build wrote
  as an empty number field. A slider always holds a number, so the `null` choice moved to a switch in "Technical
  details" (§33.10's as-built note); without it no new version could use the provider's default.
- **"New AI setup" had nowhere to go yet.** Building from zero is #261; until then the button leads to a short list of
  setups to start from, rather than quietly copying the newest one.
- **Fields hidden in a closed section can be wrong.** An emptied Turn budget limit or one the API refuses would sit
  invisible under "Technical details", so a problem there opens it.
- **"Changed" needs words too.** Final mix's mark beside a changed Tool is colour only; a screen reader hears "Changed
  from <setup>." with the switch.

**AI-assisted development notes:** `/implement` with `/tdd`: the old page test was split into a list test and a form
test (45 red, then green); the tests drive the slider with `fireEvent.change`, as `userEvent` cannot drag a range.

**Open questions:** whether the preview, now in the 310px pane, needs more width for long prompts.

## 2026-12-15 — The opened Experiment tiles in Final mix's look (#258, spec #207)

**Built:** each opened tile with Final mix's part first and every built ability after it: the round close; for two
Agents a sentence on why one is ahead, the 100px score and the measure bars before the win bar and the leaderboard;
mini match cards with the piece and points above and below each board; the graphs' findings as headings; the usual
routine as chips joined by "then"; the cost's pace sentence, 16px meter and bar per Agent before the tables. Product
design §11.25 has the details.

**Why this way:** research design §33.11 and §33.15. Final mix's two sentences ("It finds the best move more often…",
"At this pace the remaining four games cost about $0.21") were prose in a prototype; here they are fixed rules
(`aheadSentence`, `costPace`) over the served numbers, like the tile titles, so a reader can check them and a test can
pin them.

**Surprises / problems:**

- **The leader by score can lead no measure.** In the test fixture claude-test leads 2 : 1 with lower accuracy and
  fewer best moves; only its illegal tries are better. The rule names only the measures it leads, and has words for
  none ("wins more games, though not on these measures"): a sentence that always praised the leader would be wrong.
- **A routine as chips is a list inside a list.** The other routines were rows of text; as chips each row holds its
  own list of steps, so the tests query the outer rows by name ("Other routine 1") to tell them from the steps.
- **The lazy graphs** made the first queries of the new tests miss: the title is there before the chart module, so
  the tests wait for the content itself (`findBy…`), as the UI skill's #270 rule says.
- **Sentence case reached chart titles and table headers** ("Move classes per agent", "Cost per move"), which the
  older tests queried; about 50 of them failed until their words were updated.

**AI-assisted development notes:** `/implement` with `/tdd`: `ExperimentOpenedTiles.test.tsx` (12 tests) and five
finding tests were written red first, then each tile was made green in turn. Final mix's opened tiles were read from
the minified prototype by searching for their words.

**Open questions:** whether the pace sentence should leave out aborted Games, which cost less than a finished one.

## 2026-12-14 — The Experiment overview in Final mix's look (#257, spec #207)

**Built:** the overview's title row as Final mix's (the name, "Watch game N" while a Game runs, "Agents and setups",
"Play more games"), with the status, Opening suite and Export bundle moved into the drawer; the tiles on Final mix's
twelve-column grid with finding-only titles and centred bodies; "who is ahead" between two Agents as four measures in
bars growing out from the centre; the two latest mini matches with their pictures and endings in words; the
move-class bars at 24px with the symbols kept; the heatmap in GPT's blue; the cost meter in the text colour; the
scoreboard saying "73% accuracy" and "3 games played". Product design §11.24 has the details.

**Why this way:** research design §33.9, §33.11, §33.16, §33.17 and rows E1–E10 of the Final mix review. "Play more
games" opens the Games tile, where the existing queue form shows the estimate before anything is queued (story 55):
one form in one place instead of a second copy in a dialog.

**Surprises / problems:**

- **Final mix leaves the setup off the scoreboard.** With two Agents of the same Model the two sides would read the
  same, so the setup is named only then ("baseline v1 · 73% accuracy"). Recorded in research design §33.9.
- **The closed Games tile had links named "Game 1".** Final mix shows the ending in words and no link; the ending is
  now the link, with "Game 1:" as screen-reader text before it, the same trailing-space trap as #255.
- **The measure bars need a scale.** Accuracy and the share of best or great moves are out of 100; illegal tries and
  thinking time have no ceiling, so their longer bar is the larger of the two values.
- **Local data.** The dev database had no finished Games; the overview was checked at 1440×900 against the fake-Model
  e2e stack (20 Games, no tile clipped), until that stack was torn down mid-check.

**AI-assisted development notes:** `/implement` with `/tdd`: `ExperimentFinalMix.test.tsx` (12 tests) was written red
first through the rendered app (MSW, by role and label); the older overview tests moved to the new words and places.
Built in a git worktree off `main`, since the main checkout held the uncommitted work of #256.

**Open questions:** the fake Model's thinking time rounds to "0.0 s"; real Models take seconds, so one decimal stays.
The opened tiles (#258) still use the old words in places ("Calls per Turn", the queue form's "Queue Game pairs").
## 2026-12-14 — Compare in Final mix's look (#259, spec #207)

**Built:** Compare's choices as Final mix's buttons grouped under each Experiment, newest first; the toast "Keep at
least 2 to compare" when the second-to-last choice is removed; "How they played" as bar rows and "N things differ" as
Final mix's five-row table with "Technical details" closed under it, side by side; Final mix's warning box and words.
Product design §11.26 has the details.

**Why this way:** research design §33.12 and §33.21. Every setting, the full prompt and the address of #223 stay;
only the look and the words follow Final mix. The settings model (`setup.ts`) now says which settings are Final mix's
plain rows and which are technical, so the table and the heading's count read one list.

**Surprises / problems:**

- Final mix's examples are short ("GPT, with tools"); the real setup names ("native-bare-v1") do not fit its 130px
  name column, which first cut them off with an ellipsis in the browser. They now wrap.
- The panes' headings exist before the results load, so a test that looked for the warning right after finding its
  pane failed; it now waits for the warning itself.
- Final mix's Tools phrase ("7 of 9, including see the board and test a move") picks the two Tools its story needs.
  A rule has to pick them for any set: the first two after "Play a move" in the Tool server's order.

**AI-assisted development notes:** `/implement` with `/tdd`: `ComparePage.test.tsx` was rewritten red first through
the rendered app (MSW, by role and label), then made green; the full frontend suite and lint pass. The page was
checked in the browser at 1440×900 against the local API, with the results stubbed in the page, since the local
database had no finished Game. The work was done in a separate worktree because the main checkout held #256's
uncommitted work.

**Open questions:** whether the fifth choice should also be refused with a toast rather than #223's sentence; the
ticket decided only the removal.
## 2026-12-14 — Home in Final mix's look (#256, spec #207)

**Built:** Home's result on the background with no panel (Final mix's hero grid), a pulsing "Live now" dot, the
headline as the page's 30px h1 by the Model's display name, the quoted words under it, "Watch the game" and "See the
match", and the board in the large frame at `min(46vh, 430px)`. "Your experiments" with a plain "New experiment"; cards
with a badge per Agent on its Model's solid fill, the match score at the right, the name and one line of progress.
Product design §11.23 has the details.

**Why this way:** research design §33: Final mix's layout and words at the app's sizes. Final mix's headline names a
Model ("Llama 3.3 played Qe7"), which is only unambiguous when the two sides play different Models; with one Model on
both sides the headline falls back to "White" / "Black", as the Game viewer's short names already do. The headline
became the page's h1, so the hidden "Home" h1 only stands in while there is no headline (loading, a load error).
`standingText` became `standingOf`, which says whether it is a score or words, so the card shows a score in the
scoreboard font and words in small muted text instead of guessing from the string.

**Surprises / problems:**

- Final mix's "Game 7 is live" needs a Game number the Experiment list does not serve; computing it from the counts
  (finished + aborted + 1) is right only while the queue runs an Experiment's Games in order. "A game is live" was
  chosen instead (research design §33.14, as built).
- The App test "reaches the Home screen from the navigation" looked for an h1 "Home"; with the headline as the h1,
  Home's h1 says "No game has been played yet" once the data is in. The test now names each screen's h1.
- jsdom drops a `var(...)` colour from the computed style, so the badge test reads the style attribute.

**AI-assisted development notes:** `/implement` with `/tdd`: the new tests in `HomeFinalMix.test.tsx` were written red
first through the rendered app (MSW, by role and label), with Lineup-named Agents; the older Home tests and the Game
e2e test moved to the new words. A fixture missing `explanation_sentence_version` made the Game fail to parse, which
showed only as "heading not found": worth remembering when a whole describe block times out at once.

**Open questions:** Final mix drops the Agents' line, the result line and "Last Move" from Home; the setups are now
one click away ("See the match"). If the owner misses the setups on Home, a muted line under the quote would bring
them back.

## 2026-12-14 — The Game viewer's drawer in Final mix's look (#255, spec #207)

**Built:** the "Moves and details" drawer at Final mix's 440px with its own close button and a full slide-in; the
moves in a `34px 1fr 1fr` grid, the current one on Final mix's orange, the symbol key under them; "Technical details
of Qe7" right after the moves; a "Referee" group with "Show the best move" and, only for a Game with more than one
set, the Evaluation set choice; the Game summary closed; "Download PGN" last. Product design §11.22 has the details.

**Why this way:** research design §33.8, which keeps stories 26, 33 and 34 while taking Final mix's order. The two
closed parts share a small `Disclosure`, composed by the page. The review (`/code-review`, standards and spec in
parallel) moved the row grouping into `replay.ts` as `movesByNumber` with its own test, derived the symbol key from
`MOVE_CLASSES` instead of a second copy of the symbols, put a `Term` on "inaccurate", and replaced `display: contents`
on the rows with a subgrid, since `contents` drops the list-item role in WebKit.

**Surprises / problems:**

- The move buttons keep their names "1. e4" for screen readers and the tests while the grid shows the number once.
  The number is screen-reader text inside the button, and the space after it had to sit outside that text: the
  accessible name computation drops a trailing space inside a hidden span, which gave "1.e4".
- The Turn statistics' label became a `Term` (a button inside a `<dt>`), so Testing Library's `getByText`, which reads
  an element's own text nodes only, no longer found it; the test reads the `term` role's text instead.
- Final mix's key names only the three classes of its example game; the drawer names all five symbols the app uses.

**AI-assisted development notes:** `/implement` with `/tdd`: the new drawer tests in `GameViewerFinalMix.test.tsx`
were written red first through the rendered app (MSW, by role and label); the older viewer tests moved to the new
words (the closed summary is opened first). The drawer was checked in the browser on the fake-Model e2e stack, and
the Game e2e tests pass against it.

**Open questions:** the Referee group appears only once an Evaluation set exists, which the ticket's wording ("a
Referee group: the best-move switch, off at first") does not say; recorded as built in research design §33.8 for the
owner to confirm. A Turn without a Move is titled "Technical details of Forfeit". Home's preview is #256.
## 2026-12-14 — Lazy charts preloaded in the frontend tests (#270)

**Built:** six test files now preload the chart modules that their screens load with `lazy()`:
`WinningChancesGraph` in the four Game viewer files, and `WhoIsAhead` and `PlayQuality` in the two results files.
The kingsturn-ui skill's Tests section states the rule.

**Why this way:** a full `npx vitest run` failed a few tests now and then, on `main` too. They were always tests
waiting with `findBy…` for a chart, and they always passed alone. Each was the first test in its file to draw a chart
behind an inner `lazy()`. Even on an idle machine it took 1.3–1.5 s against about 0.2 s for the tests after it, all of
it spent transforming Recharts. Under a full parallel run that crossed the 5 s budget. The Game viewer files already
preloaded `@/features/games`, but that loads only the feature, not the chunks it loads lazily itself. Preloading in
`beforeAll` (`hookTimeout` is 30 s for exactly this) moves the cost out of the test. Raising the `findBy…` budget
would only hide the next slow import. `ExperimentGames.test.tsx` already did this for `MiniMatches`.

**Surprises / problems:** the flake looked like it came from #255's new tests, because one of the failures was in the
file that ticket extended. Running `main` on the same machine showed the same failures, which ruled that out.
Afterwards, three full runs in a row passed, against two failures in two runs of `main` just before.

**AI-assisted development notes:** found while implementing #255 and proposed as its own session, then done in the
same session at the owner's request. The per-test durations from `--reporter=verbose` confirmed the cause before any
change.

**Open questions:** none.

---

## 2026-12-14 — The Game viewer in Final mix's look (#254, spec #207)

**Built:** the scoreboard as Final mix's slabs (edge to edge under the top bar, solid Model fills, the display name
in 56px Barlow, "White, <setup>" under it, the side not thinking dimmed); Final mix's grid with the Agent panels
centred beside the board, headed "Move 8, thought for 3.9 s" or "Move 8, thinking" with three bouncing dots; the
steps as a timeline with what each Tool answered under its step and the Move last in bold; the dock with "Move 7:
Llama plays Qe7", how far behind the real game the viewer is, and round icon buttons; the strip as two lanes with a
piece and the short name, a block per step and one for the Move, an illegal try hollow in `#ff8a80`; the verdict
with "Referee's verdict", "GPT-4.1 mini played better", whole-number Accuracies that count up, and the story of the
game in Final mix's look on Recharts; the referee's review as "Checking 17 moves". Product design §11.21 has the
details.

**Why this way:** §33.4–§33.7 and §33.16. A step is now described in two parts (`describeStep`: what the Agent did,
what the Tool answered), with the old one-sentence form kept for tooltips and tests; the Move's own `submit_move` is
no longer a step before it but the bold last step, built from the Turn's outcome, so the timeline and the strip end
the same way under both tool-call protocols.

**Surprises / problems:**

- `100vw` includes the scrollbar, so a full-bleed slab would make every scrolling page (the Experiment) scroll
  sideways by a few pixels. The shell clips its horizontal overflow instead.
- The page's top padding had to go only where a slab is: the shell drops it when its content has a
  `data-full-bleed` element (`has-data-full-bleed:pt-0`), so the scoreboard needs no negative margin tied to the
  shell's padding.
- Final mix colours the whole story in GPT's colour because GPT led its example game; the app fills above the
  baseline in White's colour and below in Black's, two areas cut at zero, which reads the same for any game.
- The illegal try's `Term` in the strip's caption is a focusable button between the strip and the "Show the verdict"
  button, so the keyboard test steps back over it.

**AI-assisted development notes:** `/implement` with `/tdd`: `GameViewerFinalMix.test.tsx` was written red first
through the rendered app (MSW, by role and label), then `describeStep`, `agentFill`, `modelShortName` and the
count-up start as unit tests; the older Game viewer tests were moved to the new words.

**Open questions:** Home's preview (#256) still says "… is thinking…"; the drawer is #255. The verdict's h2 is 20px
(the app's h3 size), because a 24px h2 would not fit the 144px dock beside the story.

---

## 2026-12-14 — The board and thumbnails in Final mix's look (#253, spec #207)

**Built:** the Game board in Final mix's blues with 10px corners, no coordinates and no yellow last-move squares
(the Move mark is the only highlight); an illegal try as a red line with an X, drawn by our own overlay instead of
the library's arrow; a 550ms slide in Final mix's easing, a 28% ghost for 1.7s and a captured piece fading over
300ms, all shorter by the playback speed and off under reduced motion; Final mix's frames on the Game viewer
(`board-frame`) and Home (`board-slab`); and `BoardThumbnail`, a 52px SVG of a position drawn from the FEN, in the
closed Games tile. Product design §11.20 has the details.

**Why this way:** §33.17 and the ADR-0014 amendment: a picture of a position needs none of the board library, so the
overview keeps its light first load; a test renders the overview with react-chessboard mocked and proves it is never
imported. The captured piece is named by replaying the move with chess.js, which also knows the en passant square.

**Surprises / problems:**

- react-chessboard writes the slide as an inline `transition: transform Nms`, so its easing can only be changed by a
  stylesheet rule with `!important` (`[data-board] [style*='transition']`).
- jsdom has no layout, so the library never starts a slide in a test: the duration is read from `slideDuration`, and
  the existing playback test still proves the pieces arrive.
- `toHaveStyle` cannot compare a `var(...)` value in jsdom; the tests read the element's inline style instead.

**AI-assisted development notes:** `/implement` with `/tdd`: the board tests (`GameBoard.test.tsx`), the replay's
captured piece, the frames and the thumbnails were written red first through the component and the rendered app.

**Open questions:** the Games tile's layout around the thumbnails (two latest mini matches, the endings in words)
is #257's; Home's board size is #256's. The board's screen-reader caption still says "Illegal move attempts": a
caption cannot hold a `Term`, so it keeps the exact term.

---

## 2026-12-13 — Model display and short names (#252, spec #207)

**Built:** each Lineup Model has a display name and a short name in `LINEUP`; `GET /api/models` and every Agent
reference that names the Model serve them, `null` outside the Lineup. The frontend names Models and Agents through
one helper (`shared/lib/modelNames.ts`) and a `ModelName` part that keeps the deployment name in a tooltip; Models
gained a Deployment column. Product design §11.19 has the details.

**Why this way:** §33.6 kept the names in the backend so no frontend list drifts from the Lineup. The names are
looked up in the HTTP adapter from the injected Lineup, so a test that passes its own Lineup gets its own names. The
Agent references were not given the setup's name: an Agent's name is `<deployment> · <setup>` by construction
(`agent_name`), so the frontend reads the setup from it and shows any other name unchanged.

**Surprises / problems:**

- Both characterization goldens (`experiments_slice_one.json`, `game_every_field_family.json`) gained the two
  fields: the change is additive, and the Game's unpriced Black shows the `null` names of a Model outside the Lineup.
- Most screens did not need touching one by one: the mini matches, pairings, graphs and findings all name an Agent
  through `findings.shortName`, so changing it changed them all.
- The Game viewer's scoreboard showed the raw Agent name as the setup until the Experiment loaded, which put the
  deployment name back on screen; it now falls back to the setup read from the name.
- The test fixtures' Agents use made-up Models (`gpt-test`), now with `null` names, so their screens keep their
  text; the ranking fixture uses the real Lineup's names and its tests read the display names.

**AI-assisted development notes:** `/implement` with `/tdd`: the HTTP API tests and the rendered-app tests (Models,
Spending, the new-Experiment form, the ranked scoreboard, the Game viewer) were written red first.

- The review caught that `Term` says "Exact term" before anything it holds; a deployment name is not a glossary
  term, so `Term` now takes the word before it ("Deployment name"). It also caught helpers for the short name and
  the badge letter that no screen used yet (CODING_STANDARDS GEN-6); they were taken out until a screen needs them.

**Open questions:** the sentence-case pass of §33.3 covers the words this change added; each screen's remaining
words are rewritten by its restyle ticket (#253–#262). The Game queue's running Game still names its Agents by name
only, so the queue line shows the deployment name until `GET /api/queue` gives the Model's names too.

---

## 2026-12-13 — Final mix's tokens, shell and controls (#251, spec #207)

**What was built:** the look every screen stands on, taken value by value from Final mix (research design §33,
review tables T, S and B). Panels have Final mix's border (white 15%) and 22px padding, sit 20px apart, and a panel
that opens something lifts 4px with a lighter fill and border. The page is up to 1520px with 28px each side (1384px
of content at 1440px), and `Page` no longer wraps a whole screen in one glass panel. The current page is a 10px
rounded item with an orange outline on orange 22%, under Final mix's own line icons at 16px. The main button is Final
mix's orange, a selected choice (`aria-pressed`) is white whatever the button's variant, the switch is 42×24 with a
white knob, inputs have a 12px radius, and every focus is a 3px outline 2px away. New shared parts: `Range` (a slider
with a word under each end), `Warning` (Final mix's warning box, a note) and a toast (`ToastProvider`, `useToast`)
announced as a status. Model fills and their text colours are tokens, the same in both themes (§33.5). The light
theme maps each part as §33.13 says. Queue words are in sentence case ("Stop after the current game").

**Why this way:**

- **A focus utility instead of rings.** The first build drew focus as a 3px orange ring at 50% with no gap, written
  out on 25 elements. Final mix has one rule for all of them, so the app now has one too: `:focus-visible` in the
  base layer for elements with no class, and `focus-outline` (more specific than `outline-none`) for the controls
  that hide the browser's own. A card whose covering link has the focus is outlined as a whole.
- **Selected is a state, not a variant.** Screens chose `default` (orange) for a pressed toggle; making `aria-pressed`
  white in the button itself fixes every toggle at once and keeps the look tied to what a screen reader hears.
- **The toast's live region is always on the page,** empty between toasts, so a screen reader announces each new
  one; a region added together with its text is not announced reliably.
- **Tests pin the values, not pixels.** jsdom draws no CSS, so the token test reads `index.css` and checks each of
  Final mix's values and each Model fill's contrast (WCAG formula, at least 4.5:1); behaviour (the slider's name and
  ends, the toast's status, the page without a wrapping panel, the warning as a note) is tested through the DOM.

**Surprises / problems:**

- **Final mix's off switch is faint** (white 19% on the dark page, about 1.9:1). The white knob carries the
  contrast (6.1:1 over the brightest glow), so dark keeps Final mix's track; light needed black 50% to pass 3:1.
- **A panel's padding was set screen by screen** (`p-4` to `p-6`); every panel now uses 22px.
- Screens that sat inside the page's panel (AI setups, Compare, Models, Spending, the Experiments list) now stand on
  the background until their own tickets (#259, #260, #262) give their blocks panels.

**AI-assisted development notes:** the values came from the prototype's CSS, not its screenshots; one inline script
failed on a template literal and wrote nothing, after which the edit was redone with the Edit tool.

**Open questions:** none new; Llama's orange beside the main button's orange stays with the final check (#264).

## 2026-12-13 — The final check of every screen (#225, spec #207)

**Built:** no new screen; a check of the whole redesign against its 80 user stories and "Final mix", and the fixes
it called for. The app ran in a separate Compose project on the fake Model (no tokens spent), seeded through the
API with a three-Agent Experiment, an AI setup that asks for an Explanation, and Game pairs watched live. Every
screen was captured at 1440×900, 1366×700 and 900×700 in both themes. Three stories did not hold and were fixed:
Home's board was too large for 1366×700 (35); numbers never counted and bars never grew (77); and Compare's
differing rows were read as one word, "Toolsdiffers" (79). Home also downloaded the chart library without drawing
a chart: the verdict's graph is now loaded with the verdict, and Home's first load fell from 364 kB to 256 kB.
The unused Tabs component and sidebar tokens went.

**Why this way:**

- Numbers count when they change, not when a screen opens (product design §11.17). The story asks for motion "so
  that I notice what changed"; a count on every page load shows wrong values for most of a second and has a screen
  reader read them. A match score after a Game ends is the number that changes in front of the reader.
- The count steps in whole points, so a win never passes "½", which reads like a draw.
- Contrast was measured, not estimated: each text hidden, the screenshot sampled behind its box, and the darkest
  ratio over the lightest background pixel kept. That treats glass over a glow honestly, which a token pair cannot.

**Surprises / problems:**

- The first contrast run flagged most buttons at 2:1. The cause was the measurement: buttons have
  `transition-all`, so hiding their text faded it, and the screenshot caught half-visible letters as
  "background". With transitions off, every app text passes AA in both themes; only react-chessboard's
  coordinates (about 2.3:1, its default colours) do not.
- jsdom's `requestAnimationFrame` hands callbacks a clock that is not `performance.now()`'s, so a count timed
  from `performance.now()` started at a negative progress and showed "-2". The count now times itself from its
  first frame.
- jsdom also drives `requestAnimationFrame` from the timers that the polling tests fake, so a count never ended
  there. Tests now run with reduced motion by default, which also matches what they assert: the settled screen.
- The Vite dev server in Docker on Windows did not see edits to the mounted sources (no file events through
  the bind mount), so the running app was checked on a production build served by `vite preview`.

**AI-assisted development notes:** Claude Code drove the app with the Playwright browser tools, wrote the
contrast, motion and bundle measurements as page scripts, and compared screenshots with the prototype by eye.
The TDD skill shaped the three behaviour fixes (red outputs kept for the PR). The first contrast numbers were
wrong and looked plausible; a zoomed screenshot exposed them.

**Open questions:**

- Orange is Llama's colour and the dark theme's main-button tint; in the light theme the selected option is a
  white pill beside orange-tinted unselected ones. Left to the owner, with the screens to judge it on.
- The board's brown squares differ from the prototype's blue, and its coordinates miss AA contrast.

---

## 2026-12-13 — Compare gets its purpose (#223, spec #207)

**Built:** the Compare page, which had said "To come..." since v1, now compares 2 to 4 Agents from any
Experiments. A choice is an Agent in one Experiment (research design §26), written in the address as
`agent=<experiment id>.<agent id>`, so a comparison survives a reload and can be cited. The page first shows
"N settings differ" and a table of every setting (the Model, the three prompts in full, Tools by name, protocol,
Explanation, temperature, reasoning effort, the Turn budget, the opening suite), each differing row saying "differs"
in words. Then "How they played": finished Games, Accuracy, best or great moves, Illegal move attempts per 100 Turns,
model time per Turn and cost per Move. The title states who plays more accurately, by the same rules as the
Experiment tiles and the Game viewer's verdict. It needed no backend: `GET /api/experiments` already carries every
Agent's whole Harness version, and each Experiment's results carry the leaderboard and the head-to-head records.

**Why this way:**

- No Rating on the page at all, not even hidden: a Rating is fitted within one Experiment, so two from different
  Experiments share no scale (§12). Accuracy is the finding instead, because it is judged per Move by the Referee.
- Missing is not zero. A dash always says why: "not judged yet" while the Referee has the Experiment's Games,
  "price not known" when a model call had no price (the API sends `null` then, because an incomplete sum is not a
  cost), "not measured" otherwise.
- Prompts are compared line by line as wholes: a line another chosen prompt lacks is marked "≠". A two-sided diff,
  as on the AI setups page, does not extend to three or four prompts.
- "The opponents differ" compares the sets of Agents each choice finished a Game against. An Agent reused across
  Experiments is the same opponent, which is exactly what makes a cross-Experiment comparison fair.

**Surprises / problems:**

- The first version of the opponent warning fired for the most natural comparison of all: two Agents of one
  Experiment that played each other. Their opponent sets are {B} and {A}, so they "differ", although they met in
  the same Games. They now count as facing "each other".
- The prototype refused to go below 2 Agents with a toast that vanished; the acceptance criterion asks for
  explanations, not refusals, so too few, a fifth, an address with more than four and an unknown Agent each get a
  sentence that stays.

**AI-assisted development notes:** built test-first at the rendered-app seam (MSW), in parallel with #222 and #224
on one shared branch and worktree; each agent committed only its own paths.

**Open questions:**

- *Settled by the owner the same day:* differing opponents make the title neutral (research design §26). The
  careful-wording rules of spec #207 had only asked for "so far" below 5 Games and neutrality when a number is
  missing, so the first build still stated the finding beside the warning.
- "Few Games" counts finished Games; "so far" in the title counts judged Games. The two can disagree for a while
  after a Game ends.
- When an Agent's Turns all ended without a Move, the API sends a `null` cost per Move, which the page reads as
  "price not known"; the leaderboard row does not say which.

---

## 2026-12-13 — The remaining pages in plain words (#224, spec #207)

**Built:** the last pages of the redesign got the words of product design §11: "AI setup" for a Harness version on
screen (the top bar, the AI setups page, its comparison, the new-Experiment form), each Agent in the Experiments
list as "Model · AI setup", Models columns in plain words ("How it asks for Tools", "Last check"), error states that
say what to do next, an empty state on Spending that links to "Create an Experiment", field errors next to the
Spending cap and the Game pairs, and an estimate line that names both Spending caps and their spend. Two small shared
components carry it: `Term` (a plain word with its exact term in a tooltip) and `LoadError`.

**Why this way:** the spec's reader has basic chess and AI knowledge. "Harness version" is the right term for the
thesis and the code, but on screen it reads as jargon; the exact term must still be reachable, because the thesis
text uses it and the reader has to match the two.

**Surprises / problems:**

- No tooltip in the stack works by touch: Radix's tooltip opens on hover and focus only, and a tap on a button
  focuses it before it clicks it, so a naive "open on focus, toggle on click" opens and closes the tooltip in one
  tap. `Term` remembers that a pointer started the focus and lets the click decide.
- A sorting column heading is already a button, so it cannot hold a `Term` without nesting buttons. "Tier" keeps
  its name for that reason; the plain words went to the headings that do not sort.
- Showing an Agent as its Model and setup drops its stored name from the Experiments list. The name stays in the
  Experiment's "Agents and setups" drawer, so no ability is lost.

**AI-assisted development notes:** built test-first at the rendered-app seam, in parallel with #222 and #223 on one
shared branch; commits were built from a temporary index holding only this ticket's paths.

**Open questions:**

- *Settled by the owner:* "Spending cap" stays on screen rather than the prototype's "limit", for consistency with
  the Cost tile, the Spending page, the estimate and the glossary (research design §26).
- The buttons "New version from this" and "Export JSON" keep "version": an AI setup has versions. Judge in use.

---

## 2026-12-12 — Asking the Model for an Explanation (#222, spec #207)

**Built:** a Harness version setting, `explanation_sentence_version`, that adds Explanation sentence version 1 on
its own line after the system prompt (migration `0017`; every older version is `null`). The Agent loop and the
preview build the sent prompt with one function. The Harness form has a switch that also chooses `text`, a plain
warning that asking can change play, and the change list and comparison name the setting. A Game says per Agent
whether its version asks, and the viewer labels that reply text "Explanation". Both export formats moved to `/3`.

**Why this way:** a version stores *which* sentence it asks with, not a yes/no, so a later wording cannot change
what a stored version meant (ADR-0006). Keeping the sentence out of the stored `system_prompt` lets the comparison
show one setting change instead of an edited prompt, and lets the change list count it as one change. The form
leads to `text`, as the trial requires, but does not lock it: the spec asks for the sentence under both protocols,
and ADR-0007 leaves the protocol to the researcher. Research design §32 has the choices and what was rejected.

**Surprises / problems:** switching the Explanation on from a `native` source makes two changes (protocol and
Explanation), so the "you changed 2 things" warning fires at once. That is honest: the trial showed the protocol
itself changes what Models write, which is why §29 compares against a `text` baseline. The Game summaries in lists
did not carry the Harness version, so only the full Game serves the field (`GamePlayerResponse`), not every list.

**AI-assisted development notes:** built test-first at the two seams of spec #207: the HTTP API with the real
database and the fake Model (a real Fool's mate under the new version for "every Model gets the same sentence" and
"a missing Explanation costs no Strike"), and the rendered app with MSW. Two tests passed on their first run
because an earlier slice had already made them true; each was shown to fail by undoing that one line. Goldens and
the notebooks' sample bundle were regenerated; the only difference is the added field.

**Open questions:** none of its own. The no-tool-call reminder for `text` versions was settled separately
(research design §31: the block reminder); this ticket does not touch any reminder.

---

## 2026-12-12 — The pre-commit hook works in worktrees (#248)

**Built:** `scripts/check.sh` unsets `GIT_DIR` and `GIT_WORK_TREE` before it looks for the repository.

**Why this way:** the hook refused every commit from a linked worktree, saying that the API contract was stale. There Git
gives a hook `GIT_DIR`, and with it takes the current directory as the top of the work tree. After `cd frontend` the
generated files looked untracked. The fix is in `check.sh` and not in the one check, so a later check cannot meet it again.
`GIT_INDEX_FILE` stays, because it names what is being committed.

**Surprises / problems:** the check was right in a shell, in CI and in the main checkout, and wrong only where Claude sessions
work. `git commit --no-verify` would have hidden it.

**AI-assisted development notes:** found while committing #245. A script made real commits in a clone and in its worktree
(staged, `-a`, from a subfolder, stale and regenerated contract): 12 of 12 behaved as expected with the fix. In a worktree
without it, 5 of 6 were wrong.

**Open questions:** none.

---

## 2026-12-12 — The Game viewer's panels stay in place (#245)

**Built:** The match score's place and the place under the board have their full height before their content arrives.

**Why this way:**

- **The flaky test was right.** `a panel keeps its size while its Agent thinks` failed on `main` with a panel 12 px lower
  than at rest. The CI trace showed it was measured 20 ms into a 63 ms read of the Experiment's results. The scoreboard
  grew from 78 to 90 px when the score came. Waiting for the score in the test would have hidden a jump every reader sees.
- **Reserve the place, not the text.** A dash stands where the score will be, also when it cannot be loaded.

**Surprises / problems:**

- **A second jump behind the first.** On a slower machine the same test failed by 2 px: the strip of Turns is 94 px high
  and the verdict that replaces it 96 px. Before the first Turn that place was only 20 px high.
- **What headless tests cannot see.** Headless Chromium hides scrollbars. With them, the strip of a long Game was 10 px
  higher. Its rows now share one fixed height with the scrollbar; this was checked by hand, with scrollbars on.
- **A flaky test costs a deployment.** CD runs only after a green CI on `main`, so #219 was not deployed until the next merge.

**AI-assisted development notes:** The cause came from the trace in CI's Playwright report. Browser tests now hold back one
answer at a time and compare the panel's box before and after, so the jump no longer depends on timing.

**Open questions:** a verdict headline of three lines (a narrow window, or "… played better, but … won") still needs more
than the reserved 96 px. The Experiment screen's scoreboard also shows one small line until its score is loaded.
## 2026-12-12 — What you changed (#221, spec #207)

**Built:** While a new Harness version is made, a panel lists what differs from its source and warns from two changes on.

**Why this way:**

- **A reminder of the experimental method, not a rule.** Free choice of Tools gave up the ladder's "one step, one known
  change". The panel gives that back as information; a deliberate new direction may still change several things.
- **One rule for counting.** Each Tool, text and setting is one change. Choosing a preset can therefore count as several,
  which is right: the effect of two Tools switched on together cannot be separated.
- **Compared with the typed text of the limits,** not only with the last valid number, so an emptied field does not look
  unchanged.

**Surprises / problems:**

- **The seeded `native-bare-v2` would trigger the warning itself:** it raised the Illegal move attempt limit and changed
  the system prompt to match. Two changes can belong together, which is one more reason not to block.

**AI-assisted development notes:** `/implement`, tests first at the rendered app. Checked in the browser in both themes
and in a narrow window; no version was saved there.

**Open questions:** should a pair of changes that only make sense together count as one? Not for now: the form cannot know.

---

## 2026-12-12 — Tools chosen one by one (#220, spec #207)

**Built:** A new Harness version has a switch for every Tool, with the old Tool sets as presets. The list of Tools is
stored with the version and reaches the Tool server, the comparison, both exports and the analysis notebook.

**Why this way:**

- **The old experiments come first.** Before any code changed, the twelve Tool sets were captured: every definition a
  Model was offered and every Tool's answer in one position. The presets must match that file byte for byte, so
  "the refactor changed nothing" is a test, not a claim.
- **The list is the truth, the name is a label.** A Game offers the list. The name is kept because the thesis speaks of
  `bare` and `observe`, and it is stored so that a later preset cannot rename an old version.
- **One fixed order.** The order of the Tools is part of what the Model reads. It is never the researcher's choice, or
  two versions with the same Tools could differ for a hidden reason (research design §25).

**Surprises / problems:**

- **The rollout has a gap that no schema can close.** The previous release reads and adds versions on the new schema, but
  it cannot play a `custom` one. Such a Game would be aborted if that release claimed it in the few minutes both run.
- **A name that hides a difference.** With the Tool set as a row in the settings, two different custom choices compared as
  "custom" and "custom", unchanged. The comparison now lists the Tools instead.

**AI-assisted development notes:** `/implement`, tests first at the HTTP API and the rendered app. The form was checked
in the browser against the migrated local database; no version was saved there, because a version cannot be deleted.

**Open questions:** which single Tools are worth their own Harness version? `try_move` and `get_square_info` were the
reason for this change. Llama can only be compared on them under the `text` protocol.

---

## 2026-12-12 — Tool use in plain words, and cost (#219, spec #207)

**Built:** The tool-use tile is a heatmap with plain Tool names that lists every Tool the Agents were offered. Opened, it
adds each Agent's usual routine as a sentence with its share of the Turns. The opened cost tile shows the spend as a bar.

**Why this way:**

- **An unused Tool is a result.** The old heatmap only had the Tools that somebody called, so "never used" and "did not
  have it" looked the same. They now differ in every cell. The rules are in product design §11.11.
- **No API change.** The offered Tools come from the Tool sets the API already serves. #220 changes that source to
  the Harness version's own list; only `offeredTools.ts` has to follow.

**Surprises / problems:**

- **"Play" is not always a Move.** A Tool sequence has only names, so a Turn that ended in a Forfeit looks like one that
  ended in a Move. Earlier submitted moves are certain: a legal one would have ended the Turn.
- **The first closed heatmap broke the overview.** With nine Tools the page grew to 1115 px at 1440×900. jsdom tests cannot
  see that; a browser check with invented results did.

**AI-assisted development notes:** `/implement` with tests through the rendered app first. The recorded Games only used the
`bare` Tool set, so the heatmap was checked in the browser with invented results for two richer Tool sets.

**Open questions:** should the title compare only the calls before the Move? Today an Agent whose moves are often rejected
also "makes more tool calls".

---

## 2026-12-12 — Play quality: how and when play breaks down (#218, spec #207)

**Built:** The play-quality tile shows each Agent's move classes. Opened, it has three graphs side by side, each titled
with its finding: move classes, the Accuracy of every Game as dots, and Illegal move attempts by move number.

**Why this way:**

- **No API change was needed.** The Games list already has both Accuracies of every Game (#217).
- **The Accuracy graph tells about steadiness,** not about who is better: two Agents with the same average can be very
  different, and that is only visible per Game. The rules and their limits are in product design §11.10.
- **Colour alone was not enough for the lines.** The thesis compares several Harness versions of one Model, and a Model
  has only two tints. Lines of one colour therefore have different dashes.

**Surprises / problems:**

- **The average line is not the mean of the dots.** The served Accuracy is a mean over Moves, so a long Game counts more.
  The note under the title says what the line is.
- **A finding is a poor file name.** It changes as Games are added, so downloads keep the name of what the graph shows.

**AI-assisted development notes:** `/implement` with `/tdd` through the rendered app; the standard deviations in the title
tests were worked out by hand. The layout was checked in a real browser in both themes with 2, 4 and 12 invented Agents.

**Open questions:** should the gaps behind the titles come from the data (for example a bootstrap interval) before the
thesis quotes them?

---

## 2026-12-12 — Games as mini matches (#217, spec #207)

**Built:** The Games tile shows each Game pair as one small match, or one row per Game. The Games list of the API has
the final position, the ending, the Game pair and the Referee's judgement of every Game.

**Why this way:**

- **Pairs are read from the queue order,** not stored. Every pair ever queued is found, also in old Experiments. The
  numbers come from the whole Experiment, because a page of the list can end in the middle of a pair.
- **The same Agent is always on top.** Agents swap colours within a pair, so an advantage line from White's view would
  turn over between the two Games and hide who was really ahead. The rules are in product design §11.9.

**Surprises / problems:**

- **The list had to keep polling.** It stopped when the last Game ended, but the Referee needs minutes after that, so the
  lines would have stayed empty until a reload.
- **There are two pair rules now.** The Rating's bootstrap pairs a Game with the earliest one that fits; the screen
  pairs neighbours. They agree on every queued pair, and differ only for Games queued one by one.

**AI-assisted development notes:** `/implement` with `/tdd` through the HTTP API and the rendered app. The expected
Accuracies and Winning chances in the tests were worked out by hand from Lichess's formulas. The look was checked in a
real browser with 101 invented Games.

**Open questions:** should the Rating's bootstrap use the same pairs as the screen?

---

## 2026-12-12 — Ranked scoreboard for three or more Agents (#216, spec #207)

**Built:** With three or more Agents the Experiment screen starts with a ranking by Rating. Choosing two rows shows
their Games against each other. The head-to-head matrix is removed.

**Why this way:**

- **One pairing at a time.** An Experiment can have 16 Agents, which is 120 pairings. The matrix would need 16
  columns of long names; the ranking needs only a list. The rules are in product design §11.8.
- **Equal Ratings share a place.** The tile says "The top Ratings are level" in whole points, so a ranking that
  still put one of them first would contradict it.

**Surprises / problems:** with 16 Agents the names in the graph of all pairings ran into each other. Only a check with
the largest allowed Experiment showed it; with three Agents it looked fine.

**AI-assisted development notes:** `/implement` with `/tdd` through the rendered app. The local database has no
Experiment with three Agents that have played, so the look was checked in a real browser with invented answers
from the API.

**Open questions:** a Model has only two tints. Is a third needed if an Experiment compares many setups of one Model?

---

## 2026-12-12 — Experiment detail as tiles that open (#215, spec #207)

**Built:** One overview instead of four tabs: a scoreboard for two Agents, then five tiles titled with their main
finding. A tile opens to full size at its own address and closes back to the same place. Everything the tabs
showed is in the tiles, except Accuracy by Game phase and quality against cost, which stay in the API and the
Export bundle.

**Why this way:**

- **The titles are pure functions of the served numbers** (`findings.ts`), so the same Experiment always gets
  the same words, and a title can be defended in the thesis. The rules are in product design §11.7.
- **"So far" looks at the Agent with fewer Games.** Home looked at the leader's Games only, so a leader with 8
  Games over an Agent with 1 was stated as a fact. Both screens now use the same rule.
- **Results are read when a Game finishes,** not on a timer. The overview shows them all the time, and each
  read can refit the Ratings.

**Surprises / problems:**

- **Closing did not animate at first.** React renders the browser's Back at once, without a view transition. No
  component test could show it, because jsdom has no view transitions; only the real browser did. Deferring the
  shown tile solved it.
- **The tabs could end with a stale Games list:** its last poll could come just before the last Game ended. The
  cost already had a cure for this (#33), which the list now uses too.

**AI-assisted development notes:** `/implement` with `/tdd` at the spec's three seams. Looking at the built page
found what the tests had not asked for: an Experiment without Games said "Loading the score…" for ever.

**Open questions:** the closed tiles have room left, which #217–#219 will use for the mini matches, the move
classes and the Tool heatmap.

---

## 2026-12-12 — Home: the running Game or the latest result (#214, spec #207)

**Built:** A first page with the running Game on a small live board, else the latest finished Game, above the
Experiments with their score, progress and status. One new read, `GET /api/games/latest`.

**Why this way:**

- **The same playback as the Game viewer,** not a board that jumps with each poll. Otherwise Home would bring
  back the problem #209 solved. The board's drawing rules moved to one component that both screens use.
- **Nothing on Home polls for its own sake.** The Game queue is already polled while a Game runs; the latest
  Game, the Experiments and the scores are read again when the running Game changes. Home is the page most
  likely to be left open, and a poll there would keep the scale-to-zero API awake.
- **An aborted Game is not a "latest result",** because it has none (ADR-0016).

**Surprises / problems:**

- **The charts were downloaded by every page, and nobody had noticed.** #129 split them off, but the Results
  tab later imported them directly, and `use-sync-external-store`, which the tables need too, was placed in
  the charts chunk. The architecture page still claimed the split worked. The tab now loads on demand, and CI
  looks at the built page.
- **The only real Game is an Agent against itself,** so its Experiment has a finished Game but no score between
  its two Agents. The tile says exactly that.

**AI-assisted development notes:** `/implement` with `/tdd` at the spec's three seams. The test that mocks the
chart library failed before the fix, but it passed while the built page still preloaded the charts: only the
build output showed the second cause.

**Open questions:** when the next queued Game starts, Home switches to it at once, even if the last Moves of the
previous one were not shown yet. In practice the Referee's review lies between two Games.

---

## 2026-12-12 — The Referee's verdict and the story of the Game (#213, spec #207)

**Built:** The place under the board after a Game: "The referee is reviewing the game", then who played better
with both Accuracies, the turning point, and the Winning-chances graph with that Move marked. A button switches
back to the strip of Turns.

**Why this way:**

- **The verdict is derived in the frontend** from the stored Evaluation set (`verdict.ts`). It is a way to read
  recorded numbers, not a new metric, so the API, the Export bundle and the metric definitions stay the same.
- **The verdict waits for the playback's end.** Otherwise a live Game that ends while the viewer is three Turns
  behind would name the deciding Move before it was shown.
- **A failed read is its own state.** It was visible only in the drawer (left open by #212).

**Surprises / problems:**

- **The first real Game was the hard case:** gpt-4.1-mini as Black played slightly better (85.6 against 82.7) and
  lost by Forfeit. "Who won" and "who played better" really are two answers.
- **The waiting time was too short.** The viewer stopped asking after 5 minutes, but the Referee needs about 2 s per
  position, so a long Game would have said "reviewing" until a reload.
- **Recharts rebuilds every point when a prop changes identity,** so a focused point vanished on each ← / →. The
  test for the keyboard found it; the points now read the selection from a context.
- **Axis values were dark gray on the dark theme in every chart.** The generated chart component styles a class
  that Recharts 3 no longer uses.

**AI-assisted development notes:** `/implement` with `/tdd` through the rendered app. The tests could not see that
the name "Turning point" covered the curve; a look at a real 62-Turn Game did, and it got its own room.

**Open questions:** "played better" rests on Accuracy alone. With a Forfeit after a few Moves both sides have few
judged Moves, and a gap of 2 points says little. Should the verdict be worded more carefully below some count?

---

## 2026-12-12 — Agents face to face under a scoreboard (#212, spec #207)

**Built:** The Game viewer's final composition: a scoreboard, the two Agents on either side of the board, a
strip with one column per Turn, and a drawer with the move list and everything technical.

**Why this way:**

- **The shell gives a screen the window's height; the screen does not compute it.** The prototype subtracted
  fixed pixel sums from `100vh`. Here the app frame is a column as high as the window, the viewer fills what
  the bar and the footer leave, and the board is the largest square in its cell. A wrong estimate of the
  middle column's width costs some empty space, never a scrollbar.
- **Each panel shows its own Agent's last Turn,** not only the Turn in focus. Otherwise one side would be empty
  at any time, and the panels would not be "face to face".
- **The match score reuses the Experiment results** (`GET /api/experiments/{id}/results`), so no API change.

**Surprises / problems:**

- **The only real Game in the local database is one Agent against itself.** Its head-to-head said "1 : 1" after
  one Game, because every win of a self-play Agent is also its loss. The scoreboard now says "One Agent
  plays both sides".
- **Nearly every older viewer test broke at once,** since the move list moved behind a button. The tests now
  open the drawer as a user would; what they check did not change.

**AI-assisted development notes:** `/implement` with `/tdd`: the new behaviour was written as failing tests through
the rendered app, then built; the layout itself (no scrolling, steady panels, narrow window) is checked in
a real browser by the end-to-end tests, because jsdom has no layout.
`/code-review` found that the blocks of a Turn with about 15 steps shrank to nothing; more than 8 steps now
take a further stack in the same column. Left for #213: a failed read of the Evaluation sets is only
visible in the drawer until the verdict area exists.

**Open questions:** the scoreboard shows a live Game's result as soon as it is known, also while the playback is
still some Turns behind. Is that a spoiler worth hiding? To be judged in use.

---

## 2026-12-12 — Llama's one-Tool limit is recorded and checked (#232, spec #207)

**Built:** `LineupModel.max_native_tools` (Llama: 1), served by `GET /api/models` and shown on the Models
screen as "native (one Tool at most)"; a fourth probe in the model-access check that offers two native Tools.
A real check run ($0.0011) printed Foundry's `UnsupportedToolUse` refusal for Llama and `accepted` for the
OpenAI Models.

**Why this way:**

- **Shown, not enforced** (owner, research design §30): every new Harness version uses `text`, so the trap
  only opens by a deliberate `native` choice, and its Turns abort visibly with the Provider's message.
- **A number, not a flag:** "at most N Tools" says what the Provider allows and fits a future limit other
  than one; `null` means no known limit, not "unlimited".
- **The probe runs only after a native tool call worked.** A Model that rejects native tools altogether
  would fail it for another reason, and the table would blur two different limits.

**Surprises / problems:** the check that found "Llama accepts native tool calls" on 2026-12-03 was right
about the one thing it asked. A capability check needs a probe per claim the code relies on; "accepts
native tool calls" quietly became "accepts native Tool sets".

**AI-assisted development notes:** worked here at the owner's request instead of a separate session; issue
filed, linked to #207 and blocked by #211, and the branch rebased once #231 merged. Seams: the Models API,
the rendered Models screen (MSW) and `check_model` with the scripted fake Model.

**Open questions:** none.
## 2026-12-12 — One slow playback test took down the rest of its file (#234)

**Built:** No product change. The playback tests' `watch` helper (`GameViewerPlayback.test.tsx`) now jumps
from one due timer to the next (`vi.advanceTimersToNextTimerAsync`) and stops when no timer is left or its
fake-time budget is used, instead of advancing in fixed 50 ms slices.

**Why this way:** The file failed 13 of 15 tests in a full local run on Windows but passed alone and in CI.
Per-test durations, run alone, showed the cause: "shortens a Turn at 2× and 4×" watched 3 × 30 s of fake
time in 50 ms slices, 1,800 `act()` + re-render cycles, and took 13.5 s of its 15 s budget. Under the load
of 24 parallel test files it timed out. Its cost grew with fake time, not with what happened on screen;
stepping timer by timer makes it grow with the number of playback phases (13.5 s → 3 s; the whole file
37 s → 16 s). Timing assertions also got sharper: a "thinking" status is now recorded at the exact fake
millisecond it appears, not rounded up to the next 50 ms. Raising the timeout was rejected: it would only
move the cliff.

**Surprises / problems:** Why 12 *other* tests failed. Vitest marks a timed-out test failed but cannot stop
its async body, so the `watch` loop went on calling `act(() => vi.advanceTimersByTimeAsync(50))` while the
next tests ran. React warned "overlapping act() calls", the new tests' renders never committed, and
`openGame` found an empty `<div />` until its 5 s wait ran out. Then each of those failed the same way.
A single test over its budget looks like a broken file.

**AI-assisted development notes:** Diagnosed with the systematic-debugging skill: the cascade's error
("no figure named Board") pointed at the lazy chessboard chunk, but the first failure in the log and the
per-test timings showed the real cause in a different test.

**Open questions:** After rebasing onto #232, one of three full runs still failed that same test once (alone,
no cascade); the error was not captured and 8 further full runs passed. Under full-suite load the test still
takes ~8 s of 15 s (about 35 ms of render per timer step, ~25 steps per replay), so `watch` now also stops as
soon as a replay ends. If it fails again, the next step is fewer replays in that test, not a bigger timeout.
A helper that loops on fake time could also check that its test is still running, so a future timeout
cannot cascade.

---

## 2026-12-12 — The Explanation trial: asking is not enough under `native` (#211, spec #207)

**Built:** `kingsturn.adapters.providers.explanation_trial`, a by-hand script in the spirit of the
model-access check. It plays single real Turns (Agent loop, in-process Tool server, nothing stored) for each
Lineup Model, Tool set, position and *variant*, a variant being where a request for an Explanation is put
(system prompt, Turn message) and under which Tool-call protocol. Five paid runs, about $0.45 of the $3 the
owner allowed. Results in `experiments.md` ("Explanation trial"), the decision in research design §29.

**Why this way:**

- **Real Turns, not a probe.** A one-request probe (like the access check) would miss what happens after a
  reminder or a Calculate Tool call. Running `play_turn` itself meant the trial measured exactly the code
  that will play the Games, and it is what found gpt-oss's format loop.
- **Fixed positions instead of Games:** comparable cells, a mate-in-one to see whether the words match the
  play, and a cost of fractions of a cent per Turn.
- **Raw responses kept per Turn.** The first run said "0 of 72" and I did not trust it until the bodies
  showed `content: null` / `""`. The second run was paid for that check alone; it is worth keeping the raw
  bodies from the start next time.

**Surprises / problems:**

- **The planned design did not work.** §24 assumed one sentence in the system prompt would do. Under
  `native` no Model wrote a word beside its tool call, whatever we asked; only gpt-4.1-mini gave in to a
  forceful wording, and then mixed fake tool-call syntax into its prose. Under `text` all three explained
  almost every Move. The protocol, not the wording, decides it: a native tool call is a separate channel
  the Models treat as the whole answer, while the `text` protocol's "You may write text before the block"
  invites prose.
- **Llama on Foundry accepts only one native Tool.** The model-access check (#15) had concluded "Llama
  accepts native tool calls"; true, but its probe offered one Tool. Every Tool set above `bare` is refused
  with HTTP 400. A one-request check can only confirm what it asks about.
- **gpt-oss slips into its own tool-call format under `text`** (the `<|channel|>commentary to=…` tokens it
  was trained on), then loops on empty replies until the model-call limit forfeits the Turn. A reminder that
  shows the block cured every slip in run 5 but moved the Explanation off the Move's reply.
- **The Explanations are confident and often wrong:** checks that are not there, a FEN misread aloud. Llama,
  which wrote the longest texts, never found the mate in one (0 of 24); gpt-oss, the tersest, found it 19 of
  22 times. Length of the explanation and quality of the play look unrelated, if anything inverse.

**AI-assisted development notes:** `/implement` with `/tdd` at the agreed seam (`run_trial` and its table,
with the scripted fake Model and the real Tool server), 13 tests. The owner approved every spend: about $0.10
for the first run, then a $3 budget "to figure out how". Two of my first-draft numbers in the docs were
wrong (a total and a Turn count) and were caught by recounting from the saved Turns before committing; the
two-axis `/code-review` then caught a third, "0 of 144 Moves", which counted Turns (it is 0 of 120 Moves).
That review also asked for ADR-0037, the per-Model cost table, and one shared `foundry_client` builder for
the app and the two by-hand scripts.

**Decided afterwards, same day:** the owner asked why not `text` for all three, and chose it for every new
Harness version (§30), with Llama's native limit only shown on the Models screen. On the trial's data all
three pass ADR-0007's `text` gate (Malformed blocks 1.7%, 0.7%, 0%), a check I had not thought to run until
the question came. The owner left the reminder to me: `text` versions show the block (§31), because a format
Forfeit costs a Game for a reason that is not chess.

**Open questions:**

- Does the `text` protocol itself change move quality against `native`? The trial cannot say; the `text`
  baseline Harness version (§29) and ADR-0007's gpt-4.1-mini `native` vs `text` Experiment will.
- Does the example move `e4` in the block reminder nudge Models toward e4? It only appears after a failed
  tool call, but it is worth watching in the first `text` Games.

## 2026-12-11 — What a Model said and did, in plain words (#210, spec #207)

**Built:** The API serves each model call's `reply_text` and `reasoning_text`. The Game viewer shows, for each
Turn, the Model's words ("Reasoning", "Message") above its steps, one plain sentence per tool call with the
Tool's answer, and moves the raw trace and the statistics behind "Technical details". A Turn with words now
reaches the playback's `reason` phase, which #209 built but could not reach.

**Why this way:**

- **The words are read, not stored** (research design §28). The raw response already holds them, so a
  parser on the read side gives old Games their words with no migration. It lives with the Foundry client
  in `adapters/providers/reply_texts.py`, because it knows the chat-completions shape, and the persistence
  read side calls it. It is lenient where the client is strict: an odd stored body gives no text, so one
  bad row cannot break reading a Game.
- **The steps are worded in the frontend** (`features/games/steps.ts`) from the Tools' result texts, which
  are part of the Tool set version and so cannot change under a stored Game. A result in an unknown shape
  still gets its step, without the answer.

**Surprises / problems:**

- **The fake Model's raw response was not a chat completion.** It wrote a flat `{"content": …}` body that no
  Provider sends, so the new parser read nothing from it. The fake now writes the body the Foundry client
  receives; the golden Game JSON changed with it, in its raw responses and the two new fields only.
- **One long fake-timer `elapse` covers one playback phase only:** the next phase's timer starts after React
  renders, so a test that skips several phases in one step lands too early. The new test elapses per phase.

- **The pre-commit hook refused any commit that changes the API.** `check_api_contract.sh` compared the
  regenerated client with HEAD through `git status`, so a contract regenerated and staged for the commit
  counted as stale. It now compares with the index; in CI nothing is staged, so CI checks the same thing.

**AI-assisted development notes:** `/implement` with `/tdd`: parser, read-model contract (both adapters),
API, then the step wording and the viewer, each red before green. `/code-review` (standards and spec agents)
found an `as` cast (the argument reader is now shared with `replay.ts` and needs none), optional read-model
fields that would hide a forgotten value, "Message" missing from `CONTEXT.md`, `try_move` and game-state
answers cut short, and Illegal move reasons that still spoke to the Model ("your bishop", "Add the origin
file…"); a step now retells them for the reader ("its bishop"). Kept on purpose: the parser stays lenient
and separate from the Foundry client's strict Pydantic schema, because receiving must reject a bad body and
reading must never fail on one.

- **Under the `text` protocol the tool call is inside the reply text,** so a Message would have repeated
  the block the steps already show. The reply text is now only the words before the block (research design
  §28): the block is the call, and anything after it was cut off from the conversation, so the Model never
  "said" it. The protocol comes from the Agent who played the Turn; under `native` the reply stays whole.

**Open questions:** none for now.

---

## 2026-12-11 — Moves play one at a time, with an arrow (#209, spec #207)

**Built:** Paced playback in the Game viewer. Each stored Turn plays as thinking, one step per tool call,
then the Move, at least 2 seconds per Turn at 1×, however many Turns one poll brings. Pause, step, 1×/2×/4×,
"N Turns behind the real Game" and "Jump to live" steer it; a finished Game opens at its end and replays
from the start. A Move leaves a ghost, a solid arrow in its Model's colour that stops at the square's edge,
and a pulse. Each Turn states its real thinking time, and a Forfeit or an aborted Turn ends in a sentence.

**Why this way:**

- **The phases are a pure module** (`playback.ts`: state, durations, `advance`, `pause`, `stepBy`…) and one
  hook runs its timer. The timer is armed once per phase, so a poll that brings new Turns does not restart
  the phase under way.
- **Only the Move being played slides.** react-chessboard slides every piece whose square changed, so a jump
  of three Turns would slide three pieces at once, the very problem of the ticket. A jump now appears at once.
- **The arrow is our own SVG over the board,** not react-chessboard's arrows, which cannot stop at a
  square's edge, draw themselves or carry a white outline.
- **Reduced motion is read in JavaScript,** because a CSS variant cannot switch off react-chessboard's slide.

**Surprises / problems:**

- **Testing Library hangs under a fake `setTimeout`.** Its async wrapper waits on `setTimeout(0)` and only
  advances Jest's fake timers, not Vitest's. The playback tests use `fireEvent` and `vi.waitFor` with a 1 ms
  interval instead of `userEvent` and `findBy…`; the UI skill now says so.
- **Two old polling tests asserted the jump to the newest Move,** the behaviour this ticket removes. They now
  check only the polling; the playback tests check what is shown.
- **The `reason` phase cannot be reached yet:** no Turn has text until #210. Its rule has a unit test.

**AI-assisted development notes:** `/implement` with `/tdd`. The playback tests were written first against
the rendered app and failed for the right reasons before the code. The browser test samples, on every
animation frame, how many pieces carry react-chessboard's slide transform. `/code-review` (standards and spec
agents) found: animations that did not shorten with the speed (at 4× the slide outlasted the `move` phase;
they now divide by the speed through `data-speed`), a `reason` phase that would have hidden the steps once
#210 reaches it, `as` casts, unnamed arrow geometry, two helpers written three times, and a screen reader
flooded during autoplay (the "Showing move" announcement now speaks only while paused, and the step list
is not announced). The `reason` phase stays although nothing reaches it yet: the ticket names it as a phase.

**Open questions:** Should the move list hide Turns the playback has not reached yet? It shows them now, so any
Turn can be chosen, but it reveals the next Moves while watching.

---

## 2026-12-11 — The new look and the top bar (#208, spec #207)

**Built:** The groundwork of the redesign. The app opens dark, and a switch in the top bar chooses light, dark or
system. Glass sits over stronger blue and orange glows. The three fonts are bundled. Buttons are glass pills. Each
Lineup Model has a colour token with a lighter tint. A slim glass bar replaces the header, and the Game queue opens
from it on every page. The screens keep their content.

**Why this way:**

- **The theme is set before the first paint.** A small script in `index.html` reads the stored choice and sets the
  `dark` class before any CSS is drawn, so a light-theme reader never sees a dark flash. It repeats a few lines of
  `theme.ts`. A test runs that script against those functions, so the two cannot drift apart.
- **The dark tokens moved from a media query to a class.** "System" is still one choice, but the app now decides.
  shadcn's chart component already used `.dark`. The light tokens stay the first `:root` block, because chart
  exports read their colours from it.
- **The queue is a menu in the bar.** Its whole status does not fit in a 56 px bar, and in a narrow window it
  would push the pages out. The bar shows the state in a word ("Held · 2 queued"). A held queue has a warning edge, so it
  is seen without opening it. The menu holds the running Game, the reason and Stop / Resume.
- **Fonts come from npm (Fontsource).** They are bundled into the build, so no page loads a font from another
  site. The prototype loaded them from Google Fonts.

**Surprises / problems:**

- **The prototype's soft text failed AA on glass.** Over the middle of the orange glow, muted text on a glass
  button reached only 4.4:1. Lightening it to the prototype's own `--soft` colour gave 5.0:1. Contrast was
  measured against the lightest real background, the middle of a glow, not the plain page.
- **A lighter tint cannot reach 3:1 on a light page.** The tints in the light theme reach 2.1–2.4:1. A tint is
  used only for a second Agent of the same Model, whose setup name is always shown next to it, so colour is
  never the only cue.
- **The owner changed the light theme after seeing it.** The faint light glows looked timid, so they are now
  as bold as in dark. Royal blue gave way to white primary buttons and the dark theme's orange for secondary
  ones. The bold blue glow then pulled muted text down to 4.1:1 and the orange marks to about 3:1, so both
  were darkened. This overrides §9's royal-blue accent; §11.1 records it.
- **In the dark theme the two lightest tints were too alike.** gpt-4.1-mini's and gpt-oss's tints differed by
  ΔE 13.9. A slightly more violet blue tint gave 16.1.

**AI-assisted development notes:** `/implement` with `/tdd`. The `dataviz` skill's validator checked the Model
colours, and a small script measured text contrast on glass over the glows. The prototype was the reference for
values, and the docs for decisions. `/code-review` (standards and spec agents) found a Model-colour helper that
nothing used yet (removed: the tokens stay, and the first screen that colours Agents adds the mapping), `as`
casts in a test fake, glass panels defined but not used (every screen's content now sits on one), and a held
queue that looked like the selected page (now a warning edge).

**Open questions:** In a narrow window the page names hide and only the icons stay, as in the prototype. §11
rejected icon-only navigation; is that acceptable below laptop width?

---

## 2026-12-10 — The UI redesign is agreed, before any code

**Built:** No product code. The owner used the app and found it generic and hard to follow. Two interview rounds
and a clickable prototype settled what changes: product design §11, research design §24–§26, and the prototype in
`docs/thesis/prototypes/`.

**Why this way:**

- **Pictures before questions.** Each round came with a page of drawn options, some of them animated. The owner
  could point at a look instead of describing it.
- **Three compositions of the same five screens.** Palette, buttons and content were fixed first, so the choice
  was only about composition. The owner chose a mix of all three.
- **Tools can now be picked one by one.** This reverses a decision of §6. The old Tool sets stay as presets, and a
  warning replaces the protection that fixed sets gave.

**Surprises / problems:**

- **"Both colours move at once" was not an animation fault.** The viewer polls every 2.5 s, but a model call took
  about 0.7 s, so several Moves arrived together.
- **"Only one Tool" was the Harness.** Both seeded versions use `bare`. Eight more Tools exist and no seeded
  version offers them.
- **There was no thinking to show.** gpt-4.1-mini had answered with the bare tool call. Showing a reason means
  asking for one, which changes the Harness and may change the play (§24).

**AI-assisted development notes:** `/grill-with-docs`, with the design skills for the prototypes. Screenshots at
several window sizes caught overlaps that the code did not show.

**Open questions:** Llama's colour and the main buttons are both orange. Is that confusing in daily use?

---

## 2026-12-10 — Price table v2: the prices are verified (#204)

**Built:** Price table v2, with Azure's list prices for the three lineup Models. New model calls use it.

**Why this way:**

- **The price API, not the pricing page.** It names the exact meter, region and unit, so the check can be
  repeated. The meter depends on the deployment type; all three deployments are Global Standard.
- **A new version although no price changed.** v1 records what was known when its costs were stored.
  Setting it to verified would rewrite that history.

**Surprises / problems:** The approximate prices were exactly right. What was missing is caching: Azure bills
repeated gpt-4.1-mini input at a quarter of the price, from 1,024 prompt tokens on. KingsTurn prices it in
full, so such costs are upper bounds (`experiments.md`). The baseline Game was far below that length.

**AI-assisted development notes:** `/tdd`; a subagent read Azure's caching documentation.

**Open questions:** Should cost per Move use the billed price, with the cache discount, or the list price? The
discount depends on the Provider's cache, not on the Model's play.

---

## 2026-12-10 — Browser end-to-end tests, the last open item of the v1 spec (#202, spec #14)

**Built:** Two Playwright tests. One queues a Game pair and watches a Game live until checkmate; the other
replays a finished Game with ← / →, its Illegal move attempt, a raw request and the Referee's judgement.
They run in CI and with `scripts/e2e.sh`, against a Compose stack in which only the Model is a fake.

**Why this way:**

- **Every ticket of the spec was closed, but the spec was not done.** Before closing #14 its text was read
  against the repository. Its testing section asked for these tests, and no ticket had been cut for them.
- **The fake Model lives with the tests.** A setting such as "use a fake Model" in the product would be one
  wrong variable away from an Experiment full of invented Games. The test stack starts another entry point
  (`backend/tests/e2e_app.py`) from the `dev` image; the runtime image does not contain it.
- **The Game is Fool's mate.** It is short, its result is known without the code under test, and 2. g4 is a
  Blunder at any search depth, so the test can use the real Stockfish with a short search.
- **The test watches the pair's second Game.** It waits for the first one, so the viewer is always open
  before the Game starts, and the test never races the worker.

**Surprises / problems:** The first test takes 30 to 55 seconds on the owner's machine. The evaluation
looked like the cause, so the stack searches 50,000 nodes instead of 1,000,000, but the next run was no
faster. Measured afterwards: a Game takes about 8 s to play and 0.4–4 s to evaluate, while the Vite dev
server needs almost 30 s for its first page after a fresh start.

**AI-assisted development notes:** `/tdd`. The first test was red with no Model behind the stack; the second
with the fake's illegal attempt switched off.

**Open questions:** none.

---

## 2026-12-10 — CD releases only what CI verified (#45)

**Built:** CD now starts from a successful CI run on `main` and deploys the very images that run built and
smoke-tested, by digest (ADR-0035). The smoke test runs the API's `runtime` image for the first time.
Third-party actions are pinned to a commit, with a check that keeps them so.

**Why this way:**

- **The image travels as a file, not through GHCR.** The ticket allowed CI to push and CD to retag. But the
  smoke test can only run an image by digest from a registry, so a commit that then fails would already be
  public. CI hands over an archive instead, and tests it from a registry that lives as long as the job.
- **No manual trigger.** Re-running a CD run does the same and is always tied to a verified commit.

**Surprises / problems:**

- **A queue that drops entries.** GitHub keeps one waiting run per concurrency group. With `workflow_run`,
  CD also starts, and does nothing, after a failed CI run; in the shared group it would have pushed a
  verified release out of the queue. Such runs now get a group of their own.
- **CD cannot be tried before it is merged.** `workflow_run` always uses the workflow file on `main`. The
  copy between registries is exercised by every PR's smoke test; the rest is first seen on `main`.

**AI-assisted development notes:** `/implement` with `/tdd`. The pin check was red on 13 lines first.
Claude's permission check refused a scripted bulk edit of the CI workflow and the linter `actionlint`
from a third-party container, so the files were edited one by one and the workflows were not linted.

**Open questions:** The ruleset and the environment rules are documented; the owner still has to set them.

---

## 2026-12-10 — The model-access check learns the `text` protocol (#139)

**Built:** A third request per Model in the model-access check, shaped like the first model call of a `text`
Turn. The printed table says whether the deployment accepted it and what the reply held. Run once
on the real deployments (about $0.001): all three accept the request, and gpt-4.1-mini and Llama wrote a
well-formed block. gpt-oss-120b answered with empty content (`experiments.md`, "Model-access check").

**Why this way:**

- **The failure it looks for is silent until it is expensive.** Every `text` model call carries `stop`. If a
  deployment refuses that parameter, every Turn is aborted as `request_rejected`: the Agent is not
  charged, but the Game is lost to the Experiment.
- **The probe imports the protocol, it does not imitate it.** The instructions, the stop sequence and the
  parser are the ones a Turn uses, so a later version of the protocol is probed without changing the check.
- **"Accepted" and "wrote a good block" are separate answers.** The first is about the deployment and one
  request settles it. The second is about the Model, and one reply only hints at it (research design §3).
- **The Provider's message is the result.** The native column prints only the HTTP status of a rejection. Here
  the reason decides what to do next, so the cell is wide enough for all the adapter keeps of it.

**Surprises / problems:**

- The ticket names o4-mini as the main suspect, but Azure retired it before it could be deployed. The only
  reasoning Model left to ask is gpt-oss-120b.
- A reply cut off at the output limit looks like a Model that ignores the protocol. The check therefore
  prints the finish reason.
- The risk was not where the ticket looked for it. No deployment refuses `stop`, but the reasoning Model
  decided on its move in its reasoning and then wrote no block at all.
- The review found two ways the check could mislead: a 200 with an unreadable body was reported as a
  rejection, and losing access mid-run ended it without a table. Both were fixed before the real run.
- The check had no tests. Provider messages are often indented JSON, whose line breaks would have split a
  table row.

**AI-assisted development notes:** a ticket subagent with `/tdd` at the `check_model` seam, using the suite's
scripted fake Model. Two behaviours (the probe still runs after a native rejection, and is skipped for an
unreachable Model) were already true when their tests were written, so those tests only guard them.

**Open questions:** Why was gpt-oss-120b's `text` reply empty, and how often does it happen? One reply cannot
say. It matters only if a reasoning Model is to play under `text`.

---

## 2026-12-10 — The Tool sets come from the API (#143, spec #14)

**Built:** `GET /api/tool-sets` lists the Tool sets the app's `ToolServer` serves, each with its Tools'
names and descriptions. The Harness version form takes its options from it and lists the chosen set's
Tools under the settings. The copied `TOOL_SETS` list in the frontend is gone. This answers the open
question of the #28 entry (2026-12-07): the form's list can no longer drift from the backend's.

**Why this way:**

- **The port names the sets, the session describes them.** `ToolServer` gained one property,
  `tool_set_names`. The Tools are not a second list beside it: `list_tool_sets` opens a session per set,
  as a Game and the preview do, and reads its function definitions. What the researcher reads when
  choosing a set is therefore the text the Model gets, which is part of the Tool set's version.
- **A served list has states a constant never had.** While it loads, after it fails, or when the base
  version names a set that is no longer served, a plain `<select>` has no option for the draft's value,
  and the browser then shows another set than the draft holds. For an experiment that is the worst kind
  of error: a Harness version that differs from its base in a way nobody chose. The form always offers
  the draft's own set and says what is wrong; only the researcher changes it.
- **The form warns about an unserved set but does not block saving.** The API already refuses such a
  draft, because saving runs the preview first. A second check in the form would be a second rule.

**Surprises / problems:** the issue's file paths were already out of date after the move to feature
folders (#146). Two tests wrap the Tool server in their own class, and both needed the new property.

**AI-assisted development notes:** a subagent in its own worktree, test first, with the seams given in
its brief. The test with a `ToolServer` holding its own sets passed at once: the first slice already
read the names through the port, so there was no red run to keep.

**Open questions:** none.

---

## 2026-12-10 — The first Game played by the job in Azure (#35)

**Built:** The owner built the sign-in (guide Part 6) and prepared the connection string and the API.
At the owner's request Claude built the Game runner job with the CLI. It is the second job of the
project (ADR-0018), but the first event-driven one. A Game queued in the deployed app was played and
evaluated by the job.

**Measured:** queued to started within about a minute; about 25 seconds of play and a little over two
minutes for the Referee on 0.25 CPU. For a short Game the evaluation, not the Models, takes most of
the paid time.

**Surprises / problems:**

- **An event-driven job without a scale rule locks itself.** Claude created the job first and meant to
  add the rule once the roles were active, as the guide said. Azure accepted it, retried for 20 minutes
  and refused every change meanwhile. With the rule added afterwards the job played a Game, yet every
  update still hung, so a working Game was no proof of a healthy job. It was deleted and created again
  with everything at once, which took 20 seconds. The guide now asks for the rule from the start.
- **The app cannot queue a single Game,** only pairs. The guide's test said otherwise and is corrected.

**Answers to yesterday's open questions:** the scaler accepts the Key Vault secret. The owner can still use
the app with *Assignment required* on. The open health path matches only itself.

**Open questions:** Sign-in as an account that was not invited has not been tried yet.

---

## 2026-12-09 — The Game runner job and Entra sign-in, up to the portal (#35)

**Built:** Everything #35 needs from the repository. The Game worker can be hosted by a Container Apps Job
that plays one Game per execution (`runner.py`), started by a database view, with a PostgreSQL lock that
allows one worker at a time (ADR-0034). CD updates the job between two Games and checks that anonymous
visitors are refused. The portal guide has Part 6 (sign-in) and Part 7 (the job). The owner builds both
resources next; nothing was created or changed in Azure in this session.

**Why this way:**

- **The lock came before the job.** Two existing rules, the stale-Game sweep and the Spending caps, were
  written as "valid while there is one worker". A second host process makes that a hope. A session advisory
  lock turns it into a fact, and frees itself when the process dies, which a flag in a table would not.
- **A running Game also asks for a runner.** The obvious trigger, "a Game is queued", leaves the last Game
  of an Experiment running for good if its runner dies. Counting running Games too costs nothing, because
  Azure subtracts the execution that is already alive.
- **The trigger is a view.** The portal holds one fixed `SELECT`; the rule behind it is migrated and tested.

**Surprises / problems:**

- **"Assignment required" locks out the owner too, if done first.** Entra then no longer lets users approve
  an app's permissions, and only a tenant administrator can. The subscription is in the faculty's tenant, where
  the owner is a student. The guide therefore starts with an allow-list in the app's own sign-in settings,
  has the owner approve once, and only then requires assignment.
- **Sign-in would have broken every release.** CD polls the health check through the public web app.
- **A release could have killed a Game.** KEDA ends running executions when a job changes, unless told
  otherwise. Azure's documentation does not say what it does, so CD waits for a gap.
- **The scaler cannot read SQLAlchemy's `postgresql+psycopg://`.** KingsTurn now takes the plain form too,
  so one secret serves both.

**AI-assisted development notes:** `/implement` with `/tdd`, in the main session; two subagents read the
Azure, Entra and KEDA documentation. Azure was only read (`az ... show`). The CD scripts were run against a
fake `az` and against the still open web app, where the sign-in check fails as it should.

**Open questions:**

- Not proven until the owner has done Parts 6 and 7: that Azure's scaler accepts the Key Vault secret, that an
  earlier approval survives *Assignment required*, and that the open path matches only itself (CD checks it).
- Is a 6-hour timeout enough for the slowest Models? Phi-4 has 20,000 tokens per minute. The owner
  confirmed the limit, with the rest of research design §22, on 2026-12-10; the first Phi-4 Games will tell.

---

## 2026-12-09 — Python modules are ARCH-1's unit; `slots` only on mutable dataclasses (#167, spec #146)

**Built:** The owner's decision on the two audit findings left open as "noted, consistency wins",
recorded in ADR-0033, `CODING_STANDARDS.md` (ARCH-1, PY-5) and research-design §15. The private-import
check that #150 wrote for the HTTP adapter now covers every module in `backend/src`; the two mutable
dataclasses (`TurnRecord`, `CheckResult`) set `slots=True`.

**Why this way:** Both rules exist for something the code already has by other means: the
dependency-rule test (#163) guards the layer boundaries more strictly than entry points would, and
`frozen=True` already refuses a misspelt assignment on value objects. Making the code match the
letter of the rules (package re-exports, `slots` on 75 dataclasses) would be a wide diff with no
behaviour to test and some real costs (import cycles, two paths per name; `slots` breaking
zero-argument `super()` and `cached_property`). Leaving rule and code in disagreement would teach
readers that a MUST can be ignored.

**Surprises / problems:** The repo-wide private-import test passed on its first run: no module
outside the HTTP adapter imports another's private names either. It was shown to fail on a scratch
change (`from kingsturn.domain.chess_rules import _TERMINATIONS` and a relative `._scratch` import in
`domain/sides.py`), then reverted.

**AI-assisted development notes:** Claude proposed the decision after reading the audit and counting
both patterns in the code; the owner agreed. Done in the main session (no subagent), one PR.

**Open questions:** Nothing checks `slots=True` on a new mutable dataclass; review has to.

---

## 2026-12-09 — The glossary, architecture map and ADR pointers match the code (#172, spec #146)

**Built:** A docs-only pass, written after every other code ticket of spec #146 had landed on the
integration branch, so it describes the tree as it will merge. `CONTEXT.md`'s Tool call outcome now
has five variants (Note written was missing) and defines the stored `validity` values, including
`skipped`. The architecture map's module list was rebuilt from a walk of `backend/src/kingsturn` and
`frontend/src`; "Run" is gone from the goals, context and container diagrams. ADR-0019 and ADR-0021
gained "Amended by" lines.

**Why this way:**

- **`skipped` is a validity, not an outcome.** The audit asked for a glossary line "under Tool call
  outcome". Reading `agent_loop.py` showed that a skipped call never reaches `run_tool_call`: the loop
  records it before any Tool runs and applies no Turn budget rule to it. Calling it a sixth outcome
  would have been wrong, so the entry lists the four stored `validity` strings and says which
  outcomes map to `valid`, and that `skipped` is the loop's own.
- **Pointer lines, not edits.** ADR-0001 says accepted ADRs are not edited. An "Amended by" line in the
  header is metadata like `Status`, in the form ADR-0011 already uses ("Amends:"), so the body of
  ADR-0019 (`ORDER BY started_at, id`) and ADR-0021 (the hand-written list) stays as decided, and a
  reader is sent to the ADR that changed it.
- **Every module, not only the ones the audit named.** The audit's list predates the spec's tickets,
  which added `dependencies.py` (#150), `problems.py` (#151), `pages.py` and `idempotency.py` (#166),
  the `repositories/` package (#165), `board_facts.py` and `sides.py` (#168), and the `clock`,
  `pages` and `json_value` ports. A list made from the directory tree cannot
  miss one the way a list made from findings can.

**Surprises / problems:** The container diagram still showed a "Run executor" Container Apps Job
that has never existed: Games are played by the worker inside the API process (ADR-0019), and the
only Job is the migration job. The map also claimed "a few Playwright end-to-end tests" (there are
none) and said a Game logs under the ID of the `POST /api/games` request, which stopped being true
when the worker took over play (#66); it logs as `game-<id>`. Three statements that no ticket touched
had been stale for weeks: docs drift where no test looks.

**AI-assisted development notes:** One subagent on a worktree of the integration branch. Every
changed sentence was checked against a file and line before it was written; a script confirmed that
every file path the map and the glossary name exists in the repository.

**Open questions:** ADR-0022 still says the configuration rows are mapped "in `repositories.py`",
now `repositories/configuration.py` and `rows.py`. Left as written, since it is a record of the
decision, not a map; worth a pointer only if readers trip over it. There is no ADR index file to
update; `docs/README.md` links the folder.

## 2026-12-09 — Queueing Games is idempotent and the lists page (#166, spec #146)

**Built:** The two POSTs that queue Games take an `Idempotency-Key` header. The key, a SHA-256
fingerprint of what was asked and the queued Games' ids go into a new table `idempotency_keys`
(migration `0014`, expand-only) in the same transaction as the Games. A repeat answers the first
response and queues nothing; the same key with another request is 422 `idempotency_key_reused`. The
Experiments, Harness versions and Evaluation-set lists take `limit` and a cursor, page by keyset and
link the next page in a `Link` header; without `limit` they answer exactly as before. ADR-0031 records
both designs; ADR-0029 gains the two codes.

**Why this way:**

- **The ids, not the response body, are stored.** Storing the HTTP response in the adapter is the
  generic approach, but it would be a second transaction after the queueing one, and a crash between
  the two is exactly the double-queue the key exists to prevent. The response of a queueing POST is a
  function of the Games' ids, so storing the ids in the queueing transaction stores the response
  atomically.
- **Concurrency comes free from PostgreSQL.** `INSERT … ON CONFLICT DO NOTHING` on the key makes a
  second request with the same key wait for the first's transaction, then read its row. No "in
  progress" state, no 409, no lock table. A test sends six requests at once and sees one Game.
- **Pages without changing a single response.** A page envelope would have changed every list
  response and the generated client at once. The RFC 8288 `Link` header adds paging beside the array
  body, and the default (no `limit`) is the whole list, so the golden `GET /api/experiments` test and
  every screen test pass unchanged.

**Surprises / problems:**

- **No screen queues Games yet.** The ticket asks the frontend to send a key per user action, but the
  only callers of the queueing POSTs today are tests and scripts; the queue form is #30. Adding a
  client hook nobody calls would be test-only code in `src` (spec story 37), so the frontend part is
  the regenerated contract and the error sentences, and ADR-0031 states what #30 must do.
- **The tests' HTTP responses are `httpx2` objects.** Starlette's `TestClient` now prefers the
  `httpx2` package, so annotating a helper with `httpx.Response` fails mypy. The new tests return
  `(status, body)` tuples instead.

**AI-assisted development notes:** implemented by a ticket subagent with the `/tdd` skill, one red
test per slice at the HTTP seam against real PostgreSQL; the "different key queues again" test and
the unknown-cursor test passed on their first run, since the slice before had already built what
they check.

**Open questions:**

- Should #30's "Queue Game pairs" keep its key across a page reload (e.g. in session storage), or is
  "retry of the same action while the form is open" enough?
- Should the Harnesses screen start paging once the versions grow past a few dozen, and with which
  page size?

---

## 2026-12-09 — Contract: the score fields leave the API (#171, spec #146)

**Built:** the last step of the expand–migrate–contract rename. Every judged Move of
`GET`/`POST /api/games/{id}/evaluations` now carries only `best_evaluation`, `second_evaluation` and
`evaluation_after`; `best_score`, `second_score` and `score_after` are gone from the responses and
from the OpenAPI document, and the generated client was regenerated. `test_evaluation_fields_api.py`
now asserts the old names are absent, both in each judged Move and in the schema's properties and
`required` list. The CHANGELOG lists it under *Removed* as a breaking API change.

**Why this way:** #170 had already moved the web app to the new names and the API had sent both for
a whole release step, so removing them cannot break a deployed web app that is at least at #170.

**Two decisions:**

1. *The frontend's field-by-field `pick` (#170's open question) is gone.* Now that the generated
   `EvaluatedMoveResponse` has no score fields, the plain generated schema already keeps the frontend
   type free of them, and the pick would only duplicate the contract: a new field the API adds would
   be silently dropped until someone updated the list. `features/games/api/evaluations.ts` parses
   with the generated `zEvaluationSetResponse` and aliases its types.
2. *The set-level names follow the glossary (#169's open question).* CONTEXT.md reserves
   "Evaluation" for one position and calls the whole thing an Evaluation set, but the domain class was
   `GameEvaluation` and the response schema `EvaluationResponse`. Both are renamed, `EvaluationSet`
   and `EvaluationSetResponse`, because it is a pure rename: the JSON is unchanged (only the OpenAPI
   component name changes, and that name reaches no client except our own generated one, regenerated
   here). Doing it in the contract step means the API's schema names change in the same breaking
   release as the fields, not in a later one. Port methods (`add_evaluation`, `evaluations`) and
   `GameEvaluator` keep their names: they read naturally ("evaluate a Game") and renaming them would
   be churn without a glossary conflict.

**Surprises / problems:** red-first needed some care because one change (removing the three fields)
turns both tests green; both red outputs were captured before the model changed. Ruff rejects en
dashes in Python docstrings (RUF002), so the test's docstring says "expand, migrate, contract".

**AI-assisted development notes:** implemented by a ticket subagent under the spec #146 brief
(`/tdd`, HTTP API seam against real PostgreSQL); the class renames were a word-bounded `sed` over the
backend files that name them, guarded by the existing suite (626 passed).

**Open questions:** none for the rename. The python-chess adapter still reads `info["score"]`, which
is the library's API and stays.
## 2026-12-09 — Frontend state types make impossible states unrepresentable (#159, spec #146)

**Built:** the Game viewer no longer reads the generated `GameResponse` as it is. `api/game.ts` checks
the response with the generated schema, then narrows it: a Game by its `status` (a result,
termination and end time only once it has finished), each Turn by its `outcome` (a Move has
`move_uci` and `move_san`, a Forfeit its `forfeit_reason`, an aborted Turn neither), and each
Evaluation into `centipawns` or `mate`. Switches over the unions end in `unreachable(value: never)`.
A type test (`turn.test.ts`, checked by `tsc`) shows that leaving out a Turn outcome is a compile
error. The Harness version form checks the request with the generated `NewHarnessVersionRequest`
schema before it sends it; a Turn budget field keeps its text, so an emptied field is "Enter a whole
number of at least 1." instead of a silent 0. The rest is refactoring: a `useMoveSelection` hook,
return types on exported hooks and components, read-only props, no casts, no unneeded `useMemo`, no
exports without a consumer, one `formatWords`, a `SUBMIT_MOVE` constant.

**Why this way:** the unions are derived from the generated schemas (`omit` / `extend` / `unwrap`),
never written by hand or by editing generated files, so a renamed field still breaks the build. The
Turn variants are keyed by the generated `TurnOutcome` (`satisfies Record<TurnOutcome, …>`), so a new
outcome fails the type check at the schema as well as at every switch. Parsing the generated schema
first keeps the error for a wrong field in the contract's words (the existing contract test asserts
them); the narrowing comes second. Test fixtures stay typed by the contract's response types: they are
what the API sends, not what the viewer reads.

**Surprises / problems:**

- **Zod's `.pipe` refuses the narrowing step at the type level**: the variants take fewer fields
  than the generated schema gives, and `.pipe` wants the second schema's input to accept the first's
  output. A `.transform` that runs the union's `safeParse` and re-reports its issues does the same
  without a cast. The Evaluation's pipe type-checks, because there both shapes keep the same keys.
- **A plain `vitest run` passed while `tsc` failed**: Vitest strips types, so the type test and the
  migration are only guarded by `npm run typecheck` (CI and `scripts/check.sh`). The red output of the
  type test is therefore `tsc`'s, not Vitest's.
- **One `moveLabel` case went away**: "a Move without SAN shows its UCI" is now unrepresentable, since
  the backend always records both notations for a Move; such a response is a contract error.
- **The form's old test hid the bug's shape**: `toBeInvalid()` already passed on the old form,
  because the emptied field held 0 and `min={1}` made it invalid in the DOM. The real failure was
  that nothing told the user and the 0 would have been sent.

**AI-assisted development notes:** `/tdd` with the two agreed seams (the type test, the page test
through `<App>` with MSW); everything else was guarded by the existing page tests, which stayed
unchanged apart from their type imports. `replay.test.ts` now runs its fixtures through the viewer's
schema (`zGame`) before replaying them, which is why the schema lives in its own module with a
production consumer (`api/games.ts`).

**Open questions:** `formatTime` and the poll constants are exported for their tests only; is a
test a consumer under GEN-6? `formatGameCost` was removed as unused; the Spending screen (#30) will
need a 2-decimal Game cost again.

## 2026-12-09 — Every screen shows its loading, error and empty states (#157, spec #146)

**Built:** the audit's R-12, R-8, R-14 and R-15 findings in the frontend. The Harnesses screen says
when there are no Harness versions (a `status` line instead of an empty list). The comparison panel
says "Loading the comparison…" while the diff loads. The Game summary shows an `alert` when the
Evaluation sets could not be loaded, instead of claiming the Game is "Not evaluated by the Referee
yet". The queue status line shows "The queue could not be stopped/resumed: …" with the `ApiError`
sentence. "New version from this" and "Export JSON" lose their `aria-label`: the visible text stays
and the version name follows in `sr-only` text, so the accessible name starts with what is seen. Diff
rows are keyed by their content plus an occurrence count. The vendored `chart.tsx` style injection
carries a comment saying why it is safe.

**Why this way:** A missing error state is worse than a missing loading state: the Game viewer
turned an API failure into a false statement about the data ("not evaluated"), which a researcher
could act on. Showing the failure where the data would be keeps the summary honest. For label-in-name
(WCAG 2.5.3), the visible text must appear in the accessible name, preferably at its start, because
a speech-input user says what they see ("click New version from this"); `sr-only` text after the
visible text keeps the per-version disambiguation that the `aria-label` gave.

**Surprises / problems:**

- **Whitespace inside the `sr-only` span is dropped from the accessible name** by
  dom-accessibility-api (`this(native-bare-v2)`), so the space sits outside the span. Browsers keep
  it, but the test and the screen reader should agree.
- **A test that a row keeps its DOM node across a changed comparison is not feasible today.** The
  diff query has no `placeholderData`, so choosing another version unmounts the whole comparison while
  the new one loads; index keys and content keys behave the same. The content keys matter as soon as
  the comparison keeps showing the previous diff while it reloads, or a row gains state (a "copy"
  button, an expanded line).
- **Every red test timed out at 5 s rather than failing a `findBy…`**: the global `findBy…` budget
  (#161) equals Vitest's test timeout, so the timeout wins. The red output names the test, not the
  missing element.

**AI-assisted development notes:** Test-first through `<App>` with MSW, one test per state, by role
or label; the queue tests render the whole App, since the status line lives in its shell. The two
accessible-name renames updated the existing tests' queries; no assertion was weakened.

**Open questions:** Should `findBy…`'s budget sit below Vitest's test timeout, so a red page test
shows which element was missing?

## 2026-12-09 — Harness version and queue requests are bounded; a blank Change note is refused (#152, spec #146)

**Built:** the audit's SEC-2. `HarnessDraftRequest` gets maximum lengths on the system prompt
(16,000), the Turn message template (4,000) and the no-tool-call reminder (1,000). The Change note is
stripped, must not be blank and has a 2,000 limit. `agent_ids` on both Game-pair POSTs holds at most
16. Each limit is a named constant beside its request model, and each refusal is a 422
`validation_failed` naming the field. The regenerated contract carries the limits as `.max(n)`, and
the Harness version form reads `maxLength` from it. `ApiError` now carries the field messages of a
`validation_failed`, so the form shows the API's message under the refused field, not only in the
alert at the bottom.

**Why this way:** The limits bound Harness content, so they are part of the experimental setup. They
are recorded in `experiments.md` and research design §14. They are set at 10–45× the longest seeded
value, so a real Harness experiment never hits them; they stop mistakes. Reading `maxLength` from
the generated Zod schema means the form and the API cannot drift apart: change a constant, run
`generate:api`, and the form follows.

**Surprises / problems:**

- **A blank Change note was already refused, with the wrong code.** The application checked it and
  raised `InvalidHarnessVersion`, so the API answered `invalid_harness_version` with no field name.
  The existing test only checked for a 422, so it could not tell the difference. The test now asserts
  `validation_failed` on `change_note`, which turned it red. The application check stays, as a guard
  for any other caller.
- **Pydantic's `strip_whitespace` runs before the length checks.** A note of spaces therefore fails
  `min_length=1`, and the stripped value is what gets stored.

**AI-assisted development notes:** Worked test-first, one slice per limit at the HTTP API against
Postgres. Each new limit test was red with 201 (stored). The blank-note test was red with
`invalid_harness_version`, and the Agent-list test with `agent_not_in_experiment`. Then two page
tests through `<App>` with MSW: the field message shown at the field (red: no accessible
description), and `maxLength` at input (red: no `maxlength` attribute).

**Open questions:** Should the Name limit (200, from #28) move to the same constants style? Left
unchanged here. Omitting `agent_ids` still queues every Agent of the Experiment, however many it has.
That is bounded by the Experiment, not by the request.

## 2026-12-09 — One SQL repository per port (#165, spec #146)

**Built:** the 927-line `repositories.py`, whose `SqlGameRepository` served four ports, became the
package `adapters/persistence/repositories/`: `SqlGameRepository` (Games), `SqlGameQueue`,
`SqlSpendRepository`, `SqlEvaluationRepository` and `SqlConfigurationRepository`, all opening their
sessions from one `sessionmaker` on `Database`. The Games adapter's row writing (`turn_rows.py`) and
row reading (`game_reads.py`) got their own modules, so no persistence module is over 300 lines.
`main.py` builds every adapter once (`SqlRepositories.of(database)`) and hands the same objects to the
routes and the worker; before, the worker built its own. The Games router's response models moved to
`adapters/http/game_responses.py`.

**Why this way:** audit GEN-11 and the Divergent Change smell: one class changed for queue, spend,
Evaluation and Game reasons alike, and `main.py` aliased it three times on `app.state`.

**Surprises / problems:**

- **There was no spend port to split along.** The spend reads (`spend_usd`,
  `measured_cost_per_turn`) were part of the `GameQueue` port. A spend class alone would not have
  satisfied `GameQueue`, so the port was split too: `SpendRepository` is new, and `SpendingGuard`
  takes the queue (for `next_queued`) and the spend separately. The queue's status still shows the
  spend so far; it shares the SQL (`total_spend_usd`) with the spend adapter instead of copying it.
- **The contract tests call one object for every port**, because the in-memory double is one object.
  Their fixtures now get `tests/sql_ports.py`, which hands each call to the one SQL class that
  implements it, and fails if two would. The assertions did not change.
- **The OpenAPI document did not move a byte.** Pydantic names schemas by class, not by module, so
  moving the response models changed nothing the frontend's generated client sees. #156 typed some
  of the same fields as enums in parallel; the merge carried its changes into the new module.

**Open questions:**

- `game_responses.py` is about 440 lines. It holds only declarations; splitting it (Game trace vs.
  configuration) is possible if it grows.
- The two `ToolCallReadModel` builders (from JSON and from rows) now sit side by side in
  `game_reads.py`; the audit's Duplicated Code smell is still open.
## 2026-12-09 — Migrate: the frontend reads the Evaluation fields (#170, spec #146)

**Built:** the second step of the expand–contract rename. The test fixtures now send only
`best_evaluation`, `second_evaluation` and `evaluation_after`; the Game viewer's six Evaluation tests
failed (the response no longer matched the generated schema, so the page showed nothing), and went
green once `features/games/api/evaluations.ts` parsed each judged Move with a schema *picked* from the
generated `zEvaluatedMoveResponse`, field by field, leaving the deprecated `score` names out. Zod drops
unknown keys, so the API's deprecated copies are discarded at the boundary. The frontend's `Score`
alias became `Evaluation`, and what the frontend used to call an `Evaluation` (a whole set) is now
`EvaluationSet`, matching the glossary.

**Why this way:** the generated contract (ADR-0030) still requires the deprecated fields until #171,
and it must never be hand-edited. Picking the needed fields in the feature's API module keeps the
contract untouched while guaranteeing that no component can read a `score` field: the type itself has
none. A `.omit()` of the old names would have worked too, but would have had to spell "score" in the
code, and would silently let any future field through.

**Surprises / problems:** no component actually read the Evaluation values yet (the viewer shows
classes, Winning chances, loss and totals), so the migration was almost entirely in types, names and
the parse. The real risk was the opposite direction: had the fixtures kept sending both names, the
tests would never notice the frontend depending on the old ones.

**AI-assisted development notes:** an agent implemented the ticket from the spec brief; the stopgap
of sending each Evaluation twice in the fixtures (added after #169) was what made the red step possible.

**Open questions:** after #171 the pick could go back to the plain generated schema; keep it if the
explicit list of read fields proves useful, otherwise simplify.

## 2026-12-08 — Expand: Evaluation and Turn Tools names in the backend (#169, spec #146)

**Built:** the first step of the expand–migrate–contract rename the standards audit asked for
(ARCH-7, "score" and "toolbox" are words the glossary avoids). The domain's `Score` is now
`Evaluation`, `EngineLine.score` is `EngineLine.evaluation`, and an `EvaluatedMove` has
`best_evaluation`, `second_evaluation` and `evaluation_after`. The Evaluation-set API sends
`best_evaluation`, `second_evaluation` and `evaluation_after` on every judged Move beside the old
`best_score`, `second_score` and `score_after`, with the same values, and the OpenAPI document marks
the old three `deprecated` (Pydantic's `Field(deprecated=…)`). The `Toolbox` port is now `TurnTools`.
No backend identifier says "score" or "toolbox" any more, apart from the three deprecated fields and
python-chess's own `info["score"]` / `pov.score()` in the Stockfish adapter, which are the library's API.

**Why this way:** the API JSON is a public contract and the web and API Container Apps deploy
separately, so a one-step rename would break whichever side deployed second. Expand (this ticket)
adds the new fields; migrate (#170) moves the web app; contract (#171) removes the old fields. Only
the backend changed here; the frontend still reads the old names and keeps working.

The port rename collided with a name already taken: the concrete class in `application/turn_tools.py`
was called `TurnTools`, and the port takes that name by the ticket. Three options were weighed:
(1) name the port something else (`TurnToolsPort`) and keep the class, which contradicts the ticket
and puts a pattern word into a domain name; (2) add a glossary entry separating "toolbox" from Tool
set, which keeps a word the glossary already lists under *Avoid*; (3) give the port the domain name
and rename the class after what it is. We chose (3): the port is `TurnTools` (the Turn's Tools, the
phrase CONTEXT.md uses for the Tool call outcome), and the class is `BoardTurnTools`, the Turn's
Tools computed from its board by the rules of chess (the giveaway rule, ADR-0009). Callers that build
the Tools name `BoardTurnTools`; everything that only serves or calls them (the MCP adapter, the
`ToolServer` port, the test servers) names the port. The module stays `application/turn_tools.py`.

The per-position response model was `ScoreResponse`. `EvaluationResponse` already names the whole
Evaluation set in the OpenAPI document (and the frontend API client is being generated from it in
#156), so reusing that name for a single Evaluation would silently swap what a generated type means.
The model is `PositionEvaluationResponse` instead; renaming the set's model to
`EvaluationSetResponse` is left open below.

**The database schema does not change.** The stored columns were already named by their content
(`best_centipawns`, `best_mate`, `second_*`, `after_*` in `move_evaluations`), not "score"; only the
repository's mapping helper (`_score` → `_evaluation`) and a docstring changed.

**Tests:** one new HTTP API test file against real PostgreSQL, `test_evaluation_fields_api.py`. It
plays Fool's mate with the fake Model and lets the worker evaluate it with the scripted `FakeReferee`,
so it runs on the host without Stockfish. Red first: the new fields were missing (`KeyError:
'best_evaluation'`), then the old ones were not marked deprecated in OpenAPI. The renames are pure
refactors guarded by the existing suite: the golden Tool texts and the golden `GET /api/games/{id}`
characterization pass unchanged. `test_evaluations_api.py` (real Stockfish) now reads
`evaluation_after`.

**Surprises / problems:** the brief's warning about the name clash was right; a blind `Toolbox` →
`TurnTools` replace would have made the port and the class one name. The mechanical rename was done
in two ordered passes (class first, then port). Pydantic 2.14 writes `"deprecated": true` beside the
`$ref` (or `anyOf`) of a deprecated field, which is what OpenAPI 3.1 generators read.

**AI-assisted development notes:** implemented by a ticket subagent under the spec #146 brief, test
first (`/tdd`), with a scripted bulk rename and hand edits for locals and docstrings.

**Open questions:** should the Evaluation set's own response model be renamed
`EvaluationSetResponse` (glossary: Evaluation set) in the contract step, together with `GameEvaluation`
in the domain? Both are schema/type names only, not JSON fields, but the domain's `GameEvaluation`
uses "Evaluation" for the set, which the glossary reserves for one position.
## 2026-12-08 — A test guards the whole dependency rule; explained suppressions; a coverage floor (#163, spec #146)

**Built:** `tests/test_dependency_rule.py` now checks all of CLAUDE.md rule 4 from the import graph,
not only the HTTP→persistence part: the domain imports only `kingsturn.domain`, the standard library
(`sys.stdlib_module_names`) and python-chess; the application imports only the domain, itself, the
standard library, anyio and python-chess. Relative imports are resolved before the check, so
`from ..adapters import x` cannot slip past. The earlier guards (#106, #149, #150, #168) are kept.
A new `tests/test_suppressions.py` reads comments with `tokenize` and fails on a `# type: ignore`
or `# noqa` without a code and a reason (on the same line or in the comment directly above), and mypy
gets `enable_error_code = ["ignore-without-code"]`. Two ignores in the tests went away instead of
being explained: the worker fixture now takes the `ModelClient` port rather than `FakeModelClient`,
and `judged()` annotates its value. A coverage floor `fail_under = 93` sits in
`[tool.coverage.report]`; CI already ran `pytest --cov`, and `scripts/check.sh` now does too.

**Coverage measured today** (integration branch at `8295edd` plus this ticket's test-only changes):
**94.31%** (lines and branches) in the API container with Stockfish, as CI runs it; **93.30%** on the
Windows host without Stockfish, where 7 Referee tests skip. The floor is the lower number rounded
down, so `scripts/check.sh` passes on a machine without Stockfish and CI has about 1.3 points of slack.

**Why this way:** an allow-list (what a layer *may* import) rather than a deny-list of known SDKs,
so a new dependency is refused by default and someone has to decide to allow it. python-chess is
allowed in the application as well as the domain: the application handles the domain's boards and
moves, and python-chess is the domain's own chess vocabulary, not an I/O SDK. The red runs were
scratch edits (Pydantic and an application port imported into `domain/spending.py`; httpx, a relative
`..adapters.http` import and `kingsturn.config` into `application/spending_guard.py`), reverted after.

**Surprises / problems:** the retrospective had already put `tests` under mypy (the audit's TOOL-1
predates it), and strict mode's `warn_unused_ignores` showed every remaining ignore is still needed.
Most of the audit's "ignore without a reason" cases already had the reason in a comment on the line
above, which is why the suppression test accepts that form. One Stockfish test
(`test_re_evaluating_with_other_settings_stores_a_second_set_and_keeps_the_first`) failed once when
the container suite and the host suite ran at the same time on one machine, and passed alone and in
a later full container run: a load-sensitive timing to watch.

**Open questions:** should the floor ratchet up automatically (e.g. a CI step that proposes a higher
`fail_under`), or stay a manual decision per ticket? The `from kingsturn import config` form is
reported as importing `kingsturn`, which is correct but less specific than it could be.
## 2026-12-08 — The frontend API client is generated from OpenAPI (#156, spec #146)

**What:** `npm run generate:api` dumps FastAPI's OpenAPI document (`scripts/dump_openapi.py`, no
database needed) to `frontend/openapi.json` and generates a Zod schema with its inferred TypeScript
type for every API schema (Hey API's `openapi-ts`, zod plugin; ADR-0030). Both are committed;
`scripts/check_api_contract.sh` regenerates them in CI and in `scripts/check.sh` and fails on a
difference. `getJson`, `postJson` and `sendJson` take a schema and return what it parsed. A response
that breaks the contract becomes a `ContractError` that the screen's error state shows, naming the
request and the wrong field. The hand-written response types are gone.

**Why:** The audit found every response typed by hand and cast with `as T`, so a backend change could
make the UI show wrong data without any error. For the thesis that is the worst kind of failure: a
screenshot of wrong numbers looks exactly like a screenshot of right ones.

**What was surprising:**

- **The generated contract was weaker than the hand-written one.** The Pydantic response models
  declared `status`, `outcome`, `validity`, `tool_call_protocol` and `reasoning_effort` as `str`,
  while the hand-written frontend types had the literal unions. So the first generated contract would
  have accepted a Game with status `"paused"`. The fix was in the backend: the response models now use
  the domain enums, so OpenAPI lists the values. Generating the contract showed that the backend had
  been under-declaring it. `color` stays a string, because the domain's `color_name` (#168)
  returns `str`.
- **Two generated artefacts can disagree.** Hey API's TypeScript types declare a computed field
  `readonly price_table_versions: Array<string>`, while its Zod schema returns a frozen
  `readonly string[]`, and the two don't type-check against each other. Using the types inferred from
  the schemas leaves one artefact, so the compiler's promise is exactly what the runtime checks.
- **The test fixtures broke the contract.** IDs like `game-1` aren't UUIDs, and several fixtures
  lacked fields the API has always sent (`nul_replaced`, `seed`, `price_table_versions`). Because MSW
  responses now go through the same schemas, a fixture that drifts from the API fails its test. The
  fixtures now use UUIDs and have builders for tool calls and Infrastructure events.
- **Validation needs a skew policy.** A newer API with an extra Problem `code` should still show its
  `detail`, so the Problem schema's `code` is widened to any string when the client reads an error.
  The sentence table is keyed by the generated code enum, so a new code fails the type check until it
  has a sentence. Unknown response fields are stripped, so adding a field is never a breaking change.

**Open questions:**

- Should request bodies be validated with the generated schemas before sending? Today the API
  validates them and answers `validation_failed`, which the form already shows. Client-side checks
  would mostly duplicate it, except for the bounds #152 adds.
- `@hey-api/openapi-ts` is pre-1.0. An upgrade will show up as a diff in `zod.gen.ts`, which the
  staleness check forces us to review. Is that enough protection, or should it be pinned exactly?

## 2026-12-08 — Domain helpers in the domain; the Opening book is read at the edge (#168, spec #146)

**Built:** the pure chess facts the Tools report (`material`, `occurrences`, `attackers`) moved from
`application/turn_tools.py` to `domain/board_facts.py`; `attackers` now returns `Attacker` values
(piece, square, pinned, en passant) and the Tools only word them. Side names come from
`domain/sides.py`: `color_name` ("white", how Turns and Evaluated moves are recorded) and `side_name`
("White", how texts name a side), replacing five copies. The wall-clock type is one `Clock` alias in
`application/ports/clock.py`; the Foundry client's monotonic one is renamed `MonotonicClock`. The
Harness comparison's frozen dataclasses hold tuples. The Opening book's file reading moved to
`adapters/opening_book.py`, with the vendored files; `McpToolServer` holds the book and the `+book`
layer passes it to `lookup_opening` (ADR-0025 amended).

**Why this way:** the audit found the domain reading package files (against ADR-0002) and the Tools
doing domain work. The open question was how the book reaches the Tools. Passing it to `TurnTools`'s
constructor would have meant threading it through `play_turn`, the Game runner, the Game worker, the
preview and about twenty test call sites: exactly the wiring ADR-0025 rejected, and a conflict magnet
for the parallel test-support ticket (#162). The MCP adapter already owns the Tool set layers, so the
`+book` layer is the natural holder: `book_layer(book)` registers `lookup_opening` and calls
`tools.lookup_opening(book)`. The cost is that the `Toolbox` port's method takes an argument the Model
never sees. Two side-name helpers rather than a `Side` enum: the recorded colour is a plain `str` in
the read model, the API and the database, and an enum there is the Primitive Obsession smell the audit
lists separately, a wider change than this ticket.

**Surprises / problems:** the first draft of the no-file-I/O test used `str.startswith` on module
names, which would also have flagged any module whose name begins with `io` or `os`; it now compares
the top-level package. The standalone MCP server needs the Tool set names before it knows which book
to load, so `TOOL_SET_NAMES` is built over an empty book (the names do not depend on it). Making the
book eager in `McpToolServer()` means the API pays the 3–4 s parse at start-up rather than inside the
first Turn that calls `lookup_opening`, the warm-up ADR-0025 already suggested.

**AI-assisted development notes:** implemented by a subagent under spec #146's brief, test first: the
dependency-rule test was red on `domain/opening_book.py imports ['importlib.resources']`, and the
board-facts tests on the missing module. The golden Tool-text tests were the safety net for the
moves and passed without edits.

**Open questions:** should the recorded colour become a `Side` `StrEnum` across the read model and API
(the audit's Primitive Obsession smell)? Should the `Toolbox` port take the book at construction
instead, if a later change threads a Turn context through the runner anyway?
## 2026-12-08 — Backend test support modules, builders, and one behaviour per test (#162, from #146)

**Built:** the helpers that test modules copied or imported from each other moved into support
modules beside `fakes.py`: `app_client.py` (the app builder and the shared API requests),
`known_games.py` (Fool's mate and its Referee lines), `tool_turns.py` (one Turn through a Tool set,
and the pinned `calculate` v1 definitions), `clocks.py` (the wall clock three files copied) and
`trace_records.py` (a typed `ToolCallRecord` builder). `GatedModelClient` moved into `fakes.py`. No
test module imports another any more. The repository contract tests build their Tool call records
with the builder, and the round-trip test compares the read-back calls with `read_back(record)`
instead of a hand-written 9-field tuple per call. `test_an_unknown_game_has_no_evaluations` and the
standalone MCP server test each checked two behaviours and are split in two. Two small tests pin the
two builders. #160's leftover is done: no backend test calls `time.sleep`.

**Why this way:**

- `app_client` returns an `AppClient`, a `TestClient` that also carries its app (for
  `dependency_overrides` before the client starts) and its worker's `Polls`. Making the builder the
  one place the API tests build a worker-running app is what makes the poll counter reach every
  wait without a fixture threaded through 27 call sites. #160's `polls` fixture is gone: nothing
  uses it.
- `wait_until_over` reads the Game, and while it is still queued or running waits for one more
  worker poll before reading again. The worker announces a poll only after its claim attempt has
  returned, so the read after the poll that played the Game sees it over. A wall-clock deadline
  stays only as a bound for a queue that keeps polling but never plays the Game.
- `wait_for_evaluations` needs no loop at all: the worker evaluates a Game before announcing the
  poll that played it, so of two more polls the second began after the wait, and by then the
  evaluation is stored. One read, two polls, one read.
- The PostgreSQL lock wait has an observable condition (`pg_stat_activity.wait_event_type = 'Lock'`,
  which it already used) but no event: PostgreSQL announces nothing when a statement starts to wait.
  The sleep between polls is gone; each query's round trip paces the polls instead. The deadline
  bounds only a failing test.
- The tests that build an app only to check `create_app`'s own configuration (health, logging,
  OpenAPI) still call `create_app` directly: they have no worker and test the settings themselves.

**Surprises / problems:**

- Deriving the contract test's expectation from the records (`read_back`) could look tautological.
  It is not here: the behaviour under test is "every field reads back as it was stored", so the
  stored record *is* the independent source, and the comparison is now stricter than before
  (whole `ToolCallReadModel` equality, `nul_replaced` included, instead of nine picked fields).
- Under mypy strict on the tests, `AppClient.__enter__` keeps the subclass type because Starlette's
  `TestClient.__enter__` returns `Self`; no cast was needed.

**AI-assisted development notes:** implemented by a subagent under spec #146, test-first for the two
new builders (`/tdd`); the moves rely on the existing suite (577 passed on the host, the Stockfish
API tests in the `api` container).

**Open questions:** the frontend half of the audit's GEN-5/TEST-6 items is #161's. The health and
logging tests could also go through the builder if `create_app`'s settings handling ever moves.
## 2026-12-08 — Route handlers are thin; queueing rules live in the application (#164, spec #146)

**Built:** `queue_single_game` takes the configuration repository and the request's ids and checks the
Experiment's members and both Agents itself, raising `NoSuchExperiment`, `NoSuchAgent` or
`AgentNotInExperiment`, as `queue_game_pairs` already did for Game pairs; `POST /api/games` only calls
it. `GameRepository` gained `game_status(game_id)`, a one-column query, which the two evaluation
routes use to answer 404 instead of the full `read_game`. `FoundryModelClient.aclose()` closes its
`httpx.AsyncClient`, and the lifespan calls it next to the Referee's. `find_stockfish` no longer reads
`KINGSTURN_STOCKFISH_PATH`; `Settings.stockfish_path` is the one reader.

**Why this way:** the membership rule was the one place where the HTTP adapter decided a domain
question; with it in the application, the rule is tested on in-memory repositories in milliseconds and
both queueing paths read the same. The rule keeps its two lookups (`experiment_agent_ids`, then
`get_agent`) rather than switching to `get_experiment`: the #148 non-blocking test gates exactly that
call, and the API tests had to pass unchanged. A status query rather than a bare `exists` was chosen
because it answers more for the same cost (a future 409 check could use it). The evaluation service
itself still raises `GameNotEvaluable` for an unknown Game, so the existence check stays in the route,
now a light query; moving it into the service would have changed `test_game_evaluation.py`'s contract.

**Surprises / problems:** the #148 test "the worker keeps polling while an evaluation request looks up
its Game" gated `read_game` for an unknown Game, which is exactly the call this ticket removes; it now
gates `game_status`. That is the only existing test edited besides `test_evaluations_api.py`, whose
binary lookup now goes through `Settings` the way the app's does.

**AI-assisted development notes:** implemented by a subagent under the spec's brief, one red test per
slice (application rules, repository contract plus an HTTP spy, lifespan, Stockfish path).

**Open questions:** `evaluate_game` still makes two calls (existence, then the evaluator). Folding the
404/409 split into `GameEvaluator` would make the route a single call, at the cost of changing the
evaluator's exception contract; left for the owner to decide.

---

## 2026-12-08 — The Provider's reply is validated by a schema; the ports carry JSON (#153, spec #146)

**Built:** the Foundry adapter reads a 200 reply with a strict, frozen Pydantic model of the
chat-completion fields KingsTurn uses (choices, message, tool calls, finish reason, usage) and
`model_validate_json` on the raw text, replacing the hand-written `_object`/`_text`/`_count` checks.
One parse decides both failure kinds: a `json_invalid` error means a gateway page
(`provider_unavailable`), any other schema error a malformed reply (`request_rejected`, raw response
kept, message naming the first failing field). The token provider's errors are caught by name only; the
catch-all `except Exception` is gone. A recursive `JsonValue`/`JsonObject` type
(`application/ports/json_value.py`, a PEP 695 `type` alias) replaces `Any` in the Tools and Model-client
ports.

**Why this way:** strict mode matters more than the schema itself. Pydantic's default lax mode would
turn a token count of `"12"` into 12 and `true` into 1, so a schema "upgrade" would have silently
accepted replies the old checks rejected; strict mode keeps every old rejection. JSON mode is needed
because strict Python mode will not take a JSON array for a tuple field. The JSON type uses read-only
`Sequence`/`Mapping`, so it is covariant and existing `dict[str, str]` schemas type-check without
casts. azure-identity's `CredentialUnavailableError` and `AuthenticationRequiredError` both subclass
azure-core's `ClientAuthenticationError` (checked in the installed 1.27.1 and the SDK's
troubleshooting guide), so the existing named except already covered every credential failure: the
catch-all only ever caught bugs, and labelled them "sign in with `az login`".

**Surprises / problems:** the old checks had a real gap. `body.get("usage") or {}` treated any falsy
value (`0`, `""`, `false`, `[]`) as "no usage", so such a reply was recorded as a free call; the same
for `message` and `completion_tokens_details`. The red test for wrongly typed usage caught three of
its six cases; the other three (a count as text, a fraction, a boolean) were already rejected. The
"reply missing `choices`" test passed on its first run: the old code already rejected it, so it is a
characterization test that pins the behaviour through the schema swap. Removing the catch-all meant
rewriting the old `test_missing_credentials_are_a_configuration_error`, which simulated missing
credentials with a `RuntimeError`; it now raises `CredentialUnavailableError`, what
`DefaultAzureCredential` actually raises, and a new test pins that a `RuntimeError` is no longer
disguised as missing credentials. The small research-data differences are in `experiments.md`
("Provider-reply schema").

**AI-assisted development notes:** implemented by a subagent under the spec's brief, test first at the
Foundry client with `httpx.MockTransport` and the recorded fixtures, recording each failure through
`record_model_call` so the tests assert the stored event kind, not only the exception class.

**Open questions:** `_parameters` in the MCP adapter still returns `dict[str, Any]`, because it reads the
MCP SDK's schema dictionary; it is adapter-internal, not a port signature.
## 2026-12-08 — Every API error is Problem Details with a code (#151, spec #146)

**Built:** `adapters/http/problems.py` holds one table from exception class to `ProblemType` (status,
title, `code`) and installs a handler per class, plus handlers for FastAPI's validation errors,
Starlette's own HTTP errors and any unhandled exception. Routes now only raise the application's
exceptions; the three "not configured" 503s became adapter exceptions in `dependencies.py`.
`start_game`'s inline checks raise `NoSuchExperiment`, the new `NoSuchAgent` and the new
`AgentNotInExperiment` (a `CannotSchedule` subclass, so `queue_game_pairs` raises it too). The
frontend's client throws an `ApiError` with the `code` and a sentence chosen by it. ADR-0029 lists
the codes. One API test per error asserts the status, the content type and the code.

**Why this way:** A client that branches on English text breaks when a sentence is reworded; a code is
a contract. Starlette picks the handler of the nearest class in an exception's MRO, so a subclass
(`AgentNotInExperiment`) gets its own code while its base (`CannotSchedule`) keeps the general one,
without any `isinstance` ladder. `type` is a URN rather than a link, because links into the docs
would break when the docs move, and the `code` already carries the meaning.

**Surprises / problems:** FastAPI puts an additional response's `model` under the route's media type
(`application/json`), so the error model could not be declared as `application/problem+json` through
`responses=` alone. The routes declare the content with a `$ref`, and a small wrapper around
`app.openapi` adds the `Problem` schemas and replaces FastAPI's default 422 (`HTTPValidationError`)
with `ValidationProblem`. A route whose own 422s (`cannot_schedule`) share the status with
validation errors documents `anyOf` both. The OpenAPI dicts declared on routes are shared between
routes, so the wrapper builds new dicts rather than editing them in place. Starlette's test client
returns a response type from a vendored `httpx2`, which mypy refuses where `httpx.Response` is
annotated; the test uses a small `Protocol` instead.

**AI-assisted development notes:** Worked test-first at the two seams the ticket named (HTTP API
against Postgres, pages through `<App>` with MSW). Only some of the API tests could be seen red: the
handler table was written with the first slice, so the tests for codes it already covered (the 503s,
`start_game`'s three errors, `validation_failed`) passed on their first run.

**Open questions:** `GameNotEvaluable` still means "unknown or not finished"; the route checks that
the Game exists first, so the 409 is only "not finished". #164 moves `start_game`'s membership rules
into the application, where the new exceptions already live.

## 2026-12-08 — "Claimed nothing" tests wait for worker polls, not the clock (#160, from #146)

**Built:** the stop-after-current test and the two Spending-cap tests used to prove a negative with
`time.sleep(0.2)` ("many worker polls: none of them may claim a Game"). They now wait for three more
polls of the Game worker, counted through the `AppDependencies.worker_polled` hook that #148 added.
The counter moved from #148's test into `tests/worker_polls.py`, with a `polls` fixture in
`conftest.py`, so all four files share one. The worker tests no longer share one module-level fake
clock: each test gets a fresh `Ticks` from a function-scoped fixture. The note and `text`-protocol
tests create their Harness version through `POST /api/harness-versions` instead of building the ORM
row column by column.

**Why this way:** a sleep proves nothing on a slow runner: if no poll happens in 0.2 s, the test
passes without the worker ever having looked at the queue. Waiting for counted polls makes "the
worker looked three times and claimed nothing" true by construction. The hook fires after a poll's
claim attempt has returned, Game played or not, so of three polls at least two began after the wait
started, and a Game claimed by any of them has been played (or has failed) before the wait returns.

**Surprises / problems:**

- The first version asserted the polls first. With the claim guard removed by hand, all three tests
  failed, but with "the worker stopped polling": the wrongly claimed Game asked the fake Model for a
  reply it did not have, `ScriptExhausted` (deliberately not an `Exception`) ended the worker, and
  no poll came. A true failure with a misleading message. The tests now read the Game statuses
  before asserting the polls, so the failure says what happened (`'running' != 'queued'`).
- No endpoint creates an Experiment or its Agents yet, so `add_test_experiment` still writes those
  two rows directly; only the Harness version, the row with the many columns, goes through the API.

**AI-assisted development notes:** implemented by a subagent under spec #146. The guard-removal
check was done by hand as the ticket asks, and it is what exposed the misleading failure message.

**Open questions:** `time.sleep` is still used in three bounded polling loops that wait for a
*positive* condition (`wait_until_over`, `wait_for_evaluations`, and the PostgreSQL lock wait in
`test_game_repository_postgres.py`). They cannot pass wrongly, only time out. Replacing the first two
with poll waits means passing the counter into every app the tests build (27 `create_app` calls);
the lock wait has no event to wait on at all.

---

## 2026-12-08 — Frontend CI gates: strict tsconfig, jsx-a11y, type-aware lint (#158, from #146)

**Built:** both tsconfigs carry `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`;
ESLint moves from `typescript-eslint` `strict` to `strictTypeChecked` (type-aware, through the
TypeScript project service) and adds the `jsx-a11y` recommended rules. Prettier and its CI step were
already in place from the retrospective, so no formatting commit was needed. Each gate was turned on
first and its findings recorded before they were fixed: `tsc` found 1 (the `fetch` signal the audit
predicted), jsx-a11y 1 (the best-move switch's `<label>`), `strictTypeChecked` 65.
`eslint.config.test.ts` gained two tests that the a11y and the type-aware rules actually fire.

**Why this way:**

- Two `strictTypeChecked` options are loosened rather than "fixed" 46 times:
  `restrict-template-expressions` allows numbers (a number in a template string is deliberate
  formatting) and `no-confusing-void-expression` ignores arrow shorthands (`onClick={() =>
  setOpen(true)}` is the React idiom; braces everywhere add noise, not safety). Every other option
  stays strict, and the rule's own defaults are spelled out, because they would quietly allow `null`,
  `any` and booleans in templates too (the first attempt did exactly that and hid three findings).
- The fixes avoid casts: `skipToken` instead of `enabled` for the Harness diff query (the ids are then
  narrowed to strings), destructuring with a `?? []` for the regex groups in `nextVersionName`, a
  `fillOf()` guard instead of reading `.fill` off `any` in the vendored chart tooltip.
- The jsx-a11y plugin is `eslint-plugin-jsx-a11y-x`, the eslint-community fork. The original package
  declares ESLint ≤ 9 as its peer, and its "Support for ESLint v10" issue is still open; the fork has
  the same rules under a `jsx-a11y-x/` prefix.

**Surprises / problems:**

- The ESLint config tests lint text that is not on disk, which the project service refuses ("was not
  found by the project service"). The test's ESLint instance lets those paths fall back to a default
  project, `tsconfig.app.json`; the rules themselves come from the real config.
- The vendored shadcn chart tooltip passed `item.payload` as the formatter's fifth argument, which
  Recharts types as the whole payload list. It now passes the list. Our only formatter reads just the
  value, so nothing on screen changes.
- jsx-a11y cannot see that a shadcn `Switch` is a control, so a `<label>` wrapping it fails
  `label-has-associated-control`. `htmlFor` plus the switch's `id` gives the same accessible name.
- Two of about eight full-suite runs had one test time out on a `findBy…` (once in
  `GameViewerPage.test.tsx`, once the lazy-viewer test in `App.test.tsx`); each file alone passed, with
  and without this change, and the next runs were green. The machine was also running other sessions'
  backend suites, so it looks load-dependent; #161's fix for the lazy-viewer test may not cover it all.

**AI-assisted development notes:** Claude Code implemented the ticket under the #146 brief; the red
output of each gate is in the PR body.

**Open questions:** type-aware lint is noticeably slower (it builds both TypeScript programs). If the
pre-commit hook's `--fast` run starts to drag, lint could move out of it and stay in CI.

---

## 2026-12-08 — The Game worker runs on anyio; asyncio only at two edges (#149, spec #146)

**Built:** `GameWorker` defaults its sleep to `anyio.sleep` and runs the stale-Game sweep through
`anyio.to_thread.run_sync`, so `application/` no longer imports `asyncio`. A new test in
`test_dependency_rule.py` walks every module under `application/` and fails on an `asyncio` import.
ADR-0015 gained a dated amendment naming the two places asyncio stays: the lifespan's background task
in `main.py` and the python-chess engine adapter.

**Why this way:** ADR-0015 said "anyio, not asyncio", but nothing checked it, so the worker drifted
(audit, ADR-0015 row). A rule that is only written down is a rule a future change breaks silently;
an import-graph test makes it a CI failure. The rule was narrowed to the application layer rather
than the whole package, because the two remaining uses are genuinely asyncio-bound: python-chess's
engine API is asyncio, and Starlette's lifespan runs on asyncio. Rewriting them in anyio terms would
only disguise that.

**Is it a methodology decision?** No, so `research-design.md` is unchanged. The worker runs on
anyio's asyncio backend, so the event loop and the code it runs are the same. The only behavioural
difference is which thread pool the sweep uses (anyio's limiter instead of the loop's default
executor), and the sweep runs once at worker start-up, before any Game, so no measured Turn or model
latency can change.

**Surprises / problems:** none in the code. The worker's tests passed unchanged, though they drive it
with `asyncio.run`: anyio's functions work under a plain asyncio loop.

**AI-assisted development notes:** implemented by a subagent under the spec's brief, test first at the
agreed seams (the dependency-rule test red first, the worker tests with fakes unchanged).

**Open questions:** the tests themselves still use `asyncio.run` and `asyncio.Event`; ADR-0015 governs
`src`, and moving the tests to `pytest.mark.anyio` is left to whoever next touches them.

---

## 2026-12-08 — Typed HTTP dependencies and one injected clock (#150, from #146)

**What:** every route now declares what it needs (`games: GamesDep`, `now: ClockDep`, …) through
typed FastAPI `Depends` providers in one public module, `adapters/http/dependencies.py`. It is the
only module that reads `app.state`; `main.py` still builds everything once. The queue routes had
imported `_configuration` and `_game_repository` from the games module; they now ask the providers.
The two queueing routes took `datetime.now(UTC)` themselves, while the Evaluation and Harness
version routes already used the app's clock; all four now take `ClockDep`.

**Why this way:** it is a prefactor for the error-shape and thin-handler tickets. Those will change
what routes raise and call, and a route whose collaborators are explicit parameters is easier to
move. It also gives tests one way to swap a collaborator, `app.dependency_overrides[provider]`,
instead of overwriting attributes on `app.state`. The #148 never-block tests moved to it, as their
journal entry asked. The 503 for a missing database, Model client or Referee moved into the
providers, so a route never sees `None`.

**How it is tested:** the refactor relies on the existing API suite staying green. The one new
behaviour test queues a Game through each queueing route with the clock overridden to a fixed time,
and reads the queued Game's timestamp back from `GET /api/games/{id}`. Before the change it showed
the wall-clock time. The dependency-rule test also gained two AST checks: no HTTP module except the
providers mentions `.state`, and none calls `datetime.now` or imports another module's `_private`
name.

**What was surprising:**

- **Which error wins changed in one corner case.** FastAPI resolves dependencies before it validates
  the body. A request with an invalid body to an app *without a database* used to get 422, and now
  gets 503. With a database, nothing changes. No test covered the corner, and 503 is arguably the
  more useful answer.
- **`start_game` needs a Model client it never calls.** It only refuses to queue a Game nobody could
  play. It takes `_model_client: ModelClientDep` as a parameter, placed after the configuration
  repository, so a request to an app with neither still gets "No database is configured." first,
  as before.

**AI-assisted development notes:** implemented by a ticket subagent following the spec brief; the
TDD skill's seam was the HTTP API against real PostgreSQL.

**Open questions:**

- `Clock` is imported from `application/game_lifecycle.py`, one of its three declarations; #168 is
  to settle on one alias.
- The providers are plain `def`s, so FastAPI runs each in its threadpool. They do no I/O, so `async
  def` would avoid the hops; it has not mattered at this request rate.

---

## 2026-12-08 — Frontend tests on MSW, shared fixtures and no real timers (#161, from #146)

**Built:** the frontend tests now mock the network with MSW instead of four hand-written `fetch`
stubs, each with its own URL table. `src/test/server.ts` holds the default handlers (a healthy API,
an idle queue, the Experiments, two Harness versions); a test overrides only what it is about with
`server.use(...)`, and a request no handler answers fails the test. Each API resource has one typed
fixture in `src/test/fixtures/` (health and queue are new, the Experiments moved out of the Game
fixture). A small `nth(list, i)` helper, written test-first, replaces the `as HTMLElement` /
`as ToolCall` casts, the Game polling tests advance time by `GAME_POLL_INTERVAL_MS`, and three
tests that each checked two behaviours were split (the Game poll "follows / stops when it ends", the
queue poll "re-reads / stops", and the queue's "stop / resume").

**Why this way:** a shared default API turns each test into a statement of what differs, which is
the part a reader needs. `recordRequests()` (MSW's `request:start` event) replaces counting calls on a
`fetch` mock, so "the viewer never asked for the Evaluations" is still checkable.

**Surprises / problems:**

- The flaky "loading state while the Game viewer loads" test failed again here (the `findBy…` 1 s
  timeout ran out while Vite transformed the viewer, ~1.3 s on this machine). The fix does not raise
  the timeout: the test now mocks the viewer's module with a promise it resolves itself, after having
  imported the real module. The loading state is checked while the module is held back, so it no
  longer depends on how slow the import is, and the release is instant.
- The "one poll fails" test used to sleep 50 ms to "let the 502 settle". There is nothing on screen to
  wait for (a failed poll keeps showing the Game), so the test now waits for the injected
  `QueryClient` to report the query as failed. That alone left a gap: TanStack Query tells React about
  a change on a later `setTimeout(0)`, so the render could still be pending when the assertions ran.
  In that one test the notification scheduler is set to `queueMicrotask`, so the render happens inside
  the `act` that waits. Swapping the page's `data` / `isError` checks makes the test fail, as it
  should.
- The current MSW is 3.x, not the 2.x the spec assumed: handlers come from `msw/http`, and
  `onUnhandledRequest` became `onUnhandledFrame`. The old option name is silently ignored at runtime
  (only `tsc` caught it), which would have left unhandled requests as mere warnings.

**AI-assisted development notes:** Context7 was checked for MSW's Node setup; it showed the 3.x entry
points, while the brief named v2. The type checker, not the tests, found the renamed option.

**Open questions:** should CI run Vitest with `--sequence.shuffle` permanently? It passed three times
here, but a random order in CI would also catch order dependence that creeps in later. The DOM
reach-ins the audit lists (`querySelector('[aria-hidden]')`, `th[scope="col"]`) remain; they check
what is hidden from or exposed to screen readers, which role queries cannot express.

---

## 2026-12-08 — Named values, one Turn-message render helper, no test-only code in src (#154, spec #146)

**Built:** `render_turn_message` now raises one domain `TurnMessageTemplateError` for every error
`str.format` can raise, with the reason preview has always shown. Preview maps it to 422 and the Game
runner aborts the Turn with it, catching only that exception. `GameResult` (PGN results, `*` for an
aborted Game) and `FinishReason` enums, Tool-name constants beside the Tools port, named
`<tool_result>` tags and named truncation and timeout limits replace the literals the audit listed.
`queue_game` left the Games port and both adapters; tests queue through `queue_games` with a
`queue_one` helper in `tests/game_seats.py`. The table-emptying helper moved to `tests/conftest.py`
and quotes each table name with the dialect's identifier preparer. Every `# type: ignore` in `src`
says why.

**Why this way:** the two render call sites had already drifted (preview caught four exception types,
the runner caught everything), which is the audit's PY-7 finding. Moving the catch into the domain
function itself, rather than a wrapper beside it, leaves no way to render a Turn message without the
check. `FinishReason` names only `stop`, the one value KingsTurn acts on: the Provider's finish
reason is still stored as sent, so an enum-typed field would have rejected values like
`content_filter` that the research data must keep. Tool names are plain `Final` strings, not a
`StrEnum`, because they are handed to the MCP server's registration and any change in how that
serializes would change a golden Tool text.

**Surprises / problems:** the drift was a real bug, not only style. A template such as `{fen[x]}`
raises `TypeError`, which preview did not catch: the request answered 500, while the same template in
a Game produced an aborted Turn with a bare `TypeError: string indices must be integers` event. Both
now give "The Turn message template cannot be rendered: string indices must be integers, not 'str'".
The runner's event keeps its `internal_error` kind, so its message carries the exception name in
front of the reason; a new event kind would have been a schema change for one rare case.

**AI-assisted development notes:** implemented by a subagent under the spec's brief, test first at the
two agreed seams (the HTTP API for preview, the Game runner with fakes); the rest relied on the
existing suite and the golden Tool texts staying byte-identical.

**Open questions:** the preview now derives the sample side's colour name from the board with
`chess.COLOR_NAMES`, one more copy of colour naming until #168 brings the one colour helper. The
frontend's literal `'submit_move'` (`features/games/toolCalls.ts`) is left to the frontend tickets.

## 2026-12-08 — API requests never block a Game in progress (#148, from #146)

**What:** three `async def` paths did synchronous SQLAlchemy work on the event loop that the Game
worker shares: queueing a Game (`POST /api/games`), creating a Harness version, and requesting an
evaluation (the route's existence check, and the Referee service's read and write). Queueing became a
plain `def` handler, which FastAPI runs in its threadpool. The other two must stay async (preview
calls the MCP Tool server; the Referee's search is async), so their repository calls go through
`anyio.to_thread.run_sync`. The anyio call sits in the application layer, which ADR-0015 already
allows.

**Why it matters for the thesis:** the worker's latency measurements (model-call latency, Turn
duration) are taken on that loop. A request holding the loop during a database round trip would add
its time to whatever the worker was waiting on. That is noise in a measured variable that nothing in
the stored data would reveal.

**How it is tested:** each request is held inside a repository call by a gated wrapper around the
real PostgreSQL repository. The test then waits for three more worker polls. Before the fix the
polls never came and the wait timed out; afterwards they arrive within milliseconds. The worker
announces each poll through a new `polled` callback (`AppDependencies.worker_polled`), so the test
waits on events and never sleeps. #160 can reuse this signal for the "claimed nothing" tests.

**What was surprising:**

- **The bug was invisible to every existing test.** A database call takes milliseconds locally, so
  no test could notice a stalled loop. Only holding the call open makes the stall observable.
- **"Stop after current Game" made a clean test bed.** A stopped queue is still polled, so the worker
  polls continuously without playing anything. No Game has to be scripted around the test.
- **The Referee service had the same flaw in the worker itself.** `GameEvaluator` read and stored
  synchronously in an `async` method. The worker evaluates Games one at a time, so this did not stall
  a Game, but its two database calls briefly held up any API request arriving at that moment. The
  same fix covers it.

**Open questions:**

- The gate swaps a repository on `app.state`. Once #150 introduces typed `Depends` providers, the
  test should use `dependency_overrides` instead.
- Should a test guard against new `async def` handlers that call repositories directly (an AST check
  like the dependency-rule test), or are the behaviour tests and review enough?

## 2026-12-08 — The Tools announce the draws the Game claims (#147, from #146)

**What:** `try_move` and `get_game_state` now judge "is the Game over" with `game_outcome`, the same
domain function that ends the Game. A `try_move` into a threefold repetition says `Status: threefold
repetition. The game is drawn.`, and `get_game_state` in a position where the Game is over adds that
status line as a ninth line. The Referee's search in the Game evaluation now calls `game_outcome` too,
instead of its own `is_checkmate` / `is_game_over(claim_draw=True)` pair. The `observe` and `calculate`
Tool sets are version 2 (experiments.md, research design §6).

**Why:** the standards audit found the Tools used python-chess's `board.outcome()` without claims, so
they knew only fivefold repetition and the 75-move rule, while the Game ends at the first claimable draw.
An Agent could be told "White to move" in a position where its Game was over. That is a rules bug in the
experiment, not only a style finding, because RQ2 compares how Agents use exactly these Tools.

**What was surprising:**

- **"Can be claimed" reaches one ply further than expected.** python-chess lets a draw be claimed when
  the side to move *has a move* that would make the third repetition or the hundredth halfmove. So the
  Game ends one ply before the repetition happens, when such a move exists (the existing evaluation test
  already showed this: the knight shuffle ends after 7 Moves, not 8). For the Tools this means a
  `try_move` can say `threefold repetition` about a position that has occurred only twice, because the
  opponent could repeat it next. That is what the Game would do, so it is correct, but an Agent that
  counts occurrences with `get_game_state` may find the wording odd.
- **In a real Game, `get_game_state` never shows the new line.** The Game ends before any Turn starts in
  a drawn position, so the fifty-move test uses a hand-built position (standalone mode can reach it).
  The bug that mattered in play was always `try_move`.
- **The Referee's search already behaved the same.** `is_game_over(claim_draw=True)` and
  `outcome(claim_draw=True)` agree, so that part was a refactor with the existing threefold evaluation test
  as its guard, not a red test.

**Stored Games check:** `scripts/find_unannounced_draws.py` replays every stored Game and re-judges each
valid `try_move` and `get_game_state` call with `game_outcome`; it reports the calls whose position the
Game ends in while the stored text did not say so. Run on 2026-12-08 against a copy of the local
development database (volume `kingsturn_db-data`, copied so the running stacks were not touched):
`Games checked: 0. Tool calls that missed the ending: 0.` The local database has no Games and no tool
calls at all, so there was nothing to be affected. A smoke run on hand-made data flagged the expected
calls (a v1 `try_move` into threefold, and a `get_game_state` where a repeating move was available).

**Open questions:**

- Run the script against the Azure database (`psql-kingsturn-pol`) before any v1 `observe` or
  `calculate` Games are pooled with v2 Games. As far as the seeds show, every Harness version so far uses
  `bare`, which has neither Tool, so no stored Game should be affected.
- Should the status line say *why* a draw is reached before the third occurrence ("the opponent can
  repeat the position")? Left as is: the Game's Termination is `threefold_repetition` either way.

## 2026-12-08 — The frontend organised by feature, with enforced entry points (#155)

**Built:** `frontend/src` moved from folders by file type (`api/`, `components/`, `pages/`, `lib/`) to
`app/`, `features/{games, harness-versions, queue, experiments}/`, `shared/` and `test/`, as the
standards audit proposed (ARCH-1, ARCH-2, ARCH-6). Every file moved with `git mv`; only import paths
changed, plus `TurnBudget`, which moved from the experiments API to harness-versions, where it is
defined. Each feature has an `index.ts`, and ESLint's `no-restricted-imports` rejects any other way in.

**Why this way:** each new screen (#29, #30, #32, #33) would have added files to folders every feature
shares; with feature folders, an agent working one ticket reads and changes one folder. The rule is
enforced by the linter rather than by review, because review is exactly where such drift slips
through. The rule was written test-first: `eslint.config.test.ts` lints snippets as if they sat in a
feature folder, through ESLint's Node API, and failed (no rule reported) before the rule existed.

**Surprises / problems:** `no-restricted-imports` matches import strings, not resolved files, so
"another feature's internals" has two shapes to catch: an alias path past the feature's name
(`@/features/queue/api.ts`) and a relative path that climbs into a sibling feature
(`../../queue/api.ts`). The second needs to know which feature the importing file is in, so the config
builds one block per feature folder (ESLint replaces a rule's options per block instead of merging
them). The rule does not see dynamic `import()`, which matters for the one there is: the Game viewer's
code splitting (#129) now loads the whole games entry point lazily. That stays correct only while no
other module imports games' values, so the architecture doc says so. A test that the lazy Game viewer
shows "Loading…" (`App.test.tsx`) fails intermittently on this machine both before and after the move,
because it waits on a real 1 s timeout while Vite transforms the viewer; #161 (no real timers) covers it.

**AI-assisted development notes:** an implementer subagent did the move from the audit's proposed
layout; the placeholder screens (Models, Spending, Compare) went to `app/placeholders/` instead of
empty features, so a feature folder appears with its ticket.

**Open questions:** should the placeholder screens become feature folders now, so the screen tickets
only fill them in? Would `eslint-plugin-boundaries` be worth a dependency once there are seven
features?

---

## 2026-12-08 — Retrospective over 20 agent sessions: fixing the environment, not the code

**Built:** a retrospective over the 20 Claude Code sessions of 2026-12-03 to 12-08 (about 3,400 tool
calls), run with Matt Pocock's `retro` skill (still "in-progress" in the plugin, followed by hand). It
looks for where the agent struggled and changes the *environment* so the next run goes better. The owner
accepted eight of nine candidates; they landed together, without issues, at the owner's request:

- inline-script edits (`python - <<EOF`, `node -e`) had corrupted files more than ten times (NUL bytes,
  `\n` turned into line breaks, backticks run as commands) although `CLAUDE.md` warned against them.
  Now a PreToolUse hook warns when a command writes files that way, and CI fails on NUL bytes
  (`scripts/check_text_hygiene.py`);
- a mypy failure piped into `tail` once let a broken commit through, and ruff findings surfaced only
  after the fact. Now `scripts/check.sh` runs every CI check locally with `pipefail`, a git pre-commit
  hook runs its fast half, and a PostToolUse hook runs ruff on every edited backend file;
- parallel PRs collided on `CHANGELOG.md` and this journal in at least 14 rebases: both now merge by
  union (`.gitattributes`);
- mypy now checks the tests too (24 errors fixed: stale annotations and string literals where an enum
  is expected), ruff bans `print` outside the two command-line modules, and the frontend has Prettier
  with a CI check (one formatting-only commit, 20 files);
- the host test loop is documented; the test database default follows `POSTGRES_HOST_PORT`;
  worktrees get their own Compose project; `CLAUDE.md` rule 9 says Claude watches CI itself and
  reviews at `high`; issues are searched before new ones are filed; the gotchas went into
  `docs/agents/shell-and-tools.md`, and a subagent brief into `docs/agents/subagent-brief.md`.

**Why this way:** the retro skill's rule is that a *mechanical* mistake gets a deterministic check and
only a *judgement* call gets prose. The heredoc rule is the proof: it sat in `CLAUDE.md` for days and
the corruption kept happening, because a prohibition in an always-loaded file competes with everything
else in context. A hook that fires at the moment of the mistake, and a CI check behind it, do not
depend on attention. `CLAUDE.md` itself got shorter in places: details moved into docs behind
pointers.

**Surprises / problems:** the strongest signal was not a tool error but the owner's own messages:
about 16 turns across 9 sessions just said "green" or "merge it", because the sessions believed they
could not watch CI, while one session simply ran `gh pr checks --watch` and merged alone. The test
database URL that agents typed 14 times by hand was already the default in `conftest.py`; nothing
documented it. Two candidates were declined or limited: branch protection (skipped by the owner), and
permission allow rules for `gh pr create` and the CI monitor, which Claude may not add to its own
settings, so the owner adds them. The frontend suite has a flaky timing test (the lazy Game viewer's
loading state, 1 failure in 4 runs), which #161 already covers.

**AI-assisted development notes:** four read-only subagents each read five compacted transcripts
(a script cut 75 MB of JSONL to 1 MB), and their claims were checked against the repo before the
report: several fixes they proposed already existed (`.gitattributes` LF normalisation, the
attribution setting), so they were dropped.

**Open questions:** does GitHub's web merge honour `merge=union`, or only local merges and rebases?
Should a fake-model mode let the UI be exercised end to end without Foundry (it is not built yet)?

## 2026-12-08 — Portable Claude Code setup for a second machine (#175)

**Built:** development continues on a second Windows machine, signed in to a different Claude
subscription. `.claude/settings.json` now declares the 12 plugins the project uses and the 4 marketplaces
beyond the official one. The `attribution` setting blanks the commit and PR attribution, so the "no AI
attribution" rule (CLAUDE.md rule 8) is enforced by the tool, not just remembered. The rules that lived
only in Claude's per-machine memory moved into `CLAUDE.md`: decisions go into `research-design.md`
immediately; the Azure region policy and cost limits; the owner's context; the heredoc pitfall.
`bootstrap-dev.ps1` gained a Claude part (CLI, marketplaces, plugins, language servers, user settings,
`.env`) and a `-ClaudeOnly` switch. `docs/guides/new-machine-setup.md` walks through the rest.

**Why this way:** the Claude setup sat in three places, and only one of them travelled with `git clone`.
Most plugins had been added from the claude.ai plugin directory, so they were tied to the account. On
another subscription they would have to be found and clicked again, one by one. Declaring them in project
settings makes the repo the single source of truth. Every one of them also exists in a public git
marketplace (`anthropics/claude-plugins-official`, `anthropics/knowledge-work-plugins`, `docker/skills`,
`xiaolai/grill-for-claude`, `nextlevelbuilder/ui-ux-pro-max-skill`). Memory notes are keyed to the
folder path on one machine, so `CLAUDE.md` is the right home for any rule meant to last.

**Surprises / problems:** project-level marketplaces apply only once the folder is trusted, and they are
ignored without any message before that. The bootstrap script therefore adds them explicitly too, at
`--scope local`, so the git-ignored `settings.local.json` receives the declaration and the committed file
does not. The script was tested end to end with `USERPROFILE` pointed at an empty folder: all 5
marketplaces were added and all 12 plugins installed. Account-level connectors (Context7, Microsoft
Learn) and Anthropic's own skills cannot be declared in a repo at all; the guide lists them as a manual
step.

**AI-assisted development notes:** Claude found the plugins' real sources by reading each synced plugin's
`plugin.json` and the official marketplace index, not by guessing repository names. Context7 confirmed the
`extraKnownMarketplaces`/`enabledPlugins`/`attribution` settings and the `claude plugin` CLI.

**Open questions:** if the second account also adds the same plugins from the directory, every skill
loads twice. The guide warns about this; a hook that detects duplicates would be overkill for now.

---

## 2026-12-07 — Notes in the Game viewer (#136, follow-up to #23)

**Built:** the Turn trace shows two optional blocks: "Note received" after the Turn message and "Note
written" after the timeline. A truncated Note says "Cut to N characters", with N taken from the Agent's
Turn budget (`max_note_chars`). The Turn type in `api/games.ts` gains the three Note fields.

**Seams (agreed before any test):** the viewer screen only, through `App` with `fetch` faked, as before.
A separate fixture, `gameWithNotes`, derives from the recorded Game (ply 1 writes a cut Note, ply 3
receives it), so no existing test changes. The test was red first: no "Note written" region existed.

**Why this way:**

- *The Note received is shown although the Turn message already ends with it.* The block makes it
  findable at a glance and does not depend on the Turn message's wording, which belongs to the `+memory`
  layer version.
- *The limit comes from the Turn budget, not a literal 500.* The review of #23 noted that the tool
  description says 500 even if a Harness version set another limit. The viewer at least reports the limit
  that was actually applied. Until the Experiments load it says "Cut to the Note length".
- *Each block is a labelled `section` region*, so screen readers and tests find it by name.

**AI-assisted development notes:** `/tdd` and the `kingsturn-ui` conventions, in the same session as #23.

**Open questions:** none.

## 2026-12-07 — Memory and Knowledge Tools: Notes and the opening book (#23)

**Built:** the optional Tool layers `+memory` (`write_note`) and `+book` (`lookup_opening`), which can be
added to any base Tool set (`calculate+memory+book` …). A Note of at most 500 characters is cut and flagged
if longer. It is shown at the end of the same Agent's next Turn message and stored on both Turns
(`note_written`/`note_truncated` and `note_received`, migration `0010`). `lookup_opening` answers from
the Lichess chess-openings book, vendored at commit `48a8c0e` (ADR-0025).

**Seams (agreed before any test):** `play_turn` with the fake Model and the real in-process MCP server for
the Tool texts, the truncation flag and which Tools each layered set offers; the HTTP API (`POST
/api/games`, `GET /api/games/{id}`) for a Note crossing from Turn 1 to the same Agent's Turn 3. The book
loader has no tests of its own; it is tested through `lookup_opening`.

**Why this way:**

- *A Note lasts one Turn* (decided with the owner): memory stays a deliberate, countable act. See
  research-design §5.
- *The Note crosses Turns in the Game runner, not in the Tools.* The runner already carries the opponent's
  last move between Turns, so it carries each side's Note the same way. The Turn's Tools stay a function of
  the Game alone, and `render_turn_message` stays pure.
- *The book lives in the domain as data* (ADR-0025): a port and adapter would have needed wiring through
  four layers for a file that never varies between deployments.
- *Expected book texts were read off the TSV by hand* (grep for the lines through a position), never
  recomputed by the code under test. For the "not in book" position, a grep for every line combining
  `Bb5`, `Nxe4` and `Re1` first ruled out a transposition back into the book.

**Surprises / problems:**

- The red → green rhythm slipped twice. The truncation and "last Note wins" tests passed on first run:
  writing the minimal `write_note` already settled both cases. Likewise, the five book-text tests went red
  together, because a missing Tool set fails them all the same way. They pin behaviour rather than
  having driven it.
- Parsing the book takes ~3.6 s, once per process, on the first `lookup_opening`. EPD for ~40k positions
  is the cost. That is acceptable for one in-process worker, but it blocks the event loop once (see
  ADR-0025).
- The Turn message can now contain the Model's own text, so it goes through the NUL replacement too
  (ADR-0017). Before, the template made that unnecessary.

**AI-assisted development notes:** `/tdd` skill; the seams and the two design questions (Note lifetime, book
source) were put to the owner before the first test. Docker ran the backend checks.

**Open questions:**

- The Game viewer does not show Notes yet. The API serves them, but `frontend/src/api/games.ts` does not
  type them.
- Should a Harness version with `+memory` mention the Note in its system prompt, or is the Tool description
  enough? This needs a decision when the first `+memory` Harness version is seeded.

## 2026-12-07 — Basic Game viewer with Turn trace (#20)

**Built:** the first screen that shows a Game: `/games/<id>` with the board, the move list, and the Turn
trace of the selected move (Turn message; model calls, tool calls and Infrastructure events in order,
each expandable to the raw text; statistics against the Turn budget). A queued or running Game is
re-fetched every 2.5 s and the newest move stays selected; polling stops when the Game ends. New
dependencies: react-chessboard 5 (MIT) behind one `GameBoard` wrapper, and chess.js (BSD-2) to apply a
played move to a FEN and to read the board when placing ghost arrows.

**Seams (agreed before any test):** the viewer screen rendered through `App` with `fetch` faked to
serve a recorded Game fixture; `lib/replay.ts` as a unit seam for the notation logic; polling through
the screen with fake timers. Each slice was red first, except the notation edge-case table (castling,
pawn captures, disambiguation, ambiguity, malformed arguments): the parser written for the ghost-arrow
slice already covered it, so that table pins behaviour rather than drove it. The polling test was
checked by mutation: with `refetchInterval` off it fails, and with polling that never stops it fails.

**Why these choices:**

- *Ghost arrows from text.* The API stores what the model submitted, not squares. An illegal move
  cannot be fed to chess.js (it rejects it), so the origin is worked out from the position before the
  Turn: UCI gives both squares; SAN gives the target and a piece type, and the origin is the single own
  piece that fits. When several pieces fit, no arrow is drawn rather than a guessed one, since a wrong
  arrow would misreport what the model meant. Every attempt stays in the trace either way.
- *Arrows on the position after the move.* The viewer shows the board after the selected Turn (as a
  move list normally does), with that Turn's attempts drawn over it. The attempts were made in the
  position before, so an arrow can start on a square the moved piece has left; the last-move highlight
  makes this readable. Showing the position before would hide the move actually played.
- *Turn budget from `/api/experiments`.* The Game endpoint serves only the Agent's id, name and model.
  Rather than widen the Game response now, the viewer joins the Agent to its Harness version from the
  Experiments list (statistics show the counts alone until it has loaded). This is the same open
  question as in the read-model entry: whether a Game should carry its Agents' Harness versions.

**Surprises / problems:**

- react-chessboard renders every piece as a focusable `role="button"` even with dragging off, plus a
  dnd-kit live region with `role="status"`. The keyboard test tabbed into 32 pieces before reaching the
  move list. The board is now `inert`, and the position, last move and arrows are repeated as screen-
  reader text, which is also what the tests assert on instead of react-chessboard's DOM. jsdom does not
  implement `inert`, so the test checks that every focusable piece sits inside the inert subtree.
- With all timers faked, a TanStack Query re-fetch resolved but React never re-rendered: query
  notifications and React's scheduler also run on timers. Faking only `setInterval` (what
  `refetchInterval` uses) and awaiting the screen with `findBy…` fixed it.
- The "thinking…" indicator cannot list the current Turn's tool calls: a Turn is stored only when it
  ends. It names the side to move for now; #123 makes the in-progress Turn readable.

**Review (PR #124):** the code review found three real bugs, each fixed test-first. (1) A model call
that finally fails has no model call record, but its transient failures carry its sequence, so the
timeline dropped them; it now lists every event. (2) TanStack Query keeps the data when a background
poll fails but sets `isError`, and the page checked `isError` first, so one 502 blanked the viewer; it
now renders whenever data exists. (3) A Game that never loaded (wrong id) was polled forever; polling
now stops on an error with no data. Smaller fixes: a move chess.js refuses no longer crashes the
screen, and Infrastructure events expand to their raw request and response.

**Open questions:**

- No screen lists Games yet, so the viewer is reached by URL only (the Experiment screens will link to it).
- Whether the Game response should carry the Agents' Turn budgets (see above), which would remove the
  second request.

## 2026-12-07 — The sweep's log line says how it closed a Game (#121, follow-up to #119 / PR #120)

**Built:** The start-up sweep's log line now depends on how the Game was closed. A Game it aborted is still a
WARNING, worded "Swept orphaned Game <id>: aborted, the Turn under way was lost" (or "its last Turn was
already aborted"). A Game it finished from its stored Turns is an INFO line, "Finished Game <id> from its
stored Turns: the Forfeit (model_call_limit)" for a Forfeit, or "the rules (checkmate)" / "(stalemate)" for a
Move that ended the Game. `_close_orphaned` now returns the new status with a short reason, and the sweep logs
it. Nothing stored or served changed, and `sweep`'s return value and signatures are the same. Tests are at the
`GameWorker.sweep` seam with `caplog`: an aborted orphan, a Forfeit finished by the sweep, and a mate finished
by the sweep, each pinning the level and the key words.

**Why this way:** #119 made the sweep finish Games the rules had decided, but it kept the old "Swept orphaned
Game ...: finished" WARNING. A WARNING that calls a complete Game "orphaned" reads as lost data, and an operator
scanning the logs cannot tell a finished Game from an aborted one. The fix is wording and level only, so it
stayed inside the lifecycle module and did not widen any port. Returning the reason from `_close_orphaned` keeps
the log decision next to the branch that knows the reason, so no second function has to re-derive it.

**Surprises / problems:** The aborted-orphan test passed on main. That is correct: its wording already said
orphaned and aborted, and the ticket asks that it stays WARNING, so it is a guard, not a red test. The two
finished-by-sweep tests were red on main for the right reason: the level was 30 (WARNING) where 20 (INFO) was
expected, and the line did not name the reason. The first Docker run failed because the default Postgres port
5432 was already held by another stack; a unique project name alone did not avoid it, so `POSTGRES_HOST_PORT`
has to be set on every compose command.

**AI-assisted development notes:** Test first at the worker seam. The red tests went in as their own commit
before the change, then the change went in as a second commit. The worker logs were checked against the
existing `caplog` tests, which still pass unchanged.

**Open questions:** Log lines from before this change still read "Swept orphaned Game ...: finished" at WARNING,
so any log search written against the old wording has to match both. The ADR-0016 amendment (#68) quotes the
old opening words "Swept orphaned Game <id>"; it still holds for the aborted case, and the ticket asked for no
ADR change. Should the INFO line also be written to a structured log field, so a thesis analysis of sweeps can
count finished and aborted Games from the logs instead of the database?

---

## 2026-12-07 — A Game its last Move ended is finished by the sweep, not aborted (#119, spec #92)

**Built:** The start-up sweep, when a `running` Game's last stored Turn is a Move, replays the stored moves
from the start FEN and asks the runner's own question: is the position over by the rules? If so the Game is
finished through the lifecycle's `finish_by_rules`, with the same result, termination and PGN the runner
writes. If not, it is aborted as before. The decision is `game_outcome`, the function the runner's loop
calls after each Move, so the two paths cannot disagree. Tests are at the `GameWorker.sweep` seam with the
in-memory repository: a mate, a stalemate, a Move that does not end the Game (still aborted), a swept Game
equal to a normally played one, a second sweep, and a race with another sweep.

**Why this way:** #100 solved the Forfeit case by reading the last Turn's outcome. A Move that ends a Game
is the same kind of loss, and the owner decided to mirror #100 and to make "over" mean exactly what the
runner checks, so a swept Game and a normal one cannot differ. Reusing `finish_by_rules` rather than writing
a sweep-only close keeps one path for the closing PGN and result. The repository port did not need a new
read or write: `RunningGame` already carried the stored moves and the last Turn's outcome from #100, so the
replay has what it needs. No migration, no schema change, no new event kind; a Game ended by the rules has
no lost model call to flag as `possibly_billed`, so no `orphaned` event is added.

**Surprises / problems:** The fix was smaller than the ticket suggested. The contract suite and both
adapters needed no change, because the port already reported enough. The guard test for a Move that does
not end the Game passed on main before the fix, as it should: it pins behaviour that must not move.
The red commit held three tests (mate, stalemate, and the second-sweep idempotence on a finished Game), all
failing with `ABORTED` where `FINISHED` was expected. The idempotence test failed on main for the trivial
reason that the first sweep aborted the Game, so it is weaker evidence than the other two. The sweep's log
line still says "Swept orphaned Game ...: finished" for a Game that was not orphaned in the old sense. That
wording is the #100 wording and was left alone.

**AI-assisted development notes:** Test first at the worker seam, following #100's pattern. The regression
commit was red before any code change; the fix is one branch in `_close_orphaned`. The shell refused one
compound command that appended to the ADR, so that edit was made with the file editor instead. No
Co-Authored-By trailers were added, per the repo rules.

**Open questions:** Should the sweep also finish a Game whose start position is already over by the rules,
with no Turn stored? That case cannot arise from the runner, since it checks before the first Turn, so it was
left out. Should the sweep log line say "finished by the rules" rather than "orphaned"? The Games already
aborted this way are not migrated; any thesis analysis that pools them must count them as aborted, as
`experiments.md` says.

---

## 2026-12-07 — The HTTP adapter reads the configuration through the ports, and the Illegal move kind docs are generated (#106, spec #91)

**Built:** The configuration port gained `list_experiments()`, which returns `ExperimentReadModel` values
(id, name, and the Agents as domain values with their domain Harness version). The Postgres adapter maps
its rows once. `GET /api/experiments` and the Agent and Harness version responses are built from those
values, so the HTTP adapter imports no persistence tables and no SQL repository. The configuration and
Game repositories both reach it through `app.state`, set in `main.py` the way the Game repository already
was (B5). The Illegal move kind property now has an OpenAPI `description` generated from the
`IllegalMoveKind` enumeration. ADR-0022 records the decision and supersedes the last line of ADR-0021.

**Why this way:** Spec #91 says the HTTP adapter should be a mapper and nothing else. The configuration
listing was the last place it still held rows. Harness version data now comes from the domain value, so
the next field a Harness version gets is one line in the response and one in the mapping, not a second
row read. The generated description is there so that a new Illegal move kind shows up in the API docs
without someone remembering to edit them.

The order was the ticket's. Before any production change, a characterization test pinned the served
`GET /api/experiments` JSON, captured from `main` into `tests/fixtures/golden/experiments_slice_one.json`
(two Experiments, two Agents each, both Harness versions, 503 without a database). It passed on `main`
and it passed unchanged at the end. Then three red tests: the port returns `ExperimentReadModel`
(red: `ImportError: cannot import name 'ExperimentReadModel'`), the OpenAPI description (red:
`KeyError: 'description'`), and an architecture check that the HTTP package imports no persistence rows
or SQL repositories (red: it found `games.py` importing both). Each went green with the least code
that made it pass. The OpenAPI dump before and after was taken from the app object in the API image.

**Surprises / problems:** ADR-0021 said that generating the Illegal move kind list would change the
served OpenAPI text. Measured on `main`, it does not change anything that was there, because pydantic
never put the attribute docstring into the document: the hand-written list was in the Python source only.
So the one real change is one added `description` key on that property. The wording is the old docstring's
word for word. Its one annotation, that a move already played takes precedence, cannot come from the enum,
so it sits in a small mapping beside the generator. The configuration port has no in-memory double, so
there is no contract suite for it; the listing is tested on Postgres alone.

**AI-assisted development notes:** Worked as a single agent in a worktree, following the ticket's TDD
order. Ruff's line-length check caught two long test lines after the first green run. `ruff format` was run
once in the container, which touched two production files.

**Open questions:**
- `health.py` still imports `DatabaseStatus` and `NOT_CONFIGURED` from `persistence/database.py`. They are
  not rows or repositories, so the rule as written allows it, but a later ticket could move them to the
  application if the HTTP adapter should import nothing from persistence at all.
- `main.py`'s game worker still builds its own `SqlGameRepository`, not the one on `app.state`. Two
  instances of the same stateless adapter, so no behaviour depends on it; the composition root could share
  one.
- Whether the annotations for each Illegal move kind belong with the enumeration in the domain, where a
  future reader would look first, or in the API layer, where the wording is. Kept in the API layer for now.

---

## 2026-12-07 — Model-call recording next to the ModelClient port, with an injected Price table (#103, spec #93)

**Built:** A new application module, `application/model_call_recording.py`, with one public function,
`record_model_call(sequence, model, outcome, price_table)`. Its outcome is the `ModelResponse` or the
`ModelCallFailure` the port raised. It returns the model-call record (priced with the table given, or
none for a failed call), the `transient_failure` events of the retried attempts, and the final failure's
event, which aborts the Turn. The Agent loop now only calls the model, asks the module, stores the result
and applies the Turn rules and the conversation messages. It has no field-by-field copy of a port exception
(the grep in the PR is empty). `play_turn` takes an optional `price_table`, defaulting to the current table,
so the Game runner is unchanged. The three port failure classes share a base class, `ModelCallFailure`, so
the loop catches one type. Adding a failure kind is one exception subclass, one enumeration value and one
`case` in the module (documented in `docs/architecture/README.md`).

Red and green went in the order the ticket asks. The first commit is a Turn-level test that passes a test
Price table (version `test-v1`, 2.00 and 8.00 USD per 1M) and expects the cost `0.006` for 1000 input and
500 output tokens. It failed with `TypeError: play_turn() got an unexpected keyword argument 'price_table'`.
The green commit adds the parameter and nothing else. The unpriced case followed as its own test.

**Why this way:** The spec asks for the Turn's trace to stay byte-identical, so the work is a move, not a
change of rules. The module sits in `application/`, next to `ports/model_client.py`, not inside `ports/`:
the ports package holds port definitions, and this is a use of them. The loop's `_store` applies the
recording in one fixed order (model call, transient events, then abort), the order the old code used.
Setting the price table on the call site, not on the module's default, keeps the production default in one
place (`play_turn`'s parameter, which is `CURRENT_PRICE_TABLE`).

**Surprises / problems:** The unpriced test passed on its first run. That is correct: the domain already
returns no cost for an unknown Model, and the old call site already left the version out. It is kept as a
characterisation test, not as a red step, and the commit message says so. Adding the base class to the
port made ruff's N818 (exception names need an `Error` suffix) fire on the new base only; the three
subclasses then carried `noqa` directives that ruff flagged as unused (RUF100). The fix was to keep the
existing "domain wording" noqa on the base alone. A first edit to the loop failed because the text I
passed still said `CURRENT_PRICE_TABLE`, which the green step had already replaced, so I re-read the block
before the second try. No existing test changed: all 304 backend tests pass, and `test_turn_rules.py` has
only two new tests, and the shared `play` helper is unchanged.

**AI-assisted development notes:** Claude Code (Haiku 5.5) on a worktree branch from up-to-date main,
test first at the `play_turn` seam with the fake Model client and the real in-process MCP tool server. The
checks ran in Docker with a separate Compose project and a free Postgres port. Ruff, format, mypy and the
full pytest suite are green.

**Open questions:** Whether the Game runner should pass `CURRENT_PRICE_TABLE` explicitly. The ticket allows
it, but the value is the same, so I did not change the runner. Whether the pricing tests in `test_pricing.py`
should move to the recording module once a second caller needs a non-default table. And whether a port
failure should carry its own translation into a kind, instead of one `case` per class, once more Providers
add failure shapes. Those are for later tickets.

## 2026-12-07 — An aborted Turn keeps its earlier transient failures (#98, spec #93)

**Built:** An aborted Turn now stores every failed attempt of the failing model call before the final one
as a `transient_failure` event, ahead of the unchanged `provider_unavailable` event. The fix is a shared
helper in the Agent loop that turns transient failures into events, used by the success path and the
abort path. The fake Model client can raise a `ProviderUnavailable` with earlier failures, built the way
the Foundry adapter sets them, and the model-client contract pins that shape for both implementations.
The regression test is at the `play_turn` seam: a 429 with Retry-After, then a 503 flagged
`possibly_billed`, then a final 503.

**Why this way:** The Provider adapter has collected these failures since #42, and its tests check it,
but the Agent loop never read the attribute. So the bug was in the last step only: the adapter was right.
The earlier events link to the call's would-be sequence, not to a model-call record, because the failed call
has none. The spec permits that, and the event kind already tells an earlier attempt from the final failure,
so no field was added. The linking decision and the research-data change are in `experiments.md`.

**Surprises / problems:** `ModelRequestRejected` and `ModelClientNotConfigured` never carry earlier failures:
the adapter retries only `ProviderUnavailable`, so only that branch needed the change. The red run failed
for the right reason: the trace held the final event alone. Aborted Games stored before the change are not
migrated, so their traces will look thinner than the new ones.

**AI-assisted development notes:** Claude Code (Haiku 5.5) worked from the spec and the issue in a worktree,
test first: the fake and the contract came in their own commit, then the red regression test alone, then
the fix. The full backend suite, ruff and mypy were run in Docker.

**Open questions:** Whether the would-be sequence convention deserves an ADR, or whether experiments.md is
enough (it currently is, per the ticket). Whether the final `provider_unavailable` event should also carry
the would-be sequence, so every event of an aborted call links the same way: left as it is, because the
ticket asks that it stay exactly as today.

## 2026-12-07 — Malformed tool calls are classified by the Turn's Tools (#101, spec #90)

**Built:** The last classification the Agent loop did itself is gone. `MalformedToolCall(result, reason)` is
a fourth variant of the Tool call outcome (`application/tool_call_outcome.py`). `run_tool_call(session, name,
raw_arguments)` in `application/turn_tools.py` is the one place that classifies a call which never reaches a
Tool: a name that is not offered, arguments that are not a JSON object, and a `ServerRefusal` from the
session, which it maps to the same variant. The loop calls it, records the outcome, and keeps only the budget
rules and the skipped-after-end rule. The `MALFORMED` prefix and every message text are unchanged. The
`FailingCloseToolServer` helper now annotates `Toolbox` instead of `TurnTools`.

**Why this way:** The spec allowed three shapes: a variant of the outcome, a session-level function, or a
component that wraps the session. I took the simplest one that puts the rule in one place. The name check
needs `session.functions`, the JSON check needs the raw argument text, and the refusal needs the port's
`ServerRefusal`. Putting all three in the MCP adapter would have made every future session adapter repeat
them, and the ticket asks for one implementation. Passing the raw argument string through the port instead
would have made the port parse arguments, which is the Turns' Tools' job. A wrapper function over the
`ToolSession` port keeps MCP out of the application layer (ADR-0012), keeps the loop free of MCP and JSON
knowledge, and lets the classifier be tested through its own public function. `ServerRefusal` stays in the
port as the adapter's signal. The loop no longer sees it, which is the goal the spec sets. No ADR: the
choice is easy to reverse and the spec covers it.

**Surprises / problems:**
- The grep the ticket asks for still matches two lines in `agent_loop.py`, and both are correct. Line 223 is
  the Forfeit rule for `MALFORMED_TOOL_CALL_LIMIT`, which is Turn budget and stays in the loop by design. Line
  248 maps an already-classified variant to its stored validity `ToolCallValidity.MALFORMED`. That is
  recording. The pattern was written to catch the old `_Malformed` placeholder and the helper, and neither
  remains.
- The red step failed at collection, not per test. The new imports (`MalformedToolCall`, `run_tool_call`) do
  not exist before the change, so the whole `test_turn_rules.py` module errors. The pinned Turn-level tests
  (unknown Tool, non-JSON arguments, server refusal, Forfeit at the malformed limit, the skipped second call,
  the bare-Tool-set pin) were not edited, and they pass unchanged after the change, along with the new
  classifier tests. A tighter red would have needed a stub for the new names, which would have been
  scaffolding for its own sake.
- My working worktree disappeared partway through (the session was resumed), so the work was redone in a new
  worktree cut from the current `origin/main`. Nothing had been changed in the lost one. The main checkout has
  an untracked file that belongs to another session, and I left it alone.
- The ticket asks for the `ServerRefusal` path to be invisible to the loop. It is still visible to
  `run_tool_call`, which is the only caller, so the loop's import list shrank.

**AI-assisted development notes:** Written by a Claude Code agent (Haiku 5.5) from ticket #101 and spec #90.
Strict red-green: the new classifier tests were written and collected against the missing names first, then
`run_tool_call` and the variant were added. The full backend suite (296 tests, 6 of them new), ruff and mypy
pass in Docker. The ruff fixes were an import sort and two line lengths.

**Open questions:**
- `test_game_runner.py` still annotates its test server's `open` with `TurnTools`. The ticket limits the
  cleanup to `test_turn_rules.py`, so I left it. It is the same one-word fix.
- `ServerRefusal` could become a `MalformedToolCall` inside the adapter, which would remove the port's
  refusal type entirely. I kept the mapping in `run_tool_call` so the rule lives in one place. Whether a second
  session adapter would make that choice wrong is an open question for when one exists.
- Whether the Tool set's function names should be checked once per Turn, not once per call. That would be
  faster, but it would move the check out of the seam the test covers.

## 2026-12-07 — The Turn's Tools return a Tool call outcome (#99, spec #90)

**Built:** `submit_move` no longer leaves four public flags on `TurnTools` (the accepted move, the
Notation mismatch, the last rejection text and its kind) for the Agent loop to read and reset. It returns a
typed outcome (`application/tool_call_outcome.py`): `ValidToolCall`, `IllegalMoveAttempt` (kind, reason),
`AcceptedMove` (move, SAN, Notation mismatch), each carrying the text the Model is told. The MCP adapter
hands the outcome back through the session it controls, so the loop never parses result text. The loop
turns every outcome into a `ToolCallRecord` in one place, and applies the Turn budget rules. `ToolServer`
now takes a `Toolbox` abstraction instead of the concrete `TurnTools`. Before the refactor, a test-only
Tool set (the bare Tools plus a non-move `probe`) was added: the MCP server takes its Tool sets as a
parameter, so the test can serve a Tool that is not a move through the real in-process server. A test
pins the byte-for-byte function definitions offered for `bare`. No stored field, result text or Tool
description changed.

**Why this way:** The rule that says whether a tool call is valid, an Illegal move attempt or an accepted
move was split: the Tools set the flags, the loop reset two of them before each call and interpreted the
rest. A mistake in that order would mis-record research data without any error. Whoever classifies a call
now owns the rule: the Tools know what their own call did, so `submit_move` says "illegal, kind X" in the
same expression that builds the text the Model reads. The loop keeps only what needs the whole Turn: the
budget, the skipped-after-end rule, and the conversation. Adding a Tool or a recorded attribute of a call
should now touch the Tools and the adapter registration, not the loop's flag handling. The malformed
classification stays in the loop on purpose: it needs the list of offered functions and the server's own
refusals, and moving it is ticket #101.

**Surprises / problems:**
- The red step did not fail on a stale flag, as the ticket's example suggested. The first version of the
  non-move test failed at collection, because the hook it imports did not exist yet. The stale-flag risk was
  never reachable through the old loop, which reset the flags before every call. The test is still the
  right pin: it covers an illegal attempt followed by a non-move call, which is the sequence where a
  missed reset would have counted the probe as an Illegal move attempt.
- The hook is a parameter on `McpToolServer`, not a test-only branch in production code. The registration
  of each Tool set is a function of the server, the Turn's Toolbox and the report callable. This keeps the
  real MCP server in the test, at the cost that every served Tool has to call `report` itself.
- How the outcome crosses MCP: MCP results are text, so the adapter keeps the outcome in a list owned by the
  session, cleared before each call. Other options were a structured tool output (more of MCP's types in
  the adapter, and a second representation of the outcome) and parsing the text back (what the ticket
  rules out). The list is adapter-internal state, and the loop cannot see it. A call that the server
  reports as successful without reporting one outcome raises, so a Tool that forgets `report` becomes an
  internal error rather than a silent valid call.
- `Toolbox` is a Protocol that lists the Turn's Tool functions, so each new Tool adds a method there.
  That is the cost of a typed port; a registry keyed by name would avoid it but would give up the typed
  arguments. The `FailingCloseToolServer` test helper still annotates `TurnTools`. Tests are not type
  checked (mypy covers `kingsturn` only), so this does not break the checks.
- The stored trace is unchanged: the notation mismatch is still `NULL` on skipped and malformed calls and
  on the call that submitted an accepted move as `true` or `false`.

**AI-assisted development notes:** Written by a Claude Code agent (Haiku 5.5) from ticket #99 and spec #90.
The pin test was captured from the running code before any production change. The refactor was made in
one commit after the pin and the probe test, and all 284 backend tests passed before the docs were
written. Ruff's import sorting and formatting were applied to the new test lines.

**Open questions:**
- Malformed tool calls (ticket #101) will need a variant or a `ServerRefusal` path in the outcome type.
  The loop's `_Malformed` placeholder is where that work starts.
- Whether `Toolbox` should become per Tool set once `observe` and `calculate` add Tools with different
  shapes. For now one Protocol with one method is enough.
- The first new Tool should add a `play_turn` test for its own valid call, now that the probe test covers
  the mechanism.

## 2026-12-07 — Infrastructure event kinds become a domain enumeration (#96, spec #93)

**Built:** `InfrastructureEventKind` (a `StrEnum`) in `domain/turns.py`, with the six values that were
already stored: `provider_unavailable`, `request_rejected`, `not_configured`, `transient_failure`,
`internal_error`, `orphaned`. `InfrastructureEvent.kind` is typed with it, and the Agent loop, the
internal-error constructor and the orphaned-Game sweep use it instead of bare strings. The
persistence adapter writes `str(kind)`. The HTTP schema keeps `kind: str`, so OpenAPI is unchanged.
Tests: one play_turn test (a provider-unavailable abort yields the enum member), one domain test that
pins the six values, which fails if a stored string is renamed.

**Why this way:** It follows `ForfeitReason` and `IllegalMoveKind`. The values are the database
strings, so the change is a type-level change and needs no migration. The spec's bug fix (the
dropped earlier failures of an aborted Turn, A2 #98) is not in this ticket.

**Surprises / problems:** A `StrEnum` compares equal to its plain string, so the existing tests and
the stored rows keep passing even when a call site still passes a bare string. Only the type
checker catches that, and mypy checks just the `kingsturn` package, not the tests. The grep for bare
kind strings in `application/` is the real guard. On Windows the Python rewrite also turned CRLF into
LF; the diff shows only the real lines, but it is a reminder to edit with the editor tools.

**AI-assisted development notes:** Claude Code (Haiku 5.5) implemented the ticket in a worktree,
starting from the play_turn test module (#95). The red run was the import error of the new name.

**Open questions:** Whether the kinds should eventually become a Pydantic enum in the API schema.
Left as `str` here, because changing the schema is an API change, which the ticket excluded.
## 2026-12-07 — A Game decided by Forfeit is finished, not swept as aborted (#100, spec #92)

**Built:** The start-up sweep decides from the stored outcome of a Game's last Turn, not from counting
Turns against moves. A Forfeit finishes the Game as a loss for the forfeiting side, with its reason and
the PGN the runner builds for a Forfeit; an aborted Turn gets the `orphaned` event as before; anything
else gets an interrupted Turn and an abort. The fix reuses the repository's existing locked `finish_game`
(it refuses a Game that is no longer `running`, which the sweep reads as already closed), so the port
gained no write operation. The read side (`RunningGame`) now carries the last Turn's outcome and Forfeit
reason in place of the Turn count. Both adapters and the contract suite were updated. ADR-0016 has an
amendment; CONTEXT.md's Aborted and Orphaned Game entries describe the Forfeit case.

**Why this way:** ADR-0010 says a Forfeit loses the Game, and the runner stores the Forfeit Turn before it
finishes the Game. That window is real: a process killed between the two writes left a Game the rules
had already decided, and the count-based sweep aborted it with an `orphaned` event on the Forfeit Turn,
dropping it from results. The test was written first at the worker seam and failed with
`assert ('aborted', None, None, None) == ('finished', ...)`. Reading the decision off the last stored
Turn makes the sweep depend on what was stored, not on the order the runner writes things in, which is the
property spec #92 asks for. The "equal to a normal finish" test pins that the swept Game and a normal
Forfeit store the same result, termination, reason and PGN.

**Surprises:** The count-based rule was correct for every case except the Forfeit one, so the bug only
showed with a stored Forfeit and no close. A sharper gap is the same class of bug left open: a Game whose
last stored Move ended it (mate) and whose worker died before closing it is still aborted, because the
ticket's third rule covers it as an interrupted Turn. Nothing in the spec decided it, so it is not
changed here.

**AI-assisted development notes:** Test first at the worker seam, with the in-memory repository and the
contract suite for the changed read shape. Two regression tests were red for the right reason before the
fix: the Forfeit sweep (status `aborted`) and the contract suite (`last_outcome` missing on both adapters).

**Open questions:** Should a Game whose final Move ended it, and whose worker died before closing it, be
finished by the rules (checkmate, stalemate) rather than aborted? Games already swept as aborted in the
Forfeit case are not migrated; if any exist in the thesis data, the analysis has to treat them as aborted.

## 2026-12-07 — Turn rules tested at the play_turn seam (#95, spec #90)

**Built:** `backend/tests/test_turn_rules.py`: 23 tests that play one Turn with `play_turn`, the scripted
fake Model client and the real in-process MCP tool server. No PostgreSQL, no HTTP, no worker; the module
runs in about two seconds. The tests assert only on the returned `TurnRecord` (and on the `ToolCallRecord`
and `InfrastructureEvent` values inside it) and on the messages the fake Model received. The Turn rules
moved out of the HTTP module: illegal move attempts and their Forfeit, the Illegal move kind and the
Notation mismatch on each tool call, Malformed tool calls and their Forfeit, skipped calls, the model-call
limit, empty replies, the no-tool-call reminder, transient failures, Provider-unavailable and
rejected-request aborts, internal errors, and a session that fails to close after an accepted move. The
HTTP module keeps smoke tests that a Game's Turns, tool-call fields and events are served. No production
code changed.

**Why this way:** This is a prefactor for the Turn's Tools refactor (#90) and the model-call recording
change (#93), both of which touch the Agent loop. Before changing the loop, the Turn rules need tests that
survive the change. A test that runs a whole Game through HTTP, Postgres and the background worker is slow,
and when it fails it does not say which rule broke. A test at `play_turn` names the rule in its name and
asserts the record the researcher's data is built from. The seam is also the one the spec names, so the
refactor's tests and these tests are the same tests.

**Surprises / problems:**
- The raw-SQL test that changed a Harness version's template cannot move to `play_turn`: the template is
  rendered by the Game runner before `play_turn` is called, so `play_turn` never sees the template. That
  behaviour stays one level up, in `test_game_runner.py`, with the Harness replaced in memory with
  `dataclasses.replace` for that Game only. The stored Harness version is not touched (ADR-0006). The
  Turn-level Harness test (a budget set on an Agent built in the test) covers what `play_turn` does with a
  Harness version.
- Logging assertions are not Turn record assertions, so the one that checks the full text of a long
  internal error is logged stayed in the HTTP module, renamed.
- The NUL tests stay in the HTTP module: the `nul_replaced` flag is set by the persistence layer, not on
  the Turn record.
- The sanity check: each moved test was flipped to a wrong expected value, on a copy of the tests inside
  the container. All 24 flips turned red for the reason named in the flip, except the budget flip, which
  turned red because the scripted Model ran out of replies (the Turn did not forfeit, so it asked for a
  second model call). That is a red, but a different one from an assertion.
- Docker: the compose file publishes PostgreSQL on 5432, which another stack already held on this machine.
  Running with `POSTGRES_HOST_PORT` set to a free port and `docker compose -p kt95` avoided the clash.

**AI-assisted development notes:** Written by a Claude Code agent (Haiku 5.5) working from ticket #95 and
spec #90, test-first in the sense that each moved test was written against the seam and then flipped to
check it can fail. A first draft had redundant tests; they were removed before the PR.

**Open questions:**
- No test covers "a Tool that is not `submit_move` is not counted as an Illegal move attempt": there is no
  second Tool yet. The first Tool of a new Tool set should add that test at this seam.
- The session-close test now exists both here and in `test_game_runner.py`. Once the in-memory Game
  repository from #92 exists, the runner-level copy may be redundant.
- Whether the Game-runner template test should move to the Turn seam when the Harness is rendered inside
  `play_turn`: that would be a production change, so it is not part of #95.

## 2026-12-07 — In-memory Game repository and a shared contract suite (#97)

**Built:** An in-memory adapter of the `GameRepository` port under `backend/tests/` (test support, not
shipped), and a contract suite of 11 tests that runs against it and against the PostgreSQL adapter.
Claim order, claiming marks a Game running, Turns, finishing and aborting, refusal of every write to a
Game that is not running, and orphan-sweep idempotency are checked once for both. The worker and runner
lifecycle tests (16 + 2) moved to the in-memory adapter and run with no database. The PostgreSQL-only
guarantees (concurrent claims never overlap; a sweep waits for the runner's row lock) stay in a
PostgreSQL-only file, and the lock test is new. No production code changed.

**Why this way:** Spec #92 needs the port to be a real seam, and its Forfeit-versus-sweep fix needs a
regression test at the worker seam that does not depend on Postgres. The contract came first, written
against Postgres and passing unchanged, so it records today's behaviour before any fake exists. The
in-memory adapter is then held to that contract, which is what makes it trustworthy: a fake that
drifts from the real adapter would hide bugs. The fake reads its Agents from the seed's constants, so
both worlds share ids and names.

**Surprises / problems:**
- The port has no read method, yet the worker tests assert on stored state. Reads go through
  `load_game`, which only the Postgres adapter had. Both adapters now offer it to tests, and the
  shared assertions use only attributes both expose. A read method on the port is the spec's
  read-model work, not this ticket.
- `SELECT ... FOR UPDATE` fails on a query with an outer join (`FOR UPDATE cannot be applied to the
  nullable side of an outer join`). The lock test needs `with_for_update(of=GameRow)`, as the adapter
  already does. Dropping that clause made the lock test fail, which confirms it tests the lock.
- The worker tests used `datetime.now()`. Two queued Games can share a timestamp, and then the claim
  order falls to a random UUID tie-break. A counter clock makes the order deterministic.
- On this machine port 5432 was already bound by another worktree's database. `POSTGRES_HOST_PORT`
  and `docker compose -p kt97` avoid the clash.
- The in-memory adapter was written before its parameter was switched on, so the contract never showed
  a red run on the in-memory side. The Postgres-only pass came first; the in-memory side passed on its
  first run, which I read as a sign the contract matches the real adapter, not as proof of it.
- The sweep's Forfeit bug from #92 is untouched on purpose: this ticket changes no behaviour.

**AI-assisted development notes:** Implemented by Claude Code (Haiku 5.5) from the ticket. The contract
was written and run against Postgres first, then the in-memory adapter was added. Verified in Docker:
269 passed (was 249), ruff check and format, mypy, and the in-memory modules with an unreachable database URL.

**Open questions:**
- Should the port get a read method, or should the read model of candidate 2 provide it? Until then
  tests depend on `load_game`, which is not part of the port.
- The lock test waits for a sweep to block by polling `pg_stat_activity` (up to 10 s). It is
  deterministic in outcome; the wait is the only timing in it.
- `create_game`, the test-only start path, stays on the port here; #92 removes it.

## 2026-12-06 — No plain-text lines left: uvicorn's access log replaced (#85)

**Built:** `configure_logging` strips uvicorn's own handlers (its startup and error lines now go to
the JSON root handler) and turns `uvicorn.access` off. `RequestIdMiddleware` logs one line per HTTP
request instead, on `kingsturn.http`: `GET /api/health 200`, with `method`, `path`, `status_code`,
`duration_ms` and the request ID. The JSON formatter drops uvicorn's `color_message` field.

**Why this way:** The follow-up from #78. Two options were open: give uvicorn a JSON `log_config`, or
replace its access log. Replacing it wins on content: uvicorn's access record has no request ID and no
duration, so it could not be joined to the Game lines in Log Analytics. A `log_config` would also have
to be passed on every launch (Dockerfile, `uv run uvicorn` on the host); doing it in
`configure_logging` holds however uvicorn starts, because uvicorn imports the app (and so runs
`create_app`) before its first server line. The query string is left out of `path` on purpose: it
may carry values that do not belong in logs.

**Surprises / problems:** A real uvicorn run showed `color_message`, uvicorn's copy of the message
with terminal colour codes, as an extra JSON field; it is now dropped. In a test, `uvicorn.error`
writes nothing unless uvicorn's own `LOGGING_CONFIG` is applied first (that is what sets it to INFO),
so the tests apply it, as uvicorn does at start. With `--reload` (local Compose) the reloader
process still prints its own plain line before the app is imported; it is dev-only.

**AI-assisted development notes:** Decided and built by Claude on the owner's instruction, test-first
at the logging seam (stdout after `configure_logging`, and a request through the app), then checked
against a real uvicorn process: every line was JSON.

**Open questions:** Azure's health probes will add one INFO line each. If that is noise in Log
Analytics, filter `/api/health` to DEBUG.

---

## 2026-12-06 — Record a Notation mismatch when a SAN sign contradicts the board (#77)

**Built:** `read_move` now returns `ReadMove(move, notation_mismatch)`; the rule is in the domain
(`x` on a non-capture, `+` on a non-check, `#` on a non-mate; omitted signs never count; UCI never
counts). The flag is passed through `TurnTools` and the Agent loop to the tool call and stored in the
nullable `tool_calls.notation_mismatch` (migration `0006`, expand-only), returned by
`GET /api/games/{id}`. ADR-0020 documents the exception to ADR-0007; the metric is in `experiments.md`.

**Why this way:** A wrong sign on an otherwise unambiguous move is evidence of a wrong picture of the
board, which is what the thesis measures; rejecting it would turn a perception signal into a format
failure and spend Illegal move budget on it. Omitted signs say nothing (the Agent is never asked for
them), so counting them would measure style. The Agent sees nothing new: "Move accepted: <SAN>." already
names the move played, so the Harness is unchanged and no version is needed. The flag is `NULL`, not
`false`, wherever no move was accepted, so "not judged" and "judged clean" stay distinct.

**Surprises / problems:** python-chess's `parse_san` ignores `x`, `+` and `#` entirely, so the rule is
ours. The `#` rule (`Qa8#` that only checks) and `+` on a mating move (`Qh4+`) were added as two more
`read_move` cases after review. The "omitted sign" cases passed as soon as the `+` rule existed, so
each was proved able to fail by temporarily making an omitted check sign count as a mismatch. The
agreed `Rxf7+` (neither capture nor check) cannot be broken by disabling the `x` branch alone, because
the `+` branch flags it too; both branches had to be disabled to see it red.

**Open questions:** Should a mismatch rate be a column in the model comparison? Does a high rate
correlate with Illegal move attempts (both would point to board misperception)?

## 2026-12-06 — Store the Illegal move kind of every Illegal move attempt (#79)

**Built:** `IllegalMoveKind` (domain enum, seven values) carried by `MoveRejected`, set in every branch
of `read_move`; passed through `TurnTools` and the Agent loop onto the tool call; stored in the new
nullable `tool_calls.illegal_move_kind` (migration `0005`); returned by `GET /api/games/{id}`. The
branch-to-kind mapping and the new sentence the Agent sees are in `experiments.md`.

**Why this way:** The triage (2026-12-06) turned the spike into a build: the kind must come from the
same logic as the reason, so #76 made each reason its own branch and #79 only labels them. "Repeats a
move already played" is derived from `board.move_stack` inside `read_move` (no side channel) and wins
over every other kind: a repeated move is usually also "no piece there", and the repetition is the more
informative cause. The Agent is told too (`<move> was already played on move N.`): the kind is useful
for analysis, and the sentence is the correction an Agent can act on. Not versioned, as in #76.
ADR-0018: the migration only adds a nullable column, so the previous release still runs against the new
schema and the downgrade (drop column) is clean; old rows are neither backfilled nor rewritten, they
stay `null` and mean "kind not recorded".

**Surprises / problems:** Several rejections that #76 left in the fallback ("cannot move there", own
piece on target, promotion without a piece) all map to `piece_cannot_move_there`, so that kind is the
broadest; splitting it later is possible because the stored values are stable and new values only add.
Matching text to history needs a loose key (signs, `0-0`). A first version also ignored case, which
made a rejected bishop `Bxc3` match an earlier pawn `bxc3` and told the Agent something false, so SAN
is now compared case-sensitively (review of #79); UCI stays case-insensitive. The existing exact-shape API
test of a tool call had to gain the new key. I wrote the already-played tests together instead of one
at a time (all red for the same reason).

**AI-assisted development notes:** Test-first at the two agreed seams only (`read_move`, and
`GET /api/games/{id}` with a scripted fake Model); no table queries in tests.

**Open questions:** Should an opponent's move count as "already played" (it does now)? A rejected text
that names a past move but also has a more serious problem is always `already_played`; check in the
analysis that this does not hide too much. Pawn pushes from outside the start rank still read as
"blocked" (see #76).

---

## 2026-12-06 — Illegal move feedback names the reason (#76)

**Built:** `read_move` now rejects with a specific reason per cause: no piece of yours on the origin
square, none of your pieces (of that kind) can make the SAN move, a pawn or rook/bishop/queen is
blocked by a named piece, the move leaves the king in check, ambiguous (with an example built from the
position) and unreadable. Wording is recorded in `experiments.md`.

**Why this way:** In the first real Game (#69, `c10947ad`) 15 of 17 rejections said only "is not a
legal move in this position", although the system prompt promised "you are told why". An Agent that is
never told why cannot correct itself, so the Illegal move limit measured the feedback, not the Model.
Each reason is a separate code path and not one message with a variable part, so #79 can derive the
stored Illegal move kind from the same branch that picks the message. Not versioned: no Experiment Game
exists yet and #69 is pre-baseline (research-design §7).

**Surprises / problems:** python-chess collapses nearly everything into `IllegalMoveError`, so the
reasons are rebuilt from the board (pseudo-legal moves, empty-board attack geometry, squares between).
SAN is harder than UCI: the origin must be inferred (for `a5` the pawn behind it). Two seam tests
(`xyz` unreadable, and the existing wording) passed immediately because that wording already existed.
The old ambiguity hint "Nhg3" was wrong advice for a rook, so the example is now built from the position.

**AI-assisted development notes:** Test-first through `read_move` only, one reason per slice. A
reviewer should look at the duplicated blocked-piece code for SAN and UCI.

**Open questions:** The fallback "is not a legal move in this position" still covers a piece that cannot
move there (e.g. a knight to a non-knight square), a capture of an own piece, and a repeated move: these
are listed as Illegal move kinds in CONTEXT.md but have no agreed seam tests yet (#79 or a follow-up).
A SAN pawn push from outside the start rank is described as "blocked" when it is really an impossible
double step.

---

## 2026-12-06 — The log stream is JSON only, one line per record (#78)

**Built:** `configure_logging` now installs its JSON handler on the root logger instead of on
`kingsturn`, and sets `httpx`, `httpcore` and `azure` to a configurable level
(`KINGSTURN_THIRD_PARTY_LOG_LEVEL`, default WARNING). `play_recorded_game` returns whether the Game
was played to its end; the worker logs "is over" only then.

**Why this way:** The first real Game (#69) left a log with every KingsTurn line twice (JSON, then
plain text), plain `HTTP Request: POST ...` lines from httpx, and, for a Game closed by the sweep, a
"closed by another worker" warning followed by a false "is over". Log Analytics queries over a
mixed stream need JSON-only, and counting Games by "is over" needs it to be true.

**Surprises / problems:** The root handler was not uvicorn's (uvicorn's log config only touches its own
`uvicorn*` loggers) and not `lastResort`. It came from the **MCP library**: `MCPServer.__init__`
calls `mcp.server.mcpserver.utilities.logging.configure_logging`, which runs
`logging.basicConfig(level=INFO, format="%(message)s")` with a stderr handler (Rich if installed,
plain `StreamHandler` here). We build one `MCPServer` per Turn, so the first Turn installs a root
handler at INFO; our `kingsturn` records propagate to it (the duplicate) and so does httpx INFO. At
import and at app start the root has no handlers, so it only shows up once play starts. Putting our
handler on root fixes both: `basicConfig` does nothing when the root already has a handler. In pytest
this is hidden because pytest's own capture handlers are on root, so the test strips root handlers
for its duration.

**AI-assisted development notes:** TDD in vertical slices at two agreed seams (stdout of the logging
configuration, the worker's log lines). The setting's wiring from `Settings` to `create_app` is not
covered by its own test (no agreed seam).

**Open questions:** Should Uvicorn's access log also become JSON (it is a plain-text line on stdout)?
Not in scope here.

---

## 2026-12-06 — Harness native-bare-v2: 5 Illegal move attempts per Turn (#81)

**Built:** `native-bare-v2`, seeded next to v1: identical except `max_illegal_move_attempts` 5 and the prompt
sentence "Five illegal moves in one turn lose the game." Two new Agents (gpt-4.1-mini, Llama-3.3-70B-Instruct,
fixed ids `…0203`/`…0204`) in a new Experiment "Slice 1: native-bare-v2 baseline" (`…0002`). The seed was
refactored into one `_seed` routine called once per Harness version. It inserts only missing rows, so a
database seeded with v1 gains the v2 rows and no v1 row is touched (ADR-0006).
**Why this way:** Decision 4 of research-design §7: three attempts measured format compliance as much as
chess. Immutable Harness versions mean a new version, not an edit. A new Experiment rather than the old one,
because Ratings are per Experiment and the v1 Games are pre-baseline; mixing would also mean changing the
membership of an Experiment that already has Games. Reasoning in research-design §7.
**Surprises / problems:** An existing test asserted exactly one Experiment, and three test files unpacked
`[experiment] = list_experiments()`; they now pick the oldest (v1) Experiment, and API helpers take the
Harness name. The v2 Game tests passed immediately after seeding, because the limit is data in the Harness
version, so I proved them by mutation: setting the seeded limit to 3 (resp. 4) turned the "4th attempt does
not forfeit" (resp. "5th forfeits") test red.
**AI-assisted development notes:** TDD at two pre-agreed seams only (`GET /api/experiments`, and fake-model
Games through the API). A slip: a few edits first landed in the shared checkout instead of the worktree and
were moved over and reverted.
**Open questions:** Will 5 still be too tight? The stored kinds of Illegal move attempts (#79) will show.
The v1 Experiment stays as a pre-baseline record; whether to export or hide it is undecided.

---

## 2026-12-04 — First real Game: gpt-4.1-mini self-play (#69)

**Built:** Nothing new in code. Slice 1 was run for real: the API and its worker ran on the host
(`docs/guides/first-real-game.md`), one Game was queued through `POST /api/games`, and gpt-4.1-mini
(Agent `gpt-4.1-mini · native-bare-v1`) played both sides against Foundry. Game
`c10947ad-edf1-4986-bdb7-216a975d6cbd`. The full trace is saved outside the repo because it holds raw
requests and responses.

**Result:** `finished`, **1-0 by Forfeit** (`illegal_move_limit`). Black spent its 3 Illegal move
attempts on ply 62 (`a5a4`, `a6a5`, `a7a6`, with its pawn on a6 blocked by a5). It was not decided over
the board.

| Measure | Value |
| --- | --- |
| Turns (plies) | 62 (61 moves played, then the forfeited Turn) |
| Model calls | 78 (1.26 per Turn; every call ended in a tool call, `finish_reason` = `tool_calls`) |
| Illegal move attempts | 17, in 13 Turns |
| Malformed tool calls | 0 |
| Provider retries / infrastructure events | 0 / 0 |
| Tokens in / out | 20,287 / 1,212 (about 260 in and 16 out per call) |
| Latency per call | average 703 ms, max 1,149 ms; whole Game 57 s |
| Cost (Price table v1, **unverified**) | **$0.01005 per Game**, **$0.000162 per Turn**, about $0.005 per Agent per Game |

**Cost against the estimate:** the 2026-12-03 estimate was $0.10–0.51 per Agent per Game, and the
measured cost is about **20–100× lower**. Under `native-bare-v1` each Turn is a short, fresh
conversation: system prompt, FEN and the opponent's last move, with no history. The input stays at a
few hundred tokens and the output is one tool call. Richer Tool sets, Notes and reasoning Models will
cost more, so the next estimate should be built bottom-up from tokens per call for each Harness. A
Turn with an illegal attempt costs 2–3× a clean one, which makes the illegal-move rate a cost driver
as well as a quality metric.

**Surprises / problems:**
1. **The Game ended by Forfeit, not chess.** 17 Illegal move attempts in 31 moves. The Model often
   resubmits a move already played (ply 23 `Qxd8+` after the queens were traded; ply 61 `a5`, its own
   previous move) or moves a piece from a square it has left. It does not hold the board. This is the
   behaviour the thesis studies, but it also raises the question whether a 3-attempt budget measures
   chess or format compliance (#79).
2. **The illegal-move feedback lacks the reason.** The research design and the system prompt
   ("you are told why") promise one, but 15 of 17 rejections only said "is not a legal move in this
   position" (#76). Changing this changes results, so it must be versioned.
3. **The referee accepts SAN with wrong markers.** `Bxf6` onto an empty f6 was recorded as `Bf6`;
   `Rxf7+` with no capture and no check was recorded as `Rf7`. python-chess's `parse_san` ignores
   `x`/`+`. A wrong marker reveals a false belief about the board and is silently lost, which is
   hidden leniency that ADR-0007 argues against (#77).
4. **Logging leaks.** Plain-text `httpx` and `azure.identity` lines, plus a duplicated
   `Game … is over`, broke the JSON log stream (#78).
5. **An operator slip, fixed in the guide.** The API was stopped (Ctrl+C) to get the prompt back, and
   the worker stopped with it, so the first `POST` found nothing listening. The guide now says to keep
   that terminal running and use a second one.

**AI-assisted development notes:** #66/#67/#68 were built by Sonnet subagents in parallel worktrees,
following the issue graph, and an orchestrator reviewed each one before CI. One was sent back (#68:
the rollout overlap could flip an aborted Game to finished). The owner ran this Game by following the
guide, and the orchestrator analysed the saved trace and filed #76–#79.

**Open questions:** Verify the gpt-4.1-mini price before citing $0.01 per Game (v1 is unverified).
Should #76 and #77 be settled before any Experiment Game counts, since both change what the Agent sees
or what is recorded? How many self-play Games of each Model are needed to estimate a stable
illegal-move rate?

## 2026-12-04 — Sweep stale Games when the worker starts (#68)

**Built:** `GameWorker.run_forever` now calls `sweep()` before its loop. `application/game_sweep.py`
reads every Game stored as `running` (`GameRepository.running_games`) and aborts each with
`abort_orphaned_game`, one transaction per Game: the Game is locked, re-checked as `running`, the
interrupted Turn is stored (aborted, carrying an infrastructure event of kind `orphaned`) and the Game
is set `aborted` with the PGN of the moves so far and result `*`. One log line per Game. ADR-0016
amendment, glossary term *Orphaned Game*. No migration.

**Why this way:** An infrastructure event belongs to a Turn (`infrastructure_events.turn_id` is
required), and an aborted Game already means "its last Turn is aborted, with an event". So the sweep
stores the Turn that was interrupted, the same shape the provider-failure and internal-error aborts
produce; nothing downstream (the reading API, the trace views, later exports) needs to know a second
way to say "aborted". A Game-level event table or a nullable `turn_id` would have been an expand-only
migration (ADR-0018) for a case the Turn model already expresses. The interrupted Turn's ply and side
come from replaying the stored moves with python-chess; it has no model calls, because the lost call
was never recorded. The event is marked `possibly_billed`, as the call may have cost money.

The orphan rule is deliberately the weakest one that is true today: with one worker, everything
`running` at start-up is orphaned. A `queued` Game has no claim yet, so it is not stale and is played
normally after the sweep. The rule stops being true as soon as another worker or replica can be alive
(#35, or a second uvicorn process): the sweep would abort a Game somebody is playing. That case needs
an owner id on the claim and a lease or heartbeat, and is written into the ADR so #35 cannot miss it.

**Surprises / problems:** (1) A process can die between `add_turn` of an aborted Turn and `abort_game`,
leaving a stored aborted Turn on a `running` Game; adding a second Turn at that ply violates the unique
`(game_id, ply)`, so in that case the `orphaned` event is appended to the existing Turn instead.
(2) The sweep is synchronous SQLAlchemy inside an async worker, so it runs in `asyncio.to_thread` to
avoid stalling the event loop that serves requests. (3) Idempotency came for free from doing the status
check and the writes in one locked transaction; a test calls the sweep twice and compares the Games.
(4) A failed sweep (database down) must not keep the worker from starting: it is logged and the Games
stay `running` until the next start.

(5) Review found the rollout overlap: the new revision's worker sweeps while the old revision still
plays, and the old runner could then append Turns to the aborted Game or flip it to `finished`. Fixed
by making every Game write lock the row and require `running` (`GameNoLongerRunning`); the old runner
stops with one warning. A Game in play during a deploy is lost, never corrupted.

**AI-assisted development notes:** Test first at the worker seam (`sweep`, `run_forever`) on real
Postgres, plus one API test that reads the swept Game back through `GET /api/games/{id}`.

**Open questions:** Should the sweep cost the lost model call (tokens are unknown) or stay unpriced? A
Game aborted by the sweep keeps its Turns, so #26 can resume it from the last stored position instead
of replaying the pair; is resuming worth building? For #35: lease length and heartbeat cadence, and
whether the owner id lives on the Game row or in a separate claims table.

---

## 2026-12-04 — Games are played in a background worker (#66)

**Built:** `POST /api/games` now records the Game as `queued` and returns `201` at once. A
`GameWorker` (`application/game_worker.py`) claims queued Games with `GameRepository.claim_next_queued`
(`SELECT … FOR UPDATE SKIP LOCKED` plus `status = 'running'` in one transaction) and plays each with the
unchanged Game runner (`play_game` now = create a running Game + `play_recorded_game`). The FastAPI
lifespan runs `run_forever()` as a task and cancels it on shutdown. Every Game is played under the log
request ID `game-<id>`. No migration: `status` was already a free string. ADR-0019.

**Why this way:** A Game is minutes to hours of model calls and cannot live inside a request. The
database is the queue because it is already the system of record and `SKIP LOCKED` gives the one
guarantee we need (a Game is handed to exactly one worker) without a broker. The worker is a plain
application-layer class with an injectable sleep and a `request_context` callable instead of importing
`observability`, so it keeps the dependency rule and can be started by a Container Apps Job (#35)
unchanged. A failing Game never kills the loop: `play_recorded_game` has already marked it aborted
(#54), so the worker logs and claims the next one; only a failing claim (database down) backs off and
retries.

**Surprises / problems:** (1) Games are claimed oldest-first by `started_at`, and there is no `queued_at`
column, so the claim overwrites `started_at` with the moment play begins — the queue wait is lost. Kept
instead of adding a migration while 0004 is being written in parallel; add a column if wait time matters
for the thesis. (2) `with_for_update` on `GameRow` needs `of=GameRow`: the Agents are joined eagerly and
Postgres refuses `FOR UPDATE` on the nullable side of an outer join. (3) Testing "readable while it
runs" without sleeping: the fake Model is wrapped in a gate that waits in a *thread* (`to_thread`), since
blocking the event loop would also block the API requests the test is making on the same loop; each model
call announces itself on a semaphore, so the test blocks on events, never on time. Only "wait until
over" polls, and that is merely an upper bound. (4) Cancelling the worker mid-Game needed no code:
`CancelledError` is a `BaseException`, so neither the Agent loop's nor the runner's `except Exception`
turns a shutdown into an aborted Game — the Game stays `running` for the sweep (#68).

**AI-assisted development notes:** Test first at two seams: the repository claim (including 12
concurrent claims over 6 Games on real Postgres) and the worker (`run_once`, `run_forever`, cancel),
then the API lifecycle test. Existing API tests kept their coverage through a `start_game` helper that
now posts and waits for the worker.

**Open questions:** One worker per API replica means one Game at a time per replica; is that enough for
an Experiment's schedule (#69 onward), or do Games of an Experiment run in parallel on Jobs? The worker
shares the API's event loop and the repositories are still synchronous SQLAlchemy — does a long write
ever stall a live request? Whether to expose `queued_at`.

## 2026-12-04 — Price table v1: cost of every model call (#67)

**Built:** `kingsturn.domain.pricing` (a versioned `PriceTable`, `Decimal` money, `total_cost`), with
`PRICE_TABLE_V1` holding the approximate prices from `docs/thesis/experiments.md`, marked unverified.
The Agent loop prices each model call as it records it; `model_calls` gained nullable `cost_usd` and
`price_table_version` (migration `0004`, expand-only per ADR-0018). `GET /api/games/{id}` returns cost
per model call, a total per Turn and a total for the Game. The model-access check now reads its prices
from the same table, so there is one source of truth.

**Why this way:** Cost is stored at the moment of the call, with the table version, rather than
recomputed from token counts on read: a later corrected table (v2) must not silently rewrite what an
earlier Experiment "cost", and the thesis has to say which prices a figure used. Money is `Decimal`
end to end and serialized as a string, so no float noise reaches the figures.
Null handling: a Model missing from the table stores `null` cost and `null` version (the Turn is not
failed). A Turn or Game total is `null` if *any* call it covers is unpriced, instead of a sum of the
priced calls. A silently partial total would look like a real cost and end up in a chart; `null` forces
the gap to be noticed, and the per-call costs stay readable.

**Surprises / problems:** Reasoning tokens are already part of `output_tokens` in the usage the Provider
reports, so they must not be added on top. `ModelPrice.reasoning_per_million` exists for a Provider that
bills them separately; none of the three lineup Models does, so it is unused in v1.
The costs are only as good as the v1 prices, which were approximate figures noted during Model selection and not
yet checked on the Azure pricing page.

**AI-assisted development notes:** Implemented by a Claude Code sub-agent in an isolated worktree, in
parallel with the background-worker ticket (#66).

**Open questions:** Verify v1 against the Azure pricing page (and whether Foundry bills Llama and
gpt-oss at those serverless rates) before #69's cost is cited; then add v2 rather than editing v1.
Should the Game total also expose the priced-only sum plus an "unpriced calls" count for analysis?

## 2026-12-04 — #19 split into sub-issues, and live task graphs (#70)

**Built:** #19 split into four sub-issues with "blocked by" links: the background worker (#66) and the
Price table (#67) can run in parallel; the stale-Game sweep (#68) waits for the worker; the first real
Game (#69, a human starts it because it spends tokens) waits for both. `graph.py --update` writes a
coloured Mermaid graph into a parent issue's description, and the `issue-graph` workflow keeps every
`task-graph` issue current.

**Why this way:** GitHub shows sub-issues and dependencies as lists, not as a graph; Mermaid in the
issue body is the closest thing to a native graph and needs no external tool. The colours come from
GitHub's own state — closed, assigned, open blockers, the `ready-for-agent` label — so the graph cannot
drift from the tracker; "in progress" simply means assigned, which is also how parallel workers claim a
ticket. The split follows code seams rather than the bullet list in #19: "live reading" needs no code of
its own once the worker exists, so it is an acceptance criterion of #66, not a ticket.

**Surprises / problems:** `gh issue list --label` lags a few seconds behind a label that was just added.
A workflow cannot loop on its own edits (changes made with `GITHUB_TOKEN` raise no workflow events), so
updating the parent's body from an issue event is safe; whether sub-issue and dependency changes raise
`issues` events is unclear, hence the 30-minute schedule.

**AI-assisted development notes:** `/to-tickets` was not available in the session, so the split was
done by hand against `docs/agents/issue-tracker.md`'s conventions.

**Open questions:** Whether #66's in-process worker survives the move to a Container Apps Job (#35)
unchanged, or the seam needs reshaping then.

## 2026-12-04 — Migrations in CD and the first Container Apps Job (#46)

**Built:** Portal guide Part 5 for the migration job `caj-kingsturn-migrate`, which the owner built by
hand; the deploy identity's job role and the GitHub variable set by Claude with the CLI. CD now runs the
job on the release's image and waits for it, rolls out, then fails unless the API reports an up-to-date
schema (`scripts/deploy/`). ADR-0018: migrate first, migrations expand-only. A stairway test (upgrade,
downgrade, upgrade for every revision).

**Why this way:** The order is the whole design. A rollout overlaps old and new revisions, so some code
always runs against the other version's schema; migrating first and only ever *adding* makes the old code
safe on the new schema, while the reverse order would make new code fail on the old one. A job inside
Azure (managed identity, Key Vault) instead of migrating from the GitHub runner keeps the database closed
to GitHub's IP ranges and the password out of GitHub. The deploy identity gets the jobs role on this one
job only, because starting a job lets you read its secrets.

**Surprises / problems:** The first three runs failed, and the reasons were more instructive than the
fix. Run 1: PostgreSQL was stopped. Runs 2–3: the Key Vault secret still named the server
`psql-kingsturn-pp`, a name from before the server moved to Poland Central — so **the Azure API had never
reached its database**, and nothing said so: the health endpoint reported `unreachable` to nobody, and
before #47 the error was not logged. The structured log line from #47 named the cause in one query
(`failed to resolve host`). Two Container Apps behaviours then cost a run each: the API's secret reference
was pinned to the old Key Vault version, and a versionless reference is cached (~30 min) until the
reference is saved again. Smaller: Container Apps Contributor does not cover jobs (Microsoft Learn), and
Git Bash rewrites `/subscriptions/…` arguments into Windows paths (`MSYS_NO_PATHCONV=1`). The deploy
scripts were run against Azure from the development machine before CI ever ran them.

**AI-assisted development notes:** Portal steps were checked against Microsoft Learn (Microsoft Learn
MCP), which also surfaced the role gap and the "start a job = read its secrets" warning. Claude read the
failed executions and Log Analytics with read-only CLI calls (passwords masked in every query) and
proposed each fix; the owner applied the ones that touch the database password. The stairway test was
checked by breaking `0003`'s `downgrade()` once and watching it fail.

**Open questions:** Should CD start a stopped PostgreSQL server itself? It would need rights on the
database server for the deploy identity; for now a stopped server fails the deploy with a hint. An alert
when `/api/health/database` turns unhealthy between deploys belongs with Application Insights.

## 2026-12-04 — Structured logging with request IDs (#47)

**Built:** `kingsturn.observability`: JSON log lines on stdout, a request-ID middleware (`X-Request-ID`
in and out), and a log-record factory that stamps the ID on every record. WARNINGs for each Foundry
retry and for a failed database health check; `KINGSTURN_LOG_LEVEL`.

**Why this way:** The backend had no logging at all, and #54 had just added the first `logger.exception`
calls, which went to Python's last-resort handler with no timestamp. JSON lines because Container Apps
ships stdout to Log Analytics, where JSON fields become queryable columns; one request ID because a Game
runs inside one request today (and inside one worker job later, #19), so the ID ties every line of a
Game together. Plain `logging` plus ~100 lines instead of structlog or OpenTelemetry now: no new
dependency, and OpenTelemetry can sit on the same records once Application Insights exists.

**Surprises / problems:** The first version stamped the ID in a handler filter, which only runs inside
that handler: pytest's `caplog` (and any future exporter) would have seen records without it. Stamping at
record creation (`logging.setLogRecordFactory`) fixes it for every handler. Incoming `X-Request-ID` values
are validated — otherwise a client could inject newlines or quotes into log lines and headers.

**AI-assisted development notes:** Test first (6 tests): generated, kept and rejected request IDs; one
WARNING with the request ID for a refused database connection (password masked); one WARNING with
model, attempt, status and sleep for a 429 that is retried.

**Open questions:** Uvicorn's access log is still plain text; switching it to JSON belongs with the
Application Insights work. Whether to log every model call at INFO (one line per call) — useful for
watching live runs, noisy for long Experiments; decide during #19.

## 2026-12-04 — Bounded internal-error text (#59)

**Built:** `InfrastructureEvent.internal_error` keeps the exception type and at most 500 characters of the
message, with `… [truncated: N characters in all]` when cut. The traceback and full text are only logged.
Decision recorded in ADR-0016's amendment.

**Why this way:** The question was what the *trace* is for. It is research data: read through the API,
exported with Experiments, cited in the thesis. An internal error there needs to say *that* KingsTurn
failed and roughly how, not carry a whole SQL statement or response body. The log is the place for detail.
Scrubbing secrets was considered and rejected as false comfort — no pattern list is complete — while the
real exposure is small (credentials travel in headers, the API is behind the single-researcher sign-in)
and the bound caps it.

**Surprises / problems:** NUL in the message needed nothing new: #56 already routes event messages through
the NUL-safe storage helper; the test stays as a guard. A test assumption was wrong at first: the log
record holds the `ExceptionGroup` from the MCP task group, so the full text is checked in the formatted
traceback, not in `str()` of the logged exception.

**AI-assisted development notes:** Ticket filed from the code review of #57; test first.

**Open questions:** Whether 500 characters is enough to diagnose real failures; revisit after the first
real runs (#19) if events turn out too terse.

## 2026-12-04 — An accepted move survives a tool-session close error (#58)

**Built:** `play_turn` checks the Turn's outcome when it catches an internal error: before a move is
accepted the Turn is aborted as in #54; after, the move stands and the error is only recorded as an
`internal_error` event on the Turn.

**Why this way:** Found by reviewing #54's own fix: its handler wrapped the whole `async with` block,
including the session's close. Aborting there would charge the Game's result to KingsTurn's plumbing
after the Agent had already acted correctly, which is the same unfairness ADR-0010 rules out for
Provider failures. The accepted move was validated against the position by the Tool itself, so keeping
it is safe.

**Surprises / problems:** None; the test wraps the real MCP tool server in a session that raises on close,
so every Turn of a Fool's-mate Game hits the path and the Game still ends 0-1.

**AI-assisted development notes:** Ticket filed from the code review of #57; fixed test-first.

**Open questions:** None.

## 2026-12-04 — Empty truncated replies are not sent back (#55)

**Built:** The Agent loop appends a Model reply to the conversation only if it has content or tool calls.
An empty reply is still a stored, counted model call, followed by the reminder message.

**Why this way:** The issue offered two fixes: serialise an empty reply as `content: ""` in the Foundry
adapter, or not send it back at all. Not sending it is provider-independent — no message shape that some
endpoint might reject is ever produced — and it loses nothing: the reply carried no text and no action,
and its raw response (including any reasoning) is already stored. The Model sees two consecutive user
messages, which every chat-completions endpoint accepts.

**Surprises / problems:** None in code. The issue also asked to confirm Foundry's behaviour with one
recorded call; with this decision the questionable shape is never sent, so the recording is no longer
needed to stay safe. It was not made (it spends real tokens and runs by hand).

**AI-assisted development notes:** Test first: an empty reply with reasoning followed by a move plays on,
and the retry request is system, user, user; a second test pins that text-only replies are still sent back.

**Open questions:** Whether reasoning Models (gpt-oss-120b) hit this often under the 8000-token cap — the
first Tier 2 runs will show it in the stored model calls (`finish_reason`, output tokens).

## 2026-12-04 — NUL characters in Model output (#56)

**Built:** One helper in the persistence adapter replaces NUL with ␀ (U+2400) in every Model- or
Provider-fed text field, and a `nul_replaced` flag on model calls, tool calls and infrastructure events
(migration `0003`, ADR-0017). The flag is part of the API response.

**Why this way:** The question was where a NUL can really appear, because that decides what the
byte-for-byte promise costs. Raw requests are `json.dumps` output (NUL is always escaped) and a model call
is only stored after its response parsed as JSON (no raw NUL possible), so the raw fields that matter most
are never touched. What remains is derived text — mostly the tool result that echoes the Model's move —
and non-JSON Provider bodies on events. Replacing with a visible symbol plus a flag keeps every column
readable in SQL and notebooks; `bytea` would have made every reader decode for a case that may never
happen with the real lineup.

**Surprises / problems:** The issue left open whether python-chess strips NUL: it does not; the move text
reaches `Illegal move: e4␀ cannot be read…` unchanged. In the test, the NUL in the *arguments* arrives
already JSON-escaped (`\u0000`), so arguments needed no replacement — only the echoed result did. Writing
the tests also tripped on tooling: shell heredocs turned `\x00` escapes into real NUL bytes in source
files, which Python refuses to import.

**AI-assisted development notes:** Test first (two API tests: a NUL in a submitted move, a NUL in a
Provider error body); the existing exact-dict test caught the new response field.

**Open questions:** Other Model-fed columns are length-limited (`tool_calls.name`, `call_id`: 200
characters); a Model that invents a 300-character tool name would still fail storage. Not seen yet.

## 2026-12-04 — A crashed Game no longer stays running (#54)

**Built:** `play_turn` catches any unexpected exception while a Turn is played and aborts the Turn with
an `internal_error` infrastructure event, keeping the model calls and tool calls made so far. `play_game`
does the same for a Turn message template that cannot be rendered, and wraps the rest of the Game so an
error while storing marks the Game aborted (best effort) and re-raises. ADR-0016 amended.

**Why this way:** Two layers, because the two kinds of failure differ in what can still be trusted.
While a Turn is played, storage is fine, so the failure can be recorded exactly like a Provider failure
— same outcome (aborted), same place (an event on the Turn), visible in the trace. While storing, the
store itself is suspect: recording an event there could fail the same way, so the runner only tries to
flip the status and lets the error surface as a 500. Treating internal errors like Provider failures
keeps the rule from ADR-0016 simple: nothing but the Agent's own behaviour decides a result.

**Surprises / problems:** The first test failed on the event message, not the status: an exception from
the model client surfaced as `ExceptionGroup: unhandled errors in a TaskGroup (1 sub-exception)`,
because the MCP client session runs inside an anyio task group. The event now unwraps single-member
groups so it names the real cause (`RuntimeError: boom`); the log keeps the full group. Review caught a side
effect: `ScriptExhausted` was an `AssertionError`, so a test that ran out of script would have quietly
become an aborted Game. It is now a `BaseException`, which the internal-error handler does not catch.

**AI-assisted development notes:** Found by a quick grill review of #18. Implemented test-first: three
API tests (error before any model call, mid-Turn, unrenderable template) and one runner test with a
repository whose `add_turn` fails.

**Open questions:** A process killed mid-Game still leaves a `running` row; the background runner (#19)
needs a sweep for stale Games on startup.

## 2026-12-04 — Play one Game end to end with the fake model (#18)

**Built:** The heart of Slice 1.

- **Agent loop** (`application/agent_loop.py`): a fresh conversation per Turn, the KingsTurn MCP server
  opened per Turn, model calls until a move is accepted or a Turn budget limit is reached.
- **Game runner**: Turn after Turn, each stored as soon as it ends, with the chess endings applied.
- **Persistence**: Experiments, Harness versions, Agents, Games, Turns, model calls, tool calls and
  infrastructure events, with a schema-drift test against the migration.
- **API**: `GET /api/experiments`, `POST /api/games`, `GET /api/games/{id}`.
- **Seeded configuration**: Harness version `native-bare-v1`, two Agents, one Experiment.
- **Docs**: the Turn sequence diagram (architecture §6) and ADR-0016.

18 API tests play scripted Games with `FakeModelClient`: Fool's mate, illegal and malformed limits, the
model-call limit, a retried rate limit, a Provider that stays down, and byte-identical Turn messages.

**Why this way:**

- The tests are at the HTTP seam, as the spec asks, so they pin what the thesis relies on (stored traces,
  results, forfeits) rather than the loop's internals.
- The loop decides what a tool call *counted as* from the state the Tool function left behind
  (`TurnTools.accepted_move`, `last_rejection`), not from MCP's error flag. The flag only means "the
  server refused the call" and so marks a Malformed tool call. That keeps the reason the Agent reads exact
  (`Illegal move: e5 is not a legal move…`), instead of the SDK's `Error executing tool…` wrapper.
- Persistent Provider failures abort the Game (ADR-0016), closing the open questions left by #42 and #43.
  A forfeit would charge the Agent for Azure's outage; a draw or loss would put infrastructure into the
  results.
- Seeding runs after every migration and is idempotent. Test databases are truncated between tests, so a
  data migration would vanish; a function both the migrate command and the tests call does not.

**Surprises / problems:**

- **The MCP Python SDK is at 2.x.** `FastMCP` is now `MCPServer`, and `mcp.Client(server)` connects to an
  in-process server directly, without JSON-RPC framing. That is exactly ADR-0012's "in-process
  transport", now a supported feature rather than a testing helper.
- **The SDK's generated tool schema carries pydantic `title` fields.** They are stripped before the
  schema becomes a function definition, because every token of tool description is sent on every model
  call of every Turn.
- **"Exceeding" a limit had to be made precise.** The acceptance test says three Illegal move attempts
  forfeit, so a count *reaching* its limit forfeits. That rule is recorded in the experiment log. Hitting
  the output-token cap is not a forfeit, per the budget table: it is a wasted call.
- **Agents were ordered by name in the API at first**, which put `Llama…` before `gpt…` (uppercase sorts
  first). They are now ordered by their seeded ids.

**AI-assisted development notes:** The owner chose to clear all five blocking tickets first (#40–#44).
That paid off: the loop was written once against the async, typed port; the fake already obeyed the
real client's contract; and `read_move` was already property-tested. The API tests passed on the first
run once the code compiled. The only fix needed was the agent ordering.

**Open questions:**

- The Game runs inside the HTTP request. A real Game takes minutes, so #19 moves it to a background
  worker.
- Should Turn messages include the remaining Turn budget? Not in `native-bare-v1`. It would be a Harness
  change, worth testing as RQ2 material.

---

## 2026-12-04 — Chess-core test infrastructure (#44)

**Built:**

- The first domain module, `kingsturn.domain.chess_rules`: `read_move` (SAN or UCI → a legal move, or
  `MoveRejected` with the reason the Agent is told), `game_outcome`, `forfeit_outcome` and `replay`.
- `tests/fakes.py`: `FakeModelClient`, a scripted Model that records every request, and `FakeClock`.
- A contract suite that runs the same five scenarios against the fake and the Foundry adapter.
- Hypothesis property tests on random legal positions: every legal move is read from both SAN and UCI;
  any text is either a legal move or rejected, never a crash; an attempt never moves the board; the
  recorded moves rebuild the final position.
- Golden PGNs for checkmate, stalemate, threefold repetition, the fifty-move rule, insufficient material,
  underpromotion, castling and en passant, plus a test that reads every recorded Foundry response.

**Why this way:** Move legality and Turn accounting are the dataset (grill review H9). The ticket asked
for property tests of move reading, so the seam they test had to exist first. It is the smallest piece
of #18's domain: no Game or Turn objects yet. The fake obeys the same contract as the real client, so a
Game test built on it in #18 says something about real Games.

**Surprises / problems:**

- python-chess parses the null move (`0000`, `--`) without complaint. It has to be rejected explicitly
  as "not legal", or an Agent could pass its Turn.
- The draw rule became a research decision. python-chess ends Games on fivefold repetition and the
  75-move rule unless a draw is *claimed*, and Agents have no claim tool. KingsTurn therefore applies
  threefold and fifty-move draws as soon as they are claimable (recorded in `experiments.md`). Otherwise
  two shuffling Agents would play on far longer, at token cost.
- The golden PGNs were generated with python-chess and replayed through `read_move`, so they pin both
  the rules and the reading of SAN as Models write it.

**AI-assisted development notes:** Hypothesis found nothing on the first run. The useful checks are the
"never crashes on any text" property and the explicit null-move case, which came from reading
python-chess's SAN parser rather than from a failing test.

**Open questions:** Whether to offer Agents a `claim_draw` Tool later. It would turn draw-claiming into
a measurable behaviour, but it is not in v1.

---

## 2026-12-04 — Typed outcomes and failure attribution (#43)

**Built:** The Foundry parser checks every field it reads; a 200 whose body is not a well-formed
completion raises `MalformedResponse` (a `ModelRequestRejected`) with the raw request and response.
401/403/404 and Entra authentication errors are `ModelClientNotConfigured`; token-endpoint outages are
`ProviderUnavailable` and retried. Failed attempts keep their body, and read timeouts are flagged
`possibly_billed`. Attribution is tabled in `docs/thesis/experiments.md`.

**Why this way:** A forfeited Turn loses the Game (ADR-0010), so a mislabelled failure becomes a wrong
Game result. A 401 counted as "the Model was refused" would have charged an Azure role-assignment mistake
to whichever Model happened to be playing (grill review M2). And a tool call without an `id` used to
escape as a bare `KeyError`, losing exactly the odd response the thesis needs to record (H2).

**Surprises / problems:** Parametrising seven malformed bodies showed how many shapes "valid JSON, wrong
completion" can take: `arguments` as an object rather than JSON text is something real Providers have
been reported to send. The parser now checks types, not just presence.

**AI-assisted development notes:** The classification of token errors uses azure-core's exception types
(`ClientAuthenticationError` covers `CredentialUnavailableError`); anything unknown stays a configuration
fault, the conservative choice.

**Open questions:** How the Agent loop charges a `MalformedResponse`: as a Malformed tool call of the
Agent, or as an infrastructure event. Decided in #18.

---

## 2026-12-04 — Bounded Provider retries (#42)

**Built:** The Foundry adapter's retry loop now has limits: `retry-after-ms` read before `Retry-After`,
both validated (finite, non-negative) and honoured up to 120 s; anything longer ends the call at once as
quota exhausted; full-jitter exponential backoff when no wait is given; a 600 s deadline per model call.
`ProviderUnavailable` now reports `retries` and `quota_exhausted`. Clock, sleep and jitter are injected,
so the tests check exact waits with a fake clock that only moves when the client sleeps.

**Why this way:** The old code slept for whatever the server said. Azure quota exhaustion can answer with
minutes to hours, so one Turn could stall a Game for hours; `-1` or `inf` crashed `sleep` and dropped the
recorded failures (grill review H1). Failing fast on a long wait is a trade: a call that might have
succeeded after an hour is lost, but bounded Turn time is what a fair comparison and a supervised thesis
run need. What happens to the Game after such a failure is the Agent loop's decision (#18), not the
adapter's.

**Surprises / problems:** No test had ever checked a wait: every retry test injected a sleep that did
nothing. The fake clock made the deadline testable without real time.

**AI-assisted development notes:** The cap (120 s) and deadline (600 s) are first guesses, recorded in
the experiment log so they can be revised with evidence from real runs.

**Open questions:** What the Game runner does when a Provider stays unavailable: pause the Game and resume
later, or abort it as an infrastructure failure. Decided with #18/#19.

---

## 2026-12-04 — Typed messages in the ModelClient port (#41)

**Built:** Four message types at the port (`SystemMessage`, `UserMessage`, `AssistantMessage` with tool
calls and reasoning text, `ToolResultMessage`), `ModelResponse.as_message()`, and `deployment` renamed to
`model`. The Foundry adapter serialises them to the chat-completions shape in one `match` statement.

**Why this way:** The Agent loop will append the Model's reply and one tool result per call, many times a
Turn. With wire dicts, every one of those would be hand-built vendor JSON in the application layer that
nothing type-checks, and ADR-0012's "provider-agnostic port" would only hold by convention (grill review
H7). Exactly four variants, the ones the loop needs; the raw request and response stay alongside for audit.

**Surprises / problems:** Typing the assistant message forced a research decision that the dicts had
hidden: should gpt-oss's `reasoning_content` go back to the Provider? The endpoint does not accept it as
input, so it is stored but not sent. Recorded in `docs/thesis/experiments.md`, because it changes what a
reasoning Model remembers within a Turn.

**AI-assisted development notes:** The contract test writes the expected wire body out literally,
including an assistant tool call with `content: null` and a tool result, so a serialisation change cannot
slip through.

**Open questions:** Whether some Provider later wants reasoning sent back; the adapter is the place to
decide that per Provider.

---

## 2026-12-04 — The ModelClient port becomes async (#40)

**Built:** `ModelClient.complete` is now `async def` (ADR-0015). The Foundry adapter runs on
`httpx.AsyncClient`, sleeps between retries through an injectable async sleep, and fetches Entra tokens in a
worker thread. The model-access check runs under `anyio.run`. The contract tests run under anyio's pytest
plugin; a new test records the backoff sleeps instead of skipping them.

**Why this way:** The grill review of 2026-12-04 (finding H6) noticed that the planned in-process MCP
server (ADR-0012) means using the async-only MCP SDK. A synchronous port would have forced either a
blocked event loop during minute-long backoffs or `to_thread` wrappers around every model call. Changing
it before the Agent loop exists cost one adapter and the tests; after, it would have touched everything.
anyio rather than asyncio, because httpx, Starlette and the MCP SDK already build on it and its test
plugin needs no extra dependency.

**Surprises / problems:** `httpx.MockTransport` serves both the sync and the async client, so the recorded
Foundry fixtures needed no change: only `Client` became `AsyncClient` and calls gained `await`.

**AI-assisted development notes:** The owner chose to clear all five blockers of #18 (#40–#44) before the
Agent loop rather than build it on the old port. Done test-first: the converted tests failed with
"coroutine was never awaited" before the adapter changed.

**Open questions:** Database access stays synchronous. Whether that ever blocks the loop enough to matter
will show once several Games run in one process (#19).

---

## 2026-12-03 — Frontend groundwork: shadcn/ui, theme, app shell and navigation (#17)

**Built:** The frontend stack from ADR-0014 and the skeleton from product design §2 and §9:

- Tailwind CSS v4 (Vite plugin) and shadcn/ui, set up with the shadcn CLI; the shadcn MCP server is
  registered in `.mcp.json`;
- TanStack Query (the health check is now the `useHealth` hook in `src/api/`) and React Router;
- an app shell with navigation to the five screens. Experiments, Harnesses, Models and Spending are
  placeholders; Compare shows "To come...". The API health readout lives in the header;
- light and dark theme tokens in one file (`src/index.css`), switched by the system setting, and glass
  buttons as the default Button variant;
- one display formatter (`src/lib/format.ts`) for DD-MM-YYYY dates, 24-hour times, USD (4 decimals per
  Turn, 2 per Game) and grouped numbers.

**Why this way:**

- **Every later UI ticket only adds a screen.** The shell, routes, query client, tokens and formatter now
  exist once, so feature tickets cannot each invent their own.
- **The theme follows the system through CSS alone.** Both the dark tokens and Tailwind's `dark:`
  variant use `prefers-color-scheme`, instead of shadcn's default `.dark` class. There is no toggle and no
  JavaScript, because the product design asks only for "follows the system setting".
- **"Buttons are glass" became the default Button variant.** A separate opt-in variant would let a solid
  button slip in by accident, and the product design rejected solid-fill buttons.
- **Formatter tests pin the time zone problem.** `new Date('2026-12-03')` is UTC midnight, which shows as
  the previous day west of Greenwich. Date-only strings are therefore read as calendar days in local
  time. The tests use timestamps without an offset, so they pass on any machine.

**Surprises / problems:**

- **The shadcn CLI could not run without prompts at first.** Even with `--yes` it asked for a "preset".
  It ran unattended only with `-t vite -b radix -p nova`.
- **shadcn now ships its own `cn` package.** The generated `utils.ts` re-exports `cn` from an npm package
  called `cn` (by shadcn), not `clsx` + `tailwind-merge`. We checked its publisher before accepting it.
- **Contrast on glass had to be computed, not eyeballed.** The checks composite the translucent layers
  over the real backgrounds. The lowest result is 5.5:1 (white on solid royal blue); the glass buttons are
  9:1 or better in both themes. White on the dark theme's orange is 2.8:1, so it is never used; text on
  orange glass stays the foreground colour.
- **React Router is at version 8.** The declarative API (`BrowserRouter`, `Routes`, `NavLink`) is
  unchanged.

**AI-assisted development notes:** `kingsturn-ui` skill for conventions; test-first with Vitest and
Testing Library (formatter, navigation, health readout); visual check of both themes in the browser
pane with emulated `prefers-color-scheme`. The production nginx image was run locally to confirm that
client routes such as `/compare` load directly.

**Open questions:**

- Chart tokens (`--chart-1…5`) are first guesses kept apart from the accent hues. Tune them with the
  first chart and the `dataviz` skill.
- Should the theme get a manual override (system / light / dark) later? Not needed for now.

## 2026-12-03 — Model access check and the Foundry adapter (#15)

**Built:**
- The `ModelClient` port and a Foundry adapter. It uses one OpenAI-compatible endpoint for every
  Model, Microsoft Entra ID auth, retries with backoff for rate limits, 5xx errors and timeouts, and
  stores the exact raw request and response.
- Contract tests replaying real recorded responses.
- A model-access check command.
- Four Models deployed with the Azure CLI.
- The owner's account was given the "Cognitive Services OpenAI User" role, with the owner's approval.

**Why this way:** A plain HTTP client was used instead of a provider SDK. It captures the exact bytes
sent and received, which are the research data, and lets tests replay recordings without any SDK
mocking.

**Surprises / problems:** Several, all of which change the plan.
- **o4-mini could not be deployed.** Azure retired it on 2026-11-19, two weeks before this check. The
  design had assumed quota meant availability. Tier 2 shrinks to gpt-oss-120b and Phi-4-reasoning.
- **Retirement dates now matter as much as quota.** Phi-4 and Phi-4-reasoning retire on 2027-01-17,
  which puts a hard deadline on any Experiment with the Microsoft family. gpt-4.1-mini retires on
  2027-04-14.
- **The documentation was wrong in both directions:**
  - Llama-3.3-70B does accept native tool calls, although Microsoft Learn says it does not;
  - the Phi Models reject them with HTTP 400 ("auto tool choice requires --enable-auto-tool-choice").
- **Owner cannot call Models.** Being Owner of the resource does not allow model calls. Even with the
  data-plane role, the `openai.azure.com` host kept answering `PermissionDenied`, while the same path
  on `services.ai.azure.com` worked for every Model.
- **Models report reasoning in three different ways:**
  - OpenAI Models nest reasoning tokens under `completion_tokens_details`;
  - gpt-oss puts them at the top of `usage`;
  - Phi-4-reasoning reports none and writes its reasoning into the answer text.

  "Reasoning tokens" is therefore not a comparable measure across families. Total output tokens and
  cost are.
- **Phi-4-reasoning gets a provider-injected system prompt** (about 230 input tokens for a one-line
  message). The "byte-identical prompts" fairness rule can only cover what KingsTurn sends.

**AI-assisted development notes:** Test-first at seam 3. The first live run crashed on a Windows
console encoding error (`≈` in the output) after the calls had already been made. It was fixed and
re-run for about $0.001.

**Open questions:**
- ~~Does the Microsoft family stay?~~ **Decided: dropped.** Retirement on 2027-01-17 plus
  `text`-only tool calls left too little time for complete Experiments. Tier 1 is now gpt-4.1-mini vs
  Llama-3.3-70B. Tier 2 is gpt-oss-120b alone, so it serves RQ2 and as a reasoning reference.
- With every remaining Model supporting native tool calls, is the `text` protocol still worth
  building as an RQ2 variable (ADR-0007's calibration Experiment), or should it be postponed?

## 2026-12-03 — Persistence groundwork (#16)

**Built:** SQLAlchemy 2 + Alembic, with the migrations shipped *inside* the backend package and run by a
one-shot `migrate` Compose service before the API starts. `create_app` now takes an `AppDependencies`
bundle so tests can inject their own collaborators. `GET /api/health` reports whether the database is
reachable and whether its schema is at the newest migration. Backend tests run against a real
PostgreSQL 17, locally and as a CI service container.

**Why this way:**
- **Migrations live in the package.** The runtime image contains only the virtualenv, so migrations
  outside the package would be missing in Azure. Inside it, the same command works locally, in CI and in
  the future Azure Job.
- **Each test session gets its own throwaway database** on the configured server, migrated to head and
  dropped afterwards. Tests then exercise the real migrations and never touch development data.
- **Liveness never touches the database.** The first version reported the database inside
  `/api/health`. Code review caught that a stopped Azure database (the documented idle practice) would
  then make every probe wait for the connect timeout, and Azure would restart the API in a loop. The
  database status moved to `/api/health/database`, and any database error counts as "unreachable"
  instead of failing the request.

**Surprises / problems:** None so far. `docker compose up --wait` treats a one-shot service that exits
successfully as fine, so the CI smoke test needed no change.

**AI-assisted development notes:** Implemented test-first at the HTTP API seam agreed in the spec.

**Open questions:** None.

## 2026-12-03 — Product design interview: what KingsTurn is

**Built:** No code. A structured design interview (`/grill-with-docs`) turned the product idea into 23
settled decisions. They are recorded in:

- [`research-design.md`](research-design.md) (methodology, §1–12);
- [`product-design.md`](product-design.md) (UI and build order, §1–10);
- ADR-0006 to ADR-0014;
- `CONTEXT.md` (about 20 new or sharpened terms);
- `experiments.md` (lineup, Tool sets, budgets, metric and Referee definitions);
- a new project skill `.claude/skills/kingsturn-ui`.

**Why this way:** The researcher answered one question at a time and could accept or push back on a
recommended answer. Facts were looked up instead of assumed, and every decision was written down with its
reasoning as soon as it was settled.

**Surprises / problems:**

- **The planned lineup did not survive the facts.** The intended comparison of OpenAI, Microsoft, Meta
  and Mistral at the "small" level failed on two counts:
  - Microsoft Learn says Phi-4 and Llama have no native tool calling on Foundry;
  - a direct quota query showed zero quota for DeepSeek, Grok and Mistral-Large in all allowed regions
    that could be checked, and Mistral's tool-capable small Models are Marketplace offers that student
    subscriptions cannot buy.
- **The `text` Tool-call protocol rescued the comparison.** It was adopted as a Harness setting
  (ADR-0007), together with a calibration Experiment and a malformed-call gate. It turned a blocker into
  an extra research variable.
- **No single tier definition holds up.** Price, parameter count and vendor naming each failed. Tiers are
  defined by reasoning mode, and cost differences are reported openly instead of being hidden.
- **Database storage may be the biggest hidden cost.** PostgreSQL storage is billed while the server is
  stopped: about $4.40/month, potentially half the credit.
- **Two corrections from the researcher:**
  - the researcher briefly asked for a per-Game allowance of 5 illegal moves instead of per-Turn limits,
    then kept the per-Turn limits once it was clear that one illegal attempt does not end a Turn;
  - Azure provisioning rules were relaxed: the first resource of each kind is built by hand, repeats via
    the CLI (ADR-0011).

**AI-assisted development notes:**

- Skills used: `grill-with-docs` (`grilling` + `domain-modeling`).
- Background sub-agents checked Microsoft Learn model pages and per-region quota through the Azure MCP
  server.
- The Azure pricing tool could not read AI model prices (an error about the AI service category), so
  model prices remain unverified.
- The skills catalogue had no ready-made component-library skill, so a project skill was written instead.

**Open questions (none block the first spec):**

- Verify model prices on the Azure pricing page.
- Check Cost Management to see whether PostgreSQL storage is charged.
- Choose the concrete Opening suite.
- Thesis language decided: **Serbian**. The UI stays English, and a Serbian term mapping for the
  glossary is added when the thesis writing starts. The malformed-call gate threshold is fixed at 10%.

## 2026-12-03 — First dependency update round

**Built:** Applied seven Dependabot updates as one PR instead of merging them one by one.

**Why this way:** Five Actions bumps edited the same workflow files, so sequential merges would have
forced a rebase and a full CI run after each one. The Dependabot config now groups them for the future.
TypeScript 7 (the native-compiler release) was held back: `typescript-eslint` 8.x declares a peer range
below 7, so `npm ci` failed with `ERESOLVE`. Major Action bumps were checked against their release notes;
the breaking changes (Node 24 runtimes, `pull_request_target` checkout defaults) don't affect our workflows.

**Open questions:** Revisit TypeScript 7 when typescript-eslint supports it.

## 2026-12-03 — First portal attempt: Express environment

**Built:** Guide section for creating a *standard* Container Apps environment, with a verification
command and a Cloud Shell fallback.

**Why this way:** Following the guide, the portal created an **Express** Container Apps environment,
and creating the API app then failed with `ExpressAllowInsecureNotSupported`. Express (a newer, opinionated tier)
lacks service discovery, insecure intra-environment HTTP, Jobs, system-assigned identities and Key
Vault references, which KingsTurn needs for the web→API proxy, long-running Runs and secrets.

**Surprises / problems:** The `environmentMode: Express` property is only visible with the newest ARM
API version (`2026-07-01`); `az containerapp env show` with an older API version shows nothing unusual. Lesson: when
a platform introduces a new tier, verify which tier a wizard picked, not just that creation succeeded.

A second attempt through the portal's *Create new environment* wizard, explicitly on the *Workload
profiles* tab, produced Express again. The exported deployment template (API `2026-03-02-preview`) does
not set `environmentMode` at all, so the service default (Express) applies. The guide now creates the
environment in Cloud Shell with an explicit `--environment-mode`; everything else stays in the portal.

PostgreSQL B1ms creation in France Central failed with `SkuNotAvailable` although `list-skus` showed the
SKU in all zones — the catalogue reflects regional offerings, not current capacity for a given
subscription. Constraint from the owner: no larger (more expensive) SKU. Decision: try a neighbouring allowed region — Italy
North — which failed the same way. Poland Central accepted B1ms (`psql-kingsturn-pol`); apps stay in France Central and the latency cost is small for this workload.

**Open questions:** none.

## 2026-12-03 — Azure plan revised; portal setup guide

**Built:** Step-by-step Azure portal guide; frontend production image now proxies `/api`; CD deploys two
Container Apps; Compose `prod` profile + CI smoke test for the production frontend.

**Why this way:** The owner wants to create Azure resources by hand to learn the platform, so the guide
replaces Bicep/azd for now. Checking region availability before writing the guide showed that Azure
Static Web Apps is offered only in regions the student subscription's policy forbids — the original
plan would have failed at creation time. Serving the SPA from an nginx Container App that also proxies
the API turned out simpler overall: one origin (no CORS), the API gets internal-only ingress, and the
frontend stays "Docker everywhere".

**Surprises / problems:** Policy restrictions interact with service region catalogues — always check
`az provider show -n <namespace>` locations against allowed regions before choosing a service.

**AI-assisted development notes:** Portal steps were cross-checked against current Microsoft Learn
docs (Microsoft Learn MCP) because the Azure portal UI changes frequently. Working rules added to
`CLAUDE.md`: no AI attribution in history; Claude reviews and merges green PRs; Azure is hands-on.

**Open questions:** Which models to deploy in Foundry (planning phase); whether student subscription
quotas suffice for experiment Runs.

## 2026-12-03 — Project foundation

**Built:** Repository foundation: documentation system, ADRs 0001–0005, Claude Code configuration for
the engineering skills (GitHub issue tracker, triage labels, domain docs), walking skeleton
(FastAPI health endpoint ← React SPA, Postgres) in Docker Compose, CI (lint, types, tests, image
builds, docs gate), CD to GHCR, GitHub issue/PR templates and task-graph scripts.

**Why this way:** Requirements will be discovered during development, so the foundation optimises
for cheap change (hexagonal backend, small vertical tickets) and for traceability (ADRs, journal,
issue graph) — the thesis needs both the system and the story of how it was built.

**Surprises / problems:** The Azure for Students subscription restricts regions to five EU regions →
`francecentral` chosen. The host machine had no Python, `gh` or `winget`; all builds run in Docker and a
bootstrap script installs the remaining CLIs.

**AI-assisted development notes:** Setup performed by Claude Code (Opus). Skills consulted:
`docker-project-foundations`; Matt Pocock's `setup-matt-pocock-skills` conventions for the issue tracker.

**Open questions:** Final Azure topology needs approval (ADR-0003 is *Proposed*). Product scope is
defined in the planning phase (`/grill-me` → `/to-spec` → `/to-tickets`).

## 2026-12-07 — One Game lifecycle module and one close operation (#104, spec #92)

**Built:** The fourth and last ticket of the Game lifecycle spec (#92). The rules for moving a Game
between its statuses now live in one application module, `application/game_lifecycle.py`
(`GameLifecycle`): it claims the next queued Game, stores each Turn, closes a Game for a reason (by the
rules, by a Forfeit, aborted with the Turn under way or the `orphaned` event), builds the PGN of the
closing Game, applies "a Game never stays running" (a failed play is aborted, best effort), and sweeps
the orphaned Games. The runner (`game_runner.py`) keeps only the play loop; the worker keeps scheduling,
polling and logging; `game_sweep.py` is deleted.

The Game repository port has one close operation, `close_game(game, ending, pgn, finished_at)`, where the
ending is a domain value: `DecidedEnding` (an outcome, and the Forfeit reason if any) or `AbortedEnding`
(the Turn under way, or the event for the last stored Turn). It replaces `finish_game`, `abort_game` and
`abort_orphaned_game`. Both adapters implement it, and the contract suite covers each ending reason. The
test-only `create_game`, which made a Game already `running`, is gone from the port and both adapters.
`CONTEXT.md` gains "Game lifecycle" and "Game ending".

**Why this way:** Each close used to repeat the row lock and the refusal. One operation keeps the lock,
the status check and the write in one place per adapter, and the lifecycle decides only which ending to
pass. The ending is a value rather than a flag list, so a new reason (for example a spending cap stop)
adds one class in the domain and one branch in each adapter, and touches no caller's control flow. The
sweep no longer counts stored Turns against moves. It reads the stored outcome of the last Turn, as #100
decided, and that decision now sits inside the lifecycle. `start_turn` stays in `domain/turns.py`: it is
a pure function over a position, and the lifecycle calls it. The spec says the module "starts a Turn
record", so this is a small deviation in where the function lives, not in who calls it. The stored and
served data are unchanged (status, result, termination, forfeit reason, PGN, `finished_at`, Turns and
events), so no migration and no `experiments.md` entry. ADR-0019 is kept: `claim_next_queued` is the only
way a Game starts, and the tests now get there by queueing and claiming. No ADR changed.

**Surprises / problems:** The contract suite's `start` helper claims the oldest queued Game, so any test
that has an older queued Game waiting would start the wrong one. Two contract tests and four worker tests
had their setup reordered (the queued Game is created last), and the helper asserts that the claimed Game
is the one it queued, so a wrong order fails loudly rather than silently. The Postgres test that proves a
sweep waits for the runner's row lock matches the locking statement by its text (`SELECT games.id`); the
merged close operation keeps that text, so the test is unchanged apart from its setup.

Red evidence: after the new contract tests were written and before `close_game` existed, the run failed
with `AttributeError: ... has no attribute 'close_game'` for all ten new close tests on both adapters. Then
the adapters were implemented one ending at a time (decided by the rules; the Forfeit reason; the aborted
Turn; the aborted event), and each step turned its tests green on both adapters. Setup-only changes, all
listed in the PR: `test_game_runner.py` (every test now queues and claims, then calls
`play_recorded_game`), `test_game_worker.py` (`_create_running` queues and claims; the setup of
`test_the_sweep_leaves_queued_finished_and_aborted_games_alone` is reordered), `test_game_repository_postgres.py`
(the sweep-waits test), `test_games_api.py` (the orphan-at-start test). No assertion in a scenario test
changed. The contract's refusal assertions for the old orphan sweep now expect a raised
`GameNoLongerRunning` where they expected `False`, because the close operation signals refusal that way.

**AI-assisted development notes:** Implemented by Claude Code on a worktree branch, test first at the port
seam. The Docker stack ran on its own Compose project with a separate Postgres port. The first full run
was started before the edits had finished, so it failed at collection and says nothing; the suite was
then run once more on the finished tree (305 passed), with ruff and mypy green.

**Open questions:** A Game whose last stored Move ended it (mate or a rules draw), with a worker that died
before closing it, is still aborted by the sweep. That is the open case from #100, and this ticket keeps it
unchanged. ADR-0016 still names the removed operations in its amendment text; the decision it records has
not changed, so the ADR was left as it is. Whether the spending cap (out of scope here) belongs in
`GameEnding` or beside it is open until that feature is designed.

## 2026-12-07 — Game statuses and one "who plays whom" value (#102, spec #92)

**Built:** A behaviour-preserving refactor, the third ticket of the Game lifecycle spec (#92, after the
sweep fix #100 and the event-kind enumeration #96). Three changes:

- `GameStatus` (`domain/games.py`): `queued`, `running`, `finished`, `aborted`, a `StrEnum` with the
  strings already stored. The Postgres adapter and the in-memory test double write `str(status)`, so the
  database holds byte-identical values. The HTTP schema stays `status: str`.
- `GameSeats` (`domain/games.py`): the one value of who plays whom, in which Experiment, from which
  position. It replaces the runner's `GameSetup`. `ClaimedGame` and `RunningGame` are now `GameSeats`
  plus their own fields (`game_id`, and for a running Game what was stored of it), so the worker and the
  sweep pass the claimed or running Game straight to the runner, with no field-by-field copy.
- `start_turn(agent, board, turn_message)` (`domain/turns.py`): the one place that gives a Turn record its
  ply, colour, Agent and FEN from a position. The Agent loop, the runner (for an unplayable Turn) and the
  sweep (for the interrupted Turn) all call it. `GameSeats.agent_to_move(board)` is the one colour check.

The sweep now replays stored moves with `chess_rules.replay` instead of pushing them onto a board by hand.

**Why this way:** The ticket asks for "one value type", but the contract suite reads `claimed.white`,
`claimed.experiment_id` and `claimed.start_fen` directly. Those assertions are the safety net for the
refactor and must not change. A `ClaimedGame` that held a `GameSeats` field would have broken them, so
the one value is the base class and the two Game types extend it. Naming: "Game seats" is the term added to
`CONTEXT.md`. It was chosen over "Pairing", which collides with Game pair (two Games with colours
swapped), and over "setup", which the glossary reserves for the Harness.

**Red first:** Two new tests were written before any code: `test_game_status.py` (the enum values) and
`test_start_turn.py` (a known-good position after 1. e4 e5 2. Nf3: ply 4, black, the Agent's id, and the
FEN). Both failed at import (`No module named kingsturn.domain.games`, `cannot import name 'start_turn'`)
before the change. The full suite (291 tests, including the contract suite on both adapters) is green after
it.

**Surprises / problems:** `StrEnum` compares equal to its string, so the existing assertions such as
`game.status == "running"` pass unchanged on the enum. That is convenient, but it means the tests cannot
tell an enum from a bare string; only the grep and the `str()` at the storage boundary keep the stored
values honest. The sweep's new `start_turn(...).abort(event)` gives the same record as the old inline
`TurnRecord(outcome=ABORTED, infrastructure_events=[event])`, because `abort` also clears the move fields,
which were already empty. No test needed to change except the runner test's constructor rename.

**AI-assisted development notes:** Implemented by Claude Code on a worktree branch. The red tests were run
in Docker against the untouched source and the import errors recorded before the source change.

**Open questions:** The spec's test-only "create a running Game" path (`create_game`) is still on the port
and the adapters; it goes in a later ticket, and the runner tests still start Games that way. The three
ways to close a Game (`finish_game`, `abort_game`, `abort_orphaned_game`) are unchanged here. Whether
`ClaimedGame` should stay a subclass of `GameSeats` or be a separate wrapper, if the port grows a second
claim shape, is open.

## 2026-12-07 — The Game read model behind the Game repository port (#105, spec #91)

**Built:** The Game repository port has a read operation, `read_game(game_id)`, that returns a Game read
model (`application/game_read_model.py`): the Game header with its two Agents, status, result,
termination, PGN and timestamps; its Turns in ply order; and each Turn's model calls, tool calls and
infrastructure events in sequence order, each with its NUL-replaced flag. The read model computes the
Turn cost and the Game cost (unknown if any part is unknown) and the sorted Price table versions, once.
The Postgres adapter builds it from rows in one mapping function, which is where NUL flags come from. The
in-memory test double builds the same shape from its stored records. `GET /api/games/{id}` is built with
`GameResponse.of(read_model)`: the HTTP adapter copies values, computes no cost totals and imports no rows
for the Game endpoint. The cost code that lived in the HTTP adapter is gone. The experiment listing is
unchanged (B6, #106).

**Why this way:** The spec wants the HTTP adapter to stop reading rows, and wants the Export bundle to
reuse the same read. A read model in the application layer, built by each adapter, is the one shape both
can use, and it is what the contract suite can check on both adapters. The write-side `TurnRecord` was not
reused: it does not carry the NUL flags, and it is what the Agent loop writes rather than what research
reads. The stored Turn totals are kept as columns and read as stored (ADR-0021). That is the conservative
option: no migration, and a Game reads with the numbers it was recorded with.

**Golden first:** Before any production change, a characterization test played one Game through HTTP that
covers every field family the endpoint serves: a malformed call, an Illegal move attempt with its kind, a
Notation mismatch, a transient failure event, a NUL in a tool call and in an event, a priced Model and an
unpriced one. Its fixture was captured from main and committed alone (`test: characterize the served JSON
of a whole Game byte for byte`). Only the Game's id and its two timestamps are normalised; key order, every
value and the order of Turns and calls are compared. It passed on main and after the change without edits.
The OpenAPI document was dumped from main and diffed afterwards: byte-identical.

**Red first:** Round-trip tests for each field family went in first, both in the contract suite (run on the
in-memory adapter and on PostgreSQL) and in a PostgreSQL-only file for NUL replacement per text field and rows
recorded before a field existed. Before the port had `read_game`, 29 of them failed with `AttributeError`
(9 in-memory, 9 PostgreSQL contract, 11 PostgreSQL-only); the other 30 passed. That red commit is kept.

**Surprises / problems:**

- A `Numeric(18,10)` column reads back with ten decimal places, so a stored cost serializes as
  `"0.0000720000"`. The read model keeps the column's `Decimal` as it is, so the JSON string is unchanged. An
  in-memory double would have to quantize the same way, and the contract suite is what would catch it if not.
- Pydantic computed fields keep their OpenAPI schema when the value comes from a private attribute set in
  `of()`. That was the way to keep `cost_usd` and `price_table_versions` as computed fields without changing
  the document. Turning them into plain fields would have added `readOnly` changes to the spec.
- Two HTTP tests that I had planned to move were not really about the trace: the internal-error abort and
  the long-error logging test concern the worker and the log. They stay at HTTP.
- The Illegal move kind list in the API docs was not generated from the enumeration. The docs text is part
  of the served OpenAPI, and generating it would change that text (the per-kind explanations are written
  by hand). The spec says to report that case, so it is reported and not done here.
- `turn_message` and the Turn's FEN and move fields are stored without NUL replacement, as before. They are
  built by KingsTurn from the position, so they cannot carry a NUL; a model-supplied text field can, and all
  of those go through replacement.

**Open questions:**

- Whether the read side should derive the Turn totals from the stored calls, and then drop the columns. That
  is a schema change and was left for a later ticket (ADR-0021 keeps the columns for now).
- The Export bundle will read the same model; whether its JSON needs the Agent's Harness version (the read
  model carries it, the Game endpoint serves only the Agent's id, name and model) is open.
- `POST /api/games` still uses the SQL repository directly to queue a Game. Moving it onto the port is part
  of B6 with the rest of the HTTP adapter's imports.

## 2026-12-07: The Referee: Stockfish Evaluations and move classes (#125, from #21)

**What was built:** every finished Game is now evaluated by Stockfish 15.1 with Referee settings v1 (one
thread, 1,000,000 nodes, 64 MB hash, MultiPV 2). Each Move gets its Winning chances before and after, its
loss Δ, a class (Blunder, Mistake, Inaccuracy, Good, Best, Great), Lichess's per-move Accuracy and its
centipawn loss; totals are per Agent and per Game. The sets are stored (migration `0007`), and a Game can be
evaluated again with other settings through `POST /api/games/{id}/evaluations` without touching earlier
sets. The viewer part of #21 was split off as #126.

**Why this shape:**

- The move quality rules are pure functions (`domain/move_quality.py`), tested with hand-worked numbers,
  because they are what the thesis cites. The service, the storage and the Engine sit behind ports, so the
  rules were tested without Stockfish and Stockfish without the rules' edge cases.
- The Referee is asked once per position, not per Move. The Evaluation after a Move is the best line of the
  next position, which is also the "before" of the opponent's Move. Each Engine search starts with a cleared
  hash, so a position's numbers do not depend on what was searched before it. That costs speed but is what
  makes "re-run without replaying" mean "the same numbers".
- I chose Debian's pinned Stockfish package over the newest release binary: apt verifies it, and version 15.1
  is still much stronger than any Model it judges (ADR-0023).

**What was surprising:**

- The Lichess source differs from what the 2026-12-03 design wrote down in two places. Lichess turns a mate
  into ±1000 cp (W = ±0.951), not ±1. Its game Accuracy is the mean of a volatility-weighted mean and a
  harmonic mean, not a plain mean. Lichess also adds a flat +1 "uncertainty bonus" to every per-move Accuracy
  below 100. v1 keeps the design's ±1 and plain mean, takes the +1 and the ±1000 cap from Lichess, and states
  both differences in `experiments.md`. The per-move values are stored, so Lichess's aggregate can be
  recomputed.
- The Engine's top move can still show a Δ of 0.10 or more, because the next position's search sees more.
  Calling the Engine's own first choice an Inaccuracy would measure Engine noise, so the researcher decided
  the top move is always Best or Great.
- Hand-working the numbers caught my own mistakes, not the code's. The first literals for W(100) and the
  Great boundary (cp −110 vs −111) were off in the fourth decimal, and an expected average centipawn loss
  forgot that a "Best" move still loses 10 cp to the next search.
- A Game ended because a draw could be claimed ends where it ends, so its last position is scored 0 cp,
  without asking the Engine, like stalemate. The test for it showed that a knight shuffle ends after the 7th
  Move, not the 8th: python-chess allows the claim when the next move would repeat the position a third time.
- At 1,000,000 nodes a position takes about 2 s in the dev container, so a 60-ply Game needs about two
  minutes of Engine time, which delays the next Game in the one-worker queue.

**Open questions:**

- A synchronous `POST` at v1 settings for a long Game can take minutes, close to the Container Apps ingress
  timeout. If that becomes a problem, re-evaluation should be queued like Games.
- Whether Experiment results should cite the Lichess-style game Accuracy instead of the plain mean.

## 2026-12-07: Move quality in the Game viewer (#126, from #21)

**What was built:** the Game viewer now shows what the Referee found. Each judged move carries its class
symbol in the move list. A Game summary above the board gives the result, how the Game ended and, per Agent,
Accuracy, average centipawn loss, class counts and Illegal move attempts. A Winning-chances graph for White
selects a move when one of its points is clicked. A switch draws the Referee's best move, and it is off by
default. A select picks among the Game's Evaluation sets.

**Why this shape:**

- All tests are at the screen seam: the whole App against a faked API, as for #20. They check what a user
  sees and hears (move names such as "1… e5 Mistake", the graph's point labels, the board's text caption),
  not component internals.
- The best-move arrow shows the Referee's top move **in the position the selected Turn faced**, next to that
  Turn's ghost arrows. Both say something about the Agent's decision in that Turn, so they belong together.
  The researcher should not read the Game through the Engine (product design §4), so the switch starts off.
- The newest Evaluation set is shown, and older sets can be chosen. A re-evaluation with more nodes can then
  be compared move by move, which matters if the thesis reports how stable the classes are.
- The Evaluations are polled only after the Game has ended and only for a bounded time (10 s × 30). The
  worker needs about two minutes per Game, and an unscored Game must not keep the scale-to-zero API awake.

**What was surprising:**

- Recharts renders its points in jsdom, because the shadcn chart passes an initial size. So the clickable
  graph could be tested like any button, with no layout mocking.
- jsdom trims a leading space inside a visually hidden span when it computes an accessible name. The
  space before the class name had to sit outside the span. "1. e4Best move" would have been the name.
- Looking at a real 61-ply Game showed what the tests could not: the summary table was crushed in the side
  column, the y-axis label overlapped its ticks, and the graph had 61 Tab stops. The summary moved above the
  board, the label moved out, and the graph became one Tab stop (← / → already step through moves).
- On that Game, at 200,000 nodes, the Referee called 12 of White's moves Best and 4 of each side's Blunders.
  Those are the first move-quality numbers of a recorded Game, but it is pre-baseline and was scored at
  fewer nodes than v1, so they are not cited.

**Open questions:**

- Recharts makes the production bundle exceed Vite's 500 kB warning. Code-splitting the Game viewer route
  would fix it; left for a later ticket.
- Whether chart exports for the thesis (light theme, SVG) should come from this graph or from the analysis
  notebooks.

## 2026-12-07: The Turn in progress in the Game viewer (#123, from #14)

**What was built:** while a Game runs, `GET /api/games/{id}` now serves `turn_in_progress`: the ply, colour,
Agent, number of model calls and the tool calls so far of the Turn being played. The Game viewer's
"thinking…" indicator lists those tool calls in the same one-line form as the Turn trace (for example
"submit_move Ke3 · Illegal move (piece cannot move there)").

**Why this shape (ADR-0024):**

- **A stored snapshot, not worker memory.** The worker shares the API process today, but #35 plans to move it
  out. A view held in memory would stop working then, and would vanish on every restart. One row per running
  Game, replaced after each model call and tool call, keeps the viewer's single data path: it polls the
  database as it already does (product design §3).
- **A separate field, not a partial Turn.** A row in `turns` always means a finished Turn. The sweep, the read
  model, the totals and the future Export bundle all rely on that. So the Turn in progress lives in its own
  table and its own response field, and the transaction that stores the Turn deletes it.
- **Best effort.** The snapshot only serves a reader, so a failure to save it is logged and the Game goes on.
  A test pins this: without the guard, a failing save would abort a healthy Game through the Agent loop's
  internal-error handler.
- **The sweep discards it.** We kept the orphaned Game's interrupted Turn as it was, with the `orphaned`
  event only.

**What was surprising:**

- Saving after each step made the Agent loop's error handling relevant in a new way. Anything the callback
  raises becomes an `internal_error` that aborts the Game, so the guard had to sit in the lifecycle and not
  in the adapter.
- The golden JSON test (#105) failed as designed: the only change was the added `"turn_in_progress": null`.
  The fixture was updated for that one line.

**Open questions:**

- A Turn interrupted by a dead worker loses its model calls from the trace, even though they may have been
  billed. The snapshot could carry them, so the sweep could store them as the aborted Turn. Should the
  thesis count that spend? Left as a follow-up.
- The indicator shows tool calls only. Showing each model call's tokens or reasoning as it arrives would
  need the snapshot to carry the model calls too.

## 2026-12-07: An Orphaned Game keeps its interrupted Turn (#131, follow-up to #123)

**What was built:** when the start-up sweep aborts a Game whose worker died mid-Turn, the interrupted Turn is
no longer empty. It is the Turn in progress as last saved: its Turn message, model calls with tokens and cost,
tool calls and events, followed by the `orphaned` event. Its model calls count in the Game's cost.

**Why this shape (ADR-0024 amendment):**

- The snapshot from #123 already existed and was saved after every model call and tool call. Extending it to
  the full record was cheaper than a second mechanism, and it reuses the one write path for Turns: the sweep
  hands the record to `close_game` exactly as the runner would hand a finished Turn to `add_turn`.
- **Text, not JSONB.** This was the one real design choice. A JSONB column rejects NUL, so the snapshot would
  have had to replace NUL up front, and the stored Turn could then no longer say that a NUL was replaced
  (ADR-0017). As JSON *text*, a NUL is just an escape sequence; the real character comes back on load and
  is replaced and flagged when the Turn is stored. A Postgres test pins this, and I checked that it fails
  when the snapshot drops the NUL.
- **A Turn that had already ended is still aborted.** The worker can die between accepting a move and storing
  the Turn. We chose to abort that Turn too: a Turn that was never stored never counts as played, and the
  window is milliseconds.

**What was surprising:**

- Writing the NUL-related comments was harder than the code: twice, an escaped NUL (backslash, u, 0000) in a Python string
  became a real NUL in the file, and once a mutation meant to break the test silently did nothing. The fix was
  to write about "an escape sequence" in prose and to make the mutation with an editor, not a shell heredoc.

**Open questions:**

- A model call that was in flight when the worker died is still lost (it had no response to save). Its cost
  is unknowable from our side anyway; the Provider's billing would be the only source.

## 2026-12-07: Splitting the frontend bundle (#129)

**What was built:** the production build was one 826 kB JavaScript chunk (255 kB gzip), over Vite's 500 kB
warning, ever since Recharts arrived for the Winning-chances graph (#126). The Game viewer is now loaded on
demand, and Recharts sits in its own chunk. Every screen except the viewer now downloads 328 kB (107 kB
gzip): 60 % less. Opening a Game adds the viewer (148 kB) and `charts` (353 kB).

**Why this shape:**

- **Only the Game viewer is lazy.** It is the one screen with heavy libraries (Recharts, react-chessboard,
  chess.js). The other screens are small, and making them lazy would have meant rewriting the navigation
  tests to wait for each screen, for no measurable gain.
- **Split the vendor code, don't raise the limit.** Lazy loading alone left the viewer chunk at 503.5 kB,
  just over the warning. Raising `chunkSizeWarningLimit` would only silence the signal for the next library.
  A Rolldown `codeSplitting` group for Recharts and its own dependencies brought it to 151 kB.

**What was surprising:**

- **The first split made things worse in a way the size table didn't show.** With only a `charts` group,
  Rolldown pulled React, react-dom and clsx into `charts` too (a group takes its modules' dependencies with
  it by default), so the entry imported `charts` and every screen preloaded Recharts again. The sizes looked
  fine; only `dist/index.html`'s `modulepreload` links gave it away. A higher-priority `react` group fixed it.
  Lesson: after a chunking change, check the import graph, not just the sizes.
- **Lazy loading made an untouched test flaky.** The first Game viewer test failed in the full parallel run
  (it passed alone): transforming Recharts and react-chessboard for the lazy import now happened inside the
  test's 1 s `findBy` window instead of at file import. The test file now preloads the screen in a
  `beforeAll`; no test body changed.
- **Lazy loading adds a failure mode a static import never had.** The code review caught it: a tab left
  open across a deploy asks for a viewer chunk that no longer exists, the import fails, and with nothing to
  catch it React unmounts the whole app. A small error boundary now keeps the header and offers a Reload.
  The test mocks the module to throw and loads a fresh `App` (`vi.resetModules`), which also stops the
  loading-state test depending on being the first to open a Game.

**Open questions:**

- None for the thesis itself. If the Compare screen (#22) charts results with Recharts too, it should be lazy
  as well and will share the `charts` chunk.


## 2026-12-07: Observe and Calculate Tools, Tool sets `observe` and `calculate` (#22, from #14)

**What was built:** the six Tools of the Observe and Calculate layers (`get_board`, `get_legal_moves`,
`get_move_history`, `get_game_state`, `try_move`, `get_square_info`) as methods of `TurnTools`, the `observe`
and `calculate` Tool sets (version 1) in the MCP adapter, and a standalone stdio mode of the KingsTurn MCP
server. Until now every Game ran on `bare`; RQ2's ladder (`bare` → `observe` → `calculate`) can now be
played. No Harness version uses the new sets yet: that is a new Harness version, recorded when it is seeded.

**Why this shape:**

- **Tests at two seams only.** Every Tool result is asserted through `play_turn` with the fake Model and
  the real in-process MCP server, as the text stored on the tool call, which is by construction what the
  Model read. The standalone server is driven by the standard MCP client over stdio. No test touches
  `TurnTools` directly, so the text can be refactored freely as long as the Model sees the same thing.
- **Results are plain labelled text, decided with the owner** (research-design §6 update): cheaper in
  tokens than JSON, and nothing for the Model to copy wrongly into `submit_move`.
- **Tool sets compose.** `calculate_tool_set` calls `observe_tool_set`, which calls `bare_tool_set`, so a
  layer's Tools are written once and the order in which they are offered is fixed.
- **Lists are sorted.** python-chess generates moves in an internal order; sorting the SANs makes the text
  a function of the position only, which matters when the text is part of a versioned experiment setting.

**What was surprising:**

- **"Who attacks this square" is not one question.** `Board.attackers` is geometric: it lists a pinned
  knight as a defender (it is one, until it moves) and misses a pawn that can capture en passant (the
  pawn does not attack the square the victim stands on). The Tool now marks pins and adds en passant
  captures, the two cases the issue named as tricky. A Model reasoning from the raw geometric answer would
  have been misled in exactly the positions where tactics happen.
- **The en passant square is shown only when the capture is legal** (`has_legal_en_passant`), as in FEN
  output: after `1. e4 d5` there is no en passant square, though `ep_square` is set internally.
- **Repetitions have no direct python-chess API.** `is_repetition(n)` answers yes/no; the count is computed
  by popping a copy of the board and comparing EPDs, which compare what the repetition rule compares.
- **Writing files through Python on Windows produced CRLF** (`Path.write_text` translates newlines); Git
  warned, and they were normalised before commit. Minor, but worth knowing when scripting edits.

**Open questions:**

- Does `get_board` help a Model more than the FEN already in the Turn message? The ladder can answer it only
  if `observe` Games are played; the per-Tool call counts in the trace will show which Tools are used at all.
- `try_move` hands out exact opponent replies, which makes one-ply tactics checkable by hand. Whether that
  moves `calculate` closer to an engine than intended is an empirical question for the RQ2 results.


## 2026-12-07: The `text` Tool-call protocol (#24, from #14)

**What was built:** Agents can now play under the `text` protocol of ADR-0007. The Tools from the MCP
server's list are described after the system prompt, generation stops at `</tool_call>`, and a pure
domain parser (`domain/text_tool_calls.py`) reads the one block of each reply. Malformed blocks count
toward the Turn budget like native Malformed tool calls and are stored with their reason. Since Phi was
dropped, no Model in the lineup needs `text`; it exists for one Experiment only, the gpt-4.1-mini
`native` vs `text` calibration (RQ2). No Harness version is seeded for it yet.

**Why this shape:**

- **Tested at three agreed seams:** the parser as a pure function (13 tests: every malformation kind,
  trailing text, two blocks, no block, a block cut off at the token limit); `play_turn` with the fake
  Model and the real MCP server (what is sent, what goes back, the Forfeit); one HTTP API Game.
- **The block reuses the native path.** A parsed block becomes an ordinary `ToolCall` and goes through
  `run_tool_call`, so an argument the server refuses is Malformed in exactly the same way under both
  protocols, with the same wording. Only failures that native function calling cannot produce
  (unparseable JSON, a wrong block shape) have their own wording.
- **Parity over the ticket's wording.** The issue counted "no tool call" as a malformation. Under
  `native` a reply without a tool call is only a wasted model call plus the reminder. Counting it under
  `text` would have made the calibration Experiment measure a stricter rule along with the protocol.
  The owner chose parity, and ADR-0007 is amended. The same reasoning made a block cut off at the
  output-token limit a wasted call, not a Malformed one.
- **The format example is deliberately content-free** (`tool_name`, `argument_name`). An example such as
  `submit_move` with `Nf3` would have nudged every `text` Agent toward one opening move.

**What was surprising:**

- **The stop sequence removes the closing tag.** A Provider that honours `</tool_call>` returns the block
  without it, so the parser cannot require the tag. It cannot simply accept any unclosed block either, or a
  block cut off at the token limit would run. The finish reason (`stop` vs `length`) is what tells the two
  apart, so the parser takes a `stopped` flag.
- **The API test passed at once.** The HTTP layer, the persistence and the runner already carried the
  protocol (it has been a stored Harness field since #18). All the work was in the loop, which the
  `play_turn` tests had already driven. The API test is an integration check, not a driver.
- **Escapes in scripted edits again:** a `\n` written through a shell heredoc into Python ended up as a
  real newline inside string literals four times (once in this very entry). Small edits are safer through the editor than through
  heredoc scripts.

**Open questions:**

- Do reasoning deployments accept `stop`? Not needed for gpt-4.1-mini; check before any reasoning Model
  plays on `text`.
- The malformed-call gate (below 10% on 20 fixed positions) needs a runner of its own, and the calibration
  Experiment needs a seeded `text` Harness version. Neither is in this ticket.

## 2026-12-07: Opening suite, Game pairs and the Game queue (#26, from #14)

**Built:** Opening suite `v1` (the standard position plus eleven hand-picked main lines) and the
scheduling of Game pairs in the domain. `POST /api/experiments/{id}/game-pairs` queues *N* pairs for two
Agents, or a round-robin over an Experiment's Agents. `GET /api/queue` returns the running Game, the
number queued and the spend. A stored "Stop after current Game" request is honoured by the worker
before each claim. Each Game gets a seed when it is queued, and the app shell has a status line with
the stop/resume button. ADR-0026; migration `0011`.

**Why this shape:**

- **Tested at the seams the issue names, test-first and one slice at a time:** the scheduler as pure
  functions, the repository contract (both adapters: batch order, seed, status, stop flag), the
  `GameWorker` (stop after current, seed on every request), the HTTP API (the acceptance tests) and the
  status line component with a faked API.
- **Queue order needed its own column.** Four Games queued in one request share one queue time, and the
  claim broke ties by random UUID. That was harmless while Games were queued one per request; with
  batches it would have shuffled pairs. An identity column keeps the real queue time and makes
  insertion order explicit.
- **The stop request is stored, not held in memory.** The same reasoning as ADR-0024: the worker is
  meant to move into its own process (#35), and a flag in memory would not survive a restart.
  Cancelling the worker task was not an option, since the sweep would then abort the running Game,
  the opposite of "after current".
- **Seeds are cautious.** Only gpt-4.1-mini is documented to accept `seed` on the Foundry endpoint.
  Sending it to Llama untested risked a `request_rejected` abort of every Game it plays. The seed is
  still stored for every Game, so the record is complete. Whether it was *sent* shows in each raw request.
- **Polling only while busy.** The status line polls every 3 s while a Game runs or waits, and
  otherwise only when the window regains focus. Constant polling would keep the scale-to-zero API
  awake, the same reason the health check does not poll.

**What was surprising:**

- **The first ordering test hung, not failed.** Pair 2 starts from the Italian Game, where Fool's Mate is
  not legal, so the scripted Game never ended. The fix was a script that ends in any position: three
  Illegal move attempts forfeit White's Turn. The suite reaches into every API test that queues more
  than one pair.
- **The golden Game JSON caught the seed twice:** once as a new header field, and again inside every raw
  request, because the fake Model writes the request as it got it. Normalising it away would have hidden
  a real change in what is sent. The seed source became an app dependency instead, pinned to 7 in the
  API tests, and the fixture now shows exactly where the seed goes.

**Open questions:**

- Is suite `v1` actually balanced? Score each position with the Referee (Winning chances near 0)
  before the first comparison Experiment, and publish `v2` if any is lopsided.
- Which other lineup Models accept `seed`? Llama-3.3-70B-Instruct and gpt-oss-120b could be probed with
  the model-access check (a few cents). Until then their Games are recorded with a seed that was not sent.
- Spend in the status line is the global total. The Spending cap checks (per Experiment and global,
  research design §9) are not part of this ticket.

## 2026-12-07: Spending caps per Experiment and globally (#27, from #14)

**Built:** A check before every claim. The spend so far plus a conservative estimate of the next Game
must stay within the Experiment's Spending cap (stored with it, default $10) and the global cap
(setting, default $60). If not, the queue is held: nothing starts, `GET /api/queue` says why, and the
status line shows "Queue held: …". `POST /api/experiments/{id}/game-pairs/estimate` returns the
estimate for planned Game pairs before anything is queued. ADR-0027; migration `0012`.

**Why this shape:**

- **Seams agreed before any test:** the domain arithmetic (estimate and check, pure functions), the
  repository contract for the three new reads (next queued Game, spend per Experiment and overall,
  measured cost per Turn per Agent; both adapters), and the HTTP API for the acceptance criteria. Two
  more came from what the work turned up: the worker (a race, below) and the status line, since the
  issue asks for the reason to be *shown*.
- **Hold the whole queue rather than skip.** Skipping an over-cap Experiment's Games would let other
  Experiments' Games jump ahead and break the pair order ADR-0026 was written to keep.
- **The estimate errs high on purpose.** A cap is only a bound if the estimate is not optimistic. The
  worst-case Turn budget (15 calls) was too high to be usable. Without a fallback ("measured only"),
  every new Agent would need an override.
- **Unpriced Models are refused.** Their spend is recorded as unknown, so counting them as free would
  let real credit leak past the caps.

**What was surprising:**

- **A check-then-claim race, found by test order.** The API test for the Experiment cap passed alone
  and failed after `test_games_api.py`. The guard looked at an empty queue, found nothing to hold, and
  the claim a moment later took the Game queued in between, unchecked. It happens in production too.
  The fix: the worker claims only after a check that saw a Game. It is pinned by a worker test that
  queues a Game right after the guard looks. A timing-dependent bug, caught only because the suite
  runs in one process.
- **The golden Game had to opt out.** The byte-for-byte characterization plays an unpriced Model on
  purpose, and the new rule refuses exactly that Game. The test now turns the caps off through an
  explicit app dependency instead of weakening the rule.
- **The fallback estimate is about 280× the measured cost per Turn** ($0.046 assumed against $0.000162
  measured for gpt-4.1-mini). Safe, but a new Agent's first Game needs about $4.50 of headroom; after
  one Game, measured costs take over.
- Two acceptance tests (never cut off; the global cap blocks every Experiment) passed at once. The
  guard from the first slice already gave both behaviours. They stay as characterization of the
  acceptance criteria.

**Open questions:**

- Is 1.5× enough margin on a measured cost per Turn? Turns with Illegal move attempts cost 2–3× a clean
  one; an Agent measured on easy positions could be underestimated. Revisit after the first comparison
  Experiment.
- Caps can only be changed in the database. An endpoint (and a field when creating an Experiment) is a
  follow-up.
- With several workers (#35) another worker could claim the checked Game; the claim would then need the
  Game's id.

## 2026-12-07: Harness versions screen (#28, from #14)

**What was built:** the Harnesses screen and its API. The list shows every Harness version with its
Change note and the version it was made from. "New version from this" pre-fills a form and saves a new
version; the old one never changes, and there is no update or delete endpoint at all. The form needs a
Change note. Preview renders the exact system prompt and Turn message for a sample position. Two versions
can be compared side by side, and each can be exported as JSON.

**Why it was built this way:**

- **Seams agreed before any test:** the HTTP API against Postgres for the acceptance criteria, one pure
  domain function for the side-by-side line diff (the pairing of replaced blocks is the only real logic),
  and the page rendered through `<App>` with a stubbed `fetch`.
- **Lineage as a link plus a note, not a version number.** The researcher names each version (the form
  suggests `…-v3` after `…-v2`); the stored `based_on_id` and Change note carry the history. An automatic
  number would have meant splitting names into a family and a counter, a bigger schema change for no
  analytical gain.
- **Preview uses the real Tool server.** Under `text` the system prompt lists the Tools, so the only way
  to show *exactly* what a Model gets is to open the same MCP server a Game opens. That made preview the
  natural validator too: a version is saved only if it can be previewed. A typo in a placeholder used to
  surface only when a Game started (the Game runner's "Turn message cannot be rendered" path); now it is
  refused at the form.
- **Preview follows the draft's protocol** rather than rendering both at once. The researcher switches
  the protocol and previews again. One rendering at a time keeps the panel readable; the long `text`
  prompt would push the `native` one off screen.

**What was surprising:**

- **The product design's placeholders were never built.** §7 lists `{last_move}`, `{note}` and `{tools}`,
  but the code since Slice 1 uses `{opponent_last_move}`, appends the Note after the template, and never
  puts Tools in the Turn message. The design now describes what exists. Writing the preview test with
  literal expected text is what exposed it.
- The seeded versions had no recorded reason for existing. Their notes were reconstructed from the seed's
  docstring in the migration: lineage added after the fact is weaker evidence than a note written at the
  time, and `experiments.md` says so.

**Open questions:**

- Creating an Agent from a new version (Model × Harness version) is not part of this screen yet; a version
  can be made but not played until an Agent and Experiment use it.
  **Answered (2026-12-07):** already in scope of #30, which picks Model × Harness version pairs when an
  Experiment is created. Clarified there: the Agent for a pair is reused or created, one per pair
  (product design §7, follow-up decisions).
- The Tool set list in the form is a copy of the backend's names. A `GET` of the Tool sets would remove
  the duplication if the sets keep growing.
  **Answered (2026-12-07):** no open issue covered it; #143 serves the Tool sets from the API and deletes
  the copy.

## 2026-12-08: Full standards audit against CODING_STANDARDS.md

**What was done:** a read-only audit of the whole codebase against `CODING_STANDARDS.md`. The report is
`docs/reviews/2026-12-standards-audit.md`. It used the two-axis `code-review` skill (Standards and Spec),
with the empty tree as the fixed point, so every file counted as changed. Four parallel reviewers covered
the Standards axis (backend domain and application, backend adapters, frontend, tests). A fifth, kept
separate, checked the code against `CONTEXT.md` and all 27 ADRs. Ruff, ruff format, mypy, eslint and tsc
were all green. Result: 33 MUST, 28 SHOULD and 5 PREFER Standards findings, plus 17 smells. The
conformance axis found 1 MUST, 4 SHOULD and 2 PREFER. No code was changed; remediation is proposed as
grouped issues.

**Why it was done this way:**

- **The Scope rule was overridden on purpose.** The standards file says to review only changed code,
  which is right for a PR and makes a whole-repo baseline impossible. Every other rule kept its meaning,
  including "consistency with the file wins". That rule turned three repo-wide patterns into *noted*
  items rather than violations: dataclasses without `slots=True`, Python imports from modules rather than
  package entry points, and `app.state` in place of `Depends`. Each now needs a decision (change the
  standard or refactor) rather than a one-line fix.
- **[tool] rules were skipped only where CI really enforces them.** Reading the configs, not the rule
  tags, showed four gaps:
  - `exactOptionalPropertyTypes` is missing.
  - `no-floating-promises` needs type-aware linting, which is not on.
  - jsx-a11y is not installed.
  - There is no frontend formatter, and the backend tests are not type-checked.

  Turning the missing tsconfig flag on breaks exactly one line, so the gap is cheap to close.
- **Structural findings were reported once.** For example, the folder-by-type frontend is one ARCH-2
  finding with a target layout, not dozens. That keeps the counts meaningful.

**What was surprising:**

- **The most important finding was a behaviour bug, not a style issue.** The Game ends with
  `board.outcome(claim_draw=True)`, but the status line the Observe and Calculate Tools give the Agent
  uses `board.outcome()` with no claim. So on threefold repetition or the fifty-move rule, `try_move` and
  `get_game_state` say the game goes on when the Game would end as a draw. It surfaced as a GEN-5
  "duplicated rule" finding: three copies of "is the Game over", one of which had drifted. A rule about
  duplication found a correctness bug. This matters for the thesis: any Game that reached such a
  position gave the Agent wrong information about the rules it played under, and draws by repetition
  should be checked against it.
- **The architecture held up better than the edges.** The hexagonal dependency rule has no violation,
  and almost every ADR is implemented as written. The MUST findings cluster at trust boundaries and in
  frontend hygiene:
  - async handlers calling sync repositories
  - an inconsistent error shape
  - hand-typed API responses cast with `as`
  - missing error states

  The core domain code, which got the most deliberate design (ADRs, glossary, TDD), is the cleanest
  part.
- **The glossary drifted in both directions.**
  - Code drifted from words the glossary forbids: "Score" for Evaluation runs from the domain through
    the API JSON to the UI, and `Toolbox` names the Tools port.
  - The glossary drifted from the code: "Tool call outcome" says four variants, while the code has five.

  ARCH-7 only works if someone reads both sides. An audit is the only point where that happened.
- **Tests proving a negative used the wall clock.** Two API tests show that the queue claims nothing by
  sleeping 0.2 s. On a slow runner they pass without testing anything. Everywhere else the suite uses
  injected clocks and fakes, so the exceptions stand out.

**Open questions:**

- **ARCH-1 for Python:** should it mean "import from the package's `__init__`" or "import from a
  module"? And should `slots=True` stay a MUST? Both are repo-wide, so the cheaper fix may be the
  standard rather than the code.
- **ADR-0015 (anyio only)** has quietly not held at the edges: the lifespan task and python-chess's
  asyncio engine API. Amend the ADR to allow asyncio at the hosting edge, or enforce it?
- **The draw-status bug:** were any existing Experiment Games affected? Check the stored Games for
  threefold or fifty-move positions reached while an Agent called `try_move` or `get_game_state`.

## 2026-12-08: The repository goes public (#177)

**What:** `mikoyan3/KingsTurn` changed from private to public after GitHub warned that 90% of the
monthly Actions minutes (1,800 of 2,000) were used, with 25 days left in the cycle. ADR-0028 and
research design §13 record the decision.

**Why:** Public repositories get unlimited minutes on standard runners, so nothing in CI/CD has to
change. The alternative, trimming the workflows to fit 2,000 minutes, would have cost coverage.

**What was surprising:**

- **The cost came from bookkeeping, not from testing.** The issue-graph workflow (#70) runs every 30
  minutes and takes seconds, but GitHub bills each job as a full minute: about 1,440 minutes a month,
  roughly 70% of the quota. A single burst of issue edits also started about 20 runs that cancelled
  each other.
- **Minimum billing per job changes the design.** On a metered plan, six small CI jobs cost more than
  one big one. That trade-off disappears on a public repository.

**Checks before switching:** the full git history was scanned for keys, tokens, private keys and
`.env` files. Only the documented placeholders (`kingsturn-dev-only`, `kingsturn-ci-only`) and a fake
test value were found.

**Open questions:**

- Are the GHCR image packages still private? They keep their own visibility, but the CLI token lacked
  `read:packages`, so this was not checked. Check under GitHub → Packages.
- Should the issue-graph schedule become less frequent anyway, to be a good citizen on free runners?

## 2026-12-09: Models screen (#29, from #14)

**What was built:** the Models screen and `GET /api/models`. The screen lists every Model of the
Lineup: its deployment, family, Tier, reasoning mode, Tool-call protocols, the model-access check
result with the date of the run, and its current Price table entry. While the Price table is
unverified, the price says so in words.

**Why it was built this way:**

- **Seams agreed before any test:** the HTTP API (the real Lineup with literal expected values, plus
  a Model with no price or check result, and a verified table with its own reasoning price), and the
  page rendered through `<App>` against MSW, as the acceptance criterion asks.
- **The Lineup became a domain constant** (research design §16). Before this, it was spread over
  three places: a list in the check script, the Price table, and the check results in
  `experiments.md`. Now the check script and the API read one list. The check results are copied
  into code with their date because the check spends tokens and runs by hand.
- **The Tier is derived, not stored.** The glossary defines Tier 1 as non-reasoning and Tier 2 as
  reasoning. Storing both the reasoning mode and the Tier would let them disagree.
- **The first TanStack data table.** The first draft was a plain HTML table: three rows with nothing
  to filter. The owner asked for TanStack Table, as ADR-0014 and the UI conventions say, so the
  Models screen now brings it in for the leaderboards to reuse. The column definitions are in their
  own file, and the Tier column sorts. The package is TanStack Table **v9**, whose features are
  opt-in (`tableFeatures({ rowSortingFeature, … })`) and whose column helper takes the features
  type first. Most examples online are still v8 (`getCoreRowModel`, `sortingFn`).

**What was surprising:**

- The two backend tests for a missing price and a verified table passed on their first run, because
  the endpoint written for the first test already handled them. They stay as tests of the
  `null`/verified branches that the real Lineup does not exercise. They were not red-first slices.

**Open questions:**

- The check script still prints a Markdown table for `experiments.md`. Should it also print the
  `LINEUP` entries to paste into `domain/lineup.py`? That is worth doing the next time the check runs.

## 2026-12-09: Experiments screens (#30, from #14)

**What was built:** Experiments became the app's working space. The home screen lists every
Experiment with its Agents, Game count, spend against its Spending cap and Experiment status. "New
Experiment" names an Experiment, picks its Agents as Model × Harness version pairs, its Opening suite
and its Spending cap, and shows the pre-start estimate of a round-robin. The detail screen has the
tabs Agents, Games (the Games list linking to the Game viewer, and a form that queues N Game pairs
between two Agents or as a round-robin, with its estimate), Results and Cost (both "to come"). New
API: `POST /api/experiments`, `POST /api/experiments/estimate`, `GET /api/experiments/{id}`,
`GET /api/experiments/{id}/games`; `GET /api/experiments` gained `games`, `spend_usd` and `status`.

**Why it was built this way:**

- **Seams agreed with the owner before any test:** the HTTP API on Postgres for the backend, the
  screens rendered through `<App>` against MSW for the frontend. The owner chose the Experiment
  status vocabulary (`new`/`active`/`idle`) and a pre-start estimate before creation (research
  design §17).
- **Agents are made at creation** (from the clarification on the issue, carried over from #28): a
  pair reuses its Agent or creates one, which closes #28's open gap ("a version can be made but not
  played until an Agent and Experiment use it").
- **The pre-start estimate is tested against the queue's estimate,** not against numbers worked out
  by hand: the same body estimated before creating and after creating must give the same response.
  That test found a real difference on its first run: the estimate echoed the cap as sent (`5`)
  while the stored cap reads `5.00`. The API now rounds the cap to cents before using it.
- **The Models table became shared.** The Experiments, Agents and Games lists are the second user of
  the TanStack data table, so `ModelLineupTable` moved to `shared/components/DataTable.tsx` (ARCH-6).
  Making it generic over TanStack's feature set did not type-check under
  `exactOptionalPropertyTypes`; fixing one feature set for every table (`dataTableFeatures`, sorting)
  and making the table generic over its rows only did.

**What was surprising:**

- The golden `GET /api/experiments` fixture from #106 had to change for the first time. The change
  is additive only (every earlier field kept its value), checked field by field before it was
  regenerated.
- The refusal cases of `POST /api/experiments` (taken name, unknown suite, Model outside the Lineup,
  unknown Harness version, a pair twice) passed on their first run: the code written for the first
  slice already handled them. They stay as tests of those branches, not red-first slices.
- Vite in the dev container did not see the new files on the Windows bind mount until the container
  restarted.
- The review (`/code-review high`) found one real bug: a Harness version may have a 200-character
  name, and the Agent name built from it overflowed the 200-character column, a 500. Such a pair is
  now refused as `invalid_experiment` (red test first). It also led to polling an `active`
  Experiment and its Games every 3 s, disabling the queue form for an Experiment of one Agent, and
  naming what is still missing under a disabled "Create Experiment".

**Open questions:**

- The Agents of an Experiment are listed by id, so their order is arbitrary. A position column on
  `experiment_agents` would keep the order they were picked in; worth it once the leaderboard shows
  them.
- An Experiment cannot be edited or deleted. Should a `new` Experiment (no Games) be editable?
- The estimate forms ask the API on every keystroke of the cap or the number of pairs. Harmless at
  one researcher, but a short debounce would spare the scale-to-zero API.

## 2026-12-09: Leaderboard and Bradley–Terry Ratings (#31, from #14)

**What was built:** The Results tab of an Experiment. `GET /api/experiments/{id}/results` computes,
from the Experiment's finished Games, a leaderboard and the head-to-head cells:
- each Agent's W/D/L, score and Forfeits;
- its Bradley–Terry Rating with a 95% interval, provisional below 10 Games;
- Accuracy and average centipawn loss;
- Blunders per 100 Moves, Illegal attempts and Malformed calls per 100 Turns;
- tool calls per Turn, cost per Move and latency per Turn.

The tab shows the sortable leaderboard, the head-to-head matrix and a 100% stacked bar of move
classes per Agent (product design §5, views 1–3).

**Why it was built this way:**

- **Seams from the spec (#14):** seam 2 for the Ratings (pure domain, worked examples), seam 1 for
  the leaderboard (three Games played by the worker with the fake Model and the scripted fake
  Referee on Postgres, every value worked by hand), seam 4 for the tab (through `<App>` and MSW).
- **The owner picked three methodology choices** before any code (research design §12 update,
  §18): a virtual draw per Agent as the prior that keeps an all-loss Agent finite; the oldest
  Evaluation set of each Game for move quality, so an Experiment is judged under one Referee
  setting; and Game pairs for the bootstrap matched by seats, without a stored pair id.
- **The API scenario is asymmetric on purpose.** In g3 the second Agent forfeits after its opponent
  plays one move. The two Agents' quality metrics then differ, so a bug that credits a Move to the
  wrong colour would fail the test. In the plain Fool's-mate pair both Agents play the same four
  moves, and such a bug would pass.
- **Ratings are computed on request**, not stored: they cannot go stale, and the bootstrap's fixed
  seed makes the same Games give the same interval every time.
- **The move-class colours are a diverging scale** (teal for good play, gray Good, red for bad),
  because the classes are ordered and have a polarity. A categorical palette would hide the order.
  Each arm was checked with the dataviz skill's validator in both themes. The warm pole is red,
  not orange, to stay clear of the dark theme's orange accent.

**What was surprising:**

- **The first prior was wrong, and a test caught it.** I first tied the virtual opponent to the
  moving average Agent (strengths kept at a geometric mean of 1). The two-Agent tests passed by
  symmetry. A three-Agent test checks the fit's defining property: every Agent's expected score
  equals its actual score. It failed (3.9935 against 4), because that iteration has no likelihood
  behind it. The prior is now a draw with a fixed reference, the fit is the exact maximum, and the
  Ratings are shifted to a mean of 1500 afterwards.
- **MM and Newman's iteration were too slow.** The virtual draws are the only thing that pins the
  overall scale, and both methods crawl along that direction: 638 steps for one fit, 14 s for the
  test file. Newton's method on the small dense system takes a few steps. The whole test file now
  runs in about 1 s, and the slowest realistic Experiment (16 Agents, 960 Games, 1,000 resamples) in
  about 3.5 s.
- **`dict(session.execute(...))` fails.** A SQLAlchemy `Result` has a `keys()` method, so `dict()`
  reads it as a mapping and subscripts it. A comprehension works; Ruff's C416 suggests the broken
  form, so it carries a `noqa` with the reason.
- **The move-class symbols moved to `shared/`.** The games feature already imports the experiments
  feature, so the Results tab could not import them from games without a cycle.
- **The dev container's Vite again missed edits** on the Windows bind mount. Restarting the `web`
  container picked them up.
- **The review (`/code-review high`) found three real problems:**
  - **Polling was expensive.** Every 3 s poll reran the 1,000-resample bootstrap. The fit is now
    cached for unchanged Games, and the tab polls every 10 s.
  - **Results could go stale.** Polling stopped when the Experiment turned `idle`, but the last
    Game's Evaluation set arrives just after that. The API now reports
    `games_awaiting_evaluation`, and the tab keeps polling while it is above 0.
  - **The Newton fit could stop early.** It tested convergence on the halved step instead of the
    Newton step.

  It also found:
  - lower-is-better columns sorting worst-first;
  - a W–D–L column that sorted exactly like Score;
  - a KeyError (500) for a Game whose Agent is not listed for its Experiment.

  All six are fixed. The polling and sorting fixes are red-first.

**Open questions:**

- **The intervals are wide at thesis scale.** With 3 Games, L's interval is 1500–1676. How many Game
  pairs per pairing make the Ratings worth citing? The 10-Game provisional mark is a floor, not a
  target.
- **No chart has an SVG export yet.** Neither this one nor the Game viewer's, though the UI skill
  asks for one.
- **The Agents' order in the matrix is the leaderboard's (by Rating).** If the order changes as
  Games finish, is a fixed order (as picked) better for reading the matrix over time?

## 2026-12-09: Remaining Results views and chart export (#32, from #14)

**What was built:** Product design §5, views 4–8, and chart export. Each leaderboard row of
`GET /api/experiments/{id}/results` now carries the Agent's Turns, Accuracy by Game phase, tool calls
per Turn by Tool, its five most common Tool sequences, and its Turns and Illegal move attempts per
move number. The Results tab shows them as:
- a bar chart of Accuracy by phase;
- a tinted Agent × Tool table;
- a table of Tool sequences;
- a quality-vs-cost scatter (log cost axis);
- a line chart of Illegal attempts per 100 Turns in bands of 10 moves.

Every chart sits in a `ChartFigure`: title, export buttons, legend, and a "Show the data" table.
It downloads as SVG or PNG, always in the light theme.

**Why it was built this way:**

- **Seams from the ticket:** an API test per aggregate on Postgres with the fake Model and fake
  Referee, a pure domain test for the phase boundaries, component tests through `<App>` and MSW, and
  a unit test of the exporter.
- **One response, not a new endpoint.** The views describe the same Agents over the same Games, so
  they ride on the leaderboard row. One request and one poll keep every view in step.
- **The aggregates stay grouped in SQL** (per Agent and Tool, per Agent and sequence via an ordered
  `array_agg`, per Agent and move number via `split_part` of the FEN). Only the phase needs Python,
  because it reads the position. So that query returns one row per judged Move.
- **The export resolves colours from the stylesheet, not the page.** Recharts draws
  `var(--color-x)`, which a standalone file cannot resolve. Reading `getComputedStyle` would give
  the reader's theme. The exporter reads the light `:root` block of `index.css?raw` instead, so the
  figure is the same whoever exports it. It is also testable in jsdom, which has no var()
  resolution.
- **Every chart has a data table.** The dataviz skill asks for a table view, and the validator's
  contrast warning for the light series colours makes it required. The tests read the numbers from
  those tables rather than from SVG geometry.

**What was surprising:**

- **The old chart tokens failed the colour-blind check** (teal next to magenta, ΔE 2.5 for
  deuteranopia). No earlier chart showed two series side by side, so nobody had checked. The new
  order (aqua, violet, yellow, magenta) skips the reference palette's blue and orange, which are
  KingsTurn's accents.
- **Vitest blanks every CSS import, `?raw` included,** unless `test.css.include` matches it. It now
  includes `.css?raw` only.
- **A Tool the Harness lacks still shows in tool use.** The bare Harness has only `submit_move`, so
  the API test's `get_board` call is Malformed. Counting it by name was deliberate (research design
  §19), and the test exercises exactly that case.
- **The dev container's Vite missed the edits again** (Windows bind mount). For the browser check I
  ran a host Vite and served fixture numbers through a patched `fetch`: the dev database has no
  finished Games, and real ones cost money. With the page in dark mode, the downloaded SVG had only
  light-theme colours, and the PNG rendered.
- **The first scatter clipped a label and showed one tick** on the log axis. The axis now pads a
  factor of 2 each side, with 1-2-5 ticks per decade, and the labels sit above the dots.

**Open questions:**

- ~~Are the phase and band definitions right?~~ **Settled the same day:** the owner confirmed all
  three as built, after weighing an opening to move 15, Lichess's full divider, thirds of a Game,
  finer bands, plies since the start, and narrower tool counting (research design §19). Open still:
  once real Games are in, does the endgame bucket hold enough judged Moves per Agent to compare?
- **The PNG falls back to the system sans-serif.** An SVG drawn as an image cannot load the Geist web
  font. For thesis figures, SVG is the better download; should the PNG embed the font?
- **The Game viewer's winning-chances graph has no export yet.** `chartExport.ts` lives in the
  experiments feature until a second feature needs it (ARCH-6).

## 2026-12-09: Spending screen and Experiment Cost tab (#33, from #14)

**What was built:** The two screens that say where the credit went. `GET /api/spending` serves the
global spend against the global Spending cap, broken down by Experiment (each against its own cap)
and by Model, with the current Price table version and the versions stored costs used.
`GET /api/experiments/{id}/cost` serves an Experiment's spend against its cap, per Agent and per
Game, with Turns, Moves and cost per Move. The Spending screen (a feature of its own,
`features/spending/`) and the Experiment's Cost tab render them as two summary lines and four data
tables.

**Why it was built this way:**

- **The ticket was labelled frontend, but no endpoint existed.** The queue status had a single
  total, and the Experiments list a per-Experiment total. A breakdown by Model, Agent and Game needed
  new SQL, so the slice went full-stack: a `SpendBreakdownRepository` port, implemented by the same
  `SqlSpendRepository` that the caps read, so both read the same sums.
- **Seams:** an API test per breakdown on Postgres, with the worker playing Fool's mate with the fake
  Model in both seeded Experiments (every expected value worked by hand from Price table v1); a pure
  domain test for cost per Move; component tests through `<App>` and MSW with money formatting.
  "Totals match the API's recorded costs" is pinned in both places. The API tests check that
  each breakdown adds up to the queue status's spend and to the Game read model's `cost_usd`. The
  frontend fixtures are consistent with `baseline.spend_usd`.
- **The Experiment rows reuse `list_experiments`,** which already carried each Experiment's spend
  and cap since #30. Only the Model, Agent and Game sums are new queries.
- **Per-Turn sums first, then per Agent or Game,** so a Turn with several model calls still counts
  as one Turn. A plain join of Turns and model calls would have counted it once per call.
- **Every Game counts, Aborted ones too** (research design §20), unlike the leaderboard. So the
  Cost tab's cost per Move can differ from the leaderboard's. That difference is written down in
  `experiments.md` for whoever cites a cost.

**What was surprising:**

- **The SQL for the by-Model, by-Agent and by-Game sums went in with the port,** ahead of the API
  tests that drive it. Those tests then passed on their first run, so their slices had no red run.
  After review, a deliberate fault was put into the SQL for each one, one at a time (Models sorted
  least spent first, Moves counted as Forfeits, Turns of every Experiment counted), and the tests
  were run against it. The third fault **passed** the by-Game test: counting both Experiments'
  Turns doubled the spend and the Moves alike, so the cost per Move it checked did not change. The
  test now also checks that the Game rows add up to the Experiment's spend, and it fails under that
  fault. A test that has never failed can hide a gap like this.
- **The tiny fake-Model costs format badly.** $0.0003 per Game shows as `$0.0003`, and a
  per-Move cost of $0.000072 as `$0.0001`. The frontend fixtures use realistic amounts (about $0.42
  per Game) so the formatting tests read like the real screens.
- **The review caught a stale final reading.** The Cost tab polls while the Experiment is
  `active`. The poll that ran alongside the switch to `idle` could miss the last Game's final Turns,
  and nothing read again afterwards. `live` is now part of the query key, so the switch itself
  triggers one more read. The first test of this was flaky: the poll and the re-read start in the
  same tick. The test now refetches only the Experiment. The review also caught that `Decimal`
  arithmetic gives exponent strings ("0E-10") and 28-digit quotients. Cost per Move is now quantized
  to the stored cost's scale (`COST_PRECISION`).
- **One transaction would not have made the Cost tab consistent.** The Agent and Game tallies came
  from two statements, so they could see different Turns while a Game was being played. Wrapping
  them in one session does not help: under PostgreSQL's default READ COMMITTED isolation, each
  statement takes its own snapshot. The fix is one statement grouped by Game and Agent, folded both
  ways in the application (`test_spending_report.py`), so the rows add up by construction.

**Open questions:**

- ~~Should the screens poll?~~ **Settled the same day:** the owner kept the Spending screen
  re-reading on window focus only. The queue status line already shows the running total. The
  owner also confirmed the rest of research design §20 as built: Aborted Games count, and cost per
  Move is unknown when a call had no price.
- **A spend-over-time chart** (cumulative spend by day against the cap) would show the burn rate.
  It is not in product design §2, so it was left out.

## 2026-12-09: Export bundle, PGN download and the analysis folder (#34, from #14)

**What was built:** An Experiment leaves the app as one zip, and a Game as one PGN file.
`GET /api/experiments/{id}/export` serves `experiment.json`, `games.pgn`, `moves.csv`, `turns.csv`,
`tool_calls.csv` and `model_calls.jsonl`; `GET /api/games/{id}/pgn` serves the annotated PGN. Both have a
download link on their screen. `analysis/` is a small uv project of its own, with a first notebook that
redraws the move-class distribution from a bundle. The format is documented in `experiments.md`, the
choices in research design §21.

**Why this way:**

- **Built from the Game read model (ADR-0021), with no new port or query.** The read model was designed
  for this consumer, and it was enough: costs, totals and flags come out as the API serves them.
- **One Game in memory at a time.** Each model call stores its whole conversation, so the raw calls of a
  large Experiment could exceed the API container's memory. A zip is written one file at a time, so
  `model_calls.jsonl` (by far the largest) is compressed straight into it while the small files wait in a
  temporary folder. The zip is finished on disk before the first byte is sent: a failure half way is then
  an error message, not a broken file that looks like a good one.
- **The notebooks do not import the backend.** They know only the documented format, as another
  researcher would. The price is that a renamed column would go unnoticed, so a backend test compares the
  committed sample bundle's columns with a fresh export.

**Surprises / problems:**

- **The viewer and the results use different Evaluation sets by default** (newest and oldest). The PGN
  follows the results. It now says in its `Annotator` header who judged it.
- **PGN writes Evaluations from White's view,** KingsTurn stores them from the side to move's. The test
  expects literal comments worked by hand, with both a White and a Black Move, so a wrong sign fails.
- **python-chess writes a double quote in a header unescaped,** which ends the value early in other
  parsers. Harness version names may contain one, so it is replaced by a single quote.
- **Matplotlib's SVG differs on every run** (random ids and a date). With a fixed salt and no date the
  same bundle gives the same file, so a changed figure in a diff means changed data.

**AI-assisted development notes:** Built with `/implement` and `/tdd`. The seams came from the ticket's
acceptance criteria: the API, a PGN parser, and the notebook run. The bundle's tests were written as one
batch against the documented columns before the code, not one at a time.

**Open questions:**

- Research design §21 waits for the owner's confirmation.
- The raw text of failed attempts (Infrastructure events) is not in the bundle, only their kinds. If the
  thesis discusses Provider reliability, they need a file of their own and format version 2.
- The zip is complete before its first byte is sent. On the small API container (0.25 vCPU) a very large
  Experiment could take longer than the ingress allows a request. Measure it on the first full-size
  Experiment; if it comes close, send the zip while it is built.
- Should the figures used in the thesis be committed? `analysis/figures/` is git-ignored for now.

## 2026-12-09: A line break in a Harness version name corrupted the PGN (#190)

**What was built:** Harness version names are one line of text: the API and the form refuse line breaks
and other control characters. Both PGN writers (the stored PGN and the annotated one) now build their
headers in one place, `pgn_record` in `domain/chess_rules.py`, which writes every value on one line and
without double quotes.

**Why this way:** Refusing the name fixes the cause. Cleaning the header as well covers a name stored
before the rule, since a stored Harness version never changes (ADR-0006). Stored PGNs are not
rewritten: no seeded version has such a name, and the PGN download and the Export bundle are built
fresh from the Game.

**Surprises / problems:**

- **The first diagnosis was wrong.** Reading python-chess's source in the review of #34 suggested that it
  raises on a line break, so the Game could never close. The test written to reproduce that showed the
  Game closing normally. python-chess makes that check only for headers outside the standard seven, so
  the White and Black headers were written broken, without an error, and read back as `?`.
- **Escapes in shell edits, again.** `sed` turned the escapes of the new pattern into real control
  characters, the trap `docs/agents/shell-and-tools.md` describes. The text hygiene check caught it.

**AI-assisted development notes:** Found by the code review of #34. The wrong diagnosis is a reason to
reproduce a review finding before filing it.

## 2026-12-13: Grilling the app against "Final mix" (follow-up of #207)

**What was built:** no code. The value-by-value review of the merged redesign against the chosen prototype
(`docs/reviews/2026-12-13-final-mix-diff.md`) was grilled against the docs, one question at a time. The decisions
are research design §33.1–§33.21; spec #207 got a section "Follow-up: match Final mix" (stories 81–139), split into
tickets #251–#264.

**Why this way:** the first build followed #207's rule that the docs win over the prototype, and the app ended up
not looking like the design the owner chose. The new rule gives the prototype the look and keeps behaviour with the
docs; each place where the prototype leaves out a user story was decided on its own.

**Surprises / problems:**

- **Sizes were the exception nobody wrote down.** Side by side, the owner preferred the app's smaller text and
  controls to the prototype's 16px base, so "Final mix wins" now excludes sizes (§33.4).
- **An old reason did not hold.** Product design §11.4 rejected solid scoreboard colours for failing contrast, but it
  had measured the Model line colours; the prototype's own fills pass AA (§33.5).
- **The prototype quietly broke accessibility rules** in three places (count-up, colour-only move classes, a
  colour-only illegal try) and the bundle rule once (board thumbnails); each was kept in effect (§33.16, §33.17).
- **A new ability came out of the grilling:** AI setups from zero (§33.20). Storage already allowed a version
  without a source; only the API and the form required one.

**Open questions:** Llama's orange still equals the main buttons' orange; the final check (#264) judges it.

**AI-assisted development notes:** reading the prototype's script, not only its screenshots, showed that its theme
button was a placeholder, which settled Q1 at once.
