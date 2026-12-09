import type { ReactElement } from 'react'
import type { Model } from '../api.ts'
import { formatPricePerMillion } from '@/shared/lib/format.ts'

/** The Model's current Price table entry; an unverified table is marked as such, in words. */
export function PriceCell({ price }: Readonly<{ price: Model['price'] }>): ReactElement {
  if (price === null) {
    return <span className="text-muted-foreground">No price: its costs are unknown</span>
  }
  const reasoning =
    price.reasoning_per_million === null
      ? ''
      : `, reasoning ${formatPricePerMillion(price.reasoning_per_million)}`
  return (
    <>
      <span className="tabular-nums">
        {formatPricePerMillion(price.input_per_million)} /{' '}
        {formatPricePerMillion(price.output_per_million)}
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
