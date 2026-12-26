import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query'
import { z } from 'zod'
import { getJson, sendJson } from '@/shared/api/client.ts'
import {
  zExperimentCostResponse,
  zExperimentGameResponse,
  zExperimentResponse,
  zExperimentResultsResponse,
  zQueuedGamesResponse,
  zSpendEstimateResponse,
  type ExperimentCostResponse,
  type ExperimentGameResponse,
  type ExperimentResponse,
  type ExperimentResultsResponse,
  type NewExperimentEstimateRequest,
  type NewExperimentRequest,
  type QueueGamePairsRequest,
  type QueuedGamesResponse,
  type SpendEstimateResponse,
} from '@/shared/api/contract.ts'
import { QUEUE_KEY } from '@/features/queue'

/**
 * An Experiment with its Agents, its Games counted by status, its spend so far against its
 * Spending cap and its Experiment status (`new`, `active`, `idle`), typed by the generated API
 * contract (ADR-0030). Served by `GET /api/experiments` and `GET /api/experiments/{id}`.
 */
export type Experiment = ExperimentResponse
/** One Game of an Experiment's Games list (`GET /api/experiments/{id}/games`). */
export type ExperimentGame = ExperimentGameResponse
/** A pre-start estimate against the Experiment's and the global Spending cap (#27). */
export type SpendEstimate = SpendEstimateResponse
export type NewExperiment = NewExperimentRequest
export type NewExperimentEstimate = NewExperimentEstimateRequest
export type QueuePairs = QueueGamePairsRequest
/** The leaderboard (best Rating first) and head-to-head cells of an Experiment (#31). */
export type ExperimentResults = ExperimentResultsResponse
export type LeaderboardRow = ExperimentResults['leaderboard'][number]
/** The Experiment's spend against its cap, by Agent, by Game and per Move (#33). */
export type ExperimentCost = ExperimentCostResponse
export type AgentCost = ExperimentCost['agents'][number]
export type GameCost = ExperimentCost['games'][number]

const EXPERIMENTS_KEY = ['experiments'] as const

/** How often an `active` Experiment and its Games are re-read (product design §3: 2–3 s). */
export const EXPERIMENT_POLL_MS = 3000

const zExperiments = z.array(zExperimentResponse).readonly()
const zExperimentGames = z.array(zExperimentGameResponse).readonly()

function experimentPath(experimentId: string): string {
  return `/api/experiments/${encodeURIComponent(experimentId)}`
}

/** The URL that downloads the Experiment's Export bundle, a zip for the thesis analysis (#34). */
export function exportBundleUrl(experimentId: string): string {
  return `${experimentPath(experimentId)}/export`
}

/** Every Experiment with its Agents and their Harness versions (which carry the Turn budget). */
export function useExperiments(): UseQueryResult<readonly Experiment[]> {
  return useQuery({
    queryKey: EXPERIMENTS_KEY,
    queryFn: ({ signal }) => getJson('/api/experiments', zExperiments, signal),
  })
}

/**
 * The Experiments for Home (#214). Their Games' counts change when the running Game does, so that
 * Game is part of the key instead of a poll: the list is read again when a Game starts or ends, and
 * the last one stays shown while that read loads. `lastRunning` keeps "nothing runs" after a Game
 * apart from before it, so the counts never go back to the older list.
 */
export function useExperimentsAfter(
  running: string | null,
  lastRunning: string | null,
): UseQueryResult<readonly Experiment[]> {
  return useQuery({
    queryKey: [...EXPERIMENTS_KEY, 'home', running, lastRunning],
    queryFn: ({ signal }) => getJson('/api/experiments', zExperiments, signal),
    placeholderData: keepPreviousData,
  })
}

/** One Experiment, as the list shows it. */
export function useExperiment(experimentId: string): UseQueryResult<Experiment> {
  return useQuery({
    queryKey: [...EXPERIMENTS_KEY, experimentId],
    queryFn: ({ signal }) => getJson(experimentPath(experimentId), zExperimentResponse, signal),
    refetchInterval: ({ state }) => (state.data?.status === 'active' ? EXPERIMENT_POLL_MS : false),
  })
}

