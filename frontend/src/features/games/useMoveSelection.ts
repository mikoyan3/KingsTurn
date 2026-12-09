import { useEffect, useState } from 'react'
import type { ReplayedMove } from './replay.ts'

/** Which move of a Game the viewer shows, and the ways to choose another. */
export interface MoveSelection {
  /** The index of the selected move in `moves`; −1 while no Turn has been played. */
  readonly selected: number
  /** The selected move; `undefined` while no Turn has been played. */
  readonly move: ReplayedMove | undefined
  /** Selects the move at `index`. */
  readonly select: (index: number) => void
  /** Selects the move played at `ply`. */
  readonly selectPly: (ply: number) => void
}

/**
 * The Game viewer's move selection (product design §3–4). It follows the newest move until another
 * is chosen, so a running Game stays on its latest Turn; choosing the newest move follows again.
 * ← / → step through the moves from anywhere on the screen, except while typing in a field.
 */
export function useMoveSelection(moves: readonly ReplayedMove[]): MoveSelection {
  // `null` follows the latest Turn.
  const [pinned, setPinned] = useState<number | null>(null)
  const selected = pinned ?? moves.length - 1
  const select = (index: number): void => {
    setPinned(index >= moves.length - 1 ? null : index)
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || isTextField(event.target)) return
      const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
      if (step === 0 || moves.length === 0) return
      event.preventDefault()
      select(Math.min(Math.max(selected + step, 0), moves.length - 1))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  })

  return {
    selected,
    move: moves[selected],
    select,
    selectPly: (ply) => {
      select(moves.findIndex(({ turn }) => turn.ply === ply))
    },
  }
}

function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  )
}
