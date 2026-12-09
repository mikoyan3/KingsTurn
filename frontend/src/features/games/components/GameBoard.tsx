import type { CSSProperties, ReactElement } from 'react'
import { Chessboard } from 'react-chessboard'
import type { SquarePair } from '../replay.ts'

/**
 * The one wrapper around react-chessboard (kingsturn-ui skill): screens never use the library
 * directly. Read-only: pieces cannot be dragged and arrows cannot be drawn by hand.
 *
 * Marks: the last move is a square highlight; each Illegal move attempt is a red translucent
 * "ghost" arrow; the Referee's best move, when shown, is a green arrow. All come from theme tokens
 * (`--board-last-move`, `--board-ghost-arrow`, `--board-best-arrow`).
 *
 * The board is a picture, so the same facts are repeated as text for screen readers (and tests):
 * the position as FEN, the last move, and every ghost arrow.
 */
export function GameBoard({
  fen,
  lastMove,
  ghostArrows,
  bestMove = null,
}: Readonly<{
  fen: string
  lastMove: SquarePair | null
  ghostArrows: readonly SquarePair[]
  /** The Referee's best move to draw, or `null` for none (the default: it is off unless asked). */
  bestMove?: SquarePair | null
}>): ReactElement {
  const ghostColor = cssVariable('--board-ghost-arrow', 'rgba(220, 38, 38, 0.45)')
  const bestColor = cssVariable('--board-best-arrow', 'rgba(22, 163, 74, 0.8)')
  const highlight: CSSProperties = { backgroundColor: 'var(--board-last-move)' }
  const squareStyles = lastMove ? { [lastMove.from]: highlight, [lastMove.to]: highlight } : {}

  return (
    <figure aria-label="Board" className="flex flex-col gap-2">
      {/* inert: the board is a picture here; its focusable squares would trap Tab, and the
          figcaption carries the same facts for screen readers. */}
      <div inert className="w-full max-w-[560px]">
        <Chessboard
          options={{
            id: 'game-board',
            position: fen,
            squareStyles,
            arrows: [
              ...ghostArrows.map(({ from, to }) => ({
                startSquare: from,
                endSquare: to,
                color: ghostColor,
              })),
              ...(bestMove
                ? [{ startSquare: bestMove.from, endSquare: bestMove.to, color: bestColor }]
                : []),
            ],
            allowDragging: false,
            allowDrawingArrows: false,
            clearArrowsOnPositionChange: false,
          }}
        />
      </div>
      <figcaption className="sr-only">
        <span>FEN: {fen}</span>
        {lastMove && (
          <span>
            {' '}
            Last move: {lastMove.from} to {lastMove.to}.
          </span>
        )}
        {ghostArrows.length > 0 && (
          <span>
            {' '}
            Illegal move attempts:{' '}
            {ghostArrows.map(({ from, to }) => `${from} to ${to}`).join(', ')}.
          </span>
        )}
        {bestMove && (
          <span>
            {' '}
            Referee best move: {bestMove.from} to {bestMove.to}.
          </span>
        )}
      </figcaption>
    </figure>
  )
}

/**
 * A theme colour as a concrete value. SVG arrow attributes do not reliably resolve `var(...)`,
 * so the token is read once per render; `fallback` covers environments without the stylesheet.
 */
function cssVariable(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}