/**
 * The Experiment's Games, in the order the worker plays them. Re-read every
 * {@link EXPERIMENT_POLL_MS} while `isLive` (the Experiment is `active`), so statuses and results
 * follow the worker; then every {@link RESULTS_POLL_MS} while a finished Game awaits the Referee,
 * whose judgement the list carries (#217). Otherwise only on window focus, so the scale-to-zero API
 * can sleep. `isLive` is part of the key, so the list is read once more when the last Game ends, as
 * the cost is.
 */
export function useExperimentGames(
  experimentId: string,
  isLive: boolean,
): UseQueryResult<readonly ExperimentGame[]> {
  return useQuery({
    queryKey: [...EXPERIMENTS_KEY, experimentId, 'games', isLive],
    queryFn: ({ signal }) =>
      getJson(`${experimentPath(experimentId)}/games`, zExperimentGames, signal),
    refetchInterval: ({ state }) => {
      if (isLive) return EXPERIMENT_POLL_MS
      return state.data?.some(awaitsReferee) ? RESULTS_POLL_MS : false
    },
    placeholderData: keepPreviousData,
  })
}

/** Whether the Referee has yet to judge this Game, which has a result. */
export function awaitsReferee({ status, winning_chances }: ExperimentGame): boolean {
  return status === 'finished' && winning_chances === null
}

/**
 * How often the results are re-read while a finished Game awaits its Evaluation set. Slower than the
 * Games list: the Referee needs minutes for a Game.
 */
export const RESULTS_POLL_MS = 10_000

type ResultsQuery = Readonly<{
  queryKey: readonly (string | number | boolean)[]
  queryFn: (context: Readonly<{ signal: AbortSignal }>) => Promise<ExperimentResults>
}>

/**
 * The read of an Experiment's results (`GET /api/experiments/{id}/results`, #31), under a key that
 * ends in `readAgainOn`: what makes them be read again.
 */
export function experimentResultsQuery(
  experimentId: string,
  ...readAgainOn: readonly (string | number | boolean)[]
): ResultsQuery {
  return {
    queryKey: [...EXPERIMENTS_KEY, experimentId, 'results', ...readAgainOn],
    queryFn: ({ signal }) =>
      getJson(`${experimentPath(experimentId)}/results`, zExperimentResultsResponse, signal),
  }
}

/**
 * The Experiment's leaderboard and head-to-head records, computed from its finished Games, so not
 * asked for before there is one. Their number is part of the key: the results are read again when
 * another Game has finished, and the last ones stay shown while that read loads. Re-read every {@link RESULTS_POLL_MS} only while a finished Game still
 * awaits its Evaluation set, which the worker stores after the Game ends: the Experiment may
 * already be `idle` by then. Also after a failed read, which nothing else would repeat.
 */
export function useExperimentResults({ id, games }: Experiment): UseQueryResult<ExperimentResults> {
  return useQuery({
    ...experimentResultsQuery(id, games.finished),
    enabled: games.finished > 0,
    placeholderData: keepPreviousData,
    refetchInterval: ({ state }) =>
      state.status === 'error' || (state.data?.games_awaiting_evaluation ?? 0) > 0
        ? RESULTS_POLL_MS
        : false,
  })
}

/** One pairing's record, from `agent_id`'s view. */
export type HeadToHead = ExperimentResults['head_to_head'][number]

/**
 * The record of one Agent against another in the Experiment, for the Game viewer's scoreboard
 * (#212); `undefined` as `data` before it has loaded, `null` before the two have finished a Game.
 *
 * It never polls: while a Game is watched, only its own end changes the score in view.
 * `hasGameEnded` is part of the key, so the results are read once more when the Game ends; the last
 * score stays shown while that read loads.
 */
export function useHeadToHead(
  experimentId: string,
  agentId: string,
  opponentId: string,
  hasGameEnded: boolean,
): UseQueryResult<HeadToHead | null> {
  return useQuery({
    ...experimentResultsQuery(experimentId, 'head-to-head', hasGameEnded),
    select: (results) =>
      results.head_to_head.find(
        (cell) => cell.agent_id === agentId && cell.opponent_id === opponentId,
      ) ?? null,
    placeholderData: keepPreviousData,
  })
}

