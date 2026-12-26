import { useQueries } from '@tanstack/react-query'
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
 * Results that a later read could not renew stay shown: `error` only when some were never read.
 */
export function useResultsOf(experiments: readonly Experiment[]): ResultsByExperiment {
  return useQueries({
    queries: experiments.map(({ id, games }) => experimentResultsQuery(id, games.finished)),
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
