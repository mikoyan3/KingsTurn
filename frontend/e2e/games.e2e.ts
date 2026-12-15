// The functions given to `page.evaluate` run in the browser, so they use the DOM's types.
/// <reference lib="dom" />
import { expect, test, type Locator, type Page } from '@playwright/test'

// Every Game here is Fool's mate from the standard starting position, as the fake Model plays it
// (backend/tests/e2e_app.py): 1. f3 (after the illegal e2e5) e5 2. g4 Qh4#.

/** Queues one Game pair in a seeded Experiment, the way the researcher does. */
async function queueGamePair(page: Page, experiment: string): Promise<void> {
  await page.goto('/experiments')
  await page.getByRole('link', { name: experiment }).click()
  // In the title row (#257).
  await page.getByRole('link', { name: 'Play more games' }).click()
  await page.getByRole('button', { name: 'Queue Game pairs' }).click()
  await expect(page.getByText('Queued 2 Games.')).toBeVisible()
}

/**
 * Starts recording, on every animation frame, how many pieces are sliding on the Game board
 * (react-chessboard slides a piece with an inline `translate(…)`) and how many of the board's own
 * animations (arrow, pulse, ghost) are running. {@link motionSeen} reads the highest counts.
 */
interface BoardMotion {
  sliding: number
  boardAnimations: number
}

declare global {
  interface Window {
    /** Set by {@link recordBoardMotion} in the page under test. */
    boardMotion?: BoardMotion
  }
}

/**
 * The box of `region` once the screen's entrance (#263) has run: while the blocks and panels rise in
 * they are a few pixels lower than where they stay. A finished CSS animation leaves
 * `document.getAnimations()`, so none named `rise-in` is left then.
 */
async function settledBox(page: Page, region: Locator) {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (animation) =>
          !(animation instanceof CSSAnimation) || !animation.animationName.startsWith('rise-in'),
      ),
  )
  return region.boundingBox()
}

