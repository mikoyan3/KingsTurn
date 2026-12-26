// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { useLayoutEffect, useRef, type ReactElement, type RefObject } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import type { StationId } from '../sceneContract.ts'
import { stepAt, stepIndex, type CardId, type Step, type StepId } from '../tour.ts'
import { STEP_WORDS } from '../words.ts'

/** The Queen's stations, each with the step that explains it (design 6.4). */
const STATIONS: readonly { station: StationId; step: StepId }[] = [
  { station: 'tokens', step: 'model-tokens' },
  { station: 'weights', step: 'model-weights' },
  { station: 'writing', step: 'model-writing' },
]

/**
 * The three small pills beside the Queen's stations while the reader looks inside her (design 4.5):
 * the step's number and title. The page writes them, the scene places and fades them, so they start
 * hidden, as the label beside a closed piece does. Pressing one opens its station's card.
 */
export function StationPills({
  current,
  focusAfter,
  onOpen,
}: Readonly<{
  /** The step the reader is on: the pill of its station is marked. */
  current: Step
  /** What gets the focus when the pills go while one of them has it. */
  focusAfter: RefObject<HTMLButtonElement | null>
  onOpen: (card: CardId, button: HTMLButtonElement) => void
}>): ReactElement {
  const pills = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const group = pills.current
    const next = focusAfter.current
    return () => {
      if (group?.contains(document.activeElement)) next?.focus()
    }
  }, [focusAfter])
  return (
    <div ref={pills} className="contents">
      {STATIONS.map(({ station, step }) => {
        const { n, card } = stepAt(stepIndex(step) ?? 0)
        // Steps 3.3 and 3.4 share a station and its card (design 6.4).
        const isCurrent = current.card === card
        return (
          <button
            key={station}
            type="button"
            data-station={station}
            aria-current={isCurrent ? 'step' : undefined}
            onClick={(event) => {
              onOpen(card, event.currentTarget)
            }}
            className={cn(
              'pointer-events-auto invisible absolute top-0 left-0 -mt-4 flex h-8 cursor-pointer items-center gap-2 rounded-full border bg-popover/95 px-3 text-sm font-semibold whitespace-nowrap text-foreground opacity-0 outline-none will-change-transform focus-outline',
              isCurrent ? 'border-primary' : 'border-glass-border',
            )}
          >
            <span className="font-scoreboard text-[15px] font-bold text-primary">{n}</span>{' '}
            {STEP_WORDS[step].title}
          </button>
        )
      })}
    </div>
  )
}
