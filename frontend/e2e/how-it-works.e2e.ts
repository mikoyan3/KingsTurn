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
