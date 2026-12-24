import { useState, type ReactElement, type ReactNode } from 'react'
import { SetGlowLean, type GlowLean } from '@/shared/lib/glowLean.ts'
import { useReducedMotion } from '@/shared/lib/useReducedMotion.ts'

/**
 * The page's two background glows (Final mix comparison T7, #263) behind everything the glass
 * shows, and what lets a screen lean them with `useGlowLean`. At rest both are a little dimmed; the
 * one that leans in brightens to full strength and drifts toward the middle over 2s while the other
 * dims. Full strength is the strength the contrast table in `index.css` was measured against, so
 * leaning never lowers text contrast (research design §33.22). Under reduced motion they stay at
 * rest.
 */
export function GlowsProvider({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  const [lean, setLean] = useState<GlowLean>(null)
  const reducedMotion = useReducedMotion()
  return (
    <SetGlowLean value={setLean}>
      <div
        data-glows
        data-lean={reducedMotion || lean === null ? undefined : lean}
        aria-hidden="true"
        className="glows"
      >
        <i />
        <i />
      </div>
      {children}
    </SetGlowLean>
  )
}
