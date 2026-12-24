import { useEffect, useRef, type ReactElement, type ReactNode } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import type { Game } from '../api/game.ts'
import { agentColour, sideLabel } from '../turnFacts.ts'
import type { Side } from '@/shared/lib/side.ts'

/**
 * One Agent's side of the board (product design §11, #212): what it is thinking, or its last Turn
 * shown. In Final mix's layout (#254) it is centred beside the board and at least as high as the
 * shorter of the row and 350px; longer content scrolls inside it. The thinking side is highlighted
 * in its Model's colour, and its heading says "Move 8, thinking" in words.
 */
export function AgentPanel({
  game,
  side,
  thinking,
  turnPly,
  className,
  children,
}: Readonly<{
  game: Game
  side: Side
  thinking: boolean
  /** The ply of the Turn shown: a new one starts at the top of the panel. */
  turnPly: number | undefined
  className: string
  children: ReactNode
}>): ReactElement {
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0
  }, [turnPly])
  const colour = agentColour(game, side)
  return (
    <section
      ref={panel}
      aria-label={sideLabel(game, side)}
      // A keyboard user scrolls a long Turn with the arrow keys, also where the browser does not
      // make a scrolling area focusable by itself.
      // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex
      tabIndex={0}
      className={cn(
        'glass-panel min-w-0 overflow-y-auto p-5.5 [scrollbar-width:thin] transition-[border-color,box-shadow] duration-400 outline-none focus-outline motion-reduce:transition-none',
        className,
      )}
      // Final mix's thinking panel: its border and a soft glow in the Model's colour.
      style={thinking ? { borderColor: colour, boxShadow: `0 0 44px -10px ${colour}` } : undefined}
    >
      {children}
    </section>
  )
}
