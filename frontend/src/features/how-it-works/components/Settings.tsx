// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import type { ReactElement } from 'react'
import { Button } from '@/shared/ui/button.tsx'
import type { Quality } from '../sceneContract.ts'
import { UI } from '../words.ts'

/**
 * The settings at the top right (design 4.4): small pills, each pressed to switch. The quality pill
 * comes with the scene: before, nobody knows the quality. The theme is the app's own switch.
 */
export function Settings({
  quality,
  onQuality,
  reducedMotion,
  onReducedMotion,
}: Readonly<{
  quality: Quality | null
  onQuality: (quality: Quality) => void
  reducedMotion: boolean
  onReducedMotion: () => void
}>): ReactElement {
  return (
    <div
      role="group"
      aria-label={UI.settings.name}
      className="fixed top-17 right-7 z-20 flex gap-2"
    >
      {quality !== null && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            onQuality(quality === 'full' ? 'light' : 'full')
          }}
          className="glass-panel min-h-7 rounded-full"
        >
          {UI.settings[quality]}
        </Button>
      )}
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
