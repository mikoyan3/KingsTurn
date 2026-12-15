import { useReducedMotion } from './useReducedMotion.ts'

/**
 * `className` (a motion utility such as `rise-in-children` or `draw-in`, #263), or nothing when the
 * reader's system asks for reduced motion. Each utility also stops under the media query; leaving
 * the class off as well is what lets the tests see that nothing moves.
 */
export function useMotionClass<T extends string>(className: T): T | undefined {
  return useReducedMotion() ? undefined : className
}
