import { createContext, useContext } from 'react'

/** How long a toast stays, as in Final mix. */
export const TOAST_MS = 2600

export type ShowToast = (words: string) => void

/** Set by `ToastProvider` (Toast.tsx); read with `useToast`. */
export const ToastContext = createContext<ShowToast | null>(null)

/** Shows a toast. Inside `ToastProvider` only, which `App` puts around every screen. */
export function useToast(): ShowToast {
  const show = useContext(ToastContext)
  if (show === null) throw new Error('useToast needs a ToastProvider around it')
  return show
}
