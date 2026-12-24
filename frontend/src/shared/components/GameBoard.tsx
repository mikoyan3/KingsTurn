// The board and the overlays drawn on it stay in one file: they share the mark types of the board's
// props and one coordinate system, and nothing else draws them.
import { useId, useState, type ReactElement } from 'react'
import { Chessboard, defaultPieces } from 'react-chessboard'
import { slideDuration, squareXY } from '@/shared/lib/boardSquares.ts'
import { cn } from '@/shared/lib/utils.ts'

/** A move drawn on the board, from one square to another (`e2` → `e4`). */
export interface SquarePair {
  readonly from: string
  readonly to: string
}

/** The Move just played, drawn over the board in its Agent's Model colour. */
export interface MoveMark extends SquarePair {
  /** A CSS colour, normally a Model colour token (`var(--model-gpt)`). */
  readonly colour: string
  /** The piece that moved (`wP`), for the ghost on the square it left; `null` for no ghost. */
  readonly piece: string | null
  /**
   * The piece the Move took and the square it stood on (not the Move's square after en passant),
   * faded out while the Move is played; `null` when the Move took nothing.
   */
  readonly captured: CapturedPiece | null
  /**
   * Whether the Move is being played now: the piece slides, a ghost stays briefly on the square it
   * left, the arrow draws itself and the new square pulses. Otherwise the arrow is simply there.
   */
  readonly animate: boolean
  /** The playback speed (1, 2 or 4): the animations run that much faster, to fit the shorter phase. */
  readonly speed: number
}

/** Which of Final mix's frames goes round a board. */
export type BoardFrame = 'viewer' | 'home' | 'none'

const FRAME_CLASS: Readonly<Record<BoardFrame, string>> = {
  viewer: 'board-frame',
  home: 'board-slab',
  none: '',
}

/** A piece taken by a Move (`bP`) and the square it stood on. */
export interface CapturedPiece {
  readonly piece: string
  readonly square: string
}

/**
 * The one wrapper around react-chessboard (kingsturn-ui skill): screens never use the library
 * directly. Read-only: pieces cannot be dragged and arrows cannot be drawn by hand.
 *
 * Final mix's look (#253): blue squares (`--board-square-light`, `--board-square-dark`), 10px
 * corners, no letters or numbers along the edges. The last move has no square colour: its Move
 * mark, a solid arrow in the Model's colour that stops at the new square's edge, is the only
 * highlight (product design §11). Each Illegal move attempt is a red line (`--board-illegal-try`)
 * from the piece to the square, with an X there; the Referee's best move, when shown, is a green
 * arrow (`--board-best-arrow`). A Move being played slides in 550ms, leaves a 28% ghost for 1.7s
 * and fades the piece it took, all shorter by the playback speed; with reduced motion nothing
 * slides, draws, fades or pulses.
 *
 * Shared since the Games tile of an Experiment shows boards too (#217). It brings react-chessboard,
 * so load what uses it on demand only; a small picture of a position is a `BoardThumbnail`.
 *
 * The board is a picture, so the same facts are repeated as text for screen readers (and tests):
 * the position as FEN, the last move, and every Illegal move attempt.
 */
