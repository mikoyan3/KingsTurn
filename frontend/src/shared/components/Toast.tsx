import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { TOAST_MS, ToastContext, type ShowToast } from './useToast.ts'

/**
 * Final mix's toast (research design §33): a pill at the top centre that slides down, says one
 * thing and goes away by itself. Its words are announced as a status. The live region is always
 * on the page, so a screen reader hears every new toast. Under reduced motion it does not slide.
 */
export function ToastProvider({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  // `shown` counts the toasts, so the same words twice slide in twice.
  const [toast, setToast] = useState<{ words: string; shown: number } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Stable, because it is the context's value: a new one would re-render every `useToast` caller.
  const show = useCallback<ShowToast>((words, forMs = TOAST_MS) => {
    clearTimeout(timer.current)
    setToast((current) => ({ words, shown: (current?.shown ?? 0) + 1 }))
    timer.current = setTimeout(() => {
      setToast(null)
    }, forMs)
  }, [])

  useEffect(
    () => () => {
      clearTimeout(timer.current)
    },
    [],
  )

  return (
    <ToastContext value={show}>
      {children}
      <div
        role="status"
        className="pointer-events-none fixed top-18 left-1/2 z-60 -translate-x-1/2"
      >
        {toast !== null && (
          <p
            key={toast.shown}
            className="animate-toast-in rounded-full border border-toast-border bg-toast px-5.5 py-2.5 text-sm shadow-lg motion-reduce:animate-none"
          >
            {toast.words}
          </p>
        )}
      </div>
    </ToastContext>
  )
}
