// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { useId, type ReactElement, type Ref } from 'react'
import { useMotionClass } from '@/shared/lib/useMotionClass.ts'
import { useReducedMotion } from '@/shared/lib/useReducedMotion.ts'
import { cn } from '@/shared/lib/utils.ts'
import { Button } from '@/shared/ui/button.tsx'
import type { How, Step } from '../tour.ts'
import { STEP_WORDS, UI } from '../words.ts'
import { Carried } from './Carried.tsx'
import { COLOUR } from './colours.ts'

/**
 * The step panel (design 4.1): number and title, caption, what the point carries, what the step
 * changed, "About this part", and the illustrative note, which is always visible.
 */
export function StepPanel({
  step,
  how,
  onAbout,
  aboutRef,
  className,
}: Readonly<{
  step: Step
  /** How the reader reached the step: only Next lets it build up over time (design 11.3). */
  how: How
  onAbout: () => void
  aboutRef: Ref<HTMLButtonElement>
  /** Where the page puts the panel: over the picture it stands at the left (design 4). */
  className?: string | undefined
}>): ReactElement {
  const titleId = useId()
  const carriesId = useId()
  const words = STEP_WORDS[step.id]
  const stepIn = useMotionClass('step-in')
  // Reduced motion shows every step at once in its final state (design 11.4).
  const reduced = useReducedMotion()
  const animate = how === 'travel' && !reduced
  return (
    <section
      aria-labelledby={titleId}
      className={cn('glass-panel flex flex-col gap-4 p-5.5', className)}
    >
      {/* The key restarts the rise-in for each new step (design 4.1). */}
      <div key={step.id} className={cn('flex flex-col gap-3', stepIn)}>
        <h2 id={titleId} className="flex items-baseline gap-3 font-heading text-[27px] font-bold">
          <span className={cn('font-scoreboard text-[34px] font-bold', COLOUR[step.colour].text)}>
            {step.n}
          </span>{' '}
          {words.title}
        </h2>
        <p className="text-[15.5px] leading-normal">{words.caption}</p>
      </div>
      {/* When the panel is full, only what the point carries scrolls, and never below 60px
        (design 4.1). */}
      <div className="flex min-h-0 flex-col gap-2">
        <h3
          id={carriesId}
          className="flex items-center gap-2 text-[11.5px] font-bold tracking-wide text-muted-foreground uppercase"
        >
          <span aria-hidden="true" className={cn('size-2 rounded-full', COLOUR[step.colour].dot)} />
          {UI.panel.carries}
        </h3>
        <div
          role="group"
          aria-labelledby={carriesId}
          className="flex min-h-15 flex-col gap-2 overflow-y-auto"
        >
          <Carried step={step.id} animate={animate} />
        </div>
      </div>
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
      <p className="border-t border-glass-border pt-3 text-[11.5px] text-muted-foreground">
        {UI.note}
      </p>
    </section>
  )
}
