import type { CSSProperties, ReactElement } from 'react'
import { Chessboard, defaultPieces } from 'react-chessboard'
import type { SquarePair } from '../replay.ts'

/** The Move just played, drawn over the board in its Agent's Model colour. */
export interface MoveMark extends SquarePair {
  /** A CSS colour, normally a Model colour token (`var(--model-gpt)`). */
  readonly colour: string
  /** The piece that moved (`wP`), for the ghost on the square it left; `null` for no ghost. */
  readonly piece: string | null
  /**
   * Whether the Move is being played now: the piece slides, a ghost stays briefly on the square it
   * left, the arrow draws itself and the new square pulses. Otherwise the arrow is simply there.
   */
  readonly animate: boolean
}

/**
 * The one wrapper around react-chessboard (kingsturn-ui skill): screens never use the library
 * directly. Read-only: pieces cannot be dragged and arrows cannot be drawn by hand.
 *
 * Marks: the last move is a square highlight and a solid arrow in the Model's colour that stops at
 * the new square's edge, so it never covers the piece (product design §11); each Illegal move
 * attempt is a red translucent "ghost" arrow; the Referee's best move, when shown, is a green arrow.
 * Colours come from theme tokens (`--board-last-move`, `--board-ghost-arrow`, `--board-best-arrow`,
 * `--model-*`). With reduced motion nothing slides, draws or pulses.
 *
 * The board is a picture, so the same facts are repeated as text for screen readers (and tests):
 * the position as FEN, the last move, and every ghost arrow.
 */
export function GameBoard({
  fen,
  lastMove,
  ghostArrows,
  bestMove = null,
  moveMark = null,
  reducedMotion = false,
}: Readonly<{
  fen: string
  lastMove: SquarePair | null
  ghostArrows: readonly SquarePair[]
  /** The Referee's best move to draw, or `null` for none (the default: it is off unless asked). */
  bestMove?: SquarePair | null
  /** The Move to draw as an arrow, or `null` for none. */
  moveMark?: MoveMark | null
  /** The reader's system asks for reduced motion. */
  reducedMotion?: boolean
}>): ReactElement {
  // Only a Move being played slides: a chosen or stepped-to position appears at once, so two
  // Moves never slide together.
  const animate = (moveMark?.animate ?? false) && !reducedMotion
  const ghostColor = cssVariable('--board-ghost-arrow', 'rgba(220, 38, 38, 0.45)')
  const bestColor = cssVariable('--board-best-arrow', 'rgba(22, 163, 74, 0.8)')
  const highlight: CSSProperties = { backgroundColor: 'var(--board-last-move)' }
  const squareStyles = lastMove ? { [lastMove.from]: highlight, [lastMove.to]: highlight } : {}

  return (
    <figure aria-label="Board" className="flex flex-col gap-2">
      {/* inert: the board is a picture here; its focusable squares would trap Tab, and the
          figcaption carries the same facts for screen readers. */}
      <div inert className="relative w-full max-w-[560px]">
        <Chessboard
          options={{
            id: 'game-board',
            position: fen,
            showAnimations: animate,
            animationDurationInMs: MOVE_SLIDE_MS,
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
        {moveMark && (
          // Keyed by the Move, so a new Move starts its animations afresh.
          <MoveOverlay
            key={`${moveMark.from}${moveMark.to}${fen}`}
            mark={moveMark}
            animate={animate}
          />
        )}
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

/** How long a piece slides, in milliseconds; well inside the `move` phase of playback. */
const MOVE_SLIDE_MS = 450

/** Board coordinates of `square`, White at the bottom: a8 is (0, 0), h1 is (7, 7). */
function squareXY(square: string): [number, number] {
  return [square.charCodeAt(0) - 'a'.charCodeAt(0), 8 - Number(square.charAt(1))]
}

/**
 * The Move's arrow, the pulse on its new square and the ghost on the square it left, in an overlay
 * one board square per unit. The arrow's tip stops at the new square's edge.
 */
function MoveOverlay({ mark, animate }: Readonly<{ mark: MoveMark; animate: boolean }>) {
  const [x, y] = squareXY(mark.from)
  const [toX, toY] = squareXY(mark.to)
  const length = Math.hypot(toX - x, toY - y)
  const [dx, dy] = [(toX - x) / length, (toY - y) / length]
  // From the new square's centre back to its edge, along the arrow.
  const toEdge = 0.47 / Math.max(Math.abs(dx), Math.abs(dy))
  const tip = [toX + 0.5 - dx * toEdge, toY + 0.5 - dy * toEdge] as const
  const base = [tip[0] - dx * 0.38, tip[1] - dy * 0.38] as const
  const head = `M${tip[0]} ${tip[1]}L${base[0] - dy * 0.25} ${base[1] + dx * 0.25}L${base[0] + dy * 0.25} ${base[1] - dx * 0.25}Z`
  const shaft = `M${x + 0.5} ${y + 0.5}L${base[0]} ${base[1]}`
  const Ghost = mark.piece === null ? undefined : defaultPieces[mark.piece]

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      {animate && Ghost && (
        <div
          className="absolute h-1/8 w-1/8 animate-board-ghost opacity-0"
          style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%` }}
        >
          <Ghost />
        </div>
      )}
      <svg viewBox="0 0 8 8" className="absolute inset-0 size-full">
        <g style={{ fill: mark.colour }}>
          <path
            d={shaft}
            pathLength={1}
            strokeLinecap="round"
            className={animate ? 'animate-board-arrow-draw stroke-white' : 'stroke-white'}
            strokeWidth={0.19}
          />
          <path
            d={shaft}
            pathLength={1}
            strokeLinecap="round"
            style={{ stroke: mark.colour }}
            className={animate ? 'animate-board-arrow-draw' : undefined}
            strokeWidth={0.12}
          />
          <path
            d={head}
            className={animate ? 'animate-board-arrow-head stroke-white' : 'stroke-white'}
            strokeWidth={0.05}
            strokeLinejoin="round"
          />
        </g>
        <rect
          x={x + 0.06}
          y={y + 0.06}
          width={0.88}
          height={0.88}
          rx={0.12}
          style={{ fill: mark.colour }}
          opacity={0.3}
        />
        <rect
          x={toX + 0.05}
          y={toY + 0.05}
          width={0.9}
          height={0.9}
          rx={0.14}
          fill="none"
          style={{ stroke: mark.colour }}
          strokeWidth={0.1}
          className={animate ? 'animate-board-pulse' : undefined}
        />
      </svg>
    </div>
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