async function recordBoardMotion(page: Page): Promise<void> {
  await page.evaluate(() => {
    const seen: BoardMotion = { sliding: 0, boardAnimations: 0 }
    window.boardMotion = seen
    const sample = () => {
      const sliding = [...document.querySelectorAll<HTMLElement>('[data-piece]')].filter((piece) =>
        piece.style.transform.includes('translate('),
      ).length
      const boardAnimations = document
        .getAnimations()
        .filter(
          (animation) =>
            animation instanceof CSSAnimation && animation.animationName.startsWith('board-'),
        ).length
      seen.sliding = Math.max(seen.sliding, sliding)
      seen.boardAnimations = Math.max(seen.boardAnimations, boardAnimations)
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
}

async function motionSeen(page: Page): Promise<BoardMotion | undefined> {
  return page.evaluate(() => window.boardMotion)
}

test('a queued Game is watched live until its verdict, one Move at a time', async ({ page }) => {
  await queueGamePair(page, 'Slice 1: native-bare-v1 smoke test')

  // The pair's second Game waits for the first, so the viewer is open before it starts.
  await page.getByRole('link', { name: 'Game 2', exact: true }).click()
  await expect(page.getByText('Waiting for the game to start…')).toBeVisible()
  await recordBoardMotion(page)
  await expect(page.getByText(/^Move \d+, thinking/)).toBeVisible()

  const scoreboard = page.getByRole('region', { name: 'Scoreboard' })
  await expect(scoreboard).toContainText('Black won 0-1 · Checkmate')
  // The fake Model plays faster than the viewer polls, so Moves arrive together; the viewer still
  // plays them one by one to the end.
  const board = page.getByRole('figure', { name: 'Board' })
  await expect(board).toContainText('Last move: d8 to h4.')
  await expect(page.getByText(/^Move \d+, thinking/)).toBeHidden()

  // Fool's mate has no castling, so never more than one piece slides at once.
  expect((await motionSeen(page))?.sliding).toBe(1)

  // The verdict takes the strip's place without a reload: 2. g4 allowed mate, so White lost it there.
  const verdict = page.getByRole('region', { name: 'Referee’s verdict' })
  await expect(verdict.getByRole('heading', { name: /played better$/ })).toBeVisible()
  await verdict.getByRole('button', { name: /^Turning point: .* plays g4 on move 2$/ }).click()
  await expect(board).toContainText('Last move: g2 to g4.')
  await page.getByRole('button', { name: 'Show every turn' }).click()
  await expect(page.getByRole('list', { name: 'Turns' }).getByRole('button')).toHaveCount(4)
})

test('Home shows the running Game live, then its result', async ({ page }) => {
  await queueGamePair(page, 'Slice 1: native-bare-v1 smoke test')
  await page.getByRole('link', { name: 'KingsTurn' }).click()

  const game = page.getByRole('region', { name: 'Current game' })
  await expect(game.getByText('Live now', { exact: true })).toBeVisible()
  await recordBoardMotion(page)
  await expect(game.getByRole('heading', { level: 1, name: /is thinking$/ })).toBeVisible()
  // Once both Games of the pair are over, the last one stays with its result.
  await expect(game.getByText(/^Latest result/)).toBeVisible({ timeout: 90_000 })
  await expect(game.getByRole('heading', { level: 1, name: /won by checkmate$/ })).toBeVisible()
  await expect(game.getByRole('figure', { name: 'Board' })).toContainText('Last move: d8 to h4.')
  expect((await motionSeen(page))?.sliding).toBe(1)
  // The finished Games reached the Experiment's tile without a reload.
  const experiments = page.getByRole('region', { name: 'Your experiments' })
  await expect(experiments.getByText(/[1-9]\d*( of \d+)? games? played/).first()).toBeVisible()
})

test('with reduced motion, Moves appear in order without sliding or pulsing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await queueGamePair(page, 'Slice 1: native-bare-v1 smoke test')
  await page.getByRole('link', { name: 'Game 1', exact: true }).click()
  const board = page.getByRole('figure', { name: 'Board' })
  // Finished and shown to its end, so Play replays it from the start.
  await expect(page.getByRole('region', { name: 'Scoreboard' })).toContainText('Checkmate')
  await expect(board).toContainText('Last move: d8 to h4.')
  await recordBoardMotion(page)

  await page.getByRole('button', { name: 'Play', exact: true }).click()

  await expect(board).toContainText('Last move: f2 to f3.')
  await expect(board).toContainText('Last move: e7 to e5.')
  await expect(board).toContainText('Last move: g2 to g4.')
  await expect(board).toContainText('Last move: d8 to h4.')
  expect(await motionSeen(page)).toEqual({ sliding: 0, boardAnimations: 0 })
})

test('a finished Game is replayed with its trace and the Referee’s judgement', async ({ page }) => {
  await queueGamePair(page, 'Slice 1: native-bare-v2 baseline')
  await page.getByRole('link', { name: 'Game 1', exact: true }).click()
  await page.getByRole('button', { name: 'Moves and details' }).click()
  const moves = page.getByRole('list', { name: 'Moves' })
  // 2. g4 allows mate in one: a Blunder whatever the Engine's depth.
  await expect(moves.getByRole('button', { name: /g4.*Blunder/ })).toBeVisible()
  await expect(page.getByRole('figure', { name: /^The story of the game/ })).toBeVisible()

  // The viewer shows the last move; three steps back is the first.
  const board = page.getByRole('figure', { name: 'Board' })
  await expect(board).toContainText('Last move: d8 to h4.')
  for (let step = 0; step < 3; step++) await page.keyboard.press('ArrowLeft')
  await expect(board).toContainText('Last move: f2 to f3.')
  await expect(board).toContainText('Illegal move attempts: e2 to e5.')

  // The Turn in plain words first; the raw trace behind "Technical details".
  const decided = page.getByRole('region', { name: /^How .* \(White\) decided$/ })
  const steps = decided.getByRole('list', { name: 'Steps' })
  await expect(steps).toContainText('Tried e2e5')
  await expect(steps).toContainText('Its pawn on e2 cannot move to e5.')
  await page.getByRole('button', { name: /^Technical details/ }).click()
  const trace = page.getByRole('region', { name: 'Turn trace' })
  await trace.getByRole('button', { name: /^Model call 1 / }).click()
  await expect(trace.getByRole('heading', { name: 'Raw request' })).toBeVisible()
  await expect(trace.getByText('"model": "gpt-4.1-mini"')).toBeVisible()

  await page.keyboard.press('ArrowRight')
  await expect(board).toContainText('Last move: e7 to e5.')
  await expect(board).not.toContainText('Illegal move attempts')
})

/** How far the page can scroll, in CSS pixels, down and sideways: 0 and 0 when it fits. */
async function pageOverflow(page: Page): Promise<{ down: number; sideways: number }> {
  return page.evaluate(() => {
    const { scrollHeight, clientHeight, scrollWidth, clientWidth } = document.documentElement
    return { down: scrollHeight - clientHeight, sideways: scrollWidth - clientWidth }
  })
}

test('the Game viewer fits a laptop window without page scrolling', async ({ page }) => {
  await queueGamePair(page, 'Slice 1: native-bare-v1 smoke test')
  await page.getByRole('link', { name: 'Game 1', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Scoreboard' })).toContainText('Checkmate')
  // With the verdict, which is the tallest thing shown under the board.
  await expect(page.getByRole('figure', { name: /^The story of the game/ })).toBeVisible()
  const board = page.getByRole('figure', { name: 'Board' })
  const white = page.getByRole('region', { name: /\(White\)$/ })
  const black = page.getByRole('region', { name: /\(Black\)$/ })

  for (const viewport of [
    { width: 1366, height: 700 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ]) {
    await page.setViewportSize(viewport)
    expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 })
    // The whole board is in view and still large enough to read, with the Agents on either side.
    await expect(board).toBeInViewport({ ratio: 1 })
    const [boardBox, whiteBox, blackBox] = [
      await board.boundingBox(),
      await white.boundingBox(),
      await black.boundingBox(),
    ]
    if (!boardBox || !whiteBox || !blackBox) throw new Error('The board or a panel is not shown')
    expect(boardBox.width).toBeGreaterThan(340)
    expect(whiteBox.x + whiteBox.width).toBeLessThanOrEqual(boardBox.x)
    expect(blackBox.x).toBeGreaterThanOrEqual(boardBox.x + boardBox.width)
  }
})

test('an Experiment fits a laptop window, and its tiles open and close', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await queueGamePair(page, 'Slice 1: native-bare-v2 baseline')
  await page.getByRole('link', { name: 'Back to overview' }).click()
  const overview = page.getByRole('list', { name: 'Overview' })
  // Both Games judged: the tiles then show the most (#257: the Accuracy is among the measures).
  await expect(overview.getByRole('list', { name: 'Measures' })).toContainText(/Accuracy.*\d+%/)
  await expect(
    overview.getByRole('list', { name: 'Move classes', exact: true }).getByRole('img'),
  ).not.toHaveCount(0)
  // Each Game links by its ending in words, "Game 3: … won by checkmate".
  await expect(overview.getByRole('link', { name: /^Game \d+: / })).not.toHaveCount(0)
  expect(await pageOverflow(page)).toEqual({ down: 0, sideways: 0 })

  const tile = overview.getByRole('group', { name: 'Play quality' }).getByRole('link')
  await tile.click()
  await expect(page).toHaveURL(/\/quality$/)
  await expect(page.getByRole('figure', { name: /Move classes per agent$/ })).toBeVisible()
  // A graph, or plain numbers below 5 judged Games.
  await expect(page.getByText(/^Accuracy of every game/).first()).toBeVisible()
  for (const graph of await page.getByRole('figure').all()) {
    const box = await graph.boundingBox()
    expect(box && box.y + box.height).toBeLessThanOrEqual(900)
  }

  await page.goBack()
  await expect(tile).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/quality$/)
  await page.keyboard.press('Escape')
  await expect(tile).toBeFocused()
})

test('a Game pair is a mini match, and Back from a Game returns to the chosen view', async ({
  page,
}) => {
  await queueGamePair(page, 'Slice 1: native-bare-v2 baseline')
  const match = page.getByRole('listitem', { name: 'Mini match 1', exact: true })
  // Black mates in both Games, so each Agent wins one; the lines come with the Referee's judgement.
  await expect(match).toContainText('1 : 1')
  await expect(match.getByRole('img', { name: /^Who was ahead/ })).toHaveCount(2)
  await expect(match.getByRole('figure', { name: /final position$/ })).toHaveCount(2)

  await page.getByRole('button', { name: 'One row per game' }).click()
  const games = page.getByRole('table', { name: 'Games' })
  await games.getByRole('link', { name: 'Game 2', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Scoreboard' })).toBeVisible()
  await page.goBack()
  await expect(games).toBeVisible()
})

test('a panel keeps its size while its Agent thinks', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 700 })
  await queueGamePair(page, 'Slice 1: native-bare-v1 smoke test')
  await page.getByRole('link', { name: 'Game 1', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Scoreboard' })).toContainText('Checkmate')
  const white = page.getByRole('region', { name: /\(White\)$/ })
  const atRest = await settledBox(page, white)

  await page.getByRole('button', { name: 'Play', exact: true }).click()

  await expect(white).toContainText(/Move \d+, thinking/)
  expect(await white.boundingBox()).toEqual(atRest)
  await expect(white).toContainText('Tried e2e5')
  expect(await white.boundingBox()).toEqual(atRest)
})

/**
 * What the Game viewer reads besides the Game, and the text that shows it has arrived. The setup
 * has none: the scoreboard reads each Agent's setup from its name until the Experiments arrive
 * (#252), so the test knows their answer is held by its request, and that it arrived by its response.
 */
const LATE_ANSWERS: readonly { late: string; path: RegExp; arrived?: string | RegExp }[] = [
  // Exact: "Loading the match score…" holds its place until then.
  { late: 'match score', path: /\/results$/, arrived: /^Match score$/ },
  { late: 'setup', path: /\/api\/experiments$/ },
  { late: 'verdict', path: /\/evaluations$/, arrived: 'accuracy against' },
]
for (const { late, path, arrived } of LATE_ANSWERS) {
  test(`the panels stay in place when the ${late} arrives late`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 700 })
    await queueGamePair(page, 'Slice 1: native-bare-v1 smoke test')
    await page.getByRole('link', { name: 'Game 1', exact: true }).click()
    if (arrived) await expect(page.getByText(arrived).first()).toBeVisible()

    let answer = () => {}
    const held = new Promise<void>((resolve) => {
      answer = resolve
    })
    let asked = () => {}
    const requested = new Promise<void>((resolve) => {
      asked = resolve
    })
    await page.route(path, async (route) => {
      asked()
      await held
      await route.continue()
    })
    await page.reload()
    const white = page.getByRole('region', { name: /\(White\)$/ })
    await expect(white).toBeVisible()
    // Only the held answer is still missing: it was asked for and is waiting.
    await requested
    for (const other of LATE_ANSWERS.filter((answered) => answered.late !== late)) {
      if (other.arrived) await expect(page.getByText(other.arrived).first()).toBeVisible()
    }
    if (arrived) await expect(page.getByText(arrived)).toHaveCount(0)
    const before = await settledBox(page, white)

    const answered = page.waitForResponse(path)
    answer()
    await answered

    if (arrived) await expect(page.getByText(arrived).first()).toBeVisible()
    // Two frames after the answer: React has rendered it and the browser has laid it out.
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    expect(await white.boundingBox()).toEqual(before)
  })
}

