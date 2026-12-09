import type { ReactElement } from 'react'
import { Link } from 'react-router'
import { useExperiments } from './api.ts'
import { experimentColumns } from './components/experimentColumns.tsx'
import { DataTable } from '@/shared/components/DataTable.tsx'
import { Page } from '@/shared/components/Page.tsx'
import { buttonVariants } from '@/shared/ui/button.tsx'

/**
 * Home: the Experiments (product design §2, #30), each with its Agents, Game count, spend against
 * its Spending cap and Experiment status, and the way to create a new one.
 */
export function ExperimentsPage(): ReactElement {
  const experiments = useExperiments()

  return (
    <Page title="Experiments">
      <div>
        <Link to="/experiments/new" className={buttonVariants({ variant: 'default' })}>
          New Experiment
        </Link>
      </div>
      {experiments.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading the Experiments…
        </p>
      )}
      {experiments.isError && (
        <p role="alert" className="text-sm text-destructive">
          {`The Experiments could not be loaded: ${experiments.error.message}`}
        </p>
      )}
      {experiments.data?.length === 0 && (
        <p role="status" className="text-sm text-muted-foreground">
          There are no Experiments yet. Create one to start playing Games.
        </p>
      )}
      {experiments.data && experiments.data.length > 0 && (
        <DataTable label="Experiments" columns={experimentColumns} data={experiments.data} />
      )}
    </Page>
  )
}
