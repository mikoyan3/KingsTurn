/**
 * The `default` branch of a switch that handles every member of a union (CODING_STANDARDS TS-6).
 * `value` is `never` only when every case is handled, so a member added to the union (a new Turn
 * outcome, say) makes the switch a compile error instead of a silent fall-through. Reaching it at
 * run time means the data broke its parsed type, so it throws.
 */
export function unreachable(value: never): never {
  throw new Error(`Unhandled case: ${JSON.stringify(value)}`)
}
