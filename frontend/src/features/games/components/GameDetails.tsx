import { useId, useState, type ReactElement } from 'react'
import type { Experiment } from '@/features/experiments'
import { formatDateTime, formatNumber } from '@/shared/lib/format.ts'
import { cn } from '@/shared/lib/utils.ts'
import { buttonVariants } from '@/shared/ui/button.tsx'
import { Label } from '@/shared/ui/label.tsx'
import { NativeSelect, NativeSelectOption } from '@/shared/ui/native-select.tsx'
import { Switch } from '@/shared/ui/switch.tsx'
import type { EvaluationSet } from '../api/evaluations.ts'
import { isGameLive, type Game } from '../api/game.ts'
import { gamePgnUrl } from '../api/games.ts'
import { lastShownTurn } from '../playback.ts'
import { turnText, type ReplayedMove } from '../replay.ts'
import type { PlaybackController } from '../usePlayback.ts'
import type { RefereeView } from '../useRefereeView.ts'
import { DetailsDrawer } from './DetailsDrawer.tsx'
import { Disclosure } from './Disclosure.tsx'
import { GameSummary } from './GameSummary.tsx'
import { MoveClassKey } from './MoveClassKey.tsx'
import { MoveList } from './MoveList.tsx'
import { TurnTrace } from './TurnTrace.tsx'

/**
 * What "Moves and details" holds (#212): the moves, the technical details of the Turn on the board,
 * the Referee's controls, the Game summary and the PGN.
 */
export function GameDetails({
  game,
  moves,
  controls,
  agents,
  referee,
}: Readonly<{
  game: Game
  moves: readonly ReplayedMove[]
  controls: PlaybackController
  /** The Experiment's Agents, once loaded: they give the Turn budget. */
  agents: Experiment['agents'] | undefined
  referee: RefereeView
}>): ReactElement {
  const { evaluationSet } = referee
  const shown = moves[lastShownTurn(controls.playback)]
  const classes = new Map(evaluationSet?.moves.map((judged) => [judged.ply, judged.move_class]))
  // Stays open while stepping through Turns, so the raw trace can be followed Turn by Turn. Kept
  // outside the drawer, whose content is gone while it is closed.
  const [technicalOpen, setTechnicalOpen] = useState(false)
  return (
    <DetailsDrawer>
      <div className="flex flex-col gap-3">
        {moves.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {isGameLive(game)
              ? 'No moves yet. They appear here as they are played.'
              : 'No move was played in this game.'}
          </p>
        ) : (
          <MoveList
            moves={moves}
            selected={controls.playback.turn}
            onSelect={controls.choose}
            classes={classes}
          />
        )}
        {evaluationSet ? (
          <MoveClassKey />
        ) : (
          <p className="text-xs text-muted-foreground">
            The referee marks good and bad moves when the game is over.
          </p>
        )}
      </div>
      {shown && (
        <Disclosure
          title={`Technical details of ${turnText(shown.turn)}`}
          open={technicalOpen}
          onOpenChange={setTechnicalOpen}
        >
          <TurnTrace
            turn={shown.turn}
            budget={
              agents?.find(({ id }) => id === shown.turn.agent_id)?.harness_version.turn_budget
            }
          />
        </Disclosure>
      )}
      {evaluationSet && <RefereeControls referee={referee} evaluationSet={evaluationSet} />}
      <Disclosure title="Game summary">
        <GameSummary
          game={game}
          evaluationSet={evaluationSet}
          evaluationSetsError={referee.error}
        />
      </Disclosure>
      <a
        href={gamePgnUrl(game.id)}
        download
        className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'self-start')}
      >
        Download PGN
      </a>
    </DetailsDrawer>
  )
}

/** The best-move switch and, for a Game judged more than once, the choice of the Evaluation set. */
function RefereeControls({
  referee: { sets, chooseSet, showBestMove, setShowBestMove },
  evaluationSet,
}: Readonly<{ referee: RefereeView; evaluationSet: EvaluationSet }>) {
  const bestMoveSwitchId = useId()
  const headingId = useId()
  const evaluationSetId = useId()
  return (
    <div role="group" aria-labelledby={headingId} className="flex flex-col gap-3">
      <h3 id={headingId} className="text-sm font-medium text-muted-foreground">
        Referee
      </h3>
      <label htmlFor={bestMoveSwitchId} className="flex items-center gap-2 text-sm">
        <Switch id={bestMoveSwitchId} checked={showBestMove} onCheckedChange={setShowBestMove} />
        Show the best move
      </label>
      {/* Most Games have one Evaluation set: a choice of one would be noise (research design
          §33.8). */}
      {sets.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={evaluationSetId}>Evaluation set</Label>
          <NativeSelect
            id={evaluationSetId}
            value={evaluationSet.id}
            onChange={(event) => chooseSet(event.target.value)}
            className="w-full"
          >
            {[...sets].reverse().map((set) => (
              <NativeSelectOption key={set.id} value={set.id}>
                {formatDateTime(set.evaluated_at)} · {set.engine} ·{' '}
                {formatNumber(set.settings.nodes)} nodes
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      )}
    </div>
  )
}
