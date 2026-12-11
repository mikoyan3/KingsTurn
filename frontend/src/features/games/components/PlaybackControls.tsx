import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import type { ReactElement } from 'react'
import { Button } from '@/shared/ui/button.tsx'
import type { PlaybackControls as Controls } from '../usePlayback.ts'

/**
 * Pause and resume, step, speed and "Jump to live" for the paced playback (#209), with how far the
 * viewer is behind the real Game. A finished Game has no live end, so its jump goes to the end.
 */
export function PlaybackControls({
  controls,
  live,
}: Readonly<{ controls: Controls; live: boolean }>): ReactElement {
  const { playback, behind } = controls
  return (
    <div role="group" aria-label="Playback" className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="icon-sm"
        aria-label="Previous move"
        onClick={() => {
          controls.step(-1)
        }}
      >
        <ChevronLeft aria-hidden="true" />
      </Button>
      <Button size="sm" onClick={controls.togglePlay}>
        {playback.playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        {playback.playing ? 'Pause' : 'Play'}
      </Button>
      <Button
        variant="outline"
        size="icon-sm"
        aria-label="Next move"
        onClick={() => {
          controls.step(1)
        }}
      >
        <ChevronRight aria-hidden="true" />
      </Button>
      <Button
        variant="outline"
        size="sm"
        aria-label={`Speed ${playback.speed}×`}
        title="Playback speed: the Agents always play at full speed"
        onClick={controls.cycleSpeed}
        className="tabular-nums"
      >
        {playback.speed}×
      </Button>
      <Button variant="outline" size="sm" disabled={behind === 0} onClick={controls.jumpToLive}>
        {live ? 'Jump to live' : 'Jump to the end'}
      </Button>
      {live && (
        <span className="text-sm text-muted-foreground tabular-nums">
          {behind === 0
            ? 'Live'
            : `${behind} ${behind === 1 ? 'Turn' : 'Turns'} behind the real Game`}
        </span>
      )}
    </div>
  )
}
