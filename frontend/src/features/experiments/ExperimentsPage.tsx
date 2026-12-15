import type { ReactElement } from 'react'
import { Link } from 'react-router'
import { useExperiments } from './api.ts'
import { experimentColumns } from './components/experimentColumns.tsx'
import { DataTable } from '@/shared/components/DataTable.tsx'
import { LoadError } from '@/shared/components/LoadError.tsx'
import { Page } from '@/shared/components/Page.tsx'
import { buttonVariants } from '@/shared/ui/button.tsx'

/**
 * The Experiments (product design §2, #30), each with its Agents, Game count, spend against
 * its Spending cap and Experiment status. "New experiment" is the main button beside the title, as on
 * the AI setups page; the table sits in one glass panel (research design §33, review section O).
 */
export function ExperimentsPage(): ReactElement {
  const experiments = useExperiments()

  return (
    <Page
      title="Experiments"
      action={
        <Link to="/experiments/new" className={buttonVariants()}>
          New experiment
        </Link>
      }
    >
      {experiments.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the experiments…
        </p>
      )}
      {experiments.isError && (
        <LoadError what="The experiments" reason={experiments.error.message} />
      )}
      {experiments.data?.length === 0 && (
        <p role="status" className="text-sm text-muted-foreground">
          There are no experiments yet.{' '}
          <Link
            to="/experiments/new"
            className="font-medium text-foreground underline underline-offset-4 focus-outline"
          >
            Create an experiment
          </Link>{' '}
          to start playing games.
        </p>
      )}
      {experiments.data && experiments.data.length > 0 && (
        <div className="glass-panel min-w-0 p-5.5">
          <DataTable label="Experiments" columns={experimentColumns} data={experiments.data} />
        </div>
      )}
    </Page>
  )
}
