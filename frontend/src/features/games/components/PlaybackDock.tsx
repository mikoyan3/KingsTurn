import { useState, type ReactElement, type ReactNode } from 'react'
import { nounFor } from '@/shared/lib/format.ts'
import { unreachable } from '@/shared/lib/unreachable.ts'
import { Button } from '@/shared/ui/button.tsx'
import { isGameLive, type Game, type Turn } from '../api/game.ts'
import { isTurnComplete, lastShownTurn } from '../playback.ts'
import { moveLabel, moveNumber } from '../replay.ts'
import { sideShortName } from '../turnFacts.ts'
import type { PlaybackController } from '../usePlayback.ts'
import type { RefereeView } from '../useRefereeView.ts'
import { PlaybackControls } from './PlaybackControls.tsx'
import { TurnStrip } from './TurnStrip.tsx'
import { Verdict } from './Verdict.tsx'

/**
 * Final mix's dock across the foot of the Game viewer (#254): the Move on the board and the
 * playback controls, then the strip of Turns or the verdict, and the buttons beside them.
 */
export function PlaybackDock({
  game,
  controls,
  referee,
  children,
}: Readonly<{
  game: Game
  controls: PlaybackController
  referee: RefereeView
  /** Stands under the button that swaps the strip and the verdict. */
  children: ReactNode
}>): ReactElement {
  const { playback, behind } = controls
  const live = isGameLive(game)
  // The verdict takes the strip's place once the playback has shown the Game's end, and stays while
  // the reader steps back from there.
  const [endSeen, setEndSeen] = useState(false)
  if (!endSeen && game.status === 'finished' && behind === 0) setEndSeen(true)
  const [place, setPlace] = useState<'verdict' | 'turns' | null>(null)
  const showVerdict = (place ?? (endSeen ? 'verdict' : 'turns')) === 'verdict'
  return (
    // 144px high, so the board and the panels do not move when the strip and the verdict change
    // places (#245).
    <div className="glass-panel col-span-full flex flex-wrap items-center gap-x-6 gap-y-3 rounded-3xl px-5.5 py-2.5 lg:flex-nowrap fit:row-start-2 fit:h-36">
      {/* A fixed width, so the strip does not move when the words above the controls change. */}
      <div className="flex flex-col gap-3 lg:w-84 lg:shrink-0">
        <div className="leading-[1.35]">
          <p className="text-sm font-bold">{callLine(game, game.turns[lastShownTurn(playback)])}</p>
          <p className="text-xs text-muted-foreground tabular-nums">{lag(live, behind)}</p>
        </div>
        <PlaybackControls controls={controls} live={live} />
      </div>
      <div className="flex min-h-24 min-w-0 flex-1 basis-full flex-col justify-center lg:basis-0">
        {game.status === 'finished' && showVerdict ? (
          <Verdict
            game={game}
            evaluationSet={referee.evaluationSet}
            loading={referee.isPending}
            error={referee.error}
            onRetry={referee.retry}
            labels={new Map(game.turns.map((turn) => [turn.ply, moveLabel(turn)]))}
            selectedPly={isTurnComplete(playback) ? game.turns[playback.turn]?.ply : undefined}
            onSelect={controls.choosePly}
          />
        ) : (
          <TurnStrip game={game} selected={playback.turn} onSelect={controls.choose} />
        )}
      </div>
      <div className="flex flex-wrap gap-2 lg:flex-col lg:items-stretch">
        {game.status === 'finished' && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setPlace(showVerdict ? 'turns' : 'verdict')
            }}
          >
            {showVerdict ? 'Show every turn' : 'Show the verdict'}
          </Button>
        )}
        {children}
      </div>
    </div>
  )
}

/** "Move 7: Llama plays Qe7": the Move on the board and who played it. */
function callLine(game: Game, turn: Turn | undefined): string {
  if (!turn) return 'The game begins'
  const who = sideShortName(game, turn.color)
  const move = `Move ${String(moveNumber(turn.ply))}`
  switch (turn.outcome) {
    case 'move':
      return `${move}: ${who} plays ${turn.move_san}`
    case 'forfeit':
      return `${move}: ${who} forfeits`
    case 'aborted':
      return `${move}: ${who}’s turn was aborted`
    default:
      return unreachable(turn)
  }
}

/** How far the playback is behind the real Game, or that the Game is over. */
function lag(live: boolean, behind: number): string {
  if (!live) return 'Game over'
  if (behind === 0) return 'Live'
  return `${String(behind)} ${nounFor(behind, 'turn')} behind the real game`
}
