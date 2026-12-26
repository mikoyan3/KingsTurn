import { useQueries, useQueryClient, type QueryClient } from '@tanstack/react-query'
import {
  experimentResultsQuery,
  type Experiment,
  type ExperimentResults,
} from '@/features/experiments'

/** What the results of the chosen Agents' Experiments have reached. */
export type ResultsByExperiment =
  | { status: 'pending' }
  | { status: 'error'; message: string }
  | { status: 'success'; results: ReadonlyMap<string, ExperimentResults> }

/**
 * The results of each of `experiments` (`GET /api/experiments/{id}/results`, #31), which Compare
 * reads per Experiment because an Agent's results are computed there (research design §26). The
 * number of finished Games is part of the key, as on the Experiment screen, so newer Games are read.
 * The last results stay shown while that read loads and when it fails: `error` only when some were
 * never read.
 */
export function useResultsOf(experiments: readonly Experiment[]): ResultsByExperiment {
  const queryClient = useQueryClient()
  return useQueries({
    queries: experiments.map(({ id, games }) => ({
      ...experimentResultsQuery(id, games.finished),
      initialData: () => lastResultsOf(id, queryClient),
    })),
    combine: (queries): ResultsByExperiment => {
      const failed = queries.find((query) => query.isError && query.data === undefined)
      if (failed?.error) return { status: 'error', message: failed.error.message }
      if (queries.some((query) => query.data === undefined)) return { status: 'pending' }
      return {
        status: 'success',
        results: new Map(
          queries.flatMap((query, index) => {
            const experiment = experiments[index]
            return experiment && query.data ? [[experiment.id, query.data] as const] : []
          }),
        ),
      }
    },
  })
}

/** The results of an Experiment that were read last, for whatever number of finished Games. */
function lastResultsOf(
  experimentId: string,
  queryClient: QueryClient,
): ExperimentResults | undefined {
  return queryClient
    .getQueryCache()
    .findAll({ queryKey: experimentResultsQuery(experimentId).queryKey })
    .map(({ queryKey, state }) => ({ queryKey, readAt: state.dataUpdatedAt }))
    .sort((a, b) => b.readAt - a.readAt)
    .map(({ queryKey }) => queryClient.getQueryData<ExperimentResults>(queryKey))
    .find((results) => results !== undefined)
}
