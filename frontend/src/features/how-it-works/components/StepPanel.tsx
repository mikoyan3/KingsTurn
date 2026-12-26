// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { ChevronRight } from 'lucide-react'
import { useId, useLayoutEffect, useRef, type ReactElement, type Ref } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import { Button } from '@/shared/ui/button.tsx'
import type { How, Step } from '../tour.ts'
import { STEP_WORDS, UI } from '../words.ts'
import { Carried } from './Carried.tsx'
import { COLOUR } from './colours.ts'

/**
 * The step panel (design 4.1): number and title, caption, what the point carries, what the step
 * changed, "About this part", and the illustrative note, which is always visible. It stays one
 * component because how much room each part gets depends on all of them being items of one box.
 */
export function StepPanel({
  step,
  how,
  written,
  reducedMotion,
  onOpenPoint,
  onAbout,
  aboutRef,
  className,
}: Readonly<{
  step: Step
  /** How the reader reached the step: only Next lets it build up over time (design 11.3). */
  how: How
  /** Step 3.3: how many tokens of the answer the picture has written; `null` for all of them. */
  written: number | null
  /** The page's own answer, not the system's: nothing then moves (design 11.4). */
  reducedMotion: boolean
  /** The heading over what the point carries opens the point's own card (design 4.1). */
  onOpenPoint: (button: HTMLButtonElement) => void
  onAbout: () => void
  aboutRef: Ref<HTMLButtonElement>
  /** Where the page puts the panel: over the picture it stands at the left (design 4). */
  className?: string | undefined
}>): ReactElement {
  const titleId = useId()
  const carriesId = useId()
  const words = STEP_WORDS[step.id]
  // Reduced motion shows every step at once in its final state (design 11.4).
  const animate = how === 'travel' && !reducedMotion
  // A new step is read from its top, wherever the one before was scrolled to.
  const aboveNote = useRef<HTMLDivElement>(null)
  const carried = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    for (const box of [aboveNote.current, carried.current]) if (box !== null) box.scrollTop = 0
  }, [step.id])
  return (
    <section
      aria-labelledby={titleId}
      className={cn('glass-panel flex flex-col gap-4 p-5.5', className)}
    >
      {/* Everything above the note. When the panel is full, only what the point carries scrolls,
        and never below 60px; where the window is too short even for that, all of this scrolls, so
        that nothing is printed over anything else and the note stays (design 4.1). The margin and
        the padding leave room for a focus outline, which a scrolling box would cut. */}
      <div
        ref={aboveNote}
        className="-m-1.5 flex min-h-0 flex-col gap-4 overflow-y-auto p-1.5 [scrollbar-width:thin]"
      >
        {/* The key restarts the rise-in for each new step (design 4.1). */}
        <div key={step.id} className={cn('flex flex-col gap-3', !reducedMotion && 'step-in')}>
          <h2 id={titleId} className="flex items-baseline gap-3 font-heading text-[27px] font-bold">
            <span className={cn('font-scoreboard text-[34px] font-bold', COLOUR[step.colour].text)}>
              {step.n}
            </span>{' '}
            {words.title}
          </h2>
          <p className="text-[15.5px] leading-normal">{words.caption}</p>
        </div>
        {/* The heading and its block are two items, not one box: a box around them could be made
          shorter than both. The margin brings the gap between them back to 8px. */}
        <h3
          id={carriesId}
          className="-mb-2 flex items-center gap-2 text-[11.5px] font-bold tracking-wide text-muted-foreground uppercase"
        >
          <span aria-hidden="true" className={cn('size-2 rounded-full', COLOUR[step.colour].dot)} />
          {/* 28px to aim at (design 18); the margins keep the heading as high as its text. */}
          <button
            type="button"
            onClick={(event) => {
              onOpenPoint(event.currentTarget)
            }}
            className="-my-1.5 flex h-7 cursor-pointer items-center gap-0.5 rounded-md font-bold tracking-wide uppercase outline-none hover:text-foreground focus-outline"
          >
            {UI.panel.carries}
            <ChevronRight aria-hidden="true" className="size-3.5" />
          </button>
        </h3>
        <div
          ref={carried}
          role="group"
          aria-labelledby={carriesId}
          className="flex min-h-15 shrink-1000 flex-col gap-2 overflow-y-auto"
        >
          <Carried
            step={step.id}
            animate={animate}
            written={written}
            reducedMotion={reducedMotion}
          />
        </div>
        {/* The 16px under the block, in an element of its own because a gap cannot shrink: once the
          block is down to 60px, this gives way, to 2px, before anything scrolls. Its margins take
          back the gaps on both sides. */}
        <div aria-hidden="true" className="-my-4 h-4 min-h-0.5" />
        <div className="flex flex-col gap-1">
          <h3 className="text-[11.5px] font-bold tracking-wide text-muted-foreground uppercase">
            {UI.panel.changed}
          </h3>
          <p className="text-[14.5px]">{words.changed}</p>
        </div>
        <div>
          <Button ref={aboutRef} variant="outline" size="sm" onClick={onAbout}>
            {UI.panel.about}
          </Button>
        </div>
      </div>
      <p className="border-t border-glass-border pt-3 text-[11.5px] text-muted-foreground">
        {UI.note}
      </p>
    </section>
  )
}
