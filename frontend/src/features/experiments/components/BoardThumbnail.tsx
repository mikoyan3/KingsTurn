import type { ReactElement } from 'react'
import { BOARD_SIZE, piecesOf } from '../positionPieces.ts'

/**
 * Each piece's Unicode chess glyph, the filled set for both sides (coloured below), each followed by
 * U+FE0E so that no system draws the pawn as an emoji.
 */
const GLYPH: Readonly<Record<string, string>> = {
  k: '♚︎',
  q: '♛︎',
  r: '♜︎',
  b: '♝︎',
  n: '♞︎',
  p: '♟︎',
}

/**
 * A glyph within its square, in squares: its size, how far down its middle sits (a little below the
 * centre, since the glyphs stand on a base), and the dark edge round White's pieces.
 */
const GLYPH_BOX = { size: 0.9, baseline: 0.56, edge: 0.06 } as const
/** Final mix's thumbnail corners (Final mix comparison C10): 5px at 52px. */
const CORNER_PX = 5

/**
 * A small picture of a position (Final mix comparison C10, research design §33.17): 64 squares in
 * the board's blues and the pieces as Unicode chess glyphs, drawn from the FEN by our own code. It
 * needs no board library, so the closed Games tile stays light (ADR-0014). White pieces are white
 * with a dark edge, Black's are dark, so the two sides differ in shape and lightness, not hue
 * alone.
 */
export function BoardThumbnail({
  fen,
  label,
  className,
}: Readonly<{ fen: string; label: string; className?: string }>): ReactElement {
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${String(BOARD_SIZE)} ${String(BOARD_SIZE)}`}
      className={className}
      style={{ borderRadius: CORNER_PX }}
    >
      {Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, index) => {
        const [x, y] = [index % BOARD_SIZE, Math.floor(index / BOARD_SIZE)]
        const isLight = (x + y) % 2 === 0
        return (
          <rect
            key={index}
            x={x}
            y={y}
            width={1}
            height={1}
            data-square-colour={isLight ? 'light' : 'dark'}
            style={{ fill: isLight ? 'var(--board-square-light)' : 'var(--board-square-dark)' }}
          />
        )
      })}
      {piecesOf(fen).map(({ letter, x, y, square }) => {
        const isWhite = letter === letter.toUpperCase()
        return (
          <text
            key={square}
            data-piece={letter}
            data-square={square}
            x={x + 0.5}
            y={y + GLYPH_BOX.baseline}
            fontSize={GLYPH_BOX.size}
            textAnchor="middle"
            dominantBaseline="middle"
            strokeWidth={GLYPH_BOX.edge}
            paintOrder="stroke"
            style={{
              fill: isWhite ? 'var(--board-piece-white)' : 'var(--board-piece-black)',
              stroke: 'var(--board-piece-black)',
            }}
          >
            {GLYPH[letter.toLowerCase()]}
          </text>
        )
      })}
    </svg>
  )
}
