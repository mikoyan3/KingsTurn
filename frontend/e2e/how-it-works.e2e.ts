// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
// The functions given to `page.evaluate` run in the browser, so they use the DOM's types.
// It stays one file, over the usual length, because its tests share the helpers that open the picture,
// wait for it to rest and read its pixels.
/// <reference lib="dom" />
import { expect, test, type Locator, type Page } from '@playwright/test'

// The top bar with the "How it works" link (design 3.2, #293). With seven links and their names it
// needs 1,157px while the Game queue is idle and 1,255px with its widest status ("Stopped · 12
// queued"); a page that scrolls takes 15px more for its scroll bar. So the names show from 1280px up
// and hide below it. The page in words is taller than the window, so it has that bar.

const CLASSIC_SCROLL_BAR_PX = 15

/** The queue's widest status in the bar, served instead of whatever earlier tests left queued. */
async function widestQueue(page: Page): Promise<void> {
  await page.route('**/api/queue', (route) =>
    route.fulfill({
      json: {
        running: null,
        queued: 99,
        spend_usd: '0',
        stop_requested: true,
        held_reason: null,
      },
    }),
  )
}

/** Whether the top bar's row scrolls sideways. */
function barScrolls(page: Page): Promise<boolean> {
  return page
    .getByRole('banner')
    .locator(':scope > div')
    .evaluate((row) => row.scrollWidth > row.clientWidth)
}

/** The width the top bar's row needs for its content, whatever the window gives it. */
function barNeeds(page: Page): Promise<number> {
  return page
    .getByRole('banner')
    .locator(':scope > div')
    .evaluate((row) => {
      const width = row.style.width
      row.style.width = 'max-content'
      const needed = row.getBoundingClientRect().width
      row.style.width = width
      return needed
    })
}

/**
 * The drawn width of each page name in the top bar. A hidden name is screen-reader-only text, one
 * pixel wide and clipped, which Playwright still counts as visible.
 */
function nameWidths(page: Page): Promise<number[]> {
  return page
    .getByRole('navigation', { name: 'Main' })
    .locator('a > span')
    .evaluateAll((names) => names.map((name) => name.getBoundingClientRect().width))
}

test('the top bar shows the page names without scrolling sideways at 1280px', async ({ page }) => {
  await widestQueue(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/how-it-works')
  await expect(page.getByRole('button', { name: 'Game queue: Stopped · 99 queued' })).toBeVisible()

  const widths = await nameWidths(page)
  expect(widths).toHaveLength(7)
  for (const width of widths) expect(width).toBeGreaterThan(20)
  expect(await barScrolls(page)).toBe(false)
  // Headless Chromium hides scroll bars, so the bar's own width is measured and a classic scroll
  // bar added: the names must fit in a browser that shows one too.
  expect((await barNeeds(page)) + CLASSIC_SCROLL_BAR_PX).toBeLessThanOrEqual(1280)
})

test('one pixel narrower the names hide, and the links keep them for screen readers', async ({
  page,
}) => {
  await widestQueue(page)
  await page.setViewportSize({ width: 1279, height: 800 })
  await page.goto('/how-it-works')
  await expect(page.getByRole('button', { name: 'Game queue: Stopped · 99 queued' })).toBeVisible()
  const link = page.getByRole('navigation', { name: 'Main' }).getByRole('link', {
    name: 'How it works',
  })

  await expect(link).toHaveAttribute('aria-current', 'page')
  for (const width of await nameWidths(page)) expect(width).toBeLessThanOrEqual(1)
  expect(await barScrolls(page)).toBe(false)
})

// The picture (design 3.3 to 3.5, 13, 19.2, #296): drawn with software WebGL (playwright.config.ts).
// The page marks it `data-picture`: `loading`, `moving`, then `still` once the scene rests.

/** Every error the page logs or throws, gathered from the start. */
function errorsOf(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

/** Every later load of the page is in `theme`, kept as the theme switch keeps it. */
async function keepTheme(page: Page, theme: 'dark' | 'light'): Promise<void> {
  await page.addInitScript((choice) => {
    localStorage.setItem('kingsturn-theme', choice)
  }, theme)
}

/** The page's root, which marks the picture's state. */
function pictureOf(page: Page) {
  return page.locator('[data-how-it-works]')
}

/** Opens the first step in a theme, without the opening sequence, and waits for the picture to rest. */
async function openPicture(page: Page, theme: 'dark' | 'light'): Promise<void> {
  await keepTheme(page, theme)
  await page.goto('/how-it-works/position-start')
  await expect(pictureOf(page)).toHaveAttribute('data-picture', 'still')
}

/**
 * The pixels of a region of the window, each as `0xRRGGBB`. A screenshot, not the canvas itself: a
 * WebGL canvas keeps no picture between frames.
 */
async function pixelsOf(
  page: Page,
  clip: { x: number; y: number; width: number; height: number },
): Promise<number[]> {
  const png = (await page.screenshot({ clip })).toString('base64')
  return page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const context = canvas.getContext('2d')
    if (context === null) throw new Error('No 2D context')
    context.drawImage(image, 0, 0)
    const rgba = context.getImageData(0, 0, canvas.width, canvas.height).data
    const pixels: number[] = []
    for (let i = 0; i < rgba.length; i += 4) {
      pixels.push(((rgba[i] ?? 0) << 16) | ((rgba[i + 1] ?? 0) << 8) | (rgba[i + 2] ?? 0))
    }
    return pixels
  }, png)
}

/**
 * How many colours a region of the window shows. The region is right of the panel and below the
 * settings.
 */
async function coloursRight(page: Page): Promise<number> {
  const viewport = page.viewportSize()
  if (viewport === null) throw new Error('No viewport')
  const clip = { x: viewport.width - 420, y: 140, width: 300, height: 300 }
  return new Set(await pixelsOf(page, clip)).size
}

