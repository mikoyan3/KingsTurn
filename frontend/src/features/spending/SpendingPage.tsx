import type { ReactElement } from 'react'
import { useSpending, type Spending } from './api.ts'
import { ExperimentSpendPane, ModelSpendPane } from './components/SpendPanes.tsx'
import { LoadError } from '@/shared/components/LoadError.tsx'
import { Page } from '@/shared/components/Page.tsx'
import { SpendMeter } from '@/shared/components/SpendMeter.tsx'
import { Warning } from '@/shared/components/Warning.tsx'
import { formatNumber, formatShare, formatSpend, formatUsd } from '@/shared/lib/format.ts'
import { modelName } from '@/shared/lib/modelNames.ts'

/**
 * Where the credit went (product design §2, #33), in Final mix's patterns (research design §33.18): the
 * global spend against the global Spending cap on a meter, the Price table the costs were priced with
 * and the unpriced model calls in a warning box; then the spend by Experiment (each against its own cap)
 * and by Model (its share of the spend). Every amount is the API's sum of the stored model calls, and
 * every number is in text beside its meter or bar.
 */
export function SpendingPage(): ReactElement {
  const spending = useSpending()
  return (
    <Page title="Spending" subtitle="Where the credit went.">
      {spending.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the spending…
        </p>
      )}
      {spending.isError && <LoadError what="The spending" reason={spending.error.message} />}
      {spending.data && <SpendingBreakdown spending={spending.data} />}
    </Page>
  )
}

function SpendingBreakdown({ spending }: Readonly<{ spending: Spending }>): ReactElement {
  const spend = Number(spending.spend_usd)
  const cap = Number(spending.cap_usd)
  const unpriced = spending.models.filter((model) => model.unpriced_model_calls > 0)
  return (
    <>
      <section aria-label="Global spend" className="glass-panel flex flex-col gap-3 p-5.5">
        <p className="text-lg font-medium tabular-nums">
          {`${formatSpend(spend)} of the ${formatUsd(cap)} spending cap (${formatShare(spend, cap)})`}
        </p>
        <SpendMeter spend={spend} cap={cap} size="full" />
        <p className="text-sm text-muted-foreground">{priceTableLine(spending)}</p>
        {unpriced.length > 0 && (
          <Warning>
            {unpriced.map((model) => (
              <p key={model.model}>
                {`${formatNumber(model.unpriced_model_calls)} ` +
                  `${model.unpriced_model_calls === 1 ? 'model call' : 'model calls'} of ${modelName(model)} had ` +
                  'no price: their cost is not counted.'}
              </p>
            ))}
          </Warning>
        )}
      </section>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <ExperimentSpendPane experiments={spending.experiments} />
        <ModelSpendPane models={spending.models} totalUsd={spend} />
      </div>
    </>
  )
}

/** The current Price table, and the older ones too if stored costs used them. */
function priceTableLine(spending: Spending): string {
  const current = `Costs priced with price table ${spending.price_table_version}`
  const older = spending.recorded_price_table_versions.filter(
    (version) => version !== spending.price_table_version,
  )
  return older.length === 0 ? current : `${current}; earlier costs with ${older.join(', ')}`
}
