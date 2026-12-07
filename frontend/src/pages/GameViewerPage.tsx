import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { useExperiments } from '@/api/experiments.ts'
import { isGameLive, useGame, type Game } from '@/api/games.ts'
import { GameBoard } from '@/components/game/GameBoard.tsx'
import { MoveList } from '@/components/game/MoveList.tsx'
import { TurnTrace } from '@/components/game/TurnTrace.tsx'
import { Page } from '@/components/layout/Page.tsx'
import { moveLabel, replayGame } from '@/lib/replay.ts'

/** Watch and replay one Game, with the trace of each Turn (product design §3–4). */
export function GameViewerPage() {
  const { gameId = '' } = useParams()
  const game = useGame(gameId)

  // A failed poll keeps the data it had: keep showing it, the next poll may succeed.
  if (game.data) return <GameViewer key={game.data.id} game={game.data} />
  if (game.isError) return <Page title="Game">Could not load the Game: {game.error.message}</Page>
  return <Page title="Game">Loading the Game…</Page>
}

function GameViewer({ game }: { game: Game }) {
  const moves = useMemo(() => replayGame(game), [game])
  // `null` follows the latest Turn, so a running Game stays on its newest move.
  const [pinned, setPinned] = useState<number | null>(null)
  const selected = pinned ?? moves.length - 1
  const move = moves[selected]
  // Selecting the newest move goes back to following it, so new Turns keep it in view.
  const select = (index: number) => setPinned(index >= moves.length - 1 ? null : index)
  const budget = useTurnBudget(game.experiment_id, move?.turn.agent_id)

  // ← / → step through the Game from anywhere on the screen, except while typing in a field.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || isTextField(event.target)) return
      const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
      if (step === 0 || moves.length === 0) return
      event.preventDefault()
      select(Math.min(Math.max(selected + step, 0), moves.length - 1))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  return (
    <Page title={`${game.white_agent.name} vs ${game.black_agent.name}`}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
        {/* Announces the selected move, so stepping with ← / → is heard, not only seen. */}
        <p aria-live="polite" className="sr-only">
          {move ? `Showing move ${moveLabel(move.turn)}` : ''}
        </p>
        <GameBoard
          fen={move?.fen ?? game.start_fen}
          lastMove={move?.lastMove ?? null}
          ghostArrows={move?.ghostArrows ?? []}
        />
        <div className="flex flex-col gap-6">
          <MoveList moves={moves} selected={selected} onSelect={select} />
          {isGameLive(game.status) && <ThinkingIndicator game={game} />}
          {move ? (
            <TurnTrace turn={move.turn} budget={budget} />
          ) : (
            <p className="text-muted-foreground">No Turn has been played yet.</p>
          )}
        </div>
      </div>
    </Page>
  )
}

function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  )
}

/** The Turn budget of the Agent who played a Turn, once the Experiments have loaded. */
function useTurnBudget(experimentId: string, agentId: string | undefined) {
  const experiments = useExperiments()
  return experiments.data
    ?.find((experiment) => experiment.id === experimentId)
    ?.agents.find((agent) => agent.id === agentId)?.harness_version.turn_budget
}

/**
 * Who is to move in a running Game. The API stores a Turn only when it ends, so the tool calls of
 * the Turn in progress cannot be listed yet (follow-up issue); the indicator names the Agent only.
 */
function ThinkingIndicator({ game }: { game: Game }) {
  // Turns alternate from the side to move in the start position (the FEN's second field).
  const whiteStarts = game.start_fen.split(' ')[1] !== 'b'
  const whiteToMove = (game.turns.length % 2 === 0) === whiteStarts
  const agent = whiteToMove ? game.white_agent : game.black_agent
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {game.status === 'queued'
        ? 'Waiting for the Game to start…'
        : `${agent.name} (${whiteToMove ? 'White' : 'Black'}) is thinking…`}
    </p>
  )
}