for (const theme of ['dark', 'light'] as const) {
  test(`the picture is drawn in the ${theme} theme and no error is logged`, async ({ page }) => {
    const errors = errorsOf(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await openPicture(page, theme)

    await expect(pictureOf(page)).toHaveAttribute('data-full-window', '')
    await expect(page.locator('canvas')).toHaveCount(1)
    // The sky's gradient, its glows and the film's grain: never one colour.
    expect(await coloursRight(page)).toBeGreaterThan(16)
    expect(errors).toEqual([])
  })
}

// The closed Queen (design 4.5, 8, 10.1, 13, #297).

/** The closest a label comes to the window's edge, in CSS pixels (design 4.5). */
const LABEL_MARGIN = 18

const QUEEN_LABEL = 'Queen The model Runs in Microsoft Foundry, deployment gpt-4.1-mini'

/**
 * The mean luminance of 120 × 240 pixels of the window. At 1440 × 900 the free area (design 10.1) runs from
 * 476 to 1412 across and from 72 to 782 down, and the fit rule draws a closed piece in its middle.
 */
async function luminanceFrom(page: Page, { x, y }: { x: number; y: number }): Promise<number> {
  const pixels = await pixelsOf(page, { x, y, width: 120, height: 240 })
  // The weights of red, green and blue in the Rec. 709 luma.
  const luminances = pixels.map(
    (rgb) => 0.2126 * (rgb >> 16) + 0.7152 * ((rgb >> 8) & 0xff) + 0.0722 * (rgb & 0xff),
  )
  return luminances.reduce((sum, luminance) => sum + luminance, 0) / luminances.length
}

for (const theme of ['dark', 'light'] as const) {
  test(`the Queen is drawn at step 3.0 in the ${theme} theme and comes to rest`, async ({
    page,
  }) => {
    const errors = errorsOf(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await keepTheme(page, theme)
    await page.goto('/how-it-works/model-arrive')
    await expect(pictureOf(page)).toHaveAttribute('data-picture', 'still')
    const body = await luminanceFrom(page, { x: 884, y: 307 })
    // Between her and the edge of the window, above her label.
    const sky = await luminanceFrom(page, { x: 1160, y: 307 })

    // She is on average far from the sky beside her, which grain and dust do not change. Measured at
    // 1440 × 900: 30 against 13 in the dark theme, and 63 against 224 in the light one.
    expect(Math.abs(body - sky)).toBeGreaterThan(8)
    expect(errors).toEqual([])
  })
}

test('the Queen’s label stands beside her inside the window and opens her card', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/how-it-works/model-arrive')
  await expect(pictureOf(page)).toHaveAttribute('data-picture', 'still')

  const label = page.getByRole('button', { name: QUEEN_LABEL })
  await expect(label).toBeVisible()
  const box = await label.boundingBox()
  if (box === null) throw new Error('The label has no box')
  // Right of the Queen in the free area, never closer than 18px to the window's edge (design 4.5).
  expect(box.x).toBeGreaterThan(944)
  expect(box.x + box.width).toBeLessThanOrEqual(1440 - LABEL_MARGIN + 1)
  expect(box.y).toBeGreaterThan(72)
  expect(box.y + box.height).toBeLessThan(782)

  // The focus every control of the app has (`focus-outline`).
  await label.focus()
  await expect(label).toHaveCSS('outline', /^3px solid/)

  await label.click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'The model' })).toBeVisible()
})

// The opened pieces (design 5, 6.2 to 6.7, 11.3, 12, #298, #300 to #302, #304, #305). Together with the ways
// between two pieces below, the steps cover Next from 1.0 to 6.3; one test for all would take too long.

/** The smallest window with the picture (design 3.5): software WebGL moves it twice as fast as a large one. */
const SMALLEST = { width: 1024, height: 640 }

const PAWN_STEPS = [
  { id: 'position-start', n: '1.0' },
  { id: 'position-board', n: '1.1' },
  { id: 'position-fen', n: '1.2' },
  { id: 'position-message', n: '1.3' },
]

const BISHOP_STEPS = [
  { id: 'setup-arrive', n: '2.0' },
  { id: 'setup-instructions', n: '2.1' },
  { id: 'setup-asking', n: '2.2' },
  { id: 'setup-tools', n: '2.3' },
  { id: 'setup-prompt', n: '2.4' },
]

const QUEEN_STEPS = [
  { id: 'model-arrive', n: '3.0' },
  { id: 'model-tokens', n: '3.1' },
  { id: 'model-weights', n: '3.2' },
  { id: 'model-writing', n: '3.3' },
  { id: 'model-request', n: '3.4' },
]

const KNIGHT_STEPS = [
  { id: 'tools-arrive', n: '4.0' },
  { id: 'tools-readable', n: '4.1' },
  { id: 'tools-which', n: '4.2' },
  { id: 'tools-facts', n: '4.3' },
]

/** From the Knight's last station to the pair, and back and forth between the two (design 6.5, #303). */
const ROUND_TRIP_STEPS = [
  { id: 'tools-facts', n: '4.3' },
  { id: 'tools-answer', n: '4.4' },
  { id: 'tools-again', n: '4.5' },
  { id: 'tools-try', n: '4.6' },
  { id: 'tools-decision', n: '4.7' },
]

const ROOK_STEPS = [
  { id: 'rules-arrive', n: '5.0' },
  { id: 'rules-legal', n: '5.1' },
  { id: 'rules-refused', n: '5.2' },
  { id: 'rules-moves', n: '5.3' },
  { id: 'rules-recorded', n: '5.4' },
]

const KING_STEPS = [
  { id: 'referee-asleep', n: '6.0' },
  { id: 'referee-positions', n: '6.1' },
  { id: 'referee-costs', n: '6.2' },
  { id: 'referee-accuracy', n: '6.3' },
]

/** Waits until the page shows step `n` and its picture rests. */
async function restsAt(page: Page, n: string): Promise<void> {
  await expect(page.getByRole('heading', { level: 2, name: new RegExp(`^${n} `) })).toBeVisible()
  await expect(pictureOf(page)).toHaveAttribute('data-picture', 'still')
}

// The opening sequence (design 15, #307). In the smallest window, because software WebGL draws all six pieces
// at a few frames per second, and a slow frame moves the scene's clock on by 0.1 s at most.

/** How long the whole sequence may take on a slow machine: it took 140 s on one that ran two suites at once. */
const FILM_TIMEOUT = 300_000

/**
 * Enters the page at its own address, with the scene's code loaded before: the tests' server sends it in some
 * sixty files, and after 4 seconds without it the page gives the sequence up (design 3.4).
 */
async function enterPage(page: Page): Promise<void> {
  await page.setViewportSize(SMALLEST)
  await page.goto('/how-it-works/position-start')
  await expect(pictureOf(page)).toHaveAttribute('data-picture', 'still')
  await page.goto('/how-it-works')
  await expect(page.getByText('Follow one decision')).toBeVisible()
  await expect(pictureOf(page)).toHaveAttribute('data-picture', 'moving')
  await expect(page.getByRole('button', { name: 'Next' })).toHaveCount(0)
}

