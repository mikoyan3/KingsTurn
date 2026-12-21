// The functions given to `page.evaluate` run in the browser, so they use the DOM's types.
/// <reference lib="dom" />
import { expect, test, type Page } from '@playwright/test'

// The top bar with the "How it works" link (design 3.2, #293). With seven links and their names it
// needs 1,157px while the Game queue is idle and 1,255px with its widest status ("Stopped · 12
// queued"); a page that scrolls takes 15px more for its scroll bar. So the names show from 1280px up
// and hide below it. The page in words is taller than the window, so it has that bar.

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
  // Headless Chromium hides scroll bars, so the bar's own width is measured and a classic 15px
  // scroll bar added: the names must fit in a browser that shows one too.
  expect((await barNeeds(page)) + 15).toBeLessThanOrEqual(1280)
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

/** Opens the page in a theme, as the theme switch keeps it, and waits for the picture to rest. */
async function openPicture(page: Page, theme: 'dark' | 'light'): Promise<void> {
  await page.addInitScript((choice) => {
    localStorage.setItem('kingsturn-theme', choice)
  }, theme)
  await page.goto('/how-it-works')
  await expect(page.locator('[data-how-it-works]')).toHaveAttribute('data-picture', 'still')
}

/**
 * How many colours a region of the window shows. A screenshot, not the canvas itself: a WebGL
 * canvas keeps no picture between frames. The region is right of the panel and below the settings.
 */
async function coloursRight(page: Page): Promise<number> {
  const viewport = page.viewportSize()
  if (viewport === null) throw new Error('No viewport')
  const clip = { x: viewport.width - 420, y: 140, width: 300, height: 300 }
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
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    const colours = new Set<number>()
    for (let i = 0; i < pixels.length; i += 4) {
      colours.add(((pixels[i] ?? 0) << 16) | ((pixels[i + 1] ?? 0) << 8) | (pixels[i + 2] ?? 0))
    }
    return colours.size
  }, png)
}

for (const theme of ['dark', 'light'] as const) {
  test(`the picture is drawn in the ${theme} theme and no error is logged`, async ({ page }) => {
    const errors = errorsOf(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await openPicture(page, theme)

    await expect(page.locator('[data-how-it-works]')).toHaveAttribute('data-full-window', '')
    await expect(page.locator('canvas')).toHaveCount(1)
    // The sky's gradient, its glows and the film's grain: never one colour.
    expect(await coloursRight(page)).toBeGreaterThan(16)
    expect(errors).toEqual([])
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
  await expect(page.locator('[data-how-it-works]')).not.toHaveAttribute('data-picture')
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
  await page.addInitScript(() => {
    localStorage.setItem('kingsturn-theme', 'dark')
  })
  await page.goto('/how-it-works/model-weights')
  await expect(page.locator('[data-how-it-works]')).toHaveAttribute('data-picture', 'still')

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
