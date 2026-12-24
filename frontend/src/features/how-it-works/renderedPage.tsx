// The "How it works" page as its tests see it: rendered through the whole App, and read by role.
import { QueryClient } from '@tanstack/react-query'
import { render, screen, within, type RenderResult } from '@testing-library/react'
import { App } from '@/app/App.tsx'
import { nth } from '@/test/nth.ts'

export function renderAt(path: string): RenderResult {
  window.history.pushState({}, '', path)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<App queryClient={queryClient} />)
}

/** The step panel: the region named by the step's title. */
export function panel(): HTMLElement {
  return screen.getByRole('region', { name: /^\d\.\d / })
}

/** The step the panel shows, as "3.1 Cut into tokens". */
export function shownStep(): string {
  return within(panel()).getByRole('heading', { level: 2 }).textContent.replace(/\s+/g, ' ').trim()
}

/** The rows of the table in `block`, cell by cell; the heading row is left out. */
export function tableRows(block: HTMLElement): string[][] {
  return within(block)
    .getAllByRole('row')
    .map((row) =>
      within(row)
        .queryAllByRole('cell')
        .map((cell) => cell.textContent),
    )
    .filter((cells) => cells.length > 0)
}

/** The pairs of names and values in `block`, as "name value". */
export function pairs(block: HTMLElement): string[] {
  const values = within(block).getAllByRole('definition')
  return within(block)
    .getAllByRole('term')
    .map((name, index) => `${name.textContent} ${nth(values, index).textContent}`)
}
