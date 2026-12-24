import { useCallback, useSyncExternalStore } from 'react'

/** Whether the window matches `query`, kept current when the window or a system setting changes. */
export function useMediaQuery(query: string): boolean {
  // `useSyncExternalStore` subscribes again whenever it is handed a new function.
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => {
        list.removeEventListener('change', onChange)
      }
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}