test('the panels stay in place when the verdict and the Turns change places', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 700 })
  await queueGamePair(page, 'Slice 1: native-bare-v1 smoke test')
  await page.getByRole('link', { name: 'Game 1', exact: true }).click()
  await expect(page.getByRole('figure', { name: /^The story of the game/ })).toBeVisible()
  const white = page.getByRole('region', { name: /\(White\)$/ })
  const withVerdict = await settledBox(page, white)

  await page.getByRole('button', { name: 'Show every turn' }).click()

  await expect(page.getByRole('list', { name: 'Turns' })).toBeVisible()
  expect(await white.boundingBox()).toEqual(withVerdict)
})

test('in a narrow window the board comes before the Agents and nothing is cut off', async ({
  page,
}) => {
  await queueGamePair(page, 'Slice 1: native-bare-v1 smoke test')
  await page.getByRole('link', { name: 'Game 1', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Scoreboard' })).toContainText('Checkmate')

  for (const width of [800, 400]) {
    await page.setViewportSize({ width, height: 800 })
    // Polled: the graph takes its new width one frame after the window does.
    await expect.poll(async () => (await pageOverflow(page)).sideways).toBe(0)
    const board = await page.getByRole('figure', { name: 'Board' }).boundingBox()
    const white = await page.getByRole('region', { name: /\(White\)$/ }).boundingBox()
    if (!board || !white) throw new Error('The board or a panel is not shown')
    expect(board.y + board.height).toBeLessThanOrEqual(white.y)
    // The last panel can be scrolled into view whole (0.99: scrolling rounds to whole pixels).
    const black = page.getByRole('region', { name: /\(Black\)$/ })
    await black.scrollIntoViewIfNeeded()
    await expect(black).toBeInViewport({ ratio: 0.99 })
  }
})
