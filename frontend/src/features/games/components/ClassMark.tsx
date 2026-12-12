import type { ReactElement } from 'react'
import { MOVE_CLASSES } from '@/shared/lib/moveClasses.ts'
import type { MoveClass } from '../api/evaluations.ts'

/**
 * A move class after a Move: its symbol over a bar in the class's colour, which a screen reader hears
 * as the class name. The symbol keeps the text colour, because the class colours are for bars and do
 * not reach the contrast text needs. Good has no mark.
 */
export function ClassMark({
  moveClass,
}: Readonly<{ moveClass: MoveClass | undefined }>): ReactElement | null {
  if (!moveClass) return null
  const { symbol, name } = MOVE_CLASSES[moveClass]
  if (!symbol) return null
  return (
    <>
      {' '}
      <span
        aria-hidden="true"
        className="inline-block border-b-3 leading-tight font-semibold"
        style={{ borderColor: `var(--move-${moveClass})` }}
      >
        {symbol}
      </span>
      <span className="sr-only">{name}</span>
    </>
  )
}
