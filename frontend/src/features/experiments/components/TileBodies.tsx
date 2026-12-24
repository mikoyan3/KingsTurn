/** What each tile shows in the overview (#215): a glance at its topic, without any chart library. */
import type { UseQueryResult } from '@tanstack/react-query'
import { Fragment, type ReactElement, type ReactNode } from 'react'
import { Link } from 'react-router'
import { agentRows } from '../agentRows.ts'
import type { Experiment, ExperimentGame, ExperimentResults, LeaderboardRow } from '../api.ts'
import { endingWords, matchGames, matchScore, miniMatches, positionLabel } from '../miniMatches.ts'
import { couldOnlyPlay, offeredTools } from '../offeredTools.ts'
import { pairings } from '../pairings.ts'
import { formatRating } from '../resultsFormat.ts'
import { mostUsed, toolsOf } from '../toolUse.ts'
import { AdvantageLine } from './AdvantageLine.tsx'
import { AgentMark } from './AgentMark.tsx'
import { AwaitingReferee } from './AwaitingReferee.tsx'
import { BoardThumbnail } from './BoardThumbnail.tsx'
import { HeadToHeadBars } from './HeadToHeadBars.tsx'
import { MeasureBars } from './MeasureBars.tsx'
import { MoveClassBars } from './MoveClassBars.tsx'
import { OnlyPlayed } from './OnlyPlayed.tsx'
import { SpendMeter } from '@/shared/components/SpendMeter.tsx'
import { ToolUseHeatmap } from './ToolUseHeatmap.tsx'
import { Term } from '@/shared/components/Term.tsx'
import { formatNumber, formatShare, formatUsd } from '@/shared/lib/format.ts'

/** An Experiment can have 16 Agents; a tile shows the first few and says how many it leaves out. */
const SHOWN = 4
/**
 * A mini match needs its pictures, so the Games tile shows Final mix's two (Final mix comparison
 * E7).
 */
const SHOWN_MATCHES = 2
/** The columns of Tools that leave a tile room for long Agent names; there are nine Tools. */
const SHOWN_TOOLS = 3

/**
 * Two Agents: Final mix's measure bars (research design §33.11), as the scoreboard above already
 * gives the score. More: the head-to-head bars, then each Agent's Rating (product design §11.8).
 */
export function AheadBody({
  experiment,
  results,
}: Readonly<{ experiment: Experiment; results: ExperimentResults }>): ReactElement {
  const [left, right, ...others] = agentRows(experiment.agents, results)
  if (left && right && others.length === 0 && experiment.agents.length === 2) {
    return <MeasureBars left={left} right={right} />
  }
  const played = pairings(experiment, results)
  return (
    <div className="flex flex-col gap-6">
      {played.length > 0 ? (
        <HeadToHeadBars pairings={played.slice(0, SHOWN)} />
      ) : (
        <Muted>No two agents have finished a game against each other.</Muted>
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
      <LeftOut count={rows.length - SHOWN} what="agents" />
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
      <p className="relative z-10 self-start text-sm text-muted-foreground">
        {/* Above the link that covers the tile, so the term can be read. */}
        <Term exact="Tool calls per Turn">Uses per turn</Term>
        {tools.length > SHOWN_TOOLS &&
          `, and ${formatNumber(tools.length - SHOWN_TOOLS)} more tools`}
      </p>
      <LeftOut count={rows.length - SHOWN} what="agents" />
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
    <ul aria-label="Mini matches started last" className="flex flex-col">
      {started.slice(0, SHOWN_MATCHES).map((match) => {
        const score = matchScore(match)
        return (
          <li key={match.games[0].game.id} className="border-t py-1.75 first:border-t-0">
            <p className="flex items-baseline gap-3">
              <span className="min-w-0 flex-1 truncate font-bold">
                {match.pair === null ? 'Single game' : `Mini match ${String(match.pair)}`}
              </span>
              {score !== null && (
                <span className="shrink-0 font-scoreboard text-[25px] leading-none tabular-nums">
                  {score}
                </span>
              )}
            </p>
            {/* Final mix's two columns (Final mix comparison E7): a 52px final position beside the
                ending and its line. */}
            <div className="mt-1 grid grid-cols-[52px_minmax(0,1fr)_52px_minmax(0,1fr)] items-center gap-2.5">
              {match.games.map((matchGame) => (
                <Fragment key={matchGame.game.id}>
                  <BoardThumbnail
                    fen={matchGame.game.fen}
                    label={positionLabel(matchGame)}
                    className="size-13 rounded-[5px]"
                  />
                  <div className="min-w-0">
                    <Link
                      to={`/games/${matchGame.game.id}`}
                      // Above the link that covers the tile.
                      className="relative z-10 line-clamp-2 rounded-sm text-sm leading-snug text-muted-foreground outline-none hover:text-foreground focus-outline"
                    >
                      <span className="sr-only">{`Game ${String(matchGame.number)}:`}</span>{' '}
                      {endingWords(matchGame)}
                    </Link>
                    {matchGame.game.winning_chances?.length ? (
                      <AdvantageLine matchGame={matchGame} className="h-6 w-full" />
                    ) : null}
                  </div>
                </Fragment>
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
        {`${formatShare(spend, cap)} of the ${formatUsd(cap)} spending cap`}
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
      <LeftOut count={rows.length - SHOWN} what="agents" />
    </div>
  )
}

function LeftOut({ count, what }: Readonly<{ count: number; what: string }>): ReactElement | null {
  return count > 0 ? <Muted>{`and ${formatNumber(count)} more ${what}`}</Muted> : null
}

function Muted({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  return <p className="text-sm text-muted-foreground">{children}</p>
}
