import { screen, within } from '@testing-library/react'
import { nth } from '@/shared/lib/nth.ts'

/**
 * Each body row of the table named `name` (a `DataTable` with a row-header column), as its
 * cells' text by column header, in the order shown. Waits for the table to appear.
 */
export async function tableRows(name: string): Promise<Record<string, string>[]> {
  const table = await screen.findByRole('table', { name })
  const headers = within(table)
    .getAllByRole('columnheader')
    .map((header) => header.textContent)
  return within(table)
    .getAllByRole('rowheader')
    .map((rowHeader) => {
      const row = rowHeader.closest('tr')
      if (row === null) throw new Error(`A row header outside a row in ${name}`)
      const cells = [rowHeader, ...within(row).getAllByRole('cell')].map((cell) => cell.textContent)
      return Object.fromEntries(headers.map((header, i) => [header, nth(cells, i)]))
    })
}