/** What the reader finds on the first step once the film is over: the panel, the transport, the settings. */
async function expectFirstStep(page: Page): Promise<void> {
  await restsAt(page, '1.0')
  await expect(page.getByRole('button', { name: 'Next' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Settings' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Pawn The position/ })).toBeVisible()
  await expect(page.getByText('Any key to skip')).toHaveCount(0)
}

test('the opening sequence, left alone, ends at rest on step 1.0', async ({ page }) => {
  test.slow()
  const errors = errorsOf(page)
  await enterPage(page)

  await expect(pictureOf(page)).toHaveAttribute('data-picture', 'still', { timeout: FILM_TIMEOUT })
  await expectFirstStep(page)
  expect(errors).toEqual([])
})

test('a key skips the opening sequence and does nothing else', async ({ page }) => {
  const errors = errorsOf(page)
  await enterPage(page)

  await page.keyboard.press('ArrowRight')

  await expectFirstStep(page)
  await page.keyboard.press('ArrowRight')
  await restsAt(page, '1.1')
  expect(errors).toEqual([])
})

// Black words on his black foot could not be read in the light theme. Where the foot ends, in pixels
// across, was read off the picture: a window that is tall for its width draws him larger.
for (const { width, height, footEnds } of [
  { ...SMALLEST, footEnds: 793 },
  { width: 1440, height: 1200, footEnds: 1187 },
]) {
  test(`the Rook’s long label stands beside him, not over his foot, at ${String(width)} × ${String(height)}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/how-it-works/rules-arrive')
    await restsAt(page, '5.0')

    const label = page.getByRole('button', { name: /^Rook The rules and the record/ })
    await expect(label).toBeVisible()
    const box = await label.boundingBox()
    if (box === null) throw new Error('The label has no box')
    expect(box.x).toBeGreaterThan(footEnds)
    expect(box.x + box.width).toBeLessThanOrEqual(width - LABEL_MARGIN + 1)
  })
}

for (const { piece, all } of [
  { piece: 'Pawn', all: PAWN_STEPS },
  { piece: 'Bishop', all: BISHOP_STEPS },
  { piece: 'Queen', all: QUEEN_STEPS },
  { piece: 'Knight', all: KNIGHT_STEPS },
  { piece: 'round trip', all: ROUND_TRIP_STEPS },
  { piece: 'Rook', all: ROOK_STEPS },
  { piece: 'King', all: KING_STEPS },
]) {
  for (const { direction, button, steps } of [
    { direction: 'forwards', button: /^Next/, steps: all },
    { direction: 'backwards', button: /^Previous/, steps: all.toReversed() },
  ]) {
    test(`the ${piece}’s steps come to rest ${direction}, and no error is logged`, async ({
      page,
    }) => {
      // Several movements, one after the other, each some 40 frames of software WebGL.
      test.slow()
      const errors = errorsOf(page)
      await page.setViewportSize(SMALLEST)
      const [first, ...others] = steps
      if (first === undefined) throw new Error(`The ${piece} has no steps`)
      await page.goto(`/how-it-works/${first.id}`)
      await restsAt(page, first.n)

      for (const { n } of others) {
        await page.getByRole('button', { name: button }).click()
        await restsAt(page, n)
      }
      expect(errors).toEqual([])
    })
  }

  test(`each of the ${piece}’s steps comes to rest by its address, and no error is logged`, async ({
    page,
  }) => {
    const errors = errorsOf(page)
    await page.setViewportSize(SMALLEST)
    for (const { id, n } of all) {
      await page.goto(`/how-it-works/${id}`)
      await restsAt(page, n)
    }
    expect(errors).toEqual([])
  })
}

// Between two pieces (design 8.4, 9, 11.3, #301, #302, #304, #305).
for (const { from, n, piece, next } of [
  { from: 'position-message', n: '1.3', piece: 'the Bishop', next: '2.0' },
  { from: 'setup-prompt', n: '2.4', piece: 'the Queen', next: '3.0' },
  { from: 'model-request', n: '3.4', piece: 'the Knight', next: '4.0' },
  { from: 'tools-decision', n: '4.7', piece: 'the Rook', next: '5.0' },
  { from: 'rules-recorded', n: '5.4', piece: 'the King', next: '6.0' },
]) {
  test(`the way to ${piece} and back comes to rest, and no error is logged`, async ({ page }) => {
    test.slow()
    const errors = errorsOf(page)
    await page.setViewportSize(SMALLEST)
    await page.goto(`/how-it-works/${from}`)
    await restsAt(page, n)

    await page.getByRole('button', { name: /^Next/ }).click()
    await expect(pictureOf(page)).toHaveAttribute('data-picture', 'moving')
    await restsAt(page, next)

    await page.getByRole('button', { name: /^Previous/ }).click()
    await restsAt(page, n)
    expect(errors).toEqual([])
  })
}

test('Next on the way to the next piece finishes the way and opens the piece', async ({ page }) => {
  const errors = errorsOf(page)
  await page.setViewportSize(SMALLEST)
  await page.goto('/how-it-works/setup-prompt')
  await restsAt(page, '2.4')
  const next = page.getByRole('button', { name: /^Next/ })

  await next.click()
  await expect(page.getByRole('heading', { level: 2, name: /^3\.0 / })).toBeVisible()
  await expect(pictureOf(page)).toHaveAttribute('data-picture', 'moving')
  await next.click()

  await restsAt(page, '3.1')
  expect(errors).toEqual([])
})

test('Next during a movement finishes the step and starts the next one', async ({ page }) => {
  const errors = errorsOf(page)
  await page.setViewportSize(SMALLEST)
  await page.goto('/how-it-works/model-weights')
  await restsAt(page, '3.2')
  const chips = page.getByRole('group', { name: 'The point carries' }).getByRole('listitem')
  const next = page.getByRole('button', { name: /^Next/ })

  await next.click()
  await expect(page.getByRole('heading', { level: 2, name: /^3\.3 / })).toBeVisible()
  await expect(pictureOf(page)).toHaveAttribute('data-picture', 'moving')
  await next.click()

  await restsAt(page, '3.4')
  await expect(chips).toHaveCount(26)
  expect(errors).toEqual([])
})

test('the panel writes the answer of step 3.3 along with the picture', async ({ page }) => {
  await page.setViewportSize(SMALLEST)
  await page.goto('/how-it-works/model-weights')
  await restsAt(page, '3.2')
  const chips = page.getByRole('group', { name: 'The point carries' }).getByRole('listitem')
  await expect(chips).toHaveCount(83)

  await page.getByRole('button', { name: /^Next/ }).click()

  await expect(chips).toHaveCount(0)
  await restsAt(page, '3.3')
  await expect(chips).toHaveCount(26)
})

for (const { width, height } of [
  { width: 1440, height: 900 },
  { width: 1024, height: 640 },
]) {
  test(`"Look inside" shows the Queen’s three pills inside the window at ${String(width)} × ${String(height)}`, async ({
    page,
  }) => {
    const errors = errorsOf(page)
    await page.setViewportSize({ width, height })
    await page.goto('/how-it-works/model-arrive')
    await restsAt(page, '3.0')

    await page.getByRole('button', { name: 'Look inside' }).click()
    await expect(page.getByRole('button', { name: 'Close the piece' })).toBeVisible()
    await restsAt(page, '3.0')

    const pills = page.getByRole('button', { name: /^3\.\d / })
    await expect(pills).toHaveCount(3)
    for (const pill of await pills.all()) {
      const box = await pill.boundingBox()
      if (box === null) throw new Error('A pill has no box')
      expect(box.x + box.width).toBeLessThanOrEqual(width - LABEL_MARGIN + 1)
      expect(box.y).toBeGreaterThan(72)
      expect(box.y + box.height).toBeLessThan(height - 118)
    }
    // Her own label belongs to the closed piece (design 9).
    await expect(page.getByRole('button', { name: QUEEN_LABEL })).toBeHidden()

    await page.keyboard.press('Escape')
    await restsAt(page, '3.0')
    await expect(pills).toHaveCount(0)
    await expect(page.getByRole('button', { name: QUEEN_LABEL })).toBeVisible()
    expect(errors).toEqual([])
  })
}

// The point, and the scene the reader can touch (design 5, 7.2, 11, #299). With reduced motion the
// picture stands still between two frames, dust and grain too, so two pictures can be compared.

/** At 1440 × 900: a closed piece’s body, or a plate, and sky between it and its channel, also beside a card. */
const ON_THE_PIECE = { x: 944, y: 427 }
const ON_THE_PIECE_BESIDE_A_CARD = { x: 710, y: 427 }
const ON_NOTHING = { x: 585, y: 427 }
/** Over the panel: the pointer is on no part of the picture, and no tip shows. */
const OFF_THE_PICTURE = { x: 200, y: 740 }

/** Opens a step at 1440 × 900 in the dark theme, with reduced motion, and waits for its picture. */
async function openStill(page: Page, id: string, n: string): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await keepTheme(page, 'dark')
  await page.goto(`/how-it-works/${id}`)
  await restsAt(page, n)
}

test('a click on the Queen opens her card, and a click on the empty space closes it', async ({
  page,
}) => {
  const errors = errorsOf(page)
  await openStill(page, 'model-arrive', '3.0')

  await page.mouse.move(ON_THE_PIECE.x, ON_THE_PIECE.y)
  await expect(page.getByRole('tooltip')).toHaveText('The model')
  await page.mouse.click(ON_THE_PIECE.x, ON_THE_PIECE.y)
  const card = page.getByRole('dialog', { name: 'The model' })
  await expect(card).toBeVisible()
  // The card is there before the picture has made room for it: until the next frame, sky is at this place.
  await expect(async () => {
    await page.mouse.move(OFF_THE_PICTURE.x, OFF_THE_PICTURE.y)
    await expect(page.getByRole('tooltip')).toHaveCount(0, { timeout: 5_000 })
    await page.mouse.move(ON_THE_PIECE_BESIDE_A_CARD.x, ON_THE_PIECE_BESIDE_A_CARD.y)
    await expect(page.getByRole('tooltip')).toHaveText('The model', { timeout: 5_000 })
  }).toPass()
  // A click on the Queen beside her own card changes nothing, and the focus stays in it.
  await page.mouse.click(ON_THE_PIECE_BESIDE_A_CARD.x, ON_THE_PIECE_BESIDE_A_CARD.y)
  await expect(card.getByRole('button', { name: 'Close' })).toBeFocused()

  await page.mouse.move(ON_NOTHING.x, ON_NOTHING.y)
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  await page.mouse.click(ON_NOTHING.x, ON_NOTHING.y)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'About this part' })).toBeFocused()
  expect(errors).toEqual([])
})

// The other pieces stand and their plates hang in the middle of the free area too (design 10.2, 12.1).
for (const { what, id, n, card } of [
  { what: 'the Pawn', id: 'position-start', n: '1.0', card: 'The position' },
  { what: 'the plate of step 1.1', id: 'position-board', n: '1.1', card: 'The board' },
  { what: 'the plate of step 1.2', id: 'position-fen', n: '1.2', card: 'One line of text' },
  { what: 'the plate of step 1.3', id: 'position-message', n: '1.3', card: 'The turn message' },
  { what: 'the Bishop', id: 'setup-arrive', n: '2.0', card: 'The AI setup' },
  { what: 'the plate of step 2.1', id: 'setup-instructions', n: '2.1', card: 'Instructions' },
  { what: 'the plate of step 2.2', id: 'setup-asking', n: '2.2', card: 'How to ask for a tool' },
  { what: 'the plate of step 2.3', id: 'setup-tools', n: '2.3', card: 'The tools on offer' },
  { what: 'the plate of step 2.4', id: 'setup-prompt', n: '2.4', card: 'One prompt' },
  { what: 'the Knight’s head', id: 'tools-arrive', n: '4.0', card: 'The tools' },
  { what: 'the plate of step 4.1', id: 'tools-readable', n: '4.1', card: 'Is it readable?' },
  { what: 'the plate of step 4.2', id: 'tools-which', n: '4.2', card: 'Which tool?' },
  { what: 'the plate of step 4.3', id: 'tools-facts', n: '4.3', card: 'Where the facts come from' },
  { what: 'the Rook', id: 'rules-arrive', n: '5.0', card: 'The rules and the record' },
  { what: 'the plate of step 5.1', id: 'rules-legal', n: '5.1', card: 'Is it legal?' },
  { what: 'the plate of step 5.2', id: 'rules-refused', n: '5.2', card: 'If it is not legal' },
  { what: 'the plate of step 5.3', id: 'rules-moves', n: '5.3', card: 'The piece moves' },
  { what: 'the plate of step 5.4', id: 'rules-recorded', n: '5.4', card: 'Everything is recorded' },
  { what: 'the King', id: 'referee-asleep', n: '6.0', card: 'The referee' },
  {
    what: 'the plate of step 6.1',
    id: 'referee-positions',
    n: '6.1',
    card: 'Every position is checked',
  },
  { what: 'the plate of step 6.2', id: 'referee-costs', n: '6.2', card: 'What each move cost' },
  {
    what: 'the plate of step 6.3',
    id: 'referee-accuracy',
    n: '6.3',
    card: 'Accuracy, which no player hears',
  },
]) {
  test(`a click on ${what} opens its card`, async ({ page }) => {
    const errors = errorsOf(page)
    await openStill(page, id, n)

    await page.mouse.click(ON_THE_PIECE.x, ON_THE_PIECE.y)

    await expect(page.getByRole('dialog', { name: card })).toBeVisible()
    expect(errors).toEqual([])
  })
}

for (const { id, n } of [
  { id: 'setup-arrive', n: '2.0' },
  { id: 'model-arrive', n: '3.0' },
]) {
  test(`a click on the channel at step ${n} opens the card about channels`, async ({ page }) => {
    const errors = errorsOf(page)
    await openStill(page, id, n)

    // Where the channel comes down between the panel and the piece, 3px beside its middle.
    await page.mouse.click(738, 357)

    await expect(page.getByRole('dialog', { name: 'A channel' })).toBeVisible()
    expect(errors).toEqual([])
  })
}

test('a plate is drawn again when the theme changes', async ({ page }) => {
  const errors = errorsOf(page)
  await openStill(page, 'position-message', '1.3')
  /** A stretch of the plate without words: the plate's own colour. */
  const plate = async () => {
    const pixels = await pixelsOf(page, { x: 1200, y: 470, width: 60, height: 40 })
    return pixels.reduce((sum, rgb) => sum + ((rgb >> 8) & 0xff), 0) / pixels.length
  }
  expect(await plate()).toBeLessThan(60)

  await page.getByRole('button', { name: 'Light', exact: true }).click()

  await expect.poll(plate).toBeGreaterThan(200)
  expect(errors).toEqual([])
})

test('a drag and the wheel change the picture, and the next step brings the framing back', async ({
  page,
}) => {
  const side = 640
  const tile = 80
  /** The mean green of each of the 8 × 8 tiles right of the panel, without a tip among them. */
  const shot = async () => {
    await page.mouse.move(OFF_THE_PICTURE.x, OFF_THE_PICTURE.y)
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    const pixels = await pixelsOf(page, { x: 560, y: 120, width: side, height: side })
    const sums = new Array<number>((side / tile) ** 2).fill(0)
    pixels.forEach((rgb, i) => {
      const column = Math.floor((i % side) / tile)
      const row = Math.floor(i / side / tile)
      const index = row * (side / tile) + column
      sums[index] = (sums[index] ?? 0) + ((rgb >> 8) & 0xff)
    })
    return sums.map((sum) => sum / tile ** 2)
  }
  /** How much the tile that changed most is brighter or darker. */
  const changed = (one: number[], other: number[]) =>
    Math.max(...one.map((mean, i) => Math.abs(mean - (other[i] ?? 0))))
  await openStill(page, 'model-tokens', '3.1')
  const tokens = await shot()
  await page.getByRole('button', { name: /^Previous/ }).click()
  await restsAt(page, '3.0')
  const closed = await shot()

  await page.mouse.move(ON_THE_PIECE.x, ON_THE_PIECE.y)
  await page.mouse.down()
  await page.mouse.move(ON_THE_PIECE.x + 200, ON_THE_PIECE.y + 90, { steps: 4 })
  await page.mouse.up()
  // Measured with software WebGL: the drag changes a tile by 58, the wheel by 39 (of 255), and the
  // next step then looks as it did before both, to 0.
  await expect.poll(async () => changed(closed, await shot())).toBeGreaterThan(5)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const dragged = await shot()

  await page.mouse.move(ON_THE_PIECE.x, ON_THE_PIECE.y)
  await page.mouse.wheel(0, 400)
  await expect.poll(async () => changed(dragged, await shot())).toBeGreaterThan(5)

  await page.getByRole('button', { name: /^Next/ }).click()
  await restsAt(page, '3.1')
  expect(changed(tokens, await shot())).toBeLessThan(0.5)
})

for (const { from, n, place, where } of [
  { from: 'position-message', n: '1.3', place: { x: 800, y: 680 }, where: 'the gate at step 2.0' },
  { from: 'setup-prompt', n: '2.4', place: { x: 798, y: 680 }, where: 'the gate at step 3.0' },
  { from: 'model-writing', n: '3.3', place: { x: 944, y: 150 }, where: 'the crown at step 3.4' },
]) {
  test(`with reduced motion the point is at ${where} at once`, async ({ page }) => {
    await openStill(page, from, n)
    /** How many pixels around its place are as bright as only the point is. */
    const bright = async () => {
      const clip = { x: place.x - 15, y: place.y - 15, width: 30, height: 30 }
      return (await pixelsOf(page, clip)).filter((rgb) => ((rgb >> 8) & 0xff) > 180).length
    }
    expect(await bright()).toBe(0)

    // The scene's clock moves at most 0.1 s per frame, so in ten frames no movement could be over: the
    // shortest way of the point takes 1.4 s (design 11.3).
    const picture = await page.evaluate(async () => {
      const next = [...document.querySelectorAll('button')].find((button) =>
        button.textContent.includes('Next'),
      )
      next?.click()
      for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame)
      return document.querySelector('[data-how-it-works]')?.getAttribute('data-picture')
    })

    expect(picture).toBe('still')
    expect(await bright()).toBeGreaterThan(60)
  })
}

// The round trip between the Queen and the Knight (design 4.5, 6.5, 7.2, 9, #303).

for (const { which, place } of [
  { which: 'orange', place: { x: 984, y: 480 } },
  { which: 'blue', place: { x: 919, y: 540 } },
  // Near its start, which is out of sight at a closed piece and whole here.
  { which: 'orange', place: { x: 860, y: 153 } },
]) {
  test(`a click on the ${which} channel at ${String(place.x)}, ${String(place.y)} opens the card about the loop`, async ({
    page,
  }) => {
    const errors = errorsOf(page)
    await openStill(page, 'tools-again', '4.5')

    await page.mouse.click(place.x, place.y)

    await expect(page.getByRole('dialog', { name: 'Ask, answer, ask again' })).toBeVisible()
    expect(errors).toEqual([])
  })
}

for (const { width, height } of [{ width: 1440, height: 900 }, SMALLEST]) {
  test(`the labels of the pair stand above the transport at ${String(width)} × ${String(height)}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/how-it-works/tools-answer')
    await restsAt(page, '4.4')
    const transport = await page.getByRole('button', { name: /^Next/ }).locator('..').boundingBox()
    if (transport === null) throw new Error('The transport has no box')

    for (const name of ['Queen The model', 'Knight The tools']) {
      const label = page.getByRole('button', { name, exact: true })
      await expect(label).toBeVisible()
      const box = await label.boundingBox()
      if (box === null) throw new Error('A label has no box')
      expect(box.y + box.height).toBeLessThanOrEqual(transport.y)
    }
  })
}

test('"Look inside" at the pair opens the Knight and goes back to the pair', async ({ page }) => {
  test.slow()
  const errors = errorsOf(page)
  await page.setViewportSize(SMALLEST)
  await page.goto('/how-it-works/tools-answer')
  await restsAt(page, '4.4')
  const queen = page.getByRole('button', { name: 'Queen The model', exact: true })

  await page.getByRole('button', { name: 'Look inside' }).click()
  await expect(page.getByRole('button', { name: 'Close the piece' })).toBeVisible()
  await restsAt(page, '4.4')
  await expect(queen).toBeHidden()

  await page.getByRole('button', { name: 'Close the piece' }).click()
  await expect(page.getByRole('button', { name: 'Look inside' })).toBeVisible()
  await restsAt(page, '4.4')
  await expect(queen).toBeVisible()
  expect(errors).toEqual([])
})

// All six pieces (design 4.2, 4.5, 5, 9, 10.2, #306).

/** Waits until the page shows all six pieces and their picture rests. */
async function restsAtAllSix(page: Page): Promise<void> {
  await expect(page.getByRole('button', { name: 'Back to the tour' })).toBeVisible()
  await expect(pictureOf(page)).toHaveAttribute('data-picture', 'still')
}

const SIX_LABELS = [
  /^Pawn The/,
  /^Bishop The/,
  /^Queen The/,
  /^Knight The/,
  /^Rook The/,
  /^King The/,
]

/**
 * In the smallest window two labels touch, and the drift of the resting camera moves them by a part of a pixel.
 * Their words stay apart: each label has 4px of padding on both sides.
 */
const TOUCHING = 1

for (const { width, height } of [{ width: 1440, height: 900 }, SMALLEST]) {
  test(`the six labels overlap neither each other nor the transport at ${String(width)} × ${String(height)}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/how-it-works/all')
    await restsAtAllSix(page)
    const transport = await page.getByRole('button', { name: 'Reset' }).locator('..').boundingBox()
    if (transport === null) throw new Error('The transport has no box')

    let end = 0
    for (const name of SIX_LABELS) {
      const label = page.getByRole('button', { name })
      await expect(label).toBeVisible()
      const box = await label.boundingBox()
      if (box === null) throw new Error('A label has no box')
      expect(box.x).toBeGreaterThan(end - TOUCHING)
      expect(box.y + box.height).toBeLessThanOrEqual(transport.y)
      end = box.x + box.width
    }
    expect(end).toBeLessThanOrEqual(width - LABEL_MARGIN + 1)
  })
}

test('a press on a label enters its piece, and "Back to the tour" returns to the step', async ({
  page,
}) => {
  test.slow()
  const errors = errorsOf(page)
  await page.setViewportSize(SMALLEST)
  await page.goto('/how-it-works/setup-asking')
  await restsAt(page, '2.2')

  await page.getByRole('button', { name: 'All six pieces' }).click()
  await restsAtAllSix(page)
  await page.getByRole('button', { name: 'Back to the tour' }).click()
  await restsAt(page, '2.2')

  await page.getByRole('button', { name: 'All six pieces' }).click()
  await restsAtAllSix(page)
  await page.getByRole('button', { name: /^Rook The/ }).click()
  await restsAt(page, '5.0')
  expect(errors).toEqual([])
})

/** Opens all six pieces at 1440 × 900 with reduced motion, and waits for their picture. */
async function openAllSixStill(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/how-it-works/all')
  await restsAtAllSix(page)
}

test('a click on a piece among all six enters it', async ({ page }) => {
  const errors = errorsOf(page)
  await openAllSixStill(page)

  // The Knight's head.
  await page.mouse.click(840, 470)

  await restsAt(page, '4.0')
  expect(errors).toEqual([])
})

test('a click on a channel among all six opens its card', async ({ page }) => {
  const errors = errorsOf(page)
  await openAllSixStill(page)

  // The top of the green channel, between the Rook and the King.
  await page.mouse.click(1138, 271)

  await expect(page.getByRole('dialog', { name: 'A channel' })).toBeVisible()
  expect(errors).toEqual([])
})

// The step panel is at most 100vh − 188px high (design 4). In a short window its parts do not fit
// even with the carried block at its least height; they then scroll above the note, and nothing is
// printed over anything else (#376). jsdom lays nothing out, so only a browser can tell.
for (const { width, height } of [
  { width: 1100, height: 700 },
  { width: 1024, height: 640 },
]) {
  test(`the panel’s parts do not overlap at ${String(width)} × ${String(height)}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/how-it-works/model-arrive')
    const panel = page.getByRole('region', { name: /^3\.0 / })
    const boxOf = async (part: Locator) => {
      const box = await part.boundingBox()
      if (box === null) throw new Error('A part of the panel has no box')
      return { top: box.y, bottom: box.y + box.height }
    }

    const carried = await boxOf(panel.getByRole('group', { name: 'The point carries' }))
    const changed = await boxOf(panel.getByRole('heading', { name: 'What this step changed' }))
    const note = await boxOf(panel.getByText(/^Illustrative turn/))

    // Never lower than 60px (design 4.1).
    expect(carried.bottom - carried.top).toBeGreaterThanOrEqual(60)
    expect(carried.bottom).toBeLessThanOrEqual(changed.top)
    // The note is always visible (design 4.1).
    expect(note.bottom).toBeLessThanOrEqual((await boxOf(panel)).bottom)
  })
}

/**
 * Whether something in `block` is wider than the block, so that its end is out of sight. A table
 * scrolls in a container of its own, which is looked at too.
 */
function cutsOff(block: Locator): Promise<boolean> {
  return block.evaluate((element) =>
    [element, ...element.querySelectorAll('[data-slot="table-container"]')].some(
      ({ scrollWidth, clientWidth }) => scrollWidth > clientWidth,
    ),
  )
}

for (const { width, height } of [{ width: 1440, height: 900 }, SMALLEST]) {
  test(`what the point carries fits the panel in every step at ${String(width)} × ${String(height)}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width, height })
    await page.goto('/how-it-works')
    const title = page.getByRole('region', { name: /^\d\.\d / }).getByRole('heading', { level: 2 })
    const carried = page.getByRole('group', { name: 'The point carries' })
    const next = page.getByRole('button', { name: /^Next/ })

    const cut: string[] = []
    let last = ''
    // Next is marked disabled on the last step, 6.3 (design 4.2).
    while ((await next.getAttribute('aria-disabled')) !== 'true') {
      last = await title.innerText()
      if (await cutsOff(carried)) cut.push(last)
      await page.keyboard.press('ArrowRight')
      await expect(title).not.toHaveText(last, { useInnerText: true })
    }
    if (await cutsOff(carried)) cut.push(await title.innerText())

    expect(last).toContain('6.2')
    expect(cut).toEqual([])
  })
}

test('a long line in a card’s technical details breaks inside its box', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/how-it-works/position-start')
  await page.getByRole('button', { name: 'About this part' }).click()
  const card = page.getByRole('dialog', { name: 'The position' })
  await card.getByText('Technical details').click()

  const texts = card.locator('pre')
  await expect(texts).toHaveCount(2)
  for (const text of await texts.all()) expect(await cutsOff(text)).toBe(false)
})

// The pill decides over the system's setting (design 4.4, 11.4, #376). Only a browser applies the
// style sheet, so only here does it show that no media query overrules the page.
for (const { system, pill, moves } of [
  { system: 'reduce', pill: 'Reduced motion: on', moves: true },
  { system: 'no-preference', pill: 'Reduced motion: off', moves: false },
] as const) {
  test(`with the system at ${system}, the pill switches the page’s own motion`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: system })
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/how-it-works/model-writing')
    await page.getByRole('button', { name: pill }).click()
    await page.getByRole('button', { name: 'About this part' }).click()

    const animationOf = (part: Locator) =>
      part.evaluate((element) => getComputedStyle(element).animationName)
    const rising = page.getByRole('heading', { level: 2, name: /^3\.3 / }).locator('..')
    // The caret after what the model has written.
    const caret = page
      .getByRole('group', { name: 'The point carries' })
      .locator('span[aria-hidden="true"]:empty')
    await expect.poll(() => animationOf(rising)).toBe(moves ? 'step-in' : 'none')
    await expect.poll(() => animationOf(page.getByRole('dialog'))).toBe(moves ? 'card-in' : 'none')
    await expect.poll(() => animationOf(caret)).toBe(moves ? 'pulse' : 'none')
  })
}

test('one pixel narrower than 1024 the page is text only', async ({ page }) => {
  await page.setViewportSize({ width: 1023, height: 900 })
  await page.goto('/how-it-works')

  await expect(
    page.getByText(
      'The 3D picture needs a window of at least 1024 × 640 pixels. The text tells the same story.',
    ),
  ).toBeVisible()
  await expect(pictureOf(page)).not.toHaveAttribute('data-picture')
  await expect(page.locator('canvas')).toHaveCount(0)
})

test('at 1024 × 640 the page has the picture, and nothing scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 })
  await openPicture(page, 'dark')

  const scrolls = await page.evaluate(() => {
    const root = document.documentElement
    return root.scrollHeight > window.innerHeight || root.scrollWidth > window.innerWidth
  })
  expect(scrolls).toBe(false)
})

test('the canvas keeps the size of the window after a resize, and the step', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await keepTheme(page, 'dark')
  await page.goto('/how-it-works/model-weights')
  await expect(pictureOf(page)).toHaveAttribute('data-picture', 'still')

  await page.setViewportSize({ width: 1200, height: 720 })
  await expect
    .poll(() =>
      page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
        const box = canvas.getBoundingClientRect()
        const ratio = window.devicePixelRatio
        return [box.width, box.height, canvas.width / ratio, canvas.height / ratio]
      }),
    )
    .toEqual([1200, 720, 1200, 720])
  await expect(page.getByRole('heading', { level: 2, name: /^3\.2 / })).toBeVisible()
  expect(await coloursRight(page)).toBeGreaterThan(16)
})

// The lighter mode, and trouble (design 3.5, 14.1, 14.3, #308).

/** Every warning and error the page logs or throws, gathered from the start. */
function complaintsOf(page: Page): string[] {
  const complaints = errorsOf(page)
  page.on('console', (message) => {
    if (message.type() === 'warning') complaints.push(message.text())
  })
  return complaints
}

/** How much brighter the closed Queen is than the sky beside her, at 1440 × 900. */
async function queenOverSky(page: Page): Promise<number> {
  const body = await luminanceFrom(page, { x: 884, y: 307 })
  return body - (await luminanceFrom(page, { x: 1160, y: 307 }))
}

/** Opens step 3.0 at 1440 × 900 without motion and waits for the picture to rest. */
async function openQueen(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/how-it-works/model-arrive')
  await restsAt(page, '3.0')
}

/**
 * Takes the picture's graphics context away; with `returns` it comes back once the page has noticed the loss
 * and had a frame to draw in, whatever the runner's speed.
 */
async function loseContext(page: Page, { returns }: { returns: boolean }): Promise<void> {
  await page.evaluate(async (comesBack) => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-how-it-works] canvas')
    const extension = canvas?.getContext('webgl2')?.getExtension('WEBGL_lose_context')
    if (!canvas || !extension) throw new Error('The picture has no context to lose')
    const heard = (event: string) =>
      new Promise((resolve) => {
        canvas.addEventListener(event, resolve, { once: true })
      })
    const lost = heard('webglcontextlost')
    extension.loseContext()
    await lost
    if (!comesBack) return
    await new Promise(requestAnimationFrame)
    const restored = heard('webglcontextrestored')
    extension.restoreContext()
    await restored
  }, returns)
}

test('starts in the lighter mode on software WebGL, and draws after each switch of the quality', async ({
  page,
}) => {
  const errors = errorsOf(page)
  await openQueen(page)
  const settings = page.getByRole('group', { name: 'Settings' })
  const panel = page.getByRole('region', { name: /^3\.0 / })
  await expect(panel).toHaveCSS('backdrop-filter', 'none')
  const lighter = await queenOverSky(page)
  expect(lighter).toBeGreaterThan(8)

  await settings.getByRole('button', { name: 'Lighter mode' }).click()
  await expect(settings.getByRole('button', { name: 'Full quality' })).toBeVisible()
  await expect(panel).toHaveCSS('backdrop-filter', /^blur/)
  await expect.poll(() => queenOverSky(page)).toBeGreaterThan(8)

  await settings.getByRole('button', { name: 'Full quality' }).click()
  await expect(settings.getByRole('button', { name: 'Lighter mode' })).toBeVisible()
  // The same picture as before both switches.
  await expect.poll(async () => Math.abs((await queenOverSky(page)) - lighter)).toBeLessThan(1)
  expect(errors).toEqual([])
})

for (const quality of ['Lighter mode', 'Full quality']) {
  test(`a graphics context that comes back shows the same step again: ${quality}`, async ({
    page,
  }) => {
    const errors = errorsOf(page)
    await openQueen(page)
    const settings = page.getByRole('group', { name: 'Settings' })
    if (quality === 'Full quality')
      await settings.getByRole('button', { name: 'Lighter mode' }).click()
    await expect(settings.getByRole('button', { name: quality })).toBeVisible()
    const before = await queenOverSky(page)

    await loseContext(page, { returns: true })

    // Lit as before: the light of the room comes back too.
    await expect.poll(async () => Math.abs((await queenOverSky(page)) - before)).toBeLessThan(1)
    await restsAt(page, '3.0')
    expect(errors).toEqual([])
  })
}

test('a graphics context that stays away leaves the step in words only', async ({ page }) => {
  const errors = errorsOf(page)
  await openQueen(page)

  await loseContext(page, { returns: false })

  await expect(
    page.getByText('The 3D picture stopped working. Reload the page to try again.'),
  ).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 2, name: /^3\.0 / })).toBeVisible()
  expect(errors).toEqual([])
})

test('leaving the page gives every graphics context back, and nothing warns of too many', async ({
  page,
}) => {
  const complaints = complaintsOf(page)
  // Holds on to every context the page asks for: otherwise the garbage collector could free the ones the
  // page forgot, now and then, and hide the mistake.
  await page.addInitScript(() => {
    const contexts = new Set<WebGL2RenderingContext>()
    // eslint-disable-next-line @typescript-eslint/unbound-method -- the proxy calls it on its canvas
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = new Proxy(getContext, {
      apply: (target, canvas, args) => {
        const context: unknown = Reflect.apply(target, canvas, args)
        if (context instanceof WebGL2RenderingContext) contexts.add(context)
        return context
      },
    })
    Object.assign(window, {
      contextsInUse: () => [...contexts].filter((context) => !context.isContextLost()).length,
    })
  })
  const inUse = () => page.evaluate<number>('window.contextsInUse()')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize(SMALLEST)
  await page.goto('/how-it-works')
  const main = page.getByRole('navigation', { name: 'Main' })
  for (let visit = 0; visit < 3; visit++) {
    await restsAt(page, '1.0')
    // The one that read the adapter's name is given back at once.
    expect(await inUse()).toBe(1)

    await main.getByRole('link', { name: 'Models' }).click()
    await expect(pictureOf(page)).toHaveCount(0)
    expect(await inUse()).toBe(0)
    await main.getByRole('link', { name: 'How it works' }).click()
  }
  expect(complaints.filter((text) => /context/i.test(text))).toEqual([])
})

// Contrast over the picture (design 18, #309). Only a browser draws what lies behind the words: a black
// piece in the light theme. Text on the panels is computed from their tokens (tokens.test.ts).

/** What small text needs against its background (WCAG 2.1, 1.4.3). */
const LEAST_CONTRAST = 4.5

/** The film's grain: so many of the pixels nearest to a text's colour do not count. */
const GRAIN_SHARE = 0.02

/** The red, green and blue of `0xRRGGBB`. */
const channelsOf = (rgb: number) => [rgb >> 16, (rgb >> 8) & 0xff, rgb & 0xff] as const

/** The relative luminance of a colour (WCAG 2.1). */
function luminanceOf([red, green, blue]: readonly [number, number, number]): number {
  const linear = (channel: number) => {
    const share = channel / 255
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
}

/**
 * The contrast of a text with the picture behind it, where the two are closest: its colour, as faint as the
 * boxes around it make it, against the pixels it covers while it is invisible.
 */
async function contrastOf(page: Page, text: Locator): Promise<number> {
  const { box, colour, opacity } = await text.evaluate((element) => {
    // The words alone: the edge of the pill or chip around them is no background of theirs.
    const words = document.createRange()
    words.selectNodeContents(element)
    const { x, y, width, height } = words.getBoundingClientRect()
    let shown = 1
    for (let part: Element | null = element; part !== null; part = part.parentElement)
      shown *= Number(getComputedStyle(part).opacity)
    // A canvas turns every way a style sheet writes a colour into red, green, blue and alpha.
    const context = document.createElement('canvas').getContext('2d')
    if (context === null) throw new Error('No 2D context')
    context.fillStyle = getComputedStyle(element).color
    context.fillRect(0, 0, 1, 1)
    const [red = 0, green = 0, blue = 0, alpha = 0] = context.getImageData(0, 0, 1, 1).data
    return {
      box: { x, y, width, height },
      colour: [red, green, blue] as const,
      opacity: (shown * alpha) / 255,
    }
  })
  const invisible = await page.addStyleTag({
    content: '* { -webkit-text-fill-color: transparent !important }',
  })
  const pixels = await pixelsOf(page, box)
  await invisible.evaluate((style) => {
    style.parentNode?.removeChild(style)
  })
  const contrasts = pixels.map((pixel) => {
    const [red, green, blue] = channelsOf(pixel)
    const mixed = (over: number, under: number) => over * opacity + under * (1 - opacity)
    const written = luminanceOf([
      mixed(colour[0], red),
      mixed(colour[1], green),
      mixed(colour[2], blue),
    ])
    const behind = luminanceOf([red, green, blue])
    return (Math.max(written, behind) + 0.05) / (Math.min(written, behind) + 0.05)
  })
  contrasts.sort((one, other) => one - other)
  return contrasts[Math.floor(contrasts.length * GRAIN_SHARE)] ?? 0
}

for (const { what, window, id, n, textIn } of [
  {
    what: 'the keys under the transport, over a black piece,',
    // Here the Bishop's foot reaches the words.
    window: { width: 1534, height: 911 },
    id: 'setup-asking',
    n: '2.2',
    textIn: (page: Page) => page.getByText('move the point · Esc closes'),
  },
  {
    what: 'the dimmed tokens of step 3.2',
    window: { width: 1440, height: 900 },
    id: 'model-weights',
    n: '3.2',
    textIn: (page: Page) =>
      page.getByRole('group', { name: 'The point carries' }).getByText('Position', { exact: true }),
  },
  {
    what: 'the small line under the Knight, in his shadow,',
    window: { width: 1440, height: 900 },
    id: 'tools-answer',
    n: '4.4',
    textIn: (page: Page) => page.getByText('Knight', { exact: true }),
  },
]) {
  test(`${what} can be read in the light theme`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize(window)
    await keepTheme(page, 'light')
    await page.goto(`/how-it-works/${id}`)
    await restsAt(page, n)
    // Software WebGL starts in the lighter mode, whose panels are solid: glass lets the picture through.
    const settings = page.getByRole('group', { name: 'Settings' })
    await settings.getByRole('button', { name: 'Lighter mode' }).click()
    await expect(settings.getByRole('button', { name: 'Full quality' })).toBeVisible()

    await expect.poll(() => contrastOf(page, textIn(page))).toBeGreaterThanOrEqual(LEAST_CONTRAST)
  })
}

test('"Technical details" is at least 28px high to aim at', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/how-it-works/model-arrive')
  await page.getByRole('button', { name: 'About this part' }).click()

  const box = await page.getByText('Technical details').boundingBox()

  expect(box?.height).toBeGreaterThanOrEqual(28)
})
