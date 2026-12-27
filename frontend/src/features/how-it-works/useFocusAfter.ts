// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { useLayoutEffect, useRef, type RefObject } from 'react'

/**
 * For a group of buttons that goes with its view (design 4.5, 18): when one of them has the focus as the
 * group goes, `focusAfter` gets it instead of the page. Returns the ref for the group.
 */
export function useFocusAfter<Group extends HTMLElement>(
  focusAfter: RefObject<HTMLButtonElement | null>,
): RefObject<Group | null> {
  const group = useRef<Group>(null)
  useLayoutEffect(() => {
    const element = group.current
    const next = focusAfter.current
    return () => {
      if (element?.contains(document.activeElement)) next?.focus()
    }
  }, [focusAfter])
  return group
}
