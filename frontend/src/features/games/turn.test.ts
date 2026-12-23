import { describe, expectTypeOf, it } from 'vitest'
import { unreachable } from '@/shared/lib/unreachable.ts'
import type { Turn } from './api/game.ts'

// A type test: `tsc -b` (npm run typecheck, CI) checks this file, so a line marked
// `@ts-expect-error` that compiles fails the build. At run time the assertions are no-ops.

describe('Turn (TS-5, TS-6)', () => {
  it('makes a switch that leaves out a Turn outcome a compile error', () => {
    function label(turn: Turn): string {
      // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check -- the missing case is the test
      switch (turn.outcome) {
        case 'move':
          return turn.move_san
        case 'forfeit':
          return 'Forfeit'
        default:
          // @ts-expect-error -- 'aborted' is not handled above, so `turn` is not `never` here.
          return unreachable(turn)
      }
    }

    expectTypeOf(label).returns.toEqualTypeOf<string>()
  })

  it('gives each outcome only its own fields', () => {
    function fields(turn: Turn): void {
      switch (turn.outcome) {
        case 'move':
          expectTypeOf(turn.move_uci).toEqualTypeOf<string>()
          expectTypeOf(turn.move_san).toEqualTypeOf<string>()
          expectTypeOf(turn).not.toHaveProperty('forfeit_reason')
          return
        case 'forfeit':
          expectTypeOf(turn.forfeit_reason).toEqualTypeOf<string>()
          expectTypeOf(turn).not.toHaveProperty('move_uci')
          return
        case 'aborted':
          expectTypeOf(turn).not.toHaveProperty('move_uci')
          expectTypeOf(turn).not.toHaveProperty('forfeit_reason')
          return
        default:
          unreachable(turn)
      }
    }

    expectTypeOf(fields).returns.toBeVoid()
  })
})
