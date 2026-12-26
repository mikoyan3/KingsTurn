// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { ReactElement, ReactNode, Ref } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import { Button } from '@/shared/ui/button.tsx'
import { stepAt, STEPS, WHOLE_SPANS, type WholeId } from '../tour.ts'
import { UI, WHOLES } from '../words.ts'

/** The "Look inside" button of the transport. */
interface LookInside {
  /** Whether the piece is opened now: the button then closes it (design 4.2). */
  isOpen: boolean
  onToggle: () => void
}

/**
 * The transport (design 4.2): Previous, the map, Next, then "Look inside" and Reset, with the keys
 * under the pill. "All six pieces" comes with the ticket that makes it work.
 */
export function Transport({
  step,
  lookInside,
  lookInsideRef,
  onPrevious,
  onNext,
  onWhole,
  onReset,
}: Readonly<{
  step: number
  /** `null` in the text-only layout, where there is no piece to look into (design 3.5). */
  lookInside: LookInside | null
  /** The "Look inside" button, for the focus of a pill that goes when the piece closes. */
  lookInsideRef: Ref<HTMLButtonElement>
  onPrevious: () => void
  onNext: () => void
  onWhole: (whole: WholeId) => void
  onReset: () => void
}>): ReactElement {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="glass-panel flex h-15 items-center gap-3 rounded-full px-3">
        <StepButton variant="outline" atEnd={step === 0} onPress={onPrevious}>
          <ArrowLeft aria-hidden="true" />
          {UI.controls.previous}
        </StepButton>
        <PieceMap step={step} onWhole={onWhole} />
        <StepButton variant="default" atEnd={step === STEPS.length - 1} onPress={onNext}>
          {UI.controls.next}
          <ArrowRight aria-hidden="true" />
        </StepButton>
        <span aria-hidden="true" className="h-6 w-px bg-glass-border" />
        {lookInside !== null && (
          <Button ref={lookInsideRef} variant="outline" onClick={lookInside.onToggle}>
            {lookInside.isOpen ? UI.controls.closeInside : UI.controls.lookInside}
          </Button>
        )}
        <Button variant="outline" onClick={onReset}>
          {UI.controls.reset}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{UI.controls.keys}</p>
    </div>
  )
}

/**
 * Previous or Next. At its end of the tour it is disabled with `aria-disabled`, not `disabled`: a
 * disabled button would drop the focus to the page, and the focus stays on Next while the reader
 * steps (design 18).
 */
function StepButton({
  variant,
  atEnd,
  onPress,
  children,
}: Readonly<{
  variant: 'default' | 'outline'
  atEnd: boolean
  onPress: () => void
  children: ReactNode
}>): ReactElement {
  return (
    <Button
      variant={variant}
      aria-disabled={atEnd || undefined}
      onClick={atEnd ? undefined : onPress}
      className="aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:active:scale-100"
    >
      {children}
    </Button>
  )
}

/**
 * The map (design 4.2): one bar per piece that has steps. A bar fills from the left in equal parts,
 * one per step of its piece; finished pieces are full and muted, the current one is in the primary
 * colour. Pressing a bar goes to the first step of its piece.
 */
function PieceMap({
  step,
  onWhole,
}: Readonly<{ step: number; onWhole: (whole: WholeId) => void }>): ReactElement {
  return (
    <ul aria-label={UI.controls.map} className="flex items-center gap-1.5">
      {WHOLE_SPANS.map(({ whole, first, last }) => {
        const current = step >= first && step <= last
        const done = step > last ? 1 : current ? (step - first + 1) / (last - first + 1) : 0
        const { piece, name } = WHOLES[whole]
        return (
          <li key={whole}>
            <button
              type="button"
              aria-current={current ? 'step' : undefined}
              aria-label={UI.controls.bar(piece, name, stepAt(first).n, stepAt(last).n)}
              onClick={() => {
                onWhole(whole)
              }}
              className="grid size-7 place-items-center rounded-md outline-none focus-outline"
            >
              <span className="block h-2 w-7 overflow-hidden rounded-full bg-glass-border">
                <span
                  data-done={done}
                  className={cn(
                    'block h-full rounded-full',
                    current ? 'bg-primary' : 'bg-muted-foreground',
                  )}
                  style={{ width: `${String(done * 100)}%` }}
                />
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
