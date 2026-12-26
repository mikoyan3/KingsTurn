// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import type { ReactElement, RefObject } from 'react'
import type { CardId } from '../tour.ts'
import { CARDS } from '../words.ts'

/**
 * The title of the part under the pointer (design 4). It is for a mouse only: the cards it names say
 * the same, and more. `useTip` moves the outer element, which is there also while nothing is named,
 * so that the tip never shows at an old place.
 */
export function Tip({
  place,
  card,
}: Readonly<{ place: RefObject<HTMLDivElement | null>; card: CardId | null }>): ReactElement {
  return (
    <div ref={place} className="pointer-events-none fixed top-0 left-0 z-40 w-max">
      {card !== null && (
        <p
          role="tooltip"
          className="rounded-lg border border-glass-border bg-popover/95 px-2.5 py-1.5 text-[13px] font-semibold text-foreground"
        >
          {CARDS[card].title}
        </p>
      )}
    </div>
  )
}
