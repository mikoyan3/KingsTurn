// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import type { ReactElement } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import { Button } from '@/shared/ui/button.tsx'
import { UI } from '../words.ts'

/**
 * The settings at the top right (design 4.4): small pills, each pressed to switch. So far reduced
 * motion; the quality pill comes with the lighter mode. The theme is the app's own switch.
 */
export function Settings({
  reducedMotion,
  onReducedMotion,
  className,
}: Readonly<{
  reducedMotion: boolean
  onReducedMotion: () => void
  /** How they come in at the end of the opening sequence. */
  className?: string | undefined
}>): ReactElement {
  return (
    <div
      role="group"
      aria-label={UI.settings.name}
      className={cn('fixed top-17 right-7 z-20 flex gap-2', className)}
    >
      <Button
        variant="outline"
        size="sm"
        aria-pressed={reducedMotion}
        onClick={onReducedMotion}
        className="glass-panel min-h-7 rounded-full"
      >
        {reducedMotion ? UI.settings.motionOn : UI.settings.motionOff}
      </Button>
    </div>
  )
}
