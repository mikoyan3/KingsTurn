import { useMemo, type ReactElement } from 'react'
import { useSpending, type Spending } from './api.ts'
import { experimentSpendColumns, modelSpendColumns } from './components/spendColumns.tsx'
import { DataTable } from '@/shared/components/DataTable.tsx'
import { Page } from '@/shared/components/Page.tsx'
import { formatNumber, formatShare, formatSpend, formatUsd } from '@/shared/lib/format.ts'

/**
 * Where the credit went (product design §2, #33): the global spend against the global Spending
 * cap, broken down by Experiment (each against its own cap) and by Model, with the Price table
 * the costs were priced with. Every amount is the API's sum of the stored model calls.
 */
export function SpendingPage(): ReactElement {
  const spending = useSpending()
  return (
    <Page title="Spending">
      {spending.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the spending…
        </p>
      )}
      {spending.isError && (
        <p role="alert" className="text-sm text-destructive">
          {`The spending could not be loaded: ${spending.error.message}`}
        </p>
      )}
      {spending.data && <SpendingBreakdown spending={spending.data} />}
    </Page>
  )
}

function SpendingBreakdown({ spending }: Readonly<{ spending: Spending }>): ReactElement {
  const spend = Number(spending.spend_usd)
  const cap = Number(spending.cap_usd)
  const modelColumns = useMemo(() => modelSpendColumns(spend), [spend])
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <p className="text-lg font-medium tabular-nums">
          {`${formatSpend(spend)} spent of the ${formatUsd(cap)} global Spending cap ` +
            `(${formatShare(spend, cap)})`}
        </p>
        <p className="text-sm text-muted-foreground">{priceTableLine(spending)}</p>
        {spending.models
          .filter((model) => model.unpriced_model_calls > 0)
          .map((model) => (
            <p key={model.model} className="text-sm text-muted-foreground">
              {`${formatNumber(model.unpriced_model_calls)} model calls of ${model.model} had ` +
                'no price: their cost is not counted.'}
            </p>
          ))}
      </div>
      <section className="flex flex-col gap-2">
        <h2 className="text-base font-medium">By Experiment</h2>
        <DataTable
          label="Spend by Experiment"
          columns={experimentSpendColumns}
          data={spending.experiments}
        />
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-base font-medium">By Model</h2>
        {spending.models.length === 0 ? (
          <p className="text-sm text-muted-foreground">No Model has played yet.</p>
        ) : (
          <DataTable label="Spend by Model" columns={modelColumns} data={spending.models} />
        )}
      </section>
    </div>
  )
}

/** The current Price table, and the older ones too if stored costs used them. */
function priceTableLine(spending: Spending): string {
  const current = `Costs priced with Price table ${spending.price_table_version}`
  const older = spending.recorded_price_table_versions.filter(
    (version) => version !== spending.price_table_version,
  )
  return older.length === 0 ? current : `${current}; earlier costs with ${older.join(', ')}`
}
