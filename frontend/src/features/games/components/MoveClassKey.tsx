import { Fragment, type ReactElement } from 'react'
import type { MoveClass } from '../api/evaluations.ts'
import { Term } from '@/shared/components/Term.tsx'
import { MOVE_CLASSES } from '@/shared/lib/moveClasses.ts'

/** The marked classes, best first; Good has no symbol to explain. */
const MARKED: readonly MoveClass[] = ['great', 'best', 'inaccuracy', 'mistake', 'blunder']

/**
 * Final mix's key under the drawer's moves (G15, #255): "!! great, ★ best, ?! inaccurate, …". A word
 * that replaces its class's name ("inaccurate" for Inaccuracy) is a `Term` naming the class (§33.3).
 */
export function MoveClassKey(): ReactElement {
  return (
    <p className="text-xs text-muted-foreground">
      {MARKED.map((moveClass, position) => {
        const { symbol, name, word } = MOVE_CLASSES[moveClass]
        return (
          <Fragment key={moveClass}>
            {position > 0 && ', '}
            {symbol} {name.toLowerCase().startsWith(word) ? word : <Term exact={name}>{word}</Term>}
          </Fragment>
        )
      })}
    </p>
  )
}
