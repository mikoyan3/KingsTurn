import { render, screen } from '@testing-library/react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { slideDuration } from '@/shared/lib/boardSquares.ts'
import { GameBoard, type MoveMark } from './GameBoard.tsx'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
/** 1. e4 d5 2. exd5: White's pawn has taken on d5. */
const AFTER_EXD5 = 'rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2'

const E2E4: MoveMark = {
  from: 'e2',
  to: 'e4',
  colour: 'var(--model-gpt)',
  piece: 'wP',
  captured: null,
  animate: true,
  speed: 1,
}

/** The board's picture: what the library and the overlays draw, without the caption. */
function picture(): HTMLElement {
  const inert = screen.getByRole('figure', { name: 'Board' }).querySelector('[inert]')
  if (!(inert instanceof HTMLElement)) throw new Error('The board has no picture')
  return inert
}

function square(name: string): HTMLElement {
  const element = picture().querySelector(`[data-square="${name}"]`)
  if (!(element instanceof HTMLElement)) throw new Error(`No square ${name}`)
  return element
}

describe('the game board', () => {
  it("draws its squares in Final mix's blues", () => {
    render(<GameBoard fen={START} />)

    expect(square('a1').style.backgroundColor).toBe('var(--board-square-dark)')
    expect(square('h1').style.backgroundColor).toBe('var(--board-square-light)')
  })

  it('has round corners and no letters or numbers along its edges', () => {
    render(<GameBoard fen={START} />)

    expect(picture()).toHaveClass('rounded-[10px]', 'overflow-hidden')
    // The library writes the letters and numbers as text in the edge squares.
    const squares = [...picture().querySelectorAll('[data-square]')]
    expect(squares).toHaveLength(64)
    expect(squares.map((element) => element.textContent).join('')).toBe('')
  })

  it('marks the last move with the Move mark only, not a coloured square', () => {
    render(<GameBoard fen={AFTER_E4} lastMove={{ from: 'e2', to: 'e4' }} moveMark={E2E4} />)

    expect(square('e4').style.backgroundColor).toBe('var(--board-square-light)')
    expect(square('e2').style.backgroundColor).toBe('var(--board-square-light)')
    expect(screen.getByRole('figure', { name: 'Board' })).toHaveTextContent('Last move: e2 to e4.')
  })

  it('draws an illegal try as a red line from the piece to the square, with an X there', () => {
    render(<GameBoard fen={START} ghostArrows={[{ from: 'e1', to: 'e3' }]} />)

    const tries = picture().querySelectorAll('[data-mark="illegal-try"]')
    expect(tries).toHaveLength(1)
    const [line, cross] = [...(tries[0]?.querySelectorAll('path') ?? [])]
    // e1 is column 4, row 7; e3 is column 4, row 5 (a8 is the top left, one unit per square).
    expect(line).toHaveAttribute('d', 'M4.5 7.5L4.5 5.5')
    expect(cross).toHaveAttribute('d', 'M4.25 5.25l0.5 0.5M4.75 5.25l-0.5 0.5')
    const group = tries[0]
    expect(group instanceof SVGElement && group.style.stroke).toBe('var(--board-illegal-try)')
    expect(screen.getByRole('figure', { name: 'Board' })).toHaveTextContent(
      'Illegal move attempts: e1 to e3.',
    )
  })

  it('draws one line for an illegal try made twice, and names both', () => {
    const consoleError = vi.spyOn(console, 'error')
    onTestFinished(() => {
      consoleError.mockRestore()
    })
    const twice = { from: 'e1', to: 'e3' }

    render(<GameBoard fen={START} ghostArrows={[twice, twice]} />)

    expect(picture().querySelectorAll('[data-mark="illegal-try"]')).toHaveLength(1)
    expect(screen.getByRole('figure', { name: 'Board' })).toHaveTextContent(
      'Illegal move attempts: e1 to e3, e1 to e3.',
    )
    // React warns about two children with the same key.
    expect(consoleError).not.toHaveBeenCalled()
  })

  it('slides the piece in 550 ms, shorter by the playback speed', () => {
    // jsdom has no layout, so the library never starts a slide there: its duration is read here.
    expect([1, 2, 4].map(slideDuration)).toEqual([550, 275, 137.5])
  })

  it('leaves a ghost on the square the piece left and fades a captured piece', () => {
    render(
      <GameBoard
        fen={AFTER_EXD5}
        moveMark={{ ...E2E4, from: 'e4', to: 'd5', captured: { piece: 'bP', square: 'd5' } }}
      />,
    )

    const ghost = picture().querySelector('[data-mark="ghost"]')
    const captured = picture().querySelector('[data-mark="captured"]')
    expect(ghost).toHaveClass('animate-board-ghost')
    expect(ghost?.querySelector('svg')).not.toBeNull()
    expect(captured).toHaveClass('animate-board-captured')
    // d5 is column 3, row 3.
    expect(captured).toHaveStyle({ left: '37.5%', top: '37.5%' })
  })

  it('keeps the ghost after the move phase ends, for its full 1.7 s', () => {
    // The playback's move phase (1.5 s at 1×) is shorter than the ghost.
    const { rerender } = render(<GameBoard fen={AFTER_E4} moveMark={E2E4} />)

    rerender(<GameBoard fen={AFTER_E4} moveMark={{ ...E2E4, animate: false }} />)

    expect(picture().querySelector('[data-mark="ghost"]')).toHaveClass('animate-board-ghost')
  })

  it('moves nothing under reduced motion', () => {
    render(
      <GameBoard
        fen={AFTER_EXD5}
        moveMark={{ ...E2E4, from: 'e4', to: 'd5', captured: { piece: 'bP', square: 'd5' } }}
        reducedMotion
      />,
    )

    expect(picture().querySelector('[data-mark="ghost"]')).toBeNull()
    expect(picture().querySelector('[data-mark="captured"]')).toBeNull()
    expect(picture().querySelector('[class*="animate-"]')).toBeNull()
  })
})
