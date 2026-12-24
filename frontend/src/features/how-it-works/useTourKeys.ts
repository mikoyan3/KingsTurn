// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { useEffect } from 'react'
import type { TourAction } from './tour.ts'

/**
 * Whether an arrow key belongs to what has the focus: a text field, a slider or a menu keeps its
 * own arrows (design 5).
 */
function keepsArrows(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target.closest('input, textarea, select')) return true
  return (
    target.closest(
      '[role="slider"], [role="menu"], [role="menubar"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="listbox"], [role="combobox"], [role="spinbutton"], [role="textbox"]',
    ) !== null
  )
}

/** ← and → step, Esc closes; no letter does anything (design 5). */
export function useTourKeys(dispatch: (action: TourAction) => void): void {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === 'Escape') {
        dispatch({ type: 'close' })
        return
      }
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
      if (keepsArrows(event.target)) return
      event.preventDefault()
      dispatch({ type: event.key === 'ArrowRight' ? 'next' : 'previous' })
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
    }
  }, [dispatch])
}
