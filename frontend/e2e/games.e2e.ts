// The functions given to `page.evaluate` run in the browser, so they use the DOM's types.
/// <reference lib="dom" />
import { expect, test, type Page } from '@playwright/test'

// Every Game here is Fool's mate from the standard starting position, as the fake Model plays it
// (backend/tests/e2e_app.py): 1. f3 (after the illegal e2e5) e5 2. g4 Qh4#.

/** Queues one Game pair in a seeded Experiment, the way the researcher does. */
async function queueGamePair(page: Page, experiment: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('link', { name: experiment }).click()
  await page.getByRole('tab', { name: 'Games' }).click()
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

test('a queued Game is watched live until its result, one Move at a time', async ({ page }) => {
  await queueGamePair(page, 'Slice 1: native-bare-v1 smoke test')

  // The pair's second Game waits for the first, so the viewer is open before it starts.
  await page.getByRole('link', { name: 'Game 2' }).click()
  await expect(page.getByText('Waiting for the Game to start…')).toBeVisible()
  await recordBoardMotion(page)
  await expect(page.getByText('is thinking…')).toBeVisible()

  const summary = page.getByRole('region', { name: 'Game summary' })
  await expect(summary).toContainText('Checkmate')
  await expect(summary).toContainText('0-1')
  await expect(page.getByRole('list', { name: 'Moves' }).getByRole('button')).toHaveCount(4)
  // The fake Model plays faster than the viewer polls, so Moves arrive together; the viewer still
  // plays them one by one to the end.
  const board = page.getByRole('figure', { name: 'Board' })
  await expect(board).toContainText('Last move: d8 to h4.')
  await expect(page.getByText('is thinking…')).toBeHidden()

  // Fool's mate has no castling, so never more than one piece slides at once.
  expect((await motionSeen(page))?.sliding).toBe(1)
})

test('with reduced motion, Moves appear in order without sliding or pulsing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await queueGamePair(page, 'Slice 1: native-bare-v1 smoke test')
  await page.getByRole('link', { name: 'Game 1' }).click()
  const board = page.getByRole('figure', { name: 'Board' })
  // Finished and shown to its end, so Play replays it from the start.
  await expect(page.getByRole('region', { name: 'Game summary' })).toContainText('Checkmate')
  await expect(board).toContainText('Last move: d8 to h4.')
  await recordBoardMotion(page)

  await page.getByRole('button', { name: 'Play' }).click()

  await expect(board).toContainText('Last move: f2 to f3.')
  await expect(board).toContainText('Last move: e7 to e5.')
  await expect(board).toContainText('Last move: g2 to g4.')
  await expect(board).toContainText('Last move: d8 to h4.')
  expect(await motionSeen(page)).toEqual({ sliding: 0, boardAnimations: 0 })
})

test('a finished Game is replayed with its trace and the Referee’s judgement', async ({ page }) => {
  await queueGamePair(page, 'Slice 1: native-bare-v2 baseline')
  await page.getByRole('link', { name: 'Game 1' }).click()
  const moves = page.getByRole('list', { name: 'Moves' })
  // 2. g4 allows mate in one: a Blunder whatever the Engine's depth.
  await expect(moves.getByRole('button', { name: /g4.*Blunder/ })).toBeVisible()
  await expect(page.getByRole('figure', { name: 'Winning chances for White' })).toBeVisible()

  // The viewer shows the last move; three steps back is the first.
  const board = page.getByRole('figure', { name: 'Board' })
  await expect(board).toContainText('Last move: d8 to h4.')
  for (let step = 0; step < 3; step++) await page.keyboard.press('ArrowLeft')
  await expect(board).toContainText('Last move: f2 to f3.')
  await expect(board).toContainText('Illegal move attempts: e2 to e5.')

  // The Turn in plain words first; the raw trace behind "Technical details".
  const decided = page.getByRole('region', { name: /^How .* \(White\) decided$/ })
  await expect(decided.getByRole('list', { name: 'Steps' })).toContainText(
    'Tried e2e5, but its pawn on e2 cannot move to e5.',
  )
  await page.getByRole('button', { name: 'Technical details' }).click()
  const trace = page.getByRole('region', { name: 'Turn trace' })
  await trace.getByRole('button', { name: /^Model call 1 / }).click()
  await expect(trace.getByRole('heading', { name: 'Raw request' })).toBeVisible()
  await expect(trace.getByText('"model": "gpt-4.1-mini"')).toBeVisible()

  await page.keyboard.press('ArrowRight')
  await expect(board).toContainText('Last move: e7 to e5.')
  await expect(board).not.toContainText('Illegal move attempts')
})
