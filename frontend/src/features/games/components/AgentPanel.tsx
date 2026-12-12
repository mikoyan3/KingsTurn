import { useEffect, useRef, type ReactElement, type ReactNode } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import type { Game } from '../api/game.ts'
import { agentColour, sideLabel, type Side } from '../turnFacts.ts'

/**
 * One Agent's side of the board (product design §11, #212): what it is thinking, or its last Turn
 * shown. The panel's size comes from the layout, never from its content, so it does not jump while
 * steps arrive; longer content scrolls inside it. The thinking side is highlighted in its Model's
 * colour, and its content says "… is thinking…" in words.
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
  className?: string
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
        'glass-panel h-72 min-w-0 overflow-y-auto p-5 transition-shadow duration-300 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none',
        className,
      )}
      style={
        thinking
          ? {
              borderColor: colour,
              boxShadow: `inset 0 0 0 2px ${colour}, 0 0 2.5rem color-mix(in oklab, ${colour} 45%, transparent)`,
            }
          : undefined
      }
    >
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  )
}
