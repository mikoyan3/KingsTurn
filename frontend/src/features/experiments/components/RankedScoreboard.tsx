import { Check } from 'lucide-react'
import { useRef, type ReactElement } from 'react'
import type { Experiment, ExperimentResults, LeaderboardRow } from '../api.ts'
import { briefAgentName } from '../findings.ts'
import { pairings } from '../pairings.ts'
import { formatMatchScore, formatRating, formatRecord } from '../resultsFormat.ts'
import { HeadToHeadBars } from './HeadToHeadBars.tsx'
import { agentColour } from '@/shared/lib/modelColours.ts'
import { cn } from '@/shared/lib/utils.ts'
import { Button } from '@/shared/ui/button.tsx'
import { modelName } from '@/shared/lib/modelNames.ts'

/** The ids of the Agents chosen on the scoreboard, at most two, the one chosen first in front. */
export type ChosenAgents = readonly string[]

/**
 * The scoreboard of three or more Agents (#216): one row per Agent, best Rating first. Choosing two
 * rows shows their head-to-head beside the ranking; choosing a third replaces the one chosen first.
 */
export function RankedScoreboard({
  experiment,
  results,
  chosen,
  onChoose,
}: Readonly<{
  experiment: Experiment
  results: ExperimentResults
  chosen: ChosenAgents
  onChoose: (chosen: ChosenAgents) => void
}>): ReactElement {
  // The API rates an Agent that has not played at the prior, which would put it above a loser.
  const played = results.leaderboard.filter((row) => row.games > 0)
  const unplayed = results.leaderboard.filter((row) => row.games === 0)
  const list = useRef<HTMLOListElement>(null)

  function toggle(id: string): void {
    onChoose(
      chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen.slice(-1), id],
    )
  }
  /** The Clear button goes away with the choice, so the focus moves to a row that was chosen. */
  function clear(): void {
    const row = list.current?.querySelector('[aria-pressed="true"]')
    if (row instanceof HTMLElement) row.focus()
    onChoose([])
  }

  return (
    <section
      aria-label="Scoreboard"
      className="glass-panel grid min-w-0 gap-x-8 gap-y-5 p-5.5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          Ranked by rating, with its 95% interval. Before it: wins–draws–losses.
        </p>
        <ol ref={list} aria-label="Agents by rating" className="flex flex-col gap-1.5">
          {[...played, ...unplayed].map((row) => (
            <li key={row.agent.id}>
              <RankedRow
                row={row}
                rank={row.games > 0 ? rankOf(row, played) : null}
                setup={
                  experiment.agents.find(({ id }) => id === row.agent.id)?.harness_version.name
                }
                colour={agentColour(row.agent, experiment.agents)}
                isChosen={chosen.includes(row.agent.id)}
                onToggle={() => {
                  toggle(row.agent.id)
                }}
              />
            </li>
          ))}
        </ol>
      </div>
      <div
        role="group"
        aria-label="Head to head"
        // Stays in view beside a long ranking, whichever rows are chosen.
        className="flex flex-col gap-4 self-start lg:sticky lg:top-24"
      >
        <div aria-live="polite" className="flex flex-col gap-4">
          <ChosenHeadToHead experiment={experiment} results={results} chosen={chosen} />
        </div>
        {chosen.length > 0 && (
          <Button variant="outline" size="sm" className="self-center" onClick={clear}>
            Clear
          </Button>
        )}
      </div>
    </section>
  )
}

function RankedRow({
  row: { agent, rating, ...record },
  rank,
  setup,
  colour,
  isChosen,
  onToggle,
}: Readonly<{
  row: LeaderboardRow
  /** `null` before its first finished Game: it has no place and no Rating yet. */
  rank: number | null
  setup: string | undefined
  colour: string
  isChosen: boolean
  onToggle: () => void
}>): ReactElement {
  return (
    <button
      type="button"
      aria-pressed={isChosen}
      onClick={onToggle}
      className={cn(
        'flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border-l-8 px-3 py-2 text-left outline-none focus-outline',
        isChosen ? 'ring-2 ring-foreground' : 'hover:bg-glass-hover',
      )}
      style={{
        borderColor: colour,
        backgroundImage: `linear-gradient(to right, color-mix(in oklab, ${colour} 30%, transparent), transparent)`,
      }}
    >
      <span className="w-6 shrink-0 font-scoreboard text-xl tabular-nums">{rank ?? '–'}</span>{' '}
      <span className="flex min-w-40 flex-1 flex-wrap items-baseline gap-x-2">
        <span className="font-scoreboard text-xl wrap-anywhere">{modelName(agent)}</span>{' '}
        <span className="text-sm wrap-anywhere">{setup}</span>
      </span>{' '}
      <span className="min-w-16 shrink-0 text-sm whitespace-nowrap tabular-nums">
        <span className="sr-only">wins, draws, losses: </span>
        {formatRecord(record)}
      </span>{' '}
      <span className="w-56 shrink-0 whitespace-nowrap tabular-nums">
        {rank === null ? (
          <span className="text-sm">No rating yet</span>
        ) : (
          <>
            <span className="sr-only">Rating: </span>
            <span className="text-lg font-semibold">{formatRating(rating.rating)}</span>{' '}
            <span className="text-sm">{`(${formatRating(rating.lower)}–${formatRating(rating.upper)})`}</span>
            {rating.is_provisional && <span className="text-xs"> provisional</span>}
          </>
        )}
      </span>
      <Check aria-hidden="true" className={cn('size-4 shrink-0', !isChosen && 'invisible')} />
    </button>
  )
}

/** The two chosen Agents' Games against each other, or what to do to see them. */
function ChosenHeadToHead({
  experiment,
  results,
  chosen,
}: Readonly<{
  experiment: Experiment
  results: ExperimentResults
  chosen: ChosenAgents
}>): ReactElement {
  const [first, second] = results.leaderboard
    .filter((row) => chosen.includes(row.agent.id))
    .map((row) => briefAgentName(row.agent, experiment.agents))
  if (first === undefined)
    return <Hint>Choose two agents to see their games against each other.</Hint>
  if (second === undefined) return <Hint>{`Choose an opponent for ${first}.`}</Hint>
  const pairing = pairings(experiment, results).find(
    (played) => chosen.includes(played.first.id) && chosen.includes(played.second.id),
  )
  if (!pairing) {
    return <Hint>{`${first} and ${second} have not finished a game against each other.`}</Hint>
  }
  return (
    <>
      <p className="text-center font-scoreboard text-5xl whitespace-nowrap tabular-nums">
        {formatMatchScore(pairing.record)}
      </p>
      <HeadToHeadBars pairings={[pairing]} />
    </>
  )
}

function Hint({ children }: Readonly<{ children: string }>): ReactElement {
  return <p className="text-sm text-muted-foreground">{children}</p>
}

/** Its place by Rating in whole points, as shown: Agents with equal ones share a place. */
function rankOf(row: LeaderboardRow, rows: readonly LeaderboardRow[]): number {
  const points = ({ rating }: LeaderboardRow) => Math.round(rating.rating)
  return 1 + rows.filter((other) => points(other) > points(row)).length
}
