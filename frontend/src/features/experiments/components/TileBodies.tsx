/** What each tile shows in the overview (#215): a glance at its topic, without any chart library. */
import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactElement, ReactNode } from 'react'
import { Link } from 'react-router'
import type { Experiment, ExperimentGame, ExperimentResults, LeaderboardRow } from '../api.ts'
import { shortName } from '../findings.ts'
import { pairings } from '../pairings.ts'
import { formatDecimal, formatRating } from '../resultsFormat.ts'
import { gameStatusLabel } from '../status.ts'
import { AgentMark } from './AgentMark.tsx'
import { AwaitingReferee } from './AwaitingReferee.tsx'
import { HeadToHeadBars } from './HeadToHeadBars.tsx'
import { formatNumber, formatShare, formatUsd } from '@/shared/lib/format.ts'

/** An Experiment can have 16 Agents; a tile shows the first few and says how many it leaves out. */
const SHOWN = 4

/** The head-to-head bars, then each Agent's Rating. */
export function AheadBody({
  experiment,
  results,
}: Readonly<{ experiment: Experiment; results: ExperimentResults }>): ReactElement {
  const played = pairings(experiment, results)
  return (
    <div className="flex flex-col gap-6">
      {played.length > 0 ? (
        <HeadToHeadBars pairings={played.slice(0, SHOWN)} />
      ) : (
        <Muted>No two Agents have finished a Game against each other.</Muted>
      )}
      <LeftOut count={played.length - SHOWN} what="pairings" />
      <AgentFigures
        label="Ratings"
        experiment={experiment}
        results={results}
        figure={({ rating }) => (
          <>
            {formatRating(rating.rating)}
            <span className="ml-1.5 text-sm font-normal text-muted-foreground">
              {`(${formatRating(rating.lower)}–${formatRating(rating.upper)})${rating.is_provisional ? ' provisional' : ''}`}
            </span>
          </>
        )}
      />
    </div>
  )
}

export function QualityBody({
  experiment,
  results,
}: Readonly<{ experiment: Experiment; results: ExperimentResults }>): ReactElement {
  return (
    <div className="flex flex-col gap-3">
      <AgentFigures
        label="Accuracy, 0 to 100"
        experiment={experiment}
        results={results}
        figure={(row) => formatDecimal(row.accuracy, 1)}
      />
      <AwaitingReferee results={results} />
    </div>
  )
}

export function ToolsBody({
  experiment,
  results,
}: Readonly<{ experiment: Experiment; results: ExperimentResults }>): ReactElement {
  return (
    <AgentFigures
      label="Tool calls per Turn"
      experiment={experiment}
      results={results}
      figure={(row) => formatDecimal(row.tool_calls_per_turn, 2)}
    />
  )
}

/** The Games started last, newest first; each links to the Game viewer. */
export function GamesBody({
  experiment,
  games,
}: Readonly<{
  experiment: Experiment
  games: UseQueryResult<readonly ExperimentGame[]>
}>): ReactElement {
  if (!games.data) {
    return <Muted>{games.isError ? 'The Games could not be loaded.' : 'Loading the Games…'}</Muted>
  }
  const started = games.data
    .map((game, index) => ({ game, number: index + 1 }))
    .filter(({ game }) => game.status !== 'queued')
    .reverse()
  if (started.length === 0) {
    return (
      <Muted>
        {games.data.length === 0
          ? 'Open this tile to queue Game pairs.'
          : `${formatNumber(games.data.length)} queued, none started.`}
      </Muted>
    )
  }
  const nameOf = (agent: ExperimentGame['white_agent']): string => {
    const listed = experiment.agents.find(({ id }) => id === agent.id)
    return listed ? shortName(listed, experiment.agents) : agent.name
  }
  return (
    <ul aria-label="Games started last" className="flex flex-col gap-2 text-sm">
      {started.slice(0, SHOWN).map(({ game, number }) => (
        <li key={game.id} className="flex items-baseline gap-3">
          <Link
            to={`/games/${game.id}`}
            // Above the link that covers the tile.
            className="relative z-10 shrink-0 rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {`Game ${String(number)}`}
          </Link>
          <span className="min-w-0 flex-1 truncate text-muted-foreground">
            {`${nameOf(game.white_agent)} – ${nameOf(game.black_agent)}`}
          </span>
          <span className="shrink-0 font-medium tabular-nums">
            {game.result ?? gameStatusLabel(game.status)}
          </span>
        </li>
      ))}
    </ul>
  )
}

export function CostBody({ experiment }: Readonly<{ experiment: Experiment }>): ReactElement {
  const spend = Number(experiment.spend_usd)
  const cap = Number(experiment.spending_cap_usd)
  const percent = cap === 0 ? 0 : Math.min(100, (100 * spend) / cap)
  return (
    <div className="flex flex-col gap-2">
      <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${String(percent)}%` }} />
      </div>
      <p className="text-sm text-muted-foreground tabular-nums">
        {`${formatShare(spend, cap)} of the ${formatUsd(cap)} Spending cap`}
      </p>
    </div>
  )
}

/** One number per Agent under a label, in the Experiment's order of Agents for two, else ranked. */
function AgentFigures({
  label,
  experiment: { agents },
  results: { leaderboard },
  figure,
}: Readonly<{
  label: string
  experiment: Experiment
  results: ExperimentResults
  figure: (row: LeaderboardRow) => ReactNode
}>): ReactElement {
  const rows =
    agents.length === 2
      ? agents.flatMap(({ id }) => leaderboard.filter((row) => row.agent.id === id))
      : leaderboard
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">{label}</p>
      <ul aria-label={label} className="flex flex-col gap-2">
        {rows.slice(0, SHOWN).map((row) => (
          <li key={row.agent.id} className="flex items-baseline gap-2">
            <AgentMark agent={row.agent} agents={agents} />
            <span className="min-w-0 flex-1 text-sm wrap-anywhere">
              {shortName(row.agent, agents)}
            </span>
            <span className="shrink-0 text-lg font-semibold tabular-nums">{figure(row)}</span>
          </li>
        ))}
      </ul>
      <LeftOut count={rows.length - SHOWN} what="Agents" />
    </div>
  )
}

function LeftOut({ count, what }: Readonly<{ count: number; what: string }>): ReactElement | null {
  return count > 0 ? <Muted>{`and ${formatNumber(count)} more ${what}`}</Muted> : null
}

function Muted({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  return <p className="text-sm text-muted-foreground">{children}</p>
}
