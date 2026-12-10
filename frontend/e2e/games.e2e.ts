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

test('a queued Game is watched live until its result', async ({ page }) => {
  await queueGamePair(page, 'Slice 1: native-bare-v1 smoke test')

  // The pair's second Game waits for the first, so the viewer is open before it starts.
  await page.getByRole('link', { name: 'Game 2' }).click()
  await expect(page.getByText('Waiting for the Game to start…')).toBeVisible()
  await expect(page.getByText('is thinking…')).toBeVisible()

  const summary = page.getByRole('region', { name: 'Game summary' })
  await expect(summary).toContainText('Checkmate')
  await expect(summary).toContainText('0-1')
  await expect(page.getByText('is thinking…')).toBeHidden()
  await expect(page.getByRole('list', { name: 'Moves' }).getByRole('button')).toHaveCount(4)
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

  const trace = page.getByRole('region', { name: 'Turn trace' })
  await trace.getByRole('button', { name: /^Model call 1 / }).click()
  await expect(trace.getByRole('heading', { name: 'Raw request' })).toBeVisible()
  await expect(trace.getByText('"model": "gpt-4.1-mini"')).toBeVisible()

  await page.keyboard.press('ArrowRight')
  await expect(board).toContainText('Last move: e7 to e5.')
  await expect(board).not.toContainText('Illegal move attempts')
})
