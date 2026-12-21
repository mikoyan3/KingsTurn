import { useEffect, useReducer, useRef, useState, type ReactElement } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useReducedMotion } from '@/shared/lib/useReducedMotion.ts'
import { cn } from '@/shared/lib/utils.ts'
import { ExplanationCard } from './components/ExplanationCard.tsx'
import { Settings } from './components/Settings.tsx'
import { StepPanel } from './components/StepPanel.tsx'
import { Transport } from './components/Transport.tsx'
import { WholeLabel } from './components/WholeLabel.tsx'
import { startAt, stepAt, stepIndex, tour, WHOLE_SPANS, type CardId, type WholeId } from './tour.ts'
import { usePicture } from './usePicture.ts'
import { STEP_WORDS, UI } from './words.ts'

const BASE = '/how-it-works'

/** The address of a step (design 3.1): the first step is the page's own address. */
function addressOf(step: number): string {
  return step === 0 ? BASE : `${BASE}/${stepAt(step).id}`
}

/** A piece's own card: the card of its first step (design 7.2). */
function cardOf(whole: WholeId): CardId {
  const span = WHOLE_SPANS.find((candidate) => candidate.whole === whole)
  return stepAt(span?.first ?? 0).card
}

/** The step an address names; an unknown id, or none, is the first step (design 3.1). */
function stepOf(id: string | undefined): number {
  return id === undefined ? 0 : (stepIndex(id) ?? 0)
}

/**
 * Whether an arrow key belongs to what has the focus: a text field, a slider or a menu keeps its
 * own arrows (design 5).
 */
function keepsArrows(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target.closest('input, textarea, select')) return true
  return (
    target.closest(
      '[role="slider"], [role="menu"], [role="menubar"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="listbox"], [role="combobox"], [role="spinbutton"], [role="textbox"]',
    ) !== null
  )
}

/**
 * The "How it works" page (design 3 to 5, 17.1): reads the address, owns the tour's state, and tells
 * the story in words. In a large enough window it fills the window and shows the picture behind
 * the panel (design 3.3); otherwise, or when the picture cannot be drawn, it is an ordinary page in
 * its text-only layout (design 3.5): the panel centred, the transport stuck to the bottom of the
 * window, and one line that says why.
 */
