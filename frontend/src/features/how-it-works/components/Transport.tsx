// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { ReactElement, ReactNode, Ref } from 'react'
import { cn } from '@/shared/lib/utils.ts'
import { Button } from '@/shared/ui/button.tsx'
import { stepAt, STEPS, WHOLE_SPANS, type Mode, type WholeId } from '../tour.ts'
import { UI, WHOLES } from '../words.ts'

/** What the two buttons that change the view do. */
interface ViewButtons {
  onInside: () => void
  onAll: () => void
}

/**
 * The transport (design 4.2): Previous, the map, Next, then "Look inside", "All six pieces" and Reset, with
 * the keys under the pill. In the view of all six Next leads back to the tour, and only it and Reset work.
 */
export function Transport({
  step,
  mode,
  views,
  nextRef,
  lookInsideRef,
  onPrevious,
  onNext,
  onWhole,
  onReset,
}: Readonly<{
  step: number
  /** What the reader looks at now. */
  mode: Mode
  /** `null` in the text-only layout, where there is no picture to change (design 3.5). */
  views: ViewButtons | null
  /** The Next button, for the focus of a label or card that goes with the view of all six. */
  nextRef: Ref<HTMLButtonElement>
  /** The "Look inside" button, for the focus of a pill that goes when the piece closes. */
  lookInsideRef: Ref<HTMLButtonElement>
  onPrevious: () => void
  onNext: () => void
  onWhole: (whole: WholeId) => void
  onReset: () => void
}>): ReactElement {
  const isAll = mode === 'all'
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="glass-panel flex h-15 items-center gap-3 rounded-full px-3">
        <PillButton isDisabled={isAll || step === 0} onPress={onPrevious}>
          <ArrowLeft aria-hidden="true" />
          {UI.controls.previous}
        </PillButton>
        <PieceMap step={step} isDisabled={isAll} onWhole={onWhole} />
        <PillButton
          ref={nextRef}
          variant="default"
          isDisabled={!isAll && step === STEPS.length - 1}
          onPress={onNext}
        >
          {isAll ? (
            UI.controls.back
          ) : (
            <>
              {UI.controls.next}
              <ArrowRight aria-hidden="true" />
            </>
          )}
        </PillButton>
        <span aria-hidden="true" className="h-6 w-px bg-glass-border" />
        {views !== null && (
          <>
            <PillButton ref={lookInsideRef} isDisabled={isAll} onPress={views.onInside}>
              {mode === 'inside' ? UI.controls.closeInside : UI.controls.lookInside}
            </PillButton>
            <PillButton isDisabled={isAll} onPress={views.onAll}>
              {UI.controls.all}
            </PillButton>
          </>
        )}
        <Button variant="outline" onClick={onReset}>
          {UI.controls.reset}
        </Button>
      </div>
      {/* On glass of its own: straight on the picture it is gone where a black piece stands (#309). */}
      <p className="glass-panel rounded-full px-2.5 text-xs text-muted-foreground">
        {UI.controls.keys}
      </p>
    </div>
  )
}

/**
 * A button of the pill that is disabled at times. It is so with `aria-disabled`, not `disabled`: a disabled
 * button would drop the focus to the page, and the focus stays on Next while the reader steps, and on
 * "All six pieces" once it is pressed (design 18).
 */
function PillButton({
  ref,
  variant = 'outline',
  isDisabled,
  onPress,
  children,
}: Readonly<{
  ref?: Ref<HTMLButtonElement>
  variant?: 'default' | 'outline'
  isDisabled: boolean
  onPress: () => void
  children: ReactNode
}>): ReactElement {
  return (
    <Button
      ref={ref}
      variant={variant}
      aria-disabled={isDisabled || undefined}
      onClick={isDisabled ? undefined : onPress}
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
  isDisabled,
  onWhole,
}: Readonly<{
  step: number
  isDisabled: boolean
  onWhole: (whole: WholeId) => void
}>): ReactElement {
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
              aria-disabled={isDisabled || undefined}
              onClick={() => {
                if (!isDisabled) onWhole(whole)
              }}
              className="grid size-7 place-items-center rounded-md outline-none focus-outline aria-disabled:cursor-default aria-disabled:opacity-40"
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