export function GameBoard({
  fen,
  label = 'Board',
  lastMove = null,
  ghostArrows = [],
  bestMove = null,
  moveMark = null,
  reducedMotion = false,
  frame = 'none',
}: Readonly<{
  fen: string
  /** Names the board where a page has several. */
  label?: string
  /**
   * Final mix's frame round the board: `viewer` for the Game viewer (Final mix comparison C5), the
   * larger `home` for Home (Final mix comparison C9), `none` where the board sits in a card.
   */
  frame?: BoardFrame
  /** The last move, for the screen-reader caption; the picture shows it as the `moveMark`. */
  lastMove?: SquarePair | null
  /** Each Illegal move attempt to draw as a red line with an X. */
  ghostArrows?: readonly SquarePair[]
  /** The Referee's best move to draw, or `null` for none (the default: it is off unless asked). */
  bestMove?: SquarePair | null
  /** The Move to draw as an arrow, or `null` for none. */
  moveMark?: MoveMark | null
  /** The reader's system asks for reduced motion. */
  reducedMotion?: boolean
}>): ReactElement {
  const id = useId()
  // Only a Move being played slides: a chosen or stepped-to position appears at once, so two
  // Moves never slide together.
  const animate = (moveMark?.animate ?? false) && !reducedMotion
  const bestColor = cssVariable('--board-best-arrow', 'rgba(22, 163, 74, 0.8)')

  return (
    <figure aria-label={label} className={cn('w-full', FRAME_CLASS[frame])}>
      {/* inert: the board is a picture here; its focusable squares would trap Tab, and the
          figcaption carries the same facts for screen readers. `data-board` gives the slide
          Final mix's easing (index.css). */}
      <div inert data-board className="relative w-full overflow-hidden rounded-[10px]">
        <Chessboard
          options={{
            // The library finds its squares by this id, so each board of a page needs its own.
            id: `board${id}`,
            position: fen,
            showNotation: false,
            showAnimations: animate,
            animationDurationInMs: slideDuration(moveMark?.speed ?? 1),
            lightSquareStyle: { backgroundColor: 'var(--board-square-light)' },
            darkSquareStyle: { backgroundColor: 'var(--board-square-dark)' },
            arrows: bestMove
              ? [{ startSquare: bestMove.from, endSquare: bestMove.to, color: bestColor }]
              : [],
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
        {ghostArrows.length > 0 && <IllegalTries tries={ghostArrows} />}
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

/** The Move overlay's geometry, in board squares (the overlay is 8 × 8 units), from the prototype. */
const ARROW = {
  /** How far the tip stops from the new square's centre: just inside its edge (0.5). */
  tipFromCentre: 0.47,
  headLength: 0.38,
  headHalfWidth: 0.25,
  shaftWidth: 0.12,
  /** The white outline under the shaft, so the arrow reads on both square colours. */
  outlineWidth: 0.19,
  headOutlineWidth: 0.05,
} as const
/** The tint on the square the piece left, inset from the square's edges. */
const FROM_SQUARE = { inset: 0.06, radius: 0.12, opacity: 0.3 } as const
/** The ring that pulses on the new square. */
const PULSE_RING = { inset: 0.05, radius: 0.14, width: 0.1 } as const
const SQUARE_PERCENT = 100 / 8
/** An illegal try (Final mix's `ghostArrow`): line width, and the X's half size round the target. */
const ILLEGAL_TRY = { width: 0.14, crossHalf: 0.25 } as const

/** A piece's picture on one square of the overlay, for the ghost and the captured piece. */
function PieceOnSquare({
  piece,
  square,
  mark,
}: Readonly<{ piece: string; square: string; mark: 'ghost' | 'captured' }>) {
  const Piece = defaultPieces[piece]
  if (!Piece) return null
  const [x, y] = squareXY(square)
  return (
    <div
      data-mark={mark}
      className={`absolute h-1/8 w-1/8 ${mark === 'ghost' ? 'animate-board-ghost' : 'animate-board-captured'}`}
      style={{ left: `${x * SQUARE_PERCENT}%`, top: `${y * SQUARE_PERCENT}%` }}
    >
      <Piece />
    </div>
  )
}

/**
 * Each Illegal move attempt as Final mix draws it: a red line from the centre of the piece's square
 * to the centre of the square it tried, and an X on that square.
 */
function IllegalTries({ tries }: Readonly<{ tries: readonly SquarePair[] }>) {
  const half = ILLEGAL_TRY.crossHalf
  // A Model can try the same squares twice in one Turn: both would draw the same line, so one does.
  const lines = new Map(tries.map((attempt) => [`${attempt.from}${attempt.to}`, attempt]))
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 8 8"
      className="pointer-events-none absolute inset-0 size-full"
    >
      {[...lines].map(([key, { from, to }]) => {
        const [x, y] = squareXY(from)
        const [toX, toY] = squareXY(to)
        const [left, top] = [toX + 0.5 - half, toY + 0.5 - half]
        const side = 2 * half
        return (
          <g
            key={key}
            data-mark="illegal-try"
            fill="none"
            strokeWidth={ILLEGAL_TRY.width}
            strokeLinecap="round"
            style={{ stroke: 'var(--board-illegal-try)' }}
          >
            <path d={`M${x + 0.5} ${y + 0.5}L${toX + 0.5} ${toY + 0.5}`} />
            <path d={`M${left} ${top}l${side} ${side}M${left + side} ${top}l-${side} ${side}`} />
          </g>
        )
      })}
    </svg>
  )
}

/**
 * The Move's arrow, the pulse on its new square and the ghost on the square it left, in an overlay
 * one board square per unit. The arrow's tip stops at the new square's edge.
 */
function MoveOverlay({ mark, animate }: Readonly<{ mark: MoveMark; animate: boolean }>) {
  // Whether this Move was played rather than stepped to. The overlay is keyed by the Move, so this
  // holds for its whole life: the 1.7s ghost outlasts the playback's 1.5s `move` phase.
  const [played] = useState(animate)
  const [x, y] = squareXY(mark.from)
  const [toX, toY] = squareXY(mark.to)
  const length = Math.hypot(toX - x, toY - y)
  const [dx, dy] = [(toX - x) / length, (toY - y) / length]
  // From the new square's centre back to its edge, along the arrow.
  const toEdge = ARROW.tipFromCentre / Math.max(Math.abs(dx), Math.abs(dy))
  const tip = [toX + 0.5 - dx * toEdge, toY + 0.5 - dy * toEdge] as const
  const base = [tip[0] - dx * ARROW.headLength, tip[1] - dy * ARROW.headLength] as const
  const [wx, wy] = [dy * ARROW.headHalfWidth, dx * ARROW.headHalfWidth]
  const head = `M${tip[0]} ${tip[1]}L${base[0] - wx} ${base[1] + wy}L${base[0] + wx} ${base[1] - wy}Z`
  const shaft = `M${x + 0.5} ${y + 0.5}L${base[0]} ${base[1]}`
  return (
    // The board's animations read `data-speed` (index.css), to fit the shorter `move` phase.
    <div
      aria-hidden="true"
      data-speed={mark.speed}
      className="pointer-events-none absolute inset-0"
    >
      {played && mark.piece !== null && (
        <PieceOnSquare piece={mark.piece} square={mark.from} mark="ghost" />
      )}
      {played && mark.captured && (
        <PieceOnSquare piece={mark.captured.piece} square={mark.captured.square} mark="captured" />
      )}
      <svg viewBox="0 0 8 8" className="absolute inset-0 size-full">
        <g style={{ fill: mark.colour }}>
          <path
            d={shaft}
            pathLength={1}
            strokeLinecap="round"
            className={animate ? 'animate-board-arrow-draw stroke-white' : 'stroke-white'}
            strokeWidth={ARROW.outlineWidth}
          />
          <path
            d={shaft}
            pathLength={1}
            strokeLinecap="round"
            style={{ stroke: mark.colour }}
            className={animate ? 'animate-board-arrow-draw' : undefined}
            strokeWidth={ARROW.shaftWidth}
          />
          <path
            d={head}
            className={animate ? 'animate-board-arrow-head stroke-white' : 'stroke-white'}
            strokeWidth={ARROW.headOutlineWidth}
            strokeLinejoin="round"
          />
        </g>
        <rect
          x={x + FROM_SQUARE.inset}
          y={y + FROM_SQUARE.inset}
          width={1 - 2 * FROM_SQUARE.inset}
          height={1 - 2 * FROM_SQUARE.inset}
          rx={FROM_SQUARE.radius}
          style={{ fill: mark.colour }}
          opacity={FROM_SQUARE.opacity}
        />
        <rect
          x={toX + PULSE_RING.inset}
          y={toY + PULSE_RING.inset}
          width={1 - 2 * PULSE_RING.inset}
          height={1 - 2 * PULSE_RING.inset}
          rx={PULSE_RING.radius}
          fill="none"
          style={{ stroke: mark.colour }}
          strokeWidth={PULSE_RING.width}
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
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}
