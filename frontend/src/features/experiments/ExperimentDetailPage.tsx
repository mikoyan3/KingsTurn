import { lazy, Suspense, type ReactElement } from 'react'
import { useParams } from 'react-router'
import { exportBundleUrl, useExperiment, useExperimentGames, type Experiment } from './api.ts'
import { agentColumns } from './components/agentColumns.tsx'
import { gameColumns } from './components/gameColumns.tsx'
import { QueuePairsForm } from './components/QueuePairsForm.tsx'
import { CostTab } from './components/CostTab.tsx'
import { gameCount, statusLabel } from './status.ts'
import { DataTable } from '@/shared/components/DataTable.tsx'
import { Page } from '@/shared/components/Page.tsx'
import { ScreenErrorBoundary } from '@/shared/components/ScreenErrorBoundary.tsx'
import { formatNumber, formatSpend, formatUsd } from '@/shared/lib/format.ts'
import { cn } from '@/shared/lib/utils.ts'
import { buttonVariants } from '@/shared/ui/button.tsx'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs.tsx'

// The Results tab brings Recharts: load it only when the tab is opened, so no other page downloads
// the chart library (#214).
const ResultsTab = lazy(() =>
  import('./components/ResultsTab.tsx').then((module) => ({ default: module.ResultsTab })),
)

/**
 * The main working screen (product design §2, #30): one Experiment, its spend against its
 * Spending cap, and the tabs Agents, Games (the list, and queueing Game pairs), Results and Cost.
 * The Cost tab shows where its spend went (#33).
 */
export function ExperimentDetailPage(): ReactElement {
  const { experimentId = '' } = useParams()
  const experiment = useExperiment(experimentId)

  if (!experiment.isSuccess) {
    return (
      <Page title="Experiment">
        {experiment.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {`The Experiment could not be loaded: ${experiment.error.message}`}
          </p>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            Loading the Experiment…
          </p>
        )}
      </Page>
    )
  }
  const shown = experiment.data
  return (
    <Page title={shown.name}>
      <p className="text-sm text-muted-foreground tabular-nums">
        {`${statusLabel(shown.status)} · ${formatNumber(gameCount(shown.games))} Games · ` +
          `Opening suite ${shown.opening_suite} · Spend ` +
          `${formatSpend(Number(shown.spend_usd))} of ${formatUsd(Number(shown.spending_cap_usd))}`}
      </p>
      <a
        href={exportBundleUrl(shown.id)}
        download
        className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'self-start')}
      >
        Download Export bundle
      </a>
      <Tabs defaultValue="agents">
        <TabsList>
          <TabsTrigger value="agents">Agents</TabsTrigger>
          <TabsTrigger value="games">Games</TabsTrigger>
          <TabsTrigger value="results">Results</TabsTrigger>
          <TabsTrigger value="cost">Cost</TabsTrigger>
        </TabsList>
        <TabsContent value="agents">
          <DataTable label="Agents" columns={agentColumns} data={shown.agents} />
        </TabsContent>
        <TabsContent value="games" className="flex flex-col gap-4">
          <QueuePairsForm experiment={shown} />
          <GamesList experiment={shown} />
        </TabsContent>
        <TabsContent value="results">
          <ScreenErrorBoundary what="the results">
            <Suspense
              fallback={
                <p role="status" className="text-sm text-muted-foreground">
                  Loading the results…
                </p>
              }
            >
              <ResultsTab experiment={shown} />
            </Suspense>
          </ScreenErrorBoundary>
        </TabsContent>
        <TabsContent value="cost">
          <CostTab experiment={shown} />
        </TabsContent>
      </Tabs>
    </Page>
  )
}

function GamesList({ experiment }: Readonly<{ experiment: Experiment }>): ReactElement {
  const games = useExperimentGames(experiment.id, experiment.status === 'active')
  if (games.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {`The Games could not be loaded: ${games.error.message}`}
      </p>
    )
  }
  if (!games.data) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Loading the Games…
      </p>
    )
  }
  if (games.data.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No Games yet. Queue Game pairs above to start.
      </p>
    )
  }
  return <DataTable label="Games" columns={gameColumns} data={games.data} />
}
