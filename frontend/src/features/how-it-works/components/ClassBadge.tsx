// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import type { ReactElement } from 'react'
import type { MoveClass } from '@/shared/api/contract.ts'
import { MOVE_CLASSES } from '@/shared/lib/moveClasses.ts'

/**
 * A move class as a badge (design 6.7, 13): the app's symbol and word on the class's own colour,
 * "★ best", "?? blunder". Built from the shared symbols and the app's class colours; the Game
 * viewer's mark is not imported, because it would load the board and chart libraries (#295).
 */
export function ClassBadge({ moveClass }: Readonly<{ moveClass: string }>): ReactElement {
  if (!isMoveClass(moveClass)) throw new RangeError(`No move class ${moveClass}`)
  const { symbol, word, colour, onColour } = MOVE_CLASSES[moveClass]
  return (
    <span
      className="inline-block rounded-full px-2 py-0.5 text-[11.5px] leading-tight font-semibold whitespace-nowrap"
      style={{ backgroundColor: colour, color: onColour }}
    >
      {symbol === null ? word : `${symbol} ${word}`}
    </span>
  )
}

function isMoveClass(name: string): name is MoveClass {
  return Object.hasOwn(MOVE_CLASSES, name)
}
