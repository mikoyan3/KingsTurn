/** What each tile shows in the overview (#215): a glance at its topic, without any chart library. */
import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactElement, ReactNode } from 'react'
import { Link } from 'react-router'
import { agentRows } from '../agentRows.ts'
import type { Experiment, ExperimentGame, ExperimentResults, LeaderboardRow } from '../api.ts'
import { matchGames, matchScore, miniMatches, positionLabel } from '../miniMatches.ts'
import { couldOnlyPlay, offeredTools } from '../offeredTools.ts'
import { pairings } from '../pairings.ts'
import { formatRating } from '../resultsFormat.ts'
import { gameStatusLabel } from '../status.ts'
import { mostUsed, toolsOf } from '../toolUse.ts'
import { AdvantageLine } from './AdvantageLine.tsx'
import { AgentMark } from './AgentMark.tsx'
import { AwaitingReferee } from './AwaitingReferee.tsx'
import { BoardThumbnail } from './BoardThumbnail.tsx'
import { HeadToHeadBars } from './HeadToHeadBars.tsx'
import { MoveClassBars } from './MoveClassBars.tsx'
import { OnlyPlayed } from './OnlyPlayed.tsx'
import { SpendMeter } from './SpendMeter.tsx'
import { ToolUseHeatmap } from './ToolUseHeatmap.tsx'
import { formatNumber, formatShare, formatUsd } from '@/shared/lib/format.ts'

/** An Experiment can have 16 Agents; a tile shows the first few and says how many it leaves out. */
const SHOWN = 4
/** A mini match needs two lines, so the Games tile shows fewer of them. */
const SHOWN_MATCHES = 3
/** The columns of Tools that leave a tile room for long Agent names; there are nine Tools. */
const SHOWN_TOOLS = 3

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

/** The move classes of each Agent, with the Accuracy that the tile's title compares. */
export function QualityBody({
  experiment,
  results,
}: Readonly<{ experiment: Experiment; results: ExperimentResults }>): ReactElement {
  const rows = agentRows(experiment.agents, results)
  return (
    <div className="flex flex-col gap-3">
      <MoveClassBars rows={rows.slice(0, SHOWN)} />
      <LeftOut count={rows.length - SHOWN} what="Agents" />
      <AwaitingReferee results={results} />
    </div>
  )
}

/** The most used Tools as a small heatmap. */
export function ToolsBody({
  experiment,
  results,
}: Readonly<{ experiment: Experiment; results: ExperimentResults }>): ReactElement {
  if (couldOnlyPlay(experiment)) return <OnlyPlayed />
  const offered = offeredTools(experiment)
  const rows = agentRows(experiment.agents, results)
  const shown = rows.slice(0, SHOWN)
  const tools = toolsOf(rows, offered)
  return (
    <div className="flex flex-col gap-2">
      <ToolUseHeatmap
        rows={shown}
        tools={mostUsed(tools, shown, SHOWN_TOOLS)}
        offered={offered}
        size="tile"
      />
      <Muted>
        {tools.length > SHOWN_TOOLS
          ? `Calls per Turn, and ${formatNumber(tools.length - SHOWN_TOOLS)} more Tools`
          : 'Calls per Turn'}
      </Muted>
      <LeftOut count={rows.length - SHOWN} what="Agents" />
    </div>
  )
}

/** The mini matches started last, newest first; each Game links to the Game viewer. */
export function GamesBody({
  experiment: { agents },
  games,
}: Readonly<{
  experiment: Experiment
  games: UseQueryResult<readonly ExperimentGame[]>
}>): ReactElement {
  if (!games.data) {
    return <Muted>{games.isError ? 'The games could not be loaded.' : 'Loading the games…'}</Muted>
  }
  const started = miniMatches(matchGames(games.data, agents))
    .filter((match) => match.games.some(({ game }) => game.status !== 'queued'))
    .reverse()
  if (started.length === 0) {
    return (
      <Muted>
        {games.data.length === 0
          ? 'Open this tile to queue game pairs.'
          : `${formatNumber(games.data.length)} queued, none started.`}
      </Muted>
    )
  }
  return (
    <ul aria-label="Mini matches started last" className="flex flex-col gap-3 text-sm">
      {started.slice(0, SHOWN_MATCHES).map((match) => {
        const [{ top, bottom }] = match.games
        return (
          <li key={match.games[0].game.id} className="flex flex-col gap-1">
            <p className="flex items-baseline gap-3">
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                <AgentMark agent={top} agents={agents} /> {top.name}
                {' – '}
                <AgentMark agent={bottom} agents={agents} /> {bottom.name}
              </span>
              <span className="shrink-0 font-medium tabular-nums">
                {matchScore(match) ?? 'No score'}
              </span>
            </p>
            <div className="grid grid-cols-2 gap-3">
              {match.games.map((matchGame) => (
                <div key={matchGame.game.id} className="flex items-center gap-2">
                  <BoardThumbnail
                    fen={matchGame.game.fen}
                    label={positionLabel(matchGame)}
                    className="size-13 shrink-0"
                  />
                  <Link
                    to={`/games/${matchGame.game.id}`}
                    // Above the link that covers the tile.
                    className="relative z-10 shrink-0 rounded-sm font-medium underline underline-offset-4 outline-none focus-outline"
                  >
                    {`Game ${String(matchGame.number)}`}
                  </Link>
                  {matchGame.game.winning_chances?.length ? (
                    <AdvantageLine matchGame={matchGame} className="h-5 min-w-0" />
                  ) : (
                    <span className="min-w-0 truncate text-muted-foreground">
                      {gameStatusLabel(matchGame.game.status)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function CostBody({ experiment }: Readonly<{ experiment: Experiment }>): ReactElement {
  const spend = Number(experiment.spend_usd)
  const cap = Number(experiment.spending_cap_usd)
  return (
    <div className="flex flex-col gap-2">
      <SpendMeter spend={spend} cap={cap} />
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
  results,
  figure,
}: Readonly<{
  label: string
  experiment: Experiment
  results: ExperimentResults
  figure: (row: LeaderboardRow) => ReactNode
}>): ReactElement {
  const rows = agentRows(agents, results)
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">{label}</p>
      <ul aria-label={label} className="flex flex-col gap-2">
        {rows.slice(0, SHOWN).map(({ row, name }) => (
          <li key={row.agent.id} className="flex items-baseline gap-2">
            <AgentMark agent={row.agent} agents={agents} />
            <span className="min-w-0 flex-1 text-sm wrap-anywhere">{name}</span>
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
