import type { ReactElement } from 'react'
import type { Model } from '../api.ts'
import { formatDate } from '@/shared/lib/format.ts'

/** The model-access check result in words, with the date of the run. */
function accessCheckText(check: Model['access_check']): string {
  if (check === null) return 'Not checked'
  const when = `(${formatDate(check.checked_on)})`
  if (!check.reachable) return `Not reachable ${when}`
  return check.native_tool_calls
    ? `Reachable, native tool calls work ${when}`
    : `Reachable, no native tool calls ${when}`
}

/** The Model's current Price table entry; an unverified table is marked as such, in words. */
function PriceCell({ price }: Readonly<{ price: Model['price'] }>): ReactElement {
  if (price === null) {
    return <span className="text-muted-foreground">No price: its costs are unknown</span>
  }
  const reasoning =
    price.reasoning_per_million === null ? '' : `, reasoning $${price.reasoning_per_million}`
  return (
    <>
      <span className="tabular-nums">
        ${price.input_per_million} / ${price.output_per_million}
        {reasoning}
      </span>{' '}
      <span className="block text-xs text-muted-foreground">
        Price table {price.price_table_version}
        {!price.verified && (
          <>
            , <strong className="font-medium text-foreground">unverified</strong>
          </>
        )}
      </span>
    </>
  )
}

/**
 * The lineup as a table, in the API's order. A handful of rows with nothing to sort, so a plain
 * table rather than a TanStack data table.
 */
export function ModelLineupTable({ models }: Readonly<{ models: readonly Model[] }>): ReactElement {
  return (
    <table
      aria-label="Model lineup"
      className="w-full border-collapse text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_th]:px-3 [&_th]:py-2 [&_th]:align-top"
    >
      <thead className="border-b text-muted-foreground">
        <tr>
          <th scope="col" className="font-medium">
            Deployment
          </th>
          <th scope="col" className="font-medium">
            Family
          </th>
          <th scope="col" className="font-medium">
            Tier
          </th>
          <th scope="col" className="font-medium">
            Reasoning
          </th>
          <th scope="col" className="font-medium">
            Tool-call protocols
          </th>
          <th scope="col" className="font-medium">
            Model-access check
          </th>
          <th scope="col" className="font-medium">
            Price per 1M tokens (in / out)
          </th>
        </tr>
      </thead>
      <tbody>
        {models.map((model) => (
          <tr key={model.deployment} className="border-b last:border-b-0">
            <th scope="row" className="font-mono font-normal">
              {model.deployment}
            </th>
            <td>{model.family}</td>
            <td className="tabular-nums">{model.tier}</td>
            <td>{model.reasoning ? 'Yes' : 'No'}</td>
            <td>{model.protocols.join(', ')}</td>
            <td>{accessCheckText(model.access_check)}</td>
            <td>
              <PriceCell price={model.price} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