/**
 * The results behind an Experiment's score on Home (#214), not asked for before it has a finished
 * Game. It never polls: the number of finished Games is part of the key, so the results are read
 * again when another Game has finished, and the last score stays shown while that read loads.
 */
export function useStanding({ id, games }: Experiment): UseQueryResult<ExperimentResults> {
  return useQuery({
    ...experimentResultsQuery(id, games.finished),
    enabled: games.finished > 0,
    placeholderData: keepPreviousData,
  })
}

/**
 * The Experiment's spend against its Spending cap, by Agent, by Game and per Move
 * (`GET /api/experiments/{id}/cost`, #33). Re-read every {@link EXPERIMENT_POLL_MS} while `isLive`
 * (the Experiment is `active`), as the Games list is: each stored Turn adds to it. `isLive` is part
 * of the key, so the cost is read once more when the Experiment stops being active: the read that
 * ran alongside that change may have missed the last Game's final Turns. The new key starts with the
 * last cost, which stays shown while that read loads and when it fails; after a failure it is tried
 * again every {@link RESULTS_POLL_MS}, so that a cost without the last Turns does not stay.
 */
export function useExperimentCost(
  experimentId: string,
  isLive: boolean,
): UseQueryResult<ExperimentCost> {
  const queryClient = useQueryClient()
  const costKey = (whileLive: boolean) => [...EXPERIMENTS_KEY, experimentId, 'cost', whileLive]
  return useQuery({
    queryKey: costKey(isLive),
    queryFn: ({ signal }) =>
      getJson(`${experimentPath(experimentId)}/cost`, zExperimentCostResponse, signal),
    refetchInterval: ({ state }) => {
      if (isLive) return EXPERIMENT_POLL_MS
      return state.status === 'error' && state.data !== undefined ? RESULTS_POLL_MS : false
    },
    initialData: () => queryClient.getQueryData<ExperimentCost>(costKey(!isLive)),
  })
}

/** `POST /api/experiments`: create an Experiment, reusing or creating its Agents. */
export function useCreateExperiment(): UseMutationResult<Experiment, Error, NewExperiment> {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (experiment: NewExperiment) =>
      sendJson('POST', '/api/experiments', experiment, zExperimentResponse),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: EXPERIMENTS_KEY }),
  })
}

/**
 * The pre-start estimate of an Experiment not yet created: a round-robin of `pairs` Game pairs
 * (`POST /api/experiments/estimate`, which stores nothing). Not asked while `plan` is `null` (the
 * form is not yet valid); the last estimate stays shown while a changed one loads.
 */
export function useNewExperimentEstimate(
  plan: NewExperimentEstimate | null,
): UseQueryResult<SpendEstimate> {
  return useQuery({
    queryKey: ['experiment-estimate', plan],
    queryFn: () => sendJson('POST', '/api/experiments/estimate', plan, zSpendEstimateResponse),
    enabled: plan !== null,
    placeholderData: keepPreviousData,
  })
}

/** The pre-start estimate of queueing Game pairs in an existing Experiment (#27). */
export function usePairsEstimate(
  experimentId: string,
  plan: QueuePairs | null,
): UseQueryResult<SpendEstimate> {
  return useQuery({
    queryKey: [...EXPERIMENTS_KEY, experimentId, 'estimate', plan],
    queryFn: () =>
      sendJson(
        'POST',
        `${experimentPath(experimentId)}/game-pairs/estimate`,
        plan,
        zSpendEstimateResponse,
      ),
    enabled: plan !== null,
    placeholderData: keepPreviousData,
  })
}

/** `POST /api/experiments/{id}/game-pairs`: queue Game pairs; the lists and the queue re-read. */
export function useQueuePairs(
  experimentId: string,
): UseMutationResult<QueuedGamesResponse, Error, QueuePairs> {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (plan: QueuePairs) =>
      sendJson('POST', `${experimentPath(experimentId)}/game-pairs`, plan, zQueuedGamesResponse),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: EXPERIMENTS_KEY }),
        queryClient.invalidateQueries({ queryKey: QUEUE_KEY }),
      ])
    },
  })
}