export function HowItWorksPage(): ReactElement {
  const { step: id } = useParams()
  const navigate = useNavigate()
  const [state, dispatch] = useReducer(tour, stepOf(id), startAt)
  const [announced, setAnnounced] = useState('')
  const about = useRef<HTMLButtonElement>(null)
  /** What had the focus when the card opened: it gets the focus back when the card closes (design 7.1). */
  const opener = useRef<HTMLElement | null>(null)
  const step = stepAt(state.step)
  // Reduced motion starts from the system's setting; the pill switches it until the page is left
  // (design 4.4, 11.4).
  const systemMotion = useReducedMotion()
  const [chosenMotion, setChosenMotion] = useState<boolean | null>(null)
  const reducedMotion = chosenMotion ?? systemMotion
  const how = reducedMotion ? 'jump' : state.how
  const {
    reason,
    state: pictureState,
    host,
    labels,
  } = usePicture({
    step: step.id,
    how: state.how,
    cardOpen: state.card !== null,
    reducedMotion,
  })
  const drawn = reason === null

  // The address follows the step and is replaced, not pushed, so Back leaves the page (design 3.1).
  const address = addressOf(state.step)
  useEffect(() => {
    if (window.location.pathname !== address) void navigate(address, { replace: true })
  }, [address, navigate])

  // An address from outside the page (the top bar's link, a typed one) opens its step.
  const named = stepOf(id)
  const shown = useRef(state.step)
  useEffect(() => {
    if (named !== shown.current) dispatch({ type: 'address', step: named })
  }, [named])

  // A polite live region says the new step (design 18); the first one is the page's own heading.
  useEffect(() => {
    if (shown.current === state.step) return
    shown.current = state.step
    setAnnounced(`${step.n} ${STEP_WORDS[step.id].title}`)
  }, [state.step, step])

  // Focus goes back to what opened the card when it closes, or to "About this part" (design 7.1).
  const card = state.card
  const hadCard = useRef(false)
  useEffect(() => {
    if (card !== null) {
      hadCard.current = true
      return
    }
    if (!hadCard.current) return
    hadCard.current = false
    const back = opener.current
    opener.current = null
    // A step change closes the card with Next or an arrow key, which keeps its own focus.
    if (back !== null && back.isConnected && document.activeElement === document.body) back.focus()
    else if (document.activeElement === document.body) about.current?.focus()
  }, [card])

  // ← and → step, Esc closes; no letter does anything (design 5).
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === 'Escape') {
        dispatch({ type: 'close' })
        return
      }
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
      if (keepsArrows(event.target)) return
      event.preventDefault()
      dispatch({ type: event.key === 'ArrowRight' ? 'next' : 'previous' })
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  return (
    <section
      data-how-it-works=""
      // The shell gives the whole window to a page that marks itself so (design 3.3).
      data-full-window={drawn ? '' : undefined}
      data-picture={drawn ? pictureState : undefined}
      className={cn(
        'w-full',
        // In words, an open card stands at the right edge; the column is centred in the space left
        // of it.
        !drawn && card !== null && 'lg:pr-[calc(var(--how-card-width)+28px)]',
      )}
    >
      {drawn && (
        <>
          {/* The picture fills the window, also behind the glass top bar; everything it shows is
            said in the panel, so assistive technology skips it (design 3.3, 18). While the scene
            loads, the area shows the theme's background colour (design 3.4). */}
          <div ref={host} aria-hidden="true" className="fixed inset-0 z-0 bg-background" />
        </>
      )}
      <div
        className={cn('flex w-full flex-col gap-5', drawn ? 'contents' : 'mx-auto max-w-170 pb-4')}
      >
        <h1 className="sr-only">{UI.page}</h1>
        {reason !== null && <p className="text-sm text-muted-foreground">{UI.textOnly[reason]}</p>}
        <StepPanel
          step={step}
          how={how}
          aboutRef={about}
          className={
            drawn
              ? 'fixed top-19 left-7 z-20 max-h-[calc(100vh-188px)] w-[min(420px,31vw)]'
              : undefined
          }
          onAbout={() => {
            opener.current = about.current
            dispatch({ type: 'open', card: step.card })
          }}
        />
        {/* The labels the scene places beside its pieces: after the panel and before the transport
            in the tab order (design 4.5, 18). */}
        {drawn && (
          <div ref={labels} className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
            <WholeLabel
              key={step.whole}
              whole={step.whole}
              onOpen={(button) => {
                opener.current = button
                dispatch({ type: 'open', card: cardOf(step.whole) })
              }}
            />
          </div>
        )}
        <p role="status" aria-live="polite" className="sr-only">
          {announced}
        </p>
        <div
          className={cn(
            'z-20 flex justify-center',
            drawn ? 'fixed bottom-5.5 left-1/2 -translate-x-1/2' : 'sticky bottom-5.5',
          )}
        >
          <Transport
            step={state.step}
            onPrevious={() => {
              dispatch({ type: 'previous' })
            }}
            onNext={() => {
              dispatch({ type: 'next' })
            }}
            onWhole={(whole) => {
              dispatch({ type: 'whole', whole })
            }}
            onReset={() => {
              dispatch({ type: 'reset' })
            }}
          />
        </div>
        {card !== null && (
          <ExplanationCard
            card={card}
            onClose={() => {
              dispatch({ type: 'close' })
            }}
          />
        )}
        {/* Last in the tab order (design 18); text only has no settings (design 3.5). */}
        {drawn && (
          <Settings
            reducedMotion={reducedMotion}
            onReducedMotion={() => {
              setChosenMotion(!reducedMotion)
            }}
          />
        )}
      </div>
    </section>
  )
}
