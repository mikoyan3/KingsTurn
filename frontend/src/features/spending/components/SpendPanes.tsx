import { useId, type ReactElement, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { ExperimentSpend, ModelSpend } from '../api.ts'
import { ModelBadge } from '@/shared/components/ModelBadge.tsx'
import { ModelName } from '@/shared/components/ModelName.tsx'
import { SpendMeter } from '@/shared/components/SpendMeter.tsx'
import { formatNumber, formatShare, formatSpend, formatUsd } from '@/shared/lib/format.ts'
import { agentFill } from '@/shared/lib/modelColours.ts'

/**
 * "By experiment" (research design §33.18): each Experiment by name, a link to it, with the cost tile's
 * 10px meter against its own Spending cap and the same numbers in text.
 */
export function ExperimentSpendPane({
  experiments,
}: Readonly<{ experiments: readonly ExperimentSpend[] }>): ReactElement {
  return (
    <Pane title="By experiment">
      {experiments.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          There are no experiments yet, so nothing has been spent.{' '}
          <Link
            to="/experiments/new"
            className="font-medium text-foreground underline underline-offset-4 focus-outline"
          >
            Create an experiment
          </Link>{' '}
          to start playing games.
        </p>
      ) : (
        <ul aria-label="Spend by experiment" className="flex flex-col">
          {experiments.map((experiment) => {
            const spend = Number(experiment.spend_usd)
            const cap = Number(experiment.spending_cap_usd)
            return (
              <li
                key={experiment.id}
                className="flex flex-col gap-2 border-t border-glass-border py-2.25"
              >
                <Link
                  to={`/experiments/${experiment.id}`}
                  className="w-fit font-medium wrap-anywhere underline-offset-4 hover:underline focus-outline"
                >
                  {experiment.name}
                </Link>
                <SpendMeter spend={spend} cap={cap} />
                <span className="text-sm text-muted-foreground tabular-nums">
                  {`${formatSpend(spend)} of ${formatUsd(cap)} (${formatShare(spend, cap)})`}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </Pane>
  )
}

/**
 * "By model" (research design §33.18): Compare's bar rows, one per Model: its badge and display name, a
 * bar of its share of the global spend in the Model's fill, the amount with that share, and its model calls.
 */
export function ModelSpendPane({
  models,
  totalUsd,
}: Readonly<{ models: readonly ModelSpend[]; totalUsd: number }>): ReactElement {
  return (
    <Pane title="By model">
      {models.length === 0 ? (
        <p className="text-sm text-muted-foreground">No model has played yet.</p>
      ) : (
        <ul
          aria-label="Spend by model"
          className="grid grid-cols-[minmax(0,11rem)_1fr_auto_auto] items-center gap-x-3 tabular-nums"
        >
          {models.map((model) => {
            const spend = Number(model.spend_usd)
            const share = totalUsd === 0 ? 0 : Math.min(1, spend / totalUsd)
            return (
              <li
                key={model.model}
                className="col-span-4 grid grid-cols-subgrid items-center border-t border-glass-border py-2.25"
              >
                <span className="flex min-w-0 items-center gap-2 text-sm">
                  <ModelBadge model={model} className="size-7 rounded-[9px] text-sm" />
                  <span className="min-w-0 wrap-anywhere">
                    <ModelName model={model} />
                  </span>
                </span>
                <span aria-hidden="true" className="h-3">
                  <span
                    className="block h-3 min-w-0.5 origin-left animate-grow-x rounded-r-[4px] motion-reduce:animate-none"
                    style={{
                      width: `${String(share * 100)}%`,
                      backgroundColor: agentFill({ id: model.model, model: model.model }, []).fill,
                    }}
                  />
                </span>
                <span className="text-sm">
                  {`${formatSpend(spend)} (${formatShare(spend, totalUsd)})`}
                </span>
                <span className="text-sm text-muted-foreground">
                  {`${formatNumber(model.model_calls)} ${model.model_calls === 1 ? 'model call' : 'model calls'}`}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </Pane>
  )
}

/** A pane of the Spending page: a glass panel named by its h2. */
function Pane({ title, children }: Readonly<{ title: string; children: ReactNode }>): ReactElement {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="glass-panel flex min-w-0 flex-col gap-3 p-5.5">
      <h2 id={headingId} className="font-heading text-2xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  )
}
