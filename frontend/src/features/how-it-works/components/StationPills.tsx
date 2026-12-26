// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { useLayoutEffect, useRef, type ReactElement, type RefObject } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import { QUEEN_STATION_IDS } from '../sceneContract.ts'
import { STEPS, type CardId, type Step } from '../tour.ts'
import { STEP_WORDS } from '../words.ts'

/** The first step at each of the Queen's stations: the one with the station's card (design 6.4). */
const STATION_STEPS = QUEEN_STATION_IDS.map((station) =>
  STEPS.find(({ card }) => card === station),
).filter((step) => step !== undefined)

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
      {STATION_STEPS.map(({ id, n, card }) => {
        // Steps 3.3 and 3.4 share a station and its card (design 6.4).
        const isCurrent = current.card === card
        return (
          <button
            key={id}
            type="button"
            data-station={card}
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
            {STEP_WORDS[id].title}
          </button>
        )
      })}
    </div>
  )
}
